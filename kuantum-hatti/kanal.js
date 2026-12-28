/* Hızlı yol: bilgisayar ile tablet arasında doğrudan WebRTC bağlantısı (çizim gecikmesi düşük olsun diye).
 * Eşleşme bilgisi relay.js'in şifreli kanalından geçer. Doğrudan yol kurulamazsa ya da koparsa iletiler
 * kendiliğinden aktarım sunucularına döner; kullanıcı bir şey yapmaz. */
const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
const topla = pc => new Promise(r => { if (pc.iceGatheringState === 'complete') return r(); const z = setTimeout(r, 1500); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(z); r(); } }); });

/** Tek uç: tabletin ya da telefonun tarafı */
export class UzakKanal {
  constructor({ relay, onMessage, onStatus = () => { } }) { Object.assign(this, { relay, onMessage, onStatus, c: Math.random().toString(36).slice(2, 10), dc: null, pc: null, bekle: 0, kur: 0 }); }
  get hizli() { return !!this.dc && this.dc.readyState === 'open'; }
  send(m) { m = { ...m, kim: this.c }; if (this.hizli) try { this.dc.send(JSON.stringify(m)); return; } catch (e) { this.kapat(); } this.relay.send(m); }
  async dene() {
    if (this.hizli || !this.relay.up || !('RTCPeerConnection' in window) || Date.now() < this.kur) return;
    this.kur = Date.now() + 9000 + 3000 * Math.min(this.bekle++, 10); this.kapat();
    try {
      const pc = this.pc = new RTCPeerConnection(ICE), dc = pc.createDataChannel('kh');
      dc.onopen = () => { if (this.pc !== pc) return; this.dc = dc; this.bekle = 0; this.onStatus(); }; dc.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (x) { return; } this.onMessage(m); };
      dc.onclose = () => { if (this.pc === pc) this.kapat(); }; pc.onconnectionstatechange = () => { if (this.pc === pc && /failed|closed|disconnected/.test(pc.connectionState)) this.kapat(); };
      await pc.setLocalDescription(await pc.createOffer()); await topla(pc); if (this.pc === pc) this.relay.send({ t: 'rtc', kim: this.c, teklif: pc.localDescription.sdp });
    } catch (e) { this.kapat(); }
  }
  async rtc(m) { if (m.kim !== this.c || !m.yanit || !this.pc || this.pc.signalingState !== 'have-local-offer') return; try { await this.pc.setRemoteDescription({ type: 'answer', sdp: m.yanit }); } catch (e) { this.kapat(); } }
  kapat() { const p = this.pc; this.pc = this.dc = null; if (p) try { p.close(); } catch (e) { } this.onStatus(); }
}

/** Bilgisayarın tarafı: birden çok kumanda bağlanabilir (telefon + tablet) */
export class AnaKanal {
  constructor({ relay, onMessage }) { Object.assign(this, { relay, onMessage, U: new Map() }); }
  gordu(m) { const c = m.kim || '?', u = this.U.get(c) || {}; u.t = Date.now(); if (m.tur) u.tur = m.tur; this.U.set(c, u); return u; }
  get canli() { return [...this.U.values()].filter(u => Date.now() - u.t < 12000); }
  /** haric: iletiyi yollayan uca geri gitmesin */
  send(m, haric) { const s = JSON.stringify(m); let relay = false; for (const [c, u] of this.U) { if (c === haric || Date.now() - u.t > 12000) continue; if (u.dc && u.dc.readyState === 'open') { try { u.dc.send(s); continue; } catch (e) { } } relay = true; } if (relay) this.relay.send(haric ? { ...m, h: haric } : m); }
  async rtc(m) {
    const u = this.gordu(m); if (!m.teklif) return; if (u.pc) try { u.pc.close(); } catch (e) { }
    try {
      const pc = u.pc = new RTCPeerConnection(ICE); pc.ondatachannel = e => { const dc = e.channel; dc.onopen = () => { u.dc = dc; }; if (dc.readyState === 'open') u.dc = dc; dc.onmessage = x => { let y; try { y = JSON.parse(x.data); } catch (z) { return; } this.onMessage(y); }; dc.onclose = () => { if (u.dc === dc) u.dc = null; }; };
      await pc.setRemoteDescription({ type: 'offer', sdp: m.teklif }); await pc.setLocalDescription(await pc.createAnswer()); await topla(pc); if (u.pc === pc) this.relay.send({ t: 'rtc', kim: m.kim, yanit: pc.localDescription.sdp });
    } catch (e) { u.pc = u.dc = null; }
  }
  kapat() { for (const u of this.U.values()) if (u.pc) try { u.pc.close(); } catch (e) { } this.U.clear(); }
}

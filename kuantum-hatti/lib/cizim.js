/* Slaytın üstündeki çizim katmanı. Aynı dosya hem bilgisayarda hem tablette çalışır.
 * Koordinatlar 1600 × 900'lük slayt çerçevesine göredir; iki ekranda da aynı yere düşer.
 * Kalem (pointerType 'pen') çizer, parmak alttaki şekillere geçer. Her çizginin kimliği vardır:
 * bağlantı kopup geri gelince iki taraf kimlikleri karşılaştırır ve yalnız eksikler gönderilir. */
const W = 1600, H = 900, R = 2, U = 4;           // U: gönderilen koordinatın ölçeği (1/4 piksel)
const SAKLA = 'kh-cizim';
const kimlik = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export class Cizim {
  /** gonder(msg): karşı tarafa yollar · degisti(): araç çubuğu tazelensin */
  constructor({ gonder = () => { }, degisti = () => { } } = {}) {
    Object.assign(this, { gonder, degisti, slayt: 1, tahta: 0, tahtaN: 1, cizgi: new Map(), silinen: new Set(), geriY: [], canli: new Map(), lazerK: null, lazerIz: [], sonKalem: 0, aralik: 40, etkin: new Map() });
    this.arac = { ad: 'kalem', renk: '#da291c', kalin: 4, parmak: 'dokun', fare: false };
    const st = document.createElement('style');
    st.textContent = `.cz{position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:43}.cz.c2{z-index:44}
.cz-tahta{position:fixed;inset:0;z-index:42;display:none;background:#fff;background-image:linear-gradient(#e9eef2 1px,transparent 1px),linear-gradient(90deg,#e9eef2 1px,transparent 1px);background-size:40px 40px}
.cz-tahta.on{display:block}.cz-tahta span{position:absolute;left:28px;top:20px;font:600 17px/1 Archivo,sans-serif;color:#8b9299;letter-spacing:.04em}
html.tablet,html.tablet body{touch-action:none;overscroll-behavior:none}html.tablet *{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}
html.tablet canvas,html.tablet .td{touch-action:none}html.cizer,html.cizer *{cursor:crosshair!important}`;
    document.head.append(st);
    this.zemin = document.createElement('div'); this.zemin.className = 'cz-tahta'; this.zemin.innerHTML = '<span></span>';
    const tuval = k => { const c = document.createElement('canvas'); c.className = 'cz ' + k; c.width = W * R; c.height = H * R; return c; };
    this.c1 = tuval('c1'); this.c2 = tuval('c2');
    document.body.append(this.zemin, this.c1, this.c2);
    this.x1 = this.c1.getContext('2d'); this.x2 = this.c2.getContext('2d', { desynchronized: true }) || this.c2.getContext('2d');
    try { const d = JSON.parse(sessionStorage.getItem(SAKLA) || 'null'); if (d) { d.c.forEach(s => this.cizgi.set(s.id, s)); d.s.forEach(i => this.silinen.add(i)); this.tahtaN = d.n || 1; } } catch (e) { }
    this.dinle(); this.ciz();
  }

  /* ---------- katman ---------- */
  get kat() { return this.tahta ? 'T' + this.tahta : 'S' + this.slayt; }
  slaytaGit(i) { this.slayt = i; if (this.tahta) this.tahta = 0; this.tahtaGoster(); }
  tahtaAc(n, yay = true) {
    this.tahta = Math.max(0, Math.min(20, n)); this.tahtaN = Math.max(this.tahtaN, this.tahta); this.tahtaGoster();
    if (yay) this.gonder({ t: 'cz', a: 'g', n: this.tahta, m: this.tahtaN }); this.sakla();
  }
  tahtaGoster() { this.zemin.classList.toggle('on', !!this.tahta); this.zemin.firstChild.textContent = this.tahta ? `Tahta ${this.tahta}` : ''; this.canli.clear(); this.ciz(); this.degisti(); }
  sakla() { clearTimeout(this.sz); this.sz = setTimeout(() => { try { sessionStorage.setItem(SAKLA, JSON.stringify({ c: [...this.cizgi.values()], s: [...this.silinen].slice(-2000), n: this.tahtaN })); } catch (e) { } }, 400); }

  /* ---------- çizdirme ---------- */
  yol(c, s) {
    const p = s.p, n = p.length / 3; if (!n) return;
    c.save(); c.scale(R / U, R / U); c.lineCap = c.lineJoin = 'round'; c.strokeStyle = c.fillStyle = s.c;
    const gen = i => s.w * U * (s.t === 'f' ? 1 : 0.45 + 1.1 * p[3 * i + 2] / 100);
    if (s.t === 'f') c.globalAlpha = 0.38;
    if (n === 1) { c.beginPath(); c.arc(p[0], p[1], gen(0) / 2, 0, 7); c.fill(); }
    else if (s.t === 'f') {
      c.lineWidth = gen(0); c.beginPath(); c.moveTo(p[0], p[1]);
      for (let i = 1; i < n - 1; i++) c.quadraticCurveTo(p[3 * i], p[3 * i + 1], (p[3 * i] + p[3 * i + 3]) / 2, (p[3 * i + 1] + p[3 * i + 4]) / 2);
      c.lineTo(p[3 * n - 3], p[3 * n - 2]); c.stroke();
    } else {
      let ax = p[0], ay = p[1];
      for (let i = 1; i < n; i++) {
        const son = i === n - 1, bx = son ? p[3 * i] : (p[3 * i] + p[3 * i + 3]) / 2, by = son ? p[3 * i + 1] : (p[3 * i + 1] + p[3 * i + 4]) / 2;
        c.lineWidth = (gen(i - 1) + gen(i)) / 2; c.beginPath(); c.moveTo(ax, ay); c.quadraticCurveTo(p[3 * i], p[3 * i + 1], bx, by); c.stroke(); ax = bx; ay = by;
      }
    }
    c.restore();
  }
  ciz() { this.x1.clearRect(0, 0, W * R, H * R); const k = this.kat; for (const s of this.cizgi.values()) if (s.k === k) this.yol(this.x1, s); this.canliCiz(); }
  canliCiz() {
    const c = this.x2, k = this.kat; c.clearRect(0, 0, W * R, H * R);
    for (const s of this.canli.values()) if (s.k === k) this.yol(c, s);
    const t = performance.now(); this.lazerIz = this.lazerIz.filter(q => t - q[2] < 420);
    if (this.lazerK && t - this.lazerK[2] > 700) this.lazerK = null;
    if (this.lazerIz.length || this.lazerK) {
      c.save(); c.scale(R, R); c.lineCap = 'round'; c.strokeStyle = '#ff2a1a';
      for (let i = 1; i < this.lazerIz.length; i++) { const a = this.lazerIz[i - 1], b = this.lazerIz[i]; if (b[2] - a[2] > 150) continue; c.globalAlpha = 0.55 * (1 - (t - b[2]) / 420); c.lineWidth = 9 * (1 - (t - b[2]) / 420) + 1; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); }
      if (this.lazerK) { const [x, y] = this.lazerK; c.globalAlpha = 1; const g = c.createRadialGradient(x, y, 1, x, y, 17); g.addColorStop(0, '#fff'); g.addColorStop(.28, '#ff2a1a'); g.addColorStop(1, 'rgba(255,42,26,0)'); c.fillStyle = g; c.beginPath(); c.arc(x, y, 17, 0, 7); c.fill(); }
      c.restore(); cancelAnimationFrame(this.lz); this.lz = requestAnimationFrame(() => this.canliCiz());
    }
  }

  /* ---------- işlemler ---------- */
  ekle(s, yay = true) { if (this.silinen.has(s.id)) return; this.cizgi.set(s.id, s); this.canli.delete(s.id); if (yay) this.gonder({ t: 'cz', a: 's', s }); this.ciz(); this.sakla(); this.degisti(); }
  cikar(ids, yay = true) { const g = []; for (const i of ids) { const s = this.cizgi.get(i); if (s) g.push(s); this.cizgi.delete(i); this.canli.delete(i); this.silinen.add(i); } if (yay && g.length) this.gonder({ t: 'cz', a: 'x', i: g.map(s => s.id) }); this.ciz(); this.sakla(); this.degisti(); return g; }
  /** hepsi: bütün slaytlar ve tahtalar */
  temizle(hepsi = false) { const k = this.kat, g = this.cikar([...this.cizgi.values()].filter(s => hepsi || s.k === k).map(s => s.id)); if (g.length) this.geriY.push({ sil: g }); this.degisti(); }
  /** son işlemi geri alır: çizgiyse siler, silmeyse yeni kimlikle geri koyar */
  geri() { const o = this.geriY.pop(); if (!o) return; if (o.ek) this.cikar([o.ek]); else o.sil.forEach(s => { const y = { ...s, id: kimlik() }; for (const q of this.geriY) if (q.ek === s.id) q.ek = y.id; this.ekle(y); }); this.degisti(); }
  get bosMu() { const k = this.kat; for (const s of this.cizgi.values()) if (s.k === k) return false; return true; }

  /* ---------- karşı taraftan gelen ---------- */
  al(m) {
    if (m.a === 'b') { if (!this.silinen.has(m.s.id) && !this.cizgi.has(m.s.id)) { this.canli.set(m.s.id, m.s); this.canliCiz(); } }
    else if (m.a === 'e') { const s = this.canli.get(m.i); if (s && m.n <= s.p.length) { s.p.length = m.n; s.p.push(...m.p); this.canliCiz(); } }
    else if (m.a === 's') this.ekle(m.s, false);
    else if (m.a === 'x') this.cikar(m.i, false);
    else if (m.a === 'g') { this.tahtaN = Math.max(this.tahtaN, m.m || 1); if (m.n !== this.tahta) this.tahtaAc(m.n, false); this.degisti(); }
    else if (m.a === 'l') { const t = performance.now(); this.lazerK = [m.x / U, m.y / U, t]; this.lazerIz.push(this.lazerK); this.canliCiz(); }
    else if (m.a === 'v') {                       // karşılaştırma: bende olup onda olmayanları yolla
      const on = new Set(m.i), os = new Set(m.x); this.cikar([...os].filter(i => this.cizgi.has(i)), false); os.forEach(i => this.silinen.add(i));
      const bs = m.i.filter(i => this.silinen.has(i)); if (bs.length) this.gonder({ t: 'cz', a: 'x', i: bs });
      for (const s of this.cizgi.values()) if (!on.has(s.id)) this.gonder({ t: 'cz', a: 's', s });
      if (!m.y) this.esle(true);
    }
  }
  esle(yanit = false) { this.gonder({ t: 'cz', a: 'v', i: [...this.cizgi.keys()], x: [...this.silinen].slice(-300), y: yanit ? 1 : 0 }); }

  /* ---------- kalem, parmak, fare ---------- */
  cizer(e) {
    if (e.pointerType === 'pen') return this.arac.ad !== 'el';
    if (e.pointerType === 'touch') return this.arac.parmak === 'ciz' && this.arac.ad !== 'el';
    return this.arac.fare && this.arac.ad !== 'el';
  }
  /** avuç içi: kalem kullanılırken ya da az önce kullanıldıysa parmak dokunuşları yutulur */
  avuc(e) { return this.arac.parmak === 'kapali' || [...this.etkin.values()].some(s => s.kalem) || performance.now() - this.sonKalem < 450; }
  dinle() {
    const dur = e => { e.preventDefault(); e.stopImmediatePropagation(); }, S = { capture: true, passive: false };
    const serbest = e => e.target && e.target.closest && e.target.closest('.dk-over.on');
    const nokta = e => { const k = innerWidth / W; return [Math.round(e.clientX / k * U), Math.round(e.clientY / (innerHeight / H) * U), Math.round(100 * (e.pointerType === 'pen' ? Math.min(1, e.pressure || 0.05) : 0.5))]; };
    addEventListener('pointerdown', e => {
      if (serbest(e)) return;
      if (e.pointerType === 'touch' && !this.cizer(e)) { if (this.avuc(e)) dur(e); return; }
      if (!this.cizer(e) || (e.pointerType === 'mouse' && e.button !== 0)) return;
      dur(e); const kalem = e.pointerType === 'pen'; if (kalem) this.sonKalem = performance.now();
      const ad = e.button === 5 || e.buttons === 32 ? 'silgi' : this.arac.ad, p = nokta(e), o = { ad, kalem, gonderilen: 0 };
      if (ad === 'kalem' || ad === 'fosfor') { o.s = { id: kimlik(), k: this.kat, t: ad === 'fosfor' ? 'f' : 'k', c: this.arac.renk, w: ad === 'fosfor' ? 26 : this.arac.kalin, p }; this.canli.set(o.s.id, o.s); this.gonder({ t: 'cz', a: 'b', s: { ...o.s, p: [...p] } }); o.gonderilen = 3; this.canliCiz(); }
      else if (ad === 'silgi') { o.sil = []; this.sil(p, o); } else this.lazer(p);
      this.etkin.set(e.pointerId, o);
    }, S);
    addEventListener('pointermove', e => {
      const o = this.etkin.get(e.pointerId);
      if (!o) { if (e.pointerType === 'pen' && this.arac.ad === 'lazer') { dur(e); this.lazer(nokta(e)); } else if (e.pointerType === 'touch' && !this.cizer(e) && this.avuc(e)) dur(e); return; }
      dur(e); if (o.kalem) this.sonKalem = performance.now();
      const ev = e.getCoalescedEvents ? e.getCoalescedEvents() : []; for (const q of ev.length ? ev : [e]) {
        const p = nokta(q);
        if (o.s) { const a = o.s.p, n = a.length; if (Math.hypot(p[0] - a[n - 3], p[1] - a[n - 2]) >= U * .7) a.push(...p); } else if (o.ad === 'silgi') this.sil(p, o); else this.lazer(p);
      }
      if (o.s) { this.canliCiz(); this.parca(o); }
    }, S);
    const bit = e => {
      const o = this.etkin.get(e.pointerId); if (!o) { if (e.pointerType === 'touch' && !this.cizer(e) && this.avuc(e) && e.type === 'pointerup') dur(e); return; }
      dur(e); this.etkin.delete(e.pointerId); if (o.kalem) this.sonKalem = performance.now(); clearTimeout(o.zz);
      if (o.s) { while (o.s.p.length > 6000) o.s.p = o.s.p.filter((_, i) => Math.floor(i / 3) % 2 === 0 || i >= o.s.p.length - 3); this.ekle(o.s); this.geriY.push({ ek: o.s.id }); } else if (o.sil && o.sil.length) this.geriY.push({ sil: o.sil }); this.degisti();
    };
    addEventListener('pointerup', bit, S); addEventListener('pointercancel', bit, S);
    // iPad: Pencil dokunma olayı da üretir; kaydırma, tıklama ve slayt geçişine karışmasın
    const dok = e => { if (serbest(e)) return; const k = [...e.changedTouches].some(t => t.touchType === 'stylus'); if (k ? this.arac.ad !== 'el' : (this.arac.parmak === 'ciz' && this.arac.ad !== 'el') || this.avuc(e)) dur(e); };
    for (const a of ['touchstart', 'touchmove', 'touchend']) addEventListener(a, dok, S);
    addEventListener('click', e => { if (!serbest(e) && e.isTrusted && ((e.pointerType === 'pen' && this.arac.ad !== 'el') || (e.pointerType === 'mouse' && this.arac.fare && this.arac.ad !== 'el'))) dur(e); }, S);
  }
  /** biriken noktaları seyrek yolla (yaklaşık 25/s) */
  parca(o) { if (o.zz) return; o.zz = setTimeout(() => { o.zz = 0; const p = o.s.p; if (!this.canli.has(o.s.id) || p.length <= o.gonderilen) return; this.gonder({ t: 'cz', a: 'e', i: o.s.id, n: o.gonderilen, p: p.slice(o.gonderilen) }); o.gonderilen = p.length; }, this.aralik); }
  sil(p, o) {
    const r = 15 * U, k = this.kat, ids = [];
    for (const s of this.cizgi.values()) if (s.k === k) { const a = s.p, y = r + s.w * U / 2; for (let i = 0; i < a.length; i += 3) { const x0 = a[i], y0 = a[i + 1], x1 = a[i + 3] ?? x0, y1 = a[i + 4] ?? y0, dx = x1 - x0, dy = y1 - y0, u = Math.max(0, Math.min(1, ((p[0] - x0) * dx + (p[1] - y0) * dy) / (dx * dx + dy * dy || 1))); if (Math.hypot(p[0] - x0 - u * dx, p[1] - y0 - u * dy) < y) { ids.push(s.id); break; } } }
    if (ids.length) o.sil.push(...this.cikar(ids));
  }
  lazer(p) { const t = performance.now(); this.lazerK = [p[0] / U, p[1] / U, t]; this.lazerIz.push(this.lazerK); this.canliCiz(); if (t - (this.lt || 0) > this.aralik) { this.lt = t; this.gonder({ t: 'cz', a: 'l', x: p[0], y: p[1] }); } }
}

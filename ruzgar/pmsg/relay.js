/* Realtime link between the presenting computer and the phone, with no server of our own.
 *
 * GitHub Pages only serves static files, so the two pages meet on public MQTT brokers over secure
 * WebSockets. Both sides connect to several brokers at once and publish every message on all of them;
 * the receiver drops duplicates. If one broker is down or blocked, the others still carry the link.
 *
 * Every message is end-to-end encrypted and authenticated with AES-GCM. The key is created on the
 * computer and travels to the phone only inside the QR code (in the URL fragment, which browsers never
 * send to a server). The broker topic is a hash of the key, so a broker sees only opaque bytes on a
 * random-looking topic. Someone without the QR code can neither read nor send commands.
 */

export const BROKERS = [
  { url: 'wss://broker.emqx.io:8084/mqtt' },
  { url: 'wss://broker.hivemq.com:8884/mqtt' },
  { url: 'wss://test.mosquitto.org:8081/mqtt' },
  { url: 'wss://public.cloud.shiftr.io', user: 'public', pass: 'public' }
];

/** ?relay=ws://a,ws://b overrides the broker list (for local tests) */
export function brokersFrom(param) {
  if (!param) return BROKERS;
  return param.split(',').filter(Boolean).map(url => ({ url }));
}

const enc = new TextEncoder(), dec = new TextDecoder();
export const b64u = {
  enc: u8 => btoa(String.fromCharCode(...u8)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
  dec: s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0))
};
export const newKey = () => b64u.enc(crypto.getRandomValues(new Uint8Array(16)));
const hex = u8 => [...u8].map(b => b.toString(16).padStart(2, '0')).join('');

/* ---------------- a minimal MQTT 3.1.1 client (QoS 0) over WebSocket ---------------- */
function str(s) { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; }
function packet(type, body) {
  const out = [type]; let n = body.length;
  do { let d = n % 128; n = Math.floor(n / 128); if (n > 0) d |= 128; out.push(d); } while (n > 0);
  const u = new Uint8Array(out.length + body.length); u.set(out); u.set(body, out.length); return u;
}

class Broker {
  constructor(cfg, topic, onPayload, onChange) {
    Object.assign(this, { cfg, topic, onPayload, onChange, ws: null, up: false, wait: 1500, buf: new Uint8Array(0), closed: false });
    this.open();
  }
  open() {
    if (this.closed) return;
    let ws;
    try { ws = new WebSocket(this.cfg.url, ['mqtt']); } catch (e) { return this.retry(); }
    this.ws = ws; ws.binaryType = 'arraybuffer';
    const timer = setTimeout(() => { try { ws.close(); } catch (e) { } }, 8000);
    ws.onopen = () => {
      const id = 'pmsg' + hex(crypto.getRandomValues(new Uint8Array(8)));
      let flags = 0x02; const payload = [...str(id)];
      if (this.cfg.user) { flags |= 0x80; payload.push(...str(this.cfg.user)); }
      if (this.cfg.pass) { flags |= 0x40; payload.push(...str(this.cfg.pass)); }
      ws.send(packet(0x10, [...str('MQTT'), 4, flags, 0, 30, ...payload]));
    };
    ws.onmessage = e => { this.feed(new Uint8Array(e.data)); if (this.up) clearTimeout(timer); };
    ws.onclose = ws.onerror = () => { clearTimeout(timer); if (this.ws !== ws) return; this.ws = null; this.setUp(false); clearInterval(this.ping); this.retry(); };
  }
  retry() { if (this.closed) return; setTimeout(() => this.open(), this.wait); this.wait = Math.min(this.wait * 2, 30000); }
  setUp(v) { if (this.up !== v) { this.up = v; this.onChange(); } }
  feed(chunk) {
    const b = new Uint8Array(this.buf.length + chunk.length); b.set(this.buf); b.set(chunk, this.buf.length);
    let p = 0;
    for (;;) {
      if (b.length - p < 2) break;
      let len = 0, mul = 1, q = p + 1, d;
      do { if (q >= b.length) { q = -1; break; } d = b[q++]; len += (d & 127) * mul; mul *= 128; } while (d & 128);
      if (q < 0 || q + len > b.length) break;
      this.handle(b[p] & 0xF0, b.subarray(q, q + len)); p = q + len;
    }
    this.buf = b.slice(p);
  }
  handle(type, body) {
    if (type === 0x20) {                       // CONNACK
      if (body[1] !== 0) { try { this.ws.close(); } catch (e) { } return; }
      this.ws.send(packet(0x82, [0, 1, ...str(this.topic), 0]));
      this.ping = setInterval(() => { try { this.ws && this.ws.send(new Uint8Array([0xC0, 0])); } catch (e) { } }, 20000);
    } else if (type === 0x90) {                // SUBACK
      this.wait = 1500; this.setUp(true);
    } else if (type === 0x30) {                // PUBLISH (QoS 0)
      const tl = (body[0] << 8) | body[1];
      this.onPayload(body.slice(2 + tl));
    }
  }
  publish(bytes) {
    if (!this.up || !this.ws) return false;
    try { this.ws.send(packet(0x30, [...str(this.topic), ...bytes])); return true; } catch (e) { return false; }
  }
  close() { this.closed = true; clearInterval(this.ping); try { this.ws && this.ws.close(); } catch (e) { } }
}

/* ---------------- encrypted, de-duplicated channel over all brokers ---------------- */
export class Relay {
  /** role: 'host' or 'remote'; onMessage(msg); onStatus(nBrokersUp, nBrokers) */
  constructor({ key, role, brokers = BROKERS, onMessage = () => { }, onStatus = () => { } }) {
    Object.assign(this, { keyText: key, role, brokers, onMessage, onStatus, seen: new Map(), list: [] });
  }
  async start() {
    const raw = b64u.dec(this.keyText);
    if (raw.length !== 16) throw new Error('bad key');
    this.key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode('fsb-pmsg-topic:' + this.keyText)));
    this.topic = 'fsb/pmsg/' + hex(h).slice(0, 32);
    const status = () => this.onStatus(this.list.filter(b => b.up).length, this.list.length);
    this.list = this.brokers.map(cfg => new Broker(cfg, this.topic, p => this.receive(p), status));
    status();
    return this;
  }
  get up() { return this.list.some(b => b.up); }
  async send(msg) {
    if (!this.key) return 0;
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const body = enc.encode(JSON.stringify({ ...msg, from: this.role, ts: Date.now() }));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, this.key, body));
    const bytes = new Uint8Array(12 + ct.length); bytes.set(iv); bytes.set(ct, 12);
    this.seen.set(hex(iv), Date.now());                      // our own echo
    return this.list.reduce((n, b) => n + (b.publish(bytes) ? 1 : 0), 0);
  }
  async receive(bytes) {
    if (bytes.length < 29 || !this.key) return;
    const id = hex(bytes.subarray(0, 12)), now = Date.now();
    if (this.seen.has(id)) return;                           // same message through another broker
    this.seen.set(id, now);
    if (this.seen.size > 500) for (const [k, t] of this.seen) if (now - t > 120000) this.seen.delete(k);
    let msg;
    try { msg = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.subarray(0, 12) }, this.key, bytes.subarray(12)))); }
    catch (e) { return; }                                    // not ours or tampered
    if (!msg || msg.from === this.role || Math.abs(now - (msg.ts || 0)) > 600000) return;
    this.onMessage(msg);
  }
  close() { this.list.forEach(b => b.close()); }
}

// 2B şekiller için ortak çizim yardımcıları.
import { slideScale } from './plot.js';
import { h } from './ui.js';
export const FG = '#121212', MU = '#5c5c57', FA = '#93938d', LN = '#c4c4bd', GR = '#e8e8e2', RED = '#da291c', BLUE = '#3d6a99', GOLD = '#a07420', GREEN = '#4a7a49', MOR = '#8a5a9a';
/** katman renkleri: eklem, kavite, magnon, fonon, ışık */
export const KAT = [BLUE, GOLD, GREEN, MOR, RED], KATAD = ['eklem', 'kavite', 'magnon', 'fonon', 'ışık'];
export const FONT = '"Archivo",sans-serif', TAU = Math.PI * 2;
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const f = (v, d = 2) => (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d).replace('.', ',').replace('-', '−');
const RM = new URLSearchParams(location.search).has('reduce');

/** yeniden boyutlanınca kendini çizen tuval: draw(c, W, H) — ölçüler yazı ölçeğine bölünmüş birimde */
export function sahne(kap, cls, draw) {
  const cv = h('canvas', { class: 'plot ' + cls }), c = cv.getContext('2d'); kap.append(cv);
  const o = { cv, c, W: 0, H: 0, redraw() {
    const dpr = Math.min(devicePixelRatio || 1, 2), w = cv.clientWidth, hh = cv.clientHeight; if (!w || !hh) return; const k = slideScale(cv);
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(hh * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(hh * dpr); }
    c.setTransform(dpr * k, 0, 0, dpr * k, 0, 0); o.k = k; o.W = w / k; o.H = hh / k; c.clearRect(0, 0, o.W, o.H); c.lineCap = 'round'; c.lineJoin = 'round'; draw(c, o.W, o.H);
  } };
  new ResizeObserver(() => o.redraw()).observe(cv); return o;
}
/** yalnız slaytı ekrandayken çalışan canlandırma */
export function dongu(el, tick) {
  let last = performance.now(), T = 0;
  const on = () => { const s = el.closest('.slide'); return !s || s.classList.contains('cur'); };
  const fr = now => { if (!el.isConnected) return; const dt = Math.min(0.05, (now - last) / 1000); last = now; if (on()) { T += RM ? dt * .2 : dt; tick(T, dt); } requestAnimationFrame(fr); };
  requestAnimationFrame(fr);
}
export const yazi = (c, s, x, y, { col = FG, boy = 12, al = 'left', w = 500 } = {}) => { c.fillStyle = col; c.font = `${w} ${boy}px ${FONT}`; c.textAlign = al; c.textBaseline = 'middle'; c.fillText(s, x, y); };
export const cizgi = (c, pts, col = FG, w = 1.6, dash = []) => { c.strokeStyle = col; c.lineWidth = w; c.setLineDash(dash); c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.stroke(); c.setLineDash([]); };
export const egri = (c, fn, a, b, n, col, w = 2, dash) => cizgi(c, Array.from({ length: n + 1 }, (_, i) => fn(a + (b - a) * i / n)), col, w, dash);
export function ok(c, x0, y0, x1, y1, col = FG, w = 2, bas = 8) {
  const a = Math.atan2(y1 - y0, x1 - x0), L = Math.hypot(x1 - x0, y1 - y0); if (L < 0.8) return; const s = Math.min(bas, L * .6);
  c.strokeStyle = c.fillStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1 - s * .7 * Math.cos(a), y1 - s * .7 * Math.sin(a)); c.stroke();
  c.beginPath(); c.moveTo(x1, y1); c.lineTo(x1 - s * Math.cos(a - .42), y1 - s * Math.sin(a - .42)); c.lineTo(x1 - s * Math.cos(a + .42), y1 - s * Math.sin(a + .42)); c.closePath(); c.fill();
}
export const daire = (c, x, y, r, col, cizik) => { c.beginPath(); c.arc(x, y, r, 0, TAU); if (cizik) { c.strokeStyle = col; c.lineWidth = cizik; c.stroke(); } else { c.fillStyle = col; c.fill(); } };
/* devre simgeleri: hepsi dikey, (x, y0) → (x, y1) */
export function bobin(c, x, y0, y1, col = FG, n = 5, w = 1.8) { const L = y1 - y0, a = L * .18, r = (L - 2 * a) / n / 2; c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(x, y0); c.lineTo(x, y0 + a); for (let i = 0; i < n; i++) c.arc(x, y0 + a + r * (2 * i + 1), r, -Math.PI / 2, Math.PI / 2, false); c.moveTo(x, y1 - a); c.lineTo(x, y1); c.stroke(); }
export function kond(c, x, y0, y1, col = FG, en = 13, w = 1.8, ara = 7) { const m = (y0 + y1) / 2; cizgi(c, [[x, y0], [x, m - ara / 2]], col, w); cizgi(c, [[x, m + ara / 2], [x, y1]], col, w); cizgi(c, [[x - en, m - ara / 2], [x + en, m - ara / 2]], col, w + 1); cizgi(c, [[x - en, m + ara / 2], [x + en, m + ara / 2]], col, w + 1); return m; }
export function direnc(c, x, y0, y1, col = FG, w = 1.8) { const L = y1 - y0, a = L * .24, n = 6, s = (L - 2 * a) / n, p = [[x, y0], [x, y0 + a]]; for (let i = 0; i < n; i++) p.push([x + (i % 2 ? -5 : 5), y0 + a + s * (i + .5)]); p.push([x, y1 - a], [x, y1]); cizgi(c, p, col, w); }
export function eklem(c, x, y0, y1, col = FG, w = 1.8) { const m = (y0 + y1) / 2; cizgi(c, [[x, y0], [x, y1]], col, w); cizgi(c, [[x - 7, m - 7], [x + 7, m + 7]], col, w + .8); cizgi(c, [[x - 7, m + 7], [x + 7, m - 7]], col, w + .8); }
export function toprak(c, x, y, col = FG) { for (let i = 0; i < 3; i++) cizgi(c, [[x - 9 + 3 * i, y + 3.5 * i], [x + 9 - 3 * i, y + 3.5 * i]], col, 1.6); }
/** base64 → Uint8Array, JSON önbelleği */
export const coz = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const depo = {};
export const veri = ad => depo[ad] ??= fetch(new URL(`../veri/${ad}.json`, import.meta.url)).then(r => r.json());
/** 0..1 → tek renk tonu (açık → koyu) ya da −1..1 → mavi–gri–kırmızı */
export function ton(t, a = [244, 244, 241], b = [20, 56, 94]) { t = clamp(t, 0, 1); return [0, 1, 2].map(i => a[i] + (b[i] - a[i]) * t); }
export function ikili(t) { t = clamp(t, -1, 1); return t < 0 ? ton(-t, [240, 239, 235], [35, 80, 130]) : ton(t, [240, 239, 235], [190, 32, 22]); }
/** nx×ny değer dizisini tuvale resim olarak bas */
export function resim(c, nx, ny, val, renk, x, y, w, hh, keskin) {
  const t = resim.t ??= document.createElement('canvas'); t.width = nx; t.height = ny; const g = t.getContext('2d'), im = g.createImageData(nx, ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const v = val(i, ny - 1 - j), k = 4 * (j * nx + i); if (v == null) { im.data[k + 3] = 0; continue; } const r = renk(v); im.data[k] = r[0]; im.data[k + 1] = r[1]; im.data[k + 2] = r[2]; im.data[k + 3] = 255; }
  g.putImageData(im, 0, 0); c.imageSmoothingEnabled = !keskin; c.drawImage(t, x, y, w, hh);
}

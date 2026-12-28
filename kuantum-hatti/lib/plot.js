// Small canvas plotting library, light theme matching the site.
//   const p = new Plot(canvas, { x: { min, max, label, log }, y: { min, max, label }, y2: {...}? });
//   p.draw({ series: [{ data: [[x, y], ...], color, width, dash, fill, label, y2 }], marks: [...] });
// marks: { type: 'vline', x, color, dash, label } | { type: 'hline', y, ... } | { type: 'point', x, y, r, color, label }
//        | { type: 'text', x, y, text, color, align } | { type: 'band', x0, x1, color } | { type: 'hband', y0, y1, color }
//        | { type: 'arrow', x0, y0, x1, y1, color }
// Any label/text may be {tr, en}. Hovering shows a crosshair with the series values (opts.hover !== false).
import { t, onLang, lang } from './i18n.js';

export const COLORS = ['#121212', '#da291c', '#3d6a99', '#b8892f', '#93938d', '#5b8a5a'];
const FG = '#121212', MUTED = '#5c5c57', FAINT = '#93938d', GRID = '#e8e8e2', AXIS = '#c4c4bd';
const FONT = '"Archivo",-apple-system,"Segoe UI",Helvetica,Arial,sans-serif';

function niceStep(range, n) { const raw = range / Math.max(1, n), p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p; return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p; }
export function fmtTick(v, step) {
  const d = Math.max(0, -Math.floor(Math.log10(Math.abs(step) || 1) + 1e-9));
  const s = Math.abs(v) < step / 1e6 ? '0' : v.toFixed(Math.min(d, 6));
  return lang() === 'tr' ? s.replace('.', ',').replace('-', '−') : s.replace('-', '−');
}

/** Plot magnification on a slide: tied to the slide's type size, a little less when plots are stacked. */
export function slideScale(cv) {
  const s = cv.closest && cv.closest('.slide'); if (!s) return 1;
  const f = parseFloat(getComputedStyle(s).fontSize) || 16, np = parseFloat(getComputedStyle(cv).getPropertyValue('--np')) || 1;
  return Math.max(1, Math.min(2.6, f / 16 * (np >= 3 ? 0.78 : np === 2 ? 0.88 : 1)));
}

export class Plot {
  constructor(canvas, cfg = {}) {
    this.cv = canvas; this.cfg = cfg; this.last = null; this.hx = null;
    this.ctx = canvas.getContext('2d');
    new ResizeObserver(() => this.redraw()).observe(canvas);
    onLang(() => this.redraw());
    if (cfg.hover !== false) {
      canvas.addEventListener('pointermove', e => { const r = canvas.getBoundingClientRect(); this.hx = (e.clientX - r.left) * (this.lw || r.width) / r.width; this.redraw(); });
      canvas.addEventListener('pointerleave', () => { this.hx = null; this.redraw(); });
    }
  }
  setAxes(cfg) { Object.assign(this.cfg, cfg); this.redraw(); }
  redraw() { if (this.last) this.draw(this.last); }

  _range(ax, vals) {
    let { min, max } = ax;
    if (min == null || max == null) {
      const v = vals.filter(isFinite); let a = v.length ? Math.min(...v) : 0, b = v.length ? Math.max(...v) : 1;
      if (a === b) { a -= 1; b += 1; }
      const pad = (b - a) * 0.06;
      if (min == null) min = ax.zero && a >= 0 ? 0 : a - pad;
      if (max == null) max = b + pad;
    }
    return [min, max];
  }
  draw(spec) {
    this.last = spec;
    // on a slide the whole plot (type, margins, strokes) is drawn larger: k logical px per CSS px
    const cv = this.cv, dpr = Math.min(devicePixelRatio || 1, 2), CW = cv.clientWidth, CH = cv.clientHeight; if (!CW || !CH) return;
    const k = slideScale(cv), W = CW / k, H = CH / k; this.lw = W;
    if (cv.width !== Math.round(CW * dpr) || cv.height !== Math.round(CH * dpr)) { cv.width = Math.round(CW * dpr); cv.height = Math.round(CH * dpr); }
    const c = this.ctx; c.setTransform(dpr * k, 0, 0, dpr * k, 0, 0); c.clearRect(0, 0, W, H);
    const cfg = this.cfg, xa = cfg.x || {}, ya = cfg.y || {}, y2a = cfg.y2;
    const series = (spec.series || []).filter(s => s && s.data && s.data.length);
    const xs = [], ys = [], y2s = [];
    for (const s of series) for (const p of s.data) { xs.push(p[0]); (s.y2 ? y2s : ys).push(p[1]); }
    const [x0, x1] = this._range(xa, xs), [y0, y1] = this._range(ya, ys), [z0, z1] = y2a ? this._range(y2a, y2s) : [0, 1];
    const L = cfg.padL ?? 58, R = y2a ? 58 : (cfg.padR ?? 16), T = cfg.padT ?? 14, B = cfg.padB ?? 42;
    const pw = W - L - R, ph = H - T - B;
    const lx = v => Math.log10(Math.max(v, 1e-12));
    const X = xa.log ? v => L + (lx(v) - lx(x0)) / (lx(x1) - lx(x0)) * pw : v => L + (v - x0) / (x1 - x0) * pw;
    const Y = ya.log ? v => T + ph - (lx(v) - lx(y0)) / (lx(y1) - lx(y0)) * ph : v => T + ph - (v - y0) / (y1 - y0) * ph;
    const Y2 = v => T + ph - (v - z0) / (z1 - z0) * ph;
    this.map = { X, Y, Y2, L, T, pw, ph, x0, x1, y0, y1, W, H };
    c.font = `400 11.5px ${FONT}`; c.textBaseline = 'middle';
    // grid and ticks
    const ticks = (a, b, log, n) => {
      if (log) { const out = []; for (let e = Math.floor(lx(a)); e <= Math.ceil(lx(b)); e++) { const v = Math.pow(10, e); if (v >= a * 0.999 && v <= b * 1.001) out.push([v, Math.abs(e) >= 4 ? `1e${e}` : fmtTick(v, v)]); } return out; }
      const st = niceStep(b - a, n), out = []; for (let v = Math.ceil(a / st - 1e-9) * st; v <= b + st * 1e-9; v += st) out.push([v, fmtTick(v, st)]); return out;
    };
    c.strokeStyle = GRID; c.lineWidth = 1; c.fillStyle = MUTED;
    for (const [v, s] of ticks(y0, y1, ya.log, Math.max(3, Math.round(ph / 55)))) { const y = Math.round(Y(v)) + 0.5; c.beginPath(); c.moveTo(L, y); c.lineTo(L + pw, y); c.stroke(); c.textAlign = 'right'; c.fillText(ya.fmt ? ya.fmt(v) : s, L - 7, y); }
    for (const [v, s] of ticks(x0, x1, xa.log, Math.max(3, Math.round(pw / 80)))) { const x = Math.round(X(v)) + 0.5; c.beginPath(); c.moveTo(x, T); c.lineTo(x, T + ph); c.stroke(); c.textAlign = 'center'; c.fillText(xa.fmt ? xa.fmt(v) : s, x, T + ph + 14); }
    if (y2a) { c.fillStyle = y2a.color || COLORS[1]; for (const [v, s] of ticks(z0, z1, false, Math.max(3, Math.round(ph / 55)))) { c.textAlign = 'left'; c.fillText(s, L + pw + 7, Y2(v)); } }
    c.strokeStyle = AXIS; c.beginPath(); c.moveTo(L + 0.5, T); c.lineTo(L + 0.5, T + ph + 0.5); c.lineTo(L + pw, T + ph + 0.5); c.stroke();
    // axis labels
    c.fillStyle = MUTED; c.font = `500 11px ${FONT}`;
    if (xa.label) { c.textAlign = 'center'; c.fillText(t(xa.label), L + pw / 2, H - 10); }
    if (ya.label) { c.save(); c.translate(13, T + ph / 2); c.rotate(-Math.PI / 2); c.textAlign = 'center'; c.fillText(t(ya.label), 0, 0); c.restore(); }
    if (y2a && y2a.label) { c.save(); c.translate(W - 11, T + ph / 2); c.rotate(Math.PI / 2); c.textAlign = 'center'; c.fillStyle = y2a.color || COLORS[1]; c.fillText(t(y2a.label), 0, 0); c.restore(); }
    c.save(); c.beginPath(); c.rect(L, T - 2, pw, ph + 4); c.clip();
    const marks = spec.marks || [];
    // bands under the data
    for (const m of marks) {
      if (m.type === 'band') { c.fillStyle = m.color || 'rgba(218,41,28,.07)'; c.fillRect(X(m.x0), T, X(m.x1) - X(m.x0), ph); }
      if (m.type === 'hband') { c.fillStyle = m.color || 'rgba(218,41,28,.07)'; c.fillRect(L, Y(m.y1), pw, Y(m.y0) - Y(m.y1)); }
    }
    series.forEach((s, i) => {
      const col = s.color || COLORS[i % COLORS.length], YY = s.y2 ? Y2 : Y;
      if (s.fill) {
        c.beginPath(); s.data.forEach((p, k) => { const x = X(p[0]), y = YY(p[1]); k ? c.lineTo(x, y) : c.moveTo(x, y); });
        c.lineTo(X(s.data[s.data.length - 1][0]), YY(Math.max(y0, 0))); c.lineTo(X(s.data[0][0]), YY(Math.max(y0, 0))); c.closePath();
        c.fillStyle = s.fillColor || (col + '22'); c.fill();
      }
      if (s.bars) {
        c.fillStyle = s.fillColor || col + '55'; c.strokeStyle = col; const w = s.bars;
        for (const p of s.data) { const xa_ = X(p[0] - w / 2), xb = X(p[0] + w / 2), y = YY(p[1]), yb = YY(Math.max(y0, 0)); c.fillRect(xa_, y, xb - xa_ - 1, yb - y); }
        return;
      }
      c.beginPath(); c.strokeStyle = col; c.lineWidth = s.width || 2; c.setLineDash(s.dash || []); c.lineJoin = 'round';
      let pen = false;
      for (const p of s.data) { if (!isFinite(p[1])) { pen = false; continue; } const x = X(p[0]), y = YY(p[1]); pen ? c.lineTo(x, y) : c.moveTo(x, y); pen = true; }
      c.stroke(); c.setLineDash([]);
    });
    for (const m of marks) {
      const col = m.color || FG; c.strokeStyle = col; c.fillStyle = col; c.lineWidth = m.width || 1.2; c.setLineDash(m.dash || []);
      if (m.type === 'vline') { const x = X(m.x); c.beginPath(); c.moveTo(x, T); c.lineTo(x, T + ph); c.stroke(); if (m.label) { c.setLineDash([]); c.font = `500 11px ${FONT}`; c.textAlign = m.align || 'left'; c.fillText(t(m.label), x + (m.align === 'right' ? -5 : 5), T + 10 + (m.dyl || 0)); } }
      if (m.type === 'hline') { const y = (m.y2 ? Y2 : Y)(m.y); c.beginPath(); c.moveTo(L, y); c.lineTo(L + pw, y); c.stroke(); if (m.label) { c.setLineDash([]); c.font = `500 11px ${FONT}`; c.textAlign = 'right'; c.fillText(t(m.label), L + pw - 4, y - 8); } }
      if (m.type === 'point') { c.setLineDash([]); c.beginPath(); c.arc(X(m.x), (m.y2 ? Y2 : Y)(m.y), m.r || 4.5, 0, Math.PI * 2); m.hollow ? c.stroke() : c.fill(); if (m.label) { c.font = `500 11.5px ${FONT}`; c.textAlign = m.align || 'left'; c.fillText(t(m.label), X(m.x) + (m.align === 'right' ? -9 : 9), (m.y2 ? Y2 : Y)(m.y) - 10); } }
      if (m.type === 'text') { c.setLineDash([]); c.font = `${m.weight || 500} ${m.size || 11.5}px ${FONT}`; c.textAlign = m.align || 'left'; c.fillText(t(m.text), X(m.x), Y(m.y)); }
      if (m.type === 'arrow') { c.setLineDash([]); const ax = X(m.x0), ay = Y(m.y0), bx = X(m.x1), by = Y(m.y1), a = Math.atan2(by - ay, bx - ax); c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke(); c.beginPath(); c.moveTo(bx, by); c.lineTo(bx - 8 * Math.cos(a - 0.4), by - 8 * Math.sin(a - 0.4)); c.lineTo(bx - 8 * Math.cos(a + 0.4), by - 8 * Math.sin(a + 0.4)); c.closePath(); c.fill(); }
      c.setLineDash([]);
    }
    c.restore();
    // legend
    const leg = series.filter(s => s.label);
    if (leg.length && cfg.legend !== false) {
      c.font = `400 11.5px ${FONT}`; let lx_ = L + 10, ly = T + 10;
      if (cfg.legendPos === 'right') { const w = Math.max(...leg.map(s => c.measureText(t(s.label)).width)) + 30; lx_ = L + pw - w; }
      if (cfg.legendPos === 'center') { const w = Math.max(...leg.map(s => c.measureText(t(s.label)).width)) + 24; lx_ = L + (pw - w) / 2; }
      for (const s of leg) {
        const col = s.color || COLORS[series.indexOf(s) % COLORS.length];
        c.strokeStyle = col; c.lineWidth = s.width || 2; c.setLineDash(s.dash || []); c.beginPath(); c.moveTo(lx_, ly); c.lineTo(lx_ + 18, ly); c.stroke(); c.setLineDash([]);
        c.fillStyle = FG; c.textAlign = 'left'; c.fillText(t(s.label), lx_ + 24, ly); ly += 16;
      }
    }
    // hover crosshair
    if (this.hx != null && this.hx > L && this.hx < L + pw && series.length) {
      const hx = this.hx, xv = xa.log ? Math.pow(10, lx(x0) + (hx - L) / pw * (lx(x1) - lx(x0))) : x0 + (hx - L) / pw * (x1 - x0);
      c.strokeStyle = 'rgba(18,18,18,.35)'; c.lineWidth = 1; c.beginPath(); c.moveTo(hx + 0.5, T); c.lineTo(hx + 0.5, T + ph); c.stroke();
      const rows = [[(xa.hoverLabel ? t(xa.hoverLabel) : (xa.label ? t(xa.label) : 'x')), fmtTick(xv, Math.abs(xv) / 1000 || 1e-3), FAINT]];
      series.forEach((s, i) => {
        if (s.bars || s.noHover) return; const d = s.data; let k = d.findIndex(p => p[0] >= xv); if (k < 0) return; if (k === 0) k = 1;
        const a = d[k - 1], b = d[k]; if (!a || !b || b[0] === a[0]) return; const yv = a[1] + (b[1] - a[1]) * (xv - a[0]) / (b[0] - a[0]); if (!isFinite(yv)) return;
        const col = s.color || COLORS[i % COLORS.length]; c.fillStyle = col; c.beginPath(); c.arc(hx, (s.y2 ? Y2 : Y)(yv), 3, 0, 7); c.fill();
        rows.push([s.label ? t(s.label) : '', fmtTick(yv, Math.abs(yv) / 1000 || 1e-3), col]);
      });
      c.font = `400 11.5px ${FONT}`; const w = Math.max(...rows.map(r => c.measureText(`${r[0]}  ${r[1]}`).width)) + 16, h = rows.length * 16 + 8;
      const bx = hx + 12 + w > L + pw ? hx - 12 - w : hx + 12, by = T + 6;
      c.fillStyle = 'rgba(255,255,255,.94)'; c.strokeStyle = AXIS; c.fillRect(bx, by, w, h); c.strokeRect(bx + 0.5, by + 0.5, w - 1, h - 1);
      rows.forEach((r, i) => { c.fillStyle = r[2]; c.textAlign = 'left'; c.fillText(r[0], bx + 8, by + 12 + i * 16); c.fillStyle = FG; c.textAlign = 'right'; c.fillText(r[1], bx + w - 8, by + 12 + i * 16); });
    }
  }
}

/** Convenience: sample f over [a, b] with n points. */
export const sample = (f, a, b, n = 200) => Array.from({ length: n + 1 }, (_, i) => { const x = a + (b - a) * i / n; return [x, f(x)]; });

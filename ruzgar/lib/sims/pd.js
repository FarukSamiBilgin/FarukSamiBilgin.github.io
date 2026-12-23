// Interactive figures for the PMSG and reactive-power slides (ruzgar/pmsg/).
// One module, many mount functions; lib/sims/pd-*.js re-export them so the deck can mount them by name.
// Example machine throughout: a 5 MW direct-drive PMSG turbine (rotor radius 63 m, 40 pole pairs, 690 V),
// converter rating 5.5 MVA. Schematic teaching models, not a specific product.
import { Plot, slideScale } from '../plot.js';
import { controls, readout, figure, h } from '../ui.js';

const FG = '#121212', MU = '#5c5c57', FA = '#93938d', LN = '#c4c4bd', GR = '#e8e8e2', RED = '#da291c', BLUE = '#3d6a99', GOLD = '#b8892f', GREEN = '#5b8a5a';
const PH = [RED, GOLD, BLUE];                 // phase a, b, c
const TAU = Math.PI * 2, D2R = Math.PI / 180;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const f = (v, d = 2) => (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d).replace('.', ',').replace('-', '−');
const RM = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- shared: the example turbine ---------- */
export const T5 = { rho: 1.225, R: 63, Pr: 5e6, nmax: 12.1, p: 40, eg: 0.96, ec: 0.975, et: 0.99, vin: 3, vout: 25, V: 690, Smax: 5.5e6, psif: 11, J: 3.8e7 };
export function cp(l, b = 0) {
  if (l <= 0.1) return 0;
  const li = 1 / (1 / (l + 0.08 * b) - 0.035 / (b ** 3 + 1));
  return Math.max(0, 0.5176 * (116 / li - 0.4 * b - 5) * Math.exp(-21 / li) + 0.0068 * l);
}
let LOPT = 8, CPMAX = 0; for (let l = 4; l < 12; l += 0.01) { const c = cp(l); if (c > CPMAX) { CPMAX = c; LOPT = l; } }
export { LOPT, CPMAX };
const ETA = T5.eg * T5.ec * T5.et;
/** operating point of the example turbine at wind speed v (MPPT, speed limit, pitch above rated) */
export function turb(v) {
  const A = Math.PI * T5.R ** 2, wmax = T5.nmax * TAU / 60, Pw = 0.5 * T5.rho * A * v ** 3;
  if (v < T5.vin || v > T5.vout) return { v, w: 0, n: 0, l: 0, b: 0, c: 0, Pw, Pm: 0, Pg: 0, Pdc: 0, Pe: 0, fe: 0 };
  const w = Math.min(LOPT * v / T5.R, wmax), l = w * T5.R / v; let b = 0, c = cp(l, 0), Pm = Pw * c;
  const Pmr = T5.Pr / ETA;
  if (Pm > Pmr) { let lo = 0, hi = 35; for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (Pw * cp(l, m) > Pmr) lo = m; else hi = m; } b = (lo + hi) / 2; Pm = Pmr; c = Pmr / Pw; }
  const n = w * 60 / TAU;
  return { v, w, n, l, b, c, Pw, Pm, Pg: Pm * T5.eg, Pdc: Pm * T5.eg * T5.ec, Pe: Pm * ETA, fe: T5.p * n / 60 };
}

/* ---------- shared: drawing helpers ---------- */
/** a canvas that redraws itself on resize; draw(c, W, H, k) with k the slide type scale */
function stage(F, cls, draw) {
  const cv = F.canvas(cls), c = cv.getContext('2d');
  const go = () => {
    const dpr = Math.min(devicePixelRatio || 1, 2), w = cv.clientWidth, hh = cv.clientHeight; if (!w || !hh) return;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(hh * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(hh * dpr); }
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, hh);
    draw(c, w, hh, slideScale(cv));
  };
  new ResizeObserver(go).observe(cv);
  return { cv, c, redraw: go };
}
/** animation that only runs while its slide is on screen */
function loop(el, tick) {
  let last = performance.now(), T = 0;
  const on = () => { const s = el.closest('.slide'); return s ? s.classList.contains('cur') : el.offsetParent !== null; };
  const fr = now => {
    if (!el.isConnected) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (on()) { T += RM ? dt * 0.25 : dt; tick(T, dt); }
    requestAnimationFrame(fr);
  };
  requestAnimationFrame(fr);
}
const font = (k, s = 12, w = 400) => `${w} ${s * k}px "Archivo",-apple-system,"Segoe UI",Helvetica,Arial,sans-serif`;
function txt(c, s, x, y, { k = 1, size = 12, w = 400, color = FG, align = 'center', base = 'middle', mw = 0 } = {}) { c.font = font(k, size, w); if (mw > 0) { const tw = c.measureText(s).width; if (tw > mw) c.font = font(k, size * mw / tw, w); } c.fillStyle = color; c.textAlign = align; c.textBaseline = base; c.fillText(s, x, y); }
function arrow(c, x0, y0, x1, y1, color = FG, wd = 1.6, hd = 8) {
  const a = Math.atan2(y1 - y0, x1 - x0);
  c.strokeStyle = color; c.fillStyle = color; c.lineWidth = wd; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1 - Math.cos(a) * hd * 0.6, y1 - Math.sin(a) * hd * 0.6); c.stroke();
  c.beginPath(); c.moveTo(x1, y1); c.lineTo(x1 - hd * Math.cos(a - 0.4), y1 - hd * Math.sin(a - 0.4)); c.lineTo(x1 - hd * Math.cos(a + 0.4), y1 - hd * Math.sin(a + 0.4)); c.closePath(); c.fill();
}
function rrect(c, x, y, w, hh, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + hh, r); c.arcTo(x + w, y + hh, x, y + hh, r); c.arcTo(x, y + hh, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
const MW = v => f(v / 1e6, 2) + ' MW';

/* ====================================================================================
   S3 · the energy chain, wind to grid
   ==================================================================================== */
export function chain(el) {
  const F = figure(el);
  const st = controls(F.box, [{ key: 'v', label: 'Rüzgâr hızı', min: 0, max: 26, step: 0.1, value: 9, unit: 'm/s', fmt: v => f(v, 1) }], () => upd());
  const ro = readout(F.box);
  let O = turb(st.v), dots = [];
  const S = stage(F, 'tall', (c, W, H, k) => {
    const names = ['Rüzgâr', 'Kanatlar', 'PMSG', 'AC–DC–AC', 'Trafo + şebeke'], subs = ['kinetik enerji', 'mekanik tork', '3 faz AC', 'dönüştürücü', '50 Hz'];
    const vals = [O.Pw, O.Pm, O.Pg, O.Pdc, O.Pe], cols = [BLUE, GREEN, RED, GOLD, FG];
    const n = 5, gap = W * 0.035, bw = (W - gap * (n + 1)) / n, bh = Math.min(H * 0.34, 120 * k), y = H * 0.18;
    for (let i = 0; i < n; i++) {
      const x = gap + i * (bw + gap);
      rrect(c, x, y, bw, bh, 10 * k); c.fillStyle = '#fff'; c.fill(); c.strokeStyle = i === 2 ? RED : LN; c.lineWidth = i === 2 ? 2 : 1.2; c.stroke();
      txt(c, names[i], x + bw / 2, y + bh * 0.36, { k, size: 15, w: 500, mw: bw * 0.88 });
      txt(c, subs[i], x + bw / 2, y + bh * 0.66, { k, size: 11.5, color: MU, mw: bw * 0.88 });
      const P = vals[i], hb = Math.max(2, (H * 0.36) * Math.min(1, P / 12e6));
      c.fillStyle = cols[i]; c.globalAlpha = 0.85; c.fillRect(x + bw * 0.25, H * 0.94 - hb, bw * 0.5, hb); c.globalAlpha = 1;
      txt(c, P >= 1e5 ? MW(P) : f(P / 1e3, 0) + ' kW', x + bw / 2, H * 0.94 - hb - 10 * k, { k, size: 13, w: 500 });
      if (i < n - 1) arrow(c, x + bw + 3, y + bh / 2, x + bw + gap - 3, y + bh / 2, FA, 1.4, 7 * k);
    }
    for (const d of dots) { c.fillStyle = d.c; c.beginPath(); c.arc(d.x, y + bh + 12 * k + d.o * 10 * k, 3 * k, 0, TAU); c.fill(); }
  });
  function upd() {
    O = turb(st.v);
    ro.set([
      { k: 'Cₚ', v: f(O.c, 3) }, { k: 'λ', v: f(O.l, 1) }, { k: 'Rotor', v: f(O.n, 1) + ' dev/dk' },
      { k: 'fₑ (p = 40)', v: f(O.fe, 1) + ' Hz' }, { k: 'Kanat açısı β', v: f(O.b, 1) + '°', hi: O.b > 0.1 },
      { k: 'Şebekeye', v: MW(O.Pe), hi: true }
    ]);
    S.redraw();
  }
  loop(el, (T, dt) => {
    const W = S.cv.clientWidth, rate = O.Pe / 5e6;
    if (Math.random() < rate * 0.9) dots.push({ x: W * 0.03, o: Math.random() - 0.5, c: BLUE });
    for (const d of dots) { d.x += dt * W * 0.16 * (0.4 + rate); const seg = d.x / W; d.c = seg < 0.2 ? BLUE : seg < 0.4 ? GREEN : seg < 0.6 ? RED : seg < 0.8 ? GOLD : FG; }
    dots = dots.filter(d => d.x < W * 0.97); S.redraw();
  });
  upd();
}

/* ====================================================================================
   S4 · mechanical power, P = ½ ρ A Cp v³
   ==================================================================================== */
export function power(el) {
  const F = figure(el);
  const st = controls(F.box, [
    { key: 'v', label: 'Rüzgâr hızı v', min: 0, max: 15, step: 0.1, value: 6, unit: 'm/s', fmt: v => f(v, 1) },
    { key: 'R', label: 'Kanat yarıçapı R', min: 20, max: 90, step: 1, value: 63, unit: 'm', fmt: v => f(v, 0) },
    { key: 'cp', label: 'Güç katsayısı Cₚ', min: 0.1, max: 0.593, step: 0.001, value: 0.45, fmt: v => f(v, 3) },
    { key: 'rho', label: 'Hava yoğunluğu ρ', min: 1.0, max: 1.3, step: 0.005, value: 1.225, unit: 'kg/m³', fmt: v => f(v, 3) }
  ], () => draw());
  const cv = F.canvas('tall'), ro = readout(F.box);
  const p = new Plot(cv, { x: { min: 0, max: 15, label: 'Rüzgâr hızı v (m/s)' }, y: { min: 0, label: 'Güç (MW)' }, legendPos: 'left' });
  function draw() {
    const A = Math.PI * st.R ** 2, Pw = v => 0.5 * st.rho * A * v ** 3 / 1e6, Pm = v => Pw(v) * st.cp, Pb = v => Pw(v) * 16 / 27;
    const xs = []; for (let i = 0; i <= 150; i++) xs.push(i * 0.1);
    const v2 = Math.min(15, st.v * 2), marks = [{ type: 'point', x: st.v, y: Pm(st.v), r: 7, color: RED, label: `${f(Pm(st.v), 2)} MW` }];
    if (st.v > 0.5 && st.v * 2 <= 15) marks.push({ type: 'point', x: v2, y: Pm(v2), r: 7, color: BLUE, label: `2v → ×8 = ${f(Pm(v2), 2)} MW`, align: 'right' }, { type: 'arrow', x0: st.v, y0: Pm(st.v), x1: v2, y1: Pm(v2), color: BLUE });
    p.draw({ series: [
      { data: xs.map(v => [v, Pw(v)]), color: FA, dash: [5, 4], width: 1.4, label: 'Rüzgârın gücü ½ρAv³' },
      { data: xs.map(v => [v, Pb(v)]), color: GOLD, dash: [2, 3], width: 1.4, label: 'Betz sınırı (16/27)' },
      { data: xs.map(v => [v, Pm(v)]), color: FG, width: 2.6, label: 'Rotor gücü Pₘ' }
    ], marks });
    ro.set([
      { k: 'Rotor alanı A = πR²', v: f(A, 0) + ' m²' }, { k: 'Rüzgârın gücü', v: f(Pw(st.v), 2) + ' MW' },
      { k: 'Pₘ', v: f(Pm(st.v), 2) + ' MW', hi: true }, { k: 'Cₚ / Betz', v: f(st.cp / (16 / 27) * 100, 0) + ' %' }
    ]);
  }
  draw();
}

/* ====================================================================================
   S5 · variable speed and MPPT: Cp(λ, β) and the power–speed curves
   ==================================================================================== */
export function mppt(el) {
  const F = figure(el);
  const st = controls(F.box, [
    { key: 'v', label: 'Rüzgâr hızı', min: 3, max: 16, step: 0.1, value: 8, unit: 'm/s', fmt: v => f(v, 1) },
    { key: 'b', label: 'Kanat açısı β', min: 0, max: 20, step: 0.5, value: 0, unit: '°', fmt: v => f(v, 1) },
    { key: 'mode', type: 'seg', label: 'Rotor hızı', options: [{ v: 'mppt', label: 'MPPT (değişken hız)' }, { v: 'fix', label: 'Sabit hız 12,1 dev/dk' }], value: 'mppt' }
  ], () => draw());
  const row = h('div', { class: 'figrow' }); F.box.append(row);
  const c1 = h('canvas', { class: 'plot' }), c2 = h('canvas', { class: 'plot' }); row.append(c1, c2);
  const ro = readout(F.box);
  const p1 = new Plot(c1, { x: { min: 0, max: 14, label: 'Uç hız oranı λ = ωR/v' }, y: { min: 0, max: 0.6, label: 'Cₚ' }, legendPos: 'left' });
  const p2 = new Plot(c2, { x: { min: 0, max: 14, label: 'Rotor hızı (dev/dk)' }, y: { min: 0, max: 6.5, label: 'Pₘ (MW)' }, legendPos: 'left' });
  function draw() {
    const A = Math.PI * T5.R ** 2, wmax = T5.nmax * TAU / 60;
    const w = st.mode === 'mppt' ? Math.min(LOPT * st.v / T5.R, wmax) : wmax, l = w * T5.R / st.v, c = cp(l, st.b);
    const Pm = Math.min(0.5 * T5.rho * A * st.v ** 3 * c, 7e6) / 1e6, n = w * 60 / TAU;
    const L = []; for (let i = 1; i <= 140; i++) L.push(i * 0.1);
    const s1 = [{ data: L.map(x => [x, cp(x, 0)]), color: FA, width: 1.3, dash: [5, 4], label: 'β = 0°' }];
    if (st.b > 0) s1.push({ data: L.map(x => [x, cp(x, st.b)]), color: FG, width: 2.4, label: `β = ${f(st.b, 1)}°` });
    p1.draw({ series: s1, marks: [{ type: 'hline', y: 16 / 27, color: GOLD, dash: [2, 3], label: 'Betz 0,593' }, { type: 'vline', x: LOPT, color: GREEN, dash: [4, 4], label: `λ_opt ≈ ${f(LOPT, 1)}` }, { type: 'point', x: l, y: c, r: 7, color: RED }] });
    const s2 = [];
    for (const vv of [5, 6, 7, 8, 9, 10, 11]) {
      const d = []; for (let i = 1; i <= 140; i++) { const nn = i * 0.1, ww = nn * TAU / 60; d.push([nn, 0.5 * T5.rho * A * vv ** 3 * cp(ww * T5.R / vv, st.b) / 1e6]); }
      s2.push({ data: d, color: vv === Math.round(st.v) ? BLUE : LN, width: vv === Math.round(st.v) ? 2 : 1.1, label: vv === 5 ? 'v = 5…11 m/s' : undefined, noHover: true });
    }
    const loc = []; for (let i = 0; i <= 121; i++) { const nn = i * 0.1, ww = nn * TAU / 60; loc.push([nn, 0.5 * T5.rho * A * CPMAX * (ww * T5.R / LOPT) ** 3 / 1e6]); }
    s2.push({ data: loc, color: GREEN, width: 2.4, label: 'MPPT eğrisi' });
    p2.draw({ series: s2, marks: [{ type: 'vline', x: T5.nmax, color: FA, dash: [3, 3], label: 'hız sınırı', align: 'right', dyl: 44 }, { type: 'point', x: n, y: Pm, r: 7, color: RED }] });
    ro.set([{ k: 'λ', v: f(l, 2) }, { k: 'Cₚ', v: f(c, 3), hi: true }, { k: 'Rotor hızı', v: f(n, 1) + ' dev/dk' }, { k: 'Pₘ', v: f(Pm, 2) + ' MW', hi: true }, { k: 'Cₚ / Cₚ,max', v: f(c / CPMAX * 100, 0) + ' %' }]);
  }
  draw();
}

/* ====================================================================================
   S6 · PMSG cross-section: magnets on the rotor, three-phase winding in the stator
   ==================================================================================== */
function drawMachine(c, cx, cy, Ro, p, th, k, { labels = true, flux = true, coils = true } = {}) {
  const Ri = Ro * 0.74, Rr = Ri * 0.94, Rm = Rr * 0.86, Rsh = Rr * 0.22, Ns = 6 * p;
  // stator yoke with slots
  c.fillStyle = '#d9d8d1'; c.beginPath(); c.arc(cx, cy, Ro, 0, TAU); c.arc(cx, cy, Ri, 0, TAU, true); c.fill();
  c.strokeStyle = '#9b9a93'; c.lineWidth = 1; c.beginPath(); c.arc(cx, cy, Ro, 0, TAU); c.stroke();
  const seq = [[0, 1], [2, -1], [1, 1], [0, -1], [2, 1], [1, -1]];      // a, −c, b, −a, c, −b
  for (let s = 0; s < Ns; s++) {
    const a = s / Ns * TAU - Math.PI / 2, w = TAU / Ns * 0.5, r0 = Ri, r1 = Ri + (Ro - Ri) * 0.55;
    c.beginPath(); c.arc(cx, cy, r1, a - w / 2, a + w / 2); c.arc(cx, cy, r0, a + w / 2, a - w / 2, true); c.closePath();
    const [ph, sg] = seq[s % 6];
    c.fillStyle = coils ? PH[ph] : '#fff'; c.globalAlpha = coils ? 0.85 : 1; c.fill(); c.globalAlpha = 1;
    if (coils) { const rm = (r0 + r1) / 2, x = cx + rm * Math.cos(a), y = cy + rm * Math.sin(a); c.fillStyle = '#fff'; c.strokeStyle = '#fff'; c.lineWidth = 1.4 * k;
      if (sg > 0) { c.beginPath(); c.arc(x, y, 1.8 * k, 0, TAU); c.fill(); } else { const d = 2.6 * k; c.beginPath(); c.moveTo(x - d, y - d); c.lineTo(x + d, y + d); c.moveTo(x + d, y - d); c.lineTo(x - d, y + d); c.stroke(); } }
  }
  // rotor iron, magnets, shaft
  c.fillStyle = '#4a4a47'; c.beginPath(); c.arc(cx, cy, Rm, 0, TAU); c.fill();
  for (let m = 0; m < 2 * p; m++) {
    const a0 = th + m / (2 * p) * TAU - Math.PI / 2 - TAU / (4 * p) * 0.86, a1 = a0 + TAU / (2 * p) * 0.86;
    c.beginPath(); c.arc(cx, cy, Rr, a0, a1); c.arc(cx, cy, Rm, a1, a0, true); c.closePath();
    c.fillStyle = m % 2 ? BLUE : RED; c.fill();
    const am = (a0 + a1) / 2; txt(c, m % 2 ? 'S' : 'N', cx + (Rr + Rm) / 2 * Math.cos(am), cy + (Rr + Rm) / 2 * Math.sin(am), { k, size: p > 3 ? 9 : 12, w: 600, color: '#fff' });
    if (flux) { const dir = m % 2 ? -1 : 1, r0 = Rr + 2, r1 = Ri - 2, x0 = cx + (dir > 0 ? r0 : r1) * Math.cos(am), y0 = cy + (dir > 0 ? r0 : r1) * Math.sin(am), x1 = cx + (dir > 0 ? r1 : r0) * Math.cos(am), y1 = cy + (dir > 0 ? r1 : r0) * Math.sin(am); if (Ri - Rr > 8) arrow(c, x0, y0, x1, y1, '#ffffff', 1.2, 4 * k); }
  }
  c.fillStyle = '#8c8b85'; c.beginPath(); c.arc(cx, cy, Rsh, 0, TAU); c.fill();
  c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Rsh * Math.cos(th - Math.PI / 2), cy + Rsh * Math.sin(th - Math.PI / 2)); c.stroke();
  return { Ri, Rr, Rm };
}
export function cross(el) {
  const F = figure(el);
  const st = controls(F.box, [
    { key: 'p', type: 'seg', label: 'Kutup çifti sayısı p', options: [{ v: 1, label: '1' }, { v: 2, label: '2' }, { v: 4, label: '4' }, { v: 8, label: '8' }], value: 2 },
    { key: 'spin', type: 'check', label: 'Rotoru döndür', value: true },
    { key: 'coil', type: 'check', label: 'Sargıları fazlara göre renklendir', value: true }
  ], () => S.redraw());
  let th = 0;
  const S = stage(F, 'tall', (c, W, H, k) => {
    const Ro = Math.min(W * 0.3, H * 0.45), cx = W * 0.36, cy = H * 0.5;
    const g = drawMachine(c, cx, cy, Ro, st.p, th, k, { coils: st.coil });
    const lab = (s, ax, ay, tx, ty, col = FG) => { c.strokeStyle = FA; c.lineWidth = 1; c.beginPath(); c.moveTo(ax, ay); c.lineTo(tx - 6, ty); c.stroke(); c.fillStyle = col; c.beginPath(); c.arc(ax, ay, 3, 0, TAU); c.fill(); txt(c, s, tx, ty, { k, size: 13.5, w: 500, align: 'left', mw: W - tx - 4 }); };
    const X = cx + Ro + W * 0.05;
    lab('Stator: 3 faz sargı', cx + Ro * 0.86 * Math.cos(-0.3), cy + Ro * 0.86 * Math.sin(-0.3), X, cy - Ro * 0.38);
    lab('Hava aralığı', cx + (g.Ri + g.Rr) / 2 * Math.cos(0.15), cy + (g.Ri + g.Rr) / 2 * Math.sin(0.15), X, cy);
    lab('Rotor: mıknatıslar', cx + (g.Rr + g.Rm) / 2 * Math.cos(0.75), cy + (g.Rr + g.Rm) / 2 * Math.sin(0.75), X, cy + Ro * 0.62);
    lab('Mil', cx + 4, cy + 6, X, cy + Ro * 0.95);
    if (st.coil) { [['a', 0], ['b', 1], ['c', 2]].forEach(([n, i], j) => { c.fillStyle = PH[i]; c.fillRect(X, cy - Ro * 0.95 + j * 16 * k - 5 * k, 10 * k, 10 * k); txt(c, `faz ${n}`, X + 15 * k, cy - Ro * 0.95 + j * 16 * k, { k, size: 11.5, align: 'left', color: MU }); }); txt(c, '•  akım dışarı   ×  akım içeri', X, cy - Ro * 0.95 + 48 * k, { k, size: 11, align: 'left', color: MU, mw: W - X - 4 }); }
  });
  loop(el, (T, dt) => { if (st.spin) { th += dt * 0.7 / st.p; S.redraw(); } });
}

/* ====================================================================================
   S8 · Faraday: a rotating magnet changes the flux through a coil, e = −dψ/dt
   ==================================================================================== */
export function faraday(el) {
  const F = figure(el);
  const st = controls(F.box, [
    { key: 'n', label: 'Dönüş hızı', min: 0, max: 90, step: 1, value: 30, unit: 'dev/dk', fmt: v => f(v, 0) },
    { key: 'N', label: 'Sarım sayısı N', min: 10, max: 200, step: 10, value: 100, fmt: v => f(v, 0) }
  ]);
  const row = h('div', { class: 'figrow' }); F.box.append(row);
  const ro = readout(F.box);
  let th = 0; const hist = [];
  const S = stage({ canvas: cls => { const cv = h('canvas', { class: 'plot ' + cls }); row.append(cv); return cv; } }, 'tall', (c, W, H, k) => {
    const cx = W * 0.5, cy = H * 0.52, L = Math.min(W, H) * 0.3;
    // coil: two stacks of turns, left and right of the magnet
    for (const sx of [-1, 1]) for (let i = 0; i < 7; i++) { c.strokeStyle = '#b8892f'; c.lineWidth = 3 * k; c.beginPath(); c.ellipse(cx + sx * L * 1.25, cy - L * 0.6 + i * L * 0.2, L * 0.1, L * 0.07, 0, 0, TAU); c.stroke(); }
    c.strokeStyle = '#b8892f'; c.lineWidth = 2 * k; c.beginPath(); c.moveTo(cx - L * 1.25, cy - L * 0.67); c.lineTo(cx - L * 1.25, cy - L * 0.95); c.lineTo(cx + L * 1.25, cy - L * 0.95); c.lineTo(cx + L * 1.25, cy - L * 0.67); c.stroke();
    // magnet
    c.save(); c.translate(cx, cy); c.rotate(-th);
    c.fillStyle = RED; c.fillRect(0, -L * 0.13, L * 0.85, L * 0.26); c.fillStyle = BLUE; c.fillRect(-L * 0.85, -L * 0.13, L * 0.85, L * 0.26);
    txt(c, 'N', L * 0.6, 0, { k, size: 14, w: 600, color: '#fff' }); txt(c, 'S', -L * 0.6, 0, { k, size: 14, w: 600, color: '#fff' });
    c.restore();
    c.fillStyle = FG; c.beginPath(); c.arc(cx, cy, 4 * k, 0, TAU); c.fill();
    const ps = Math.cos(th);
    txt(c, `akı bağlanımı ψ = ${f(ps, 2)}·NΦ`, cx, H * 0.08, { k, size: 13, w: 500 });
    txt(c, 'sargı', cx + L * 1.25, cy + L * 0.95, { k, size: 12, color: MU });
  });
  const cv2 = h('canvas', { class: 'plot tall' }); row.append(cv2);
  const p = new Plot(cv2, { x: { min: 0, max: 4, label: 'zaman (s)' }, y: { min: -1.6, max: 1.6, label: 'normalize' }, hover: false, legendPos: 'right' });
  let lastDraw = 0;
  loop(el, (T, dt) => {
    const w = st.n * TAU / 60; th += w * dt;
    hist.push([T, Math.cos(th), w * Math.sin(th) * st.N / 100 / (90 * TAU / 60) * 1.5]);
    while (hist.length && hist[0][0] < T - 4) hist.shift();
    S.redraw();
    if (T - lastDraw > 0.05) {
      lastDraw = T; const t0 = T - 4;
      p.draw({ series: [{ data: hist.map(q => [q[0] - t0, q[1]]), color: BLUE, width: 2, label: 'ψ(t)' }, { data: hist.map(q => [q[0] - t0, q[2]]), color: RED, width: 2.4, label: 'e(t) = −dψ/dt' }] });
      const fe = st.n / 60;
      ro.set([{ k: 'Frekans', v: f(fe, 2) + ' Hz' }, { k: 'Tepe gerilim ∝ N·ω', v: f(st.N * w, 0) + ' (göreli)', hi: true }, { k: 'Kural', v: 'hız ×2 → e ×2, f ×2' }]);
    }
  });
}

/* ====================================================================================
   S9 · the rotor turns, three phases are induced 120° apart
   ==================================================================================== */
export function threephase(el) {
  const F = figure(el);
  const st = controls(F.box, [
    { key: 'p', type: 'seg', label: 'Kutup çifti sayısı p', options: [{ v: 1, label: '1 (2 kutup)' }, { v: 2, label: '2 (4 kutup)' }, { v: 3, label: '3 (6 kutup)' }], value: 2 },
    { key: 'n', label: 'Gösterim hızı', min: 0, max: 30, step: 1, value: 10, unit: 'dev/dk', fmt: v => f(v, 0) }
  ], () => S.redraw());
  const ro = readout(F.box);
  let th = 0;
  const S = stage(F, 'tall', (c, W, H, k) => {
    const Ro = Math.min(W * 0.2, H * 0.42), cx = Ro + 14 * k, cy = H * 0.5, p = st.p;
    drawMachine(c, cx, cy, Ro, p, th, k, { flux: false, coils: true });
    // waveforms over one mechanical turn
    const x0 = cx + Ro + 50 * k, x1 = W - 12 * k, y0 = H * 0.12, y1 = H * 0.86, ym = (y0 + y1) / 2, A = (y1 - y0) * 0.42;
    c.strokeStyle = GR; c.lineWidth = 1; for (let i = 0; i <= 4; i++) { const x = x0 + (x1 - x0) * i / 4; c.beginPath(); c.moveTo(x, y0); c.lineTo(x, y1); c.stroke(); txt(c, `${i * 90}°`, x, y1 + 12 * k, { k, size: 10.5, color: MU }); }
    c.strokeStyle = LN; c.beginPath(); c.moveTo(x0, ym); c.lineTo(x1, ym); c.stroke();
    txt(c, 'rotorun mekanik açısı (bir tur)', (x0 + x1) / 2, y1 + 28 * k, { k, size: 11.5, color: MU });
    for (let ph = 0; ph < 3; ph++) {
      c.strokeStyle = PH[ph]; c.lineWidth = 2.2 * k * 0.9; c.beginPath();
      for (let i = 0; i <= 360; i++) { const m = i * D2R, x = x0 + (x1 - x0) * i / 360, y = ym - A * Math.sin(p * m - ph * TAU / 3); i ? c.lineTo(x, y) : c.moveTo(x, y); }
      c.stroke();
      txt(c, ['eₐ', 'e_b', 'e_c'][ph], x1 - (2 - ph) * 30 * k, y0 - 14 * k, { k, size: 12.5, w: 600, color: PH[ph], align: 'right' });
    }
    const m = ((th % TAU) + TAU) % TAU, xc = x0 + (x1 - x0) * m / TAU;
    c.strokeStyle = FG; c.lineWidth = 1.4; c.setLineDash([4, 4]); c.beginPath(); c.moveTo(xc, y0); c.lineTo(xc, y1); c.stroke(); c.setLineDash([]);
    for (let ph = 0; ph < 3; ph++) { c.fillStyle = PH[ph]; c.beginPath(); c.arc(xc, ym - A * Math.sin(p * m - ph * TAU / 3), 5 * k, 0, TAU); c.fill(); }
    txt(c, `1 tur = ${p} elektriksel çevrim`, x0, y0 - 14 * k, { k, size: 12.5, w: 500, align: 'left', mw: x1 - x0 - 96 * k });
  });
  const upd = () => ro.set([{ k: 'Faz farkı', v: '120° elektriksel' }, { k: 'Mekanik / elektriksel', v: `1 tur = ${st.p} çevrim` }, { k: 'fₑ = p·n/60', v: f(st.p * st.n / 60, 2) + ' Hz', hi: true }]);
  loop(el, (T, dt) => { th += st.n * TAU / 60 * dt * 0.6; S.redraw(); upd(); });
}

/* ====================================================================================
   S10 · synchronous speed: fe = p·n/60
   ==================================================================================== */
export function freq(el) {
  const F = figure(el);
  const st = controls(F.box, [
    { key: 'p', label: 'Kutup çifti sayısı p', min: 1, max: 60, step: 1, value: 40, fmt: v => f(v, 0) },
    { key: 'n', label: 'Rotor hızı n', min: 0, max: 30, step: 0.1, value: 15, unit: 'dev/dk', fmt: v => f(v, 1) }
  ], () => draw());
  const cv = F.canvas('tall'), ro = readout(F.box);
  const pl = new Plot(cv, { x: { min: 0, max: 30, label: 'Rotor hızı n (dev/dk)' }, y: { min: 0, max: 60, label: 'Elektriksel frekans fₑ (Hz)' }, legendPos: 'left' });
  function draw() {
    const d = []; for (let i = 0; i <= 300; i++) d.push([i * 0.1, st.p * i * 0.1 / 60]);
    const fe = st.p * st.n / 60, wm = st.n * TAU / 60;
    pl.draw({ series: [{ data: d, color: FG, width: 2.4, label: `p = ${st.p}` }, { data: [[0, 0], [30, 2 * 30 / 60]], color: FA, width: 1.2, dash: [4, 4], label: 'p = 2: 50 Hz için 1500 dev/dk' }],
      marks: [{ type: 'hline', y: 50, color: RED, dash: [6, 4], label: 'şebeke 50 Hz' }, { type: 'point', x: st.n, y: fe, r: 7, color: BLUE, label: `${f(fe, 1)} Hz` }] });
    ro.set([{ k: 'ωₘ', v: f(wm, 3) + ' rad/s' }, { k: 'ωₑ = p·ωₘ', v: f(st.p * wm, 2) + ' rad/s' }, { k: 'fₑ', v: f(fe, 2) + ' Hz', hi: true }, { k: '50 Hz için gereken n', v: f(3000 / st.p, 0) + ' dev/dk' }]);
  }
  draw();
}

/* ====================================================================================
   S12 · back-to-back converter: variable-frequency AC → DC → 50 Hz AC
   ==================================================================================== */
export function b2b(el) {
  const F = figure(el);
  const st = controls(F.box, [{ key: 'v', label: 'Rüzgâr hızı', min: 3, max: 25, step: 0.1, value: 8, unit: 'm/s', fmt: v => f(v, 1) }], () => upd());
  const ro = readout(F.box);
  let O = turb(st.v), T = 0, dots = [];
  const S = stage(F, 'tall', (c, W, H, k) => {
    const names = ['PMSG', 'MSC', 'DC bara', 'GSC', 'Filtre + trafo'], subs = ['değişken f', 'AC → DC', 'C_dc', 'DC → AC', 'PCC, 50 Hz'];
    const n = 5, gap = W * 0.03, bw = (W - gap * (n + 1)) / n, bh = Math.min(H * 0.2, 80 * k), y = H * 0.06;
    const xs = [];
    for (let i = 0; i < n; i++) {
      const x = gap + i * (bw + gap); xs.push(x);
      rrect(c, x, y, bw, bh, 9 * k); c.fillStyle = '#fff'; c.fill(); c.strokeStyle = i === 1 || i === 3 ? RED : LN; c.lineWidth = i === 1 || i === 3 ? 1.8 : 1.1; c.stroke();
      txt(c, names[i], x + bw / 2, y + bh * 0.38, { k, size: 14.5, w: 500, mw: bw * 0.88 }); txt(c, subs[i], x + bw / 2, y + bh * 0.7, { k, size: 11, color: MU, mw: bw * 0.88 });
      if (i < n - 1) arrow(c, x + bw + 2, y + bh / 2, x + bw + gap - 2, y + bh / 2, FA, 1.3, 6 * k);
    }
    for (const d of dots) { c.fillStyle = GOLD; c.beginPath(); c.arc(d.x, y + bh + 8 * k, 3 * k, 0, TAU); c.fill(); }
    // three scopes under PMSG, DC bus and the grid
    const sy0 = y + bh + 24 * k, sy1 = H - 22 * k, sh = sy1 - sy0, cols = [[xs[0], xs[1] + bw], [xs[2] - gap * 0.3, xs[2] + bw + gap * 0.3], [xs[3], xs[4] + bw]];
    const win = 0.25;
    const scope = (i, title, fn, nTr, ymax) => {
      const [a, b] = cols[i], ym = sy0 + sh / 2;
      rrect(c, a, sy0, b - a, sh, 8 * k); c.fillStyle = '#fbfbf9'; c.fill(); c.strokeStyle = GR; c.stroke();
      c.strokeStyle = GR; c.beginPath(); c.moveTo(a, ym); c.lineTo(b, ym); c.stroke();
      for (let tr = 0; tr < nTr; tr++) {
        c.strokeStyle = nTr === 1 ? FG : PH[tr]; c.lineWidth = 2 * Math.min(k, 1.6); c.beginPath();
        for (let j = 0; j <= 240; j++) { const tt = T - win + win * j / 240, val = fn(tt, tr), X = a + (b - a) * j / 240, Y = ym - val / ymax * sh * 0.42; j ? c.lineTo(X, Y) : c.moveTo(X, Y); }
        c.stroke();
      }
      txt(c, title, a + 8 * k, sy0 + 12 * k, { k, size: 11.5, w: 500, align: 'left', mw: b - a - 14 * k });
    };
    const Vg = Math.min(1, O.n / T5.nmax);
    scope(0, `generatör: ${f(O.fe, 1)} Hz`, (tt, ph) => Vg * Math.sin(TAU * O.fe * tt - ph * TAU / 3), 3, 1.1);
    scope(1, 'DC ≈ 1100 V', tt => 0.82 + 0.02 * Math.sin(TAU * 300 * tt), 1, 1.1);
    scope(2, 'şebeke: 50 Hz', (tt, ph) => Math.sin(TAU * 50 * tt - ph * TAU / 3), 3, 1.1);
    txt(c, 'son 0,25 s', W - 10 * k, H - 8 * k, { k, size: 10.5, color: FA, align: 'right' });
  });
  function upd() {
    O = turb(st.v);
    ro.set([{ k: 'Rotor', v: f(O.n, 1) + ' dev/dk' }, { k: 'Generatör frekansı', v: f(O.fe, 2) + ' Hz', hi: true }, { k: 'Şebeke frekansı', v: '50 Hz' }, { k: 'Aktarılan güç', v: MW(O.Pe), hi: true }, { k: 'Dönüştürücü verimi', v: f(T5.ec * 100, 1) + ' %' }]);
  }
  loop(el, (tt, dt) => {
    T = tt; const W = S.cv.clientWidth, rate = O.Pe / 5e6;
    if (Math.random() < rate * 0.8) dots.push({ x: W * 0.05 });
    for (const d of dots) d.x += dt * W * 0.2 * (0.4 + rate);
    dots = dots.filter(d => d.x < W * 0.95); S.redraw();
  });
  upd();
}

/* ====================================================================================
   S14 · Clarke and Park: three sinusoids become two constants in a rotating frame
   ==================================================================================== */
export function dq(el) {
  const F = figure(el);
  const st = controls(F.box, [
    { key: 'id', label: 'i_d (pu)', min: -1, max: 1, step: 0.01, value: 0, fmt: v => f(v, 2) },
    { key: 'iq', label: 'i_q (pu)', min: -1, max: 1, step: 0.01, value: 0.8, fmt: v => f(v, 2) },
    { key: 'rot', type: 'check', label: 'd–q eksenleri vektörle birlikte dönsün (Park)', value: true }
  ]);
  const ro = readout(F.box);
  let th = 0; const hist = [];
  const S = stage(F, 'tall', (c, W, H, k) => {
    const id = st.id, iq = st.iq, ia = id * Math.cos(th) - iq * Math.sin(th), ib = id * Math.sin(th) + iq * Math.cos(th);
    const thf = st.rot ? th : 0, dm = ia * Math.cos(thf) + ib * Math.sin(thf), qm = -ia * Math.sin(thf) + ib * Math.cos(thf);
    // left: abc waveforms over the last 1.5 cycles
    const L0 = 8 * k, L1 = W * 0.33, ym = H * 0.52, A = H * 0.3;
    c.strokeStyle = GR; c.beginPath(); c.moveTo(L0, ym); c.lineTo(L1, ym); c.stroke();
    for (let ph = 0; ph < 3; ph++) {
      c.strokeStyle = PH[ph]; c.lineWidth = 2; c.beginPath();
      for (let j = 0; j <= 160; j++) { const a = th - TAU * 1.5 + TAU * 1.5 * j / 160, al = id * Math.cos(a) - iq * Math.sin(a), be = id * Math.sin(a) + iq * Math.cos(a), v = ph === 0 ? al : ph === 1 ? -0.5 * al + 0.866 * be : -0.5 * al - 0.866 * be; const X = L0 + (L1 - L0) * j / 160, Y = ym - v * A; j ? c.lineTo(X, Y) : c.moveTo(X, Y); }
      c.stroke();
    }
    txt(c, 'iₐ, i_b, i_c: üç sinüs', (L0 + L1) / 2, H * 0.1, { k, size: 12.5, w: 500 });
    // middle: αβ plane, the space vector and the dq frame
    const cx = W * 0.52, cy = H * 0.52, R = Math.min(W * 0.15, H * 0.36);
    c.strokeStyle = GR; c.beginPath(); c.arc(cx, cy, R, 0, TAU); c.stroke();
    arrow(c, cx - R * 1.15, cy, cx + R * 1.2, cy, LN, 1, 6 * k); arrow(c, cx, cy + R * 1.15, cx, cy - R * 1.2, LN, 1, 6 * k);
    txt(c, 'α', cx + R * 1.27, cy, { k, size: 13, color: MU }); txt(c, 'β', cx, cy - R * 1.3, { k, size: 13, color: MU });
    const ax = (ang, col, lab) => { arrow(c, cx, cy, cx + R * 1.1 * Math.cos(ang), cy - R * 1.1 * Math.sin(ang), col, 1.8, 7 * k); txt(c, lab, cx + R * 1.22 * Math.cos(ang), cy - R * 1.22 * Math.sin(ang), { k, size: 14, w: 600, color: col }); };
    ax(thf, GREEN, 'd'); ax(thf + Math.PI / 2, GREEN, 'q');
    arrow(c, cx, cy, cx + R * ia, cy - R * ib, FG, 2.6, 9 * k);
    txt(c, 'i uzay vektörü', cx + R * ia + 4 * k, cy - R * ib - 12 * k, { k, size: 11.5, w: 500, align: 'left' });
    txt(c, 'αβ düzlemi', cx, H * 0.1, { k, size: 12.5, w: 500 });
    // right: id, iq in time
    const R0 = W * 0.72, R1 = W - 8 * k;
    c.strokeStyle = GR; c.beginPath(); c.moveTo(R0, ym); c.lineTo(R1, ym); c.stroke();
    for (const [idx, col, lab] of [[1, GREEN, 'i_d'], [2, '#2f6b4f', 'i_q']]) {
      c.strokeStyle = col; c.lineWidth = 2.4; c.setLineDash(idx === 1 ? [6, 4] : []); c.beginPath();
      hist.forEach((q, j) => { const X = R0 + (R1 - R0) * j / Math.max(1, hist.length - 1), Y = ym - q[idx] * A; j ? c.lineTo(X, Y) : c.moveTo(X, Y); });
      c.stroke(); c.setLineDash([]);
      const last = hist[hist.length - 1]; if (last) txt(c, lab, R1 - 2 * k, ym - last[idx] * A - 10 * k, { k, size: 12.5, w: 600, color: col, align: 'right' });
    }
    txt(c, st.rot ? 'd–q: iki sabit değer' : 'sabit eksende: yine sinüs', (R0 + R1) / 2, H * 0.1, { k, size: 12.5, w: 500 });
    S._dq = [dm, qm];
  });
  loop(el, (T, dt) => {
    th += dt * TAU * 0.35;
    const id = st.id, iq = st.iq, ia = id * Math.cos(th) - iq * Math.sin(th), ib = id * Math.sin(th) + iq * Math.cos(th), thf = st.rot ? th : 0;
    hist.push([T, ia * Math.cos(thf) + ib * Math.sin(thf), -ia * Math.sin(thf) + ib * Math.cos(thf)]); if (hist.length > 160) hist.shift();
    S.redraw();
    ro.set([{ k: '|i|', v: f(Math.hypot(id, iq), 2) + ' pu' }, { k: 'Akım açısı', v: f(Math.atan2(iq, id) / D2R, 0) + '°' }, { k: 'Park sonrası', v: st.rot ? 'sabit → PI ile kontrol' : 'salınıyor', hi: true }]);
  });
}

/* ====================================================================================
   S15 · electromagnetic torque, Te = 3/2 p [ψf iq + (Ld − Lq) id iq]
   ==================================================================================== */
export function torque(el) {
  const F = figure(el);
  const st = controls(F.box, [
    { key: 'iq', label: 'i_q', min: 0, max: 7, step: 0.05, value: 6, unit: 'kA', fmt: v => f(v, 2) },
    { key: 'id', label: 'i_d', min: -4, max: 0, step: 0.05, value: 0, unit: 'kA', fmt: v => f(v, 2) },
    { key: 'type', type: 'seg', label: 'Mıknatıs yerleşimi', options: [{ v: 'spm', label: 'Yüzey (L_d ≈ L_q)' }, { v: 'ipm', label: 'Gömülü (L_q > L_d)' }], value: 'spm' }
  ], () => draw());
  const cv = F.canvas('tall'), ro = readout(F.box);
  const pl = new Plot(cv, { x: { min: 0, max: 7, label: 'i_q (kA, tepe)' }, y: { min: 0, max: 7, label: 'Tₑ (MN·m)' }, legendPos: 'left' });
  function draw() {
    const Ld = 2e-3, Lq = st.type === 'ipm' ? 3e-3 : 2e-3, p = T5.p, psi = T5.psif;
    const Te = (iq, id) => 1.5 * p * (psi * iq + (Ld - Lq) * id * iq) * 1e3 / 1e6;
    const a = [], b = []; for (let i = 0; i <= 70; i++) { const iq = i * 0.1; a.push([iq, Te(iq, 0)]); b.push([iq, Te(iq, st.id)]); }
    const Tr = T5.Pr / ETA / (T5.nmax * TAU / 60) / 1e6;
    const s = [{ data: a, color: FA, width: 1.4, dash: [5, 4], label: 'i_d = 0' }];
    if (st.id < 0 && st.type === 'ipm') s.push({ data: b, color: FG, width: 2.4, label: `i_d = ${f(st.id, 2)} kA` }); else s[0] = { data: a, color: FG, width: 2.4, label: 'Tₑ ≈ 3/2 · p · ψf · i_q' };
    const T0 = Te(st.iq, st.id);
    pl.draw({ series: s, marks: [{ type: 'hline', y: Tr, color: RED, dash: [6, 4], label: `anma torku ≈ ${f(Tr, 2)} MN·m` }, { type: 'point', x: st.iq, y: T0, r: 7, color: BLUE }] });
    const mag = 1.5 * p * psi * st.iq * 1e3 / 1e6, rel = T0 - mag;
    ro.set([{ k: 'Tₑ', v: f(T0, 2) + ' MN·m', hi: true }, { k: 'mıknatıs terimi', v: f(mag, 2) + ' MN·m' }, { k: 'relüktans terimi', v: f(rel, 2) + ' MN·m', hi: rel > 0.01 }, { k: 'Güç (12,1 dev/dk)', v: f(T0 * T5.nmax * TAU / 60, 2) + ' MW' }, { k: 'p, ψf', v: `${p}, ${T5.psif} Wb` }]);
  }
  draw();
}

/* ====================================================================================
   S16 · machine-side converter: speed loop (PI) → torque / iq reference, under a wind step
   ==================================================================================== */
export function msc(el) {
  const F = figure(el);
  const st = controls(F.box, [
    { key: 'v1', label: 'Başlangıç rüzgârı', min: 5, max: 10, step: 0.1, value: 7, unit: 'm/s', fmt: v => f(v, 1) },
    { key: 'v2', label: 't = 5 s sonra rüzgâr', min: 5, max: 10, step: 0.1, value: 9, unit: 'm/s', fmt: v => f(v, 1) },
    { key: 'wn', label: 'Hız döngüsü bant genişliği', min: 0.1, max: 2, step: 0.05, value: 0.6, unit: 'rad/s', fmt: v => f(v, 2) }
  ], () => draw());
  const cv = F.canvas('tall'), ro = readout(F.box);
  const pl = new Plot(cv, { x: { min: 0, max: 30, label: 'zaman (s)' }, y: { min: 4, max: 13, label: 'Rotor hızı (dev/dk)' }, y2: { min: 0, max: 5, label: 'Tₑ (MN·m)' }, legendPos: 'right' });
  function draw() {
    const A = Math.PI * T5.R ** 2, J = T5.J, z = 0.8, Kp = 2 * z * st.wn * J, Ki = st.wn ** 2 * J, Tmax = 1.2 * T5.Pr / ETA / (T5.nmax * TAU / 60), wmax = T5.nmax * TAU / 60;
    const wref = v => Math.min(LOPT * v / T5.R, wmax);
    let w = wref(st.v1), I = 0; const Tm = (v, ww) => 0.5 * T5.rho * A * v ** 3 * cp(ww * T5.R / v) / ww;
    I = Tm(st.v1, w);                                   // start in equilibrium
    const sw = [], sr = [], sT = [], dt = 0.01; let ts = null;
    for (let i = 0; i <= 3000; i++) {
      const t = i * dt, v = t < 5 ? st.v1 : st.v2, wr = wref(v), e = w - wr;
      let Te = Kp * e + I; const sat = Te > Tmax || Te < 0; Te = clamp(Te, 0, Tmax);
      if (!sat) I += Ki * e * dt;
      w += (Tm(v, w) - Te) / J * dt;
      if (i % 5 === 0) { sw.push([t, w * 60 / TAU]); sr.push([t, wr * 60 / TAU]); sT.push([t, Te / 1e6]); }
      if (t > 5 && ts === null && Math.abs(w - wr) < 0.02 * wr && i % 5 === 0) { ts = t; }
    }
    pl.draw({ series: [{ data: sr, color: GREEN, width: 1.6, dash: [6, 4], label: 'ω* (MPPT referansı)' }, { data: sw, color: FG, width: 2.6, label: 'ω ölçülen' }, { data: sT, color: RED, width: 1.8, y2: true, label: 'Tₑ → i_q*' }],
      marks: [{ type: 'vline', x: 5, color: FA, dash: [3, 3], label: 'rüzgâr değişti' }] });
    const iq = sT[sT.length - 1][1] * 1e6 / (1.5 * T5.p * T5.psif) / 1e3;
    ro.set([{ k: 'Son hız', v: f(sw[sw.length - 1][1], 2) + ' dev/dk' }, { k: 'Son tork', v: f(sT[sT.length - 1][1], 2) + ' MN·m' }, { k: 'i_q* = Tₑ/(1,5·p·ψf)', v: f(iq, 2) + ' kA', hi: true }, { k: '%2 bandına oturma', v: ts ? f(ts - 5, 1) + ' s' : '—' }]);
  }
  draw();
}

/* ====================================================================================
   S17 · DC link: C·V·dV/dt = P_MSC − P_GSC − P_loss
   ==================================================================================== */
export function dclink(el) {
  const F = figure(el);
  const st = controls(F.box, [
    { key: 'dP', label: 'MSC gücünde ani değişim ΔP', min: -2, max: 2, step: 0.05, value: 1, unit: 'MW', fmt: v => f(v, 2) },
    { key: 'C', label: 'Bara kapasitansı C_dc', min: 10, max: 150, step: 1, value: 60, unit: 'mF', fmt: v => f(v, 0) },
    { key: 'ctl', type: 'seg', label: 'Şebeke tarafı (GSC)', options: [{ v: 'pi', label: 'V_dc kontrolü açık' }, { v: 'off', label: 'P_GSC sabit (kontrol yok)' }], value: 'pi' }
  ], () => draw());
  const cv = F.canvas('tall'), ro = readout(F.box);
  const pl = new Plot(cv, { x: { min: 0, max: 200, label: 'zaman (ms)' }, y: { min: 900, max: 1350, label: 'V_dc (V)' }, y2: { min: 0, max: 8, label: 'güç (MW)' }, legendPos: 'left' });
  function draw() {
    const V0 = 1100, C = st.C / 1e3, P0 = 4e6, wc = 60, z = 0.8, Kp = 2 * z * wc, Ki = wc * wc, Vch = 1.15 * V0, dt = 1e-4;
    let V = V0, I = 0, peak = V0, chop = 0;
    const sv = [], sm = [], sg = [];
    for (let i = 0; i <= 2000; i++) {
      const t = i * dt, Pm = P0 + (t >= 0.02 ? st.dP * 1e6 : 0), e = 0.5 * C * (V * V - V0 * V0);
      let Pg = P0;
      if (st.ctl === 'pi') { Pg = P0 + Kp * e + I; I += Ki * e * dt; }
      let dV = (Pm - Pg) / (C * V) * dt;
      if (V + dV > Vch) { chop += (Pm - Pg) * dt; dV = Vch - V; }
      V = Math.max(200, V + dV); peak = st.dP >= 0 ? Math.max(peak, V) : Math.min(peak, V);
      if (i % 10 === 0) { sv.push([t * 1e3, V]); sm.push([t * 1e3, Pm / 1e6]); sg.push([t * 1e3, Pg / 1e6]); }
    }
    pl.draw({ series: [{ data: sv, color: FG, width: 2.6, label: 'V_dc' }, { data: sm, color: GREEN, width: 1.8, y2: true, label: 'P_MSC (giren)' }, { data: sg, color: BLUE, width: 1.8, dash: [6, 4], y2: true, label: 'P_GSC (çıkan)' }],
      marks: [{ type: 'hline', y: Vch, color: RED, dash: [4, 4], label: 'fren kıyıcı eşiği (%115)' }, { type: 'hline', y: V0, color: FA, dash: [2, 3] }] });
    const E = 0.5 * C * V0 * V0;
    ro.set([{ k: 'Depolanan enerji ½CV²', v: f(E / 1e3, 1) + ' kJ' }, { k: 'Tepe sapma', v: f(peak - V0, 0) + ' V', hi: Math.abs(peak - V0) > 50 }, { k: 'Fren direncinde ısı', v: f(chop / 1e3, 1) + ' kJ', hi: chop > 0 }, { k: 'ΔP ile bara boşalma süresi', v: f(E / Math.max(1, Math.abs(st.dP) * 1e6) * 1e3, 0) + ' ms' }]);
  }
  draw();
}

/* ====================================================================================
   S18 · active, reactive and apparent power: the power triangle
   ==================================================================================== */
export function triangle(el) {
  const F = figure(el);
  const st = controls(F.box, [
    { key: 'P', label: 'Aktif güç P', min: 0, max: 6, step: 0.05, value: 5, unit: 'MW', fmt: v => f(v, 2) },
    { key: 'Q', label: 'Reaktif güç Q', min: -3, max: 3, step: 0.05, value: 1.64, unit: 'MVAr', fmt: v => f(v, 2) }
  ], () => { S.redraw(); upd(); });
  const ro = readout(F.box);
  const S = stage(F, 'tall', (c, W, H, k) => {
    const sc = Math.min(W * 0.5 / 6.5, H * 0.4 / 3.2), x0 = W * 0.1, y0 = H * 0.5;
    c.strokeStyle = GR; c.lineWidth = 1; for (let q = -3; q <= 3; q++) { c.beginPath(); c.moveTo(x0, y0 - q * sc); c.lineTo(x0 + 6.3 * sc, y0 - q * sc); c.stroke(); }
    arrow(c, x0, y0, x0 + 6.5 * sc, y0, LN, 1, 6 * k); arrow(c, x0, y0 + 3.2 * sc, x0, y0 - 3.3 * sc, LN, 1, 6 * k);
    txt(c, 'P [MW]', x0 + 6.5 * sc, y0 + 16 * k, { k, size: 12, color: MU, align: 'right' }); txt(c, 'Q [MVAr]', x0 + 8 * k, y0 - 3.3 * sc, { k, size: 12, color: MU, align: 'left' });
    const xp = x0 + st.P * sc, yq = y0 - st.Q * sc;
    c.fillStyle = 'rgba(61,106,153,.08)'; c.beginPath(); c.moveTo(x0, y0); c.lineTo(xp, y0); c.lineTo(xp, yq); c.closePath(); c.fill();
    arrow(c, x0, y0, xp, y0, GREEN, 3, 10 * k); arrow(c, xp, y0, xp, yq, RED, 3, 10 * k); arrow(c, x0, y0, xp, yq, BLUE, 3, 10 * k);
    const ph = Math.atan2(st.Q, st.P), r = Math.min(60 * k, st.P * sc * 0.4);
    if (st.P > 0.2 && Math.abs(ph) > 0.02) { c.strokeStyle = FG; c.lineWidth = 1.4; c.beginPath(); c.arc(x0, y0, r, 0, -ph, ph > 0); c.stroke(); txt(c, 'φ', x0 + r * 1.2 * Math.cos(-ph / 2), y0 + r * 1.2 * Math.sin(-ph / 2), { k, size: 15, w: 600 }); }
    txt(c, 'P', (x0 + xp) / 2, y0 + (st.Q >= 0 ? 16 : -16) * k, { k, size: 15, w: 600, color: GREEN });
    txt(c, 'Q', xp + 14 * k, (y0 + yq) / 2, { k, size: 15, w: 600, color: RED, align: 'left' });
    txt(c, 'S', (x0 + xp) / 2 - 14 * k, (y0 + yq) / 2 - 10 * k, { k, size: 15, w: 600, color: BLUE });
    const Sx = x0 + 6.8 * sc, lines = ['S² = P² + Q²', 'cos φ = P / S', 'Q > 0: endüktif (akım geride)', 'Q < 0: kapasitif (akım önde)'];
    lines.forEach((s, i) => txt(c, s, Sx, H * 0.25 + i * 24 * k, { k, size: 13, w: i < 2 ? 500 : 400, color: i < 2 ? FG : MU, align: 'left', mw: W - Sx - 4 }));
  });
  function upd() {
    const Sm = Math.hypot(st.P, st.Q), pf = st.P / (Sm || 1);
    ro.set([{ k: 'S', v: f(Sm, 2) + ' MVA', hi: true }, { k: 'cos φ', v: f(pf, 3) }, { k: 'φ', v: f(Math.atan2(st.Q, st.P) / D2R, 1) + '°' }, { k: 'Akım (690 V)', v: f(Sm * 1e6 / (Math.sqrt(3) * 690) / 1e3, 2) + ' kA' }, { k: 'Akım (33 kV)', v: f(Sm * 1e6 / (Math.sqrt(3) * 33e3), 0) + ' A' }]);
  }
  upd();
}

/* ====================================================================================
   S19, S20 · voltage, current and instantaneous power for a phase angle φ
   ==================================================================================== */
export function wave(el, opts = {}) {
  const F = figure(el), lc = opts.mode === 'lc';
  const defs = lc
    ? [{ key: 'load', type: 'seg', label: 'Yük', options: [{ v: 0, label: 'R' }, { v: 40, label: 'R–L' }, { v: 90, label: 'L' }, { v: -40, label: 'R–C' }, { v: -90, label: 'C' }], value: 90 }]
    : [{ key: 'phi', label: 'Faz farkı φ (gerilim − akım)', min: -90, max: 90, step: 1, value: 30, unit: '°', fmt: v => f(v, 0) }, { key: 'auto', type: 'check', label: 'φ\'yi kendiliğinden tara', value: false }];
  const st = controls(F.box, defs, () => { S.redraw(); upd(); });
  const ro = readout(F.box);
  let T = 0;
  const phi = () => (lc ? st.load : st.phi) * D2R;
  const S = stage(F, 'tall', (c, W, H, k) => {
    const ph = phi(), x0 = 10 * k, x1 = W * 0.76, ym = H * 0.5, A = H * 0.36, cyc = 2;
    c.strokeStyle = GR; c.beginPath(); c.moveTo(x0, ym); c.lineTo(x1, ym); c.stroke();
    const X = j => x0 + (x1 - x0) * j / 400, wt = j => TAU * cyc * j / 400 + T * TAU * 0.5;
    // p(t) area
    c.globalAlpha = 0.22;
    for (let j = 0; j < 400; j++) { const p = Math.sin(wt(j)) * Math.sin(wt(j) - ph); c.fillStyle = p >= 0 ? GOLD : BLUE; c.fillRect(X(j), ym, (x1 - x0) / 400 + 0.6, -p * A); }
    c.globalAlpha = 1;
    const curve = (fn, col, wd, dash) => { c.strokeStyle = col; c.lineWidth = wd; c.setLineDash(dash || []); c.beginPath(); for (let j = 0; j <= 400; j++) { const Y = ym - fn(wt(j)) * A; j ? c.lineTo(X(j), Y) : c.moveTo(X(j), Y); } c.stroke(); c.setLineDash([]); };
    curve(w => Math.sin(w) * Math.sin(w - ph), GOLD, 1.6);
    curve(w => Math.sin(w), FG, 2.6); curve(w => 0.8 * Math.sin(w - ph), RED, 2.6);
    c.strokeStyle = GOLD; c.setLineDash([6, 4]); c.lineWidth = 1.6; const pav = 0.5 * Math.cos(ph); c.beginPath(); c.moveTo(x0, ym - pav * A); c.lineTo(x1, ym - pav * A); c.stroke(); c.setLineDash([]);
    txt(c, 'v(t)', x0 + 4 * k, ym - A - 2 * k, { k, size: 13, w: 600, align: 'left' }); txt(c, 'i(t)', x0 + 44 * k, ym - A - 2 * k, { k, size: 13, w: 600, color: RED, align: 'left' });
    txt(c, 'p(t) = v·i', x0 + 84 * k, ym - A - 2 * k, { k, size: 13, w: 600, color: GOLD, align: 'left' }); txt(c, 'ortalama P', x1 - 4 * k, ym - pav * A - 10 * k, { k, size: 11.5, color: GOLD, align: 'right' });
    txt(c, 'sarı: yüke giden enerji, mavi: kaynağa geri dönen', (x0 + x1) / 2, H - 10 * k, { k, size: 11.5, color: MU });
    // bars
    const bx = W * 0.82, bw = W * 0.06, bh = H * 0.62, by = H * 0.18;
    [[Math.cos(ph), GREEN, 'P/S'], [Math.sin(ph), RED, 'Q/S']].forEach(([v, col, lab], i) => {
      const x = bx + i * (bw + 10 * k), mid = by + bh / 2;
      c.strokeStyle = LN; c.strokeRect(x, by, bw, bh); c.fillStyle = col; c.fillRect(x, mid, bw, -v * bh / 2);
      txt(c, lab, x + bw / 2, by - 12 * k, { k, size: 12.5, w: 600, color: col }); txt(c, f(v, 2), x + bw / 2, by + bh + 12 * k, { k, size: 12.5 });
    });
  });
  function upd() {
    const ph = phi(), d = ph / D2R;
    ro.set([{ k: 'cos φ = P/S', v: f(Math.cos(ph), 3), hi: true }, { k: 'sin φ = Q/S', v: f(Math.sin(ph), 3) }, { k: 'Akım', v: Math.abs(d) < 0.5 ? 'gerilimle aynı fazda' : d > 0 ? `${f(d, 0)}° geride (endüktif)` : `${f(-d, 0)}° önde (kapasitif)`, hi: true }, { k: 'Alan enerjisi', v: Math.abs(d) < 0.5 ? 'yok' : d > 0 ? 'manyetik alan' : 'elektrik alanı' }]);
  }
  loop(el, (tt) => { T = tt * 0.3; if (!lc && st.auto) { st.$set({ phi: Math.round(80 * Math.sin(tt * 0.35)) }, false); upd(); } S.redraw(); });
  upd();
}

/* ====================================================================================
   S21 · why reactive power moves the voltage: Vp − Vg ≈ (R·P + X·Q)/Vg
   ==================================================================================== */
function vpExact(P, Q, R, X) {            // plant injects S = P + jQ at bus p, grid Vg = 1∠0 behind R + jX (per unit)
  let vr = 1, vi = 0;
  for (let k = 0; k < 60; k++) { const m = vr * vr + vi * vi, ir = (P * vr + Q * vi) / m, ii = (P * vi - Q * vr) / m; vr = 1 + R * ir - X * ii; vi = R * ii + X * ir; }
  return Math.hypot(vr, vi);
}
export function vdrop(el) {
  const F = figure(el);
  const st = controls(F.box, [
    { key: 'P', label: 'Santralin aktif gücü P', min: 0, max: 1, step: 0.01, value: 0.8, unit: 'pu', fmt: v => f(v, 2) },
    { key: 'Q', label: 'Reaktif güç Q (+ şebekeye)', min: -0.5, max: 0.5, step: 0.01, value: 0, unit: 'pu', fmt: v => f(v, 2) },
    { key: 'Z', label: 'Hat empedansı |Z|', min: 0.02, max: 0.25, step: 0.005, value: 0.1, unit: 'pu', fmt: v => f(v, 3) },
    { key: 'XR', label: 'X/R oranı', min: 0.5, max: 10, step: 0.1, value: 5, fmt: v => f(v, 1) }
  ], () => draw());
  const cv = F.canvas('tall'), ro = readout(F.box);
  const pl = new Plot(cv, { x: { min: -0.5, max: 0.5, label: 'Santralin reaktif gücü Q (pu)   ← emer | verir →' }, y: { min: 0.9, max: 1.12, label: 'PCC gerilimi Vₚ (pu)' }, legendPos: 'left' });
  function draw() {
    const R = st.Z / Math.hypot(1, st.XR), X = R * st.XR, a = [], b = [];
    for (let i = 0; i <= 100; i++) { const q = -0.5 + i / 100; a.push([q, vpExact(st.P, q, R, X)]); b.push([q, 1 + R * st.P + X * q]); }
    const V = vpExact(st.P, st.Q, R, X), Va = 1 + R * st.P + X * st.Q;
    const q0 = -R * st.P / X;
    pl.draw({ series: [{ data: a, color: FG, width: 2.6, label: 'tam çözüm' }, { data: b, color: BLUE, width: 1.6, dash: [6, 4], label: 'yaklaşım 1 + (RP + XQ)' }],
      marks: [{ type: 'hline', y: 1, color: FA, dash: [2, 3], label: 'şebeke V_g = 1' }, { type: 'band', x0: -0.5, x1: 0.5, color: 'rgba(0,0,0,0)' }, { type: 'point', x: st.Q, y: V, r: 7, color: RED, label: `${f(V, 3)} pu` }, { type: 'vline', x: q0, color: GREEN, dash: [4, 4], label: 'V = 1 için Q' }] });
    ro.set([{ k: 'R / X', v: f(R, 4) + ' / ' + f(X, 4) + ' pu' }, { k: 'Vₚ (tam)', v: f(V, 4) + ' pu', hi: true }, { k: 'Vₚ (yaklaşık)', v: f(Va, 4) + ' pu' }, { k: 'Etki: RP / XQ', v: f(R * st.P, 4) + ' / ' + f(X * st.Q, 4) }, { k: 'Gerilimi 1 pu yapan Q', v: f(q0, 3) + ' pu' }]);
  }
  draw();
}

/* ====================================================================================
   S22 · grid side in d–q: P from i_d, Q from i_q (d axis on the grid voltage)
   ==================================================================================== */
export function gridpq(el) {
  const F = figure(el);
  const st = controls(F.box, [
    { key: 'id', label: 'i_d (pu)', min: -1.1, max: 1.1, step: 0.01, value: 0.8, fmt: v => f(v, 2) },
    { key: 'iq', label: 'i_q (pu)', min: -1.1, max: 1.1, step: 0.01, value: -0.3, fmt: v => f(v, 2) }
  ], () => { S.redraw(); upd(); });
  const ro = readout(F.box);
  let T = 0;
  const S = stage(F, 'tall', (c, W, H, k) => {
    const cx = W * 0.28, cy = H * 0.52, R = Math.min(W * 0.22, H * 0.36) / 1.15;
    c.strokeStyle = GR; c.setLineDash([5, 4]); c.beginPath(); c.arc(cx, cy, R * 1.1, 0, TAU); c.stroke(); c.setLineDash([]);
    txt(c, 'akım sınırı 1,1 pu', cx, cy + R * 1.1 + 14 * k, { k, size: 11, color: MU });
    arrow(c, cx - R * 1.2, cy, cx + R * 1.3, cy, LN, 1, 6 * k); arrow(c, cx, cy + R * 1.2, cx, cy - R * 1.3, LN, 1, 6 * k);
    txt(c, 'd (gerilim yönü)', cx + R * 1.3, cy - R * 1.12, { k, size: 12, color: MU, align: 'right' }); txt(c, 'q', cx + 10 * k, cy - R * 1.3, { k, size: 13, color: MU });
    arrow(c, cx, cy, cx + R, cy, FG, 3, 10 * k); txt(c, 'v (v_d = 1, v_q = 0)', cx + R * 0.5, cy - 12 * k, { k, size: 11.5, w: 500 });
    const ix = cx + R * st.id, iy = cy - R * st.iq;
    c.strokeStyle = GREEN; c.setLineDash([3, 3]); c.beginPath(); c.moveTo(ix, iy); c.lineTo(ix, cy); c.moveTo(ix, iy); c.lineTo(cx, iy); c.stroke(); c.setLineDash([]);
    arrow(c, cx, cy, ix, iy, RED, 3, 10 * k); txt(c, 'i', ix + 10 * k, iy - 8 * k, { k, size: 15, w: 600, color: RED });
    // a phase: v and i in time
    const x0 = W * 0.56, x1 = W - 8 * k, ym = H * 0.52, A = H * 0.3, ph = Math.atan2(st.iq, st.id), im = Math.hypot(st.id, st.iq);
    c.strokeStyle = GR; c.beginPath(); c.moveTo(x0, ym); c.lineTo(x1, ym); c.stroke();
    const cur = (fn, col) => { c.strokeStyle = col; c.lineWidth = 2.4; c.beginPath(); for (let j = 0; j <= 200; j++) { const w = TAU * 2 * j / 200 + T; const Y = ym - fn(w) * A; j ? c.lineTo(x0 + (x1 - x0) * j / 200, Y) : c.moveTo(x0, Y); } c.stroke(); };
    cur(w => Math.cos(w), FG); cur(w => im / 1.1 * Math.cos(w + ph), RED);
    txt(c, 'vₐ', x0 + 4 * k, ym - A - 6 * k, { k, size: 13, w: 600, align: 'left' }); txt(c, 'iₐ', x0 + 30 * k, ym - A - 6 * k, { k, size: 13, w: 600, color: RED, align: 'left' });
  });
  function upd() {
    const P = st.id, Q = -st.iq, I = Math.hypot(st.id, st.iq);
    ro.set([{ k: 'P = v_d·i_d', v: f(P, 2) + ' pu', hi: true }, { k: 'Q = −v_d·i_q', v: f(Q, 2) + ' pu', hi: true }, { k: '|i|', v: f(I, 2) + ' pu', hi: I > 1.1 }, { k: 'cos φ', v: f(Math.abs(P) / (Math.hypot(P, Q) || 1), 3) }, { k: 'Q yönü', v: Q > 0.005 ? 'şebekeye veriliyor' : Q < -0.005 ? 'şebekeden çekiliyor' : 'sıfır' }]);
  }
  loop(el, tt => { T = tt * 2; S.redraw(); });
  upd();
}

/* ====================================================================================
   S23 · grid-side converter control: V_dc loop → i_d*, Q loop → i_q*, current limit
   ==================================================================================== */
export function gsc(el) {
  const F = figure(el);
  const st = controls(F.box, [
    { key: 'Q', label: 't = 0,1 s: Q* adımı', min: -0.6, max: 0.6, step: 0.01, value: 0.4, unit: 'pu', fmt: v => f(v, 2) },
    { key: 'P', label: 't = 0,3 s: P_MSC', min: 0.2, max: 1.05, step: 0.01, value: 1.0, unit: 'pu', fmt: v => f(v, 2) },
    { key: 'pri', type: 'seg', label: 'Akım sınırında öncelik', options: [{ v: 'p', label: 'P önce' }, { v: 'q', label: 'Q önce' }], value: 'p' }
  ], () => draw());
  const cv = F.canvas('tall'), ro = readout(F.box);
  const pl = new Plot(cv, { x: { min: 0, max: 0.6, label: 'zaman (s)' }, y: { min: -0.7, max: 1.2, label: 'P, Q (pu)' }, y2: { min: 0.9, max: 1.15, label: 'V_dc (pu)' }, legendPos: 'right' });
  function draw() {
    const Imax = 1.1, tau = 0.005, Hc = 0.02, dt = 1e-4, Kp = 96, Ki = 3600;   // Hc: stored energy ½CV²/S in seconds
    let id = 0.5, iq = 0, E = Hc, Ie = 0.5, Iq = 0, lim = false;
    const sP = [], sQ = [], sV = [], sQr = [];
    for (let i = 0; i <= 6000; i++) {
      const t = i * dt, Pm = t < 0.3 ? 0.5 : st.P, Qr = t < 0.1 ? 0 : st.Q, e = E - Hc;
      let idr = Kp * e + Ie; Ie += Ki * e * dt;                       // DC-bus loop → active current
      const Q = -iq; Iq += 80 * (Qr - Q) * dt; let iqr = -(Qr + Iq);   // Q loop → reactive current (Q = −v_d i_q)
      if (st.pri === 'p') { idr = clamp(idr, -Imax, Imax); const r = Math.sqrt(Math.max(0, Imax * Imax - idr * idr)); if (Math.abs(iqr) > r + 1e-6) { lim = true; iqr = clamp(iqr, -r, r); Iq = -iqr - Qr; } }
      else { iqr = clamp(iqr, -Imax, Imax); const r = Math.sqrt(Math.max(0, Imax * Imax - iqr * iqr)); if (Math.abs(idr) > r + 1e-6) { lim = true; const c0 = clamp(idr, -r, r); Ie -= idr - c0; idr = c0; } }
      id += (idr - id) / tau * dt; iq += (iqr - iq) / tau * dt;
      E = Math.max(0.2 * Hc, E + (Pm - id) * dt);
      if (i % 20 === 0) { sP.push([t, id]); sQ.push([t, -iq]); sV.push([t, Math.sqrt(E / Hc)]); sQr.push([t, Qr]); }
    }
    pl.draw({ series: [{ data: sP, color: GREEN, width: 2.4, label: 'P → i_d' }, { data: sQr, color: RED, width: 1.4, dash: [5, 4], label: 'Q*' }, { data: sQ, color: RED, width: 2.4, label: 'Q → −i_q' }, { data: sV, color: FG, width: 1.6, y2: true, label: 'V_dc' }],
      marks: [{ type: 'vline', x: 0.1, color: FA, dash: [3, 3] }, { type: 'vline', x: 0.3, color: FA, dash: [3, 3] }] });
    const P = sP[sP.length - 1][1], Q = sQ[sQ.length - 1][1];
    ro.set([{ k: 'Son P', v: f(P, 2) + ' pu' }, { k: 'Son Q', v: f(Q, 2) + ' pu', hi: Math.abs(Q - st.Q) > 0.02 }, { k: '|i|', v: f(Math.hypot(P, Q), 2) + ' / 1,1 pu' }, { k: 'Akım sınırı', v: lim ? (st.pri === 'p' ? 'Q kısıldı' : 'P kısıldı') : 'devrede değil', hi: lim }]);
  }
  draw();
}

/* ====================================================================================
   S24, S25, S32 · P–Q capability of the converter: P² + Q² ≤ S_max²
   ==================================================================================== */
function circ(S) { const o = []; for (let i = 0; i <= 180; i++) { const a = Math.PI * i / 180; o.push([S * Math.cos(a), S * Math.sin(a)]); } return o; }
export function pq(el, opts = {}) {
  const F = figure(el), anim = opts.anim === '1';
  const defs = [{ key: 'S', label: 'Dönüştürücü anma gücü S_max', min: 3, max: 7, step: 0.1, value: 5.5, unit: 'MVA', fmt: v => f(v, 1) }];
  if (anim) defs.push({ key: 'run', type: 'check', label: 'Aktif gücü kendiliğinden değiştir', value: true });
  defs.push({ key: 'P', label: 'Aktif güç P', min: 0, max: 7, step: 0.01, value: 5, unit: 'MW', fmt: v => f(v, 2) });
  if (!anim) defs.push({ key: 'Q', label: 'İstenen reaktif güç Q', min: -6, max: 6, step: 0.01, value: 1.64, unit: 'MVAr', fmt: v => f(v, 2) });
  const st = controls(F.box, defs, () => draw());
  const cv = F.canvas('tall'), ro = readout(F.box);
  const pl = new Plot(cv, { x: { min: -7, max: 7, label: 'Reaktif güç Q (MVAr)   ← emilim | enjeksiyon →' }, y: { min: 0, max: 7.2, label: 'Aktif güç P (MW)' }, hover: false, legendPos: 'right' });
  const trail = [];
  function draw() {
    const P = Math.min(st.P, st.S), Qm = Math.sqrt(Math.max(0, st.S ** 2 - P ** 2)), Q = anim ? Qm : st.Q, ok = Math.hypot(P, Q) <= st.S + 1e-9;
    const marks = [{ type: 'arrow', x0: -Qm, y0: P, x1: Qm, y1: P, color: GREEN }, { type: 'arrow', x0: Qm, y0: P, x1: -Qm, y1: P, color: GREEN }, { type: 'vline', x: 0, color: LN }];
    marks.push({ type: 'point', x: Q, y: P, r: 7, color: ok ? BLUE : RED, label: anim ? '' : ok ? 'çalışma noktası' : 'sınır dışı!', align: Q > 1 ? 'right' : 'left' });
    const ser = [{ data: circ(st.S), color: FG, width: 2.6, label: `|S| = ${f(st.S, 1)} MVA` }];
    if (anim) { trail.push([Q, P]); if (trail.length > 300) trail.shift(); ser.push({ data: trail.slice(), color: BLUE, width: 1.2, dash: [3, 3], label: 'Q_max izi' }); }
    pl.draw({ series: ser, marks });
    ro.set([{ k: 'P', v: f(P, 2) + ' MW' }, { k: 'Q_max = √(S² − P²)', v: '± ' + f(Qm, 2) + ' MVAr', hi: true }, { k: '|S|', v: f(Math.hypot(P, Q), 2) + ' MVA', hi: !ok }, { k: 'Durum', v: ok ? 'sınır içinde' : 'akım sınırı aşılır', hi: !ok }]);
  }
  if (anim) loop(el, T => { if (st.run) { st.$set({ P: st.S * (0.5 - 0.5 * Math.cos(T * 0.6)) }, false); draw(); } });
  draw();
}

/* ====================================================================================
   S26 · why compensation: cables make Q, transformers and lines take it
   ==================================================================================== */
export function compneed(el) {
  const F = figure(el);
  const st = controls(F.box, [
    { key: 'L', label: '33 kV toplama kablosu (3 hat)', min: 0, max: 40, step: 0.5, value: 15, unit: 'km', fmt: v => f(v, 1) },
    { key: 'load', label: 'Santral yükü (50 MW\'ın)', min: 0, max: 100, step: 1, value: 30, unit: '%', fmt: v => f(v, 0) }
  ], () => draw());
  const cv = F.canvas('tall'), ro = readout(F.box);
  const pl = new Plot(cv, { x: { min: 0, max: 100, label: 'Santral yükü (%)' }, y: { min: -12, max: 12, label: 'PCC\'de iç şebekenin Q dengesi (MVAr)' }, legendPos: 'left' });
  const qc = L => 3 * 0.0855 * L, qx = (P, L) => 3 * (P / 3) ** 2 * 1e12 / (3 * 33e3 ** 2) * 0.12 * L / 1e6, qt = P => 0.12 * P * P / 60;
  function draw() {
    const d = [], dc = [], dx = [];
    for (let i = 0; i <= 100; i++) { const P = 0.5 * i; d.push([i, qc(st.L) - qx(P, st.L) - qt(P)]); dc.push([i, qc(st.L)]); dx.push([i, -qx(P, st.L) - qt(P)]); }
    const P = 0.5 * st.load, net = qc(st.L) - qx(P, st.L) - qt(P);
    pl.draw({ series: [{ data: dc, color: BLUE, width: 1.4, dash: [5, 4], label: 'kablo şarj gücü (üretir)' }, { data: dx, color: GOLD, width: 1.4, dash: [5, 4], label: 'trafo + kablo reaktansı (tüketir)' }, { data: d, color: FG, width: 2.6, label: 'net' }],
      marks: [{ type: 'hband', y0: 0, y1: 12, color: 'rgba(61,106,153,.06)' }, { type: 'hband', y0: -12, y1: 0, color: 'rgba(184,137,47,.07)' }, { type: 'text', x: 98, y: 10.5, text: 'fazla Q → reaktör', color: BLUE, align: 'right' }, { type: 'text', x: 98, y: -10.5, text: 'Q açığı → kapasitör / STATCOM', color: GOLD, align: 'right' }, { type: 'point', x: st.load, y: net, r: 7, color: RED }] });
    ro.set([{ k: 'Kablo şarjı', v: '+' + f(qc(st.L), 2) + ' MVAr' }, { k: 'Trafo + seri reaktans', v: '−' + f(qx(P, st.L) + qt(P), 2) + ' MVAr' }, { k: 'Net', v: f(net, 2) + ' MVAr', hi: true }, { k: 'Gereken', v: net > 0.05 ? 'Q emilimi' : net < -0.05 ? 'Q enjeksiyonu' : 'yaklaşık denge', hi: true }]);
  }
  draw();
}

/* ====================================================================================
   S27 · shunt capacitor and reactor banks: Q ∝ V²
   ==================================================================================== */
export function shunt(el) {
  const F = figure(el);
  const st = controls(F.box, [
    { key: 'V', label: 'Bara gerilimi', min: 0.7, max: 1.1, step: 0.005, value: 1, unit: 'pu', fmt: v => f(v, 3) },
    { key: 'Qc', label: 'Kapasitör bankı (1 pu\'da)', min: 0, max: 10, step: 0.1, value: 5, unit: 'MVAr', fmt: v => f(v, 1) },
    { key: 'Ql', label: 'Şönt reaktör (1 pu\'da)', min: 0, max: 10, step: 0.1, value: 3, unit: 'MVAr', fmt: v => f(v, 1) }
  ], () => draw());
  const cv = F.canvas('tall'), ro = readout(F.box);
  const pl = new Plot(cv, { x: { min: 0.6, max: 1.15, label: 'Bara gerilimi V (pu, 33 kV)' }, y: { min: -12, max: 12, label: 'Q (MVAr)   + şebekeye' }, legendPos: 'left' });
  function draw() {
    const a = [], b = []; for (let i = 0; i <= 110; i++) { const v = 0.6 + i * 0.005; a.push([v, st.Qc * v * v]); b.push([v, -st.Ql * v * v]); }
    const w = TAU * 50, Vb = 33e3, C = st.Qc * 1e6 / (w * Vb * Vb), L = st.Ql > 0 ? Vb * Vb / (w * st.Ql * 1e6) : Infinity;
    pl.draw({ series: [{ data: a, color: BLUE, width: 2.6, label: 'kapasitör: Q_C = ωC·V²' }, { data: b, color: GOLD, width: 2.6, label: 'reaktör: |Q_L| = V²/(ωL)' }],
      marks: [{ type: 'vline', x: st.V, color: FA, dash: [4, 4] }, { type: 'point', x: st.V, y: st.Qc * st.V ** 2, r: 7, color: BLUE }, { type: 'point', x: st.V, y: -st.Ql * st.V ** 2, r: 7, color: GOLD }, { type: 'hline', y: 0, color: LN }] });
    ro.set([{ k: 'Q_C', v: f(st.Qc * st.V ** 2, 2) + ' MVAr', hi: true }, { k: 'Q_L', v: '−' + f(st.Ql * st.V ** 2, 2) + ' MVAr' }, { k: 'C (faz başına, Y)', v: f(C * 1e6, 1) + ' µF' }, { k: 'L (faz başına, Y)', v: isFinite(L) ? f(L, 2) + ' H' : '—' }, { k: 'V %10 düşerse Q', v: '%' + f((1 - 0.81) * 100, 0) + ' azalır' }]);
  }
  draw();
}

/* ====================================================================================
   S28 · SVC against STATCOM: Q ≈ B·V² against Q ≈ V·I_max
   ==================================================================================== */
export function facts(el) {
  const F = figure(el);
  const st = controls(F.box, [
    { key: 'V', label: 'Bara gerilimi', min: 0.2, max: 1.15, step: 0.005, value: 0.7, unit: 'pu', fmt: v => f(v, 3) },
    { key: 'Q', label: 'Anma kapasitesi (1 pu\'da)', min: 5, max: 50, step: 1, value: 20, unit: 'MVAr', fmt: v => f(v, 0) }
  ], () => draw());
  const cv = F.canvas('tall'), ro = readout(F.box);
  const pl = new Plot(cv, { x: { min: 0.2, max: 1.15, label: 'Bara gerilimi V (pu)' }, y: { min: -1.2, max: 1.2, label: 'En büyük Q / anma' }, legendPos: 'left' });
  function draw() {
    const a = [], b = [], a2 = [], b2 = []; for (let i = 0; i <= 95; i++) { const v = 0.2 + i * 0.01; a.push([v, v * v]); b.push([v, Math.min(1, v)]); a2.push([v, -v * v]); b2.push([v, -Math.min(1, v)]); }
    pl.draw({ series: [{ data: a, color: GOLD, width: 2.6, label: 'SVC: Q = B_max·V²' }, { data: a2, color: GOLD, width: 1.4, dash: [5, 4] }, { data: b, color: BLUE, width: 2.6, label: 'STATCOM: Q = V·I_max' }, { data: b2, color: BLUE, width: 1.4, dash: [5, 4] }],
      marks: [{ type: 'vline', x: st.V, color: FA, dash: [4, 4] }, { type: 'point', x: st.V, y: st.V ** 2, r: 7, color: GOLD }, { type: 'point', x: st.V, y: Math.min(1, st.V), r: 7, color: BLUE }, { type: 'hline', y: 0, color: LN }] });
    const qs = st.Q * st.V ** 2, qt = st.Q * Math.min(1, st.V);
    ro.set([{ k: 'SVC', v: f(qs, 1) + ' MVAr' }, { k: 'STATCOM', v: f(qt, 1) + ' MVAr', hi: true }, { k: 'STATCOM / SVC', v: '×' + f(qt / Math.max(1e-6, qs), 2) }, { k: 'Neden', v: 'STATCOM akım kaynağı gibi davranır' }]);
  }
  draw();
}

/* ====================================================================================
   S29 · plant-level coordination: PCC voltage → Q* → turbines and STATCOM
   ==================================================================================== */
export function plant(el) {
  const F = figure(el);
  const st = controls(F.box, [
    { key: 'v', label: 'Rüzgâr hızı', min: 3, max: 14, step: 0.1, value: 10, unit: 'm/s', fmt: v => f(v, 1) },
    { key: 'Vr', label: 'PCC gerilim hedefi V*', min: 0.95, max: 1.06, step: 0.005, value: 1.03, unit: 'pu', fmt: v => f(v, 3) },
    { key: 'scr', type: 'seg', label: 'Şebeke gücü (KDO)', options: [{ v: 3, label: 'zayıf (3)' }, { v: 6, label: 'orta (6)' }, { v: 12, label: 'güçlü (12)' }], value: 6 },
    { key: 'stc', type: 'check', label: 'STATCOM (±4 MVAr) devrede', value: true }
  ], () => { calc(); S.redraw(); });
  const ro = readout(F.box);
  let R = null, T = 0;
  function calc() {
    const Sb = 15, vs = [st.v, st.v * 0.92, st.v * 0.86];          // turbines 2 and 3 sit in wakes
    const P = vs.map(v => turb(v).Pe / 1e6), Pt = P.reduce((a, b) => a + b, 0);
    const X = 1 / st.scr, Rg = X / 8, K = 12;                      // droop gain, pu Q per pu V
    const cap = P.map(p => Math.sqrt(Math.max(0, 5.5 ** 2 - p * p))), cs = st.stc ? 4 : 0, Cap = cap.reduce((a, b) => a + b, 0) + cs;
    const V0 = 1 + Rg * Pt / Sb;
    let Q = K * (st.Vr - V0) / (1 + X * K) * Sb; Q = clamp(Q, -Cap, Cap);
    const V = 1 + Rg * Pt / Sb + X * Q / Sb;
    const share = Cap > 0 ? Q / Cap : 0;
    R = { P, Pt, cap, cs, Q, V, V0, qs: cap.map(c => c * share), qst: cs * share, sat: Math.abs(Q) >= Cap - 1e-6 };
    ro.set([{ k: 'Toplam P', v: f(Pt, 2) + ' MW' }, { k: 'Q* (santral)', v: f(Q, 2) + ' MVAr', hi: true }, { k: 'PCC gerilimi', v: f(V, 3) + ' pu', hi: Math.abs(V - st.Vr) > 0.005 }, { k: 'Q kontrolü olmasa', v: f(V0, 3) + ' pu' }, { k: 'Kapasite', v: R.sat ? 'tükendi' : 'yeterli', hi: R.sat }]);
  }
  const S = stage(F, 'tall', (c, W, H, k) => {
    if (!R) return;
    const yb = H * 0.42, xbus = W * 0.4, xtr = W * 0.55, xp = W * 0.68, xg = W * 0.86;
    const ty = [H * 0.16, H * 0.42, H * 0.68];
    for (let i = 0; i < 3; i++) {
      const y = ty[i], x = W * 0.08;
      c.strokeStyle = FG; c.lineWidth = 1.4; c.beginPath(); c.arc(x, y, 13 * k, 0, TAU); c.stroke(); txt(c, 'G', x, y, { k, size: 12, w: 600 });
      c.beginPath(); c.moveTo(x + 13 * k, y); c.lineTo(xbus, y); c.stroke();
      txt(c, `PMSG ${i + 1}`, x, y + 24 * k, { k, size: 11.5, w: 500 });
      txt(c, `${f(R.P[i], 2)} MW · ${f(R.qs[i], 2)} MVAr`, x + 20 * k, y - 11 * k, { k, size: 11.5, color: MU, align: 'left', mw: xbus - x - 26 * k });
      const ph = (T * 0.6 + i * 0.3) % 1; c.fillStyle = GREEN; c.beginPath(); c.arc(x + 20 * k + (xbus - x - 20 * k) * ph, y, 3 * k, 0, TAU); c.fill();
    }
    c.strokeStyle = FG; c.lineWidth = 4; c.beginPath(); c.moveTo(xbus, ty[0] - 10 * k); c.lineTo(xbus, ty[2] + 10 * k); c.stroke(); c.lineWidth = 1.4;
    txt(c, 'toplama barası', xbus, ty[2] + 26 * k, { k, size: 11, color: MU });
    c.beginPath(); c.moveTo(xbus, yb); c.lineTo(xtr - 14 * k, yb); c.stroke();
    c.beginPath(); c.arc(xtr - 6 * k, yb, 10 * k, 0, TAU); c.stroke(); c.beginPath(); c.arc(xtr + 6 * k, yb, 10 * k, 0, TAU); c.stroke();
    txt(c, 'trafo', xtr, yb + 24 * k, { k, size: 11, color: MU });
    c.beginPath(); c.moveTo(xtr + 16 * k, yb); c.lineTo(xg, yb); c.stroke();
    c.fillStyle = RED; c.beginPath(); c.arc(xp, yb, 5 * k, 0, TAU); c.fill(); txt(c, 'PCC', xp, yb - 16 * k, { k, size: 12, w: 600, color: RED });
    txt(c, `V = ${f(R.V, 3)} pu`, xp, yb + 18 * k, { k, size: 12, w: 500 });
    c.beginPath(); c.moveTo(xg, yb - 18 * k); c.lineTo(xg, yb + 18 * k); c.stroke(); txt(c, 'şebeke', xg + 8 * k, yb, { k, size: 12, align: 'left' });
    // STATCOM on the collector bus
    if (R.cs) { const ys = ty[2] + 4 * k; c.beginPath(); c.moveTo(xbus, ys + 30 * k); c.lineTo(xbus + 40 * k, ys + 30 * k); c.stroke(); rrect(c, xbus + 40 * k, ys + 20 * k, 70 * k, 22 * k, 4 * k); c.stroke(); txt(c, 'STATCOM', xbus + 75 * k, ys + 31 * k, { k, size: 11, w: 500 }); txt(c, `Q ${f(R.qst, 2)}`, xbus + 120 * k, ys + 31 * k, { k, size: 11, color: MU, align: 'left' }); }
    // plant controller
    const cx = W * 0.66, cy = H * 0.8; rrect(c, cx - 90 * k, cy - 20 * k, 180 * k, 40 * k, 6 * k); c.fillStyle = '#fff'; c.fill(); c.strokeStyle = RED; c.stroke();
    txt(c, 'santral güç kontrolörü', cx, cy - 6 * k, { k, size: 12, w: 500 }); txt(c, `Q* = ${f(R.Q, 2)} MVAr`, cx, cy + 9 * k, { k, size: 11.5, color: RED });
    c.setLineDash([4, 4]); c.strokeStyle = RED; c.beginPath(); c.moveTo(xp, yb + 28 * k); c.lineTo(cx, cy - 20 * k); c.stroke(); c.beginPath(); c.moveTo(cx - 90 * k, cy); c.lineTo(W * 0.08, cy); c.lineTo(W * 0.08, ty[2] + 14 * k); c.stroke(); c.setLineDash([]);
    txt(c, 'V, P, Q ölçümü', (xp + cx) / 2 + 40 * k, (yb + cy) / 2, { k, size: 11, color: RED, align: 'left' }); txt(c, 'Q* dağıtımı', W * 0.2, cy + 12 * k, { k, size: 11, color: RED });
  });
  loop(el, tt => { T = tt; S.redraw(); });
  calc();
}

/* ====================================================================================
   S30 · reactive-power control modes: fixed Q, fixed power factor, voltage droop
   ==================================================================================== */
export function qmodes(el) {
  const F = figure(el);
  const st = controls(F.box, [
    { key: 'mode', type: 'seg', label: 'Kontrol modu', options: [{ v: 'q', label: 'Sabit Q' }, { v: 'pf', label: 'Sabit güç faktörü' }, { v: 'v', label: 'Gerilim / droop' }], value: 'v' },
    { key: 'P', label: 'Aktif güç P', min: 0, max: 5.5, step: 0.05, value: 4, unit: 'MW', fmt: v => f(v, 2) },
    { key: 'Qs', label: 'Sabit Q*', min: -3, max: 3, step: 0.05, value: 1, unit: 'MVAr', fmt: v => f(v, 2) },
    { key: 'pf', label: 'cos φ (kapasitif, Q > 0)', min: 0.9, max: 1, step: 0.005, value: 0.95, fmt: v => f(v, 3) },
    { key: 'V', label: 'PCC gerilimi V', min: 0.9, max: 1.1, step: 0.005, value: 0.97, unit: 'pu', fmt: v => f(v, 3) },
    { key: 'K', label: 'Droop kazancı K', min: 10, max: 100, step: 1, value: 40, unit: 'MVAr/pu', fmt: v => f(v, 0) }
  ], () => draw());
  const cv = F.canvas('tall'), ro = readout(F.box);
  const pl = new Plot(cv, { x: { min: 0, max: 5.5 }, y: { min: -6, max: 6, label: 'Q* (MVAr)' }, legendPos: 'right' });
  function draw() {
    const Qcap = P => Math.sqrt(Math.max(0, 5.5 ** 2 - P * P)), lim = (q, P) => clamp(q, -Qcap(P), Qcap(P));
    let ser, x, Q;
    if (st.mode === 'v') {
      pl.setAxes({ x: { min: 0.9, max: 1.1, label: 'PCC gerilimi V (pu)' } });
      const d = []; for (let i = 0; i <= 100; i++) { const v = 0.9 + i * 0.002; d.push([v, lim(st.K * (1 - v), st.P)]); }
      Q = lim(st.K * (1 - st.V), st.P); x = st.V;
      ser = [{ data: d, color: FG, width: 2.6, label: 'Q* = K(V* − V), V* = 1' }];
    } else {
      pl.setAxes({ x: { min: 0, max: 5.5, label: 'Aktif güç P (MW)' } });
      const d = []; for (let i = 0; i <= 110; i++) { const p = i * 0.05; d.push([p, lim(st.mode === 'q' ? st.Qs : p * Math.tan(Math.acos(st.pf)), p)]); }
      Q = lim(st.mode === 'q' ? st.Qs : st.P * Math.tan(Math.acos(st.pf)), st.P); x = st.P;
      ser = [{ data: d, color: FG, width: 2.6, label: st.mode === 'q' ? 'Q* = sabit' : 'Q* = P·tan φ' }];
    }
    const cu = [], cd = []; for (let i = 0; i <= 110; i++) { const p = i * 0.05; if (st.mode !== 'v') { cu.push([p, Qcap(p)]); cd.push([p, -Qcap(p)]); } }
    if (st.mode !== 'v') ser.push({ data: cu, color: RED, width: 1.4, dash: [5, 4], label: 'kapasite sınırı' }, { data: cd, color: RED, width: 1.4, dash: [5, 4] });
    else ser.push({ data: [[0.9, Qcap(st.P)], [1.1, Qcap(st.P)]], color: RED, width: 1.4, dash: [5, 4], label: `P = ${f(st.P, 1)} MW'ta sınır` }, { data: [[0.9, -Qcap(st.P)], [1.1, -Qcap(st.P)]], color: RED, width: 1.4, dash: [5, 4] });
    pl.draw({ series: ser, marks: [{ type: 'hline', y: 0, color: LN }, { type: 'point', x, y: Q, r: 7, color: BLUE }] });
    ro.set([{ k: 'Mod', v: st.mode === 'q' ? 'sabit Q' : st.mode === 'pf' ? 'sabit cos φ' : 'gerilim droop' }, { k: 'Q*', v: f(Q, 2) + ' MVAr', hi: true }, { k: 'Kapasite (bu P\'de)', v: '± ' + f(Qcap(st.P), 2) + ' MVAr' }, { k: 'cos φ', v: f(st.P / (Math.hypot(st.P, Q) || 1), 3) }]);
  }
  draw();
}

/* ====================================================================================
   S31 · fault ride-through: voltage dip, current shared between P and Q, DC-bus safety
   ==================================================================================== */
export function lvrt(el) {
  const F = figure(el);
  const st = controls(F.box, [
    { key: 'Vm', label: 'Arızada kalan gerilim', min: 0, max: 0.9, step: 0.01, value: 0.3, unit: 'pu', fmt: v => f(v, 2) },
    { key: 'd', label: 'Arıza süresi', min: 50, max: 600, step: 10, value: 250, unit: 'ms', fmt: v => f(v, 0) },
    { key: 'pro', type: 'seg', label: 'DC bara koruması', options: [{ v: 'chop', label: 'Fren kıyıcı' }, { v: 'trq', label: 'Tork azaltma' }, { v: 'none', label: 'Yok' }], value: 'chop' }
  ], () => draw());
  const cv = F.canvas('tall'), ro = readout(F.box);
  const pl = new Plot(cv, { x: { min: 0, max: 1.2, label: 'zaman (s)' }, y: { min: -0.1, max: 1.3, label: 'V, P, Q (pu)' }, y2: { min: 0.9, max: 1.6, label: 'V_dc (pu)' }, legendPos: 'right' });
  function draw() {
    const Imax = 1.1, P0 = 0.9, Hc = 0.02, dt = 2e-4, t1 = 0.1, t2 = t1 + st.d / 1e3;
    let E = Hc, Pm = P0, heat = 0, Vmax = 1;
    const sV = [], sP = [], sQ = [], sD = [];
    for (let i = 0; i <= 6000; i++) {
      const t = i * dt, V = t < t1 ? 1 : t < t2 ? st.Vm : Math.min(1, st.Vm + (1 - st.Vm) * (t - t2) / 0.3);
      const iq = V < 0.9 ? Math.min(Imax, 2 * (0.9 - V)) : 0, id = Math.min(P0 / Math.max(V, 0.05), Math.sqrt(Imax * Imax - iq * iq));
      const P = V * id, Q = V * iq;
      if (st.pro === 'trq') Pm += (Math.min(P0, P + 0.02) - Pm) * Math.min(1, dt / 0.03); else Pm = P0;
      E += (Pm - P) * dt; let Vd = Math.sqrt(E / Hc);
      if (st.pro === 'chop' && Vd > 1.15) { heat += (E - Hc * 1.15 ** 2); E = Hc * 1.15 ** 2; Vd = 1.15; }
      Vd = Math.min(Vd, 1.6); E = Math.min(E, Hc * 1.6 * 1.6); Vmax = Math.max(Vmax, Vd);
      if (i % 25 === 0) { sV.push([t, V]); sP.push([t, P]); sQ.push([t, Q]); sD.push([t, Vd]); }
    }
    pl.draw({ series: [{ data: sV, color: FG, width: 2.4, label: 'PCC gerilimi' }, { data: sP, color: GREEN, width: 2, label: 'P' }, { data: sQ, color: RED, width: 2, label: 'Q (reaktif akım desteği)' }, { data: sD, color: BLUE, width: 1.6, dash: [6, 4], y2: true, label: 'V_dc' }],
      marks: [{ type: 'band', x0: t1, x1: t2, color: 'rgba(218,41,28,.06)' }] });
    ro.set([{ k: 'Arızada Q', v: f(st.Vm * Math.min(Imax, 2 * Math.max(0, 0.9 - st.Vm)), 2) + ' pu', hi: true }, { k: 'Arızada P', v: f(st.Vm * Math.min(P0 / Math.max(st.Vm, 0.05), Math.sqrt(Math.max(0, Imax ** 2 - Math.min(Imax, 2 * Math.max(0, 0.9 - st.Vm)) ** 2))), 2) + ' pu' }, { k: 'En yüksek V_dc', v: f(Vmax, 2) + ' pu', hi: Vmax > 1.2 }, { k: 'Fren direncinde enerji', v: f(heat * 5.5, 2) + ' MJ' }]);
  }
  draw();
}

/* ====================================================================================
   S32 · the worked example: 5 MW at cos φ = 0.95 on a 5.5 MVA converter
   ==================================================================================== */
export function calc(el) {
  const F = figure(el);
  const st = controls(F.box, [
    { key: 'P', label: 'Aktif güç P', min: 0.5, max: 6, step: 0.05, value: 5, unit: 'MW', fmt: v => f(v, 2) },
    { key: 'pf', label: 'Güç faktörü hedefi cos φ', min: 0.8, max: 1, step: 0.005, value: 0.95, fmt: v => f(v, 3) },
    { key: 'S', label: 'Dönüştürücü S_max', min: 4, max: 7, step: 0.1, value: 5.5, unit: 'MVA', fmt: v => f(v, 1) }
  ], () => draw());
  const row = h('div', { class: 'figrow' }); F.box.append(row);
  const ro = readout(F.box);
  let D = null;
  const S = stage({ canvas: cls => { const cv = h('canvas', { class: 'plot ' + cls }); row.append(cv); return cv; } }, 'tall', (c, W, H, k) => {
    if (!D) return;
    const L = [['Veriler', `P = ${f(st.P, 2)} MW;  cos φ = ${f(st.pf, 3)}`], ['Açı', `φ = arccos(${f(st.pf, 3)}) ≈ ${f(D.phi, 1)}°`], ['Reaktif güç', `Q = P·tan φ ≈ ${f(D.Q, 2)} MVAr`], ['Görünür güç', `S = P / cos φ ≈ ${f(D.Sn, 2)} MVA`],
      ['Kapasite', `Q_max = √(${f(st.S, 1)}² − ${f(st.P, 2)}²) ≈ ${f(D.Qm, 2)} MVAr`], ['Sonuç', D.ok ? `${f(D.Q, 2)} < ${f(D.Qm, 2)} → sınır içinde` : `${f(D.Q, 2)} > ${f(D.Qm, 2)} → sınır dışı`]];
    L.forEach(([a, b], i) => { const y = H * 0.12 + i * (H * 0.8 / 6); txt(c, a, 8 * k, y, { k, size: 12, color: MU, align: 'left' }); txt(c, b, 8 * k, y + 17 * k, { k, size: 14, mw: W - 12 * k, w: i === 5 ? 600 : 500, color: i === 5 ? (D.ok ? GREEN : RED) : FG, align: 'left' }); });
  });
  const cv = h('canvas', { class: 'plot tall' }); row.append(cv);
  const pl = new Plot(cv, { x: { min: -7, max: 7, label: 'Q (MVAr)' }, y: { min: 0, max: 7.2, label: 'P (MW)' }, hover: false });
  function draw() {
    const phi = Math.acos(st.pf), Q = st.P * Math.tan(phi), Sn = st.P / st.pf, Qm = Math.sqrt(Math.max(0, st.S ** 2 - st.P ** 2)), ok = Q <= Qm + 1e-9 && st.P <= st.S;
    D = { phi: phi / D2R, Q, Sn, Qm, ok };
    pl.draw({ series: [{ data: circ(st.S), color: FG, width: 2.4 }], marks: [{ type: 'vline', x: 0, color: LN }, { type: 'arrow', x0: 0, y0: 0, x1: Q, y1: st.P, color: BLUE }, { type: 'hline', y: st.P, color: FA, dash: [3, 3] }, { type: 'point', x: Qm, y: st.P, r: 5, color: FG }, { type: 'point', x: Q, y: st.P, r: 7, color: ok ? BLUE : RED }] });
    S.redraw();
    ro.set([{ k: 'Q', v: f(Q, 2) + ' MVAr', hi: true }, { k: 'S', v: f(Sn, 2) + ' MVA' }, { k: 'Q_max', v: f(Qm, 2) + ' MVAr' }, { k: 'Pay', v: f(Qm - Q, 2) + ' MVAr', hi: !ok }]);
  }
  draw();
}

/* ====================================================================================
   S11 · why PMSG: direct drive against a geared machine for the same power
   ==================================================================================== */
export function ddrive(el) {
  const F = figure(el);
  const st = controls(F.box, [
    { key: 'P', label: 'Türbin gücü', min: 1, max: 15, step: 0.5, value: 5, unit: 'MW', fmt: v => f(v, 1) },
    { key: 'n', label: 'Rotor hızı (anma)', min: 6, max: 20, step: 0.1, value: 12.1, unit: 'dev/dk', fmt: v => f(v, 1) },
    { key: 'g', type: 'seg', label: 'Dişli kutulu makine', options: [{ v: 10, label: '1:10 (orta hız)' }, { v: 100, label: '1:100 (yüksek hız)' }], value: 100 }
  ], () => { S.redraw(); upd(); });
  const ro = readout(F.box);
  let th = 0;
  const calc = () => {
    const w = st.n * TAU / 60, T = st.P * 1e6 / w, Tg = T / st.g, sig = 50e3;           // air-gap shear stress σ ≈ 50 kPa
    const vol = T / (2 * sig), volg = Tg / (2 * sig);                                     // rotor volume πD²L/4 ≈ T/(2σ)
    const D = Math.cbrt(vol * 4 / Math.PI / 0.25), Dg = Math.cbrt(volg * 4 / Math.PI / 0.6);   // L/D = 0.25 (ring) and 0.6
    const p = Math.round(10 * 60 / st.n), pg = Math.max(1, Math.round(50 * 60 / (st.n * st.g)));
    return { T, Tg, D, Dg, p, pg, ng: st.n * st.g };
  };
  const S = stage(F, 'tall', (c, W, H, k) => {
    const R = calc(), sc = Math.min(W * 0.21, H * 0.32) / Math.max(R.D / 2, 0.5);
    const machine = (cx, cy, D, p, label, sub, spin) => {
      const Ro = Math.max(10 * k, D / 2 * sc), n2 = Math.min(2 * p, 160);
      c.fillStyle = '#d9d8d2'; c.beginPath(); c.arc(cx, cy, Ro, 0, TAU); c.fill();
      c.fillStyle = '#4a4a47'; c.beginPath(); c.arc(cx, cy, Ro * 0.86, 0, TAU); c.fill();
      for (let m = 0; m < n2; m++) { const a0 = spin + m / n2 * TAU, a1 = a0 + TAU / n2 * 0.8; c.beginPath(); c.arc(cx, cy, Ro * 0.86, a0, a1); c.arc(cx, cy, Ro * 0.78, a1, a0, true); c.closePath(); c.fillStyle = m % 2 ? BLUE : RED; c.fill(); }
      txt(c, label, cx, cy + Math.max(Ro, 24 * k) + 16 * k, { k, size: 13, w: 600, mw: W * 0.42 });
      txt(c, sub, cx, cy + Math.max(Ro, 24 * k) + 33 * k, { k, size: 11.5, color: MU, mw: W * 0.42 });
    };
    const cy = H * 0.42;
    machine(W * 0.27, cy, R.D, R.p, 'Doğrudan tahrik', `Ø ≈ ${f(R.D, 1)} m · ${2 * R.p} kutup`, th);
    machine(W * 0.75, cy, R.Dg, R.pg, `Dişli kutusu 1:${st.g} + generatör`, `Ø ≈ ${f(R.Dg, 2)} m · ${2 * R.pg} kutup`, th * st.g / 20);
    // gearbox box between
    rrect(c, W * 0.55, cy - 14 * k, 34 * k, 28 * k, 4 * k); c.fillStyle = GOLD; c.fill(); txt(c, 'dişli', W * 0.55 + 17 * k, cy, { k, size: 10.5, w: 600, color: '#fff' });
    txt(c, 'aynı ölçekte; Ø ≈ ∛(T / σ): tork büyüdükçe makine büyür', W / 2, H - 10 * k, { k, size: 11.5, color: MU, mw: W - 16 * k });
  });
  function upd() {
    const R = calc();
    ro.set([{ k: 'Tork (doğrudan)', v: f(R.T / 1e6, 2) + ' MN·m', hi: true }, { k: 'Tork (dişlili)', v: f(R.Tg / 1e3, 1) + ' kN·m' }, { k: 'Generatör hızı', v: f(st.n, 1) + ' / ' + f(R.ng, 0) + ' dev/dk' },
      { k: 'Çap oranı', v: '×' + f(R.D / R.Dg, 1), hi: true }, { k: 'Dişli', v: 'bakım + kayıp, ama küçük makine' }]);
  }
  loop(el, (T, dt) => { th += dt * st.n * TAU / 60 * 3; S.redraw(); });
  upd();
}

/* ====================================================================================
   S33 · grid impacts: four short experiments
   ==================================================================================== */
/** PCC voltage for injection P + jQ into a stiff grid (1 pu) behind jX; null past the nose of the P–V curve */
function pvNose(P, Q, X) { const b = 1 + 2 * Q * X, D = b * b - 4 * X * X * (P * P + Q * Q); return D < 0 ? null : Math.sqrt((b + Math.sqrt(D)) / 2); }
export function impacts(el) {
  const F = figure(el);
  const st = controls(F.box, [
    { key: 't', type: 'seg', label: 'Konu', options: [{ v: 'v', label: 'Gerilim' }, { v: 'f', label: 'Frekans' }, { v: 'h', label: 'Güç kalitesi' }, { v: 'w', label: 'Zayıf şebeke' }], value: 'v' },
    { key: 'on', type: 'check', label: 'Önlem devrede (Q kontrolü / sentetik atalet / filtre / Q desteği)', value: true }
  ], () => draw());
  const cv = F.canvas('tall'), ro = readout(F.box);
  const pl = new Plot(cv, { x: { min: 0, max: 60 }, y: { min: 0, max: 1 }, legendPos: 'left' });
  function draw() {
    const on = st.on, ser = [], marks = [];
    if (st.t === 'v') {                      // gusty wind → P(t) → PCC voltage, with and without Q control
      const P = [], V0 = [], V1 = []; let g = 0, maxd0 = 0, maxd1 = 0, pf = 0.7;
      for (let i = 0; i <= 600; i++) {
        const t = i / 10; g = 0.7 + 0.18 * Math.sin(t * 0.7) + 0.1 * Math.sin(t * 2.3 + 1) + 0.05 * Math.sin(t * 5.1);
        const p = clamp(g, 0, 1), R = 0.03, X = 0.15, v0 = 1 + R * p; pf += (p - pf) * 0.1 / 1.5; const q = clamp(-(R / X) * pf, -0.33, 0.33), v1 = 1 + R * p + X * q;   // Q loop lags P by ~1.5 s
        P.push([t, p]); V0.push([t, v0]); V1.push([t, v1]); maxd0 = Math.max(maxd0, Math.abs(v0 - 1)); maxd1 = Math.max(maxd1, Math.abs(v1 - 1));
      }
      pl.setAxes({ x: { min: 0, max: 60, label: 'zaman (s)' }, y: { min: 0.98, max: 1.04, label: 'PCC gerilimi (pu)' }, y2: { min: 0, max: 1.2, label: 'P (pu)' } });
      ser.push({ data: P, color: GREEN, width: 1.4, y2: true, label: 'aktif güç (rüzgâr)' }, { data: on ? V1 : V0, color: on ? BLUE : RED, width: 2.4, label: on ? 'V, Q kontrolü ile' : 'V, Q kontrolü yok' });
      marks.push({ type: 'hband', y0: 0.99, y1: 1.01, color: 'rgba(91,138,90,.08)' });
      ro.set([{ k: 'En büyük sapma', v: '%' + f(100 * (on ? maxd1 : maxd0), 2), hi: true }, { k: 'Önlem', v: on ? 'Q = −(R/X)·P' : 'yok' }, { k: 'Bağıntı', v: 'ΔV ≈ R·P + X·Q' }]);
    } else if (st.t === 'f') {               // loss of 10 % generation: frequency with and without synthetic inertia
      const H = 4, Hs = on ? 3 : 0, D = 1.2, R = 0.05, Tg = 5, d = [];
      let fd = 0, pm = 0, nad = 0, df0 = 0;
      for (let i = 0; i <= 3000; i++) {
        const t = i * 0.01, dP = t > 1 ? -0.1 : 0;
        const pin = Hs > 0 ? -2 * Hs * df0 : 0;               // inertia emulation: ΔP = −2H_s df/dt
        const dfd = (dP + pm + pin - D * fd) / (2 * H); df0 = dfd; fd += dfd * 0.01; pm += ((-fd / R) - pm) / Tg * 0.01;
        d.push([t, 50 * (1 + fd)]); nad = Math.min(nad, fd);
      }
      pl.setAxes({ x: { min: 0, max: 30, label: 'zaman (s)' }, y: { min: 49.3, max: 50.1, label: 'frekans (Hz)' }, y2: null });
      ser.push({ data: d, color: on ? BLUE : RED, width: 2.4, label: on ? 'sentetik atalet ile' : 'tam dönüştürücü: atalet yok' });
      marks.push({ type: 'hline', y: 49.5, color: FA, dash: [4, 4], label: 'örnek alt sınır' });
      ro.set([{ k: 'En düşük frekans', v: f(50 * (1 + nad), 2) + ' Hz', hi: true }, { k: 'Olay', v: '%10 üretim kaybı, t = 1 s' }, { k: 'Neden', v: 'PMSG hızı şebekeden ayrık' }]);
    } else if (st.t === 'h') {               // PWM-like current with and without an LCL filter
      const d = []; let s2 = 0, s1 = 0;
      for (let i = 0; i <= 800; i++) {
        const t = i / 800 * 0.04, h1 = Math.sin(TAU * 50 * t), hs = (on ? 0.012 : 0.12) * Math.sin(TAU * 2500 * t) + (on ? 0.006 : 0.06) * Math.sin(TAU * 5000 * t + 1);
        d.push([t * 1000, h1 + hs]); s1 += h1 * h1; s2 += hs * hs;
      }
      pl.setAxes({ x: { min: 0, max: 40, label: 'zaman (ms)' }, y: { min: -1.4, max: 1.4, label: 'faz akımı (pu)' }, y2: null });
      ser.push({ data: d, color: on ? BLUE : RED, width: 1.6, label: on ? 'LCL filtre sonrası' : 'filtresiz dönüştürücü akımı' });
      ro.set([{ k: 'THD (yaklaşık)', v: '%' + f(100 * Math.sqrt(s2 / s1), 1), hi: true }, { k: 'Anahtarlama', v: '2,5 kHz + 5 kHz' }, { k: 'Çözüm', v: 'filtre, PWM seçimi' }]);
    } else {                                 // weak grid: PV curves for SCR 2, 3, 6
      const curves = [[2, RED], [3, GOLD], [6, BLUE]];
      pl.setAxes({ x: { min: 0, max: 1.6, label: 'santral aktif gücü P (pu)' }, y: { min: 0.6, max: 1.15, label: 'PCC gerilimi (pu)' }, y2: null });
      let vAt = [];
      for (const [scr, col] of curves) {
        const X = 1 / scr, d = [];
        for (let i = 0; i <= 160; i++) { const v = pvNose(i / 100, on ? 0.3 : 0, X); if (v === null) break; d.push([i / 100, v]); }
        ser.push({ data: d, color: col, width: 2.2, label: `KDO = ${scr}` }); vAt.push(pvNose(1, on ? 0.3 : 0, X));
      }
      ro.set([{ k: 'V(P = 1), KDO 2', v: vAt[0] === null ? 'çöküş' : f(vAt[0], 3) + ' pu', hi: true }, { k: 'KDO 3', v: vAt[1] === null ? 'çöküş' : f(vAt[1], 3) + ' pu' }, { k: 'KDO 6', v: f(vAt[2], 3) + ' pu' }, { k: 'Q desteği', v: on ? '0,3 pu' : 'yok' }]);
    }
    pl.draw({ series: ser, marks });
  }
  draw();
}

/* ====================================================================================
   S34 · the whole chain at once: wind → PMSG → MSC → DC → GSC → PCC
   ==================================================================================== */
export function system(el) {
  const F = figure(el);
  const st = controls(F.box, [
    { key: 'v', label: 'Rüzgâr hızı', min: 3, max: 25, step: 0.1, value: 9, unit: 'm/s', fmt: v => f(v, 1) },
    { key: 'Vr', label: 'PCC gerilim hedefi', min: 0.96, max: 1.05, step: 0.005, value: 1.02, unit: 'pu', fmt: v => f(v, 3) }
  ], () => { calc(); S.redraw(); });
  const ro = readout(F.box);
  let O = null, T = 0, dots = [];
  function calc() {
    const t = turb(st.v), Sb = 5.5, P = t.Pe / 1e6, X = 0.12, Rr = 0.02;
    const Qm = Math.sqrt(Math.max(0, Sb * Sb - P * P)), Q = clamp((st.Vr - 1 - Rr * P / Sb) / X * Sb, -Qm, Qm), V = 1 + Rr * P / Sb + X * Q / Sb;
    O = { ...t, P, Q, Qm, V };
    ro.set([{ k: 'Rotor', v: f(t.n, 1) + ' dev/dk' }, { k: 'fₑ', v: f(t.fe, 1) + ' Hz' }, { k: 'P', v: f(P, 2) + ' MW', hi: true }, { k: 'Q', v: f(Q, 2) + ' / ±' + f(Qm, 2) + ' MVAr', hi: true }, { k: 'PCC', v: f(V, 3) + ' pu' }]);
  }
  const S = stage(F, 'tall', (c, W, H, k) => {
    if (!O) return;
    const names = ['PMSG', 'MSC', 'DC bara', 'GSC', 'PCC'], subs = [`${f(O.fe, 1)} Hz`, 'tork / hız', '≈ 1100 V', 'P–Q', `${f(O.V, 3)} pu`];
    const n = 5, gap = W * 0.03, bw = (W - gap * (n + 1)) / n, bh = Math.min(H * 0.22, 80 * k), y = H * 0.12;
    for (let i = 0; i < n; i++) {
      const x = gap + i * (bw + gap);
      rrect(c, x, y, bw, bh, 9 * k); c.fillStyle = '#fff'; c.fill(); c.strokeStyle = i === 4 ? RED : LN; c.lineWidth = i === 4 ? 1.8 : 1.1; c.stroke();
      txt(c, names[i], x + bw / 2, y + bh * 0.38, { k, size: 14.5, w: 600, mw: bw * 0.88 }); txt(c, subs[i], x + bw / 2, y + bh * 0.7, { k, size: 11.5, color: MU, mw: bw * 0.88 });
      if (i < n - 1) arrow(c, x + bw + 2, y + bh / 2, x + bw + gap - 2, y + bh / 2, FA, 1.3, 6 * k);
    }
    for (const d of dots) { c.fillStyle = d.q ? RED : GREEN; c.beginPath(); c.arc(d.x, y + bh + (d.q ? 26 : 12) * k, 3 * k, 0, TAU); c.fill(); }
    txt(c, 'P (yeşil): rüzgârdan şebekeye', gap, y + bh + 44 * k, { k, size: 11.5, color: GREEN, align: 'left' });
    txt(c, 'Q (kırmızı): yalnız GSC ↔ şebeke', gap, y + bh + 60 * k, { k, size: 11.5, color: RED, align: 'left' });
    // P–Q dial
    const cx = W * 0.72, cy = H * 0.9, R = Math.min(W * 0.22, H * 0.42);
    c.strokeStyle = FG; c.lineWidth = 2; c.beginPath(); c.arc(cx, cy, R, Math.PI, TAU); c.stroke();
    c.strokeStyle = LN; c.lineWidth = 1; c.beginPath(); c.moveTo(cx - R * 1.1, cy); c.lineTo(cx + R * 1.1, cy); c.moveTo(cx, cy); c.lineTo(cx, cy - R * 1.1); c.stroke();
    const px = cx + O.Q / 5.5 * R, py = cy - O.P / 5.5 * R;
    c.strokeStyle = GREEN; c.lineWidth = 1.4; c.beginPath(); c.moveTo(cx - O.Qm / 5.5 * R, py); c.lineTo(cx + O.Qm / 5.5 * R, py); c.stroke();
    c.fillStyle = BLUE; c.beginPath(); c.arc(px, py, 6 * k, 0, TAU); c.fill();
    txt(c, 'Q', cx + R * 1.1, cy - 10 * k, { k, size: 11.5, color: MU }); txt(c, 'P', cx - 10 * k, cy - R * 1.02, { k, size: 11.5, color: MU });
    txt(c, 'P–Q sınırı (5,5 MVA)', cx + R, cy - R - 24 * k, { k, size: 11.5, color: MU, align: 'right' });
  });
  loop(el, (tt, dt) => {
    T = tt; const W = S.cv.clientWidth, gap = W * 0.03, bw = (W - gap * 6) / 5, rate = O ? O.P / 5 : 0;
    if (Math.random() < rate * 0.8) dots.push({ x: gap, q: false });
    if (O && Math.random() < Math.abs(O.Q) / 5.5 * 0.8) dots.push({ x: O.Q >= 0 ? gap * 4 + bw * 3 : W - gap, q: true, dir: O.Q >= 0 ? 1 : -1 });
    for (const d of dots) d.x += (d.q ? d.dir : 1) * dt * W * 0.18;
    dots = dots.filter(d => d.q ? (d.dir > 0 ? d.x < W - gap : d.x > gap * 4 + bw * 3) : d.x < W - gap); S.redraw();
  });
  calc();
}

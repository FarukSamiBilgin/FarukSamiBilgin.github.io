// S3 — the 50 kW H-Darrieus rotor by the double-multiple-streamtube model: Cp–λ for several solidities, torque against azimuth,
// local angle of attack in polar form, and the standstill torque. Physics: lib/physics/dmst.js (NACA 0018-like polar approximation).
import { Plot, COLORS, slideScale } from '../plot.js';
import { controls, readout, figure, h } from '../ui.js';
import { t, onLang, num } from '../i18n.js';
import { DESIGN } from '../design.js';
import * as D from '../physics/dmst.js';

const FG = '#121212', MUTED = '#5c5c57', GRID = '#e8e8e2', AXIS = '#c4c4bd', ACC = '#da291c', BLUE = '#3d6a99', GOLD = '#b8892f';
const FONT = '"Archivo",-apple-system,"Segoe UI",Helvetica,Arial,sans-serif';
const LAMS = Array.from({ length: 29 }, (_, i) => 1 + 0.25 * i);
const R = DESIGN.vawt.R;

export function mount(el, opts = {}) {
  const compact = opts.compact === 'true', stack = opts.stack === '1';   // data-stack="1": iki grafik alt alta (slayt)
  const F = figure(el, {
    tr: '<b>H-Darrieus, DMST.</b> Her yan akım tüpünde iki aktüatör diski art arda: önce rüzgâr yönünde ilk yarı, sonra izdeki ikinci yarı. Azimut ψ = 0 kanadın rüzgâr üstü yarıya girdiği yerdir, ψ = 90° rüzgâra en yakın nokta. Statik profil verisi kullanılır (dinamik stall yok), bu yüzden sayılar bir üst sınır eğilimindedir.',
    en: '<b>H-Darrieus, DMST.</b> Each streamtube carries two actuator discs in series: first the upwind half, then the downwind half in the wake. Azimuth ψ = 0 is where the blade enters the upwind half, ψ = 90° the point nearest the wind. A static aerofoil polar is used (no dynamic stall), so the numbers lean towards an upper bound.'
  });
  const defs = [
    { key: 'lam', label: { tr: 'Uç hız oranı λ', en: 'Tip-speed ratio λ' }, min: 1, max: 7, step: 0.05, value: opts.lam ? +opts.lam : DESIGN.vawt.lambdaOpt, fmt: v => num(v, 2) },
    { key: 'sig', label: { tr: 'Katılık σ = Bc/R', en: 'Solidity σ = Bc/R' }, min: 0.1, max: 0.5, step: 0.01, value: 0.254, fmt: v => num(v, 3) }
  ];
  if (!compact) defs.push({ key: 'nb', type: 'seg', label: { tr: 'Kanat sayısı B (σ sabit)', en: 'Number of blades B (σ fixed)' }, options: [{ v: 2, label: '2' }, { v: 3, label: '3' }, { v: 4, label: '4' }], value: 3 });
  const st = controls(F.box, defs, update);
  const row = h('div', stack ? { style: 'display:grid;gap:6px' } : { class: 'figrow' }); F.box.append(row);
  const c1 = h('canvas', { class: 'plot' + (compact ? ' tall' : '') }), c2 = h('canvas', { class: 'plot' + (compact ? ' tall' : '') }), c3 = h('canvas', { class: 'plot tall' }), c4 = h('canvas', { class: 'plot' });
  row.append(c1, c2); if (stack) { c1.className = c2.className = 'plot'; c1.style.setProperty('--np', 2.2); c2.style.setProperty('--np', 2.2); }
  const row2 = h('div', { class: 'figrow', style: 'margin-top:14px' }); if (!compact) { F.box.append(row2); row2.append(c3, c4); }
  const p1 = new Plot(c1, { x: { min: 1, max: 8, label: { tr: 'Uç hız oranı λ = ΩR/V', en: 'Tip-speed ratio λ = ΩR/V' } }, y: { min: 0, max: 0.5, label: 'C_p' }, legendPos: 'right' });
  const p2 = new Plot(c2, { x: { min: 0, max: 360, label: { tr: 'Azimut ψ (°)', en: 'Azimuth ψ (°)' } }, y: { label: { tr: 'tork katsayısı  (ψ başına)', en: 'torque coefficient  (per ψ)' } }, legendPos: 'right' });
  const p4 = new Plot(c4, { x: { min: 0, max: 360, label: { tr: 'Rotor konumu ψ (°)', en: 'Rotor position ψ (°)' } }, y: { min: 0, label: { tr: 'durağan tork C_q (λ = 0)', en: 'standstill torque C_q (λ = 0)' } }, hover: true });
  const ro = readout(F.box), cache = new Map();
  const getCurve = (sg, nb) => { const k = sg.toFixed(3) + ':' + nb; if (!cache.has(k)) { if (cache.size > 30) cache.clear(); cache.set(k, D.cpCurveSolidity(LAMS, sg, { B: nb }).map((cp, i) => [LAMS[i], cp])); } return cache.get(k); };
  const par = (sg, nb) => ({ B: nb, c: sg * R / nb });
  let sol = null, opt = null;

  function update() {
    const nb = st.nb ?? 3, sg = st.sig, pr = par(sg, nb);
    sol = D.solveDMST(st.lam, { ...pr, nHalf: 60 }); opt = D.optimum(pr);
    const cur = getCurve(sg, nb), lo = getCurve(Math.max(0.1, sg - 0.1), nb), hi = getCurve(Math.min(0.5, sg + 0.15), nb);
    p1.draw({ series: stack ? [{ data: cur, color: COLORS[0], width: 2.4 }] : [
      { data: lo, label: `σ = ${num(Math.max(0.1, sg - 0.1), 2)}`, color: COLORS[2], width: 1.4 },
      { data: cur, label: `σ = ${num(sg, 2)}`, color: COLORS[0], width: 2.4 },
      { data: hi, label: `σ = ${num(Math.min(0.5, sg + 0.15), 2)}`, color: COLORS[3], width: 1.4 }],
      marks: [{ type: 'hline', y: DESIGN.vawt.CpMax, color: AXIS, dash: [5, 4], label: { tr: 'tasarım C_p 0,34', en: 'design C_p 0.34' } }, { type: 'vline', x: st.lam, color: ACC, dash: [2, 3] }, { type: 'point', x: st.lam, y: sol.Cp, color: ACC }] });
    if (stack) { p2.cfg.y.max = Math.max(...sol.qSum) * 2.0; p2.cfg.legendPos = 'left'; }
    const xs = sol.psiDeg.map(x => x), single = xs.map((x, i) => [x, sol.q[i]]), sum = xs.map((x, i) => [x, sol.qSum[i]]);
    p2.draw({ series: [{ data: single, label: { tr: 'tek kanat', en: 'one blade' }, color: COLORS[2], width: 1.6 }, { data: sum, label: { tr: `${nb} kanat toplamı`, en: `sum of ${nb} blades` }, color: ACC, width: 2.4 }],
      marks: [{ type: 'band', x0: 0, x1: 180, color: 'rgba(61,106,153,.06)' }, { type: 'hline', y: sol.Cq, color: FG, dash: [4, 3], label: { tr: 'ortalama', en: 'mean' } }, { type: 'hline', y: 0, color: AXIS }, { type: 'text', x: 90, y: Math.min(...sol.q) * 0.95, text: { tr: 'rüzgâr üstü yarı', en: 'upwind half' }, align: 'center', color: BLUE }, { type: 'text', x: 270, y: Math.min(...sol.q) * 0.95, text: { tr: 'rüzgâr altı yarı', en: 'downwind half' }, align: 'center', color: MUTED }] });
    let stq = null;
    if (!compact) {
      polar(); stq = D.staticTorque(pr);
      p4.draw({ series: [{ data: stq.psiDeg.map((x, i) => [x, stq.qSum[i]]), color: GOLD, label: { tr: `${nb} kanat toplamı`, en: `sum of ${nb} blades` } }], marks: [{ type: 'hline', y: stq.Cq0, color: FG, dash: [4, 3], label: { tr: 'ortalama', en: 'mean' } }, { type: 'hline', y: 0, color: AXIS }] });
    }
    ro.set([
      { k: { tr: `C_p (λ = ${num(st.lam, 2)})`, en: `C_p (λ = ${num(st.lam, 2)})` }, v: num(sol.Cp, 3), hi: true },
      { k: { tr: 'C_p,maks (bu σ)', en: 'C_p,max (this σ)' }, v: `${num(opt.Cp, 3)} @ λ = ${num(opt.lambda, 2)}`, hi: true },
      { k: { tr: 'Tork dalgalanması (tepe-tepe/ort.)', en: 'Torque ripple (pk-pk / mean)' }, v: num(100 * sol.ripple, 0) + ' %' },
      { k: { tr: 'Dönme hızı (V = 12 m/s)', en: 'Rotor speed (V = 12 m/s)' }, v: num(st.lam * 12 / R * 30 / Math.PI, 1) + ' rpm' },
      { k: { tr: 'Katılık σ', en: 'Solidity σ' }, v: num(sg, 3) },
      ...(stq ? [{ k: { tr: 'Durağan tork: ort. / en az', en: 'Standstill torque: mean / min' }, v: `${num(stq.Cq0, 4)} / ${num(stq.qMin, 4)}` }] : [])
    ]);
  }

  // local angle of attack on the rotor circle: radius = ring at 0° offset by α, so the excursion beyond the stall rings is visible
  function polar() {
    const cv = c3, dpr = Math.min(devicePixelRatio || 1, 2), k = slideScale(cv), W = cv.clientWidth / k, Hh = cv.clientHeight / k; if (!W || !Hh || !sol) return;
    if (cv.width !== Math.round(W * k * dpr) || cv.height !== Math.round(Hh * k * dpr)) { cv.width = Math.round(W * k * dpr); cv.height = Math.round(Hh * k * dpr); }
    const c = cv.getContext('2d'); c.setTransform(dpr * k, 0, 0, dpr * k, 0, 0); c.clearRect(0, 0, W, Hh);
    const cx = W / 2, cy = Hh / 2 + 22, r0 = Math.min(W, Hh) * 0.27, kpx = r0 / 26;       // 26° of α per r0
    c.lineWidth = 1; c.font = `400 11px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    // wind arrow
    c.strokeStyle = MUTED; c.fillStyle = MUTED; c.beginPath(); c.moveTo(12, cy); c.lineTo(52, cy); c.stroke(); c.beginPath(); c.moveTo(52, cy); c.lineTo(45, cy - 4); c.lineTo(45, cy + 4); c.closePath(); c.fill(); c.fillText(t({ tr: 'rüzgâr', en: 'wind' }), 32, cy - 12);
    const pos = (psi, rr) => { const th = Math.PI / 2 + psi * Math.PI / 180; return [cx + rr * Math.cos(th), cy - rr * Math.sin(th)]; };
    for (const [a, col, dash] of [[-13, ACC, [4, 4]], [0, AXIS, []], [13, ACC, [4, 4]]]) { c.strokeStyle = col; c.setLineDash(dash); c.beginPath(); c.arc(cx, cy, r0 + a * kpx, 0, 7); c.stroke(); }
    c.setLineDash([]); c.fillStyle = ACC; c.textAlign = 'left'; c.fillText(t({ tr: 'stall ±13°', en: 'stall ±13°' }), cx + r0 + 13 * kpx + 4 - 62, cy - r0 - 13 * kpx - 8 + 2 * 0);
    c.fillStyle = MUTED; c.fillText('α = 0', cx + 4, cy - r0 - 2);
    for (const psi of [0, 90, 180, 270]) { const [x0, y0] = pos(psi, r0 - 30 * kpx * 0.5), [x1, y1] = pos(psi, r0 + 16 * kpx); c.strokeStyle = GRID; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); const [tx, ty] = pos(psi, r0 + 22 * kpx); c.fillStyle = MUTED; c.textAlign = 'center'; c.fillText(`ψ=${psi}°`, tx, ty); }
    c.strokeStyle = BLUE; c.lineWidth = 2; c.beginPath();
    sol.psiDeg.forEach((p, i) => { const [x, y] = pos(p, r0 + sol.alphaDeg[i] * kpx); i ? c.lineTo(x, y) : c.moveTo(x, y); });
    c.closePath(); c.stroke();
    c.fillStyle = MUTED; c.textAlign = 'left'; c.font = `400 11.5px ${FONT}`; c.fillText(t({ tr: 'Yerel hücum açısı α(ψ): içe sapma = negatif (rüzgâr üstü), dışa = pozitif', en: 'Local angle of attack α(ψ): inward = negative (upwind half), outward = positive' }), 10, 14);
    c.fillText(`α ∈ [${num(Math.min(...sol.alphaDeg), 1)}°, ${num(Math.max(...sol.alphaDeg), 1)}°]`, 10, 30);
  }
  new ResizeObserver(() => polar()).observe(c3); onLang(update);
  update();
  return { state: st, redraw: update };
}

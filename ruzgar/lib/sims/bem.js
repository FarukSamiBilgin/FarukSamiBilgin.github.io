// S2 — BEM rotor of the 3 MW HAWT: Cp–λ and Ct–λ, span-wise α, a, a′, and the aerofoil section with its velocity triangle.
// Physics: lib/physics/bem.js (blade planform from lib/physics/blade-planform.js, NACA 4412-like polar approximation).
import { Plot, COLORS, slideScale } from '../plot.js';
import { controls, readout, figure, h } from '../ui.js';
import { t, lang, onLang, num } from '../i18n.js';
import * as B from '../physics/bem.js';

const FG = '#121212', MUTED = '#5c5c57', AXIS = '#c4c4bd', ACC = '#da291c', BLUE = '#3d6a99', GOLD = '#b8892f';
const FONT = '"Archivo",-apple-system,"Segoe UI",Helvetica,Arial,sans-serif';
const LAMS = Array.from({ length: 25 }, (_, i) => 2 + 0.5 * i);
const DEG = Math.PI / 180;

export function mount(el, opts = {}) {
  const compact = opts.compact === 'true';
  const F = figure(el, {
    tr: '<b>BEM çözücüsü, 3 MW rotor.</b> Her halka, momentum ve kanat elemanı denklemlerinin Prandtl kayıplı çözümüdür. Altta seçilen yarıçapta kesit: hız üçgeni ve açılar o halkanın çözümünden gelir (profil: kalınlığı kanat planından, kamburu 4412-benzeri).',
    en: '<b>BEM solver, 3 MW rotor.</b> Each annulus is the Prandtl-loss solution of the momentum and blade-element equations. The section below is drawn at the chosen radius: the velocity triangle and the angles come from the solution of that annulus (thickness from the blade planform, 4412-like camber).'
  });
  const defs = [
    { key: 'lam', label: { tr: 'Uç hız oranı λ', en: 'Tip-speed ratio λ' }, min: 2, max: 14, step: 0.1, value: 8, fmt: v => num(v, 1) },
    { key: 'beta', label: { tr: 'Pitch açısı β', en: 'Pitch angle β' }, min: -4, max: 20, step: 0.5, value: 0, unit: '°', fmt: v => num(v, 1) },
    { key: 'mu', label: { tr: 'Kesit yarıçapı r/R', en: 'Section radius r/R' }, min: 0.15, max: 0.98, step: 0.01, value: 0.5, fmt: v => num(v, 2) }
  ];
  if (!compact) defs.push({ key: 'nb', type: 'seg', label: { tr: 'Kanat sayısı B (kord sabit)', en: 'Number of blades B (chord fixed)' }, options: [{ v: 2, label: '2' }, { v: 3, label: '3' }, { v: 4, label: '4' }], value: 3 });
  const st = controls(F.box, defs, update);
  const row = h('div', { class: 'figrow' }); F.box.append(row);
  const c1 = h('canvas', { class: 'plot ' + (compact ? 'tall' : '') }), c2 = h('canvas', { class: 'plot' }), c3 = h('canvas', { class: 'plot ' + (compact ? '' : 'tall'), style: 'margin-top:8px' });
  row.append(c1); if (!compact) row.append(c2); F.box.append(c3);
  const p1 = new Plot(c1, { x: { min: 2, max: 14, label: { tr: 'Uç hız oranı λ', en: 'Tip-speed ratio λ' } }, y: { min: 0, max: 1.3, label: 'C_p , C_t' }, legendPos: 'right' });
  const p2 = new Plot(c2, { x: { min: 0.1, max: 1, label: { tr: 'Yarıçap oranı r/R', en: 'Radius ratio r/R' } }, y: { label: { tr: 'Hücum açısı α (°)', en: 'Angle of attack α (°)' }, min: 0, max: 20 }, y2: { label: { tr: 'a  ve  10·a′', en: 'a  and  10·a′' }, color: ACC, min: 0, max: 0.6 }, legendPos: 'right' });
  const ro = readout(F.box);
  const cache = new Map();
  const curves = (beta, nb) => { const key = beta + ':' + nb; if (!cache.has(key)) { if (cache.size > 12) cache.clear(); cache.set(key, B.cpCurve(LAMS, beta, { B: nb })); } return cache.get(key); };
  let last = null;

  function update() {
    const nb = st.nb ?? 3, sol = B.solveRotor(st.lam, { n: 40, pitchDeg: st.beta, B: nb });
    last = { sol, nb };
    const c0 = curves(0, nb), cb = st.beta === 0 ? null : curves(st.beta, nb);
    const series = [
      { data: c0.map(p => [p.lambda, p.Cp]), label: { tr: 'C_p (β = 0°)', en: 'C_p (β = 0°)' }, color: COLORS[0] },
      { data: c0.map(p => [p.lambda, p.Ct]), label: { tr: 'C_t (β = 0°)', en: 'C_t (β = 0°)' }, color: COLORS[2] }
    ];
    if (cb) series.push({ data: cb.map(p => [p.lambda, p.Cp]), label: { tr: `C_p (β = ${num(st.beta, 1)}°)`, en: `C_p (β = ${num(st.beta, 1)}°)` }, color: ACC, dash: [5, 3] }, { data: cb.map(p => [p.lambda, p.Ct]), label: { tr: `C_t (β = ${num(st.beta, 1)}°)`, en: `C_t (β = ${num(st.beta, 1)}°)` }, color: COLORS[3], dash: [5, 3] });
    p1.draw({ series, marks: [{ type: 'hline', y: B.BETZ, color: AXIS, dash: [6, 4], label: { tr: 'Betz 16/27', en: 'Betz 16/27' } }, { type: 'vline', x: st.lam, color: ACC, dash: [2, 3] }, { type: 'point', x: st.lam, y: sol.Cp, color: ACC, r: 5 }, { type: 'point', x: st.lam, y: sol.Ct, color: ACC, r: 4, hollow: true }] });
    if (!compact) {
      const sp = sol.span.filter(e => e.mu >= 0.12);
      p2.draw({ series: [
        { data: sp.map(e => [e.mu, e.alphaDeg]), label: { tr: 'α (sol eksen)', en: 'α (left axis)' }, color: COLORS[0] },
        { data: sp.map(e => [e.mu, e.a]), label: 'a', color: ACC, y2: true },
        { data: sp.map(e => [e.mu, 10 * e.ap]), label: '10·a′', color: COLORS[3], y2: true }],
        marks: [{ type: 'vline', x: st.mu, color: BLUE, dash: [4, 3] }, { type: 'hline', y: 1 / 3, y2: true, color: ACC, dash: [2, 4] }] });
    }
    sketch();
    const e = pick(), alphaS = e.alphaDeg;
    ro.set([
      { k: { tr: `C_p (λ = ${num(st.lam, 1)}, β = ${num(st.beta, 1)}°)`, en: `C_p (λ = ${num(st.lam, 1)}, β = ${num(st.beta, 1)}°)` }, v: num(sol.Cp, 3), hi: true },
      { k: { tr: 'C_t (itki katsayısı)', en: 'C_t (thrust coefficient)' }, v: num(sol.Ct, 3) },
      { k: { tr: 'Betz oranı C_p/(16/27)', en: 'Betz ratio C_p/(16/27)' }, v: num(100 * sol.Cp / B.BETZ, 1) + ' %' },
      { k: { tr: `α (r = ${num(e.r, 1)} m)`, en: `α (r = ${num(e.r, 1)} m)` }, v: num(alphaS, 1) + '°' },
      { k: { tr: 'φ (akış açısı)', en: 'φ (inflow angle)' }, v: num(e.phiDeg, 1) + '°' },
      { k: { tr: 'a  /  a′', en: 'a  /  a′' }, v: `${num(e.a, 3)} / ${num(e.ap, 4)}` },
      { k: { tr: 'Prandtl F', en: 'Prandtl F' }, v: num(e.F, 3) },
      { k: { tr: 'Yerel C_l / C_d', en: 'Local C_l / C_d' }, v: `${num(e.Cl, 2)} / ${num(e.Cd, 4)}` }
    ]);
  }
  const pick = () => last.sol.span.reduce((b, e) => Math.abs(e.mu - st.mu) < Math.abs(b.mu - st.mu) ? e : b);

  // ---- aerofoil section with the velocity triangle ----
  // Frame: x to the right is the rotor plane (the blade moves to the right), y up is against the wind, so the relative wind runs left and down.
  function sketch() {
    const cv = c3, dpr = Math.min(devicePixelRatio || 1, 2), k = slideScale(cv), W = cv.clientWidth / k, Hh = cv.clientHeight / k; if (!W || !Hh || !last) return;
    if (cv.width !== Math.round(W * k * dpr) || cv.height !== Math.round(Hh * k * dpr)) { cv.width = Math.round(W * k * dpr); cv.height = Math.round(Hh * k * dpr); }
    const c = cv.getContext('2d'); c.setTransform(dpr * k, 0, 0, dpr * k, 0, 0); c.clearRect(0, 0, W, Hh);
    const e = pick(), phi = e.phiDeg * DEG, theta = (e.twistDeg + st.beta) * DEG;
    const lamR = st.lam * e.mu, ax = 1 - e.a, tg = lamR * (1 + e.ap), Wm = Math.hypot(ax, tg);
    const S = Math.min(W * 0.34, Hh * 0.5), ch = Math.min(W * 0.30, 260), ox = W * 0.5, oy = Hh * 0.6;     // leading edge at (ox, oy)
    const X = (x, y) => [ox + x, oy - y];
    const arrow = (x0, y0, x1, y1, col, w = 1.6, dash) => {
      const [a, b] = X(x0, y0), [d, f] = X(x1, y1), an = Math.atan2(f - b, d - a);
      c.strokeStyle = col; c.fillStyle = col; c.lineWidth = w; c.setLineDash(dash || []); c.beginPath(); c.moveTo(a, b); c.lineTo(d, f); c.stroke(); c.setLineDash([]);
      c.beginPath(); c.moveTo(d, f); c.lineTo(d - 9 * Math.cos(an - 0.35), f - 9 * Math.sin(an - 0.35)); c.lineTo(d - 9 * Math.cos(an + 0.35), f - 9 * Math.sin(an + 0.35)); c.closePath(); c.fill();
    };
    const label = (txt, x, y, col = FG, al = 'left') => { c.fillStyle = col; c.font = `500 12px ${FONT}`; c.textAlign = al; c.textBaseline = 'middle'; const [a, b] = X(x, y); c.fillText(t(txt), a, b); };
    // aerofoil outline (4-digit family: camber 4 % at 40 %, thickness from the span position)
    const m = 0.04, pc = 0.4, N = 60, up = [], lo = [], thick = Math.min(0.40, Math.max(0.12, 0.18 + (0.75 - e.mu) * 0.12));
    for (let i = 0; i <= N; i++) {
      const xx = 0.5 * (1 - Math.cos(Math.PI * i / N)), yt = 5 * thick * (0.2969 * Math.sqrt(xx) - 0.126 * xx - 0.3516 * xx * xx + 0.2843 * xx ** 3 - 0.1036 * xx ** 4);
      const yc = xx < pc ? m / (pc * pc) * (2 * pc * xx - xx * xx) : m / ((1 - pc) ** 2) * ((1 - 2 * pc) + 2 * pc * xx - xx * xx), dy = xx < pc ? 2 * m / (pc * pc) * (pc - xx) : 2 * m / ((1 - pc) ** 2) * (pc - xx), th = Math.atan(dy);
      up.push([xx - yt * Math.sin(th), yc + yt * Math.cos(th)]); lo.push([xx + yt * Math.sin(th), yc - yt * Math.cos(th)]);
    }
    const tvec = [-Math.cos(theta), -Math.sin(theta)], nvec = [Math.sin(theta), -Math.cos(theta)];
    const P = ([xi, eta]) => [xi * ch * tvec[0] + eta * ch * nvec[0], xi * ch * tvec[1] + eta * ch * nvec[1]];
    // rotor plane
    c.strokeStyle = AXIS; c.setLineDash([6, 4]); c.lineWidth = 1; { const [a0, b0] = X(-ox + 8, 0), [a1, b1] = X(W - ox - 8, 0); c.beginPath(); c.moveTo(a0, b0); c.lineTo(a1, b1); c.stroke(); } c.setLineDash([]);
    label({ tr: 'dönme düzlemi', en: 'rotor plane' }, W - ox - 10, -12, MUTED, 'right');
    // chord extended backwards (towards the upper right) and the relative-wind line: φ and θ are measured from the rotor plane, α between the two
    const Lw = Math.min(W * 0.42, 420);
    c.strokeStyle = GOLD; c.setLineDash([3, 3]); c.lineWidth = 1.2; { const [a, b] = X(0, 0), [d, f] = X(Lw * Math.cos(theta), Lw * Math.sin(theta)); c.beginPath(); c.moveTo(a, b); c.lineTo(d, f); c.stroke(); } c.setLineDash([]);
    // velocity triangle: W drawn so that it ends at the leading edge; its components along the plane and the axis
    const kv = S / Math.max(Wm, 1e-6), tx = tg * kv, ay = ax * kv;
    arrow(tx, ay, 0, 0, FG, 2.2);
    arrow(tx, ay, 0, ay, BLUE, 1.5, [5, 3]);                        // tangential component, towards −x
    arrow(0, ay, 0, 0, GOLD, 1.5, [5, 3]);                          // axial component, downwind
    label({ tr: 'W', en: 'W' }, tx * 0.5 + 8, ay * 0.5 + 6, FG);
    label({ tr: 'Ωr(1+a′)', en: 'Ωr(1+a′)' }, tx * 0.5, ay + 12, BLUE, 'center');
    label({ tr: 'V(1−a)', en: 'V(1−a)' }, 8, ay * 0.5, GOLD);
    // blade section
    c.beginPath(); up.concat(lo.slice().reverse()).forEach((p, i) => { const q = P(p), [x, y] = X(q[0], q[1]); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.closePath();
    c.fillStyle = '#12121222'; c.fill(); c.strokeStyle = FG; c.lineWidth = 1.6; c.stroke();
    const [lx, ly] = X(0, 0); c.beginPath(); c.arc(lx, ly, 3.2, 0, 7); c.fillStyle = ACC; c.fill();
    // lift (perpendicular to W, towards the downwind side)
    const Ls = 70 * Math.min(1.5, Math.abs(e.Cl) + 0.15), mid = P([0.3, 0]), sp_ = Math.sin(phi), cp_ = Math.cos(phi);
    arrow(mid[0], mid[1], mid[0] + sp_ * Ls, mid[1] - cp_ * Ls, ACC, 2);
    label({ tr: 'taşıma L', en: 'lift L' }, mid[0] + sp_ * Ls + 6, mid[1] - cp_ * Ls - 4, ACC);
    // angle arcs on the right of the leading edge: canvas angles are negative above the horizontal
    const ang = (r, a0_, a1_, col) => { c.strokeStyle = col; c.lineWidth = 2; c.beginPath(); c.arc(lx, ly, r, -Math.max(a0_, a1_), -Math.min(a0_, a1_)); c.stroke(); };
    ang(Lw * 0.55, 0, phi, BLUE); ang(Lw * 0.4, 0, theta, GOLD); ang(Lw * 0.7, theta, phi, ACC);
    c.textBaseline = 'middle'; c.textAlign = 'left'; c.font = `500 13px ${FONT}`;
    const rows = [[BLUE, `φ = ${num(e.phiDeg, 1)}°  ${t({ tr: 'akış açısı', en: 'inflow angle' })}`], [GOLD, `θ = ${num(e.twistDeg + st.beta, 1)}°  ${t({ tr: 'burulma + pitch', en: 'twist + pitch' })}`], [ACC, `α = φ − θ = ${num(e.alphaDeg, 1)}°  ${t({ tr: 'hücum açısı', en: 'angle of attack' })}`]];
    rows.forEach(([col, txt], i) => { c.fillStyle = col; c.fillText(txt, 14, 18 + i * 19); });
    c.fillStyle = MUTED; c.font = `400 12px ${FONT}`;
    c.fillText(t({ tr: `r = ${num(e.r, 1)} m,  kord ${num(e.c, 2)} m,  burulma ${num(e.twistDeg, 1)}°,  pitch ${num(st.beta, 1)}°`, en: `r = ${num(e.r, 1)} m,  chord ${num(e.c, 2)} m,  twist ${num(e.twistDeg, 1)}°,  pitch ${num(st.beta, 1)}°` }), 14, 18 + 3 * 19 + 2);
    c.fillText(t({ tr: 'Hava yukarıdan gelir, kanat sağa gider; bağıl rüzgâr sola ve aşağıya akar.', en: 'Air comes from above and the blade moves to the right, so the relative wind runs left and down.' }), 14, Hh - 12);
  }
  new ResizeObserver(() => sketch()).observe(c3); onLang(() => { update(); });
  update();
  return { state: st, redraw: update };
}

// S10 — phasor diagram of a two-bus line and the P–V (nose) curve.  Source Vs behind Z = R + jX, load (P, Q) at the receiving bus.
// Base: 100 MVA, 154 kV (Zb = 237 Ω); overhead line x' = 0.40 Ω/km (typical).
import { Plot, slideScale } from '../plot.js';
import { controls, readout, figure, h } from '../ui.js';
import { t, onLang, num, sig } from '../i18n.js';
import { twoBus, pvCurve, cabs, noseP } from '../physics/grid.js';

const SB = 100, VB = 154, ZB = VB * VB / SB, XPRIME = 0.40;
const FG = '#121212', MUTED = '#5c5c57', RED = '#da291c', BLUE = '#3d6a99', GOLD = '#b8892f', GREEN = '#5b8a5a';

export function mount(el, opts = {}) {
  const compact = opts.compact === 'true';
  const F = figure(el, {
    tr: '<b>İki bara modeli.</b> Kaynak gerilimi 1,00 pu; alıcı barada çekilen güç (P, Q). Negatif P, Q: bara güç basıyor (rüzgâr santrali). Fazör şeklinde V_r yatay referanstır; V_s = V_r + (R + jX)·I.',
    en: '<b>Two-bus model.</b> Source voltage 1.00 pu; power (P, Q) drawn at the receiving bus. Negative P, Q means the bus injects power (a wind plant). In the phasor plot V_r is the horizontal reference; V_s = V_r + (R + jX)·I.'
  });
  const defs = [
    { key: 'P', label: { tr: 'Çekilen P', en: 'Drawn P' }, min: -100, max: 150, step: 1, value: 60, unit: 'MW', fmt: v => v.toFixed(0) },
    { key: 'Q', label: { tr: 'Çekilen Q (endüktif +)', en: 'Drawn Q (inductive +)' }, min: -60, max: 80, step: 1, value: 20, unit: 'Mvar', fmt: v => v.toFixed(0) },
    { key: 'XR', label: { tr: 'Hat X/R', en: 'Line X/R' }, min: 1, max: 15, step: 0.5, value: 8, fmt: v => v.toFixed(1) },
    { key: 'len', label: { tr: 'Hat uzunluğu', en: 'Line length' }, min: 10, max: 200, step: 5, value: 60, unit: 'km', fmt: v => v.toFixed(0) }
  ];
  if (!compact) defs.push({ key: 'Qc', label: { tr: 'Alıcı barada kondansatör', en: 'Capacitor at the receiving bus' }, min: 0, max: 60, step: 1, value: 0, unit: 'Mvar', fmt: v => v.toFixed(0) });
  const st = controls(F.box, defs, draw);
  const row = h('div', { class: 'figrow' }); F.box.append(row);
  const cv1 = h('canvas', { class: 'plot' + (compact ? ' tall' : '') }), cv2 = F.canvas(compact ? 'tall' : '');
  row.append(cv1, cv2);
  const p = new Plot(cv2, { x: { min: 0, label: { tr: 'Çekilen güç P (MW)', en: 'Drawn power P (MW)' } }, y: { min: 0, max: 1.15, label: { tr: 'V alıcı (pu)', en: 'V receiving (pu)' } }, legendPos: 'right' });
  const ro = readout(F.box);
  let last = null;

  function line() { const X = XPRIME * st.len / ZB, R = X / st.XR; return { R, X }; }
  function draw() {
    const { R, X } = line(), Qc = st.Qc || 0, P = st.P / SB, Q = (st.Q - Qc) / SB;
    const r = twoBus({ Vs: 1, R, X, P, Q });
    last = { r, R, X, P, Q };
    // P–V curves for three power factors of the load (Q = P tanφ), compensation Qc held fixed
    const curves = [[-0.33, { tr: 'cos φ 0,95 kapasitif', en: 'pf 0.95 leading' }, GREEN], [0, { tr: 'cos φ 1', en: 'pf 1' }, FG], [0.33, { tr: 'cos φ 0,95 endüktif', en: 'pf 0.95 lagging' }, RED]];
    const series = curves.map(([tp, lab, col]) => { const c = pvCurve({ Vs: 1, R, X, tanphi: tp, Qinj: Qc / SB }, 70); return { data: c.curve.map(([x, y]) => [x * SB, y]), label: lab, color: col, width: 1.6 }; });
    const marks = [{ type: 'hband', y0: 0.9, y1: 1.1, color: 'rgba(91,138,90,.08)' }];
    if (r) marks.push({ type: 'point', x: st.P, y: r.V, r: 5.5, color: BLUE, label: { tr: 'çalışma noktası', en: 'operating point' } });
    p.setAxes({ x: { min: 0, max: Math.max(150, ...series.map(s => Math.max(...s.data.map(d => d[0])))) * 1.0, label: { tr: 'Çekilen güç P (MW)', en: 'Drawn power P (MW)' } } });
    p.draw({ series, marks });
    drawPhasor();
    ro.set(r ? [
      { k: { tr: 'V alıcı', en: 'V receiving' }, v: num(r.V, 3) + ' pu', hi: true },
      { k: { tr: 'ΔV tam', en: 'ΔV exact' }, v: num((r.V - 1) * 100, 2) + ' %' },
      { k: { tr: 'ΔV ≈ −(RP+XQ)/V', en: 'ΔV ≈ −(RP+XQ)/V' }, v: num(-r.dVapprox * 100, 2) + ' %' },
      { k: { tr: 'Hat kaybı P', en: 'Line loss P' }, v: sig(r.loss * SB, 3) + ' MW' },
      { k: { tr: 'Hat Q kaybı', en: 'Line Q loss' }, v: sig(r.qloss * SB, 3) + ' Mvar' },
      { k: { tr: 'Yük açısı δ', en: 'Angle δ' }, v: num(r.delta * 180 / Math.PI, 2) + '°' },
      { k: { tr: 'Burun P', en: 'Nose P' }, v: sig(noseP({ Vs: 1, R, X, tanphi: Q / (P || 1e-9), Qinj: 0 }) * SB, 3) + ' MW' }
    ] : [{ k: { tr: 'Durum', en: 'State' }, v: { tr: 'çözüm yok (burun aşıldı)', en: 'no solution (beyond the nose)' }, hi: true }]);
  }
  function drawPhasor() {
    const cv = cv1, dpr = Math.min(devicePixelRatio || 1, 2), k = slideScale(cv), W = cv.clientWidth / k, H = cv.clientHeight / k; if (!W || !H || !last) return;
    if (cv.width !== Math.round(W * k * dpr)) { cv.width = Math.round(W * k * dpr); cv.height = Math.round(H * k * dpr); }
    const c = cv.getContext('2d'); c.setTransform(dpr * k, 0, 0, dpr * k, 0, 0); c.clearRect(0, 0, W, H);
    c.font = '500 12px "Archivo",sans-serif'; c.textBaseline = 'middle';
    const { r, R, X } = last;
    if (!r) { c.fillStyle = MUTED; c.textAlign = 'center'; c.fillText(t({ tr: 'Çözüm yok', en: 'No solution' }), W / 2, H / 2); return; }
    // voltage phasors in pu, current phasor drawn scaled to be visible (marked)
    const Vr = r.Vr, I = r.I, RI = [R * I[0], R * I[1]], jXI = [-X * I[1], X * I[0]];
    const pts = [[0, 0], Vr, [Vr[0] + RI[0], Vr[1] + RI[1]], r.Vs];
    const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]);
    const xmin = Math.min(0, ...xs), xmax = Math.max(...xs), ymin = Math.min(...ys, -0.02), ymax = Math.max(...ys, 0.02);
    // magnify the small drops: voltages are plotted around the origin, so show the tip region (zoomed) and say so
    const cx0 = Math.min(Vr[0], r.Vs[0]) - 0.04, cx1 = Math.max(Vr[0], r.Vs[0]) + 0.04, span = Math.max(cx1 - cx0, 0.16);
    const cy = (ymin + ymax) / 2, sc = Math.min((W - 90) / span, (H - 60) / Math.max(span * 0.6, (ymax - ymin) * 1.6, 0.1));
    const X0 = 45 - cx0 * sc, Y0 = H / 2 + cy * sc, tp = q => [X0 + q[0] * sc, Y0 - q[1] * sc];
    const arrow = (a, b, col, lab, w = 2.2, dashed, dy, mid, left) => {
      const A = tp(a), B = tp(b), ang = Math.atan2(B[1] - A[1], B[0] - A[0]);
      c.strokeStyle = col; c.fillStyle = col; c.lineWidth = w; c.setLineDash(dashed ? [5, 4] : []);
      c.beginPath(); c.moveTo(...A); c.lineTo(...B); c.stroke(); c.setLineDash([]);
      c.beginPath(); c.moveTo(...B); c.lineTo(B[0] - 9 * Math.cos(ang - 0.4), B[1] - 9 * Math.sin(ang - 0.4)); c.lineTo(B[0] - 9 * Math.cos(ang + 0.4), B[1] - 9 * Math.sin(ang + 0.4)); c.closePath(); c.fill();
      if (lab && mid) { c.textAlign = 'left'; c.fillText(lab, (A[0] + B[0]) / 2 + 10, (A[1] + B[1]) / 2 + dy); } else if (lab && left) { c.textAlign = 'right'; c.fillText(lab, B[0] - 10, B[1] + dy); } else if (lab) { c.textAlign = B[0] > W - 60 ? 'right' : 'left'; c.fillText(lab, B[0] + (B[0] > W - 60 ? -10 : 8), B[1] + (dy || -10)); }
    };
    // reference axis through the receiving-end phasor
    c.strokeStyle = '#e8e8e2'; c.lineWidth = 1; c.beginPath(); c.moveTo(0, Y0 + 0.5); c.lineTo(W, Y0 + 0.5); c.stroke();
    const t1 = [Vr[0] + RI[0], Vr[1] + RI[1]];
    arrow([0, 0], Vr, FG, 'V_r', 2.2, false, 16, false, true);
    arrow(Vr, t1, GOLD, 'R·I', 2.2, false, 18, true);
    arrow(t1, r.Vs, RED, 'jX·I', 2.2, false, 4, true);
    arrow([0, 0], r.Vs, BLUE, 'V_s', 2.2, false, -14);
    // current drawn from the origin, scaled so that |I| = 0.25 of the horizontal span (marked)
    const ki = 0.22 * span / Math.max(cabs(I), 1e-9); arrow(Vr, [Vr[0] + I[0] * ki, Vr[1] + I[1] * ki], GREEN, 'I (×' + sig(ki, 2) + ')', 2, true, 14);
    c.fillStyle = MUTED; c.textAlign = 'left'; c.font = '400 11.5px "Archivo",sans-serif';
    c.fillText(t({ tr: 'Görünüm yakınlaştırılmış; gerilimler pu, V_r = ' + num(r.V, 3), en: 'View zoomed; voltages in pu, V_r = ' + num(r.V, 3) }), 12, H - 14);
    c.fillText(t({ tr: 'δ = ' + num(r.delta * 180 / Math.PI, 2) + '°,  φ = ' + num(Math.atan2(-I[1], I[0]) * 180 / Math.PI, 1) + '°', en: 'δ = ' + num(r.delta * 180 / Math.PI, 2) + '°,  φ = ' + num(Math.atan2(-I[1], I[0]) * 180 / Math.PI, 1) + '°' }), 12, 16);
  }
  new ResizeObserver(drawPhasor).observe(cv1); onLang(drawPhasor);
  draw();
  return {};
}

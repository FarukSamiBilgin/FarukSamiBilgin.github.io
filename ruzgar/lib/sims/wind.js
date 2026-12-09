// S1 — the wind resource: Weibull density and its power-weighted counterpart, cumulative shares, wind rose, shear profile.
// Physics: lib/physics/weibull.js. Example values only; nothing here is a measurement.
import { Plot, sample, COLORS, slideScale } from '../plot.js';
import { controls, readout, figure, h } from '../ui.js';
import { t, lang, onLang, num, sig } from '../i18n.js';
import { DESIGN } from '../design.js';
import * as W from '../physics/weibull.js';

const SECT = {
  tr: ['K', 'KKD', 'KD', 'DKD', 'D', 'DGD', 'GD', 'GGD', 'G', 'GGB', 'GB', 'BGB', 'B', 'BKB', 'KB', 'KKB'],
  en: ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW']
};
const PRESETS = [
  { v: 'd', label: { tr: 'Tasarım sahası (örnek)', en: 'Design site (example)' }, k: DESIGN.site.k, c: DESIGN.site.c, alpha: DESIGN.site.alpha, alt: 0 },
  { v: 'hi', label: { tr: 'Kıyı, güçlü (örnek)', en: 'Coastal, strong (example)' }, k: 2.3, c: 9.5, alpha: 0.11, alt: 0 },
  { v: 'lo', label: { tr: 'İç kesim, zayıf (örnek)', en: 'Inland, weak (example)' }, k: 1.8, c: 6.2, alpha: 0.22, alt: 800 }
];
const FG = '#121212', MUTED = '#5c5c57', GRID = '#e8e8e2', AXIS = '#c4c4bd', ACC = '#da291c';
const FONT = '"Archivo",-apple-system,"Segoe UI",Helvetica,Arial,sans-serif';

export function mount(el, opts = {}) {
  const compact = opts.compact === 'true';
  const F = figure(el, {
    tr: '<b>Rüzgâr kaynağı.</b> Sol üst: hız yoğunluğu f(v) ve güç ağırlıklı ½ρv³f(v); alanı ortalama güç yoğunluğudur. Sağ üst: zamanın ve enerjinin birikimli payı. Alt: yön frekansı (rüzgârın <i>geldiği</i> yön) ve yükseklikle ortalama hız. Hepsi örnek değerlerdir.',
    en: '<b>The wind resource.</b> Top left: speed density f(v) and the power-weighted ½ρv³f(v); its area is the mean power density. Top right: cumulative share of time and of energy. Bottom: direction frequency (direction the wind comes <i>from</i>) and mean speed against height. All values are examples.'
  });
  const defs = [
    { key: 'k', label: { tr: 'Biçim k', en: 'Shape k' }, min: 1.2, max: 3.5, step: 0.05, value: DESIGN.site.k, fmt: v => num(v, 2) },
    { key: 'c', label: { tr: 'Ölçek c (100 m)', en: 'Scale c (100 m)' }, min: 4, max: 12, step: 0.1, value: DESIGN.site.c, unit: 'm/s', fmt: v => num(v, 1) },
    { key: 'zh', label: { tr: 'Göbek yüksekliği', en: 'Hub height' }, min: 40, max: 160, step: 5, value: DESIGN.hawt.hub, unit: 'm', fmt: v => num(v, 0) }
  ];
  if (!compact) defs.push(
    { key: 'alpha', label: { tr: 'Kayma üssü α', en: 'Shear exponent α' }, min: 0.05, max: 0.4, step: 0.01, value: DESIGN.site.alpha, fmt: v => num(v, 2) },
    { key: 'alt', label: { tr: 'Rakım', en: 'Altitude' }, min: 0, max: 3000, step: 50, value: 0, unit: 'm', fmt: v => num(v, 0) });
  let st;
  if (!compact) {
    const seg = controls(F.box, [{ key: 'p', type: 'seg', label: { tr: 'Örnek saha', en: 'Example site' }, options: PRESETS.map(p => ({ v: p.v, label: p.label })), value: 'd' }],
      s => { const p = PRESETS.find(q => q.v === s.p); st.$set({ k: p.k, c: p.c, alpha: p.alpha, alt: p.alt }); });
  }
  st = controls(F.box, defs, draw);
  const grid = h('div', { class: 'figrow' }); F.box.append(grid);
  const cv = (cls = '') => { const c = h('canvas', { class: 'plot ' + cls }); return c; };
  const c1 = cv(compact ? 'tall' : ''), c2 = cv(), c3 = cv(), c4 = cv();
  grid.append(c1); if (!compact) grid.append(c2);
  const gridB = h('div', { class: 'figrow', style: 'margin-top:14px' }); F.box.append(gridB); gridB.append(c3); if (!compact) gridB.append(c4);
  const x1 = { min: 0, max: 25, label: { tr: 'Rüzgâr hızı v (m/s)', en: 'Wind speed v (m/s)' } };
  const p1 = new Plot(c1, { x: x1, y: { min: 0, label: { tr: 'f(v)  (1/(m/s))', en: 'f(v)  (1/(m/s))' } }, y2: { min: 0, label: { tr: '½ρv³f(v)  (W/m² başına m/s)', en: '½ρv³f(v)  (W/m² per m/s)' } }, legendPos: 'right' });
  const p2 = new Plot(c2, { x: x1, y: { min: 0, max: 1, label: { tr: 'birikimli pay', en: 'cumulative share' } } });
  const p4 = new Plot(c4, { x: { min: 0, label: { tr: 'Ortalama hız v̄(z) (m/s)', en: 'Mean speed v̄(z) (m/s)' } }, y: { min: 0, max: 200, label: { tr: 'Yükseklik z (m)', en: 'Height z (m)' } }, hover: false });
  const ro = readout(F.box);

  function draw() {
    const { k, zh } = st, alpha = st.alpha ?? DESIGN.site.alpha, alt = st.alt ?? 0;
    const rho = W.airDensityAlt(alt), ch = W.scaleAtHeight(st.c, DESIGN.hawt.hub, zh, alpha);
    const f = v => W.pdf(v, k, ch), g = v => W.powerContribution(v, rho, k, ch), vm = W.mean(k, ch), vE = W.vMaxEnergy(k, ch), pd = W.powerDensity(rho, k, ch);
    const marks1 = [{ type: 'vline', x: vm, color: COLORS[2], dash: [4, 3], label: { tr: 'ortalama', en: 'mean' } }, { type: 'vline', x: vE, color: ACC, dash: [4, 3], label: { tr: 'en çok enerji', en: 'most energy' }, align: 'left' }];
    p1.draw({ series: [{ data: sample(f, 0.02, 25, 250), label: { tr: 'f(v)', en: 'f(v)' }, fill: true, color: COLORS[2] }, { data: sample(g, 0, 25, 250), label: { tr: '½ρv³f(v)', en: '½ρv³f(v)' }, color: ACC, y2: true }], marks: marks1 });
    if (!compact) {
      const n = 250, cd = [], ce = []; let acc = 0, prev = 0;
      for (let i = 0; i <= n; i++) { const v = 25 * i / n, y = g(v); if (i) acc += 0.5 * (prev + y) * 25 / n; prev = y; cd.push([v, W.cdf(v, k, ch)]); ce.push([v, acc / pd]); }
      p2.draw({ series: [{ data: cd, label: { tr: 'zaman payı F(v)', en: 'share of time F(v)' }, color: COLORS[2] }, { data: ce, label: { tr: 'enerji payı', en: 'share of energy' }, color: ACC }], marks: [{ type: 'hline', y: 0.5, color: AXIS, dash: [2, 3] }] });
      const prof = sample(z => W.shearPower(vm, zh, z, alpha), 10, 200, 60).map(([z, v]) => [v, z]);
      const prof10 = W.shearPower(vm, zh, 10, alpha);
      p4.setAxes({ x: { min: 0, max: Math.max(12, vm * (200 / zh) ** alpha * 1.05), label: { tr: 'Ortalama hız v̄(z) (m/s)', en: 'Mean speed v̄(z) (m/s)' } } });
      p4.draw({ series: [{ data: prof, color: COLORS[2], label: { tr: 'v̄ ∝ z^α', en: 'v̄ ∝ z^α' } }], marks: [{ type: 'hline', y: zh, color: ACC, dash: [4, 3] }, { type: 'point', x: vm, y: zh, color: ACC, label: { tr: `göbek ${num(vm, 2)} m/s`, en: `hub ${num(vm, 2)} m/s` } }, { type: 'point', x: prof10, y: 10, color: COLORS[1], r: 3.5, label: { tr: `10 m: ${num(prof10, 2)}`, en: `10 m: ${num(prof10, 2)}` } }] });
    }
    drawRose(c3);
    const rs = W.roseStats(DESIGN.site.rose), nm = SECT[lang()];
    ro.set([
      { k: { tr: 'Ortalama hız (göbek)', en: 'Mean speed (hub)' }, v: num(vm, 2) + ' m/s', hi: true },
      { k: { tr: 'Güç yoğunluğu', en: 'Power density' }, v: sig(pd, 3) + ' W/m²', hi: true },
      { k: { tr: 'Enerji yoğunluğu', en: 'Energy density' }, v: num(pd * 8.76, 0) + ' kWh/m²·' + t({ tr: 'yıl', en: 'yr' }) },
      { k: { tr: 'Hava yoğunluğu ρ', en: 'Air density ρ' }, v: num(rho, 3) + ' kg/m³' },
      { k: { tr: 'Ölçek c (göbekte)', en: 'Scale c (at hub)' }, v: num(ch, 2) + ' m/s' },
      { k: { tr: 'En sık hız', en: 'Most frequent' }, v: num(W.vMode(k, ch), 2) + ' m/s' },
      { k: { tr: 'En çok enerji', en: 'Most energy' }, v: num(vE, 2) + ' m/s' },
      { k: { tr: 'Hâkim yön', en: 'Dominant' }, v: `${nm[rs.dominant]}  ${num(100 * DESIGN.site.rose[rs.dominant] / DESIGN.site.rose.reduce((a, b) => a + b, 0), 1)} %` }
    ]);
  }

  function drawRose(cv) {
    const dpr = Math.min(devicePixelRatio || 1, 2), k = slideScale(cv), Wd = cv.clientWidth / k, Ht = cv.clientHeight / k; if (!Wd || !Ht) return;
    if (cv.width !== Math.round(Wd * k * dpr) || cv.height !== Math.round(Ht * k * dpr)) { cv.width = Math.round(Wd * k * dpr); cv.height = Math.round(Ht * k * dpr); }
    const c = cv.getContext('2d'); c.setTransform(dpr * k, 0, 0, dpr * k, 0, 0); c.clearRect(0, 0, Wd, Ht);
    const rose = DESIGN.site.rose, tot = rose.reduce((a, b) => a + b, 0), fr = rose.map(r => 100 * r / tot), n = fr.length, fmax = Math.max(...fr);
    const cx = Wd / 2, cy = Ht / 2 + 12, Rm = Math.min(Wd, Ht) / 2 - 36, top = Math.ceil(fmax / 5) * 5, rs = W.roseStats(rose), dw = 2 * Math.PI / n;
    c.font = `400 11px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.strokeStyle = GRID; c.lineWidth = 1; c.fillStyle = MUTED;
    for (let r = 5; r <= top; r += 5) { c.beginPath(); c.arc(cx, cy, Rm * r / top, 0, 7); c.stroke(); c.fillText(`${r} %`, cx + 3, cy - Rm * r / top - 6); }
    for (let i = 0; i < n; i++) { const a = i * dw; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Rm * Math.sin(a), cy - Rm * Math.cos(a)); c.stroke(); }
    for (let i = 0; i < n; i++) {
      const r = Rm * fr[i] / top, a0 = i * dw - dw * 0.42 - Math.PI / 2, a1 = i * dw + dw * 0.42 - Math.PI / 2;
      c.beginPath(); c.moveTo(cx, cy); c.arc(cx, cy, r, a0, a1); c.closePath();
      c.fillStyle = i === rs.dominant ? ACC : '#3d6a9988'; c.fill(); c.strokeStyle = i === rs.dominant ? ACC : '#3d6a99'; c.stroke();
    }
    c.fillStyle = FG; c.font = `500 11.5px ${FONT}`; const nm = SECT[lang()];
    for (let i = 0; i < n; i += 4) { const a = i * dw; c.fillText(nm[i], cx + (Rm + 14) * Math.sin(a), cy - (Rm + 14) * Math.cos(a)); }
    c.font = `400 11px ${FONT}`; c.fillStyle = MUTED; c.textAlign = 'left';
    c.fillText(t({ tr: 'rüzgârın geldiği yön, zamanın %’si', en: 'direction wind comes from, % of time' }), 8, 12);
  }
  const rec = () => drawRose(c3);
  new ResizeObserver(rec).observe(c3); onLang(() => { rec(); draw(); });
  draw();
  return { state: st, redraw: draw };
}

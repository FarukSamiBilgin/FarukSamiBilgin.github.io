// S11 — P–Q capability of the grid-side converter of the 3 MW turbine. Per unit of 3.3 MVA, terminal voltage base 690 V.
// Current limit P² + Q² ≤ (V·Imax)², voltage limit P² + (Q + V²/X)² ≤ (V·Vcmax/X)², Vcmax = km·Vdc/√2.
// Grid-code envelope: Fig. E.18.3 of the Turkish Elektrik Şebeke Yönetmeliği, Ek-18 (plant level, shown here scaled to one turbine).
import { Plot } from '../plot.js';
import { controls, readout, figure, throttle } from '../ui.js';
import { num } from '../i18n.js';
import { bus } from '../bus.js';
import { converterSpec, capability, pqBoundary, maxP } from '../physics/grid.js';
import { codeEnvelope } from '../physics/plantq.js';
import { powerCurve } from '../physics/wake.js';
import { DESIGN } from '../design.js';

const RED = '#da291c', BLUE = '#3d6a99', GOLD = '#b8892f', GREEN = '#5b8a5a', FG = '#121212';

export function mount(el, opts = {}) {
  const compact = opts.compact === 'true', Pn = DESIGN.hawt.P / DESIGN.conv.Smax;
  const F = figure(el, {
    tr: '<b>P–Q yetenek diyagramı.</b> Yatay eksen reaktif güç (aşırı uyarılı, şebekeye verilen +), dikey eksen aktif güç; 3,3 MVA tabanında. Noktayı sürükleyin ya da kaydırıcıları kullanın. Kesikli kırmızı eğri: akım sınırı; kesikli mavi eğri: DA bara gerilimi sınırı; yeşil çizgi: şebeke yönetmeliği zarfı (santral düzeyi, türbine ölçeklenmiş).',
    en: '<b>P–Q capability chart.</b> Horizontal axis reactive power (over-excited, delivered to the grid, +), vertical axis active power; base 3.3 MVA. Drag the point or use the sliders. Dashed red: current limit; dashed blue: DC-link voltage limit; green line: grid-code envelope (plant level, scaled to one turbine).'
  });
  const defs = [
    { key: 'V', type: 'seg', label: { tr: 'Şebeke gerilimi (pu)', en: 'Grid voltage (pu)' }, options: [{ v: 0.9, label: '0,9' }, { v: 1.0, label: '1,0' }, { v: 1.1, label: '1,1' }], value: 1.0 },
    { key: 'wind', label: { tr: 'Rüzgâr hızı', en: 'Wind speed' }, min: 0, max: 14, step: 0.1, value: 9, unit: 'm/s', fmt: v => v.toFixed(1) },
    { key: 'P', label: { tr: 'Çalışma noktası P', en: 'Operating point P' }, min: 0, max: 1, step: 0.005, value: 0.5, unit: 'pu', fmt: v => v.toFixed(3) },
    { key: 'Q', label: { tr: 'Çalışma noktası Q', en: 'Operating point Q' }, min: -1, max: 0.5, step: 0.005, value: 0.1, unit: 'pu', fmt: v => v.toFixed(3) }
  ];
  if (!compact) defs.splice(2, 0, { key: 'Vdc', label: { tr: 'DA bara gerilimi', en: 'DC-link voltage' }, min: 900, max: 1250, step: 10, value: DESIGN.conv.Vdc, unit: 'V', fmt: v => v.toFixed(0) });
  const st = controls(F.box, defs, (s, k) => { if (k === 'wind') { s.P = Math.min(s.P, avail()); st.$set({ P: s.P }, false); } draw(); });
  const cv = F.canvas('tall'), ro = readout(F.box);
  const plot = new Plot(cv, { x: { min: -1.1, max: 0.6, label: { tr: 'Reaktif güç Q (pu)  ← düşük uyarılı | aşırı uyarılı →', en: 'Reactive power Q (pu)  ← under-excited | over-excited →' } }, y: { min: 0, max: 1.1, label: { tr: 'Aktif güç P (pu)', en: 'Active power P (pu)' } }, hover: false, legendPos: 'right' });
  const avail = () => powerCurve(st.wind) / DESIGN.conv.Smax;
  const emit = throttle(() => bus.emit('pq-point', { P: st.P, Q: st.Q }));

  function circle(cx, r) { const o = []; for (let i = 0; i <= 120; i++) { const a = Math.PI * i / 120; o.push([cx + r * Math.cos(a), r * Math.sin(a)]); } return o; }
  function draw() {
    const sp = converterSpec({ Vdc: st.Vdc ?? DESIGN.conv.Vdc }), V = st.V, Pa = avail();
    const cur = circle(0, V * sp.Imax), vol = circle(-V * V / sp.X, V * sp.Vcmax / sp.X);
    const bnd = pqBoundary(sp, V).map(([q, p]) => [q, p]);
    const env = []; for (let i = 0; i <= 100; i++) { const p = Pn * i / 100, e = codeEnvelope(p / Pn); env.push([e.under * Pn, p]); }
    const envU = []; for (let i = 100; i >= 0; i--) { const p = Pn * i / 100, e = codeEnvelope(p / Pn); envU.push([e.over * Pn, p]); }
    const marks = [{ type: 'hline', y: Pa, color: GOLD, dash: [6, 4], label: { tr: 'rüzgârdan çıkabilen P', en: 'P available from the wind' } }, { type: 'vline', x: 0, color: '#c4c4bd' }];
    const c = capability(sp, V, st.P), ok = c.feasible && st.Q <= c.qmax + 1e-9 && st.Q >= c.qmin - 1e-9 && st.P <= Pa + 1e-9;
    marks.push({ type: 'point', x: st.Q, y: st.P, r: 7, color: ok ? BLUE : RED, label: ok ? { tr: 'çalışma noktası', en: 'operating point' } : { tr: 'sınır dışı', en: 'outside limits' } });
    const c0 = capability(sp, V, 0);
    marks.push({ type: 'point', x: c0.qmax, y: 0, r: 4, color: FG, label: { tr: 'rüzgârsız Q', en: 'Q at no wind' }, align: 'right' });
    plot.draw({
      series: [
        { data: cur, color: RED, dash: [6, 4], width: 1.4, noHover: true, label: { tr: 'akım sınırı', en: 'current limit' } },
        { data: vol, color: BLUE, dash: [6, 4], width: 1.4, noHover: true, label: { tr: 'gerilim sınırı', en: 'voltage limit' } },
        { data: bnd, color: FG, width: 2.6, noHover: true, label: { tr: 'yetenek bölgesi', en: 'capability region' } },
        { data: env.concat(envU), color: GREEN, width: 1.6, noHover: true, label: { tr: 'yönetmelik zarfı (Ek-18)', en: 'grid-code envelope (Ek-18)' } }
      ], marks
    });
    const I = Math.hypot(st.P, st.Q) / V, Vc = Math.hypot(V + sp.X * st.Q / V, sp.X * st.P / V);
    ro.set([
      { k: { tr: 'S', en: 'S' }, v: num(Math.hypot(st.P, st.Q) * 3.3, 2) + ' MVA' },
      { k: { tr: 'P / Q', en: 'P / Q' }, v: num(st.P * 3.3, 2) + ' MW / ' + num(st.Q * 3.3, 2) + ' Mvar' },
      { k: { tr: 'cos φ', en: 'power factor' }, v: num(st.P / (Math.hypot(st.P, st.Q) || 1), 3) },
      { k: { tr: 'Akım', en: 'Current' }, v: num(I, 2) + ' pu' },
      { k: { tr: 'Dönüştürücü gerilimi', en: 'Converter voltage' }, v: num(Vc, 3) + ' / ' + num(sp.Vcmax, 3) + ' pu', hi: Vc > sp.Vcmax },
      { k: { tr: 'Q aralığı bu P\'de', en: 'Q range at this P' }, v: c.feasible ? num(c.qmin * 3.3, 2) + ' … ' + num(c.qmax * 3.3, 2) + ' Mvar' : '–' },
      { k: { tr: 'Rüzgârsız Q', en: 'Q at no wind' }, v: num(c0.qmin * 3.3, 2) + ' … ' + num(c0.qmax * 3.3, 2) + ' Mvar', hi: true },
      { k: { tr: 'Durum', en: 'Status' }, v: ok ? { tr: 'yetenek içinde', en: 'inside capability' } : { tr: 'yetenek dışında', en: 'outside capability' }, hi: !ok }
    ]);
    emit();
  }
  // drag the point
  let drag = false;
  const move = e => {
    const r = cv.getBoundingClientRect(), m = plot.map; if (!m) return;
    const sx = m.W / r.width, sy = m.H / r.height;   // CSS px → plot px (plots are magnified on slides)
    const q = m.x0 + ((e.clientX - r.left) * sx - m.L) / m.pw * (m.x1 - m.x0), pp = m.y0 + (m.T + m.ph - (e.clientY - r.top) * sy) / m.ph * (m.y1 - m.y0);
    st.$set({ Q: Math.max(-1, Math.min(0.5, q)), P: Math.max(0, Math.min(1, pp)) });
  };
  cv.style.touchAction = 'none'; cv.style.cursor = 'crosshair';
  cv.addEventListener('pointerdown', e => { drag = true; cv.setPointerCapture(e.pointerId); move(e); });
  cv.addEventListener('pointermove', e => { if (drag) move(e); });
  cv.addEventListener('pointerup', () => { drag = false; });
  draw();
  return {};
}

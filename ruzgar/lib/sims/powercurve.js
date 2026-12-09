// S4 — power curves of the two turbines, the Weibull wind at their heights, energy per wind-speed bin, AEP and capacity factor.
// Physics: lib/physics/powercurve.js (HAWT Cp(λ, β) from the BEM table, VAWT Cp(λ) from DMST with the design calibration).
import { Plot, COLORS } from '../plot.js';
import { controls, readout, figure, h } from '../ui.js';
import { t, onLang, num, sig } from '../i18n.js';
import { DESIGN } from '../design.js';
import * as W from '../physics/weibull.js';
import * as P from '../physics/powercurve.js';

const ACC = '#da291c', BLUE = '#3d6a99', GOLD = '#b8892f', AXIS = '#c4c4bd';
const ZV = 20;                                   // m, assumed rotor mid-height of the VAWT (example)

export function mount(el, opts = {}) {
  const compact = opts.compact === 'true';
  const F = figure(el, {
    tr: `<b>Güç eğrisi ve yıllık enerji.</b> Üst: P(v) (kalın), aynı sahanın Weibull yoğunluğu f(v) (dolgu, sağ eksen); bölge 2 mavi, bölge 2,5 sarı, bölge 3 (güç sınırı) kırmızı bantla gösterilir. Alt: hız dilimi başına yıllık enerji. Sahanın k, c değeri göbek yüksekliği 100 m için örnek değerdir; dikey eksenli türbin ${ZV} m yükseklikte kayma yasasıyla ölçeklenir.`,
    en: `<b>Power curve and annual energy.</b> Top: P(v) (heavy line) and the Weibull density f(v) of the same site (fill, right axis); region 2 is shaded blue, region 2.5 yellow, region 3 (power limit) red. Bottom: annual energy per wind-speed bin. The site k, c is an example for a hub height of 100 m; the vertical-axis turbine sits at ${ZV} m and is scaled with the shear law.`
  });
  const defs = [
    { key: 'D', label: { tr: 'HAWT rotor çapı D', en: 'HAWT rotor diameter D' }, min: 70, max: 140, step: 1, value: DESIGN.hawt.D, unit: 'm', fmt: v => num(v, 0) },
    { key: 'Rv', label: { tr: 'VAWT yarıçap R (H = 2R)', en: 'VAWT radius R (H = 2R)' }, min: 4, max: 9, step: 0.1, value: DESIGN.vawt.R, unit: 'm', fmt: v => num(v, 1) },
    { key: 'c', label: { tr: 'Weibull c (100 m)', en: 'Weibull c (100 m)' }, min: 4, max: 12, step: 0.1, value: DESIGN.site.c, unit: 'm/s', fmt: v => num(v, 1) },
    { key: 'k', label: { tr: 'Weibull k', en: 'Weibull k' }, min: 1.2, max: 3.5, step: 0.05, value: DESIGN.site.k, fmt: v => num(v, 2) }
  ];
  if (!compact) defs.push(
    { key: 'Pr', label: { tr: 'HAWT anma gücü', en: 'HAWT rated power' }, min: 1000, max: 5000, step: 100, value: DESIGN.hawt.P / 1e3, unit: 'kW', fmt: v => num(v, 0) },
    { key: 'n', label: { tr: 'HAWT dönme hızı sınırı', en: 'HAWT rotor-speed limit' }, min: 8, max: 20, step: 0.5, value: DESIGN.hawt.nRated, unit: 'rpm', fmt: v => num(v, 1) },
    { key: 'Prv', label: { tr: 'VAWT anma gücü', en: 'VAWT rated power' }, min: 20, max: 100, step: 5, value: DESIGN.vawt.P / 1e3, unit: 'kW', fmt: v => num(v, 0) },
    { key: 'nv', label: { tr: 'VAWT dönme hızı sınırı', en: 'VAWT rotor-speed limit' }, min: 40, max: 100, step: 1, value: DESIGN.vawt.nRated, unit: 'rpm', fmt: v => num(v, 0) });
  const st = controls(F.box, defs, update);
  const mk = (cls = '') => h('canvas', { class: 'plot ' + cls });
  const a1 = mk(compact ? 'tall' : ''), a2 = mk(compact ? 'tall' : ''), b1 = mk('short'), b2 = mk('short');
  const r1 = h('div', { class: 'figrow' }); F.box.append(r1); r1.append(a1, a2);
  if (!compact) { const r2 = h('div', { class: 'figrow', style: 'margin-top:10px' }); F.box.append(r2); r2.append(b1, b2); }
  const xa = { min: 0, max: 30, label: { tr: 'Rüzgâr hızı v (m/s)', en: 'Wind speed v (m/s)' } };
  const pH = new Plot(a1, { x: xa, y: { min: 0, label: { tr: 'HAWT gücü (MW)', en: 'HAWT power (MW)' } }, y2: { min: 0, label: 'f(v)', color: BLUE } });
  const pV = new Plot(a2, { x: xa, y: { min: 0, label: { tr: 'VAWT gücü (kW)', en: 'VAWT power (kW)' } }, y2: { min: 0, label: 'f(v)', color: BLUE } });
  const eH = new Plot(b1, { x: xa, y: { min: 0, label: { tr: 'HAWT enerjisi (MWh/yıl)', en: 'HAWT energy (MWh/yr)' } }, hover: true });
  const eV = new Plot(b2, { x: xa, y: { min: 0, label: { tr: 'VAWT enerjisi (MWh/yıl)', en: 'VAWT energy (MWh/yr)' } }, hover: true });
  const ro = readout(F.box);
  const bands = pts => { const out = [], col = { 2: 'rgba(61,106,153,.09)', 2.5: 'rgba(184,137,47,.12)', 3: 'rgba(218,41,28,.07)' }; let s = null;
    for (let i = 0; i < pts.length; i++) { const r = pts[i].region; if (s && (r !== s.r || i === pts.length - 1)) { if (col[s.r]) out.push({ type: 'band', x0: s.v, x1: pts[i].v, color: col[s.r] }); s = null; } if (!s && col[r]) s = { r, v: pts[i].v }; } return out; };

  function update() {
    const oh = { D: st.D, P: (st.Pr ?? DESIGN.hawt.P / 1e3) * 1e3, nRated: st.n ?? DESIGN.hawt.nRated }, ov = { R: st.Rv, H: 2 * st.Rv, P: (st.Prv ?? DESIGN.vawt.P / 1e3) * 1e3, nRated: st.nv ?? DESIGN.vawt.nRated };
    const cH = P.curve(P.hawtPoint, oh, 30, 0.25), cV = P.curve(P.vawtPoint, ov, 30, 0.25);
    const cHub = DESIGN.hawt.hub, cV_ = W.scaleAtHeight(st.c, cHub, ZV, DESIGN.site.alpha), cH_ = st.c;
    const fH = v => W.pdf(v, st.k, cH_), fV = v => W.pdf(v, st.k, cV_);
    const vr = (pt, o) => { for (let v = 2; v <= 30; v += 0.02) if (pt(v, o).P >= o.P * (1 - 1e-4)) return v; return NaN; };
    const vrH = vr(P.hawtPoint, oh), vrV = vr(P.vawtPoint, ov);
    pH.draw({ series: [{ data: cH.map(p => [p.v, p.P / 1e6]), color: '#121212', width: 2.6, label: 'P(v)' }, { data: cH.map(p => [p.v, fH(p.v)]), y2: true, fill: true, color: BLUE, width: 1.2, label: 'f(v)', noHover: false }],
      marks: [...bands(cH), { type: 'hline', y: oh.P / 1e6, color: AXIS, dash: [5, 4] }, ...(isFinite(vrH) ? [{ type: 'vline', x: vrH, color: ACC, dash: [3, 3], label: { tr: `anma ${num(vrH, 1)} m/s`, en: `rated ${num(vrH, 1)} m/s` } }] : [])] });
    pV.draw({ series: [{ data: cV.map(p => [p.v, p.P / 1e3]), color: '#121212', width: 2.6, label: 'P(v)' }, { data: cV.map(p => [p.v, fV(p.v)]), y2: true, fill: true, color: BLUE, width: 1.2, label: 'f(v)' }],
      marks: [...bands(cV), { type: 'hline', y: ov.P / 1e3, color: AXIS, dash: [5, 4] }, ...(isFinite(vrV) ? [{ type: 'vline', x: vrV, color: ACC, dash: [3, 3], label: { tr: `anma ${num(vrV, 1)} m/s`, en: `rated ${num(vrV, 1)} m/s` } }] : [])] });
    const A = P.aep(v => P.hawtPoint(v, oh).P, st.k, cH_, oh.P), V = P.aep(v => P.vawtPoint(v, ov).P, st.k, cV_, ov.P);
    if (!compact) {
      eH.draw({ series: [{ data: P.binEnergy(v => P.hawtPoint(v, oh).P, st.k, cH_, 1, 30), bars: 0.92, color: BLUE }] });
      eV.draw({ series: [{ data: P.binEnergy(v => P.vawtPoint(v, ov).P, st.k, cV_, 1, 30), bars: 0.92, color: GOLD }] });
    }
    const aH = Math.PI * (st.D / 2) ** 2, aV = 2 * st.Rv * 2 * st.Rv;
    ro.set([
      { k: { tr: 'HAWT yıllık enerji', en: 'HAWT annual energy' }, v: num(A.AEP / 1e3, 2) + ' GWh', hi: true },
      { k: { tr: 'HAWT kapasite faktörü', en: 'HAWT capacity factor' }, v: num(100 * A.CF, 1) + ' %', hi: true },
      { k: { tr: 'HAWT anma hızı · tam yük saati', en: 'HAWT rated speed · full-load hours' }, v: `${num(vrH, 1)} m/s · ${num(A.CF * 8760, 0)} h` },
      { k: { tr: 'HAWT özgül verim', en: 'HAWT specific yield' }, v: num(A.AEP * 1e3 / aH, 0) + ' kWh/m²·' + t({ tr: 'yıl', en: 'yr' }) },
      { k: { tr: 'VAWT yıllık enerji', en: 'VAWT annual energy' }, v: num(V.AEP, 1) + ' MWh', hi: true },
      { k: { tr: 'VAWT kapasite faktörü', en: 'VAWT capacity factor' }, v: num(100 * V.CF, 1) + ' %', hi: true },
      { k: { tr: 'VAWT anma hızı · tam yük saati', en: 'VAWT rated speed · full-load hours' }, v: `${num(vrV, 1)} m/s · ${num(V.CF * 8760, 0)} h` },
      { k: { tr: 'VAWT özgül verim', en: 'VAWT specific yield' }, v: num(V.AEP * 1e3 / aV, 0) + ' kWh/m²·' + t({ tr: 'yıl', en: 'yr' }) },
      { k: { tr: 'Ortalama hız: 100 m / ' + ZV + ' m', en: 'Mean speed: 100 m / ' + ZV + ' m' }, v: `${num(W.mean(st.k, cH_), 2)} / ${num(W.mean(st.k, cV_), 2)} m/s` }
    ]);
  }
  onLang(update); update();
  return { state: st, redraw: update };
}

// S13 — plant-level reactive-power control modes on a quasi-static model of the 30 MW plant.
// Plant controller (reference at the PCC) → proportional dispatch to 10 turbines and the STATCOM → PCC voltage from the grid
// Thévenin equivalent (DESIGN.farm.pcc: Ssc, X/R). The realised Q follows its reference through a first-order lag (τ = 1 s, typical
// of a plant controller with communication; the Turkish code asks for 90 % within 1 s, see the chapter).
import { Plot } from '../plot.js';
import { controls, readout, figure, h } from '../ui.js';
import { num } from '../i18n.js';
import { PLANT, plantBalance, turbineRange, qReference, dispatchQ, pccVoltage, sizeWorst } from '../physics/plantq.js';
import { powerCurve } from '../physics/wake.js';
import { DESIGN } from '../design.js';

const TAU = 1.0, DT = 0.25, T = 120, N = Math.round(T / DT), ARRAY_EFF = 0.94;
const BLUE = '#3d6a99', RED = '#da291c', GOLD = '#b8892f', FG = '#121212', GREEN = '#5b8a5a';
let SIZE = null;

/** Quasi-static simulation of the four modes; returns time series and the dispatch at every step. */
export function run(par) {
  const S = par.statcom, caps = (P, V) => { const tr = turbineRange(P, V), n = PLANT.nT; return [...Array(n).fill(0).map(() => ({ min: tr.min / n, max: tr.max / n })), { min: -S, max: S }]; };
  const out = { t: [], P: [], Q: [], Qref: [], V: [], Vg: [], qmax: [], qmin: [], disp: [] };
  let Q = 0, V = 1;
  for (let k = 0; k <= N; k++) {
    const time = k * DT, v = par.wind + 2.2 * Math.sin(2 * Math.PI * time / 70) + 1.0 * Math.sin(2 * Math.PI * time / 17 + 1) + 0.6 * Math.sin(2 * Math.PI * time / 5.3 + 2);
    const P = Math.min(PLANT.Pn, PLANT.nT * powerCurve(Math.max(0, v)) / 1e6 * ARRAY_EFF);
    const Vg = time < 30 ? 1 : time < 60 ? 1 - par.d : time < 90 ? 1 + par.d : 1;
    const cp = caps(P, V), Qt = (side) => cp.slice(0, -1).reduce((s, c) => s + c[side], 0);
    const pccOf = (Qi) => { const d = dispatchQ(Qi, cp), tot = d.slice(0, -1).reduce((s, x) => s + x, 0); return plantBalance({ P, Qt: tot, Qs: d[d.length - 1], V }).Qpcc; };
    const qhi = pccOf(Qt('max') + S), qlo = pccOf(Qt('min') - S);
    let ref = qReference(par.mode, { Q: par.Q, tanphi: par.tanphi, Uset: par.Uset, db: par.db, droop: par.droop / 100, Qmax: PLANT.Pn * 0.329, qp: par.qp }, { P, U: V });
    ref = Math.max(qlo, Math.min(qhi, ref));
    Q += (ref - Q) * (DT / (TAU + DT)); Q = Math.max(qlo, Math.min(qhi, Q));
    // internal total that realises Q at the PCC, then proportional dispatch
    let lo = Qt('min') - S, hi = Qt('max') + S; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; pccOf(m) < Q ? lo = m : hi = m; }
    const d = dispatchQ((lo + hi) / 2, cp), tot = d.slice(0, -1).reduce((s, x) => s + x, 0), bal = plantBalance({ P, Qt: tot, Qs: d[d.length - 1], V });
    V = pccVoltage({ P: bal.Ppcc, Q: bal.Qpcc, Vg, Ssc: par.Ssc });
    out.t.push(time); out.P.push(bal.Ppcc); out.Q.push(bal.Qpcc); out.Qref.push(ref); out.V.push(V); out.Vg.push(Vg); out.qmax.push(qhi); out.qmin.push(qlo); out.disp.push(d);
  }
  return out;
}

export function mount(el, opts = {}) {
  const compact = opts.compact === 'true';
  SIZE = SIZE || sizeWorst();
  const F = figure(el, {
    tr: '<b>Santral Q kontrol modları.</b> Rüzgâr hızı dalgalanır (P değişir); şebeke gerilimi 30–60 s arası düşer, 60–90 s arası yükselir. Santral denetleyicisi PCC\'deki Q referansını belirler; referans türbinlere ve STATCOM\'a yeteneklerine orantılı dağıtılır. Altta zaman işaretçisindeki dağıtım görülür.',
    en: '<b>Plant Q control modes.</b> Wind speed fluctuates (P varies); the grid voltage sags between 30–60 s and rises between 60–90 s. The plant controller sets the Q reference at the PCC; it is shared among the turbines and the STATCOM in proportion to their capability. Below: the dispatch at the time marker.'
  });
  const defs = [
    { key: 'mode', type: 'seg', label: { tr: 'Mod', en: 'Mode' }, options: [{ v: 'q', label: { tr: 'Sabit Q', en: 'Constant Q' } }, { v: 'pf', label: { tr: 'Sabit cos φ', en: 'Constant cos φ' } }, { v: 'qu', label: 'Q(U)' }, { v: 'qp', label: 'Q(P)' }], value: 'qu' },
    { key: 'd', label: { tr: 'Şebeke gerilimi bozulması', en: 'Grid voltage disturbance' }, min: 0, max: 0.08, step: 0.005, value: 0.04, unit: 'pu', fmt: v => v.toFixed(3) },
    { key: 'Ssc', label: { tr: 'Kısa devre gücü (PCC)', en: 'Short-circuit power (PCC)' }, min: 150, max: 1500, step: 10, value: DESIGN.farm.pcc.Ssc / 1e6, unit: 'MVA', fmt: v => v.toFixed(0) },
    { key: 'mark', label: { tr: 'Zaman işaretçisi', en: 'Time marker' }, min: 0, max: T, step: 0.25, value: 45, unit: 's', fmt: v => v.toFixed(0) }
  ];
  const extra = [
    { key: 'wind', label: { tr: 'Ortalama rüzgâr hızı', en: 'Mean wind speed' }, min: 5, max: 14, step: 0.1, value: 9, unit: 'm/s', fmt: v => v.toFixed(1) },
    { key: 'statcom', label: { tr: 'STATCOM büyüklüğü (±)', en: 'STATCOM size (±)' }, min: 0, max: 20, step: 0.5, value: Math.round(SIZE.statcomOver), unit: 'Mvar', fmt: v => v.toFixed(1) },
    { key: 'Q', label: { tr: 'Sabit Q referansı', en: 'Constant Q reference' }, min: -10, max: 10, step: 0.5, value: 0, unit: 'Mvar', fmt: v => v.toFixed(1) },
    { key: 'tanphi', label: { tr: 'tan φ referansı (+ aşırı uyarılı)', en: 'tan φ reference (+ over-excited)' }, min: -0.33, max: 0.33, step: 0.01, value: 0.1, fmt: v => v.toFixed(2) },
    { key: 'Uset', label: { tr: 'Q(U): gerilim set değeri', en: 'Q(U): voltage set point' }, min: 0.98, max: 1.03, step: 0.001, value: 1.0, unit: 'pu', fmt: v => v.toFixed(3) },
    { key: 'db', label: { tr: 'Q(U): ölü bant', en: 'Q(U): deadband' }, min: 0, max: 0.03, step: 0.001, value: 0.005, unit: 'pu', fmt: v => v.toFixed(3) },
    { key: 'droop', label: { tr: 'Q(U): droop', en: 'Q(U): droop' }, min: 2, max: 7, step: 0.5, value: 4, unit: '%', fmt: v => v.toFixed(1) },
    { key: 'qp', label: { tr: 'Q(P): tam güçte Q', en: 'Q(P): Q at full power' }, min: -10, max: 10, step: 0.5, value: -4, unit: 'Mvar', fmt: v => v.toFixed(1) }];
  const st = controls(F.box, compact ? defs : defs.concat(extra), update);
  if (compact) Object.assign(st, { wind: 9, statcom: Math.round(SIZE.statcomOver), Q: 0, tanphi: 0.1, Uset: 1.0, db: 0.005, droop: 4, qp: -4 });
  const col = h('div'); F.box.append(col);
  const cP = h('canvas', { class: 'plot short' }), cQ = h('canvas', { class: 'plot short' }), cV = h('canvas', { class: 'plot short' });
  col.append(cP, cQ, cV);
  const xA = { min: 0, max: T };
  const pP = new Plot(cP, { x: { ...xA, label: '' }, y: { min: 0, max: 32, label: { tr: 'P (MW)', en: 'P (MW)' } }, padB: 22 });
  const pQ = new Plot(cQ, { x: { ...xA, label: '' }, y: { min: -20, max: 25, label: { tr: 'Q (Mvar)', en: 'Q (Mvar)' } }, padB: 22, legendPos: 'right' });
  const pV = new Plot(cV, { x: { ...xA, label: { tr: 'Zaman (s)', en: 'Time (s)' } }, y: { min: 0.94, max: 1.08, label: { tr: 'V PCC (pu)', en: 'V PCC (pu)' } }, legendPos: 'right' });
  const ro = readout(F.box), disp = h('div', { class: 'readout' }); F.box.append(disp);
  const zip = (t, y) => t.map((x, i) => [x, y[i]]);
  function update() {
    const r = run({ ...st, statcom: st.statcom });
    const k = Math.round(st.mark / DT), vl = { type: 'vline', x: st.mark, color: '#93938d', dash: [3, 3] };
    pP.draw({ series: [{ data: zip(r.t, r.P), color: FG, width: 2, label: { tr: 'P santral', en: 'P plant' } }], marks: [vl] });
    pQ.draw({ series: [{ data: zip(r.t, r.Q), color: RED, width: 2.4, label: { tr: 'Q PCC', en: 'Q PCC' } }, { data: zip(r.t, r.Qref), color: BLUE, width: 1.2, dash: [5, 3], label: { tr: 'Q referans', en: 'Q reference' } },
      { data: zip(r.t, r.qmax), color: '#93938d', width: 1, dash: [2, 3], label: { tr: 'yetenek sınırı', en: 'capability limit' } }, { data: zip(r.t, r.qmin), color: '#93938d', width: 1, dash: [2, 3] }], marks: [vl] });
    pV.draw({ series: [{ data: zip(r.t, r.V), color: GREEN, width: 2.2, label: { tr: 'V PCC', en: 'V PCC' } }, { data: zip(r.t, r.Vg), color: '#93938d', width: 1.2, dash: [5, 3], label: { tr: 'V şebeke (kaynak)', en: 'V grid (source)' } }], marks: [vl, ...(st.mode === 'qu' ? [{ type: 'hband', y0: st.Uset - st.db, y1: st.Uset + st.db, color: 'rgba(61,106,153,.10)' }] : [])] });
    const Vmin = Math.min(...r.V), Vmax = Math.max(...r.V);
    ro.set([
      { k: { tr: 'V PCC aralığı', en: 'V PCC range' }, v: num(Vmin, 3) + ' … ' + num(Vmax, 3) + ' pu', hi: true },
      { k: { tr: 'Q aralığı', en: 'Q range' }, v: num(Math.min(...r.Q), 1) + ' … ' + num(Math.max(...r.Q), 1) + ' Mvar' },
      { k: { tr: 'İşaretçide P', en: 'P at marker' }, v: num(r.P[k], 1) + ' MW' },
      { k: { tr: 'İşaretçide Q', en: 'Q at marker' }, v: num(r.Q[k], 2) + ' Mvar' },
      { k: { tr: 'İşaretçide V', en: 'V at marker' }, v: num(r.V[k], 3) + ' pu' }
    ]);
    disp.innerHTML = '';
    const d = r.disp[k];
    d.forEach((q, i) => disp.append(h('div', { class: i === d.length - 1 ? 'hi' : '' }, i === d.length - 1 ? 'STATCOM' : (i + 1) + '. WT', h('b', {}, num(q, 2) + ' Mvar'))));
  }
  update();
  return {};
}

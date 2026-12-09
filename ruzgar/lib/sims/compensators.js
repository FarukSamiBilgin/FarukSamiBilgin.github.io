// S12 — compensator comparison: V–I characteristics and the response of Q to a voltage dip.
// Time constants are typical textbook orders of magnitude (marked in the page), not a product's data.
import { Plot } from '../plot.js';
import { controls, readout, figure, h, tx } from '../ui.js';
import { t, onLang, num } from '../i18n.js';
import { compCurrent, simulateDip, COMP_TIMING } from '../physics/grid.js';

const TYPES = ['cap', 'svc', 'statcom', 'syncon'], COL = { cap: '#b8892f', svc: '#5b8a5a', statcom: '#da291c', syncon: '#3d6a99' };
const ROWS = {
  cap: { law: 'Q = Qn·V²', resp: { tr: '≈ 0,5 s … birkaç s (anahtarlama, tipik)', en: '≈ 0.5 s … a few s (switching, typical)' },
    pro: { tr: 'Ucuz, basit; yüksek güçte ekonomik', en: 'Cheap, simple; economical at high rating' }, con: { tr: 'Kademeli; gerilim düşünce Q ∝ V² azalır; endüktif yok; rezonans riski', en: 'Stepwise; Q ∝ V² falls with voltage; no inductive range; resonance risk' } },
  svc: { law: 'B = B(α); Q = B·V²', resp: { tr: '≈ 1–3 periyot (20–60 ms, tipik)', en: '≈ 1–3 cycles (20–60 ms, typical)' },
    pro: { tr: 'Sürekli, hızlı; her iki yön; olgun', en: 'Continuous, fast; both directions; mature' }, con: { tr: 'Q ∝ V² (sabit susceptans sınırında); harmonik süzgeci gerekir; büyük reaktör/kondansatör', en: 'Q ∝ V² at the susceptance limit; harmonic filters needed; large reactors/capacitors' } },
  statcom: { law: 'I ≤ Imax; Q = V·I', resp: { tr: '≈ ≤ 1 periyot (10–20 ms, tipik)', en: '≈ ≤ 1 cycle (10–20 ms, typical)' },
    pro: { tr: 'En hızlı; düşük gerilimde akım korunur (Q ∝ V); küçük yer; her iki yön', en: 'Fastest; current kept at low voltage (Q ∝ V); compact; both directions' }, con: { tr: 'Pahalı; akım sınırı kesin; kısa süreli aşırı yük sınırlı', en: 'Costly; hard current limit; little short-term overload' } },
  syncon: { law: 'Q = V(E − V)/Xd', resp: { tr: 'ilk periyotta kendiliğinden; uyartım ≈ 0,1–1 s (tipik)', en: 'inherent in the first cycle; excitation ≈ 0.1–1 s (typical)' },
    pro: { tr: 'Atalet ve kısa devre gücü katar; kısa süreli aşırı yük (tipik 1,5–2×)', en: 'Adds inertia and short-circuit power; short-term overload (typically 1.5–2×)' }, con: { tr: 'Döner makine: bakım, kayıp, yer, uzun devreye alma', en: 'Rotating machine: maintenance, losses, space, slow start-up' } }
};
const NAME = { cap: { tr: 'Kondansatör', en: 'Capacitor' }, svc: { tr: 'SVC', en: 'SVC' }, statcom: { tr: 'STATCOM', en: 'STATCOM' }, syncon: { tr: 'Senkron kompanzatör', en: 'Synchronous condenser' } };

export function mount(el, opts = {}) {
  const compact = opts.compact === 'true';
  const F = figure(el, {
    tr: '<b>Kompanzasyon cihazlarının karşılaştırması.</b> Solda kararlı hâl V–I karakteristiği (akım: kapasitif +, cihaz anma değerinin katı). Sağda gerilim çukurunda cihaz Q\'sü (kalın) ve bara gerilimi (ince); kaynak 400 MVA kısa devre gücünde Thévenin eşdeğeri, cihaz 30 Mvar.',
    en: '<b>Compensator comparison.</b> Left: steady-state V–I characteristic (current capacitive +, in multiples of the device rating). Right: device Q (thick) and bus voltage (thin) in a voltage dip; the source is a Thévenin equivalent at 400 MVA short-circuit power, the device is 30 Mvar.'
  });
  const defs = [
    { key: 'type', type: 'seg', label: { tr: 'Cihaz', en: 'Device' }, options: TYPES.map(v => ({ v, label: NAME[v] })), value: 'statcom' },
    { key: 'Vdip', label: { tr: 'Çukur derinliği (kalan V)', en: 'Dip depth (residual V)' }, min: 0.3, max: 0.95, step: 0.01, value: 0.6, unit: 'pu', fmt: v => v.toFixed(2) },
    { key: 'dur', label: { tr: 'Süre', en: 'Duration' }, min: 0.1, max: 1.0, step: 0.05, value: 0.25, unit: 's', fmt: v => v.toFixed(2) }
  ];
  if (!compact) defs.push({ key: 'Ssc', label: { tr: 'Kısa devre gücü', en: 'Short-circuit power' }, min: 150, max: 1500, step: 10, value: 400, unit: 'MVA', fmt: v => v.toFixed(0) },
    { key: 'Xs', label: { tr: 'Eğim (droop) X_s', en: 'Slope (droop) X_s' }, min: 0.01, max: 0.1, step: 0.005, value: 0.03, unit: 'pu', fmt: v => v.toFixed(3) });
  const st = controls(F.box, defs, draw);
  const row = h('div', { class: 'figrow' }); F.box.append(row);
  const c1 = h('canvas', { class: 'plot' + (compact ? ' tall' : '') }), c2 = h('canvas', { class: 'plot' + (compact ? ' tall' : '') }); row.append(c1, c2);
  const p1 = new Plot(c1, { x: { min: -1.1, max: 1.6, label: { tr: 'Akım I (pu, kapasitif +)', en: 'Current I (pu, capacitive +)' } }, y: { min: 0, max: 1.3, label: { tr: 'Bara gerilimi V (pu)', en: 'Bus voltage V (pu)' } }, hover: false, legendPos: 'right' });
  const p2 = new Plot(c2, { x: { min: 0, max: 1.5, label: { tr: 'Zaman (s)', en: 'Time (s)' } }, y: { label: { tr: 'Q (pu, cihaz anması)', en: 'Q (pu of rating)' }, min: -0.2, max: 1.2 }, y2: { label: { tr: 'V (pu)', en: 'V (pu)' }, min: 0.3, max: 1.2, color: '#5c5c57' } });
  const ro = readout(F.box);
  if (!compact) { const tbl = h('table', { class: 't' }); F.box.append(tbl); const body = () => { tbl.innerHTML = ''; tbl.append(h('tr', {}, ...['Cihaz|Device', 'Q(V)|Q(V)', 'Tepki (tipik)|Response (typical)', 'Artı|Pros', 'Eksi|Cons'].map(s => { const [a, b] = s.split('|'); return h('th', {}, t({ tr: a, en: b })); })));
    for (const k of TYPES) tbl.append(h('tr', {}, h('td', {}, t(NAME[k])), h('td', {}, ROWS[k].law), h('td', {}, t(ROWS[k].resp)), h('td', {}, t(ROWS[k].pro)), h('td', {}, t(ROWS[k].con)))); }; body(); onLang(body); }

  function draw() {
    const o = { Xs: st.Xs ?? 0.03 };
    const vi = type => { const d = []; for (let i = 0; i <= 130; i++) { const V = 0.05 + 1.25 * i / 130; d.push([compCurrent(type, V, o), V]); } return d; };
    p1.draw({
      series: TYPES.map(k => ({ data: vi(k), color: COL[k], width: k === st.type ? 3 : 1.2, label: NAME[k], noHover: true })),
      marks: [{ type: 'hline', y: 1, color: '#c4c4bd' }, { type: 'vline', x: 0, color: '#c4c4bd' }, { type: 'hline', y: st.Vdip, color: '#93938d', dash: [4, 4], label: { tr: 'çukur', en: 'dip' } }]
    });
    const sim = simulateDip({ type: st.type, Ssc: (st.Ssc ?? 400) * 1e6, Vdip: st.Vdip, dur: st.dur, T: 1.5, Xs: o.Xs });
    const dec = (a, n = 5) => a.filter((_, i) => i % n === 0);
    const tt = dec(sim.t);
    p2.draw({
      series: [{ data: tt.map((x, i) => [x, dec(sim.Q)[i]]), color: COL[st.type], width: 2.6, label: { tr: 'Q', en: 'Q' } }, { data: tt.map((x, i) => [x, dec(sim.V)[i]]), color: '#5c5c57', width: 1.2, y2: true, label: { tr: 'V (sağ eksen)', en: 'V (right axis)' } }],
      marks: [{ type: 'band', x0: 0.2, x1: 0.2 + st.dur, color: 'rgba(218,41,28,.06)' }]
    });
    const k = Math.round((0.2 + st.dur - 0.01) / 0.001), tm = COMP_TIMING[st.type];
    const t90 = (() => { const q = sim.Q, tgt = 0.9 * q[Math.min(k, q.length - 1)]; for (let i = 200; i < q.length; i++) if (Math.abs(q[i]) >= Math.abs(tgt) && tgt) return (i - 200) * 0.001; return NaN; })();
    ro.set([
      { k: { tr: 'Çukur sonunda Q', en: 'Q at end of the dip' }, v: num(sim.Q[Math.min(k, sim.Q.length - 1)] * 30, 1) + ' Mvar', hi: true },
      { k: { tr: 'Çukurda en düşük V', en: 'Lowest V in the dip' }, v: num(Math.min(...sim.V.slice(200, 200 + Math.round(st.dur * 1000))), 3) + ' pu' },
      { k: { tr: 'Q\'nün %90\'ına ulaşma', en: 'Time to 90 % of Q' }, v: isFinite(t90) ? num(t90 * 1000, 0) + ' ms' : '–' },
      { k: { tr: 'Model: ölü zaman / τ (tipik)', en: 'Model: dead time / τ (typical)' }, v: num(tm.delay * 1000, 0) + ' ms / ' + num(tm.tau * 1000, 0) + ' ms' }
    ]);
  }
  draw();
  return {};
}

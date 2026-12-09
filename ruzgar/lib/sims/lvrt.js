// S9 — fault ride-through of the grid-side converter: voltage dip at the grid behind the turbine transformer,
// reactive-current priority i_q* = −K ΔV, DC chopper. Reuses lib/physics/drive.js (the whole chain, 3 MW, constant wind).
import { Plot } from '../plot.js';
import { h, controls, readout, figure, throttle } from '../ui.js';
import { num, t, onLang } from '../i18n.js';
import { DriveModel, makeParams } from '../physics/drive.js';

export function mount(el, opts = {}) {
  const compact = opts.compact === 'true' || opts.compact === true;
  const F = figure(el, {
    tr: '<b>Şebeke arızasında sürme (LVRT).</b> Tam yükte (3 MW) dengeli gerilim çukuru; çukur, türbin trafosunun şebeke tarafındaki kaynağa uygulanır. Şebeke tarafı dönüştürücü akım sınırında (1 pu = 3,9 kA tepe) reaktif akım enjekte eder, aradaki güç DA bara kıyıcısında harcanır. Sıfır bileşenli ve dengesiz arızalar bu modelde yoktur.',
    en: '<b>Fault ride-through (LVRT).</b> Balanced voltage dip at full load (3 MW), applied to the source behind the turbine transformer. The grid-side converter injects reactive current at its current limit (1 pu = 3.9 kA peak) and the surplus power is burnt in the DC chopper. Unbalanced and zero-sequence faults are not in this model.'
  });
  const all = [
    { key: 'depth', label: { tr: 'Çukur derinliği (kalan gerilim = 1 − d)', en: 'Dip depth (residual = 1 − d)' }, min: 0.1, max: 0.95, step: 0.01, value: 0.8, fmt: v => num(v, 2) + ' pu' },
    { key: 'dur', label: { tr: 'Süre', en: 'Duration' }, min: 0.1, max: 1.0, step: 0.05, value: 0.5, fmt: v => num(v * 1000, 0) + ' ms' },
    { key: 'K', label: { tr: 'K katsayısı: i_q* = K·ΔV (tipik 2)', en: 'K factor: i_q* = K·ΔV (typical 2)' }, min: 0, max: 4, step: 0.1, value: 2, fmt: v => num(v, 1) },
    { key: 'qprio', type: 'check', label: { tr: 'Reaktif akım öncelikli (kapalı = etkin akım öncelikli)', en: 'Reactive-current priority (off = active-current priority)' }, value: true },
    { key: 'chop', type: 'check', label: { tr: 'DA bara kıyıcısı (chopper)', en: 'DC chopper' }, value: true },
    ...(compact ? [] : [
      { key: 'wind', label: { tr: 'Rüzgâr (yük düzeyi)', en: 'Wind (load level)' }, min: 6, max: 14, step: 0.5, value: 12, unit: 'm/s', fmt: v => num(v, 1) },
      { key: 'zs', label: { tr: 'Şebeke empedansı çarpanı (zayıf şebeke)', en: 'Grid impedance multiplier (weak grid)' }, min: 1, max: 6, step: 0.25, value: 1, fmt: v => num(v, 2) + ' ×' },
      { key: 'jump', label: { tr: 'Faz sıçraması', en: 'Phase jump' }, min: 0, max: 40, step: 1, value: 0, unit: '°', fmt: v => num(v, 0) }])
  ];
  // on a slide only the dip depth and the priority switch; the rest stays at its default
  const st = controls(F.box, compact ? all.filter(d => d.key === 'depth' || d.key === 'qprio') : all, () => run());
  if (compact) Object.assign(st, { dur: 0.5, K: 2, chop: true });
  const grid = h('div', { class: compact ? '' : 'figrow' }); F.box.append(grid);
  const cv = () => { const c = h('canvas', { class: 'plot ' + (compact ? 'tall' : 'short') }); grid.append(c); return c; };
  const X = { min: 0, max: 2.0, label: { tr: 'Zaman (s)', en: 'Time (s)' } };
  const P = {
    v: new Plot(cv(), { x: { ...X }, y: { min: 0, max: 1.2, label: { tr: 'Gerilim (pu)', en: 'Voltage (pu)' } }, padB: 38 }),
    i: new Plot(cv(), { x: { ...X }, y: { min: -0.2, max: 1.2, label: { tr: 'Akım (pu, 3,9 kA)', en: 'Current (pu of 3.9 kA)' } }, padB: 38 }),
    dc: new Plot(cv(), { x: { ...X }, y: { min: 1000, max: 1400, label: 'V_dc (V)' }, padB: 38 }),
    pw: new Plot(cv(), { x: { ...X }, y: { min: -0.2, max: 4, label: { tr: 'Güç (MW, Mvar)', en: 'Power (MW, Mvar)' } }, padB: 38 })
  };
  const ro = readout(F.box), note = h('p', { class: 'note' }); F.box.append(note);
  let res = null;
  const run = throttle(() => {
    const s = st, par = makeParams({ kfac: s.K, qPrio: s.qprio, Zscale: s.zs ?? 1, PchMax: s.chop ? makeParams().Smax : 1,
      dip: { t0: 0.4, dur: s.dur, depth: s.depth, jump: s.jump ?? 0 } });
    const T = Math.max(1.6, 0.4 + s.dur + 0.8), m = new DriveModel({ par, wind: { kind: 'const', v0: s.wind ?? 12 }, logDt: 0.002 });
    m.run(T); res = { L: m.log, par, T, x24: m.x[24] }; draw();
  });
  function draw() {
    if (!res) return; const { L, par, T } = res, A = (k, f = 1) => L.t.map((x, i) => [x, L[k][i] * f]);
    const t0 = 0.4, t1 = t0 + st.dur;
    for (const p of Object.values(P)) p.cfg.x = { ...p.cfg.x, max: T };
    const band = { type: 'band', x0: t0, x1: t1, color: 'rgba(218,41,28,.07)' };
    P.v.draw({ series: [{ data: A('Egrid'), color: '#93938d', dash: [5, 4], width: 1.4, label: { tr: 'kaynak (şebeke)', en: 'source (grid)' } }, { data: A('Vpcc'), color: '#121212', label: { tr: 'PCC (filtre çıkışı)', en: 'PCC (filter output)' } }], marks: [band] });
    P.i.draw({ series: [{ data: A('igd'), color: '#3d6a99', label: { tr: 'etkin akım i_d', en: 'active current i_d' } }, { data: A('igq', -1), color: '#da291c', label: { tr: 'enjekte reaktif akım −i_q', en: 'injected reactive current −i_q' } }],
      marks: [band, { type: 'hline', y: 1, color: '#93938d', dash: [4, 4], label: { tr: 'akım sınırı', en: 'current limit' } }] });
    P.dc.draw({ series: [{ data: A('Vdc'), color: '#121212', label: 'V_dc' }], marks: [band, { type: 'hline', y: 1100, color: '#93938d', dash: [4, 4], label: { tr: 'referans', en: 'reference' } }, { type: 'hline', y: 1232, color: '#b8892f', dash: [4, 4], label: { tr: 'kıyıcı eşiği', en: 'chopper on' } }, { type: 'hline', y: 1330, color: '#da291c', dash: [4, 4], label: { tr: 'tipik açma sınırı 1,2 pu', en: 'typical trip 1.2 pu' } }] });
    P.pw.draw({ series: [{ data: A('P', 1e-6), color: '#121212', label: { tr: 'P şebeke', en: 'P grid' } }, { data: A('Q', 1e-6), color: '#da291c', label: { tr: 'Q şebeke', en: 'Q grid' } }, { data: A('Pch', 1e-6), color: '#b8892f', label: { tr: 'kıyıcı gücü', en: 'chopper power' } }], marks: [band] });
    // readouts and explanation (plateau = the dip without its first 30 ms of transient)
    const seg = (k, f, a, b) => L.t.map((x, i) => [x, L[k][i] * f]).filter(p => p[0] >= a && p[0] <= b).map(p => p[1]);
    const mean = v => v.reduce((s, x) => s + x, 0) / Math.max(1, v.length);
    const vmin = Math.min(...seg('Vpcc', 1, t0, t1)), vpl = mean(seg('Vpcc', 1, t0 + 0.03, t1)), iqd = mean(seg('igq', -1, t0 + 0.03, t1)), idd = mean(seg('igd', 1, t0 + 0.03, t1));
    const imax = Math.max(...L.igd.map((v, i) => Math.hypot(v, L.igq[i]))), vdcMax = Math.max(...L.Vdc), Pd = mean(seg('P', 1e-6, t0 + 0.03, t1)), Pb = mean(seg('P', 1e-6, 0.2, t0 - 0.02));
    const Echop = res.x24 / 1e6; let tRec = null;
    for (let i = 0; i < L.t.length; i++) if (L.t[i] > t1 && L.P[i] > 0.9e6 * Pb) { tRec = L.t[i] - t1; break; }
    const nz = v => (Math.abs(v) < 0.005 ? 0 : v), req = Math.min(1, st.K * Math.max(0, 0.9 - vpl));
    ro.set([{ k: { tr: 'PCC gerilimi (çukurda en düşük)', en: 'PCC voltage (minimum in the dip)' }, v: num(vmin, 2) + ' pu' }, { k: { tr: 'En yüksek akım', en: 'Peak current' }, v: num(imax, 2) + ' pu', hi: true },
      { k: { tr: 'Çukurda enjekte −i_q', en: 'Injected −i_q in the dip' }, v: num(nz(iqd), 2) + ' pu' }, { k: { tr: 'Çukurda i_d', en: 'i_d in the dip' }, v: num(nz(idd), 2) + ' pu' },
      { k: { tr: 'Çukurda şebekeye P', en: 'Grid P in the dip' }, v: num(nz(Pd), 2) + ' MW' }, { k: { tr: 'En yüksek V_dc', en: 'Peak V_dc' }, v: num(vdcMax, 0) + ' V (' + num(vdcMax / 1100, 2) + ' pu)', hi: true },
      { k: { tr: 'Kıyıcıda harcanan enerji', en: 'Energy dumped in chopper' }, v: num(Echop, 2) + ' MJ' }, { k: { tr: 'P çukur öncesinin %90 düzeyine dönüş', en: 'P back to 90 % of pre-fault' }, v: tRec == null ? '–' : num(tRec * 1000, 0) + ' ms' }]);
    note.innerHTML = t({
      tr: `Çukurda PCC gerilimi ${num(vpl, 2)} pu'ya iner; K = ${num(st.K, 1)} ile istenen reaktif akım ${num(req, 2)} pu, akım sınırı 1 pu'dur. ${st.qprio ? 'Reaktif akıma öncelik verildiğinden etkin akıma kalan pay' : 'Etkin akıma öncelik verildiğinden reaktif akıma kalan pay'} ${num(nz(st.qprio ? idd : iqd), 2)} pu olur ve şebekeye giden güç ${num(nz(Pd), 2)} MW'a düşer. Türbin yaklaşık ${num(Pb, 2)} MW üretmeye devam ettiği için fark DA baraya yığılır: kıyıcı ${st.chop ? num(Echop, 2) + ' MJ harcar' : 'devre dışı olduğundan hiçbir şey harcamaz'} ve V_dc en çok ${num(vdcMax, 0)} V'a (${num(vdcMax / 1100, 2)} pu) çıkar. ${st.chop ? '' : 'Gerçek bir dönüştürücü bu gerilimden çok önce açardı. '}Reaktif akım, PCC gerilimini yalnızca ${num(Math.max(0, vpl - (1 - st.depth)), 2)} pu yükseltir: türbin terminalinde şebeke empedansı küçüktür, destek santral düzeyinde anlam kazanır (bkz. 6. bölüm).`,
      en: `In the dip the PCC voltage falls to ${num(vpl, 2)} pu; with K = ${num(st.K, 1)} the requested reactive current is ${num(req, 2)} pu against a current limit of 1 pu. ${st.qprio ? 'Reactive current has priority, so active current gets the remainder' : 'Active current has priority, so reactive current gets the remainder'}, ${num(nz(st.qprio ? idd : iqd), 2)} pu, and the power into the grid drops to ${num(nz(Pd), 2)} MW. The turbine keeps producing about ${num(Pb, 2)} MW, so the difference piles up in the DC link: the chopper ${st.chop ? 'burns ' + num(Echop, 2) + ' MJ' : 'is disabled, so nothing is burnt'} and V_dc peaks at ${num(vdcMax, 0)} V (${num(vdcMax / 1100, 2)} pu). ${st.chop ? '' : 'A real converter would have tripped long before this voltage. '}The reactive current raises the PCC voltage by only ${num(Math.max(0, vpl - (1 - st.depth)), 2)} pu: at the turbine terminals the grid impedance is small, so support makes sense at plant level (see chapter 6).`
    });
  }
  onLang(draw); run();
  return { run };
}

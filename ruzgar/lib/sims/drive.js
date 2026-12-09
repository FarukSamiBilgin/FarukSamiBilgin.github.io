// S7 — time simulation of the 3 MW chain: wind -> rotor -> PMSG -> machine-side FOC -> DC link -> grid-side converter -> grid.
// Physics: lib/physics/drive.js (RK4, dt = 100 µs). Emits bus 'rotor-speed' { rpm } while it runs.
import { Plot } from '../plot.js';
import { h, tx, controls, readout, figure } from '../ui.js';
import { num, sig, onLang } from '../i18n.js';
import { bus } from '../bus.js';
import { DriveModel, makeParams, SCENARIOS, tune } from '../physics/drive.js';

const WIN = 30, RPM = 2 * Math.PI / 60, DEG = Math.PI / 180;

export function mount(el, opts = {}) {
  const compact = opts.compact === 'true' || opts.compact === true;
  const F = figure(el, {
    tr: '<b>Türbin–generatör–dönüştürücü zaman simülasyonu.</b> Ortalama değer modeli (anahtarlama yok), RK4, 100 µs adım: rüzgâr → rotor (Cp–λ–β) → KMSG dq → alan yönlendirmeli akım denetimi → DA bara → şebeke tarafı (PLL, gerilim yönlendirmeli) → şebeke. Kazançlar bölüm metnindeki formüllerle ayarlıdır.',
    en: '<b>Time simulation of the turbine–generator–converter chain.</b> Average-value model (no switching), RK4, 100 µs step: wind → rotor (Cp–λ–β) → PMSG dq → field-oriented current control → DC link → grid-side converter (PLL, voltage-oriented) → grid. Gains are set by the formulas in the chapter text.'
  });
  const par = makeParams();
  const mk = () => new DriveModel({ par, wind: SCENARIOS[st.scn] });
  let model = null, running = false, speed = 1, last = 0, visible = true, raf = 0, lastRead = 0;

  const defs = [
    { key: 'scn', type: 'seg', label: { tr: 'Rüzgâr senaryosu', en: 'Wind scenario' }, value: opts.scenario || 'step', options: [
      { v: 'step', label: { tr: 'Basamak 8→11 m/s', en: 'Step 8→11 m/s' } }, { v: 'gust', label: { tr: 'Hamle', en: 'Gust' } },
      { v: 'turb', label: { tr: 'Türbülans', en: 'Turbulence' } }, { v: 'above', label: { tr: 'Anma üstü', en: 'Above rated' } }] },
    { key: 'mppt', type: 'seg', label: { tr: 'MPPT yöntemi', en: 'MPPT method' }, value: 'opt', options: [
      { v: 'opt', label: { tr: 'Optimum tork k·ω²', en: 'Optimal torque k·ω²' } }, { v: 'tsr', label: { tr: 'Uç hız oranı (rüzgâr bilinir)', en: 'Tip-speed ratio (wind known)' } },
      { v: 'po', label: { tr: 'Tedirgin et–gözle', en: 'Perturb & observe' } }] }
  ];
  if (!compact) defs.push(
    { key: 'fc', label: { tr: 'Akım çevrimi bant genişliği çarpanı (1 = teknik optimum)', en: 'Current-loop bandwidth factor (1 = technical optimum)' }, min: 0.3, max: 1.6, step: 0.05, value: 1, fmt: v => num(v, 2) + ' ×' },
    { key: 'wv', label: { tr: 'DA bara gerilim çevrimi ω_v', en: 'DC-link voltage loop ω_v' }, min: 30, max: 220, step: 5, value: 80, unit: 'rad/s', fmt: v => num(v, 0) },
    { key: 'wp', label: { tr: 'Hatve çevrimi ω_p', en: 'Pitch loop ω_p' }, min: 0.15, max: 1.2, step: 0.05, value: 0.5, unit: 'rad/s', fmt: v => num(v, 2) },
    { key: 'Ls', label: { tr: 'L_d = L_q çarpanı (1 = DESIGN, bölüm 3)', en: 'L_d = L_q multiplier (1 = DESIGN, chapter 3)' }, min: 0.5, max: 2.6, step: 0.05, value: 1, fmt: v => num(v, 2) + ' ×' },
    { key: 'two', type: 'check', label: { tr: 'İki kütleli tahrik zinciri (burulma)', en: 'Two-mass drivetrain (torsion)' }, value: false });
  const st = controls(F.box, defs, (s, key) => {
    if (key === 'scn' || key === 'mppt' || key === 'two') { par.mppt = s.mppt; par.twoMass = !!s.two; reset(); return; }
    par.LsScale = s.Ls ?? 1; par.fc = s.fc ?? 1; par.wv = s.wv ?? 80; par.wp = s.wp ?? 0.5; tune(par);
  });
  par.mppt = st.mppt;

  const bar = h('div', { class: 'seg', style: 'margin:4px 0 10px' });
  const bRun = h('button', { type: 'button', onclick: () => setRun(!running) }, tx({ tr: 'Çalıştır / duraklat', en: 'Run / pause' }));
  const bReset = h('button', { type: 'button', onclick: () => reset() }, tx({ tr: 'Başa al', en: 'Reset' }));
  bar.append(bRun, bReset);
  const spd = h('div', { class: 'seg', style: 'margin-left:14px' });
  const sb = [1, 2, 5, 10].map(v => { const b = h('button', { type: 'button', onclick: () => { speed = v; sync(); } }, v + '×'); spd.append(b); return [v, b]; });
  const sync = () => sb.forEach(([v, b]) => b.setAttribute('aria-pressed', String(v === speed)));
  sync(); bar.append(spd); F.box.append(bar);
  const bs = () => bRun.setAttribute('aria-pressed', String(running)); bs();

  // ---- plots
  const grid = h('div', { class: compact ? '' : 'figrow' }); F.box.append(grid);
  const cv = () => { const c = h('canvas', { class: 'plot ' + (compact ? 'tall' : 'short') }); grid.append(c); return c; };
  const X = { min: 0, max: WIN, label: { tr: 'Zaman (s)', en: 'Time (s)' } };
  const P = {
    wind: new Plot(cv(), { x: { ...X }, y: { min: 0, max: 20, label: { tr: 'Rüzgâr v (m/s)', en: 'Wind v (m/s)' } }, y2: { min: 0, max: 18, label: { tr: 'Rotor hızı (dev/dk)', en: 'Rotor speed (rpm)' }, color: '#da291c' }, padB: 38 }),
    torque: new Plot(cv(), { x: { ...X }, y: { min: 0, max: 2.6, label: { tr: 'Tork (MN·m)', en: 'Torque (MN·m)' } }, padB: 38 }),
    pq: new Plot(cv(), { x: { ...X }, y: { min: -0.6, max: 3.6, label: { tr: 'P (MW), Q (Mvar)', en: 'P (MW), Q (Mvar)' } }, padB: 38 })
  };
  if (!compact) Object.assign(P, {
    lam: new Plot(cv(), { x: { ...X }, y: { min: 4, max: 12, label: 'λ' }, y2: { min: 0, max: 0.6, label: 'Cp', color: '#da291c' }, padB: 38 }),
    idq: new Plot(cv(), { x: { ...X }, y: { min: -0.5, max: 4.5, label: { tr: 'Stator akımı (kA)', en: 'Stator current (kA)' } }, padB: 38 }),
    vdc: new Plot(cv(), { x: { ...X }, y: { min: 1000, max: 1300, label: 'V_dc (V)' }, padB: 38 })
  });
  const ro = readout(F.box);

  function window_(L, key, k, t1) {
    const T = L.t, Y = L[key]; if (!T || !T.length) return [];
    const t0 = t1 - WIN; let i0 = 0, lo = 0, hi = T.length; while (lo < hi) { const m = (lo + hi) >> 1; if (T[m] < t0) lo = m + 1; else hi = m; } i0 = lo;
    const stp = Math.max(1, Math.floor((T.length - i0) / 700)), out = [];
    for (let i = i0; i < T.length; i += stp) out.push([T[i], Y[i] * k]);
    return out;
  }
  function redraw() {
    if (!model) return; const L = model.log, t1 = Math.max(WIN, model.t), t0 = t1 - WIN;
    for (const p of Object.values(P)) p.cfg.x = { ...p.cfg.x, min: t0, max: t1 };
    P.wind.draw({ series: [{ data: window_(L, 'v', 1, t1), color: '#3d6a99', label: { tr: 'rüzgâr', en: 'wind' } }, { data: window_(L, 'rpm', 1, t1), y2: true, color: '#da291c', label: { tr: 'rotor hızı', en: 'rotor speed' } },
      ...(model.par.mppt !== 'opt' ? [{ data: window_(L, 'ws', 1, t1), y2: true, color: '#b8892f', dash: [5, 4], width: 1.4, label: { tr: 'hız referansı', en: 'speed reference' } }] : [])],
    marks: [{ type: 'hline', y: 15, y2: true, color: '#93938d', dash: [4, 4], label: { tr: 'anma 15 dev/dk', en: 'rated 15 rpm' } }] });
    P.torque.draw({ series: [{ data: window_(L, 'Ta', 1e-6, t1), color: '#3d6a99', label: { tr: 'aerodinamik', en: 'aerodynamic' } }, { data: window_(L, 'Te', 1e-6, t1), color: '#da291c', label: { tr: 'elektriksel (frenleme)', en: 'electrical (braking)' } }] });
    P.pq.draw({ series: [{ data: window_(L, 'Pa', 1e-6, t1), color: '#93938d', dash: [5, 4], width: 1.4, label: { tr: 'P aerodinamik', en: 'P aerodynamic' } }, { data: window_(L, 'P', 1e-6, t1), color: '#121212', label: { tr: 'P şebeke', en: 'P grid' } }, { data: window_(L, 'Q', 1e-6, t1), color: '#da291c', label: { tr: 'Q şebeke', en: 'Q grid' } }],
      marks: [{ type: 'hline', y: 3, color: '#93938d', dash: [4, 4], label: { tr: 'anma 3 MW', en: 'rated 3 MW' } }] });
    if (!compact) {
      P.lam.draw({ series: [{ data: window_(L, 'lam', 1, t1), color: '#121212', label: 'λ' }, { data: window_(L, 'cp', 1, t1), y2: true, color: '#da291c', label: 'Cp' }], marks: [{ type: 'hline', y: 8, color: '#93938d', dash: [4, 4], label: 'λ_opt = 8' }] });
      P.idq.draw({ series: [{ data: window_(L, 'iq', 1e-3, t1), color: '#da291c', label: 'i_q' }, { data: window_(L, 'id', 1e-3, t1), color: '#3d6a99', label: { tr: 'i_d (zayıflatma)', en: 'i_d (field weakening)' } }] });
      P.vdc.draw({ series: [{ data: window_(L, 'Vdc', 1, t1), color: '#121212', label: 'V_dc' }], marks: [{ type: 'hline', y: 1100, color: '#93938d', dash: [4, 4], label: { tr: 'referans 1100 V', en: 'reference 1100 V' } }] });
    }
  }
  function readouts() {
    const o = model.o, p = model.par;
    ro.set([{ k: { tr: 'Zaman', en: 'Time' }, v: num(model.t, 1) + ' s' }, { k: { tr: 'Rüzgâr', en: 'Wind' }, v: num(o.v, 1) + ' m/s' },
      { k: { tr: 'Rotor hızı', en: 'Rotor speed' }, v: { tr: num(o.wr / RPM, 2) + ' dev/dk', en: num(o.wr / RPM, 2) + ' rpm' } }, { k: 'λ', v: num(o.lam, 2) }, { k: 'Cp', v: num(o.cp, 3), hi: true },
      { k: { tr: 'Hatve', en: 'Pitch' }, v: num(o.beta / DEG, 1) + '°' }, { k: { tr: 'Şebekeye P', en: 'Grid P' }, v: num(o.Ppcc / 1e6, 2) + ' MW', hi: true },
      { k: { tr: 'Şebekeye Q', en: 'Grid Q' }, v: num(o.Qpcc / 1e3, 0) + ' kvar' }, { k: 'V_dc', v: num(o.Vdc, 0) + ' V' },
      { k: 'i_q / i_d', v: num(o.iq / 1e3, 2) + ' / ' + num(o.id / 1e3, 2) + ' kA' }]);
  }

  function setRun(r) { running = r; bs(); if (raf) { cancelAnimationFrame(raf); raf = 0; } if (r) { last = 0; loop(); } }
  function reset() { par.twoMass = !!st.two; model = mk(); redraw(); readouts(); bus.emit('rotor-speed', { rpm: model.o.wr / RPM }); }
  function frame(ts) {
    raf = 0; if (!running || !visible) return;
    const dtw = last ? Math.min(0.05, (ts - last) / 1000) : 1 / 60; last = ts;
    model.step(Math.min(4000, Math.round(dtw * speed / model.dt)));
    const L = model.log; if (L.t.length > 5000) for (const k in L) L[k].splice(0, L[k].length - 3200);
    redraw(); if (ts - lastRead > 80) { readouts(); lastRead = ts; }
    bus.emit('rotor-speed', { rpm: model.o.wr / RPM });
    raf = requestAnimationFrame(frame);
  }
  function loop() { if (!raf && running && visible) raf = requestAnimationFrame(frame); }
  new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) { last = 0; loop(); } }).observe(el);
  document.addEventListener('visibilitychange', () => { last = 0; if (!document.hidden) loop(); });
  onLang(() => { if (model) readouts(); });
  reset(); setRun(true);
  return { reset, setRun, get model() { return model; } };
}

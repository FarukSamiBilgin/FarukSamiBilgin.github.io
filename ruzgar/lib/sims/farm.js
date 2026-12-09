// S14 — plant layout with Jensen wakes (drag the turbines, turn the wind) and the reactive-power balance of the plant.
// Physics: lib/physics/wake.js and lib/physics/plantq.js. Wind direction is the direction the wind comes FROM (° from north).
import { Plot, slideScale } from '../plot.js';
import { controls, readout, figure, h, throttle } from '../ui.js';
import { t, onLang, num } from '../i18n.js';
import { DESIGN } from '../design.js';
import { defaultLayout, powers, arrayAep, WAKE_K } from '../physics/wake.js';
import { plantBalance, turbineRange, codeEnvelope, PLANT, sizeWorst } from '../physics/plantq.js';

let _sz = null; const SZ = () => _sz || (_sz = sizeWorst());
const D = DESIGN.hawt.D, FG = '#121212', RED = '#da291c', BLUE = '#3d6a99', GREEN = '#5b8a5a', GOLD = '#b8892f', MUTED = '#5c5c57';

export function mount(el, opts = {}) {
  const compact = opts.compact === 'true';
  const F = figure(el, {
    tr: '<b>Santral yerleşimi ve iz etkisi.</b> Türbinleri sürükleyin. Rüzgâr yönü, rüzgârın <i>estiği</i> yöndür (0° kuzey, 270° batı). Gölgeli bölge Jensen iz konisidir (k = ' + WAKE_K + '). Çubuklar o rüzgâr hızı ve yönde her türbinin gücüdür; AEP ve dizi verimi 16 sektörlü gülün tamamı ve Weibull dağılımıyla hesaplanır. Altta santralin reaktif güç dengesi.',
    en: '<b>Plant layout and wakes.</b> Drag the turbines. Wind direction is the direction the wind blows <i>from</i> (0° north, 270° west). The shaded region is the Jensen wake cone (k = ' + WAKE_K + '). Bars show each turbine\'s power at that wind speed and direction; AEP and array efficiency use the whole 16-sector rose and the Weibull distribution. Below: the reactive-power balance of the plant.'
  });
  let pos = defaultLayout(), cache = null;
  const defs = [
    { key: 'dir', label: { tr: 'Rüzgâr yönü (esen)', en: 'Wind from' }, min: 0, max: 359, step: 1, value: 262, unit: '°', fmt: v => v.toFixed(0) },
    { key: 'v', label: { tr: 'Rüzgâr hızı', en: 'Wind speed' }, min: 4, max: 14, step: 0.1, value: 8, unit: 'm/s', fmt: v => v.toFixed(1) },
    { key: 'cones', type: 'check', label: { tr: 'İz konilerini göster', en: 'Show wake cones' }, value: true }
  ];
  if (!compact) defs.push({ key: 'V', type: 'seg', label: { tr: 'PCC gerilimi (pu)', en: 'PCC voltage (pu)' }, options: [{ v: 0.9, label: '0,9' }, { v: 1.0, label: '1,0' }, { v: 1.1, label: '1,1' }], value: 1.0 },
    { key: 'S', label: { tr: 'STATCOM büyüklüğü (±)', en: 'STATCOM size (±)' }, min: 0, max: 24, step: 0.5, value: Math.ceil(SZ().statcomOver), unit: 'Mvar', fmt: v => v.toFixed(1) });
  const st = controls(F.box, defs, draw);
  const btn = h('button', { type: 'button', class: 'btn', onclick: () => { pos = defaultLayout(); cache = null; draw(); } }, t({ tr: 'Yerleşimi sıfırla', en: 'Reset layout' }));
  onLang(() => { btn.textContent = t({ tr: 'Yerleşimi sıfırla', en: 'Reset layout' }); });
  F.box.append(btn);
  const row = h('div', { class: 'figrow', style: 'grid-template-columns:2fr 1fr;margin-top:12px' }); F.box.append(row);
  const cv = h('canvas', { class: 'plot tall', style: 'height:' + (compact ? 440 : 380) + 'px' }), cb = h('canvas', { class: 'plot tall' }); row.append(cv, cb);
  const pb = new Plot(cb, { x: { min: 0.5, max: pos.length + 0.5, label: { tr: 'Türbin no.', en: 'Turbine no.' } }, y: { min: 0, max: 3.2, label: { tr: 'Güç (MW)', en: 'Power (MW)' } }, hover: false, padL: 44 });
  const ro = readout(F.box);
  let pq = null, ro2 = null;
  if (!compact) {
    const cq = F.canvas('tall'); pq = new Plot(cq, { x: { min: 0, max: DESIGN.farm.N * 3, label: { tr: 'Santral aktif gücü P (MW)', en: 'Plant active power P (MW)' } }, y: { min: -25, max: 30, label: { tr: 'PCC\'de Q (Mvar, + şebekeye)', en: 'Q at the PCC (Mvar, + to the grid)' } }, legendPos: 'right' });
    ro2 = readout(F.box);
  }
  const ctx = cv.getContext('2d');
  let view = null;
  const fit = () => {
    const xs = pos.map(p => p[0]), ys = pos.map(p => p[1]), m = 7 * D, x0 = Math.min(...xs) - m, x1 = Math.max(...xs) + m, y0 = Math.min(...ys) - m, y1 = Math.max(...ys) + m;
    const k = slideScale(cv), W = cv.clientWidth / k, H = cv.clientHeight / k, sc = Math.min(W / (x1 - x0), H / (y1 - y0));
    view = { sc, ox: W / 2 - (x0 + x1) / 2 * sc, oy: H / 2 + (y0 + y1) / 2 * sc, W, H };
  };
  const scr = p => [view.ox + p[0] * view.sc, view.oy - p[1] * view.sc];
  function drawMap(res) {
    const dpr = Math.min(devicePixelRatio || 1, 2), k = slideScale(cv), W = cv.clientWidth / k, H = cv.clientHeight / k; if (!W || !H) return;
    if (cv.width !== Math.round(W * k * dpr) || cv.height !== Math.round(H * k * dpr)) { cv.width = Math.round(W * k * dpr); cv.height = Math.round(H * k * dpr); }
    if (dragging < 0 || !view) fit();
    const c = ctx; c.setTransform(dpr * k, 0, 0, dpr * k, 0, 0); c.clearRect(0, 0, W, H);
    c.fillStyle = '#fafaf7'; c.fillRect(0, 0, W, H);
    const th = st.dir * Math.PI / 180, fx = -Math.sin(th), fy = -Math.cos(th), sc = view.sc;
    // wake cones
    if (st.cones) for (const p of pos) {
      const a = scr(p), L = 12 * D, nx = -fy, ny = fx, r0 = D / 2, r1 = r0 + WAKE_K * L;
      const q1 = scr([p[0] + nx * r0, p[1] + ny * r0]), q2 = scr([p[0] - nx * r0, p[1] - ny * r0]);
      const e1 = scr([p[0] + fx * L + nx * r1, p[1] + fy * L + ny * r1]), e2 = scr([p[0] + fx * L - nx * r1, p[1] + fy * L - ny * r1]);
      c.fillStyle = 'rgba(61,106,153,.09)'; c.beginPath(); c.moveTo(...q1); c.lineTo(...e1); c.lineTo(...e2); c.lineTo(...q2); c.closePath(); c.fill();
    }
    // collector feeders (schematic: each row to the substation)
    const sub = [Math.max(...pos.map(p => p[0])) + 5 * D, 0];
    c.strokeStyle = '#c4c4bd'; c.lineWidth = 1.2; c.setLineDash([5, 3]);
    const rows = {}; pos.forEach((p, i) => { (rows[Math.round(p[0] / (2 * D))] = rows[Math.round(p[0] / (2 * D))] || []).push(i); });
    for (const r of Object.values(rows)) { const o = r.slice().sort((a, b) => pos[a][1] - pos[b][1]); c.beginPath(); o.forEach((i, k) => { const s = scr(pos[i]); k ? c.lineTo(...s) : c.moveTo(...s); }); const sb = scr(sub); c.lineTo(...sb); c.stroke(); }
    c.setLineDash([]); const sb = scr(sub); c.fillStyle = FG; c.fillRect(sb[0] - 6, sb[1] - 6, 12, 12); c.fillStyle = MUTED; c.font = '500 11.5px "Archivo",sans-serif'; c.textAlign = 'center'; c.fillText(t({ tr: 'trafo merkezi', en: 'substation' }), sb[0], sb[1] + 22);
    // turbines: rotor line perpendicular to the wind, colour by the local wind speed
    pos.forEach((p, i) => {
      const a = scr(p), half = D / 2 * sc, nx = -fy, ny = fx, u = res.u[i], f = u / st.v;
      c.strokeStyle = f < 0.9 ? RED : f < 0.97 ? GOLD : FG; c.lineWidth = 3.2; c.beginPath(); c.moveTo(a[0] + nx * half, a[1] - ny * half); c.lineTo(a[0] - nx * half, a[1] + ny * half); c.stroke();
      c.fillStyle = FG; c.beginPath(); c.arc(a[0], a[1], 4, 0, 7); c.fill();
      c.fillStyle = MUTED; c.font = '500 11px "Archivo",sans-serif'; c.textAlign = 'center'; c.fillText(String(i + 1), a[0] + 12, a[1] - 10);
    });
    // wind arrow and scale bar
    const ax = 56, ay = 56, ex = ax + fx * 34, ey = ay - fy * 34; c.strokeStyle = BLUE; c.fillStyle = BLUE; c.lineWidth = 2; c.beginPath(); c.moveTo(ax - fx * 20, ay + fy * 20); c.lineTo(ex, ey); c.stroke();
    const ang = Math.atan2(ey - ay, ex - ax); c.beginPath(); c.moveTo(ex + 6 * Math.cos(ang), ey + 6 * Math.sin(ang)); c.lineTo(ex - 5 * Math.cos(ang - 0.7), ey - 5 * Math.sin(ang - 0.7)); c.lineTo(ex - 5 * Math.cos(ang + 0.7), ey - 5 * Math.sin(ang + 0.7)); c.fill();
    c.fillStyle = MUTED; c.textAlign = 'left'; c.fillText(t({ tr: 'rüzgâr', en: 'wind' }), 14, 20); c.fillText('N ↑', W - 40, 20);
    const bar = 10 * D * sc; c.strokeStyle = FG; c.lineWidth = 1.5; c.beginPath(); c.moveTo(14, H - 18); c.lineTo(14 + bar, H - 18); c.moveTo(14, H - 22); c.lineTo(14, H - 14); c.moveTo(14 + bar, H - 22); c.lineTo(14 + bar, H - 14); c.stroke();
    c.fillStyle = MUTED; c.fillText('10 D = ' + num(10 * D, 0) + ' m', 20 + bar, H - 14);
  }
  let dragging = -1;
  const toWorld = e => { const r = cv.getBoundingClientRect(), q = view.W / r.width; return [((e.clientX - r.left) * q - view.ox) / view.sc, -((e.clientY - r.top) * q - view.oy) / view.sc]; };
  cv.style.touchAction = 'none';
  cv.addEventListener('pointerdown', e => { if (!view) return; const w = toWorld(e); let best = -1, bd = (22 / view.sc) ** 2; pos.forEach((p, i) => { const d = (p[0] - w[0]) ** 2 + (p[1] - w[1]) ** 2; if (d < bd) { bd = d; best = i; } }); if (best >= 0) { dragging = best; cv.setPointerCapture(e.pointerId); cv.style.cursor = 'grabbing'; } });
  cv.addEventListener('pointermove', e => { if (dragging < 0) { if (view) { const w = toWorld(e); cv.style.cursor = pos.some(p => (p[0] - w[0]) ** 2 + (p[1] - w[1]) ** 2 < (22 / view.sc) ** 2) ? 'grab' : 'default'; } return; } pos[dragging] = toWorld(e); cache = null; draw(); });
  const end = () => { dragging = -1; cv.style.cursor = 'default'; cache = null; draw(); };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  new ResizeObserver(() => draw()).observe(cv); onLang(() => { draw(); });

  function minSpacing() { let m = Infinity; for (let i = 0; i < pos.length; i++) for (let j = i + 1; j < pos.length; j++) m = Math.min(m, Math.hypot(pos[i][0] - pos[j][0], pos[i][1] - pos[j][1])); return m / D; }
  const heavy = throttle(() => { cache = cache || arrayAep(pos); show(); });
  function show() {
    if (!cache) return;
    ro.set([
      { k: { tr: 'Dizi verimi', en: 'Array efficiency' }, v: num(cache.eff * 100, 1) + ' %', hi: true },
      { k: { tr: 'Yıllık enerji (AEP)', en: 'Annual energy (AEP)' }, v: { tr: num(cache.aep / 1e9, 1) + ' GWh/yıl', en: num(cache.aep / 1e9, 1) + ' GWh/yr' } },
      { k: { tr: 'İz kaybı', en: 'Wake loss' }, v: { tr: num((cache.aepFree - cache.aep) / 1e9, 1) + ' GWh/yıl', en: num((cache.aepFree - cache.aep) / 1e9, 1) + ' GWh/yr' } },
      { k: { tr: 'Kapasite faktörü', en: 'Capacity factor' }, v: num(cache.cf * 100, 1) + ' %' },
      { k: { tr: 'En küçük aralık', en: 'Smallest spacing' }, v: num(minSpacing(), 1) + ' D', hi: minSpacing() < 3 }
    ]);
  }
  function qBalance() {
    if (!pq) return;
    const V = st.V, S = st.S, n = 60, nat = [], hi = [], lo = [], hiS = [], loS = [], eo = [], eu = [];
    for (let i = 0; i <= n; i++) {
      const pu = i / n, P = pu * PLANT.Pn, tr = turbineRange(P, V), e = codeEnvelope(pu);
      nat.push([P, plantBalance({ P, V }).Qpcc]);
      hi.push([P, plantBalance({ P, Qt: tr.max, V }).Qpcc]); lo.push([P, plantBalance({ P, Qt: tr.min, V }).Qpcc]);
      hiS.push([P, plantBalance({ P, Qt: tr.max, Qs: S * V, V }).Qpcc]); loS.push([P, plantBalance({ P, Qt: tr.min, Qs: -S * V, V }).Qpcc]);
      eo.push([P, e.over * PLANT.Pn]); eu.push([P, e.under * PLANT.Pn]);
    }
    pq.draw({
      series: [
        { data: nat, color: FG, width: 2.6, label: { tr: 'türbinler cos φ = 1', en: 'turbines at unity pf' } },
        { data: hi, color: GOLD, width: 1.6, dash: [6, 4], label: { tr: 'türbinler en fazla +Q', en: 'turbines at max +Q' } },
        { data: lo, color: GOLD, width: 1.6, dash: [6, 4], label: { tr: 'türbinler en fazla −Q', en: 'turbines at max −Q' } },
        { data: hiS, color: RED, width: 2, label: { tr: '+ STATCOM', en: '+ STATCOM' } },
        { data: loS, color: RED, width: 2 },
        { data: eo, color: GREEN, width: 1.6, dash: [2, 3], label: { tr: 'yönetmelik zarfı', en: 'grid-code envelope' } },
        { data: eu, color: GREEN, width: 1.6, dash: [2, 3] }
      ], marks: [{ type: 'hline', y: 0, color: '#c4c4bd' }]
    });
    const b0 = plantBalance({ P: 0, V }), b1 = plantBalance({ P: PLANT.Pn, V }), sz = SZ().sets.find(s => s.atV === V) || SZ().sets[1];
    ro2.set([
      { k: { tr: 'P = 0: kablo şarjı', en: 'P = 0: cable charging' }, v: num(b0.qChg, 2) + ' Mvar' },
      { k: { tr: 'P = 0: Q (PCC)', en: 'P = 0: Q (PCC)' }, v: num(b0.Qpcc, 2) + ' Mvar', hi: true },
      { k: { tr: 'P = 100 %: türbin trafoları', en: 'P = 100 %: turbine trafos' }, v: num(b1.qTrT, 2) + ' Mvar' },
      { k: { tr: 'P = 100 %: ana trafo', en: 'P = 100 %: main trafo' }, v: num(b1.qTrM, 2) + ' Mvar' },
      { k: { tr: 'P = 100 %: Q (PCC)', en: 'P = 100 %: Q (PCC)' }, v: num(b1.Qpcc, 2) + ' Mvar', hi: true },
      { k: { tr: 'Gereken kompanzatör (bu V)', en: 'Compensator needed (this V)' }, v: num(sz.over, 1) + ' Mvar (+), ' + num(Math.abs(sz.under), 1) + ' Mvar (−)' }
    ]);
  }
  function draw() {
    const res = powers(pos, st.dir, st.v);
    drawMap(res);
    pb.setAxes({ x: { min: 0.5, max: pos.length + 0.5, label: { tr: 'Türbin no.', en: 'Turbine no.' } } });
    pb.draw({ series: [{ data: res.P.map((p, i) => [i + 1, p / 1e6]), color: BLUE, bars: 0.7 }], marks: [{ type: 'hline', y: DESIGN.hawt.P / 1e6, color: '#93938d', dash: [4, 3], label: { tr: 'anma 3 MW', en: 'rated 3 MW' } }] });
    if (dragging < 0) heavy(); else show();
    qBalance();
  }
  cache = arrayAep(pos);
  draw();
  return {};
}

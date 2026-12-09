// S6 — two-dimensional field of the surface-mounted PM machine (lib/physics/field.js).
// Cross-section (finite-difference flux lines and |B|), air-gap flux density with its fundamental, cogging torque, peak cogging against magnet arc.
import { onLang, t, num } from '../i18n.js';
import { h, tx, controls, readout, figure, throttle } from '../ui.js';
import { Plot, slideScale } from '../plot.js';
import { FIELD, geom, buildSection, airgapProfile, coggingCurve, coggingVsArc } from '../physics/field.js';
import { designRadial } from '../physics/pmsg.js';

const FONT = '"Archivo",-apple-system,"Segoe UI",Helvetica,Arial,sans-serif';
const FG = '#121212', MUTED = '#5c5c57', RED = '#da291c', BLUE = '#3d6a99';
const hex = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
const RAMP = ['#fbfaf6', '#dfe6ec', '#a9bfd3', '#5f87b0', '#274a70'].map(hex);
const lerp = (a, b, f) => a + (b - a) * f;
function ramp(f) { f = Math.max(0, Math.min(1, f)) * (RAMP.length - 1); const i = Math.min(RAMP.length - 2, Math.floor(f)), u = f - i; return RAMP[i].map((v, k) => Math.round(lerp(v, RAMP[i + 1][k], u))); }
const Trated = designRadial().T;

export function mount(el, opts = {}) {
  const compact = opts.compact === 'true';
  const F = figure(el, {
    tr: '<b>İki boyutlu alan.</b> Kesit, yan yana açılmış (düzleştirilmiş) kutup çiftleridir; rotor üstte (dış rotor), stator altta. Akı çizgileri ve |B| sonlu farklarla çözülür (lineer demir, μ<sub>r</sub> = 1500: doyma yok). Hava aralığı eğrileri ve vuruntu torku analitiktir (Fourier serisi ve bağıl permeans).',
    en: '<b>Two-dimensional field.</b> The section is the unrolled (flattened) pole pairs; rotor on top (outer rotor), stator below. Flux lines and |B| come from a finite-difference solution (linear iron, μ<sub>r</sub> = 1500: no saturation). The air-gap curves and the cogging torque are analytical (Fourier series and relative permeance).'
  });
  const defs = [
    { key: 'arc', label: { tr: 'Mıknatıs yay oranı', en: 'Magnet arc fraction' }, min: 0.5, max: 0.95, step: 0.01, value: FIELD.alpha, fmt: v => v.toFixed(2) },
    { key: 'spp', label: { tr: 'Kutup çifti başına oluk', en: 'Slots per pole pair' }, min: 3, max: 12, step: 1, value: Math.round(FIELD.slotsPerPair) },
    { key: 'g', label: { tr: 'Hava aralığı', en: 'Air gap' }, min: 3, max: 10, step: 0.5, value: FIELD.g * 1e3, unit: 'mm', fmt: v => v.toFixed(1) },
    ...(compact ? [] : [{ key: 'pairs', type: 'seg', label: { tr: 'Gösterilen kutup çifti', en: 'Pole pairs shown' }, value: 2, options: [{ v: 1, label: '1' }, { v: 2, label: '2' }] }]),
    { key: 'ang', label: { tr: 'Rotor konumu', en: 'Rotor position' }, min: 0, max: 360, step: 1, value: 0, unit: '° el.', fmt: v => v.toFixed(0) }
  ];
  const st = controls(F.box, defs, (s, k) => changed(k));
  const bar = h('div', { style: 'display:flex;gap:10px;align-items:center;margin:2px 0 8px' });
  const btn = h('button', { class: 'btn', type: 'button', onclick: () => { anim = !anim; last = 0; sync(); if (anim) requestAnimationFrame(tick); } });
  const sync = () => { btn.textContent = ''; btn.append(tx(anim ? { tr: 'Durdur', en: 'Stop' } : { tr: 'Rotoru döndür', en: 'Turn the rotor' })); };
  bar.append(btn, h('span', { style: 'font:400 13px var(--sans);color:var(--muted)' }, tx({ tr: 'Renk: |B| (0 – 2 T). Kırmızı N, mavi S.', en: 'Colour: |B| (0 – 2 T). Red N, blue S.' })));
  F.box.append(bar);
  const cvS = h('canvas', { class: 'plot', style: 'height:280px;width:100%' }); F.box.append(cvS);
  const row = h('div', { class: 'figrow', style: 'margin-top:10px' }); F.box.append(row);
  const c1 = h('canvas', { class: 'plot' }), c2 = h('canvas', { class: 'plot' }), c3 = h('canvas', { class: 'plot' });
  const lab = s => h('div', { class: 'plab', style: 'font:500 11px var(--sans);letter-spacing:.14em;text-transform:uppercase;color:var(--muted);margin:2px 0 4px' }, tx(s));
  row.append(h('div', {}, lab({ tr: 'Hava aralığı akı yoğunluğu B_r', en: 'Air-gap flux density B_r' }), c1), h('div', {}, lab({ tr: 'Vuruntu torku (makinenin tamamı)', en: 'Cogging torque (whole machine)' }), c2));
  if (!compact) row.append(h('div', {}, lab({ tr: 'Tepe vuruntu torku – mıknatıs yayı', en: 'Peak cogging torque vs magnet arc' }), c3));
  const ro = readout(F.box);
  const p1 = new Plot(c1, { x: { min: 0, label: { tr: 'Konum (elektriksel derece)', en: 'Position (electrical degrees)' } }, y: { label: 'B (T)' }, hover: false, padL: 46 });
  const p2 = new Plot(c2, { x: { label: { tr: 'Rotor açısı (mekanik derece)', en: 'Rotor angle (mechanical degrees)' } }, y: { label: { tr: 'Tork (kN·m)', en: 'Torque (kN·m)' } }, padL: 56 });
  const p3 = new Plot(c3, { x: { min: 0.5, max: 0.95, label: { tr: 'Mıknatıs yay oranı', en: 'Magnet arc fraction' } }, y: { min: 0, label: { tr: 'Tepe (kN·m)', en: 'Peak (kN·m)' } }, padL: 56 });

  let G, S = null, cog, arcs, anim = false, last = 0, sweeps = 0, settleReq = 0, R = null;
  const xr = () => st.ang / 360 * 2 * G.tauP;

  // cogging over one pole pair of rotor travel
  function coggingAll() {
    const sInt = Math.round(st.spp), lcm = sInt * 2 / gcd(sInt, 2);
    cog = coggingCurve(G, { M: 40, periods: lcm });
    const xs = []; for (let a = 0.5; a <= 0.9501; a += 0.01) xs.push(+a.toFixed(2));
    arcs = compact ? null : coggingVsArc(G, xs);
  }
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);

  function rebuild() {
    G = geom({ alpha: st.arc, slotsPerPair: st.spp, g: st.g / 1e3, pairs: st.pairs ?? 2 });
    S = buildSection({ alpha: st.arc, slotsPerPair: st.spp, g: st.g / 1e3, pairs: st.pairs ?? 2 }, 0.0025);
    S.setRotor(xr()); sweeps = 0; settle();
    coggingAll();
  }
  function settle() {      // refine the finite-difference solution in chunks so that the page stays responsive
    const req = ++settleReq;
    const step = () => { if (req !== settleReq || !S) return; S.solve(120); sweeps += 120; R = S.result(); draw(); if (sweeps < 700) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  function changed(k) {
    if (k === 'ang') { if (!S) return; S.setRotor(xr()); S.solve(60); R = S.result(); sweeps = 60; draw(); settleDebounced(); return; }
    rebuildT();
  }
  const rebuildT = throttle(rebuild);
  let sd = 0; const settleDebounced = () => { clearTimeout(sd); sd = setTimeout(() => { sweeps = 300; settle(); }, 200); };

  function tick(now) {
    if (!anim) return; const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016; last = now;
    st.ang = (st.ang + 60 * dt) % 360; st.$set({ ang: st.ang }, false);
    S.setRotor(xr()); S.solve(50); R = S.result(); draw(); requestAnimationFrame(tick);
  }

  /* ---------------- drawing ---------------- */
  function drawSection() {
    const cv = cvS; if (!S || !R) return;
    const aspect = (G.hys + G.hs + G.g + G.hm + G.hyr) / G.W, wpx = cv.parentElement.clientWidth - 32 || 700; cv.style.height = Math.max(150, Math.round((wpx - 32) * aspect + 36)) + 'px';
    const dpr = Math.min(devicePixelRatio || 1, 2), k = slideScale(cv), W = cv.clientWidth / k, H = cv.clientHeight / k; if (!W || !H) return;
    if (cv.width !== Math.round(W * k * dpr) || cv.height !== Math.round(H * k * dpr)) { cv.width = Math.round(W * k * dpr); cv.height = Math.round(H * k * dpr); }
    const c = cv.getContext('2d'); c.setTransform(dpr * k, 0, 0, dpr * k, 0, 0); c.clearRect(0, 0, W, H);
    const { nx, ny } = S, pad = 18, sc = (W - 2 * pad) / G.W, hTot = (G.hys + G.hs + G.g + G.hm + G.hyr), oy = (H + hTot * sc) / 2;
    const X = x => pad + x * sc, Y = y => oy - y * sc;
    // |B| image
    const off = document.createElement('canvas'); off.width = nx; off.height = ny; const oc = off.getContext('2d'), im = oc.createImageData(nx, ny);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const col = ramp(R.Bmag[j * nx + i] / 2), k = ((ny - 1 - j) * nx + i) * 4; im.data[k] = col[0]; im.data[k + 1] = col[1]; im.data[k + 2] = col[2]; im.data[k + 3] = 255; }
    oc.putImageData(im, 0, 0); c.imageSmoothingEnabled = true; c.drawImage(off, X(0), Y(hTot), G.W * sc, hTot * sc);
    // flux lines: marching squares on A (corner nodes)
    const A = R.A, N = 26; let amin = Infinity, amax = -Infinity; for (let k = 0; k < A.length; k++) { if (A[k] < amin) amin = A[k]; if (A[k] > amax) amax = A[k]; }
    const lv = Math.max(Math.abs(amin), Math.abs(amax)) / (N / 2); c.strokeStyle = 'rgba(18,18,18,.78)'; c.lineWidth = 1; c.beginPath();
    const dx = S.dx, dy = S.dy, a = (i, j) => A[j * nx + (i % nx)];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const v = [a(i, j), a(i + 1, j), a(i + 1, j + 1), a(i, j + 1)];
      for (let q = Math.ceil(Math.min(...v) / lv); q <= Math.floor(Math.max(...v) / lv); q++) {
        const L = q * lv;
        const pts = []; const edge = (p, r, ip, ir, jp, jr) => { if ((p - L) * (r - L) < 0) { const f = (L - p) / (r - p); pts.push([(ip + (ir - ip) * f) * dx, (jp + (jr - jp) * f) * dy]); } };
        edge(v[0], v[1], i, i + 1, j, j); edge(v[1], v[2], i + 1, i + 1, j, j + 1); edge(v[3], v[2], i, i + 1, j + 1, j + 1); edge(v[0], v[3], i, i, j, j + 1);
        if (pts.length >= 2) { c.moveTo(X(pts[0][0]), Y(pts[0][1])); c.lineTo(X(pts[1][0]), Y(pts[1][1])); if (pts.length === 4) { c.moveTo(X(pts[2][0]), Y(pts[2][1])); c.lineTo(X(pts[3][0]), Y(pts[3][1])); } }
      }
    }
    c.stroke();
    // geometry outlines: magnets with N/S, teeth
    const yMg = G.hys + G.hs + G.g, xo = xr(), wMag = G.alpha * G.tauP;
    c.lineWidth = 1.4; c.font = `500 12px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let sh = -1; sh <= 1; sh++) for (let k = 0; k < 2 * G.pairs; k++) {
      const x0 = (k + 0.5) * G.tauP + xo + sh * G.W - wMag / 2; if (x0 + wMag < 0 || x0 > G.W) continue;
      const xa = Math.max(0, x0), xb = Math.min(G.W, x0 + wMag), N_ = k % 2 === 0;
      c.fillStyle = N_ ? 'rgba(218,41,28,.30)' : 'rgba(61,106,153,.30)'; c.strokeStyle = N_ ? RED : BLUE;
      c.fillRect(X(xa), Y(yMg + G.hm), (xb - xa) * sc, G.hm * sc); c.strokeRect(X(xa) + .5, Y(yMg + G.hm) + .5, (xb - xa) * sc - 1, G.hm * sc - 1);
      if (xb - xa > 0.6 * wMag) { c.fillStyle = FG; c.fillText(N_ ? 'N' : 'S', X((xa + xb) / 2), Y(yMg + G.hm / 2)); }
    }
    c.strokeStyle = 'rgba(18,18,18,.55)'; c.lineWidth = 1; c.beginPath();
    for (let s = 0; s < G.Qw; s++) { const x0 = (s + 0.5) * G.tauS - G.b0 / 2, x1 = x0 + G.b0, y0 = G.hys, y1 = G.hys + G.hs; c.moveTo(X(x0), Y(y1)); c.lineTo(X(x0), Y(y0)); c.lineTo(X(x1), Y(y0)); c.lineTo(X(x1), Y(y1)); }
    c.stroke();
    c.fillStyle = MUTED; c.font = `500 10.5px ${FONT}`; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.lineWidth = 3; c.strokeStyle = 'rgba(255,255,255,.9)';
    const fillText = (s, x, y) => { c.strokeText(s, x, y); c.fillText(s, x, y); };
    fillText(t({ tr: 'rotor (dış, demir yük)', en: 'rotor (outer, iron yoke)' }), X(0) + 4, Y(hTot) + 12); fillText(t({ tr: 'stator (oluklu)', en: 'stator (slotted)' }), X(0) + 4, Y(0) - 5);
    c.textAlign = 'right'; fillText(t({ tr: 'ölçek: kutup adımı = ' + num(G.tauP * 1e3, 0) + ' mm', en: 'scale: pole pitch = ' + num(G.tauP * 1e3, 0) + ' mm' }), X(G.W) - 2, Y(hTot) + 12);
  }
  function draw() {
    if (!S || !G) return;
    drawSection();
    const pr = airgapProfile(G, xr(), 720), eps = 180 / G.tauP;
    const fd = R ? R.gap.map(p => [p[0] * eps, p[1]]) : [];
    p1.setAxes({ x: { min: 0, max: G.W * eps, label: { tr: 'Konum (elektriksel derece)', en: 'Position (electrical degrees)' } }, y: { min: -1.2, max: 1.9, label: 'B (T)' } });
    p1.draw({ series: [
      { data: pr.x.map((x, i) => [x * eps, pr.slotless[i]]), color: '#b9b9b2', width: 1.4, label: { tr: 'oluksuz', en: 'slotless' } },
      { data: pr.x.map((x, i) => [x * eps, pr.slotted[i]]), color: FG, width: 1.6, label: { tr: 'oluklu (permeans)', en: 'slotted (permeance)' } },
      { data: pr.x.map((x, i) => [x * eps, pr.fundamental[i]]), color: RED, width: 1.8, dash: [6, 4], label: { tr: 'temel bileşen', en: 'fundamental' } },
      { data: fd, color: BLUE, width: 1, label: { tr: 'sonlu fark (hava aralığı ortası)', en: 'finite difference (mid-gap)' } }
    ], marks: [{ type: 'hline', y: 0, color: '#c4c4bd' }] });
    const kn = 1e3, th = cog.theta, T = cog.T.map(v => v / kn), cur = (xr() / G.r * 180 / Math.PI), thMax = th[th.length - 1];
    p2.setAxes({ x: { min: 0, max: thMax }, y: { min: -Math.max(1, cog.peak / kn) * 1.15, max: Math.max(1, cog.peak / kn) * 1.15 } });
    p2.draw({ series: [{ data: th.map((a, i) => [a, T[i]]), color: FG, width: 1.8 }], marks: [{ type: 'vline', x: Math.min(cur, thMax), color: RED, dash: [4, 3] }, { type: 'hline', y: 0, color: '#c4c4bd' }] });
    if (!compact && arcs) {
      p3.draw({ series: [{ data: arcs.map(a => [a[0], a[1] / kn]), color: FG, width: 1.8 }],
        marks: [{ type: 'vline', x: st.arc, color: RED, dash: [4, 3] }, ...[2 / 3, 1].filter(v => v < 0.95).map(v => ({ type: 'vline', x: v, color: '#93938d', dash: [2, 3], label: { tr: '2/3', en: '2/3' } }))] });
    }
    const Bf = G.Br * G.hm / (G.hm + G.mur * G.kc * G.g);
    ro.set([
      { k: { tr: 'B_g düz tepe (Carter ile)', en: 'B_g flat top (with Carter)' }, v: num(Bf, 2) + ' T' },
      { k: { tr: 'Temel bileşen B₁', en: 'Fundamental B₁' }, v: num(pr.B1, 2) + ' T' },
      { k: { tr: 'Carter katsayısı k_c', en: 'Carter factor k_c' }, v: num(G.kc, 3) },
      { k: { tr: 'Tepe vuruntu torku', en: 'Peak cogging torque' }, v: num(cog.peak / 1e3, 0) + ' kN·m', hi: true },
      { k: { tr: 'Anma torkuna oranı', en: 'Share of rated torque' }, v: num(cog.peak / Trated * 100, 1) + ' %', hi: true },
      { k: { tr: 'Kutup çifti başına periyot', en: 'Periods per pole pair' }, v: String(cog.lcm) },
      { k: { tr: 'Oluk adımı', en: 'Slot pitch' }, v: num(G.tauS * 1e3, 1) + ' mm' },
      { k: { tr: 'Mıknatıs yayı / oluk adımı', en: 'Magnet arc / slot pitch' }, v: num(G.alpha * G.tauP / G.tauS, 2) }
    ]);
  }

  sync(); rebuild();
  onLang(() => draw());
  new ResizeObserver(() => draw()).observe(cvS);
  return { section: () => S };
}

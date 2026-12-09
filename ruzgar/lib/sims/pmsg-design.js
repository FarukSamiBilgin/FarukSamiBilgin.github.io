// S5 — the PMSG designer: sizing of the 3 MW direct-drive machine (lib/physics/pmsg.js), live.
// Plots: efficiency map (speed x torque), phasor diagram, winding layout (star of slots). Emits 'pmsg-params' for the 3-D model.
import { slideScale } from '../plot.js';
import { onLang, t, num } from '../i18n.js';
import { h, tx, controls, readout, figure, throttle } from '../ui.js';
import { bus } from '../bus.js';
import { RADIAL, designRadial, efficiencyMap, demagCheck, slotLayout, TYPICAL } from '../physics/pmsg.js';

const FONT = '"Archivo",-apple-system,"Segoe UI",Helvetica,Arial,sans-serif';
const FG = '#121212', MUTED = '#5c5c57', FAINT = '#93938d', GRID = '#e8e8e2', AXIS = '#c4c4bd', RED = '#da291c', BLUE = '#3d6a99', GOLD = '#b8892f';
const PH = { A: RED, B: BLUE, C: GOLD };

function fit(cv) {
  const dpr = Math.min(devicePixelRatio || 1, 2), k = slideScale(cv), W = cv.clientWidth / k, H = cv.clientHeight / k;
  if (!W || !H) return null;
  if (cv.width !== Math.round(W * k * dpr) || cv.height !== Math.round(H * k * dpr)) { cv.width = Math.round(W * k * dpr); cv.height = Math.round(H * k * dpr); }
  const c = cv.getContext('2d'); c.setTransform(dpr * k, 0, 0, dpr * k, 0, 0); c.clearRect(0, 0, W, H); return { c, W, H };
}
const lerp = (a, b, f) => a + (b - a) * f;
const hex = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
const RAMP = ['#f3f1ea', '#cfdbe6', '#8fb0cc', '#3d6a99', '#17324f'].map(hex);
function ramp(f) { f = Math.max(0, Math.min(1, f)) * (RAMP.length - 1); const i = Math.min(RAMP.length - 2, Math.floor(f)), u = f - i; return RAMP[i].map((v, k) => Math.round(lerp(v, RAMP[i + 1][k], u))); }

/** Marching squares on a regular grid z[j][i] (value at node), one level; calls seg(x0, y0, x1, y1) in grid units. */
function contour(z, nx, ny, level, seg) {
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = z[j][i], b = z[j][i + 1], c = z[j + 1][i + 1], d = z[j + 1][i];
    if (!isFinite(a + b + c + d)) continue;
    const idx = (a > level) | ((b > level) << 1) | ((c > level) << 2) | ((d > level) << 3);
    if (idx === 0 || idx === 15) continue;
    const e = [[i + (level - a) / (b - a), j], [i + 1, j + (level - b) / (c - b)], [i + (level - d) / (c - d), j + 1], [i, j + (level - a) / (d - a)]];
    const T = { 1: [[3, 0]], 2: [[0, 1]], 3: [[3, 1]], 4: [[1, 2]], 5: [[3, 0], [1, 2]], 6: [[0, 2]], 7: [[3, 2]], 8: [[2, 3]], 9: [[0, 2]], 10: [[0, 1], [2, 3]], 11: [[1, 2]], 12: [[1, 3]], 13: [[0, 1]], 14: [[3, 0]] }[idx];
    for (const [p, q] of T) seg(e[p][0], e[p][1], e[q][0], e[q][1]);
  }
}

export function mount(el, opts = {}) {
  const compact = opts.compact === 'true';
  const F = figure(el, {
    tr: '<b>KMSG tasarımcısı.</b> Kaydırıcılar boyutlandırmayı canlı yeniden hesaplar; 3-B model aynı parametrelerle değişir. Verim haritasındaki kesikli çizgi MPPT altında tork–devir eğrisidir (T ∝ n²). Kayıp katsayıları “tipik”tir (ölçüm değil).',
    en: '<b>PMSG designer.</b> The sliders re-run the sizing live; the 3-D model follows the same parameters. The dashed line on the efficiency map is the torque–speed path under MPPT (T ∝ n²). Loss coefficients are “typical” (not measured).'
  });
  const D0 = RADIAL, mm = v => (v * 1e3).toFixed(1);
  const defs = compact ? [
    { key: 'poles', label: { tr: 'Kutup sayısı', en: 'Poles' }, min: 48, max: 192, step: 8, value: D0.poles },
    { key: 'Dg', label: { tr: 'Hava aralığı çapı', en: 'Air-gap diameter' }, min: 3, max: 7, step: 0.1, value: D0.Dg, unit: 'm', fmt: v => v.toFixed(1) },
    { key: 'hm', label: { tr: 'Mıknatıs kalınlığı', en: 'Magnet thickness' }, min: 8, max: 25, step: 0.5, value: D0.hm * 1e3, unit: 'mm', fmt: v => v.toFixed(1) },
    { key: 'J', label: { tr: 'Akım yoğunluğu', en: 'Current density' }, min: 2, max: 6, step: 0.1, value: D0.J / 1e6, unit: 'A/mm²', fmt: v => v.toFixed(1) },
    { key: 'control', type: 'seg', label: { tr: 'Denetim', en: 'Control' }, value: 'id0', options: [{ v: 'id0', label: { tr: 'i_d = 0', en: 'i_d = 0' } }, { v: 'upf', label: { tr: 'birim güç katsayısı', en: 'unity power factor' } }] }
  ] : [
    { key: 'P', label: { tr: 'Anma gücü', en: 'Rated power' }, min: 1, max: 6, step: 0.1, value: D0.P / 1e6, unit: 'MW', fmt: v => v.toFixed(1) },
    { key: 'nRpm', label: { tr: 'Anma devri', en: 'Rated speed' }, min: 8, max: 25, step: 0.5, value: D0.nRpm, unit: 'rpm', fmt: v => v.toFixed(1) },
    { key: 'poles', label: { tr: 'Kutup sayısı', en: 'Poles' }, min: 48, max: 192, step: 8, value: D0.poles },
    { key: 'slots', label: { tr: 'Oluk sayısı', en: 'Slots' }, min: 144, max: 576, step: 12, value: D0.slots },
    { key: 'Dg', label: { tr: 'Hava aralığı çapı', en: 'Air-gap diameter' }, min: 3, max: 7, step: 0.1, value: D0.Dg, unit: 'm', fmt: v => v.toFixed(1) },
    { key: 'Lstk', label: { tr: 'Paket boyu', en: 'Stack length' }, min: 0.6, max: 2.4, step: 0.05, value: D0.Lstk, unit: 'm', fmt: v => v.toFixed(2) },
    { key: 'hm', label: { tr: 'Mıknatıs kalınlığı', en: 'Magnet thickness' }, min: 8, max: 25, step: 0.5, value: D0.hm * 1e3, unit: 'mm', fmt: v => v.toFixed(1) },
    { key: 'g', label: { tr: 'Hava aralığı', en: 'Air gap' }, min: 3, max: 10, step: 0.5, value: D0.g * 1e3, unit: 'mm', fmt: v => v.toFixed(1) },
    { key: 'arc', label: { tr: 'Mıknatıs yay oranı', en: 'Magnet arc fraction' }, min: 0.55, max: 0.95, step: 0.01, value: D0.magnetFrac, fmt: v => v.toFixed(2) },
    { key: 'J', label: { tr: 'Akım yoğunluğu', en: 'Current density' }, min: 2, max: 6, step: 0.1, value: D0.J / 1e6, unit: 'A/mm²', fmt: v => v.toFixed(1) },
    { key: 'control', type: 'seg', label: { tr: 'Denetim (çalışma noktası)', en: 'Control (operating point)' }, value: 'id0', options: [{ v: 'id0', label: { tr: 'i_d = 0', en: 'i_d = 0' } }, { v: 'upf', label: { tr: 'birim güç katsayısı', en: 'unity power factor' } }] }
  ];
  const st = controls(F.box, defs, () => schedule());
  const row = h('div', { class: 'figrow' }); F.box.append(row);
  const cvMap = h('canvas', { class: 'plot' + (compact ? ' tall' : '') }), cvPh = h('canvas', { class: 'plot' + (compact ? ' tall' : '') });
  row.append(h('div', {}, h('div', { class: 'cap-s plab', style: 'font:500 11px var(--sans);letter-spacing:.14em;text-transform:uppercase;color:var(--muted);margin:2px 0 4px' }, tx({ tr: 'Verim haritası', en: 'Efficiency map' })), cvMap),
    h('div', {}, h('div', { class: 'plab', style: 'font:500 11px var(--sans);letter-spacing:.14em;text-transform:uppercase;color:var(--muted);margin:2px 0 4px' }, tx({ tr: 'Anma noktasında fazör diyagramı', en: 'Phasor diagram at rated point' })), cvPh));
  if (compact) row.lastChild.remove();   // on a slide the efficiency map alone; the phasor diagram has its own slide
  const cvWd = compact ? null : h('canvas', { class: 'plot short', style: 'height:150px;margin-top:10px' });
  if (cvWd) F.box.append(h('div', { class: 'plab', style: 'font:500 11px var(--sans);letter-spacing:.14em;text-transform:uppercase;color:var(--muted);margin:10px 0 2px' }, tx({ tr: 'Sargı yerleşimi: yıldız oluk (üst ve alt katman) ve rotor kutupları', en: 'Winding layout: star of slots (top and bottom layer) and rotor poles' })), cvWd);
  const ro = readout(F.box);
  let D = null, map = null, hov = null;

  const par = () => ({ P: (st.P ?? D0.P / 1e6) * 1e6, nRpm: st.nRpm ?? D0.nRpm, poles: st.poles, slots: st.slots ?? Math.round(st.poles * D0.slots / D0.poles / 12) * 12, Dg: st.Dg, Lstk: st.Lstk ?? D0.Lstk,
    hm: st.hm / 1e3, g: (st.g ?? D0.g * 1e3) / 1e3, magnetFrac: st.arc ?? D0.magnetFrac, J: st.J * 1e6, control: st.control });
  function compute() {
    const p = par(); D = designRadial(p); map = efficiencyMap(D, { nx: 44, ny: 32 });
    const sl = D.slot;
    bus.emit('pmsg-params', { Dg: p.Dg, Lstk: p.Lstk, poles: p.poles, slots: p.slots, hm: p.hm, g: p.g, magnetFrac: p.magnetFrac, hs: sl.hs, hy: sl.hy, bt: sl.bt, span: D.span });
  }
  const schedule = throttle(() => { compute(); update(); });

  function update() {
    const L = D.loss, dm = demagCheck(D), kg = x => x / 1e3, bal = D.lay.balanced;
    ro.set([
      { k: { tr: 'Anma torku', en: 'Rated torque' }, v: num(D.T / 1e6, 2) + ' MN·m', hi: true },
      { k: { tr: 'Teğetsel gerilim σ', en: 'Shear stress σ' }, v: num(D.sigma / 1e3, 1) + ' kPa' },
      { k: { tr: 'Frekans', en: 'Frequency' }, v: num(D.f, 1) + ' Hz' },
      { k: { tr: 'B_g (düz tepe / temel)', en: 'B_g (flat top / fundamental)' }, v: num(D.Bflat, 2) + ' / ' + num(D.B1, 2) + ' T' },
      { k: { tr: 'Sargı faktörü k_w', en: 'Winding factor k_w' }, v: num(D.kw, 3) + (bal ? '' : '  ⚠') },
      { k: { tr: 'Faz başına sarım N', en: 'Turns per phase N' }, v: num(D.Nreq, 1) + ' → ' + D.turns.N + ' (' + D.turns.a + 'x' + D.turns.Nc + ')' },
      { k: { tr: 'Faz akımı (etkin)', en: 'Phase current (rms)' }, v: isFinite(D.Ir) ? num(D.Ir, 0) + ' A' : '–', hi: true },
      { k: { tr: 'Terminal gerilimi', en: 'Terminal voltage' }, v: isFinite(D.V) ? num(D.V * Math.sqrt(3), 0) + ' V' : '–' },
      { k: { tr: 'X_d·I/V, R_s·I/V', en: 'X_d·I/V, R_s·I/V' }, v: isFinite(D.Xpu) ? num(D.Xpu, 2) + ' / ' + num(D.Rpu, 3) : '–' },
      { k: { tr: 'Anmada verim', en: 'Efficiency at rated' }, v: isFinite(D.eta) ? num(D.eta * 100, 2) + ' %' : '–', hi: true },
      { k: { tr: 'Bakır / demir kaybı', en: 'Copper / iron loss' }, v: num(kg(L.cu), 0) + ' / ' + num(kg(L.fe), 0) + ' kW' },
      { k: { tr: 'Oluk derinliği', en: 'Slot depth' }, v: num(D.slot.hs * 1e3, 0) + ' mm' },
      { k: { tr: 'Mıknatıs kütlesi', en: 'Magnet mass' }, v: num(D.mass.magnet / 1e3, 2) + ' t', hi: true },
      { k: { tr: 'Kısa devrede B_min / diz', en: 'Short-circuit B_min / knee' }, v: num(dm.Bmin, 2) + ' / ' + num(dm.Bknee, 2) + ' T' + (dm.ok ? '' : '  ⚠') },
      ...(bal ? [] : [{ k: { tr: 'Uyarı', en: 'Warning' }, v: { tr: 'sargı dengesiz', en: 'winding unbalanced' } }]),
      ...(D.feasible ? [] : [{ k: { tr: 'Uyarı', en: 'Warning' }, v: { tr: 'birim güç katsayısı mümkün değil', en: 'unity pf infeasible' } }])
    ]);
    drawMap(); drawPhasor(); drawWinding();
  }

  /* ---------- efficiency map ---------- */
  function drawMap() {
    const f = fit(cvMap); if (!f || !map) return; const { c, W, H } = f;
    const L = 52, R = 14, T = 12, B = 40, pw = W - L - R, ph = H - T - B, nx = map.xs.length - 1, ny = map.ys.length - 1;
    const x0 = map.xs[0], x1 = map.xs[nx], y0 = map.ys[0], y1 = map.ys[ny];
    const X = v => L + (v - x0) / (x1 - x0) * pw, Y = v => T + ph - (v - y0) / (y1 - y0) * ph;
    const zmin = 0.85, zmax = Math.max(0.97, ...map.z.flat().filter(isFinite));
    const off = document.createElement('canvas'); off.width = nx + 1; off.height = ny + 1; const oc = off.getContext('2d'), im = oc.createImageData(nx + 1, ny + 1);
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const z = map.z[j][i], k = ((ny - j) * (nx + 1) + i) * 4, col = isFinite(z) ? ramp((z - zmin) / (zmax - zmin)) : [255, 255, 255]; im.data[k] = col[0]; im.data[k + 1] = col[1]; im.data[k + 2] = col[2]; im.data[k + 3] = 255; }
    oc.putImageData(im, 0, 0); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
    c.save(); c.beginPath(); c.rect(L, T, pw, ph); c.clip();
    const sx = pw / nx, sy = ph / ny; c.drawImage(off, 0, 0, nx + 1, ny + 1, L - sx / 2, T - sy / 2, pw + sx, ph + sy);
    c.lineWidth = 1; c.font = `500 10.5px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const lv of [0.90, 0.93, 0.95, 0.96, 0.97]) {
      c.strokeStyle = 'rgba(18,18,18,.55)'; c.beginPath(); let lab = null;
      contour(map.z, nx, ny, lv, (a, b, d, e) => { const px = L + a * sx, py = T + ph - b * sy, qx = L + d * sx, qy = T + ph - e * sy; c.moveTo(px, py); c.lineTo(qx, qy); if (!lab && px > L + 30 && px < L + pw - 30 && py > T + 10 && py < T + ph - 10) lab = [(px + qx) / 2, (py + qy) / 2]; });
      c.stroke(); if (lab) { const s = Math.round(lv * 100) + ''; const w = c.measureText(s).width + 4; c.fillStyle = 'rgba(255,255,255,.85)'; c.fillRect(lab[0] - w / 2, lab[1] - 7, w, 14); c.fillStyle = FG; c.fillText(s, lab[0], lab[1]); }
    }
    // MPPT path and rated point
    c.setLineDash([5, 4]); c.strokeStyle = RED; c.lineWidth = 1.6; c.beginPath();
    for (let i = 0; i <= 60; i++) { const n = x0 + (D.nRpm - x0) * i / 60, tq = (n / D.nRpm) ** 2; i ? c.lineTo(X(n), Y(tq)) : c.moveTo(X(n), Y(tq)); }
    c.stroke(); c.setLineDash([]); c.fillStyle = RED; c.beginPath(); c.arc(X(D.nRpm), Y(1), 4.5, 0, 7); c.fill();
    c.restore();
    c.strokeStyle = AXIS; c.lineWidth = 1; c.strokeRect(L + 0.5, T + 0.5, pw, ph); c.fillStyle = MUTED; c.font = `400 11.5px ${FONT}`;
    c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    for (let n = Math.ceil(x0 / 2) * 2; n <= x1; n += 2) c.fillText(num(n, 0), X(n), T + ph + 15);
    c.textAlign = 'right'; c.textBaseline = 'middle';
    for (const v of [0.2, 0.4, 0.6, 0.8, 1.0]) if (v >= y0 && v <= y1) c.fillText(Math.round(v * 100) + '', L - 6, Y(v));
    c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.font = `500 11px ${FONT}`;
    c.fillText(t({ tr: 'Devir n (dev/dk)', en: 'Speed n (rpm)' }), L + pw / 2, H - 6);
    c.save(); c.translate(12, T + ph / 2); c.rotate(-Math.PI / 2); c.fillText(t({ tr: 'Tork (anma torkunun %)', en: 'Torque (% of rated)' }), 0, 0); c.restore();
    c.textAlign = 'left'; c.fillStyle = RED; c.font = `500 11px ${FONT}`; c.fillText(t({ tr: 'MPPT yolu', en: 'MPPT path' }), L + 8, T + ph - 10);
    if (hov) { const n = x0 + (hov.x - L) / pw * (x1 - x0), q = y0 + (T + ph - hov.y) / ph * (y1 - y0);
      if (n >= x0 && n <= x1 && q >= y0 && q <= y1) { const i = Math.round((n - x0) / (x1 - x0) * nx), j = Math.round((q - y0) / (y1 - y0) * ny), z = map.z[j][i];
        const s = `${num(n, 1)} rpm · ${num(q * 100, 0)} % · η = ${isFinite(z) ? num(z * 100, 1) : '–'} %`; c.font = `500 11.5px ${FONT}`; const w = c.measureText(s).width + 12; c.fillStyle = 'rgba(255,255,255,.94)'; c.fillRect(L + pw - w - 6, T + 6, w, 20); c.strokeStyle = AXIS; c.strokeRect(L + pw - w - 5.5, T + 6.5, w - 1, 19); c.fillStyle = FG; c.textAlign = 'left'; c.fillText(s, L + pw - w, T + 17); } }
  }
  cvMap.addEventListener('pointermove', e => { const r = cvMap.getBoundingClientRect(), k = slideScale(cvMap); hov = { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k }; drawMap(); });
  cvMap.addEventListener('pointerleave', () => { hov = null; drawMap(); });

  /* ---------- phasor diagram (generator convention: V = E - R I - jX I, I flows out of the machine) ---------- */
  function drawPhasor() {
    const f = fit(cvPh); if (!f || !D || !D.ss) { if (f) { f.c.fillStyle = MUTED; f.c.font = `500 13px ${FONT}`; f.c.fillText(t({ tr: 'Bu denetim için çözüm yok (X·I > E/2).', en: 'No solution for this control (X·I > E/2).' }), 20, 40); } return; }
    const { c, W, H } = f, ss = D.ss, s2 = Math.SQRT2, wL = D.wE * D.Ld;
    const Ig = [-D.id / s2, -D.iq / s2], E = [0, ss.E], V = [ss.vd / s2, ss.vq / s2];
    const RI = [D.Rs * Ig[0], D.Rs * Ig[1]], XI = [wL * Ig[1], -wL * Ig[0]];       // -jX I
    const P1 = [E[0] - RI[0], E[1] - RI[1]];
    const kI = 0.55 * ss.E / Math.hypot(...Ig);                                    // current drawn at 0.55 E for legibility
    const pts = [[0, 0], E, V, P1, [Ig[0] * kI, Ig[1] * kI], [-0.1 * ss.E, -0.05 * ss.E]];
    const xmin = Math.min(...pts.map(p => p[0])) - 0.12 * ss.E, xmax = Math.max(...pts.map(p => p[0])) + 0.16 * ss.E, ymin = Math.min(...pts.map(p => p[1])) - 0.1 * ss.E, ymax = Math.max(...pts.map(p => p[1])) + 0.12 * ss.E;
    const sc = Math.min((W - 20) / (xmax - xmin), (H - 116) / (ymax - ymin)), ox = (W - sc * (xmax - xmin)) / 2 - xmin * sc, oy = 96 + (H - 96 + sc * (ymax - ymin)) / 2 + ymin * sc;
    const X = p => ox + p[0] * sc, Y = p => oy - p[1] * sc;
    const arrow = (a, b, col, w = 2, lab, dash) => { c.strokeStyle = col; c.fillStyle = col; c.lineWidth = w; c.setLineDash(dash || []); const ax = X(a), ay = Y(a), bx = X(b), by = Y(b), an = Math.atan2(by - ay, bx - ax); c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke(); c.setLineDash([]); if (Math.hypot(bx - ax, by - ay) > 8) { c.beginPath(); c.moveTo(bx, by); c.lineTo(bx - 9 * Math.cos(an - 0.35), by - 9 * Math.sin(an - 0.35)); c.lineTo(bx - 9 * Math.cos(an + 0.35), by - 9 * Math.sin(an + 0.35)); c.closePath(); c.fill(); }
      if (lab) { c.font = `500 12px ${FONT}`; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(lab, bx + 7, by - 1); } };
    // axes d (right) and q (up)
    c.strokeStyle = GRID; c.lineWidth = 1; c.beginPath(); c.moveTo(X([xmin, 0])-0, Y([0, 0])); c.lineTo(X([xmax, 0]), Y([0, 0])); c.moveTo(X([0, 0]), Y([0, ymin])); c.lineTo(X([0, 0]), Y([0, ymax])); c.stroke();
    c.fillStyle = FAINT; c.font = `500 11px ${FONT}`; c.textAlign = 'right'; c.textBaseline = 'alphabetic'; c.fillText('d', X([xmax, 0]) - 4, Y([0, 0]) - 5); c.textAlign = 'left'; c.fillText('q', X([0, 0]) + 6, Y([0, ymax]) + 10);
    arrow([0, 0], E, RED, 2.4, 'E');
    arrow(E, P1, BLUE, 1.6, null, [4, 3]); arrow(P1, V, GOLD, 2, null);
    arrow([0, 0], V, FG, 2.6, 'V');
    arrow([0, 0], [Ig[0] * kI, Ig[1] * kI], BLUE, 2.2, 'I');
    c.fillStyle = MUTED; c.font = `400 11.5px ${FONT}`; c.textAlign = 'left'; c.textBaseline = 'middle';
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const mq = mid(P1, V); c.fillStyle = GOLD; c.fillText('jX I', X(mq) + 6, Y(mq) + 8);
    const mr = mid(E, P1); c.fillStyle = BLUE; if (Math.hypot(RI[0] * sc, RI[1] * sc) > 7) c.fillText('R I', X(mr) - 24, Y(mr));
    c.fillStyle = FG; c.font = `400 12px ${FONT}`; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    const dl = Math.round(ss.delta * 180 / Math.PI * 10) / 10, phi = Math.acos(Math.max(-1, Math.min(1, ss.cosphi))) * 180 / Math.PI;
    const lines = [`E = ${num(ss.E, 0)} V  (${t({ tr: 'faz, etkin', en: 'phase, rms' })})`, `V = ${num(ss.V, 0)} V  →  V_LL = ${num(ss.V * Math.sqrt(3), 0)} V`, `I = ${num(D.Ir, 0)} A  (${t({ tr: 'çizimde ölçekli', en: 'scaled in drawing' })})`, `δ = ${num(dl, 1)}°   cos φ = ${num(ss.cosphi, 3)}`,
      `Q = ${num(ss.Q / 1e6, 2)} Mvar  (${ss.Q < 0 ? t({ tr: 'makine çeker', en: 'machine absorbs' }) : t({ tr: 'makine verir', en: 'machine delivers' })})`];
    lines.forEach((s, i) => c.fillText(s, 10, 18 + i * 16));
  }

  /* ---------- winding layout ---------- */
  function drawWinding() {
    if (!cvWd) return; const f = fit(cvWd); if (!f) return; const { c, W } = f, lay = D.lay, Q = lay.Q, n = Math.min(Q, 36);
    const L = 8, pw = W - 16, sw = pw / n, yPole = 8, yTop = 52, yBot = 80, hh = 24;
    // rotor poles above the slots: pole pitch in slot units = Q / poles
    const pp = Q / D.poles;
    c.font = `500 11px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let k = 0; k * pp < n + 1e-9; k++) { const x0 = L + k * pp * sw, w = Math.min(pp * sw, L + pw - x0); if (w <= 1) break; const mw = w * D.magnetFrac, mx = x0 + (w - mw) / 2;
      c.fillStyle = k % 2 ? 'rgba(61,106,153,.28)' : 'rgba(218,41,28,.22)'; c.strokeStyle = k % 2 ? BLUE : RED; c.lineWidth = 1; c.fillRect(mx, yPole, mw, 22); c.strokeRect(mx + .5, yPole + .5, mw - 1, 21); if (mw > 14) { c.fillStyle = FG; c.fillText(k % 2 ? 'S' : 'N', mx + mw / 2, yPole + 11); } }
    const cell = (i, y, o) => { const x = L + i * sw, col = PH[o.ph]; c.lineWidth = 1.2; c.strokeStyle = col; c.fillStyle = o.s > 0 ? col : col + '33'; c.fillRect(x + 1, y, sw - 2, hh); c.strokeRect(x + 1.5, y + .5, sw - 3, hh - 1); if (sw > 13) { c.fillStyle = o.s > 0 ? '#fff' : col; c.fillText(o.ph + (o.s > 0 ? '+' : '−'), x + sw / 2, y + hh / 2); } };
    for (let i = 0; i < n; i++) { cell(i, yTop, lay.top[i]); cell(i, yBot, lay.bot[i]); }
    c.fillStyle = MUTED; c.font = `400 11px ${FONT}`; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    c.fillText(t({ tr: 'üst katman', en: 'top layer' }), L, yTop - 4); c.fillText(t({ tr: 'alt katman (bobin açıklığı ' + D.span + ' oluk)', en: 'bottom layer (coil span ' + D.span + ' slots)' }), L + 80, yBot + hh + 14);
    c.textAlign = 'right'; c.fillText(t({ tr: `ilk ${n} oluk / ${Q}; q = ${num(Q / (3 * D.poles), 2)}; kw = ${num(D.kw, 3)}`, en: `first ${n} of ${Q} slots; q = ${num(Q / (3 * D.poles), 2)}; kw = ${num(D.kw, 3)}` }), L + pw, yTop - 4);
  }

  compute(); update();
  onLang(() => update());
  new ResizeObserver(() => { drawMap(); drawPhasor(); drawWinding(); }).observe(cvMap);
  return { design: () => D };
}

// S8 — space-vector modulation of the two-level converter: hexagon with the reference vector, dwell times, seven-segment
// switching pattern over one period, phase and line voltage waveforms, comparison with sine-triangle PWM.
// Physics: lib/physics/svpwm.js. Converter data from DESIGN.conv (V_dc = 1100 V, f_sw = 2.5 kHz, L_f1 = 0.1 mH).
import { Plot, slideScale } from '../plot.js';
import { h, controls, readout, figure, throttle } from '../ui.js';
import { num, t, onLang } from '../i18n.js';
import { DESIGN } from '../design.js';
import * as S from '../physics/svpwm.js';

const FG = '#121212', MUTED = '#5c5c57', FAINT = '#93938d', AXIS = '#c4c4bd', RED = '#da291c', BLUE = '#3d6a99', GOLD = '#b8892f';
const FONT = '"Archivo",-apple-system,"Segoe UI",Helvetica,Arial,sans-serif';

function fit(cv) {
  const dpr = Math.min(devicePixelRatio || 1, 2), k = slideScale(cv), W = cv.clientWidth / k, H = cv.clientHeight / k;
  if (cv.width !== Math.round(W * k * dpr) || cv.height !== Math.round(H * k * dpr)) { cv.width = Math.round(W * k * dpr); cv.height = Math.round(H * k * dpr); }
  const c = cv.getContext('2d'); c.setTransform(dpr * k, 0, 0, dpr * k, 0, 0); c.clearRect(0, 0, W, H); return { c, W, H };
}

export function mount(el, opts = {}) {
  const compact = opts.compact === 'true' || opts.compact === true;
  const Vdc = DESIGN.conv.Vdc, fsw = DESIGN.conv.fsw, Ts = 1 / fsw, L1 = DESIGN.conv.Lf1;
  const F = figure(el, {
    tr: '<b>Uzay vektörü PWM.</b> Referans vektör altıgenin içinde iki komşu etkin vektör ve sıfır vektörlerle ortalama olarak üretilir; süreler T1, T2, T0 aşağıdaki çubuklardadır, anahtarlama dizisi tek bir leg değiştirecek biçimde 7 parçalıdır. Doğrusal sınır: SPWM için m = 1, SVPWM için m = 2/√3 = 1,155.',
    en: '<b>Space-vector PWM.</b> The reference vector is produced on average by the two adjacent active vectors and the zero vectors; the dwell times T1, T2, T0 are the bars below, and the 7-segment sequence changes one leg at a time. Linear limit: m = 1 for sine PWM, m = 2/√3 = 1.155 for SVPWM.'
  });
  let anim = !compact, angle = 25, last = 0, visible = true, raf = 0;
  const st = controls(F.box, [
    { key: 'm', label: { tr: 'Modülasyon indeksi m = V̂ / (V_dc/2)', en: 'Modulation index m = V̂ / (V_dc/2)' }, min: 0, max: 1.25, step: 0.005, value: 0.9, fmt: v => num(v, 3) },
    { key: 'ang', label: { tr: 'Referans vektör açısı', en: 'Reference vector angle' }, min: 0, max: 360, step: 0.5, value: angle, unit: '°', fmt: v => num(v, 1) },
    ...(compact ? [] : [{ key: 'N', type: 'seg', label: { tr: 'Anahtarlama / temel dalga oranı (şekil için)', en: 'Switching / fundamental ratio (for the plot)' }, value: 18, options: [12, 18, 30].map(v => ({ v, label: String(v) })) },
      { key: 'mode', type: 'seg', label: { tr: 'Dalga şekli yöntemi', en: 'Waveform method' }, value: 'svpwm', options: [{ v: 'svpwm', label: { tr: 'SVPWM', en: 'SVPWM' } }, { v: 'spwm', label: { tr: 'Sinüs–üçgen PWM', en: 'Sine–triangle PWM' } }] }]),
    { key: 'anim', type: 'check', label: { tr: 'Vektörü döndür', en: 'Rotate the vector' }, value: anim }
  ], (s, key) => { if (key === 'anim') { anim = s.anim; loop(); } if (key === 'ang') angle = s.ang; draw(); });

  const row = h('div', { class: 'figrow' }); F.box.append(row);
  const hex = h('canvas', { class: 'plot tall' }); row.append(hex);
  const col = h('div'); const bars = h('canvas', { class: 'plot', style: 'height:130px' }), pat = h('canvas', { class: 'plot', style: 'height:230px' }); col.append(bars, pat); row.append(col);
  let Pv, Pl;
  if (!compact) {
    const row2 = h('div', { class: 'figrow' }); F.box.append(row2);
    const mk = lab => { const c = h('canvas', { class: 'plot short' }); row2.append(c); return new Plot(c, { x: { min: 0, max: 360, label: { tr: 'Elektriksel açı (°)', en: 'Electrical angle (°)' } }, y: { label: lab }, padB: 38, legend: true }); };
    Pv = mk({ tr: 'Faz gerilimi v_an (V)', en: 'Phase voltage v_an (V)' }); Pl = mk({ tr: 'Hat gerilimi v_ab (V)', en: 'Line voltage v_ab (V)' });
  }
  const ro = readout(F.box);

  const vecs = [1, 2, 3, 4, 5, 6].map(k => S.stateVector(k, Vdc));
  function drawHex(d, ref) {
    const { c, W, H } = fit(hex), cx = W / 2, cy = H / 2, R = 0.40 * Math.min(W, H), sc = R / (2 / 3 * Vdc);
    const P = (x, y) => [cx + x * sc, cy - y * sc];
    c.font = `500 12px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    // current sector
    const a0 = (d.sector - 1) * Math.PI / 3, v0 = vecs[d.sector - 1], v1 = vecs[d.sector % 6];
    c.fillStyle = 'rgba(218,41,28,.07)'; c.beginPath(); c.moveTo(cx, cy); c.lineTo(...P(...v0)); c.lineTo(...P(...v1)); c.closePath(); c.fill();
    // hexagon and spokes
    c.strokeStyle = AXIS; c.lineWidth = 1.2; c.beginPath(); vecs.forEach((v, i) => { const p = P(...v); i ? c.lineTo(...p) : c.moveTo(...p); }); c.closePath(); c.stroke();
    c.strokeStyle = '#e8e8e2'; vecs.forEach(v => { c.beginPath(); c.moveTo(cx, cy); c.lineTo(...P(...v)); c.stroke(); });
    // limit circles
    c.setLineDash([4, 4]); c.strokeStyle = BLUE; c.beginPath(); c.arc(cx, cy, Vdc / Math.sqrt(3) * sc, 0, 7); c.stroke();
    c.strokeStyle = FAINT; c.beginPath(); c.arc(cx, cy, Vdc / 2 * sc, 0, 7); c.stroke(); c.setLineDash([]);
    c.textAlign = 'left'; c.font = `400 11.5px ${FONT}`;
    [[BLUE, { tr: 'SVPWM sınırı V_dc/√3', en: 'SVPWM limit V_dc/√3' }], [FAINT, { tr: 'sinüs PWM sınırı V_dc/2', en: 'sine-PWM limit V_dc/2' }]].forEach(([col, lab], i) => {
      c.strokeStyle = col; c.lineWidth = 1.4; c.setLineDash([4, 4]); c.beginPath(); c.moveTo(10, 14 + i * 16); c.lineTo(30, 14 + i * 16); c.stroke(); c.setLineDash([]); c.fillStyle = MUTED; c.fillText(t(lab), 36, 14 + i * 16); });
    c.font = `500 12px ${FONT}`;
    // vector labels
    c.textAlign = 'center'; c.fillStyle = FG; const lab = ['100', '110', '010', '011', '001', '101'];
    vecs.forEach((v, i) => { const p = P(v[0] * 1.17, v[1] * 1.17); c.fillText(`V${i + 1}`, p[0], p[1] - 7); c.fillStyle = MUTED; c.font = `400 11px ${FONT}`; c.fillText(lab[i], p[0], p[1] + 7); c.fillStyle = FG; c.font = `500 12px ${FONT}`; });
    c.fillStyle = MUTED; c.fillText('V0 / V7', cx, cy + 14);
    for (let i = 0; i < 6; i++) { const a = (i + 0.5) * Math.PI / 3, p = P(Math.cos(a) * 0.30 * Vdc, Math.sin(a) * 0.30 * Vdc); c.fillStyle = i + 1 === d.sector ? RED : FAINT; c.fillText(String(i + 1), p[0], p[1]); }
    // decomposition T1 V_n + T2 V_{n+1}
    const u1 = [v0[0] * d.T1 / Ts, v0[1] * d.T1 / Ts], u2 = [v1[0] * d.T2 / Ts, v1[1] * d.T2 / Ts];
    c.lineWidth = 2; c.strokeStyle = BLUE; c.beginPath(); c.moveTo(cx, cy); c.lineTo(...P(...u1)); c.stroke();
    c.strokeStyle = GOLD; c.beginPath(); c.moveTo(...P(...u1)); c.lineTo(...P(u1[0] + u2[0], u1[1] + u2[1])); c.stroke();
    // reference vector (requested) and effective vector
    const eff = [u1[0] + u2[0], u1[1] + u2[1]];
    if (d.over) { c.strokeStyle = FAINT; c.setLineDash([3, 3]); c.beginPath(); c.moveTo(cx, cy); c.lineTo(...P(...ref)); c.stroke(); c.setLineDash([]); }
    c.strokeStyle = RED; c.fillStyle = RED; c.lineWidth = 2.4; const e = P(...eff), ang = Math.atan2(cy - e[1], e[0] - cx);
    c.beginPath(); c.moveTo(cx, cy); c.lineTo(...e); c.stroke(); c.beginPath(); c.moveTo(...e); c.lineTo(e[0] - 10 * Math.cos(-ang - 0.35), e[1] - 10 * Math.sin(-ang - 0.35)); c.lineTo(e[0] - 10 * Math.cos(-ang + 0.35), e[1] - 10 * Math.sin(-ang + 0.35)); c.closePath(); c.fill();
    c.textAlign = 'left'; c.fillStyle = RED; c.fillText('V_ref', e[0] + 8, e[1] - 8); void a0;
  }
  function drawBars(d) {
    const { c, W, H } = fit(bars), x0 = 120, w = W - x0 - 90, items = [['T1 (V' + d.sector + ')', d.T1, BLUE], ['T2 (V' + (d.sector % 6 + 1) + ')', d.T2, GOLD], ['T0 (V0, V7)', d.T0, FAINT]];
    c.font = `500 12px ${FONT}`; c.textBaseline = 'middle';
    items.forEach(([n, v, col], i) => { const y = 14 + i * 36; c.fillStyle = FG; c.textAlign = 'left'; c.fillText(n, 8, y + 10); c.fillStyle = '#f1f1ec'; c.fillRect(x0, y, w, 20); c.fillStyle = col; c.fillRect(x0, y, w * Math.max(0, v) / Ts, 20);
      c.fillStyle = FG; c.textAlign = 'left'; c.fillText(`${num(100 * v / Ts, 1)} %  ·  ${num(v * 1e6, 0)} µs`, x0 + w + 6, y + 10); });
  }
  function drawPat(d) {
    const { c, W, H } = fit(pat), seq = S.sequence7(d), L = 40, w = W - L - 12, top = 26, rh = 46; let acc = 0;
    c.font = `500 12px ${FONT}`; c.textBaseline = 'middle'; c.fillStyle = MUTED; c.textAlign = 'left';
    c.fillText(t({ tr: 'Bir anahtarlama periyodu T_s = ' + num(Ts * 1e6, 0) + ' µs, 7 parça', en: 'One switching period T_s = ' + num(Ts * 1e6, 0) + ' µs, 7 segments' }), 8, 10);
    ['S_a', 'S_b', 'S_c'].forEach((n, j) => { c.fillStyle = FG; c.textAlign = 'right'; c.fillText(n, L - 8, top + j * rh + rh / 2 - 6); });
    c.lineWidth = 2; const xs = [];
    seq.forEach(s => { xs.push([acc, acc + s.t / Ts, s.k]); acc += s.t / Ts; });
    for (let j = 0; j < 3; j++) {
      const y1 = top + j * rh + 6, y0 = top + j * rh + rh - 18; c.strokeStyle = [BLUE, GOLD, '#5b8a5a'][j]; c.beginPath();
      xs.forEach(([a, b, k], i) => { const y = S.STATES[k][j] ? y1 : y0, xa = L + a * w, xb = L + b * w; if (i === 0) c.moveTo(xa, y); else c.lineTo(xa, y); c.lineTo(xb, y); }); c.stroke();
    }
    c.strokeStyle = '#e8e8e2'; c.lineWidth = 1; c.fillStyle = MUTED; c.textAlign = 'center'; c.font = `400 11px ${FONT}`;
    xs.forEach(([a, b, k]) => { c.beginPath(); c.moveTo(L + a * w, top); c.lineTo(L + a * w, top + 3 * rh - 8); c.stroke(); if (b - a > 0.015) c.fillText(S.STATES[k].join(''), L + (a + b) / 2 * w, top + 3 * rh + 4); });
    c.beginPath(); c.moveTo(L + w, top); c.lineTo(L + w, top + 3 * rh - 8); c.stroke();
    c.fillStyle = FG; c.fillText(t({ tr: 'vektör: V0 – V' + seq[1].k + ' – V' + seq[2].k + ' – V7 – V' + seq[4].k + ' – V' + seq[5].k + ' – V0', en: 'vectors: V0 – V' + seq[1].k + ' – V' + seq[2].k + ' – V7 – V' + seq[4].k + ' – V' + seq[5].k + ' – V0' }), L + w / 2, top + 3 * rh + 22);
  }
  function drawWave(angRad) {
    if (!Pv) return; const m = st.m, mode = st.mode, w = S.waveforms(m, Vdc, st.N, mode, 16), deg = a => a * 180 / Math.PI;
    const mm = mode === 'spwm' ? Math.min(m, 1) : m, V = mm * Vdc / 2;
    const refA = Array.from({ length: 361 }, (_, i) => [i, V * Math.cos(i * Math.PI / 180)]), refL = Array.from({ length: 361 }, (_, i) => [i, Math.sqrt(3) * V * Math.cos((i + 30) * Math.PI / 180)]);
    const mark = [{ type: 'vline', x: deg(angRad), color: RED, dash: [3, 3] }];
    Pv.draw({ series: [{ data: w.van.map(p => [deg(p[0]), p[1]]), color: '#93938d', width: 1, label: { tr: 'anahtarlamalı v_an', en: 'switched v_an' } }, { data: refA, color: RED, width: 2, label: { tr: 'referans (temel)', en: 'reference (fundamental)' } },
      { data: w.pole.map(p => [deg(p[0]), p[1]]), color: BLUE, width: 1.6, label: { tr: 'kutup ort. (sıfır bileşenli)', en: 'pole average (zero seq.)' } }], marks: mark });
    Pl.draw({ series: [{ data: w.vab.map(p => [deg(p[0]), p[1]]), color: '#93938d', width: 1, label: { tr: 'anahtarlamalı v_ab', en: 'switched v_ab' } }, { data: refL, color: RED, width: 2, label: { tr: 'referans (temel)', en: 'reference (fundamental)' } }], marks: mark });
  }
  function draw() {
    const m = st.m, th = angle * Math.PI / 180, V = m * Vdc / 2, ref = [V * Math.cos(th), V * Math.sin(th)], d = S.dwell(...ref, Vdc, Ts);
    drawHex(d, ref); drawBars(d); drawPat(d); drawWave(th);
    const du = S.dutiesOf(S.sequence7(d)), vll = m * Vdc * Math.sqrt(3) / (2 * Math.SQRT2), rip = S.rippleSegments(d, Vdc, Ts, L1, ...ref);
    ro.set([{ k: { tr: 'Sektör', en: 'Sector' }, v: String(d.sector), hi: true }, { k: 'T1 / T2 / T0', v: `${num(d.T1 * 1e6, 0)} / ${num(d.T2 * 1e6, 0)} / ${num(d.T0 * 1e6, 0)} µs` }, { k: { tr: 'Görev oranları a, b, c', en: 'Duty ratios a, b, c' }, v: du.map(x => num(x, 2)).join(' · ') },
      { k: { tr: 'Hat gerilimi (rms, temel)', en: 'Line voltage (rms, fundamental)' }, v: num(Math.min(m, S.M_MAX_SVPWM) * Vdc * Math.sqrt(3) / (2 * Math.SQRT2), 0) + ' V' },
      { k: { tr: 'Azami (SVPWM / SPWM)', en: 'Maximum (SVPWM / SPWM)' }, v: `${num(Vdc / Math.SQRT2, 0)} / ${num(Vdc * Math.sqrt(3) / (2 * Math.SQRT2), 0)} V` },
      { k: { tr: 'Akım dalgalanması (tepeden tepeye, L = 0,1 mH)', en: 'Current ripple (pp, L = 0.1 mH)' }, v: num(rip, 0) + ' A' },
      { k: { tr: 'Durum', en: 'State' }, v: d.over ? { tr: 'aşırı modülasyon (altıgen kenarı)', en: 'overmodulation (hexagon edge)' } : m > 1 ? { tr: 'SPWM doğrusal sınırın üstü', en: 'above the sine-PWM linear limit' } : { tr: 'doğrusal bölge', en: 'linear range' } }]);
    void vll;
  }
  const redraw = throttle(draw);
  function frame(ts) { raf = 0; if (!anim || !visible) return; const dt = last ? Math.min(0.1, (ts - last) / 1000) : 0; last = ts; angle = (angle + 50 * dt) % 360; st.$set({ ang: angle }, false); redraw(); raf = requestAnimationFrame(frame); }
  function loop() { if (!raf && anim && visible) { last = 0; raf = requestAnimationFrame(frame); } }
  new IntersectionObserver(es => { visible = es[0].isIntersecting; loop(); }).observe(el);
  new ResizeObserver(redraw).observe(hex); onLang(redraw);
  draw();
  return {};
}

// Uygulama bölümü, ikinci kısım: makalenin (pmsg-wind-plant/makale) KMSG kısmi yük verimi, 720 saatlik gerilim haritası,
// anahtarlama maliyeti ödünleşimi ve örnek pencerede QUBO matrisi + QAOA ölçüm dağılımı. Veri: vq-data.js (sunum_veri.py).
// QAOA durum vektörü burada, tarayıcıda hesaplanır (makale/hesap/qaoa.py ile aynı kural: C~ = (C − ort)/std, e^{−iγC~}, e^{−iβΣX}).
import { Plot, slideScale } from '../plot.js';
import { controls, readout, figure, h } from '../ui.js';
import { VQ } from './vq-data.js';

const FG = '#121212', MU = '#5c5c57', FA = '#93938d', LN = '#c4c4bd', RED = '#da291c', BLUE = '#3d6a99', GOLD = '#b8892f', GREEN = '#5b8a5a', PAPER = '#f4f4f0';
const f = (v, d = 2) => (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d).replace('.', ',').replace('-', '−');
const AD = { yok: 'banka yok', sabit: 'en iyi sabit kademe', role: 'gerilim rölesi', qubo4: 'QUBO (4 sa pencere)', dp: 'kesin optimum (DP)' };
const hex = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
const mix = (a, b, t) => { const A = hex(a), B = hex(b); return `rgb(${A.map((x, i) => Math.round(x + (B[i] - x) * t)).join(',')})`; };
const fnt = (kk, s, wt = 400) => `${wt} ${s * kk}px "Archivo",Helvetica,Arial,sans-serif`;
function fit(cv) {
  const dpr = Math.min(devicePixelRatio || 1, 2), w = cv.clientWidth, hh = cv.clientHeight; if (!w || !hh) return null;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(hh * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(hh * dpr); }
  const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, hh);
  return { c, w, hh, kk: slideScale(cv) };
}

/* =============================================================================
   Eksenel KMSG: güç eğrisi boyunca kayıplar ve verim; sabit 0,88 varsayımı ile değişken verim
   Kayıplar anma noktasından ölçeklenir: bakır ~ tork², tel içi girdap ~ hız², ek ~ güç, mekanik ~ hız.
   ============================================================================= */
export function verimHesap() {
  const K = VQ.kmsg, L = K.loss, nr = K.nRpm, Pr = K.P, om = n => n * 2 * Math.PI / 60, Tr = Pr / om(nr);
  return K.v.map((v, i) => {
    const P = K.Pe[i], n = K.rpm[i], T = P / om(n);
    const cu = L.cu * (T / Tr) ** 2, ed = L.eddy * (n / nr) ** 2, st = L.stray * P / Pr, me = L.mech * n / nr, tot = cu + ed + st + me;
    return { v, P, n, T, cu, ed, st, me, tot, eta: P / (P + tot), Pd: K.Pd[i], etaT: K.etaT[i] };
  });
}
export function verim(el) {
  const K = VQ.kmsg, rows = verimHesap(), v0 = rows[0].v, v1 = rows[rows.length - 1].v;
  const F = figure(el);
  const st = controls(F.box, [{ key: 'v', label: 'Rüzgâr hızı', min: v0, max: v1, step: 0.25, value: 12, unit: 'm/s', fmt: v => f(v, 2) }], () => draw());
  const cv = F.canvas(), cv2 = F.canvas(), ro = readout(F.box);
  cv.style.setProperty('--np', 2); cv2.style.setProperty('--np', 2);
  const p1 = new Plot(cv, { x: { min: 0, max: 23, label: 'rüzgâr hızı (m/s)' }, y: { min: 0, max: 14, label: 'KMSG kaybı (kW)' } });
  const p2 = new Plot(cv2, { x: { min: 0, max: 23, label: 'rüzgâr hızı (m/s)' }, y: { min: 70, max: 100, label: 'verim (%)' }, legendPos: 'right' });
  const kum = sel => rows.map(r => [r.v, sel(r) / 1000]);
  function draw() {
    const r = rows.reduce((a, b) => Math.abs(b.v - st.v) < Math.abs(a.v - st.v) ? b : a);
    p1.draw({ series: [
      { data: kum(r_ => r_.cu + r_.ed + r_.st + r_.me), color: FA, width: 1, fill: true, fillColor: '#d9d9d3', label: 'mekanik' },
      { data: kum(r_ => r_.cu + r_.ed + r_.st), color: GOLD, width: 1, fill: true, fillColor: '#e7d3a8', label: 'ek kayıp' },
      { data: kum(r_ => r_.cu + r_.ed), color: BLUE, width: 1, fill: true, fillColor: '#a9bfd6', label: 'tel içi girdap' },
      { data: kum(r_ => r_.cu), color: RED, width: 1.4, fill: true, fillColor: '#f0b3ad', label: 'bakır' }],
      marks: [{ type: 'vline', x: 12, color: LN, dash: [3, 3], label: 'anma 12 m/s', dyl: 2 }, { type: 'vline', x: r.v, color: FG, width: 1.6 }] });
    p2.draw({ series: [
      { data: rows.map(x => [x.v, x.eta * 100]), color: BLUE, width: 2.2, label: 'generatör' },
      { data: rows.map(x => [x.v, x.etaT * 100]), color: RED, width: 2.2, label: `generatör × dönüştürücü ${f(K.eta_c, 2)}` }],
      marks: [{ type: 'hline', y: 88, color: FA, dash: [5, 4], label: 'varsayım: toplam 0,88' }, { type: 'vline', x: r.v, color: FG, width: 1.6 }, { type: 'point', x: r.v, y: r.eta * 100, r: 5, color: BLUE }, { type: 'point', x: r.v, y: r.etaT * 100, r: 5, color: RED }] });
    ro.set([{ k: 'Devir', v: f(r.n, 1) + ' dev/dk' }, { k: 'Tork', v: f(r.T / 1000, 2) + ' kN·m' }, { k: 'Bakır kaybı', v: f(r.cu / 1000, 2) + ' kW', hi: true },
      { k: 'Generatör verimi', v: '%' + f(r.eta * 100, 1), hi: true },
      { k: 'Şebeke gücü: 0,88 / değişken', v: `${f(r.P / 1000, 1)} / ${f(r.Pd / 1000, 1)} kW`, hi: true }, { k: 'Toplam verim (değişken)', v: f(r.etaT, 3) }]);
  }
  draw();
}

/* =============================================================================
   30 gün × 24 saat bara gerilimi (tam AC): ısı haritası ve süre eğrisi
   ============================================================================= */
export function harita(el) {
  const HM = VQ.harita, KS = ['yok', 'sabit', 'role', 'qubo4', 'dp'], ND = HM.yok.length;
  const F = figure(el);
  const st = controls(F.box, [{ key: 's', type: 'seg', label: 'Strateji', options: KS.map(v => ({ v, label: AD[v] })), value: 'yok' }], () => { draw(); dur(); });
  const cv = F.canvas(), cv2 = F.canvas(), ro = readout(F.box);
  cv.style.setProperty('--np', 1.6); cv2.style.setProperty('--np', 2.1);
  const p2 = new Plot(cv2, { x: { min: 0, max: 100, label: 'saatlerin yüzdesi (%) · kalın: seçilen, kesikli: banka yok, ince: diğerleri' }, y: { min: 0.92, max: 1.08, label: 'V (pu)' }, legend: false });
  const renk = V => V < 1 ? mix(PAPER, BLUE, Math.min(1, (1 - V) / 0.07)) : mix(PAPER, RED, Math.min(1, (V - 1) / 0.07));
  let geo = null, hov = null;
  cv.addEventListener('pointermove', e => {
    if (!geo) return; const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    const t = Math.floor((x - geo.x0) / geo.cw), d = ND - 1 - Math.floor((y - geo.y0) / geo.ch);
    const nh = t >= 0 && t < 24 && d >= 0 && d < ND ? [d, t] : null; if (String(nh) !== String(hov)) { hov = nh; draw(); }
  });
  cv.addEventListener('pointerleave', () => { hov = null; draw(); });
  function draw() {
    const g = fit(cv); if (!g) return; const { c, w, hh, kk } = g, M = HM[st.s];
    const x0 = 34 * kk, y0 = 24 * kk, cbw = 64 * kk, cw = (w - x0 - cbw) / 24, ch = (hh - y0 - 30 * kk) / ND;
    geo = { x0, y0, cw, ch };
    for (let d = 0; d < ND; d++) for (let t = 0; t < 24; t++) {
      const V = M[d][t], X = x0 + t * cw, Y = y0 + (ND - 1 - d) * ch;
      c.fillStyle = renk(V); c.fillRect(X, Y, cw + 0.5, ch + 0.5);
      if (V < 0.95 || V > 1.05) { c.strokeStyle = FG; c.lineWidth = 1.1; const m = Math.min(cw, ch) * 0.28; c.beginPath(); c.moveTo(X + cw / 2 - m, Y + ch / 2 - m); c.lineTo(X + cw / 2 + m, Y + ch / 2 + m); c.moveTo(X + cw / 2 + m, Y + ch / 2 - m); c.lineTo(X + cw / 2 - m, Y + ch / 2 + m); c.stroke(); }
    }
    c.fillStyle = MU; c.font = fnt(kk, 10.5); c.textAlign = 'center'; c.textBaseline = 'top';
    for (let t = 0; t <= 24; t += 6) c.fillText(String(t), x0 + t * cw, y0 + ND * ch + 5 * kk);
    c.fillText('saat', x0 + 12 * cw, y0 + ND * ch + 17 * kk);
    c.textAlign = 'right'; c.textBaseline = 'middle';
    for (let d = 0; d < ND; d += 5) c.fillText(String(d + 1), x0 - 6 * kk, y0 + (ND - 1 - d + 0.5) * ch);
    c.save(); c.translate(10 * kk, y0 + ND * ch / 2); c.rotate(-Math.PI / 2); c.textAlign = 'center'; c.fillText('örnek gün', 0, 0); c.restore();
    // renk ölçeği
    const bx = w - cbw + 14 * kk, bw = 12 * kk, by0 = y0, bh = ND * ch;
    for (let i = 0; i < 100; i++) { const V = 1.07 - 0.14 * i / 99; c.fillStyle = renk(V); c.fillRect(bx, by0 + bh * i / 100, bw, bh / 100 + 1); }
    c.textAlign = 'left'; c.fillStyle = MU; c.font = fnt(kk, 10);
    for (const V of [1.06, 1.03, 1, 0.97, 0.94]) { const y = by0 + bh * (1.07 - V) / 0.14; c.fillText(f(V, 2), bx + bw + 4 * kk, y); }
    c.fillText('pu', bx, y0 - 10 * kk);
    // başlık ve fareyle okunan hücre
    c.textBaseline = 'alphabetic'; c.textAlign = 'left'; c.font = fnt(kk, 11.5, 600); c.fillStyle = FG;
    c.fillText(AD[st.s] + '  ·  ×: 0,95–1,05 pu bandı dışı', x0, y0 - 9 * kk);
    if (hov) {
      const [d, t] = hov, V = M[d][t]; c.strokeStyle = FG; c.lineWidth = 2; c.strokeRect(x0 + t * cw, y0 + (ND - 1 - d) * ch, cw, ch);
      c.textAlign = 'right'; c.font = fnt(kk, 11.5, 600); c.fillText(`gün ${d + 1}, ${t}:00–${t + 1}:00 → ${f(V, 3)} pu`, w - cbw, y0 - 9 * kk);
    }
    const all = M.flat(), out = all.filter(V => V < 0.95 || V > 1.05).length, dar = all.filter(V => V >= 0.98 && V <= 1.02).length / all.length;
    const aksam = M.reduce((s, row) => s + row.slice(17, 21).filter(V => V < 0.95 || V > 1.05).length, 0);
    ro.set([{ k: `Bant dışı (17–21 arası)`, v: `${out} saat (${aksam})`, hi: true }, { k: '0,98–1,02 pu aralığında', v: '%' + f(dar * 100, 1), hi: true },
      { k: 'En düşük / en yüksek V', v: `${f(Math.min(...all), 3)} / ${f(Math.max(...all), 3)}` }]);
  }
  const egri = k => { const s = HM[k].flat().sort((a, b) => b - a), N = s.length; return s.map((V, i) => [100 * (i + 0.5) / N, V]); };
  function dur() {
    const others = KS.filter(k => k !== st.s && k !== 'yok').map(k => ({ data: egri(k), color: LN, width: 1.1 }));
    const ser = [...others];
    if (st.s !== 'yok') ser.push({ data: egri('yok'), color: FA, width: 1.4, dash: [5, 4], label: 'banka yok' });
    ser.push({ data: egri(st.s), color: st.s === 'yok' ? FA : FG, width: 2.6, label: AD[st.s] });
    p2.draw({ series: ser, marks: [{ type: 'hband', y0: 0.95, y1: 1.05, color: 'rgba(91,138,90,.08)' }, { type: 'hline', y: 1.05, color: LN }, { type: 'hline', y: 0.95, color: LN }] });
  }
  new ResizeObserver(() => draw()).observe(cv);
  draw(); dur();
}

/* =============================================================================
   Anahtarlama maliyeti c_sw: günlük anahtarlama ile gerilim cezası arasındaki ödünleşim (30 günün DP optimumu)
   ============================================================================= */
export function pareto(el) {
  const PA = VQ.pareto;
  const F = figure(el);
  const st = controls(F.box, [{ key: 'i', type: 'seg', label: 'Anahtarlama maliyeti c_sw (kWh-e)', options: PA.map((p, i) => ({ v: i, label: f(p.c, p.c % 1 ? 1 : 0) })), value: PA.findIndex(p => p.c === 3) }], () => draw());
  const cv = F.canvas('tall'), ro = readout(F.box);
  const pl = new Plot(cv, { x: { min: 0, max: 25, label: 'Günlük anahtarlama sayısı' }, y: { min: 0, max: 180, label: 'Gerilim cezası J_V (kWh-e / gün)' }, legendPos: 'right' });
  function draw() {
    const s = PA[st.i], J = s.JV + s.kayip + s.c * s.nsw;
    pl.draw({ series: [{ data: PA.map(p => [p.nsw, p.JV]), color: FG, width: 1.6, label: 'DP optimumu, 30 gün ort. (sayılar: c_sw)' }],
      marks: [...PA.map(p => ({ type: 'point', x: p.nsw, y: p.JV, r: 4, color: FA })),
        ...PA.map(p => ({ type: 'text', x: p.nsw + 0.3, y: p.JV + 7, text: f(p.c, p.c % 1 ? 1 : 0), size: 10.5, color: MU })),
        { type: 'hline', y: PA[0].JV, color: LN, dash: [4, 4] },
        { type: 'point', x: s.nsw, y: s.JV, r: 8, color: RED }] });
    ro.set([{ k: 'Anahtarlama / gün', v: f(s.nsw, 1), hi: true }, { k: 'Gerilim cezası J_V', v: f(s.JV, 1) + ' kWh-e', hi: true },
      { k: 'Fider kaybı', v: f(s.kayip, 1) + ' kWh' }, { k: 'Toplam J', v: f(J, 1) + ' kWh-e' }, { k: 'Alt sınıra uzaklık', v: '+' + f(s.JV - PA[0].JV, 1) + ' kWh-e' }]);
  }
  draw();
}

/* =============================================================================
   Örnek pencere (tohum 27, 16:00–20:00, 12 kübit): QUBO matrisi ve QAOA ölçüm dağılımı
   ============================================================================= */
export function quboMatris(W = VQ.pencere) {
  const T = W.P.length, K = 3, n = T * K, Q = Array.from({ length: n }, () => new Float64Array(n)); let c0 = 0;
  const idx = (t, k) => t * K + k;
  for (let t = 0; t < T; t++) {
    const d = W.V0[t] - 1, a = W.a[t], Ps = W.P[t], Qs = W.Q[t];
    c0 += W.lamV * d * d + 1000 * W.R * (Ps * Ps + Qs * Qs);
    for (let k = 0; k < K; k++) {
      const i = idx(t, k), q = W.qk[k];
      Q[i][i] += W.lamV * (2 * d * a * q + a * a * q * q) + 1000 * W.R * (2 * Qs * q + q * q);
      for (let k2 = k + 1; k2 < K; k2++) Q[i][idx(t, k2)] += (2 * W.lamV * a * a + 2000 * W.R) * q * W.qk[k2];
      if (t === 0) { if (W.x0[k]) { Q[i][i] -= W.csw; c0 += W.csw; } else Q[i][i] += W.csw; }
      else { const j = idx(t - 1, k); Q[i][i] += W.csw; Q[j][j] += W.csw; Q[j][i] -= 2 * W.csw; }
    }
  }
  const maliyet = b => { let s = c0; for (let i = 0; i < n; i++) if ((b >> i) & 1) { s += Q[i][i]; for (let j = i + 1; j < n; j++) if ((b >> j) & 1) s += Q[i][j]; } return s; };
  const c = Float64Array.from({ length: 1 << n }, (_, b) => maliyet(b));
  return { Q, c0, c, n, T, K };
}
export function qaoaOlasilik(c, th) {
  const N = c.length, n = Math.round(Math.log2(N)), p = th.length / 2;
  let mu = 0; for (const x of c) mu += x; mu /= N; let sd = 0; for (const x of c) sd += (x - mu) ** 2; sd = Math.sqrt(sd / N);
  const re = new Float64Array(N).fill(1 / Math.sqrt(N)), im = new Float64Array(N);
  for (let l = 0; l < p; l++) {
    const g = th[l], b = th[p + l];
    for (let i = 0; i < N; i++) { const ph = -g * (c[i] - mu) / sd, cs = Math.cos(ph), sn = Math.sin(ph), r = re[i], m = im[i]; re[i] = r * cs - m * sn; im[i] = r * sn + m * cs; }
    const cb = Math.cos(b), sb = Math.sin(b);
    for (let q = 0; q < n; q++) {
      const bit = 1 << q;
      for (let i = 0; i < N; i++) {
        if (i & bit) continue; const j = i | bit, ar = re[i], ai = im[i], br = re[j], bi = im[j];
        re[i] = cb * ar + sb * bi; im[i] = cb * ai - sb * br; re[j] = cb * br + sb * ai; im[j] = cb * bi - sb * ar;
      }
    }
  }
  return Float64Array.from({ length: N }, (_, i) => re[i] * re[i] + im[i] * im[i]);
}
export function dagilim(el) {
  const W = VQ.pencere, D = VQ.dagilim, M = quboMatris(W), { Q, c, n, T, K } = M, N = c.length;
  const S = Array.from({ length: n }, (_, i) => Float64Array.from({ length: n }, (_, j) => i === j ? Q[i][i] : 0.5 * (Q[Math.min(i, j)][Math.max(i, j)])));
  const sira = Array.from(c.keys()).sort((a, b) => c[a] - c[b]), cmin = c[sira[0]], cmax = c[sira[N - 1]];
  const pr = D.theta.map(th => qaoaOlasilik(c, th));
  const F = figure(el);
  const st = controls(F.box, [{ key: 'p', type: 'seg', label: 'QAOA katman sayısı p', options: D.theta.map((_, i) => ({ v: i + 1, label: String(i + 1) })), value: 8 }], () => draw());
  const row = h('div', { style: 'display:grid;grid-template-columns:1fr 1.3fr;gap:12px;align-items:start' }); F.box.append(row);
  const cvM = h('canvas', { class: 'plot' }), cvD = h('canvas', { class: 'plot' }); row.append(cvM, cvD);
  cvM.style.setProperty('--np', 1.35); cvD.style.setProperty('--np', 1.35);
  const ro = readout(F.box);
  const pl = new Plot(cvD, { x: { min: 1, max: N, log: true, label: 'maliyete göre sıra (1 = optimum)' }, y: { min: 0, max: 1.02, label: 'birikimli ölçüm olasılığı' }, legend: false });
  const lim = Math.max(...S.map(r => Math.max(...Array.from(r, Math.abs)))), sl = v => Math.sign(v) * Math.log10(1 + Math.abs(v)) / Math.log10(1 + lim);
  const renk = v => v < 0 ? mix(PAPER, BLUE, -sl(v)) : mix(PAPER, RED, sl(v));
  const et = i => `${W.qk[i % K] * 1000 | 0}·${W.t0 + Math.floor(i / K)}:00`;
  const anlam = (i, j) => i === j ? 'köşegen: doğrusal terim' : Math.floor(i / K) === Math.floor(j / K) ? 'aynı saat, iki banka' : (i % K === j % K && Math.abs(i - j) === K) ? 'aynı banka, ardışık saat: −c_sw' : 'bağ yok';
  let geo = null, hov = null;
  cvM.addEventListener('pointermove', e => {
    if (!geo) return; const r = cvM.getBoundingClientRect(), i = Math.floor((e.clientY - r.top - geo.y0) / geo.s), j = Math.floor((e.clientX - r.left - geo.x0) / geo.s);
    const nh = i >= 0 && j >= 0 && i < n && j < n ? [i, j] : null; if (String(nh) !== String(hov)) { hov = nh; mat(); }
  });
  cvM.addEventListener('pointerleave', () => { hov = null; mat(); });
  function mat() {
    const g = fit(cvM); if (!g) return; const { c: x, w, hh, kk } = g;
    const s = Math.min((w - 46 * kk) / n, (hh - 70 * kk) / n), x0 = 40 * kk, y0 = 22 * kk; geo = { x0, y0, s };
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { x.fillStyle = renk(S[i][j]); x.fillRect(x0 + j * s, y0 + i * s, s + 0.5, s + 0.5); }
    x.strokeStyle = '#fff'; x.lineWidth = 2;
    for (let b = 1; b < T; b++) { x.beginPath(); x.moveTo(x0 + b * K * s, y0); x.lineTo(x0 + b * K * s, y0 + n * s); x.moveTo(x0, y0 + b * K * s); x.lineTo(x0 + n * s, y0 + b * K * s); x.stroke(); }
    x.fillStyle = MU; x.font = fnt(kk, 10.5); x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    for (let t = 0; t < T; t++) x.fillText(`${W.t0 + t}:00`, x0 + (t + 0.5) * K * s, y0 - 6 * kk);
    x.textAlign = 'right'; x.textBaseline = 'middle';
    for (let t = 0; t < T; t++) x.fillText(`${W.t0 + t}:00`, x0 - 5 * kk, y0 + (t + 0.5) * K * s);
    x.textAlign = 'left'; x.textBaseline = 'top'; x.font = fnt(kk, 10); x.fillStyle = MU;
    const yb = y0 + n * s + 8 * kk;
    x.fillText('blok: saat · içinde 100/200/400 kvar', x0, yb);
    x.fillText('mavi < 0 < kırmızı, log ölçek', x0, yb + 14 * kk);
    if (hov) {
      const [i, j] = hov; x.strokeStyle = FG; x.lineWidth = 2; x.strokeRect(x0 + j * s, y0 + i * s, s, s);
      x.fillStyle = FG; x.font = fnt(kk, 10.5, 600);
      x.fillText(`(${et(i)}, ${et(j)}) = ${f(S[i][j], 1)} kWh-e`, x0, yb + 30 * kk);
      x.font = fnt(kk, 10); x.fillStyle = MU; x.fillText(anlam(i, j), x0, yb + 44 * kk);
    }
  }
  function draw() {
    mat();
    const P = pr[st.p - 1], cum = []; let s = 0;
    for (let r = 0; r < N; r++) { s += P[sira[r]]; if (r < 64 || r % 8 === 7 || r === N - 1) cum.push([r + 1, s]); }
    const ilk = pr[0], cum1 = []; s = 0;
    for (let r = 0; r < N; r++) { s += ilk[sira[r]]; if (r < 64 || r % 8 === 7 || r === N - 1) cum1.push([r + 1, s]); }
    const rnd = [[1, 1 / N], ...Array.from({ length: 60 }, (_, i) => { const r = Math.round(N ** ((i + 1) / 60)); return [r, r / N]; })];
    const ser = [{ data: rnd, color: FA, width: 1.4, label: 'rastgele' }];
    if (st.p > 1) ser.push({ data: cum1, color: GOLD, width: 1.4, dash: [5, 4], label: 'p = 1' });
    ser.push({ data: cum, color: RED, width: 2.6, label: `p = ${st.p}` });
    // doğrudan etiketler: her eğri kendi yüksekliğinde, eğrinin hemen solunda
    const rAt = (d, y) => { const q = d.find(pt => pt[1] >= y); return q ? q[0] : N; };
    const yl = [0.08, 0.5, 0.75].slice(3 - ser.length);   // rastgele alt, p = 1 orta, seçilen p üst
    const etk = ser.map((sr, i) => ({ type: 'text', x: Math.max(1.05, rAt(sr.data, yl[i]) / 1.4), y: yl[i], text: sr.label, align: 'right', color: sr.color, size: 11, weight: 600 }));
    pl.draw({ series: ser, marks: [{ type: 'vline', x: 10, color: LN, dash: [3, 3], label: 'en iyi 10', dyl: 0 }, ...etk] });
    let E = 0; for (let i = 0; i < N; i++) E += P[i] * c[i];
    let top10 = 0; for (let r = 0; r < 10; r++) top10 += P[sira[r]];
    const Popt = P[sira[0]];
    ro.set([{ k: 'Optimumu tek ölçümde görme', v: f(Popt, 3), hi: true }, { k: 'En iyi 10 çizelgede', v: '%' + f(top10 * 100, 1), hi: true },
      { k: 'Rastgeleye göre', v: f(Popt * N, 0) + ' kat' }, { k: 'Yaklaşıklık oranı r', v: f((cmax - E) / (cmax - cmin), 3) }, { k: 'CNOT sayısı', v: String(VQ.qaoa.cnot_katman * st.p) }]);
  }
  new ResizeObserver(() => mat()).observe(cvM);
  draw();
}

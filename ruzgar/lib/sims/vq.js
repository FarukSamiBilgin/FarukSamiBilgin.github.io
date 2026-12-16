// Uygulama bölümü (ruzgar/pmsg/): 20 × 50 kW dikey eksenli türbin + eksenel akılı PMSG kümesi, zayıf fider,
// kondansatör bankası kademe çizelgesi (QUBO) ve QAOA. Sayılar dönem ödevi makalesinin hesaplarından gelir
// (pmsg-wind-plant/makale/hesap; veri: vq-data.js). lib/sims/vq-*.js bu modülün fonksiyonlarını yeniden dışa aktarır.
import { Plot, slideScale } from '../plot.js';
import { controls, readout, figure, h } from '../ui.js';
import { VQ } from './vq-data.js';

const FG = '#121212', MU = '#5c5c57', FA = '#93938d', LN = '#c4c4bd', RED = '#da291c', BLUE = '#3d6a99', GOLD = '#b8892f', GREEN = '#5b8a5a';
const f = (v, d = 2) => (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d).replace('.', ',').replace('-', '−');
const S = VQ.sistem, QN = S.Qn.map(q => q / 1000);           // pu (taban 1 MVA)
const tanL = Math.tan(Math.acos(S.pf));

/** İki bara, tam AC: baraya net enjeksiyon P (pu), sabit Q (pu) ve anma değeri Qn olan kondansatör (Q_c = Qn V²). */
export function bara(P, Qsabit, Qn) {
  let V = 1;
  for (let i = 0; i < 60; i++) {
    const Pl = -P, Ql = -(Qsabit + Qn * V * V);
    const a = S.Vs * S.Vs - 2 * (S.R * Pl + S.X * Ql), d = a * a - 4 * (S.R * S.R + S.X * S.X) * (Pl * Pl + Ql * Ql);
    if (d < 0) return { V: NaN, L: NaN };
    const Vn = Math.sqrt((a + Math.sqrt(d)) / 2); if (Math.abs(Vn - V) < 1e-12) { V = Vn; break; } V = Vn;
  }
  const Q = Qsabit + Qn * V * V;
  return { V, L: S.R * (P * P + Q * Q) / (V * V) };
}
const steps = arr => { const o = []; arr.forEach((y, i) => { o.push([i, y], [i + 1, y]); }); return o; };

/* =============================================================================
   Fider: rüzgâr, yük ve banka → bara gerilimi
   ============================================================================= */
export function fider(el) {
  const F = figure(el);
  const st = controls(F.box, [
    { key: 'Pw', label: 'Rüzgâr kümesi gücü (20 × 50 kW)', min: 0, max: 1000, step: 10, value: 150, unit: 'kW', fmt: v => f(v, 0) },
    { key: 'PL', label: 'Yerel yük (cos φ = 0,90 geri)', min: 0, max: 800, step: 10, value: 750, unit: 'kW', fmt: v => f(v, 0) },
    { key: 'Qc', label: 'Kondansatör bankası (100/200/400 kvar)', min: 0, max: 700, step: 100, value: 0, unit: 'kvar', fmt: v => f(v, 0) }
  ], () => draw());
  const cv = F.canvas('tall'), ro = readout(F.box);
  const pl = new Plot(cv, { x: { min: 0, max: 700, label: 'Devredeki banka (kvar, 1 pu’da)' }, y: { min: 0.88, max: 1.14, label: 'Bara gerilimi (pu)' }, legendPos: 'left' });
  function draw() {
    const P = (st.Pw - st.PL) / 1000, Q = -st.PL / 1000 * tanL;
    const cur = [], hi = [], lo = [];
    for (let q = 0; q <= 700; q += 10) {
      cur.push([q, bara(P, Q, q / 1000).V]);
      hi.push([q, bara(1.0 - 0.25, -0.25 * tanL, q / 1000).V]);
      lo.push([q, bara(0 - 0.8, -0.8 * tanL, q / 1000).V]);
    }
    const r = bara(P, Q, st.Qc / 1000), ok = r.V >= 0.95 && r.V <= 1.05;
    pl.draw({ series: [
      { data: hi, color: BLUE, width: 1.3, dash: [5, 4], label: 'gece: 1 MW rüzgâr, 250 kW yük' },
      { data: lo, color: GOLD, width: 1.3, dash: [5, 4], label: 'akşam: rüzgâr yok, 800 kW yük' },
      { data: cur, color: FG, width: 2.6, label: 'seçilen durum' }],
      marks: [{ type: 'hband', y0: 0.95, y1: 1.05, color: 'rgba(91,138,90,.08)' }, { type: 'hline', y: 1.05, color: LN }, { type: 'hline', y: 0.95, color: LN },
        { type: 'point', x: st.Qc, y: r.V, r: 7, color: ok ? GREEN : RED }] });
    const durum = r.V > 1.05 ? 'aşırı gerilim: banka çözemez' : r.V < 0.95 ? 'düşük gerilim: banka ekle' : 'bant içinde';
    ro.set([{ k: 'Bara gerilimi', v: f(r.V, 3) + ' pu', hi: true }, { k: 'Durum', v: durum, hi: true }, { k: 'Fider kaybı', v: f(r.L * 1000, 1) + ' kW' },
      { k: 'Baraya net P', v: f(P * 1000, 0) + ' kW' }]);
  }
  draw();
}

/* =============================================================================
   QUBO: 3 banka × 4 saat = 12 ikili değişken; hücreye tıklayarak çizelge kur
   ============================================================================= */
export function qubo(el) {
  const W = VQ.pencere, T = W.P.length, K = 3, n = T * K;
  let x = Array.from({ length: n }, (_, i) => W.x0[i % K]);   // başlangıç: önceki saatteki durumda kal
  const F = figure(el);
  const st = controls(F.box, [
    { key: 'csw', label: 'Anahtarlama maliyeti c_sw', min: 0, max: 30, step: 0.5, value: W.csw, unit: 'kWh-e', fmt: v => f(v, 1) },
    { key: 'go', type: 'seg', label: 'Hazır çizelge', options: [{ v: 'opt', label: 'kesin optimum' }, { v: 'tut', label: 'önceki durumda kal' }, { v: 'hepsi', label: 'hepsi açık' }, { v: 'yok', label: 'hepsi kapalı' }], value: '' }
  ], (s, k) => { if (k === 'go') { set(s.go); } else draw(); });
  const cv = F.canvas('tall'), c = cv.getContext('2d'), ro = readout(F.box);
  const J = (xx, csw) => {
    let jv = 0, jl = 0, sw = 0;
    for (let t = 0; t < T; t++) {
      let qc = 0; for (let k = 0; k < K; k++) qc += W.qk[k] * xx[t * K + k];
      const V = W.V0[t] + W.a[t] * qc; jv += W.lamV * (V - 1) ** 2; jl += 1000 * W.R * (W.P[t] ** 2 + (W.Q[t] + qc) ** 2);
      for (let k = 0; k < K; k++) sw += Math.abs(xx[t * K + k] - (t ? xx[(t - 1) * K + k] : W.x0[k]));
    }
    return { J: jv + jl + csw * sw, jv, jl, sw };
  };
  const bits = b => Array.from({ length: n }, (_, i) => (b >> i) & 1);
  function enumerate(csw) {        // 4096 çizelgenin hepsi
    const all = new Float64Array(1 << n); let best = 0;
    for (let b = 0; b < 1 << n; b++) { all[b] = J(bits(b), csw).J; if (all[b] < all[best]) best = b; }
    return { all, best };
  }
  let E = enumerate(st.csw), Ecsw = st.csw;
  function set(kind) {
    if (kind === 'opt') x = bits(E.best);
    if (kind === 'tut') x = Array.from({ length: n }, (_, i) => W.x0[i % K]);
    if (kind === 'hepsi') x = Array(n).fill(1);
    if (kind === 'yok') x = Array(n).fill(0);
    draw();
  }
  let geo = null;
  cv.addEventListener('click', ev => {
    if (!geo) return; const r = cv.getBoundingClientRect(), px = ev.clientX - r.left, py = ev.clientY - r.top;
    const t = Math.floor((px - geo.x0) / geo.cw), k = Math.floor((py - geo.y0) / geo.ch);
    if (t >= 0 && t < T && k >= 0 && k < K) { x[t * K + k] ^= 1; st.$set({ go: '' }, false); draw(); }
  });
  cv.style.cursor = 'pointer';
  function draw() {
    if (st.csw !== Ecsw) { E = enumerate(st.csw); Ecsw = st.csw; }
    const dpr = Math.min(devicePixelRatio || 1, 2), w = cv.clientWidth, hh = cv.clientHeight; if (!w || !hh) return;
    cv.width = Math.round(w * dpr); cv.height = Math.round(hh * dpr); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, hh);
    const kk = slideScale(cv), fnt = (s, wt = 400) => `${wt} ${s * kk}px "Archivo",Helvetica,Arial,sans-serif`;
    const x0 = 95 * kk, y0 = 30 * kk, cw = (w - x0 - 12 * kk) / (T + 0.0), ch = Math.min(52 * kk, (hh - y0 - 110 * kk) / K);
    geo = { x0, y0, cw, ch };
    c.textBaseline = 'middle';
    for (let t = 0; t < T; t++) { c.font = fnt(11.5, 500); c.fillStyle = MU; c.textAlign = 'center'; c.fillText(`${W.t0 + t}:00–${W.t0 + t + 1}:00`, x0 + (t + 0.5) * cw, y0 - 13 * kk); }
    for (let k = 0; k < K; k++) { c.font = fnt(12, 500); c.fillStyle = FG; c.textAlign = 'right'; c.fillText(`${S.Qn[k]} kvar`, x0 - 10 * kk, y0 + (k + 0.5) * ch); }
    for (let t = 0; t < T; t++) for (let k = 0; k < K; k++) {
      const on = x[t * K + k], opt = (E.best >> (t * K + k)) & 1, X = x0 + t * cw + 3, Y = y0 + k * ch + 3;
      c.fillStyle = on ? FG : '#fff'; c.strokeStyle = LN; c.lineWidth = 1; c.beginPath(); c.roundRect(X, Y, cw - 6, ch - 6, 7 * kk); c.fill(); c.stroke();
      c.font = fnt(12.5, 600); c.textAlign = 'center'; c.fillStyle = on ? '#fff' : FA; c.fillText(on ? '1' : '0', X + (cw - 6) / 2, Y + (ch - 6) / 2);
      if (opt) { c.fillStyle = RED; c.beginPath(); c.arc(X + cw - 16 * kk, Y + 10 * kk, 3.5 * kk, 0, Math.PI * 2); c.fill(); }
    }
    // saatlik gerilim (doğrusal model)
    const yV = y0 + K * ch + 26 * kk;
    c.font = fnt(11.5, 500); c.textAlign = 'right'; c.fillStyle = MU; c.fillText('gerilim', x0 - 10 * kk, yV);
    for (let t = 0; t < T; t++) {
      let qc = 0; for (let k = 0; k < K; k++) qc += W.qk[k] * x[t * K + k];
      const V = W.V0[t] + W.a[t] * qc, bad = V < 0.95 || V > 1.05;
      c.font = fnt(14, 600); c.textAlign = 'center'; c.fillStyle = bad ? RED : FG; c.fillText(f(V, 3) + ' pu', x0 + (t + 0.5) * cw, yV);
      c.font = fnt(10.5); c.fillStyle = MU; c.fillText(f(qc * 1000, 0) + ' kvar', x0 + (t + 0.5) * cw, yV + 19 * kk);
    }
    c.font = fnt(10.5); c.textAlign = 'left'; c.fillStyle = MU;
    c.fillText(`önceki saat (${W.t0 - 1}:00): ${W.x0.map((b, k) => b ? S.Qn[k] : 0).reduce((a, b) => a + b, 0)} kvar devrede · kırmızı nokta: kesin optimum · hücreye tıklayın`, 8 * kk, hh - 10 * kk);
    const r = J(x, st.csw); let rank = 1; for (let b = 0; b < E.all.length; b++) if (E.all[b] < r.J - 1e-9) rank++;
    ro.set([{ k: 'Amaç J', v: f(r.J, 1) + ' kWh-e', hi: true }, { k: 'Sıra (4096 çizelge)', v: rank === 1 ? '1 · optimum' : String(rank), hi: true },
      { k: 'Gerilim cezası', v: f(r.jv, 1) }, { k: 'Kayıp', v: f(r.jl, 1) + ' kWh' }, { k: 'Anahtarlama', v: r.sw + ' adet' }]);
  }
  new ResizeObserver(() => draw()).observe(cv);
  draw();
}

/* =============================================================================
   Örnek gün: stratejiye göre bara gerilimi ve banka kademesi
   ============================================================================= */
export function gun(el) {
  const O = VQ.ornek, ad = { yok: 'banka yok', sabit: 'en iyi sabit kademe', role: 'gerilim rölesi', qubo4: 'QUBO (4 sa pencere)', dp: 'kesin optimum (DP)' };
  const F = figure(el);
  const st = controls(F.box, [{ key: 's', type: 'seg', label: 'Strateji', options: ['yok', 'sabit', 'role', 'qubo4', 'dp'].map(v => ({ v, label: ad[v] })), value: 'role' }], () => draw());
  const cv = F.canvas(), cv2 = F.canvas('short'), ro = readout(F.box);
  cv.style.setProperty('--np', 2); cv2.style.setProperty('--np', 2);
  const p1 = new Plot(cv, { x: { min: 0, max: 24, label: 'saat' }, y: { min: 0.92, max: 1.10, label: 'Bara gerilimi (pu)' }, legendPos: 'right' });
  const p2 = new Plot(cv2, { x: { min: 0, max: 24, label: 'saat' }, y: { min: 0, max: 2200, label: 'kW / kvar' }, legendPos: 'right' });
  function draw() {
    const V = O.V[st.s], ref = O.V.yok;
    p1.draw({ series: [{ data: steps(ref), color: FA, width: 1.3, dash: [4, 4], label: 'banka yok' }, { data: steps(V), color: st.s === 'yok' ? FA : FG, width: 2.6, label: ad[st.s] }],
      marks: [{ type: 'hband', y0: 0.95, y1: 1.05, color: 'rgba(91,138,90,.08)' }, { type: 'hline', y: 1, color: LN }] });
    p2.draw({ series: [{ data: steps(O.Pw.map(v => v * 1000)), color: BLUE, width: 1.6, label: 'rüzgâr kümesi P' }, { data: steps(O.PL.map(v => v * 1000)), color: GOLD, width: 1.6, dash: [5, 4], label: 'yük P' },
      { data: steps(O.Q[st.s]), color: RED, width: 2.4, label: 'devredeki banka (kvar)' }] });
    const out = V.filter(v => v < 0.95 || v > 1.05).length;
    ro.set([{ k: 'En düşük V', v: f(Math.min(...V), 3) + ' pu', hi: true }, { k: 'En yüksek V', v: f(Math.max(...V), 3) + ' pu', hi: true }, { k: 'Bant dışı', v: out + ' saat' }, { k: 'Anahtarlama', v: O.nsw[st.s] + ' adet' }]);
  }
  draw();
}

/* =============================================================================
   QAOA: katman sayısı, gürültü ve parametre aktarımı (12 kübit, 24 örnek, medyan)
   ============================================================================= */
export function qaoa(el) {
  const Q = VQ.qaoa, N = 2 ** Q.n;
  const F = figure(el);
  const st = controls(F.box, [
    { key: 'e2', label: 'İki-kübit kapı hatası ε₂', min: 0, max: 0.01, step: 0.0005, value: 0.001, fmt: v => v === 0 ? '0 (gürültüsüz)' : f(v * 1000, 1) + '·10⁻³' },
    { key: 'par', type: 'seg', label: 'Parametreler', options: [{ v: 'opt', label: 'her örnekte optimize' }, { v: 'tr', label: 'aktarılan (sabit)' }], value: 'opt' }
  ], () => draw());
  const cv = F.canvas('tall'), ro = readout(F.box);
  const pl = new Plot(cv, { x: { min: 1, max: 8, label: 'QAOA katman sayısı p' }, y: { min: 1e-4, max: 1, log: true, label: 'Optimumu tek ölçümde bulma olasılığı' }, legendPos: 'left' });
  function draw() {
    const P = st.par === 'opt' ? Q.Popt : Q.tr_P, R = st.par === 'opt' ? Q.r : Q.tr_r;
    const Fp = p => (1 - st.e2) ** (Q.cnot_katman * p) * (1 - st.e2 / 10) ** (Q.tek_katman * p + Q.n);
    const clean = Q.p.map((p, i) => [p, P[i][1]]), noisy = Q.p.map((p, i) => [p, Fp(p) * P[i][1] + (1 - Fp(p)) / N]);
    const lo = Q.p.map((p, i) => [p, P[i][0]]), hi = Q.p.map((p, i) => [p, P[i][2]]);
    let best = 0; noisy.forEach((d, i) => { if (d[1] > noisy[best][1]) best = i; });
    pl.draw({ series: [{ data: lo, color: FA, width: 1, dash: [2, 3] }, { data: hi, color: FA, width: 1, dash: [2, 3], label: 'çeyrekler arası' },
      { data: clean, color: BLUE, width: 2.2, label: 'gürültüsüz (medyan)' }, { data: noisy, color: RED, width: 2.6, label: 'seçilen gürültüyle' }],
      marks: [{ type: 'hline', y: 1 / N, color: FG, dash: [5, 4], label: 'rastgele örnekleme 1/4096' }, { type: 'point', x: best + 1, y: noisy[best][1], r: 7, color: RED }] });
    const pb = best + 1, Fb = Fp(pb), rb = Fb * R[best][1] + (1 - Fb) * Q.r_duz;
    ro.set([{ k: 'En iyi derinlik', v: 'p = ' + pb, hi: true }, { k: 'Optimum olasılığı', v: f(noisy[best][1] * 100, 2) + ' %', hi: true },
      { k: 'Rastgeleye göre', v: f(noisy[best][1] * N, 0) + ' kat' }, { k: 'Yaklaşıklık oranı r', v: f(rb, 3) }, { k: 'Devre doğruluğu F', v: f(Fb, 2) }, { k: 'CNOT sayısı', v: String(Q.cnot_katman * pb) }]);
  }
  draw();
}

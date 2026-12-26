// Fizik çekirdeği: makaledeki denklemler, tarayıcıda. Frekanslar Hz, süreler s; hızlar 2π ile çarpılmadan verilir.
export const TAU = Math.PI * 2, H = 6.62607015e-34, HB = H / TAU, KB = 1.380649e-23, E0 = 1.602176634e-19, MU0 = 4e-7 * Math.PI, EPS0 = 8.8541878128e-12, C0 = 299792458, PHI0 = H / 2 / E0;
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
/** Örnek değerler: Engelhardt vd. 2022, Tablo I; eklem, kuplör ve fiber bizim seçimimiz (makale, Ek A). */
export const O = { f0: 10e9, EC: 250e6, T1: 50e-6, gq: 8.7e6, kc: 3e6, gmc: 180e6, gm: 1e6, gmb: 10e6, gb: 1e3, G: 21.2045e6, kai: 0.1e9, kae: 1.5e9, g0: 0.2e6, fo: 200e12, L: 1e3, dB: 0.2, ng: 1.468, Ms: 140e3, gam: 28e9, Cab: 1124 };
export const muMs = MU0 * O.Ms;

/** simetrik üç köşegenli matrisin özdeğerleri (Sturm ikiye bölme) */
export function ozdeger(a, b, k) {
  const n = a.length; let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < n; i++) { const r = Math.abs(b[i - 1] || 0) + Math.abs(b[i] || 0); lo = Math.min(lo, a[i] - r); hi = Math.max(hi, a[i] + r); }
  const say = x => { let c = 0, q = 1; for (let i = 0; i < n; i++) { q = a[i] - x - (i ? b[i - 1] ** 2 / (q || 1e-300) : 0); if (q < 0) c++; } return c; };
  return Array.from({ length: k }, (_, j) => { let l = lo, h = hi; for (let it = 0; it < 70; it++) { const m = (l + h) / 2; say(m) > j ? h = m : l = m; } return (l + h) / 2; });
}
/** transmon basamakları, yük tabanı: 4 E_C n² − E_J cos φ */
export function transmon(EJ, EC, k = 5, N = 18) {
  const a = [], b = []; for (let n = -N; n <= N; n++) { a.push(4 * EC * n * n); if (n < N) b.push(-EJ / 2); }
  return ozdeger(a, b, k);
}
/** büyük genlikte sarkaç frekansının küçük genliğe oranı (aritmetik–geometrik ortalama) */
export function sarkac(A) { let a = 1, g = Math.cos(A / 2); for (let i = 0; i < 12; i++) [a, g] = [(a + g) / 2, Math.sqrt(a * g)]; return a; }

/** A ucu → fiber → B ucu: on genlik, dönen çerçeve. RK4. Döner: t, A[5][], B[5][], p tepe. */
export function hat(p = {}, T = 9.5e-6, kayit = 420) {
  const q = { ...O, ...p }, w = TAU, k = [1 / q.T1, w * q.kc, w * q.gm, w * q.gb, w * (q.kai + q.kae)], g = [q.gq, q.gmc, q.gmb, q.G].map(x => x * w);
  const TF = 10 ** (-q.dB * q.L / 1e4), tau = q.L * q.ng / C0, gir = Math.sqrt(TF) * w * q.kae;
  const h = 1.6 / Math.max(k[4] / 2, 4 * g[1], 1e9), Tl = Math.min(T, 12e-6), n = Math.ceil(Tl / h);
  // fazlar i ile çarpılarak bütün denklemler gerçel yapılır: x_k = (-i)^k y_k → y' = -k/2 y + g_{k-1} y_{k-1} − g_k y_{k+1}
  const f = (y, u, o) => { for (let i = 0; i < 5; i++) o[i] = -k[i] / 2 * y[i] + (i ? g[i - 1] * y[i - 1] : 0) - (i < 4 ? g[i] * y[i + 1] : 0); o[4] += u; return o; };
  const run = (y0, kaynak) => {
    let y = Float64Array.from(y0); const son = new Float64Array(n + 1), out = [], a = new Float64Array(5), b = new Float64Array(5), c = new Float64Array(5), d = new Float64Array(5), z = new Float64Array(5), her = Math.max(1, Math.floor(n / kayit));
    for (let i = 0; i <= n; i++) {
      son[i] = y[4]; if (i % her === 0) out.push([i * h, ...Array.from(y, v => v * v)]);
      const u0 = kaynak ? kaynak[i] : 0, u1 = kaynak ? (kaynak[i + 1] ?? 0) : 0, um = (u0 + u1) / 2;
      f(y, u0, a); for (let j = 0; j < 5; j++) z[j] = y[j] + h / 2 * a[j]; f(z, um, b); for (let j = 0; j < 5; j++) z[j] = y[j] + h / 2 * b[j]; f(z, um, c); for (let j = 0; j < 5; j++) z[j] = y[j] + h * c[j]; f(z, u1, d);
      for (let j = 0; j < 5; j++) y[j] += h / 6 * (a[j] + 2 * b[j] + 2 * c[j] + d[j]);
    }
    return { son, out };
  };
  const A = run([1, 0, 0, 0, 0]), kay = A.son.map(v => -v * gir);      // B'de sıra aynı: eklem ... ışık; kaynak ışık düğümüne girer
  const B = run([0, 0, 0, 0, 0], kay);
  let tepe = 0, tt = 0; for (const r of B.out) if (r[1] > tepe) { tepe = r[1]; tt = r[0]; }
  return { A: A.out, B: B.out, tau, TF, p: tepe, tp: tt, h };
}
/** tek dönüştürücünün verimi, (xi) */
export function verim({ G = O.G, gmb = O.gmb, gmc = O.gmc, gm = O.gm, gb = O.gb, kc = 103e6, kce = 100e6, kai = O.kai, kae = O.kae } = {}) {
  const ka = kai + kae, C = (g, a, b) => 4 * g * g / a / b, ab = C(G, ka, gb), mb = C(gmb, gm, gb), mc = C(gmc, gm, kc);
  return { ab, mb, mc, xi: kae / ka * kce / kc * 4 * ab * mb * mc / ((1 + ab) * (1 + mc) + mb) ** 2 };
}
/** fononun net sönümü: sabit foton sayısında lazer ayarına karşı (Hz) */
export function netSonum(D, G = O.G, ka = O.kai + O.kae, wb = O.f0) { return O.gb + G * G * ka * (1 / (ka * ka / 4 + (D + wb) ** 2) - 1 / (ka * ka / 4 + (D - wb) ** 2)); }
export const planck = (f, T) => 1 / Math.expm1(H * f / KB / T);
/** Kittel: gamma sqrt([B + mu0M (Nx−Nz)][B + mu0M (Ny−Nz)]) */
export const kittel = (B, [nx, ny, nz]) => { const a = B + muMs * (nx - nz), b = B + muMs * (ny - nz); return a > 0 && b > 0 ? O.gam * Math.sqrt(a * b) : NaN; };

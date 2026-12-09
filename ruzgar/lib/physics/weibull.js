// Wind resource statistics: Weibull distribution, air density, vertical profile, wind rose.
// Pure functions, no DOM. Chapter 0 and the power-curve / AEP integral (powercurve.js) use them.
import { gamma } from '../design.js';

/** Weibull probability density f(v; k, c), 1/(m/s). */
export function pdf(v, k, c) {
  if (v < 0) return 0;
  if (v === 0) return k < 1 ? Infinity : k === 1 ? 1 / c : 0;
  return (k / c) * (v / c) ** (k - 1) * Math.exp(-((v / c) ** k));
}
/** Cumulative distribution F(v) = 1 − exp(−(v/c)^k). */
export function cdf(v, k, c) { return v <= 0 ? 0 : 1 - Math.exp(-((v / c) ** k)); }
/** Mean wind speed c·Γ(1 + 1/k), m/s. */
export function mean(k, c) { return c * gamma(1 + 1 / k); }
/** Standard deviation c·sqrt(Γ(1+2/k) − Γ²(1+1/k)), m/s. */
export function stdev(k, c) { return c * Math.sqrt(gamma(1 + 2 / k) - gamma(1 + 1 / k) ** 2); }
/** Mean of v³, c³ Γ(1 + 3/k). */
export function meanCube(k, c) { return c ** 3 * gamma(1 + 3 / k); }
/** Mean power density ½ρ c³ Γ(1 + 3/k), W/m². */
export function powerDensity(rho, k, c) { return 0.5 * rho * meanCube(k, c); }
/** Energy density per year, kWh/m² per year (8760 h). */
export function energyDensity(rho, k, c) { return powerDensity(rho, k, c) * 8760 / 1000; }
/** Power-density contribution per unit wind speed, ½ρ v³ f(v), W/m² per (m/s). */
export function powerContribution(v, rho, k, c) { return 0.5 * rho * v ** 3 * pdf(v, k, c); }
/** Wind speed that carries the largest share of the energy: v = c ((k+2)/k)^(1/k). */
export function vMaxEnergy(k, c) { return c * ((k + 2) / k) ** (1 / k); }
/** Most frequent wind speed (mode), c ((k−1)/k)^(1/k) for k > 1. */
export function vMode(k, c) { return k > 1 ? c * ((k - 1) / k) ** (1 / k) : 0; }

/** Rayleigh special case (k = 2) with a given mean: c = 2·mean/√π. */
export function rayleighScale(vmean) { return 2 * vmean / Math.sqrt(Math.PI); }

// ---- fitting ------------------------------------------------------------------------------
/** Method of moments (Justus approximation): k = (σ/μ)^−1.086, c = μ/Γ(1 + 1/k). */
export function fitMoments(sample) {
  const n = sample.length, mu = sample.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(sample.reduce((a, b) => a + (b - mu) ** 2, 0) / (n - 1));
  const k = (sd / mu) ** -1.086;
  return { k, c: mu / gamma(1 + 1 / k) };
}
/** Maximum likelihood: solve 1/k = Σ v^k ln v / Σ v^k − mean(ln v) by Newton iteration; c = (Σ v^k / n)^(1/k). Zeros are dropped. */
export function fitMLE(sample) {
  const x = sample.filter(v => v > 0), n = x.length, lx = x.map(Math.log), ml = lx.reduce((a, b) => a + b, 0) / n;
  let k = fitMoments(x).k;
  for (let it = 0; it < 60; it++) {
    let s0 = 0, s1 = 0, s2 = 0;
    for (let i = 0; i < n; i++) { const p = Math.exp(k * lx[i]); s0 += p; s1 += p * lx[i]; s2 += p * lx[i] * lx[i]; }
    const g = s1 / s0 - ml - 1 / k, dg = (s2 * s0 - s1 * s1) / (s0 * s0) + 1 / (k * k);
    const dk = g / dg; k -= dk; if (!(k > 0.2)) k = 0.2;
    if (Math.abs(dk) < 1e-10) break;
  }
  let s = 0; for (const v of x) s += v ** k;
  return { k, c: (s / n) ** (1 / k) };
}

/** Deterministic pseudo-random generator (mulberry32) so examples are reproducible. */
export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** Draw n Weibull samples by inversion: v = c (−ln U)^(1/k). */
export function sampleWeibull(n, k, c, seed = 1) {
  const r = rng(seed), out = new Array(n);
  for (let i = 0; i < n; i++) out[i] = c * (-Math.log(1 - r())) ** (1 / k);
  return out;
}
/** Histogram of a sample with bin width w from 0; returns relative frequency density (area 1). */
export function histogram(sample, w = 1, vmax = 30) {
  const nb = Math.ceil(vmax / w), h = new Array(nb).fill(0);
  for (const v of sample) { const i = Math.floor(v / w); if (i >= 0 && i < nb) h[i]++; }
  return h.map((c, i) => [(i + 0.5) * w, c / (sample.length * w)]);
}

// ---- air density ----------------------------------------------------------------------------
const R_AIR = 287.05, G0 = 9.80665, LAPSE = 0.0065, T0 = 288.15, P0 = 101325;
/** ISA pressure at altitude h (m), Pa. */
export function pressureISA(h) { return P0 * (1 - LAPSE * h / T0) ** (G0 / (R_AIR * LAPSE)); }
/** Dry-air density ρ = p/(R T), kg/m³. T in °C, p in Pa. */
export function airDensity(TC, p) { return p / (R_AIR * (TC + 273.15)); }
/** Air density at altitude h (m) in the standard atmosphere (T = 15 °C − 6.5 K/km, ISA pressure). Optional temperature offset dT (K). */
export function airDensityAlt(h, dT = 0) { return airDensity(15 - LAPSE * h + dT, pressureISA(h)); }

// ---- vertical profile ---------------------------------------------------------------------------
/** Power law v(z) = v_ref (z/z_ref)^α. */
export function shearPower(vref, zref, z, alpha) { return vref * (z / zref) ** alpha; }
/** Logarithmic law v(z) = v_ref ln(z/z0)/ln(z_ref/z0). */
export function shearLog(vref, zref, z, z0) { return vref * Math.log(z / z0) / Math.log(zref / z0); }
/** Power-law exponent that reproduces the log law between two heights: α = ln(v2/v1)/ln(z2/z1). */
export function alphaFromLog(z1, z2, z0) { return Math.log(shearLog(1, z1, z2, z0)) / Math.log(z2 / z1); }
/** Weibull scale at height z from the scale at zref (shape taken constant): c(z) = c_ref (z/z_ref)^α. */
export function scaleAtHeight(cref, zref, z, alpha) { return shearPower(cref, zref, z, alpha); }

// ---- wind rose ------------------------------------------------------------------------------------
/** Normalise sector frequencies to fractions summing to 1. */
export function roseNormalise(freq) { const s = freq.reduce((a, b) => a + b, 0); return freq.map(f => f / s); }
/** Sector index (0 = N, clockwise) of a direction in degrees. */
export function sectorOf(deg, n = 16) { const w = 360 / n; return Math.floor((((deg % 360) + 360) % 360 + w / 2) / w) % n; }
/** Summary of a wind rose: dominant sector, share of the three largest adjacent sectors, resultant direction and directional concentration R (0 = uniform, 1 = one direction). */
export function roseStats(freq) {
  const n = freq.length, f = roseNormalise(freq), w = 360 / n;
  let kmax = 0; for (let i = 1; i < n; i++) if (f[i] > f[kmax]) kmax = i;
  let best = 0, bi = 0;
  for (let i = 0; i < n; i++) { const s = f[(i + n - 1) % n] + f[i] + f[(i + 1) % n]; if (s > best) { best = s; bi = i; } }
  let cx = 0, cy = 0; for (let i = 0; i < n; i++) { const a = i * w * Math.PI / 180; cx += f[i] * Math.sin(a); cy += f[i] * Math.cos(a); }
  return { dominant: kmax, dominantDeg: kmax * w, share3: best, share3Centre: bi, resultantDeg: ((Math.atan2(cx, cy) * 180 / Math.PI) + 360) % 360, R: Math.hypot(cx, cy) };
}
/** Sector-wise statistics from paired observations (direction °, speed m/s): frequency, Weibull fit (MLE) and power-density share in each sector. */
export function roseFromObservations(dirs, speeds, rho = 1.225, n = 16) {
  const bins = Array.from({ length: n }, () => []);
  dirs.forEach((d, i) => bins[sectorOf(d, n)].push(speeds[i]));
  const out = bins.map(b => {
    if (b.length < 10) return { freq: b.length / dirs.length, k: NaN, c: NaN, power: 0 };
    const { k, c } = fitMLE(b), freq = b.length / dirs.length;
    return { freq, k, c, power: freq * powerDensity(rho, k, c) };
  });
  const tot = out.reduce((a, s) => a + s.power, 0);
  out.forEach(s => { s.energyShare = tot > 0 ? s.power / tot : 0; });
  return out;
}

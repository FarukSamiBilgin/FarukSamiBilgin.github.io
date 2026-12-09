// Power curves of the two turbines from their Cp(λ, β) / Cp(λ) maps, and the annual energy yield.
//   HAWT: Cp(λ, β) from the BEM solver (bem.js), tabulated once and interpolated.
//   VAWT: Cp(λ) from the DMST model (dmst.js), multiplied by a loss factor (see vawtLoss).
// Regions of the HAWT curve: 1 below cut-in, 2 variable speed at λ_opt, 2.5 rotor speed at its limit (λ < λ_opt), 3 pitch to feather
// holds rated power, 4 above cut-out. VAWT: variable speed up to the speed limit, then the converter holds rated power and the rotor slows into stall (λ and Cp fall).
import { DESIGN } from '../design.js';
import { solveRotor } from './bem.js';
import { solveDMST } from './dmst.js';
import { pdf, scaleAtHeight } from './weibull.js';

const RPM = Math.PI / 30;

// ---- sizing ----------------------------------------------------------------------------------------
/** Rotor diameter for a rated electrical power P (W) at rated wind speed v: D = sqrt(8 P / (π ρ Cp η v³)). */
export function diameterFor(P, v, rho, Cp, eta) { return Math.sqrt(8 * P / (Math.PI * rho * Cp * eta * v ** 3)); }
/** Electrical power of a rotor of swept area A at wind speed v. */
export function powerOf(A, v, rho, Cp, eta) { return 0.5 * rho * A * Cp * eta * v ** 3; }
/** H-rotor radius for rated power with height-to-radius ratio hr = H/R (swept area 2 R H = 2 hr R²). */
export function vawtRadiusFor(P, v, rho, Cp, eta, hr = 2) { return Math.sqrt(P / (0.5 * rho * Cp * eta * v ** 3 * 2 * hr)); }

// ---- HAWT Cp(λ, β) table -----------------------------------------------------------------------
const LAM = Array.from({ length: 21 }, (_, i) => 2 + 0.5 * i);          // 2 … 12
const BET = Array.from({ length: 17 }, (_, i) => -2 + 2 * i);           // −2 … 30 deg
let table = null;
/** Cp(λ, β) grid from the BEM solver (16 annuli; ≈ 1 % of the 40-annulus value). Built on first use. */
export function hawtTable() {
  if (!table) table = { lam: LAM, bet: BET, cp: LAM.map(l => BET.map(b => Math.max(0, solveRotor(l, { n: 16, pitchDeg: b }).Cp))) };
  return table;
}
const locate = (arr, x) => { const i = Math.min(arr.length - 2, Math.max(0, Math.floor((x - arr[0]) / (arr[1] - arr[0])))); return [i, Math.min(1, Math.max(0, (x - arr[i]) / (arr[i + 1] - arr[i])))]; };
/** Bilinear Cp(λ, β deg). */
export function hawtCp(lam, beta = 0) {
  const T = hawtTable(), [i, u] = locate(T.lam, lam), [j, w] = locate(T.bet, beta), c = T.cp;
  return (1 - u) * ((1 - w) * c[i][j] + w * c[i][j + 1]) + u * ((1 - w) * c[i + 1][j] + w * c[i + 1][j + 1]);
}
/** Peak of Cp(λ) at β = 0 on the table: { lambda, Cp } (parabolic refinement). */
export function hawtOptimum() {
  const T = hawtTable(), col = T.cp.map(r => r[1]);                    // β = 0 is column 1
  let k = 0; for (let i = 1; i < col.length; i++) if (col[i] > col[k]) k = i;
  k = Math.min(Math.max(k, 1), col.length - 2);
  const y0 = col[k - 1], y1 = col[k], y2 = col[k + 1], d = 0.5 * (y0 - y2) / (y0 - 2 * y1 + y2);
  return { lambda: T.lam[k] + d * 0.5, Cp: y1 - 0.25 * (y0 - y2) * d };
}

// ---- VAWT Cp(λ) table -----------------------------------------------------------------------------
let vtab = null;
/** Calibration of the raw DMST peak to the design Cp (DESIGN.vawt.CpMax). Lumps struts, tower, dynamic stall, Reynolds effects — not a measurement. */
export function vawtLoss() { const T = vawtTable(); return DESIGN.vawt.CpMax / Math.max(...T.cp); }
export function vawtTable() {
  if (!vtab) { const lam = Array.from({ length: 29 }, (_, i) => 1 + 0.25 * i); vtab = { lam, cp: lam.map(l => Math.max(0, solveDMST(l, { nHalf: 30 }).Cp)) }; }
  return vtab;
}
/** Raw DMST Cp(λ) by linear interpolation (0 outside the table's upper end, linear to zero below λ = 1). */
export function vawtCpRaw(lam) {
  const T = vawtTable(); if (lam <= T.lam[0]) return T.cp[0] * Math.max(0, lam) / T.lam[0];
  if (lam >= T.lam[T.lam.length - 1]) return 0;
  const [i, u] = locate(T.lam, lam); return (1 - u) * T.cp[i] + u * T.cp[i + 1];
}
export function vawtOptimum() {
  const T = vawtTable(); let k = 0; for (let i = 1; i < T.cp.length; i++) if (T.cp[i] > T.cp[k]) k = i;
  k = Math.min(Math.max(k, 1), T.cp.length - 2); const y0 = T.cp[k - 1], y1 = T.cp[k], y2 = T.cp[k + 1], d = 0.5 * (y0 - y2) / (y0 - 2 * y1 + y2);
  return { lambda: T.lam[k] + d * 0.25, Cp: y1 - 0.25 * (y0 - y2) * d };
}

// ---- power curves ---------------------------------------------------------------------------------
/**
 * HAWT electrical power at wind speed v. o: { D, P (rated, W), vin, vout, rho, eta, nRated (rpm), lambdaOpt }.
 * Returns { v, P, Cp, lambda, beta, rpm, region }.
 */
export function hawtPoint(v, o = {}) {
  const d = DESIGN.hawt, D = o.D ?? d.D, Pr = o.P ?? d.P, rho = o.rho ?? DESIGN.site.rho, eta = o.eta ?? d.eta, nMax = o.nRated ?? d.nRated;
  const vin = o.vin ?? d.vin, vout = o.vout ?? d.vout, lopt = o.lambdaOpt ?? hawtOptimum().lambda, R = D / 2, A = Math.PI * R * R;
  if (v < vin) return { v, P: 0, Cp: 0, lambda: 0, beta: 0, rpm: 0, region: 1 };
  if (v > vout) return { v, P: 0, Cp: 0, lambda: 0, beta: 0, rpm: 0, region: 4 };
  const omega = Math.min(lopt * v / R, nMax * RPM), lam = omega * R / v, k = 0.5 * rho * A * v ** 3 * eta;
  let beta = 0, cp = hawtCp(lam, 0), region = lam < lopt - 1e-9 ? 2.5 : 2;
  if (k * cp > Pr) {                                       // region 3: pitch to feather until the power equals the rating
    region = 3; let lo = 0, hi = BET[BET.length - 1];
    if (k * hawtCp(lam, hi) > Pr) { beta = hi; cp = hawtCp(lam, hi); }
    else { for (let i = 0; i < 40; i++) { const m = 0.5 * (lo + hi); if (k * hawtCp(lam, m) > Pr) lo = m; else hi = m; } beta = 0.5 * (lo + hi); cp = hawtCp(lam, beta); }
  }
  return { v, P: Math.min(k * cp, Pr), Cp: cp, lambda: lam, beta, rpm: omega / RPM, region };
}
/**
 * VAWT electrical power. o: { R, H, P, vin, vout, rho, eta, nRated (rpm), lambdaOpt, loss (Cp factor, default vawtLoss()) }.
 */
export function vawtPoint(v, o = {}) {
  const d = DESIGN.vawt, R = o.R ?? d.R, H = o.H ?? 2 * R, Pr = o.P ?? d.P, rho = o.rho ?? DESIGN.site.rho, eta = o.eta ?? d.eta, nMax = o.nRated ?? d.nRated;
  const vin = o.vin ?? d.vin, vout = o.vout ?? d.vout, lopt = o.lambdaOpt ?? vawtOptimum().lambda, loss = o.loss ?? vawtLoss(), A = 2 * R * H;
  if (v < vin || v > vout) return { v, P: 0, Cp: 0, lambda: 0, rpm: 0, region: v < vin ? 1 : 4 };
  const k = 0.5 * rho * A * v ** 3 * eta, power = l => k * loss * vawtCpRaw(l);
  let lam = Math.min(lopt, nMax * RPM * R / v), region = lam < lopt - 1e-9 ? 2.5 : 2;
  if (power(lam) > Pr) {                                   // region 3: the converter holds P_r and the rotor slows down into stall (λ falls)
    region = 3; let lo = 0.5, hi = Math.min(lam, lopt);
    for (let i = 0; i < 40; i++) { const m = 0.5 * (lo + hi); if (power(m) > Pr) hi = m; else lo = m; }
    lam = 0.5 * (lo + hi);
  }
  return { v, P: Math.min(power(lam), Pr), Cp: loss * vawtCpRaw(lam), lambda: lam, rpm: lam * v / R / RPM, region };
}
/** Sampled curve over [0, vmax]. */
export function curve(point, o = {}, vmax = 30, dv = 0.25) {
  const out = []; for (let v = 0; v <= vmax + 1e-9; v += dv) out.push(point(v, o)); return out;
}

// ---- annual energy ---------------------------------------------------------------------------------
/** Annual energy ∫ P(v) f(v) dv · 8760 h by the trapezoid rule on a fine grid (default 0.1 m/s). P: v → W. Returns { AEP (MWh), CF, meanP (W) }. */
export function aep(P, k, c, rated, dv = 0.1, vmax = 40) {
  let s = 0, prev = P(0) * pdf(1e-9, k, c);
  for (let v = dv; v <= vmax + 1e-9; v += dv) { const cur = P(v) * pdf(v, k, c); s += 0.5 * (prev + cur) * dv; prev = cur; }
  return { AEP: s * 8760 / 1e6, CF: s / rated, meanP: s };
}
/** Energy per wind-speed bin of width w (MWh/yr): ∫ over the bin of P f dv · 8760 (midpoint-refined, 10 sub-steps). */
export function binEnergy(P, k, c, w = 1, vmax = 30) {
  const out = [];
  for (let v0 = 0; v0 < vmax; v0 += w) {
    let s = 0; const n = 10; for (let i = 0; i < n; i++) { const v = v0 + (i + 0.5) * w / n; s += P(v) * pdf(v, k, c) * w / n; }
    out.push([v0 + w / 2, s * 8760 / 1e6]);
  }
  return out;
}
/** Weibull scale at a different height from the site's reference scale (shear exponent α). */
export function siteScale(z, site = DESIGN.site, zref = DESIGN.hawt.hub) { return scaleAtHeight(site.c, zref, z, site.alpha); }

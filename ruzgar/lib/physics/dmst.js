// Double-multiple-streamtube (DMST) model of the straight-bladed H-Darrieus rotor (Paraschivoiu).
//
// Geometry and sign convention. Wind along +x. A blade at azimuth θ (measured from +x, rotor turning counter-clockwise) is at
// (R cos θ, R sin θ); the upwind half is cos θ < 0, i.e. π/2 < θ < 3π/2. Reported azimuth ψ = θ − π/2: ψ = 0 where the blade
// enters the upwind half, ψ = 90° at the upwind-most point, ψ = 180° where it enters the downwind half, ψ = 270° downwind-most.
// With local axial velocity v·V∞ through the blade circle:
//   W²/V∞² = (λ + v sin θ)² + (v cos θ)²,      tan α = v cos θ / (λ + v sin θ)
//   C_n = C_l cos α + C_d sin α,  C_t = C_l sin α − C_d cos α,  C_x = C_n cos θ − C_t sin θ    (force on the blade along +x)
// Each tube, of width dy = R |cos θ| dθ, carries the actuator-disc balance  v (v_in − v) = (B c / 8π R |cos θ|) (W/V∞)² C_x
// with v_in = 1 in the upwind half and v_in = 2 v_up − 1 (equilibrium wake) for the mirrored tube in the downwind half.
// The blade polar is the NACA 0018-like static approximation of bem.js (no dynamic stall, no Reynolds scaling) plus the induced
// drag of a finite blade at the elliptic-load limit, C_d,i = C_l² / (π AR) with AR = H / c (a lower bound for the tip loss).
import { DESIGN } from '../design.js';
import { polar0018 } from './bem.js';

export const H_ROTOR = {
  R: DESIGN.vawt.R, H: DESIGN.vawt.H, B: DESIGN.vawt.blades, c: DESIGN.vawt.chord,
  polar: polar0018, induced: true, nHalf: 60
};
/** Solidity σ = B c / R. */
export const solidity = p => p.B * p.c / p.R;

function bladeCoeffs(alpha, p) {
  const { cl, cd0 } = (() => { const q = p.polar(alpha, 1, 0.18); return { cl: q.cl, cd0: q.cd }; })();
  const cd = cd0 + (p.induced ? cl * cl / (Math.PI * p.H / p.c) : 0);
  const ca = Math.cos(alpha), sa = Math.sin(alpha);
  return { cl, cd, cn: cl * ca + cd * sa, ct: cl * sa - cd * ca };
}

/** One streamtube: largest root v ∈ (0, vin] of v (vin − v) = S(v); falls back to the point of smallest mismatch. */
export function solveTube(vin, theta, lam, p) {
  if (vin <= 1e-6) return state(0, theta, lam, p);
  const st = Math.max(Math.abs(Math.cos(theta)), 1e-3), k = p.B * p.c / (8 * Math.PI * p.R * st);
  const g = v => { const s = state(v, theta, lam, p); return v * (vin - v) - k * s.W2 * s.cx; };
  const N = 48; let hi = vin, ghi = g(hi), best = hi, bestg = ghi;
  for (let j = N - 1; j >= 0; j--) {
    const lo = vin * j / N, glo = g(lo);
    if (ghi * glo < 0) {                                  // bisection
      let a = lo, b = hi, fa = glo;
      for (let it = 0; it < 40; it++) { const m = 0.5 * (a + b), fm = g(m); if (fa * fm <= 0) b = m; else { a = m; fa = fm; } }
      return state(0.5 * (a + b), theta, lam, p);
    }
    if (glo > bestg) { bestg = glo; best = lo; }
    hi = lo; ghi = glo;
  }
  return state(best, theta, lam, p);
}
/** Blade state in a tube with axial velocity ratio v. */
function state(v, theta, lam, p) {
  const s = Math.sin(theta), c = Math.cos(theta);
  const wt = lam + v * s, wn = v * c, W2 = wt * wt + wn * wn, alpha = Math.atan2(wn, wt), b = bladeCoeffs(alpha, p);
  return { v, alpha, W2, ...b, cx: b.cn * c - b.ct * s, q: p.c / (2 * p.R) * W2 * b.ct };
}

/**
 * Whole rotor at tip-speed ratio λ = ΩR/V∞. Arrays are indexed by azimuth ψ_i = (i + ½)·π/nHalf, i = 0 … 2·nHalf − 1.
 * Returns { Cp, Cq, psiDeg, alphaDeg, v, W, q (one blade), qSum (all blades), ripple }.
 */
export function solveDMST(lam, o = {}) {
  const p = { ...H_ROTOR, ...o }, nH = p.nHalf, N = 2 * nH;
  const psi = new Array(N), alpha = new Array(N), vv = new Array(N), W = new Array(N), q = new Array(N);
  for (let j = 0; j < nH; j++) {
    const th = Math.PI / 2 + (j + 0.5) * Math.PI / nH;                 // upwind half
    const up = solveTube(1, th, lam, p);
    const dn = solveTube(Math.max(2 * up.v - 1, 0), Math.PI - th, lam, p);   // mirrored tube, downwind half
    const iu = j, id = N - 1 - j;
    psi[iu] = (j + 0.5) * 180 / nH; psi[id] = 360 - psi[iu];
    alpha[iu] = up.alpha * 180 / Math.PI; alpha[id] = dn.alpha * 180 / Math.PI;
    vv[iu] = up.v; vv[id] = dn.v; W[iu] = Math.sqrt(up.W2); W[id] = Math.sqrt(dn.W2); q[iu] = up.q; q[id] = dn.q;
  }
  return finish(lam, p, psi, alpha, vv, W, q);
}
function finish(lam, p, psi, alpha, vv, W, q) {
  const N = q.length, sh = Math.round(N / p.B), qSum = new Array(N);
  for (let i = 0; i < N; i++) { let s = 0; for (let b = 0; b < p.B; b++) s += q[(i + b * sh) % N]; qSum[i] = s; }
  const Cq = qSum.reduce((a, b) => a + b, 0) / N, mx = Math.max(...qSum), mn = Math.min(...qSum);
  return { lambda: lam, Cq, Cp: lam * Cq, psiDeg: psi, alphaDeg: alpha, v: vv, W, q, qSum, ripple: Cq > 1e-9 ? (mx - mn) / Cq : NaN };
}

/** Cp(λ) for a list of tip-speed ratios (coarser azimuth grid). */
export function cpCurve(lams, o = {}) { return lams.map(l => solveDMST(l, { nHalf: 36, ...o }).Cp); }
/** Cp curve at a given solidity σ = B c / R (chord follows), blade count and radius from H_ROTOR. */
export function cpCurveSolidity(lams, sigma, o = {}) { const p = { ...H_ROTOR, ...o }; return cpCurve(lams, { ...o, c: sigma * p.R / p.B }); }
/** Peak of the Cp(λ) curve: scan then golden section. */
export function optimum(o = {}) {
  const f = l => solveDMST(l, { nHalf: 36, ...o }).Cp; let bl = 2, bc = -1;
  for (let l = 1.5; l <= 8; l += 0.5) { const c = f(l); if (c > bc) { bc = c; bl = l; } }
  let a = bl - 0.5, b = bl + 0.5; const g = 0.6180339887;
  for (let i = 0; i < 20; i++) { const c = b - g * (b - a), d = a + g * (b - a); if (f(c) > f(d)) b = d; else a = c; }
  const l = (a + b) / 2; return { lambda: l, Cp: f(l) };
}

/**
 * Standstill torque (λ = 0, no induction) of the B-bladed rotor against rotor position: q_sum(ψ_ref) for a static polar.
 * Returns { psiDeg, qSum, Cq0 (mean), qMin }. A negative or tiny qMin is the "dead zone" of the self-starting problem.
 */
export function staticTorque(o = {}) {
  const p = { ...H_ROTOR, ...o }, N = 360, q = new Array(N), psi = new Array(N);
  for (let i = 0; i < N; i++) {
    const th = Math.PI / 2 + (i + 0.5) * 2 * Math.PI / N; psi[i] = (i + 0.5) * 360 / N;
    q[i] = state(1, th, 0, p).q;
  }
  const sh = N / p.B, qSum = q.map((_, i) => { let s = 0; for (let b = 0; b < p.B; b++) s += q[(i + b * sh) % N]; return s; });
  return { psiDeg: psi, qSum, Cq0: qSum.reduce((a, b) => a + b, 0) / N, qMin: Math.min(...qSum) };
}

// Blade-element momentum (BEM) solver for the 3 MW rotor, plus the aerofoil polar model shared with dmst.js.
//
// Method: classic BEM with Prandtl tip and hub loss, solved per annulus in the angle φ by the guaranteed-convergence
// residual of Ning (2014) with the Buhl (2005) high-induction branch (a > 1/3, F-weighted). Planform (chord, twist) comes
// from lib/physics/blade-planform.js — one definition for the drawn blade and the computed one.
//
// Aerofoil polar: an APPROXIMATION, not measured data. Attached flow is linear (lift slope, zero-lift angle) with a smooth
// saturation to C_l,max; beyond the stall angle the Viterna–Corrigan extrapolation takes over (continuous in C_l and C_d); for |α| > 90° the polar is folded
// back (reversed flow, lift reduced to 60 %).
// The numbers are tuned to the published trend of a NACA 4412 (thick, cambered) and a NACA 0018 (symmetric) section at
// Reynolds numbers of 10^6 to 10^7, clean surface. Sections thicker than 25 % blend to a cylinder (C_l = 0, C_d = 0.5).
import { stations, planform, BLADE } from './blade-planform.js';

const DEG = Math.PI / 180;

/**
 * Build a polar function (alpha_rad, aero = 1, tc = 0.18) → { cl, cd }.
 * o: slope (1/rad), alpha0 (rad), clmax / clminN (|C_l| plateau on the + / − side), alphaS / alphaSN (stall angles, rad),
 *    cd0, cdk, clref (C_d = cd0 + cdk (C_l − clref)²), cdmax (flat-plate drag for the Viterna branch), n (sharpness of the saturation).
 */
export function makePolar(o) {
  const n = o.n ?? 5;
  const attached = a => {
    const lin = o.slope * (a - o.alpha0), cm = lin >= 0 ? o.clmax : o.clminN;
    const cl = lin / (1 + (Math.abs(lin) / cm) ** n) ** (1 / n);
    const as = a >= 0 ? o.alphaS : -o.alphaSN, ramp = Math.max(0, (Math.abs(a) - 0.75 * Math.abs(as)) / (0.25 * Math.abs(as)));
    return { cl, cd: o.cd0 + o.cdk * (cl - o.clref) ** 2 + 0.06 * ramp * ramp };
  };
  const sP = attached(o.alphaS), sN = attached(-o.alphaSN);
  const vit = (a, as, cls, cds) => {        // Viterna–Corrigan for a ≥ as (a in rad, cls ≥ 0 after sign handling)
    const sa = Math.sin(as), ca = Math.cos(as), A1 = o.cdmax / 2, B1 = o.cdmax;
    const A2 = (cls - o.cdmax * sa * ca) * sa / (ca * ca), B2 = (cds - o.cdmax * sa * sa) / ca;
    const s = Math.sin(a), c = Math.cos(a);
    return { cl: A1 * Math.sin(2 * a) + A2 * c * c / (Math.abs(s) < 1e-6 ? 1e-6 : s), cd: Math.max(o.cd0, B1 * s * s + B2 * c) };
  };
  return function polar(alpha, aero = 1, tc = 0.18) {
    let a = alpha; while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI;
    let rev = 1;                                              // |α| > 90°: flow from the trailing edge, folded back with a reduced, reversed lift
    if (a > Math.PI / 2) { a = Math.PI - a; rev = -0.6; } else if (a < -Math.PI / 2) { a = -Math.PI - a; rev = -0.6; }
    let r;
    if (a > o.alphaS) r = vit(a, o.alphaS, sP.cl, sP.cd);
    else if (a < -o.alphaSN) { const v = vit(-a, o.alphaSN, -sN.cl, sN.cd); r = { cl: -v.cl, cd: v.cd }; }
    else r = attached(a);
    const thick = tc > 0.21 ? 1 + 3 * (tc - 0.21) : 1;          // thicker sections: more drag (typical trend)
    return { cl: aero * rev * r.cl, cd: aero * r.cd * thick + (1 - aero) * 0.5 };
  };
}

/** NACA 4412-like (blade): lift slope 0.102/deg, α0 = −3.8°, C_l = 1.0 at 6°, stall ≈ 15° at C_l ≈ 1.6. */
export const polar4412 = makePolar({ slope: 5.85, alpha0: -3.8 * DEG, clmax: 1.75, clminN: 1.0, alphaS: 15 * DEG, alphaSN: 12 * DEG, cd0: 0.0095, cdk: 0.0075, clref: 0.5, cdmax: 1.3 });
/** NACA 0018-like (H-Darrieus blade): lift slope 0.099/deg, symmetric, stall ≈ 13°. */
export const polar0018 = makePolar({ slope: 5.7, alpha0: 0, clmax: 1.2, clminN: 1.2, alphaS: 13 * DEG, alphaSN: 13 * DEG, cd0: 0.010, cdk: 0.012, clref: 0, cdmax: 1.3 });

// ---- element data --------------------------------------------------------------------------------
const cache = new Map();
/** Annuli between consecutive planform stations; each is solved at its mid-radius. */
export function elements(n = 40, chordScale = 1) {
  const key = n + ':' + chordScale;
  if (!cache.has(key)) {
    const st = stations(n), out = [];
    for (let i = 0; i < n; i++) {
      const r0 = st[i].r, r1 = st[i + 1].r, p = planform((r0 + r1) / 2);
      out.push({ r0, r1, dr: r1 - r0, mid: { ...p, c: p.c * chordScale } });
    }
    cache.set(key, out);
  }
  return cache.get(key);
}

// ---- the BEM element equations --------------------------------------------------------------------
/** Prandtl loss factor at radius r for inflow angle φ (tip and hub). */
export function prandtl(r, phi, B, R, rHub) {
  const s = Math.max(Math.abs(Math.sin(phi)), 1e-6);
  const ft = (2 / Math.PI) * Math.acos(Math.min(1, Math.exp(-B * (R - r) / (2 * r * s))));
  const fh = (2 / Math.PI) * Math.acos(Math.min(1, Math.exp(-B * (r - rHub) / (2 * rHub * s))));
  return Math.max(ft * fh, 1e-3);
}

/** All element quantities for a trial inflow angle φ. lamR = Ω r / V. thetaDeg = twist + pitch. */
function evalPhi(phi, e, lamR, B, R, rHub, thetaRad, polar, useF) {
  const sphi = Math.sin(phi), cphi = Math.cos(phi), r = (e.r0 + e.r1) / 2, p = e.mid;
  const alpha = phi - thetaRad, { cl, cd } = polar(alpha, p.aero, p.tc);
  const cn = cl * cphi + cd * sphi, ct = cl * sphi - cd * cphi;
  const F = useF ? prandtl(r, phi, B, R, rHub) : 1, sigma = B * p.c / (2 * Math.PI * r);
  const k = sigma * cn / (4 * F * sphi * sphi), kp = sigma * ct / (4 * F * sphi * cphi);
  let a;
  if (k <= 2 / 3) a = k / (1 + k);                                   // momentum theory
  else {                                                              // Buhl turbulent-wake branch
    const g1 = 2 * F * k - (10 / 9 - F), g2 = 2 * F * k - F * (4 / 3 - F), g3 = 2 * F * k - (25 / 9 - 2 * F);
    a = Math.abs(g3) < 1e-6 ? 1 - 1 / (2 * Math.sqrt(g2)) : (g1 - Math.sqrt(g2)) / g3;
  }
  const ap = kp / (1 - kp);
  const f = sphi / Math.max(1 - a, 1e-9) - cphi * (1 - kp) / lamR;   // residual: tan φ = (1 − a) / ((1 + a') λ_r)
  return { f, a, ap, alpha, cl, cd, cn, ct, F, phi };
}

/** Illinois (modified false position) on [x0, x1] with f(x0)·f(x1) < 0; returns the evaluated state at the root. */
function illinois(ev, x0, x1, A, C) {
  let f0 = A.f, f1 = C.f, side = 0, best = A;
  for (let it = 0; it < 80; it++) {
    const xm = (x0 * f1 - x1 * f0) / (f1 - f0), m = ev(xm); best = m;
    if (Math.abs(m.f) < 1e-10 || Math.abs(x1 - x0) < 1e-12) break;
    if (m.f * f1 > 0) { x1 = xm; f1 = m.f; if (side === -1) f0 /= 2; side = -1; }
    else { x0 = xm; f0 = m.f; if (side === 1) f1 /= 2; side = 1; }
  }
  return best;
}

/**
 * Solve one annulus for φ. The residual is scanned from φ = π/2 downwards; the first sign change brackets the physical root
 * (the residual may change sign more than once near φ → 0 where the section is at negative incidence), which Illinois then refines.
 * Propeller-brake brackets are tried only if no root exists in (0, π/2].
 */
export function solveElement(e, lamR, o) {
  const { B, R, rHub, polar } = o, th = (e.mid.twistDeg + o.pitchDeg) * DEG;
  const ev = phi => evalPhi(phi, e, lamR, B, R, rHub, th, polar, o.loss !== false);
  const N = 64; let prev = ev(Math.PI / 2);
  for (let j = N - 1; j >= 1; j--) {
    const cur = ev(Math.PI / 2 * (j / N) ** 1.5);
    if (prev.f * cur.f < 0) return illinois(ev, cur.phi, prev.phi, cur, prev);
    prev = cur;
  }
  for (const [lo, hi] of [[-Math.PI / 4, -1e-6], [Math.PI / 2, Math.PI - 1e-6]]) {
    const A = ev(lo), C = ev(hi);
    if (A.f * C.f < 0) return illinois(ev, lo, hi, A, C);
  }
  const phi = Math.atan2(1, lamR); return { ...ev(phi), a: 0, ap: 0, phi, failed: true };   // no bracket: unloaded fall-back
}

/**
 * Full rotor at tip-speed ratio lambda and collective pitch (deg, positive = towards feather).
 * Returns { Cp, Ct, CQ, span: [{ r, mu, c, twistDeg, phiDeg, alphaDeg, a, ap, Cl, Cd, F, W, dCp }...] }.
 * o: { n = 40 annuli, B = 3, pitchDeg = 0, chordScale = 1, polar = polar4412, loss = true (false switches the Prandtl factor off) }.
 */
export function solveRotor(lambda, o = {}) {
  const opt = { B: BLADE.B, R: BLADE.R, rHub: BLADE.rHub, pitchDeg: 0, polar: polar4412, ...o };
  const els = elements(o.n ?? 40, o.chordScale ?? 1), R = opt.R;
  let thrust = 0, torque = 0; const span = [];
  for (const e of els) {
    const r = (e.r0 + e.r1) / 2, lamR = lambda * r / R, s = solveElement(e, lamR, opt);
    const W2 = (1 - s.a) ** 2 + (lamR * (1 + s.ap)) ** 2;
    const dT = opt.B * e.mid.c * W2 * s.cn * e.dr / (Math.PI * R * R);          // thrust coefficient contribution
    const dQ = opt.B * e.mid.c * W2 * s.ct * r * e.dr / (Math.PI * R ** 3);     // torque coefficient contribution
    thrust += dT; torque += dQ;
    span.push({ r, mu: r / R, c: e.mid.c, twistDeg: e.mid.twistDeg, phiDeg: s.phi / DEG, alphaDeg: s.alpha / DEG, a: s.a, ap: s.ap, Cl: s.cl, Cd: s.cd, F: s.F, W: Math.sqrt(W2), dCp: lambda * dQ / (e.dr / R), failed: !!s.failed });
  }
  return { lambda, pitchDeg: opt.pitchDeg, Cp: lambda * torque, Ct: thrust, CQ: torque, span };
}

/** Cp(λ) and Ct(λ) at a fixed pitch: array of { lambda, Cp, Ct }. */
export function cpCurve(lams, pitchDeg = 0, o = {}) {
  return lams.map(l => { const s = solveRotor(l, { n: 24, ...o, pitchDeg }); return { lambda: l, Cp: s.Cp, Ct: s.Ct }; });
}
/** Optimum of Cp over λ (golden-section after a coarse scan). */
export function optimum(pitchDeg = 0, o = {}) {
  let best = { Cp: -1 }; const f = l => solveRotor(l, { n: 24, ...o, pitchDeg }).Cp;
  for (let l = 4; l <= 12; l += 0.5) { const c = f(l); if (c > best.Cp) best = { lambda: l, Cp: c }; }
  let a = best.lambda - 0.5, b = best.lambda + 0.5; const g = 0.6180339887;
  for (let i = 0; i < 24; i++) { const c = b - g * (b - a), d = a + g * (b - a); if (f(c) > f(d)) b = d; else a = c; }
  const l = (a + b) / 2; return { lambda: l, Cp: f(l) };
}

/** Betz–Joukowsky limit 16/27. */
export const BETZ = 16 / 27;
/** Ideal Cp of an actuator disc with axial induction a: 4a(1−a)². */
export const cpDisc = a => 4 * a * (1 - a) ** 2;
/** Ideal Ct of an actuator disc: 4a(1−a). */
export const ctDisc = a => 4 * a * (1 - a);

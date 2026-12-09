// Grid-side physics of chapter 5: two-bus power flow, P–V (nose) curves, the P–Q capability of the
// grid-side converter, and the characteristics of the reactive-power compensators.
// Pure functions, per unit unless the name says otherwise. Convention of twoBus(): (P, Q) is the power
// DRAWN at the receiving bus (a load); a generator injecting power uses negative P and Q.
import { DESIGN } from '../design.js';

// ---- complex numbers as [re, im] ------------------------------------------------------------
export const cadd = (a, b) => [a[0] + b[0], a[1] + b[1]];
export const csub = (a, b) => [a[0] - b[0], a[1] - b[1]];
export const cmul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
export const cconj = a => [a[0], -a[1]];
export const cabs = a => Math.hypot(a[0], a[1]);
export const carg = a => Math.atan2(a[1], a[0]);
export const cpol = (m, ang) => [m * Math.cos(ang), m * Math.sin(ang)];
export const cdiv = (a, b) => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };

// ---- two-bus system -----------------------------------------------------------------------------
/**
 * Source Vs behind Z = R + jX feeding a load S = P + jQ at the receiving bus.
 * |Vr|² solves  x² + (2(RP + XQ) − Vs²) x + (R² + X²)(P² + Q²) = 0,  x = |Vr|².
 * Both roots are returned; the larger one is the stable (normal) operating point.
 * Returns null beyond the nose (no real solution).
 */
export function twoBus({ Vs = 1, R, X, P, Q }) {
  const a = Vs * Vs - 2 * (R * P + X * Q), z2 = R * R + X * X, s2 = P * P + Q * Q;
  const disc = a * a - 4 * z2 * s2;
  if (disc < 0) return null;
  const rt = Math.sqrt(disc), x1 = (a + rt) / 2, x2 = (a - rt) / 2;
  if (x1 <= 0) return null;
  const V = Math.sqrt(x1), Vr = [V, 0], I = [P / V, -Q / V];      // I = conj(S / Vr)
  const Vsp = cadd(Vr, cmul([R, X], I));
  return { V, Vlow: x2 > 0 ? Math.sqrt(x2) : 0, I, Vr, Vs: Vsp, delta: carg(Vsp), Iabs: cabs(I), loss: R * (I[0] ** 2 + I[1] ** 2), qloss: X * (I[0] ** 2 + I[1] ** 2), dV: V - Vs, dVapprox: (R * P + X * Q) / V };
}
/** Approximate voltage drop ΔV ≈ (RP + XQ)/V (the quantity the chapter derives). */
export const dVapprox = (R, X, P, Q, V = 1) => (R * P + X * Q) / V;

/** Largest P (at a fixed ratio Q = P tanφ − Qinj0·0) before the discriminant turns negative. */
export function noseP({ Vs = 1, R, X, tanphi = 0, Qinj = 0 }) {
  const ok = P => twoBus({ Vs, R, X, P, Q: P * tanphi - Qinj });
  let lo = 0, hi = 1; while (ok(hi) && hi < 1e3) hi *= 2;
  for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; ok(m) ? lo = m : hi = m; }
  return lo;
}
/** P–V curve ("nose"): stable branch then unstable branch, as [P, V] points. Q = P tanφ − Qinj. */
export function pvCurve({ Vs = 1, R, X, tanphi = 0, Qinj = 0 }, n = 80) {
  const Pm = noseP({ Vs, R, X, tanphi, Qinj }), up = [], low = [];
  for (let i = 0; i <= n; i++) {
    const P = Pm * Math.sin(i / n * Math.PI / 2), r = twoBus({ Vs, R, X, P, Q: P * tanphi - Qinj }) || twoBus({ Vs, R, X, P: Pm, Q: Pm * tanphi - Qinj });
    up.push([P, r.V]); low.push([P, r.Vlow]);
  }
  return { Pmax: Pm, stable: up, unstable: low.reverse(), nose: [Pm, up[up.length - 1][1]], curve: up.concat(low) };
}

// ---- grid-side converter: P–Q capability ---------------------------------------------------------
/**
 * Spec of the grid-side converter of the 3 MW turbine from DESIGN.conv. Base: Sn = 3.3 MVA, Vb = 690 V.
 * Reachable converter line voltage with space-vector PWM in the linear range:  V_LL,max = km · Vdc / √2
 * (km ≤ 1 is the modulation margin kept for the current controller). X is the converter-to-terminal
 * reactance (LCL inductances Lf1 + Lf2 at grid frequency; the filter capacitor is neglected).
 */
export function converterSpec(o = {}) {
  const c = DESIGN.conv, Vb = DESIGN.pmsgR.VLL, Sn = c.Smax, f = o.f ?? 50, Zb = Vb * Vb / Sn;
  const Vdc = o.Vdc ?? c.Vdc, km = o.km ?? 0.95, L = o.L ?? (c.Lf1 + c.Lf2);
  return { Sn, Vb, Vdc, km, Imax: o.Imax ?? 1, X: o.X ?? 2 * Math.PI * f * L / Zb, Vcmax: km * Vdc / Math.SQRT2 / Vb, Pn: DESIGN.hawt.P / Sn };
}
/**
 * Capability at terminal voltage V (pu). Convention: P ≥ 0 generated, Q > 0 delivered to the grid (over-excited / capacitive).
 * Converter voltage Vc = V + jX·I:  P = V Vc sinδ / X,  Q = (V Vc cosδ − V²)/X
 *   current limit      P² + Q² ≤ (V Imax)²
 *   voltage limit      P² + (Q + V²/X)² ≤ (V Vcmax / X)²
 */
export function capability(spec, V, P) {
  const cur2 = (V * spec.Imax) ** 2 - P * P, vol2 = (V * spec.Vcmax / spec.X) ** 2 - P * P;
  if (cur2 < 0 || vol2 < 0) return { qmax: NaN, qmin: NaN, feasible: false, qcur: NaN, qvol: NaN };
  const qcur = Math.sqrt(cur2), qvol = -V * V / spec.X + Math.sqrt(vol2);
  return { qmax: Math.min(qcur, qvol), qmin: -qcur, qcur, qvol, feasible: true };
}
/** Largest P the converter can deliver at V (both limits meet at Q = qmin..). */
export function maxP(spec, V) { return Math.min(V * spec.Imax, V * spec.Vcmax / spec.X); }
export const pqFeasible = (spec, V, P, Q) => { const c = capability(spec, V, P); return c.feasible && Q <= c.qmax + 1e-9 && Q >= c.qmin - 1e-9; };
/** Boundary polygon of the feasible region at V: [[Q, P], ...] (Q on x, P on y), P ≥ 0. */
export function pqBoundary(spec, V, n = 90) {
  const Pm = maxP(spec, V), hi = [], lo = [];
  for (let i = 0; i <= n; i++) { const P = Pm * i / n, c = capability(spec, V, P); if (c.feasible) { hi.push([c.qmax, P]); lo.push([c.qmin, P]); } }
  return lo.concat(hi.reverse());
}

// ---- compensator characteristics ----------------------------------------------------------------
/** Fixed capacitor: Q = V² ω C  →  per unit  Q = Qn V² (falls with the square of the voltage). */
export const capacitorQ = (V, Qn) => Qn * V * V;
export const capacitorOfMvar = (Qn, Vll, f = 50) => Qn / (2 * Math.PI * f * Vll * Vll);   // C per phase-equivalent: Q = V² ω C (V = line-line, C delta-equivalent)
/** TCR susceptance vs firing angle α (π/2 = full conduction, π = off):  B = (2π − 2α + sin 2α)/(π X_L). */
export const tcrB = (alpha, XL) => (2 * Math.PI - 2 * alpha + Math.sin(2 * alpha)) / (Math.PI * XL);
/** Inverse: firing angle giving a wanted fraction b = B/B_full ∈ [0,1] (bisection). */
export function tcrAlpha(b) {
  let lo = Math.PI / 2, hi = Math.PI; const f = a => tcrB(a, 1) / tcrB(Math.PI / 2, 1);
  for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; f(m) > b ? lo = m : hi = m; }
  return (lo + hi) / 2;
}
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
/** Current limits [lowest (inductive), highest (capacitive)] of a device at voltage V (pu of its rating). */
export function compLimits(type, V, o = {}) {
  switch (type) {
    case 'cap': return [0, (o.Qn ?? 1) * V];
    case 'svc': return [-(o.Bl ?? 1) * V, (o.Bc ?? 1) * V];
    case 'statcom': return [-(o.Imax ?? 1), o.Imax ?? 1];
    case 'syncon': { const Xd = o.Xd ?? 1.7, Emax = o.Emax ?? 1 + Xd, Emin = o.Emin ?? 1 - 0.6 * Xd; return [-(V - Emin) / Xd, (Emax - V) / Xd]; }
  }
  return [0, 0];
}
/**
 * Steady-state V–I characteristics. I > 0 capacitive (current delivered to the bus), V in pu, I in pu of device rating.
 *  'cap'     I = Qn V                                   (straight line through the origin)
 *  'svc'     I = clamp((Vref − V)/Xs, −Bl V, +Bc V)     (control range with slope Xs, then constant susceptance)
 *  'statcom' I = clamp((Vref − V)/Xs, −Imax, +Imax)     (current limit: Q ∝ V at the limit)
 *  'syncon'  I = clamp((Vref − V)/Xs, −(V − Emin)/Xd, (Emax − V)/Xd)   (limits from the field current)
 */
export function compCurrent(type, V, o = {}) {
  if (type === 'cap') return (o.Qn ?? 1) * V;
  const [a, b] = compLimits(type, V, o);
  return clamp(((o.Vref ?? 1) - V) / (o.Xs ?? 0.03), a, b);
}
/** Typical response (dead time, first-order time constant, s): textbook orders of magnitude, marked "typical" in the page. */
export const COMP_TIMING = {
  cap: { delay: 0.5, tau: 0.03, tr: { tr: 'Anahtarlamalı kondansatör', en: 'Switched capacitor' } },
  svc: { delay: 0.02, tau: 0.02, tr: { tr: 'SVC (TCR+TSC)', en: 'SVC (TCR+TSC)' } },
  statcom: { delay: 0.005, tau: 0.004, tr: { tr: 'STATCOM', en: 'STATCOM' } },
  syncon: { delay: 0.0, tau: 0.06, tr: { tr: 'Senkron kompanzatör', en: 'Synchronous condenser' } }
};
/**
 * Quasi-static dip simulation. Thevenin source Vth(t) behind Xth = Qn/Ssc (pu on the device base Qn); the device
 * injects I(t) and V = Vth + Xth·I. The command is the static characteristic solved against the source; the realised
 * current follows it after a dead time and a first-order lag. Switched capacitor: four equal steps, one more step is
 * added once V < 0.95 pu has persisted for the dead time.  Returns { t, V, Q (pu of device rating), Xth }.
 */
export function simulateDip({ type, Ssc = 400e6, Qn = 30e6, Vdip = 0.6, t0 = 0.2, dur = 0.25, T = 1.5, dt = 0.001, Xs = 0.03 }) {
  const Xth = Qn / Ssc, tm = COMP_TIMING[type], n = Math.round(T / dt), t = [], V = [], Q = [];
  const dly = Math.max(0, Math.round(tm.delay / dt)), buf = new Array(dly).fill(0);
  let I = type === 'cap' ? 0.25 : 0, steps = 1, low = 0;
  for (let k = 0; k <= n; k++) {
    const time = k * dt, Vth = time >= t0 && time < t0 + dur ? Vdip : 1;
    let cmd;
    if (type === 'cap') {
      if (Vth / (1 - Xth * I) < 0.95) { low += dt; if (low >= tm.delay && steps < 4) { steps++; low = 0; } } else low = 0;
      cmd = steps * 0.25;
    } else {
      let Iv = (1 - Vth) / (Xs + Xth), Vk = Vth + Xth * Iv;
      for (let j = 0; j < 4; j++) { const [a, b] = compLimits(type, Vk); Iv = clamp(Iv, a, b); Vk = Vth + Xth * Iv; }
      buf.push(Iv); cmd = dly ? buf.shift() : Iv;
    }
    I += (cmd - I) * Math.min(1, dt / tm.tau);
    const Vk = type === 'cap' ? Vth / (1 - Xth * I) : Vth + Xth * I;
    t.push(time); V.push(Vk); Q.push(type === 'cap' ? I * Vk * Vk : I * Vk);
  }
  return { t, V, Q, Xth };
}

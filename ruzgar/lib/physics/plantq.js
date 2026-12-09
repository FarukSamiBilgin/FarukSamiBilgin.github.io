// Reactive-power balance of the 30 MW plant and the sizing of the substation compensation.
// Path of the power: turbine terminals (690 V) → turbine transformer → 34.5 kV collector cables → MV bus
// (compensator here) → main transformer → PCC (154 kV side). Convention: Q > 0 is delivered towards the grid (over-excited).
import { DESIGN } from '../design.js';
import { converterSpec, capability, maxP, twoBus } from './grid.js';

const F = DESIGN.farm, T = DESIGN.trafo, D = DESIGN.hawt.D;
export const PLANT = {
  nT: F.N, Pn: F.N * DESIGN.hawt.P / 1e6,                 // MW installed
  St: T.S / 1e6, ukT: T.uk, i0T: 0.005,                    // turbine transformer; i0 typical 0.5 % (not in DESIGN)
  Sm: F.mainTrafo.S / 1e6, ukM: F.mainTrafo.uk, i0M: 0.003, // main transformer; i0 typical 0.3 %
  P0T: T.P0 / 1e6, PkT: T.Pk / 1e6,
  len: F.cable.len / 1e3, c: F.cable.c_uF_per_km * 1e-6, x: F.cable.x_ohm_per_km, r: F.cable.r_ohm_per_km,   // km, F/km, Ω/km
  feeders: 2, chain: F.spacingCross * D / 1e3, Vmv: F.Vmv, f: 50
};
/**
 * Reactive-power capability of the plant at the PCC read from Fig. E.18.3 of the Turkish Elektrik Şebeke Yönetmeliği, Ek-18
 * (consolidated text incl. RG 21/1/2025-32789). In per unit of the installed power:
 *   P < 0.10          no reactive support required
 *   0.10 ≤ P ≤ 0.50   |Q| ≤ P · tan(acos 0.835)   (power factor 0.835, both directions)
 *   0.50 ≤ P ≤ 1.00   |Q| ≤ tan(acos 0.95) = 0.329
 */
export const GRID_CODE = { pfLow: 0.835, pfHigh: 0.95, pMin: 0.1, pKnee: 0.5 };
export function codeEnvelope(p, g = GRID_CODE) {
  if (p < g.pMin) return { over: 0, under: 0 };
  const q = p < g.pKnee ? p * Math.tan(Math.acos(g.pfLow)) : Math.tan(Math.acos(g.pfHigh));
  return { over: q, under: -q };
}

/** Collector cable: charging Q = V² ω C·len; series Σ 3 x' ℓ_k I_k² over the radial chain (two feeders, trunk + chain). */
export function cableQ({ S, V = 1, p = PLANT }) {
  const Vll = p.Vmv * V, w = 2 * Math.PI * p.f;
  const qchg = Vll * Vll * w * p.c * p.len / 1e6;                                  // Mvar
  const n = p.nT / p.feeders, It = S / p.nT * 1e6 / (Math.sqrt(3) * Vll);         // A per turbine, S: total MVA at the MV end
  const trunk = p.len / p.feeders - (n - 1) * p.chain;
  let sx = 0, sr = 0;
  for (let m = 1; m <= n; m++) { const l = m === n ? trunk : p.chain, I2 = (m * It) ** 2; sx += l * I2; sr += l * I2; }
  return { qchg, qser: 3 * p.x * sx * p.feeders / 1e6, pser: 3 * p.r * sr * p.feeders / 1e6 };
}

/**
 * Plant balance. P: total active power at the turbine terminals (MW); Qt: total turbine Q at the terminals (Mvar);
 * Qs: compensator at the MV bus (Mvar, + capacitive); V: voltage in pu (the same everywhere — drops inside the plant are neglected).
 * Transformer: Q = u_k S²/(S_n V²) + i_0 S_n V²  (series + magnetising), P_loss = P0 + Pk (S/S_n)².
 */
export function plantBalance({ P, Qt = 0, Qs = 0, V = 1, p = PLANT }) {
  const n = p.nT, S1 = Math.hypot(P / n, Qt / n);
  const qTt = n * (p.ukT * S1 * S1 / (p.St * V * V) + p.i0T * p.St * V * V), pTt = n * (p.P0T + p.PkT * (S1 / p.St) ** 2);
  const Pm = P - pTt, Qm = Qt - qTt, cab = cableQ({ S: Math.hypot(Pm, Qm), V, p });
  const Pmv = Pm - cab.pser, Qmv = Qm + cab.qchg - cab.qser + Qs, Smv = Math.hypot(Pmv, Qmv);
  const qM = p.ukM * Smv * Smv / (p.Sm * V * V) + p.i0M * p.Sm * V * V, pM = 0.0035 * p.Sm * (Smv / p.Sm) ** 2 + 0.0008 * p.Sm;   // main trafo losses: 0.35 % copper, 0.08 % iron (typical)
  return { Ppcc: Pmv - pM, Qpcc: Qmv - qM, qTrT: qTt, qTrM: qM, qChg: cab.qchg, qSer: cab.qser, Qt, Qs, Pmv, Qmv };
}

/** Turbine Q range (total of nT turbines, Mvar) at plant power P (MW) and terminal voltage V (pu): from the converter capability. */
export function turbineRange(P, V = 1, spec = converterSpec(), p = PLANT) {
  const pu = P / p.nT / (spec.Sn / 1e6), c = capability(spec, V, pu), S = spec.Sn / 1e6 * p.nT;
  return c.feasible ? { max: Math.max(0, c.qmax) * S, min: c.qmin * S, feasible: true } : { max: 0, min: 0, feasible: false };
}

function solveQs(target, f) {      // monotone f(Qs) = Qpcc, bisection for f = target
  let lo = -80, hi = 80;
  for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; f(m) < target ? lo = m : hi = m; }
  return (lo + hi) / 2;
}
/**
 * Compensator needed at the MV bus so that the PCC meets the grid-code envelope with the turbines at their capability.
 * Returns the per-P need (Mvar, ≥ 0 over-excited / ≤ 0 under-excited) and the sizes at voltage V.
 */
export function sizeCompensation({ V = 1, step = 0.05, spec = converterSpec(), p = PLANT, useTurbines = true } = {}) {
  const rows = [];
  for (let pu = 0.1; pu <= 1.0001; pu += step) {
    // at low voltage the converter current limit caps the power: the plant derates instead of leaving the capability
    const P = Math.min(pu * p.Pn, 0.999 * p.nT * spec.Sn / 1e6 * maxP(spec, V)), tr = useTurbines ? turbineRange(P, V, spec, p) : { max: 0, min: 0 }, env = codeEnvelope(P / p.Pn);
    const qOver = env.over * p.Pn, qUnder = env.under * p.Pn;
    // required PCC Q is evaluated at the PCC active power; P at the terminals is the plant power (≈ equal, losses < 1 %)
    const sOver = solveQs(qOver, q => plantBalance({ P, Qt: tr.max, Qs: q, V, p }).Qpcc);
    const sUnder = solveQs(qUnder, q => plantBalance({ P, Qt: tr.min, Qs: q, V, p }).Qpcc);
    rows.push({ pu, P, Pderated: P < pu * p.Pn - 1e-9, needOver: Math.max(0, sOver), needUnder: Math.min(0, sUnder), qOver, qUnder, turbMax: tr.max, turbMin: tr.min });
  }
  const over = Math.max(...rows.map(r => r.needOver)), under = Math.max(...rows.map(r => -r.needUnder));
  return { rows, over, under, atV: V,
    ratingOver: over / V,                       // STATCOM is current-limited: Q = V · I
    bankOver: over / (V * V)                    // fixed bank: Q = Qn V²
  };
}
/** Worst case over the 0.9 / 1.0 / 1.1 pu voltage band of the grid code. */
export function sizeWorst(o = {}) {
  const sets = [0.9, 1.0, 1.1].map(V => sizeCompensation({ ...o, V }));
  return { sets, statcomOver: Math.max(...sets.map(s => s.ratingOver)), statcomUnder: Math.max(...sets.map(s => s.under / s.atV)), bank: Math.max(...sets.map(s => s.bankOver)) };
}

/** Balance versus P for plots: turbines at unity power factor (Qt = 0) and the contributions. P in pu of installed. */
export function balanceCurve(V = 1, n = 40, p = PLANT) {
  const out = [];
  for (let i = 0; i <= n; i++) { const pu = i / n, b = plantBalance({ P: pu * p.Pn, V, p }); out.push({ pu, ...b, code: codeEnvelope(pu) }); }
  return out;
}

// ---- plant-level Q controller (chapter 5, S13) -----------------------------------------------------
/** Reference Q at the PCC (Mvar, + delivered) for the four modes. par: { Q, tanphi, Uset, db, droop, Qmax, qp }. */
export function qReference(mode, par, { P, U }) {
  switch (mode) {
    case 'q': return par.Q;
    case 'pf': return P * par.tanphi;
    case 'qu': {
      const u = U - par.Uset, a = Math.max(0, Math.abs(u) - par.db);
      return Math.max(-par.Qmax, Math.min(par.Qmax, -Math.sign(u) * a / par.droop * par.Qmax));
    }
    case 'qp': return par.qp * Math.max(0, (P / PLANT.Pn - 0.3) / 0.7);
  }
  return 0;
}
/** Share a total Q reference among units in proportion to the available capability. caps: [{ min, max }]. */
export function dispatchQ(Q, caps) {
  const side = Q >= 0 ? 'max' : 'min', tot = caps.reduce((s, c) => s + c[side], 0);
  if (!tot) return caps.map(() => 0);
  const k = Math.min(1, Q / tot);
  return caps.map(c => c[side] * k);
}
/** PCC voltage (pu) for plant injection (P, Q) in MW/Mvar, grid voltage Vg behind Ssc (MVA) with X/R. */
export function pccVoltage({ P, Q, Vg = 1, Ssc = F.pcc.Ssc / 1e6, XR = F.pcc.XR, Sb = PLANT.Pn }) {
  const z = Sb / Ssc, R = z / Math.sqrt(1 + XR * XR), X = XR * R;
  const r = twoBus({ Vs: Vg, R, X, P: -P / Sb, Q: -Q / Sb });
  return r ? r.V : 0;
}

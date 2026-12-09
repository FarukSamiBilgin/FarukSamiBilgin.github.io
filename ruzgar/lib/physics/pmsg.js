// Sizing of the permanent-magnet synchronous generators of the dossier (chapter 3). Pure functions, SI units.
//   designRadial  : 3 MW direct-drive, outer-rotor, radial-flux machine (DESIGN.pmsgR)
//   designAxial   : 50 kW double-rotor, coreless-stator axial-flux machine (DESIGN.pmsgA)
//   windingFactor : star of slots for any slots/poles combination, by direct phasor summation
//   dqCurrents, steadyState : dq model (motor convention, amplitude-invariant, peak values)
//   efficiencyMap, demagCheck, magnetCost
// Every coefficient marked TYPICAL is a textbook-class value, not a datasheet: change it in TYPICAL to see the effect.
import { DESIGN } from '../design.js';

export const MU0 = 4e-7 * Math.PI;

export const TYPICAL = {
  rhoCu20: 1.724e-8, alphaCu: 3.93e-3,   // copper resistivity at 20 degC and its temperature coefficient
  rhoFe: 7650, kFe: 0.95,                // lamination density (kg/m3) and stacking factor
  khFe: 0.0156, keFe: 1.69e-4,           // Steinmetz p = kh f B^2 + ke f^2 B^2 (W/kg): 2.7 W/kg at 50 Hz, 1.5 T (0.5 mm M270-class)
  feBuild: 1.4,                          // building factor on iron loss
  Bteeth: 1.7, Byoke: 1.5,               // design flux densities of teeth and yoke (T)
  rhoMag: 7500, sigmaMag: 0.7e6,         // NdFeB density (kg/m3) and conductivity (S/m)
  magSegment: 0.03,                      // magnet segment width against eddy currents (m)
  stray: 0.005, mech: 0.002,             // additional loss and generator friction/windage, share of rated output
  alphaBr: -0.0012,                      // dBr/Br per K, NdFeB (about -0.10 ... -0.12 %/K)
  Bknee20: 0.0, Bknee120: 0.15,           // knee flux density of a high-temperature grade at 20 and 120 degC (T), grade dependent
  endWinding: 0.3                        // end-winding leakage as a share of slot leakage
};

const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));
export const rhoCu = T => TYPICAL.rhoCu20 * (1 + TYPICAL.alphaCu * (T - 20));
const sq = x => x * x;

/* ---------------------------------------------------------------- winding */

const BELTS = [['A', 1], ['C', -1], ['B', 1], ['A', -1], ['C', 1], ['B', -1]];

/** Star of slots: top-layer phase and sign of every slot (belts of 60 deg centred on the phase axes),
 *  bottom layer = the coil that started `span` slots earlier, opposite sign. */
export function slotLayout(Q, poles, span) {
  const p = poles / 2, top = [], bot = new Array(Q);
  for (let i = 0; i < Q; i++) {
    const r = (i * p) % Q;                                   // slot vector angle = r/Q turn (electrical), integer arithmetic
    const idx = Math.floor((12 * r + Q) / (2 * Q)) % 6;
    top.push({ ph: BELTS[idx][0], s: BELTS[idx][1], deg: 360 * r / Q });
  }
  for (let i = 0; i < Q; i++) { const j = (i + span) % Q; bot[j] = { ph: top[i].ph, s: -top[i].s, deg: top[j].deg }; }
  return { Q, poles, span, top, bot, t: gcd(Q, p), balanced: Q % (3 * gcd(Q, p)) === 0 };
}

/** Winding factor of harmonic h (electrical order) of a double-layer winding with coil span `span` slots.
 *  Direct phasor sum of the coil EMFs of phase A over the slot vectors. */
export function windingFactor(Q, poles, span = null, h = 1) {
  const p = poles / 2, y = span ?? Math.max(1, Math.round(Q / poles));
  const L = slotLayout(Q, poles, y), th = i => 2 * Math.PI * p * i / Q;
  let re = 0, im = 0, n = 0;
  for (let i = 0; i < Q; i++) {
    const c = L.top[i]; if (c.ph !== 'A') continue;
    const a = th(i) * h, b = th(i + y) * h;
    re += c.s * (Math.cos(a) - Math.cos(b)); im += c.s * (Math.sin(a) - Math.sin(b)); n++;
  }
  return n ? Math.hypot(re, im) / (2 * n) : 0;
}
/** Distribution and pitch factors of an integer-slot winding (for the text): q = Q/(2 p m). */
export function kdkp(Q, poles, span) {
  const q = Q / (poles * 3), tauU = Q / poles;
  const kd = q % 1 === 0 && q >= 1 ? Math.sin(Math.PI / 6) / (q * Math.sin(Math.PI / (6 * q))) : NaN;
  return { q, kd, kp: Math.sin(Math.PI / 2 * span / tauU) };
}
/** Realisable series turns per phase: a parallel paths x Nc turns per coil. The smallest number of paths within 6 % of the
 *  required N is taken (fewest circulating-current problems); if none is within 6 %, the closest. */
export function realisableTurns(Q, Nreq) {
  const cpp = Q / 3, c = [];
  for (let a = 1; a <= cpp; a++) {
    if (cpp % a) continue;
    const Nc = Math.max(1, Math.round(Nreq * a / cpp)), N = Nc * cpp / a;
    c.push({ a, Nc, N, err: Math.abs(N - Nreq) / Nreq });
  }
  return c.find(x => x.err <= 0.06) || c.reduce((u, v) => (v.err < u.err ? v : u));
}

/* ---------------------------------------------------------------- air gap */

/** Carter factor of open slots on a gap g + hm/mur: kc = tau_s / (tau_s - gamma g_t). */
export function carter(tauS, b0, g, hm, mur) {
  const gt = g + hm / mur, r = b0 / gt, gam = r * r / (5 + r);
  return Math.min(tauS / (tauS - gam * gt), 1.6);
}
/** Flat-top air-gap flux density of one magnet over the effective gap kc g (T): Br hm / (hm + mur kc g). */
export const flatB = (Br, mur, hm, g, kc = 1) => Br * hm / (hm + mur * kc * g);
/** Harmonic n of the slotless radial flux density at the stator surface (planar Laplace solution, iron both sides, no leakage factor):
 *  B_n = 4/(n pi) sin(n alpha pi/2) Br / D_n,   D_n = cosh(k g_e) + mur sinh(k g_e) coth(k hm),  k = n pi / tau_p. */
export function harmonicB(n, Br, mur, hm, g, kc, tauP, alpha) {
  const k = n * Math.PI / tauP, ge = kc * g;
  return 4 / (n * Math.PI) * Math.sin(n * alpha * Math.PI / 2) * Br / (Math.cosh(k * ge) + mur * Math.sinh(k * ge) / Math.tanh(k * hm));
}

/* ---------------------------------------------------------------- dq model */

/** Currents for a given shaft torque T > 0 (generator): id = 0, or unity power factor at the terminals.
 *  Motor convention, peak values; iq < 0 when generating.  Unity pf: Q = 0 gives Ld id^2 + psi id + Lq iq^2 = 0 (R drops out). */
export function dqCurrents(mode, m, T) {
  let iq = -T / (1.5 * m.p * m.psiF), id = 0;
  if (mode === 'upf') {
    for (let k = 0; k < 30; k++) {
      const disc = sq(m.psiF) - 4 * m.Ld * m.Lq * iq * iq;
      if (disc < 0) return { id: NaN, iq, feasible: false };
      id = -2 * m.Lq * iq * iq / (m.psiF + Math.sqrt(disc));          // = (-psi + sqrt(disc)) / (2 Ld), written without the division by Ld
      iq = -T / (1.5 * m.p * (m.psiF + (m.Ld - m.Lq) * id));
    }
  }
  return { id, iq, feasible: true };
}
/** Steady state at electrical speed wE: v_d = R i_d - w Lq i_q, v_q = R i_q + w Ld i_d + w psi_f.
 *  Returns peak voltages, generator-side powers (P > 0 generating, Q > 0 delivering inductive power), angles. */
export function steadyState(m, wE, id, iq) {
  const vd = m.Rs * id - wE * m.Lq * iq, vq = m.Rs * iq + wE * m.Ld * id + wE * m.psiF;
  const Vpk = Math.hypot(vd, vq), Ipk = Math.hypot(id, iq);
  const P = -1.5 * (vd * id + vq * iq), Q = -1.5 * (vq * id - vd * iq);
  return { vd, vq, Vpk, Ipk, V: Vpk / Math.SQRT2, I: Ipk / Math.SQRT2, E: wE * m.psiF / Math.SQRT2, P, Q,
    delta: Math.atan2(vd, vq),                             // angle of V behind E (rad)
    cosphi: P / (1.5 * Vpk * Ipk || 1) };
}

/* ---------------------------------------------------------------- radial machine */

export const RADIAL = {
  ...DESIGN.pmsgR, P: DESIGN.hawt.P, nRpm: DESIGN.hawt.nRated, etaGen: 0.96,
  J: 3.0e6, kfill: 0.45, Tcu: 120, control: 'id0', Tmag: 120, wedge: 0.01
};

/** Size the radial machine. The required turns per phase are found so that the terminal voltage at rated power is VLL
 *  with id = 0 (the sizing control); the machine is then operated with the chosen control (id = 0 or unity power factor),
 *  which changes currents, voltage and losses but not the geometry. Turns are rounded to a realisable winding for the report only. */
export function designRadial(par = {}) {
  const d = { ...RADIAL, ...par }, T_ = TYPICAL;
  const Q = d.slots, poles = d.poles, p = poles / 2, r = d.Dg / 2, L = d.Lstk;
  const omega = d.nRpm * 2 * Math.PI / 60, wE = p * omega, f = p * d.nRpm / 60;
  const T = d.P / (d.etaGen * omega), sigma = T / (2 * Math.PI * r * r * L);
  const tauP = Math.PI * d.Dg / poles, tauS = Math.PI * d.Dg / Q;
  const span = d.span ?? Math.max(1, Math.round(Q / poles)), kw = windingFactor(Q, poles, span);
  const lay = slotLayout(Q, poles, span);
  const Vph = d.VLL / Math.sqrt(3);
  // slot geometry loop (kc depends on the slot opening, the opening on the tooth width, the tooth on B_g)
  let kc = 1.1, bt = 0, bs = 0, b0 = 0, Bflat = 0, B1 = 0, Phi1 = 0;
  for (let k = 0; k < 8; k++) {
    Bflat = flatB(d.Br, d.mur, d.hm, d.g, kc);
    bt = Math.min(0.8 * tauS, tauS * Bflat / (T_.kFe * T_.Bteeth)); bs = tauS - bt; b0 = bs;
    kc = carter(tauS, b0, d.g, d.hm, d.mur);
  }
  Bflat = flatB(d.Br, d.mur, d.hm, d.g, kc);
  B1 = harmonicB(1, d.Br, d.mur, d.hm, d.g, kc, tauP, d.magnetFrac);
  Phi1 = 2 / Math.PI * B1 * tauP * L;                                   // fundamental flux per pole
  const ge = kc * d.g + d.hm / d.mur;                                   // effective gap incl. magnet
  const lturn = 2 * L + 2.5 * span * tauS + 0.1;                        // mean turn length incl. end windings (rough)
  const LmPerN2 = 6 * MU0 * r * L * sq(kw) / (Math.PI * p * p * ge);   // 3-phase magnetising inductance / N^2
  const model = N => {                                                  // everything that depends on the turns
    const psiF = N * kw * Phi1;
    let m = { p, psiF, Ld: 0, Lq: 0, Rs: 0 }, cur, hs = 0.05, Ir = 0;
    for (let k = 0; k < 6; k++) {                                       // current <-> inductance/resistance
      cur = dqCurrents('id0', m, T);
      Ir = Math.hypot(cur.id, cur.iq) / Math.SQRT2;
      const Aslot = 6 * N * Ir / (d.J * d.kfill * Q); hs = Aslot / bs + d.wedge;
      const lamU = hs / (3 * bs), Lsl = 12 * MU0 * L * lamU * N * N / Q * (1 + T_.endWinding);
      const Lm = LmPerN2 * N * N;
      m = { p, psiF, Ld: Lm + Lsl, Lq: Lm + Lsl, Lm, Lsl, Rs: rhoCu(d.Tcu) * lturn * N * d.J / Ir, hs, Aslot, Ir };
    }
    return { m, cur };
  };
  let N = Vph / (wE * kw * Phi1 / Math.SQRT2);
  let res = model(N);
  for (let k = 0; k < 40; k++) {
    const ss = steadyState(res.m, wE, res.cur.id, res.cur.iq);
    const Nn = N * Vph / ss.V; if (Math.abs(Nn - N) < 1e-9 * N) { N = Nn; break; } N = Nn; res = model(N);
  }
  res = model(N);
  const m = res.m, cur = dqCurrents(d.control, m, T), ss = cur.feasible ? steadyState(m, wE, cur.id, cur.iq) : null;
  const Iop = cur.feasible ? Math.hypot(cur.id, cur.iq) / Math.SQRT2 : NaN;
  // yoke and masses
  const hy = Phi1 / (2 * T_.Byoke * L * T_.kFe), hs = m.hs;
  const Rso = r - hs, Rsi = Rso - hy;
  const mTeeth = Q * bt * hs * L * T_.rhoFe * T_.kFe, mYoke = Math.PI * (Rso * Rso - Rsi * Rsi) * L * T_.rhoFe * T_.kFe;
  const ri = r + d.g, ro = ri + d.hm, Vmag = d.magnetFrac * L * Math.PI * (ro * ro - ri * ri), mMag = Vmag * T_.rhoMag;
  const mCu = 3 * N * lturn * (m.Ir / d.J) * 8960;                       // 3 phases x N turns x turn length x area I/J
  const out = {
    ...d, p, r, omega, wE, f, T, sigma, tauP, tauS, span, kw, lay, kc, ge, Bflat, B1, Phi1, Nreq: N, lturn, psiF: m.psiF,
    Ld: m.Ld, Lq: m.Lq, Lm: m.Lm, Lsl: m.Lsl, Rs: m.Rs, Zbase: sq(d.VLL) / d.P,
    id: cur.id, iq: cur.iq, feasible: cur.feasible, Ir: Iop, Isize: m.Ir,
    slot: { bt, bs, b0, hs, hy, Aslot: m.Aslot, Bt: T_.Bteeth, By: T_.Byoke, Rso, Rsi },
    mass: { teeth: mTeeth, yoke: mYoke, magnet: mMag, copper: mCu, active: mTeeth + mYoke + mMag + mCu },
    turns: realisableTurns(Q, N), ss
  };
  if (ss) { out.V = ss.V; out.VLL_out = ss.V * Math.sqrt(3); out.E = ss.E; out.delta = ss.delta; out.cosphi = ss.cosphi; out.Pel = ss.P; out.Qm = ss.Q;
    out.Xpu = wE * m.Ld * Iop / Vph; out.Rpu = m.Rs * Iop / Vph; out.xd = wE * m.Ld; }
  out.loss = lossesRadial(out, d.nRpm, T);
  out.eta = ss ? (out.loss.Pshaft - out.loss.total) / out.loss.Pshaft : NaN;
  out.pu = { E: out.E / Vph, XI: out.Xpu };
  return out;
}

/** Losses at speed n (rpm) and shaft torque Tq (N m) for a designed machine (control mode of the design). */
export function lossesRadial(D, n, Tq, mode) {
  const T_ = TYPICAL, s = n / D.nRpm, wE = D.wE * s, omega = D.omega * s;
  const m = { p: D.p, psiF: D.psiF, Ld: D.Ld, Lq: D.Lq, Rs: D.Rs };
  const cur = dqCurrents(mode || D.control, m, Tq), Pshaft = omega * Tq;
  if (!cur.feasible) return { Pshaft, total: NaN, cu: NaN, fe: NaN, feH: 0, feE: 0, mag: 0, mech: 0, stray: 0, Pshaft0: Pshaft };
  const Ir = Math.hypot(cur.id, cur.iq) / Math.SQRT2, Iref = D.Isize || 1;
  const cu = 3 * D.Rs * Ir * Ir;
  const fe = (B, mass) => { const fq = wE / (2 * Math.PI); return { h: T_.khFe * fq * B * B * mass * T_.feBuild, e: T_.keFe * fq * fq * B * B * mass * T_.feBuild }; };
  const ft = fe(D.slot.Bt, D.mass.teeth), fy = fe(D.slot.By, D.mass.yoke);
  const feH = ft.h + fy.h, feE = ft.e + fy.e;
  // magnet eddy: ripple amplitude 0.5 beta B exp(-2 pi (g + hm/2)/tau_s) at the slot frequency Q n/60, loss density sigma (pi f d B)^2 / 6
  const beta = 1 - 1 / D.kc, Brip = 0.5 * beta * D.Bflat * Math.exp(-2 * Math.PI * (D.g + D.hm / 2) / D.tauS);
  const fs = D.slots * n / 60, vmag = D.mass.magnet / T_.rhoMag;
  const mag = T_.sigmaMag * sq(Math.PI * fs * T_.magSegment * Brip) / 6 * vmag;
  const mech = T_.mech * D.P * s, stray = T_.stray * D.P * sq(Ir / Iref) * s;
  return { Pshaft, cu, fe: feH + feE, feH, feE, mag, mech, stray, total: cu + feH + feE + mag + mech + stray };
}

/** Efficiency (electrical output / shaft input) on a speed x torque grid. n in rpm, torque as a fraction of rated. */
export function efficiencyMap(D, { nMin = 0.2, nMax = 1.05, tMin = 0.05, tMax = 1.1, nx = 40, ny = 30 } = {}) {
  const z = [], xs = [], ys = [];
  for (let i = 0; i <= nx; i++) xs.push(D.nRpm * (nMin + (nMax - nMin) * i / nx));
  for (let j = 0; j <= ny; j++) ys.push(tMin + (tMax - tMin) * j / ny);
  for (let j = 0; j <= ny; j++) { const row = [];
    for (let i = 0; i <= nx; i++) { const l = lossesRadial(D, xs[i], ys[j] * D.T); row.push(isFinite(l.total) ? Math.max(0, (l.Pshaft - l.total) / l.Pshaft) : NaN); }
    z.push(row); }
  return { xs, ys, z };
}

/** Demagnetisation check at magnet temperature Tmag (degC): worst case = three-phase short circuit, the whole d-axis
 *  armature MMF opposing the magnets. B = (Br hm/mur - mu0 F) / (kc g + hm/mur), compared with the knee flux density. */
export function demagCheck(D, Tmag = D.Tmag) {
  const T_ = TYPICAL, BrT = D.Br * (1 + T_.alphaBr * (Tmag - 20));
  const Bk = T_.Bknee20 + (T_.Bknee120 - T_.Bknee20) * (Tmag - 20) / 100;
  const Isc = D.psiF / D.Ld / Math.SQRT2, Ipk = Isc * Math.SQRT2;               // short-circuit current (rms, peak), R neglected
  const F = 3 * Math.SQRT2 * (D.psiF / D.Phi1) * Isc / (Math.PI * D.p);         // 3 sqrt2 N kw I / (pi p), N kw = psi_f / Phi1
  const den = D.kc * D.g + D.hm / D.mur;
  const B0 = (BrT * D.hm / D.mur) / den, Bmin = (BrT * D.hm / D.mur - MU0 * F) / den;
  return { BrT, B0, Bmin, Bknee: Bk, margin: Bmin - Bk, F, Isc, IscPu: Isc / D.Ir, ok: Bmin > Bk };
}
/** Magnet cost for a given price (currency/kg, an example) and its sensitivity to a price change. */
export const magnetCost = (mass, price, dPrice = 0) => ({ cost: mass * price, delta: mass * dPrice });

/* ---------------------------------------------------------------- axial machine */

export const AXIAL = {
  ...DESIGN.pmsgA, P: DESIGN.vawt.P, nRpm: DESIGN.vawt.nRated, etaGen: 0.88, mur: 1.05, magnetFrac: 0.7,
  J: 4.0e6, kfill: 0.5, Tcu: 120, clearance: 0.0015, legFrac: 0.4, wireD: 1.5e-3
};

/** Size the double-rotor coreless axial machine. The winding thickness follows from the copper area; it widens the magnetic gap,
 *  which lowers B and raises the turns: solved by iteration. */
export function designAxial(par = {}) {
  const d = { ...AXIAL, ...par }, T_ = TYPICAL, p = d.poles / 2, Q = d.coils;
  const omega = d.nRpm * 2 * Math.PI / 60, wE = p * omega, f = p * d.nRpm / 60;
  const T = d.P / (d.etaGen * omega), rm = (d.Do + d.Di) / 4, Adisc = Math.PI * (d.Do * d.Do - d.Di * d.Di) / 4;
  const sigma = T / (rm * Adisc);                                       // tangential stress on the disc area
  const tauPm = Math.PI * 2 * rm / d.poles, Apole = Adisc / d.poles;
  const span = d.span ?? 1, kw = windingFactor(Q, d.poles, span);
  const Vph = d.VLL / Math.sqrt(3);
  const legW = d.legFrac * Math.PI * 2 * rm / Q, Lrad = (d.Do - d.Di) / 2;
  let tw = 0.02, N = 100, res;
  for (let k = 0; k < 60; k++) {
    const gt = tw + 2 * d.clearance;
    const B1 = harmonicB(1, d.Br, d.mur, d.hm, gt / 2, 1, tauPm, d.magnetFrac);
    const Phi1 = 2 / Math.PI * B1 * Apole;                                // fundamental flux per pole through the sector area
    const ge = gt + 2 * d.hm / d.mur;
    const Lm = 6 * MU0 * sq(N * kw) * Apole / (Math.PI * Math.PI * p * ge);
    const psi = N * kw * Phi1;
    const iq = T / (1.5 * p * psi), Ir = iq / Math.SQRT2;
    const lturn = 2 * Lrad + Math.PI * (d.Do + d.Di) / Q;                 // two radial legs and the two end arcs
    const Rs = rhoCu(d.Tcu) * N * lturn * d.J / Ir;
    const X = wE * Lm, V = Math.hypot(wE * psi / Math.SQRT2 - Rs * Ir, X * Ir);
    const Nc = N / (Q / 3);                                               // turns per coil (one path)
    const twNew = (Nc * Ir / d.J) / (d.kfill * legW);                  // copper area of one coil side / (fill x leg width)
    res = { B1, Phi1, ge, Lm, psi, iq, Ir, Rs, X, V, lturn, Nc, gt };
    const tw1 = 0.5 * tw + 0.5 * twNew, N1 = N * Vph / V; if (Math.abs(tw1 - tw) < 1e-7 && Math.abs(N1 - N) < 1e-7 * N) { tw = tw1; N = N1; break; } tw = tw1; N = N1;
  }
  const Ir = res.Ir, cu = 3 * res.Rs * Ir * Ir;
  const vCu = 3 * N * res.lturn * Ir / d.J;                              // copper volume
  const eddy = 5.8e7 * sq(wE * res.B1 * d.wireD) / 16 * vCu;            // round wire in a transverse field, peak B1
  const stray = T_.stray * d.P, mech = T_.mech * 3 * d.P, mMag = 2 * d.magnetFrac * Adisc * d.hm * T_.rhoMag;
  const total = cu + eddy + stray + mech, Pshaft = d.P + total;
  const xOpt = 1 / Math.sqrt(3), x = d.Di / d.Do, tq = v => v * (1 - v * v);
  return { ...d, p, f, omega, wE, T, rm, Adisc, sigma, tauPm, Apole, kw, ...res, Nreq: N, tw, Vph, I: Ir, Ipk: Ir * Math.SQRT2,
    Xpu: res.X * Ir / Vph, Rpu: res.Rs * Ir / Vph, loss: { cu, eddy, stray, mech, total }, Pshaft: d.P + total, eta: d.P / Pshaft,
    magnetMass: mMag, copperMass: vCu * 8960, xOpt, x, torqueVsOpt: tq(x) / tq(xOpt), turnsPerCoil: res.Nc };
}
/** Torque of a double-rotor machine versus Di/Do for fixed Do and linear current density limited at the inner radius: T ~ x (1 - x^2). */
export const axialTorqueShape = x => x * (1 - x * x) / (1 / Math.sqrt(3) * (1 - 1 / 3));

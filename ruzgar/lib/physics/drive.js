// Average-value time-domain model of the whole 3 MW direct-drive PMSG chain (pure functions and a class, no DOM):
//   wind -> rotor (Cp(λ,β)) -> drivetrain (one or two masses) -> PMSG in dq -> machine-side converter with FOC
//   -> DC link (+ chopper) -> grid-side converter (voltage-oriented, SRF-PLL) -> filter and grid impedance -> stiff source.
// Everything electrical is an average-value model: the converters are controlled voltage sources behind a first-order
// delay T_d = 1.5/f_sw (the 1.5-sample computation + PWM delay of a digital controller), no switching ripple.
// Fixed-step RK4 on one state vector (dt = 100 µs); every PI integrator is a state; anti-windup by back-calculation.
// Sign conventions: machine in generator convention (currents out of the machine; i_q > 0 means braking torque and power
// delivered); grid side: current flows from the converter into the grid, v_pd along the d axis, P = 1.5 v_d i_d + 1.5 v_q i_q,
// Q = 1.5 v_q i_d - 1.5 v_d i_q, so Q = -1.5 V_d i_q when aligned (i_q < 0 exports reactive power, i.e. capacitive behaviour).
// Amplitude-invariant dq (peak values), hence the factor 3/2 in power.
// References: Yazdani & Iravani, Voltage-Sourced Converters in Power Systems (2010); Wu, Lang, Zargari, Kouro, Power Conversion
// and Control of Wind Energy Systems (2011); Teodorescu, Liserre, Rodriguez, Grid Converters for Photovoltaic and Wind Power
// Systems (2011). Cp fit: the widely used analytic form of Heier (Grid Integration of Wind Energy Conversion Systems, 1998),
// rescaled here (see CP_FIT) so that Cp,max = DESIGN.hawt.CpMax at λ = DESIGN.hawt.lambdaOpt; it is a stand-in, not the BEM result.
import { DESIGN } from '../design.js';

const SQ2 = Math.SQRT2, SQ3 = Math.sqrt(3), PI = Math.PI, TWO_PI = 2 * PI, DEG = PI / 180, RPM = TWO_PI / 60;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

// ---------------------------------------------------------------- aerodynamics
// Cp(λ, β) = c1 (c2/λi − c3 β − c4) e^(−c5/λi) + c6 λ,   1/λi = 1/(λ + 0.08 β) − 0.035/(β³ + 1)   (β in degrees)
// then λ is stretched and Cp scaled:  Cp(λ, β) = κ · Cp_raw(λ · λ0/λ_opt, β), with (λ0, Cp0) the maximum of Cp_raw at β = 0.
const C = { c1: 0.5176, c2: 116, c3: 0.4, c4: 5, c5: 21, c6: 0.0068 };
function cpRaw(lam, betaDeg) {
  const l = Math.max(lam, 0.05), ili = 1 / (l + 0.08 * betaDeg) - 0.035 / (betaDeg ** 3 + 1);
  return C.c1 * (C.c2 * ili - C.c3 * betaDeg - C.c4) * Math.exp(-C.c5 * ili) + C.c6 * l;
}
function cpMaxRaw() {
  let a = 4, b = 14; const g = (Math.sqrt(5) - 1) / 2;
  for (let i = 0; i < 80; i++) { const x1 = b - g * (b - a), x2 = a + g * (b - a); if (cpRaw(x1, 0) > cpRaw(x2, 0)) b = x2; else a = x1; }
  const l = (a + b) / 2; return { lam: l, cp: cpRaw(l, 0) };
}
const RAW = cpMaxRaw();
export const CP_FIT = { lamStretch: RAW.lam / DESIGN.hawt.lambdaOpt, scale: DESIGN.hawt.CpMax / RAW.cp, rawLam: RAW.lam, rawCp: RAW.cp };
/** Power coefficient, β in degrees. */
export function cp(lam, betaDeg) { return Math.max(0, CP_FIT.scale * cpRaw(lam * CP_FIT.lamStretch, betaDeg)); }

/** Aerodynamic torque (N m) of the rotor at rotor speed wr (rad/s), wind v (m/s), pitch beta (rad). */
export function aeroTorque(par, wr, v, beta) {
  const vv = Math.max(v, 0.5), lam = wr * par.R / vv;
  return 0.5 * par.rho * PI * par.R ** 3 * vv * vv * cp(lam, beta / DEG) / Math.max(lam, 0.1);
}
/** Pitch angle (rad) that holds Ta = Tref at speed wr and wind v, bisection on [0, 40°]; 0 if even β = 0 gives less torque. */
export function pitchFor(par, wr, v, Tref) {
  if (aeroTorque(par, wr, v, 0) <= Tref) return 0;
  let a = 0, b = 40 * DEG;
  for (let i = 0; i < 60; i++) { const m = (a + b) / 2; if (aeroTorque(par, wr, v, m) > Tref) a = m; else b = m; }
  return (a + b) / 2;
}

// ---------------------------------------------------------------- parameters and tuning
/**
 * Parameters of the 3 MW chain from DESIGN. Items marked "typical" are not in DESIGN and are not measurements.
 * R_s, L_d, L_q, ψ_f come from DESIGN.pmsgR (derived in chapter 3 from the machine geometry); if psiF is null, ψ_f = √2 (V_LL/√3) / (2π f_rated).
 */
export function makeParams(over = {}) {
  const h = DESIGN.hawt, g = DESIGN.pmsgR, c = DESIGN.conv, tr = DESIGN.trafo, fm = DESIGN.farm;
  const R = h.D / 2, p = g.poles / 2, wg = TWO_PI * 50;                                    // 50 Hz grid (typical, Turkey / Europe)
  const Zb = tr.V1 ** 2 / c.Smax;                                                           // base impedance of the converter at 690 V
  const rT = tr.Pk / tr.S, xT = Math.sqrt(tr.uk ** 2 - rT ** 2);                            // turbine transformer, per unit on S_trafo
  const xS = fm.mainTrafo.uk * c.Smax / fm.mainTrafo.S + c.Smax / fm.pcc.Ssc, rS = xS / fm.pcc.XR;  // main transformer + grid, on Smax
  const par = {
    rho: DESIGN.site.rho, R, A: PI * R * R, lamOpt: h.lambdaOpt, CpMax: h.CpMax,
    // drivetrain (typical for a 3 MW direct-drive class machine; no manufacturer data)
    Jr: 1.8e7, Jg: 4.0e5, Ks: 1.0e8, Ds: 2.5e5, twoMass: false,
    wRated: h.nRated * RPM, wMin: 5 * RPM, Prated: h.P / 0.965,                            // shaft-side power reference: 3 MW at the grid + ~3.5 % modelled copper loss
    betaMax: 25 * DEG, pitchTau: 0.3, pitchRate: 5 * DEG,                                  // pitch actuator: first order + rate limit (typical)
    // PMSG (DESIGN.pmsgR) — see report(): L_d, L_q as given by DESIGN
    p, psi: g.psiF ?? SQ2 * g.VLL / SQ3 / (TWO_PI * g.fRated), Rs: g.Rs, Ld: g.Ld, Lq: g.Lq, LsScale: 1,
    // converter (DESIGN.conv)
    fsw: c.fsw, Td: 1.5 / c.fsw, Vdc: c.Vdc, Cdc: c.Cdc, Smax: c.Smax, Vn: tr.V1,
    Lf: c.Lf1 + c.Lf2, Rf: (wg * (c.Lf1 + c.Lf2)) / 50,                                      // filter resistance: quality factor 50 (typical)
    Lg: (xT * Zb * (c.Smax / tr.S) + xS * Zb) / wg, Rg: (rT * Zb * (c.Smax / tr.S) + rS * Zb), Zscale: 1,
    wgrid: wg, IcapMax: 1.0, ImMax: 1.1, mMax: 0.97,
    // chopper (average duty model): switches in at 1.12 V_dc* over a 20 V band, resistor sized for S_max (typical)
    VchOn: 1.12 * c.Vdc, VchBand: 20, PchMax: c.Smax,
    // supervisory
    mppt: 'opt', idMode: 'zero', Qref: 0, kfac: 2.0, vDb: 0.9, qPrio: true, ffDc: 1, pllErr0: 0,
    po: { Tp: 3, dw: 0.04 }, fc: 1, wv: 80, wp: 0.5, zeta: 0.8, wpll: 100,
    dip: { t0: 1e9, dur: 0, depth: 0, jump: 0 }
  };
  Object.assign(par, over);
  par.Vhat = SQ2 * par.Vn / SQ3;                                // peak phase voltage at the PCC, 563.4 V
  par.In = par.Smax * SQ2 / (SQ3 * par.Vn);                     // peak rated converter current, 3.905 kA
  par.Ptot = par.Jr + par.Jg;
  par.kopt = 0.5 * par.rho * PI * par.R ** 5 * par.CpMax / par.lamOpt ** 3;      // optimal-torque constant
  par.Rch = par.Vdc ** 2 / par.PchMax;
  tune(par);
  return par;
}

/**
 * PI gains, all closed-form (formulas on the chapter page):
 *   current loops (technical optimum / internal-model with the converter delay as the small time constant T_d):
 *       plant 1/(R + sL) · 1/(1 + sT_d);  PI zero cancels the electrical pole:  k_p = α_c L,  k_i = α_c R,  α_c = f_c/(2 T_d)
 *       (f_c = 1 is the technical optimum, phase margin ≈ 65°; the multiplier f_c is the slider).
 *   DC link, C V* dV/dt = P_in − 1.5 V_d i_d (linearised): second order with ω_v, ζ:
 *       k_pv = 2 ζ ω_v (C V*) / (1.5 V̂),  k_iv = ω_v² (C V*) / (1.5 V̂).
 *   PLL (SRF), v_q normalised by V̂: δ' = k_pl v_q + ξ, ξ' = k_il v_q:  k_pl = 2 ζ ω_n,  k_il = ω_n².
 *   speed loop for TSR and P&O: J ω' = Ta − T_e*, T_e* = k_ps e + ξ: k_ps = 2 ζ ω_s J,  k_is = ω_s² J.
 *   pitch loop at rated speed (β from ω error, linearised: J ω' = a δω + b δβ; a = ∂Ta/∂ω + P/ω², b = ∂Ta/∂β < 0):
 *       k_pp = (2 ζ ω_p J + a)/|b|,  k_ip = J ω_p²/|b|,  scheduled by GS(β) = 1/(1 + β/β_k), β_k fitted to |b(β)|.
 */
export function tune(par) {
  const k = {}, Ld = par.Ld * par.LsScale, Lq = par.Lq * par.LsScale, ac = par.fc / (2 * par.Td);
  k.ac = ac; k.kpd = ac * Ld; k.kid = ac * par.Rs; k.kpq = ac * Lq; k.kiq = ac * par.Rs;
  k.kpg = ac * par.Lf; k.kig = ac * par.Rf;
  k.kpv = 2 * par.zeta * par.wv * par.Cdc * par.Vdc / (1.5 * par.Vhat); k.kiv = par.wv ** 2 * par.Cdc * par.Vdc / (1.5 * par.Vhat);
  k.kpl = 2 * 0.707 * par.wpll; k.kil = par.wpll ** 2;
  const J = par.Ptot, ws = 1.0; k.kps = 2 * 0.9 * ws * J; k.kis = ws * ws * J;
  // pitch: sensitivities at rated speed, at the wind speed where β = 0 just gives the rated torque
  const Tr = par.Prated / par.wRated, wr = par.wRated, d = 1e-3;
  let a = 8, b = 20; for (let i = 0; i < 60; i++) { const m = (a + b) / 2; if (aeroTorque(par, wr, m, 0) > Tr) b = m; else a = m; }
  const v0 = (a + b) / 2, sens = (v, bt) => ({
    a: (aeroTorque(par, wr + d, v, bt) - aeroTorque(par, wr - d, v, bt)) / (2 * d) + par.Prated / wr ** 2,
    b: (aeroTorque(par, wr, v, bt + 0.1 * DEG) - aeroTorque(par, wr, v, bt - 0.1 * DEG)) / (0.2 * DEG)
  });
  const s0 = sens(v0, 0); k.vRated = v0;
  let sx = 0, sy = 0, n = 0;                                    // fit |b|/|b0| = 1 + β/β_k over v = 12..22 m/s
  for (let v = 12; v <= 22; v += 2) { const bt = pitchFor(par, wr, v, Tr), r = Math.abs(sens(v, bt).b / s0.b) - 1; sx += bt * bt; sy += bt * r; n++; }
  k.betaK = sx / sy;                                             // least squares through the origin of r = β/β_k
  k.kpp = (2 * 0.7 * par.wp * J + s0.a) / Math.abs(s0.b); k.kip = J * par.wp ** 2 / Math.abs(s0.b);
  k.a0 = s0.a; k.b0 = s0.b;
  par.k = k; return k;
}

/** MTPA d-axis current (generator convention, ≥ 0) for q-current iq and saliency Lq > Ld; 0 for a surface-magnet machine. */
export function mtpa(psi, Ld, Lq, iq) {
  const dL = Lq - Ld; if (dL <= 1e-9) return 0;
  return Math.sqrt(psi * psi / (4 * dL * dL) + iq * iq) - psi / (2 * dL);
}

/** Consistency report of the design numbers (used by the page and the tests). */
export function report(par = makeParams()) {
  const we = par.p * par.wRated, Tr = par.Prated / par.wRated, iq = Tr / (1.5 * par.p * par.psi);
  const vd = we * par.Lq * iq, vq = we * par.psi, vt = Math.hypot(vd, vq), vlim = par.mMax * par.Vdc / SQ3;
  const idFW = Math.max(0, (we * par.psi - Math.sqrt(Math.max(vlim ** 2 - vd ** 2, 0))) / (we * par.Ld));
  return {
    psi: par.psi, p: par.p, we, Tr, iq, iqRms: iq / SQ2, xdPu: we * par.Ld * iq / par.Vhat, vtMax: vt, vlim, idFW, Itot: Math.hypot(idFW, iq),
    JtotEnergyMJ: 0.5 * par.Ptot * par.wRated ** 2 / 1e6, H: 0.5 * par.Ptot * par.wRated ** 2 / par.Smax, vRated: par.k.vRated,
    kopt: par.kopt, EdcKJ: 0.5 * par.Cdc * par.Vdc ** 2 / 1e3, tDc: 0.5 * par.Cdc * par.Vdc ** 2 / par.Prated,
    Lg: par.Lg, Rg: par.Rg
  };
}

// ---------------------------------------------------------------- wind
function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
/**
 * Wind speed at the rotor as a function of time. spec: { kind: 'const'|'step'|'ramp'|'gust'|'turb', v0, v1, t0, dur, I, tau, seed }
 *   step: v0 → v1 at t0 (0.5 s smoothing); ramp: linear over dur; gust: v0 + (v1 − v0)/2 (1 − cos 2π(t − t0)/dur) ("1−cos" gust);
 *   turb: v0 + Ornstein–Uhlenbeck noise, σ = I v0, correlation time tau (typical 4 s for a rotor-averaged wind), fixed seed.
 */
export function makeWind(spec) {
  const s = { kind: 'const', v0: 10, v1: 10, t0: 0, dur: 1, I: 0.1, tau: 4, seed: 1, ...spec }, dtn = 0.05;
  if (s.kind === 'turb') {
    const rnd = mulberry32(s.seed), a = Math.exp(-dtn / s.tau), sg = s.I * s.v0, buf = [0];
    const gauss = () => { let u = 0; for (let i = 0; i < 6; i++) u += rnd(); return (u - 3) * Math.SQRT2; };  // ≈ N(0,1): Irwin–Hall(6) scaled
    return t => {
      const k = Math.max(0, t) / dtn;
      while (buf.length < k + 2) buf.push(a * buf[buf.length - 1] + sg * Math.sqrt(1 - a * a) * gauss());
      const i = Math.floor(k), f = k - i; return Math.max(1, s.v0 + buf[i] * (1 - f) + buf[i + 1] * f);
    };
  }
  return t => {
    if (s.kind === 'step') return s.v0 + (s.v1 - s.v0) * clamp((t - s.t0) / 0.5 + 0.5, 0, 1);
    if (s.kind === 'ramp') return s.v0 + (s.v1 - s.v0) * clamp((t - s.t0) / s.dur, 0, 1);
    if (s.kind === 'gust') { const u = (t - s.t0) / s.dur; return u < 0 || u > 1 ? s.v0 : s.v0 + 0.5 * (s.v1 - s.v0) * (1 - Math.cos(TWO_PI * u)); }
    return s.v0;
  };
}
/** Named scenarios of the simulations. */
export const SCENARIOS = {
  step: { kind: 'step', v0: 8, v1: 11, t0: 2 },
  gust: { kind: 'gust', v0: 9, v1: 14, t0: 3, dur: 8 },
  turb: { kind: 'turb', v0: 9, I: 0.12, tau: 4, seed: 7 },
  above: { kind: 'gust', v0: 13, v1: 18, t0: 4, dur: 10 },
  const8: { kind: 'const', v0: 8 }, const12: { kind: 'const', v0: 12 }
};

// ---------------------------------------------------------------- the model
const N = 29;   // state vector length
/*
 x: 0 ω_r  1 ω_g  2 θ_twist  3 β  4 ξ_pitch  5 ξ_speed   6 i_d  7 i_q (machine)  8 v_d  9 v_q (machine converter, delayed)
    10 ξ_md  11 ξ_mq   12 V_dc   13 i_gd  14 i_gq (grid current, true grid frame)  15 v_cd  16 v_cq (grid converter, delayed)
    17 ξ_gd  18 ξ_gq  19 ξ_v  20 δ (PLL angle − grid angle)  21 ξ_pll  22 V_m (filtered PCC voltage, pu)  23 P_filtered (P&O)
    24 E_chop  25 E_aero  26 E_grid  27 E_loss   (energies, J)   28 ω_g filtered (for the inertia compensation of P&O)
*/
export class DriveModel {
  constructor(opts = {}) {
    this.par = opts.par || makeParams();
    this.scn = opts.wind || SCENARIOS.step; this.wind = makeWind(this.scn);
    this.dt = opts.dt || 100e-6; this.settle = opts.settle ?? 0.4; this.logDt = opts.logDt || 0.01;
    this.o = {}; this.reset();
  }
  setWind(spec) { this.scn = spec; this.wind = makeWind(spec); }
  reset() {
    const P = this.par; tune(P);
    this.x = new Float64Array(N); this.k = [0, 1, 2, 3].map(() => new Float64Array(N)); this.tmp = new Float64Array(N);
    this.t = -this.settle; this.log = { t: [] }; this.nextLog = 0;
    this.po = { wref: 0, dir: 1, Plast: 0, next: 0 };
    this._init(); this.step(Math.round(this.settle / this.dt)); this.t = 0;
    const x = this.x; x[24] = x[25] = x[26] = x[27] = 0; this.po.next = P.po.Tp; this.po.Plast = 0;
  }
  _init() {
    const P = this.par, K = P.k, x = this.x, v0 = this.wind(0), we0 = P.wRated;
    let w0 = clamp(P.lamOpt * v0 / P.R, P.wMin, P.wRated), Te0, b0 = 0;
    if (v0 > K.vRated) { w0 = P.wRated; Te0 = P.Prated / w0; b0 = pitchFor(P, w0, v0, Te0); } else Te0 = aeroTorque(P, w0, v0, 0);
    this.po.wref = w0;
    x[0] = x[1] = w0; x[3] = b0; x[4] = b0; x[5] = Te0;
    const iq = Te0 / (1.5 * P.p * P.psi), we = P.p * w0, Ld = P.Ld * P.LsScale, Lq = P.Lq * P.LsScale, vlim = P.mMax * P.Vdc / SQ3;
    const id = Math.min(Math.max(0, (we * P.psi - Math.sqrt(Math.max(vlim * vlim - (we * Lq * iq) ** 2, 0))) / (we * Ld)), P.ImMax * P.In);
    x[6] = id; x[7] = iq; x[10] = P.Rs * id; x[11] = P.Rs * iq; x[8] = we * Lq * iq - P.Rs * id; x[9] = we * P.psi - we * Ld * id - P.Rs * iq;
    x[12] = P.Vdc; x[22] = 1; x[23] = Te0 * w0; x[28] = w0; x[20] = P.pllErr0;
    const Pg = Te0 * w0, igd = Pg / (1.5 * P.Vhat); x[13] = igd; x[14] = 0; x[17] = P.Rf * igd; x[15] = P.Vhat + P.Rf * igd; x[16] = P.wgrid * P.Lf * igd;
  }
  /** Gridside source voltage (peak phase) and angle jump at time t. */
  _grid(t) {
    const d = this.par.dip; let f = 0;
    if (d.depth > 0) f = clamp((t - d.t0) / 5e-4, 0, 1) * (1 - clamp((t - d.t0 - d.dur) / 5e-4, 0, 1));
    return { E: this.par.Vhat * (1 - d.depth * f), phi: d.jump * DEG * f };
  }
  /** Derivatives dx = f(x, t); also fills this.o with the derived signals of the evaluation point. */
  deriv(x, t, dx) {
    const P = this.par, K = P.k, o = this.o, td = P.Td, we = P.p * (P.twoMass ? x[1] : x[0]);
    const v = this.wind(t), wr = x[0], wgm = P.twoMass ? x[1] : x[0], beta = x[3];
    // ---------------- machine-side reference: MPPT torque, current references (FOC)
    const Tr = P.Prated / P.wRated, Tlim = Math.min(P.Prated / Math.max(wgm, 0.3), 1.1 * Tr);
    let Tun, ws = 0, es = 0;
    if (P.mppt === 'opt') Tun = P.kopt * wgm * wgm;
    else {
      ws = clamp(P.mppt === 'tsr' ? P.lamOpt * v / P.R : this.po.wref, P.wMin, 1.1 * P.wRated); es = wgm - ws;
      Tun = K.kps * es + x[5];
    }
    const Tref = clamp(Tun, 0, Tlim);
    dx[5] = P.mppt === 'opt' ? 0 : K.kis * es + (Tref - Tun) * K.kis / K.kps;
    const Ld = P.Ld * P.LsScale, Lq = P.Lq * P.LsScale, psi = P.psi, pp = P.p;
    let iqr = Tref / (1.5 * pp * psi), idr = 0;
    if (P.idMode === 'mtpa') { for (let i = 0; i < 3; i++) { idr = mtpa(psi, Ld, Lq, iqr); iqr = Tref / (1.5 * pp * (psi + (Lq - Ld) * idr)); } }
    const vlim = P.mMax * x[12] / SQ3;
    if (we > 1) idr = Math.max(idr, (we * psi - Math.sqrt(Math.max(vlim * vlim - (we * Lq * iqr) ** 2, 0))) / (we * Ld));      // field weakening: voltage ellipse
    const Im = P.ImMax * P.In; idr = Math.min(idr, Im); iqr = Math.min(iqr, Math.sqrt(Im * Im - idr * idr));
    // ---------------- machine-side current control (PI + decoupling), converter limit and anti-windup
    const id = x[6], iq = x[7], ed = idr - id, eq = iqr - iq, ud = K.kpd * ed + x[10], uq = K.kpq * eq + x[11];
    let vdr = we * Lq * iq - ud, vqr = we * psi - we * Ld * id - uq;
    const vmax = Math.max(vlim, 1), mag = Math.hypot(vdr, vqr), sc = mag > vmax ? vmax / mag : 1, vds = vdr * sc, vqs = vqr * sc;
    dx[10] = K.kid * ed + (vdr - vds) * K.kid / K.kpd; dx[11] = K.kiq * eq + (vqr - vqs) * K.kiq / K.kpq;     // back-calculation, T_t = T_i
    dx[8] = (vds - x[8]) / td; dx[9] = (vqs - x[9]) / td;
    dx[6] = (-P.Rs * id + we * Lq * iq - x[8]) / Ld; dx[7] = (-P.Rs * iq - we * Ld * id + we * psi - x[9]) / Lq;
    const Te = 1.5 * pp * (psi * iq + (Lq - Ld) * id * iq), Pm = 1.5 * (x[8] * id + x[9] * iq), Ta = aeroTorque(P, wr, v, beta);
    // ---------------- drivetrain
    if (P.twoMass) {
      const Tsh = P.Ks * x[2] + P.Ds * (wr - x[1]);
      dx[0] = (Ta - Tsh) / P.Jr; dx[1] = (Tsh - Te) / P.Jg; dx[2] = wr - x[1];
    } else { dx[0] = (Ta - Te) / P.Ptot; dx[1] = dx[0]; dx[2] = 0; }
    // ---------------- pitch controller (above rated) and actuator
    const eP = wgm - P.wRated, GS = 1 / (1 + beta / K.betaK), bun = GS * K.kpp * eP + x[4], bref = clamp(bun, 0, P.betaMax);
    dx[4] = GS * K.kip * eP + (bref - bun) / 1.0;
    dx[3] = clamp((bref - x[3]) / P.pitchTau, -P.pitchRate, P.pitchRate);
    // ---------------- grid and filter (true grid frame), PCC voltage
    const wgd = P.wgrid, g = this._grid(t), ed_ = g.E * Math.cos(g.phi), eq_ = g.E * Math.sin(g.phi);
    const Lg = P.Lg * P.Zscale, Rg = P.Rg * P.Zscale, Lt = P.Lf + Lg, Rt = P.Rf + Rg;
    const igd = x[13], igq = x[14];
    const dId = (x[15] - ed_ - Rt * igd + wgd * Lt * igq) / Lt, dIq = (x[16] - eq_ - Rt * igq - wgd * Lt * igd) / Lt;
    dx[13] = dId; dx[14] = dIq;
    const vpd = ed_ + Rg * igd - wgd * Lg * igq + Lg * dId, vpq = eq_ + Rg * igq + wgd * Lg * igd + Lg * dIq;
    // ---------------- SRF-PLL and measurements in the PLL frame
    const cd = Math.cos(x[20]), sd = Math.sin(x[20]);
    const vcd_ = vpd * cd + vpq * sd, vcq_ = -vpd * sd + vpq * cd, icd = igd * cd + igq * sd, icq = -igd * sd + igq * cd;
    const vqn = vcq_ / P.Vhat, wl = clamp((Math.hypot(vcd_, vcq_) / P.Vhat - 0.15) / 0.1, 0, 1);      // PLL freezes below 0.15 pu (typical practice)
    const dpll = wl * K.kpl * vqn + x[21], wpll = wgd + dpll;
    dx[20] = dpll; dx[21] = wl * K.kil * vqn;
    const Vmag = Math.hypot(vcd_, vcq_) / P.Vhat; dx[22] = (Vmag - x[22]) / 0.002;
    // ---------------- grid-side references: DC-link PI + feed-forward -> i_d*, reactive current -> i_q*, limit with priority
    const Vdc = Math.max(x[12], 50), eV = Vdc - P.Vdc, Icap = P.IcapMax * P.In;
    const idff = Math.min(P.ffDc * Pm / (1.5 * Math.max(vcd_, 0.2 * P.Vhat)), Icap), idun = idff + K.kpv * eV + x[19];
    const Vm = x[22];
    let iqc = -(P.Qref * P.Smax / (1.5 * P.Vhat * Math.max(Vm, 0.5)) + P.kfac * Math.max(0, P.vDb - Vm) * P.In), idc;
    if (P.qPrio) { iqc = clamp(iqc, -Icap, Icap); idc = clamp(idun, -Math.sqrt(Icap * Icap - iqc * iqc), Math.sqrt(Icap * Icap - iqc * iqc)); }
    else { idc = clamp(idun, -Icap, Icap); const iqm = Math.sqrt(Icap * Icap - idc * idc); iqc = clamp(iqc, -iqm, iqm); }
    dx[19] = (idun - idc) * eV > 0 ? 0 : K.kiv * eV;                      // conditional integration while the current limit is active
    // ---------------- grid-side current control with decoupling and PCC-voltage feed-forward
    const egd = idc - icd, egq = iqc - icq, ugd = K.kpg * egd + x[17], ugq = K.kpg * egq + x[18];
    const vcd0 = vcd_ - wpll * P.Lf * icq + ugd, vcq0 = vcq_ + wpll * P.Lf * icd + ugq;
    const vmg = Vdc / SQ3, mg = Math.hypot(vcd0, vcq0), sg = mg > vmg ? vmg / mg : 1, vcds = vcd0 * sg, vcqs = vcq0 * sg;
    dx[17] = K.kig * egd + (vcds - vcd0) * K.kig / K.kpg; dx[18] = K.kig * egq + (vcqs - vcq0) * K.kig / K.kpg;
    dx[15] = (vcds * cd - vcqs * sd - x[15]) / td; dx[16] = (vcds * sd + vcqs * cd - x[16]) / td;
    // ---------------- DC link and chopper
    const Pc = 1.5 * (x[15] * igd + x[16] * igq), duty = clamp((Vdc - P.VchOn) / P.VchBand, 0, 1), Pch = duty * Vdc * Vdc / P.Rch;
    dx[12] = (Pm - Pc - Pch) / (P.Cdc * Vdc);
    // ---------------- low-pass of grid power (P&O) and energy accumulators for the balance
    const Ppcc = 1.5 * (vpd * igd + vpq * igq), Qpcc = 1.5 * (vpq * igd - vpd * igq);
    dx[23] = (Ppcc - x[23]) / 0.1; dx[28] = (wgm - x[28]) / 0.1;
    dx[24] = Pch; dx[25] = Ta * wr; dx[26] = Ppcc; dx[27] = 1.5 * P.Rs * (id * id + iq * iq) + 1.5 * P.Rf * (igd * igd + igq * igq);
    o.t = t; o.v = v; o.wr = wr; o.wg = wgm; o.lam = wr * P.R / Math.max(v, 0.5); o.beta = beta; o.cp = cp(o.lam, beta / DEG); o.Ta = Ta; o.Te = Te; o.Tref = Tref;
    o.id = id; o.iq = iq; o.idr = idr; o.iqr = iqr; o.Vdc = x[12]; o.Pm = Pm; o.Ppcc = Ppcc; o.Qpcc = Qpcc; o.Pch = Pch; o.Pc = Pc; o.Pa = Ta * wr;
    o.Vpcc = Vmag; o.Egrid = g.E / P.Vhat; o.igd = icd; o.igq = icq; o.idc = idc; o.iqc = iqc; o.delta = x[20]; o.vmag = Math.hypot(x[8], x[9]) / (P.Vdc / SQ3);
    o.Vpd = vcd_ / P.Vhat; o.Ipcc = Math.hypot(icd, icq) / P.In; o.ws = ws; o.vs = sc; o.vsg = sg;
    o.Estore = 0.5 * P.Jr * wr * wr + (P.twoMass ? 0.5 * P.Jg * x[1] * x[1] + 0.5 * P.Ks * x[2] * x[2] : 0.5 * P.Jg * wr * wr)
      + 0.75 * (Ld * id * id + Lq * iq * iq) + 0.5 * P.Cdc * x[12] * x[12] + 0.75 * P.Lf * (igd * igd + igq * igq);
  }
  /** Advance n fixed RK4 steps of dt. */
  step(n = 1) {
    const dt = this.dt, x = this.x, [k1, k2, k3, k4] = this.k, tmp = this.tmp;
    for (let s = 0; s < n; s++) {
      const t = this.t;
      this.deriv(x, t, k1);
      for (let i = 0; i < N; i++) tmp[i] = x[i] + 0.5 * dt * k1[i];
      this.deriv(tmp, t + 0.5 * dt, k2);
      for (let i = 0; i < N; i++) tmp[i] = x[i] + 0.5 * dt * k2[i];
      this.deriv(tmp, t + 0.5 * dt, k3);
      for (let i = 0; i < N; i++) tmp[i] = x[i] + dt * k3[i];
      this.deriv(tmp, t + dt, k4);
      for (let i = 0; i < N; i++) x[i] += dt / 6 * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
      this.t += dt;
      if (this.t >= 0 && this.par.mppt === 'po') this._po();
      if (this.t >= this.nextLog && this.t >= 0) { this._record(); this.nextLog += this.logDt; }
    }
  }
  /**
   * Perturb-and-observe on the speed reference: every Tp seconds compare the aerodynamic power estimate
   * P_est = P_grid,filtered + J ω dω/dt (the stored-energy term removed, otherwise the inertia hides the change of Cp)
   * with the previous sample; keep the direction if it rose, reverse it if it fell. dω/dt = (ω − ω_filtered)/τ.
   */
  _po() {
    const q = this.po, P = this.par, x = this.x; if (this.t < q.next) return;
    const Pn = x[23] + P.Ptot * x[1] * (x[1] - x[28]) / 0.1; if (q.Plast > 0 && Pn < q.Plast - 1e3) q.dir = -q.dir;
    q.Plast = Pn; q.wref = clamp(q.wref + q.dir * P.po.dw, P.wMin, 1.1 * P.wRated); q.next += P.po.Tp;
  }
  _record() {
    this.deriv(this.x, this.t, this.k[0]); const L = this.log, o = this.o, P = this.par;
    const row = { t: this.t, v: o.v, rpm: o.wr / RPM, lam: o.lam, cp: o.cp, beta: o.beta / DEG, Ta: o.Ta, Te: o.Te, id: o.id, iq: o.iq, Vdc: o.Vdc, P: o.Ppcc, Q: o.Qpcc, Pa: o.Pa,
      Vpcc: o.Vpcc, Egrid: o.Egrid, igd: o.igd / P.In, igq: o.igq / P.In, Pch: o.Pch, ws: o.ws / RPM, Ichop: o.Pch };
    for (const k in row) (L[k] || (L[k] = [])).push(row[k]);
  }
  /** Run for T seconds of model time. */
  run(T) { const n = Math.round(T / this.dt); this.step(n); return this; }
  /** Energy accumulators since reset and the stored energy now / at t = 0 (J): E_aero − E_grid − E_loss − E_chop ≈ E_store(t) − E_store(0). */
  balance() {
    this.deriv(this.x, this.t, this.k[0]);
    return { Ea: this.x[25], Eg: this.x[26], El: this.x[27], Ec: this.x[24], Est: this.o.Estore, Est0: this.Est0 };
  }
  balanceStart() { this.deriv(this.x, this.t, this.k[0]); this.Est0 = this.o.Estore; }
}

/** Convenience: build a model for a scenario name or spec with parameter overrides. */
export function createDrive(scn = 'step', over = {}, opts = {}) {
  const par = makeParams(over), model = new DriveModel({ par, wind: typeof scn === 'string' ? SCENARIOS[scn] : scn, ...opts });
  model.balanceStart(); return model;
}

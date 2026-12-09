// Canonical design point shared by every chapter, model and simulation.
// Chapters derive these numbers in the text (and the simulations recompute them live);
// 3-D models are drawn from them. Change a number here and everything follows.
// SI units unless the key says otherwise.
export const DESIGN = {
  site: {
    rho: 1.225,            // kg/m³, sea level 15 °C (chapter 0 corrects for altitude)
    k: 2.0, c: 8.0,        // Weibull shape and scale at hub height (example site, not a measurement)
    alpha: 0.14, zref: 10, // shear exponent, reference height of a met mast
    sectors: 16,
    rose: [3.1, 2.4, 2.0, 2.6, 4.2, 5.0, 4.6, 3.8, 4.4, 6.8, 9.5, 12.6, 13.4, 10.2, 8.9, 6.5] // % of time per sector from N clockwise (example)
  },
  hawt: {
    P: 3.0e6, D: 110, hub: 100, blades: 3,
    vin: 3.0, vr: 10.5, vout: 25.0,                // vr from the BEM power curve of chapter 2 (3 MW reached at 10.5 m/s, 14 rpm)
    lambdaOpt: 8.0, CpMax: 0.47, eta: 0.94,       // eta: generator + converter at rated
    nRated: 15.0,                                  // rpm
    airfoil: 'NACA 4412 (stand-in for a thick wind-turbine section)',
    tiltDeg: 5, coneDeg: 3,
    tower: { base: 4.3, top: 3.0, sections: 4 },   // diameters (m)
    nacelle: { L: 9.5, W: 4.2, H: 4.0 }
  },
  pmsgR: {                 // radial-flux, outer-rotor, direct-drive PMSG for the HAWT
    Dg: 5.0, Lstk: 1.2, g: 0.005,
    poles: 96, slots: 288, phases: 3,
    hm: 0.015, Br: 1.20, mur: 1.05, magnetFrac: 0.75,
    VLL: 690, fRated: 12.0,
    Rs: 4.1e-3, Ld: 0.82e-3, Lq: 0.82e-3, // per phase, star equivalent, 120 °C — derived in chapter 3 (lib/physics/pmsg.js)
    psiF: 6.93                              // Wb (peak flux linkage), chapter 3: E = 370 V rms per phase at 15 rpm
  },
  vawt: {
    P: 50e3, R: 6.5, H: 13.0, blades: 3, chord: 0.55, airfoil: 'NACA 0018',
    vin: 3.5, vr: 12.0, vout: 22.0, lambdaOpt: 3.8, CpMax: 0.34, eta: 0.88, nRated: 67
  },
  pmsgA: {                 // double-rotor, coreless-stator axial-flux PMSG for the VAWT
    Do: 1.40, Di: 0.84, poles: 32, coils: 24, hm: 0.012, Br: 1.2, VLL: 400, fRated: 17.9
  },
  conv: {                  // full-scale back-to-back converter of the HAWT
    Vdc: 1100, fsw: 2500, Cdc: 0.03, Lf1: 0.10e-3, Lf2: 0.05e-3, Cf: 300e-6,   // LCL per phase, 690 V side
    Smax: 3.3e6
  },
  trafo: { S: 3.3e6, V1: 690, V2: 34500, uk: 0.06, P0: 2.6e3, Pk: 26e3 },
  farm: {
    N: 10, layout: 'two rows', spacingDown: 7, spacingCross: 4,    // in rotor diameters
    Vmv: 34500, Vhv: 154000, mainTrafo: { S: 40e6, uk: 0.12 },
    cable: { len: 12e3, c_uF_per_km: 0.21, x_ohm_per_km: 0.12, r_ohm_per_km: 0.08 },  // 3-core XLPE, typical, per phase
    pcc: { Ssc: 1500e6, XR: 8 }   // short-circuit power and X/R at the connection point (example)
  }
};

/** Mean power density of a Weibull wind, W/m²: ½ρc³Γ(1+3/k). */
export function weibullPowerDensity(rho, k, c) { return 0.5 * rho * c ** 3 * gamma(1 + 3 / k); }
/** Lanczos Γ(x) for x > 0. */
export function gamma(x) {
  const g = 7, p = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (x < 0.5) return Math.PI / (Math.sin(Math.PI * x) * gamma(1 - x));
  x -= 1; let a = p[0]; const tt = x + g + 0.5; for (let i = 1; i < g + 2; i++) a += p[i] / (x + i);
  return Math.sqrt(2 * Math.PI) * tt ** (x + 0.5) * Math.exp(-tt) * a;
}

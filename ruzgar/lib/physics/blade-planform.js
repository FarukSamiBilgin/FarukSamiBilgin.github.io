// Blade planform of the 3 MW rotor — shared by the BEM solver (lib/physics/bem.js), the blade
// and turbine models (lib/models/blade.js, hawt.js). One definition, so the drawn blade is the computed one.
//
// Aerodynamic part: Betz-optimum planform without wake rotation (Burton et al., Wind Energy Handbook;
// Manwell et al., Wind Energy Explained):
//   c(r) = 16 π R / (9 B C_l λ_d² μ),   μ = r / R
//   φ(r) = (2/3) atan(1 / (λ_d μ)),     θ(r) = φ − α_d          (θ: twist, measured to the rotor plane)
// Practical changes, as on real blades: chord capped at c_max and blended to a cylindrical root,
// linear chord taper near the tip, thickness ratio from 100 % (root) to 18 % (tip).
import { DESIGN } from '../design.js';

export const BLADE = {
  R: DESIGN.hawt.D / 2,          // 55 m
  B: DESIGN.hawt.blades,         // 3
  lambdaD: DESIGN.hawt.lambdaOpt, // design tip-speed ratio 8
  ClD: 1.0, alphaDdeg: 6.0,      // design lift coefficient and angle of attack (NACA 4412-like section)
  rHub: 1.8,                     // hub radius (blade root flange)
  rootD: 3.0,                    // root cylinder diameter
  rCyl: 4.0,                     // end of the cylindrical root
  rMax: 12.0,                    // radius of maximum chord
  cMax: 4.2,                     // maximum chord (transport limit, typical)
  cTip: 0.6,
  pitchAxis: 0.35                // pitch axis at 35 % chord from the leading edge
};

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Ideal (Betz) chord and twist at radius r. */
export function ideal(r, b = BLADE) {
  const mu = r / b.R, lr = b.lambdaD * mu;
  const c = 16 * Math.PI * b.R / (9 * b.B * b.ClD * b.lambdaD ** 2 * mu);
  const phi = (2 / 3) * Math.atan(1 / lr);
  return { c, phiDeg: phi * 180 / Math.PI, twistDeg: phi * 180 / Math.PI - b.alphaDdeg };
}

/** Practical planform at radius r (m): chord c (m), twist (deg), thickness ratio tc, and how "aerodynamic" the section is (0 = cylinder, 1 = aerofoil). */
export function planform(r, b = BLADE) {
  const id = ideal(Math.max(r, 0.05 * b.R), b);
  let c = Math.min(id.c, b.cMax);
  const tipBlend = smooth(0.92 * b.R, b.R, r);
  c = c * (1 - tipBlend) + b.cTip * tipBlend;
  const aero = smooth(b.rCyl, b.rMax, r);
  c = b.rootD * (1 - aero) + c * aero;
  // thickness ratio: cylinder (1.0) → 0.40 at max chord → 0.24 at 45 % span → 0.18 at the tip (typical)
  const pts = [[b.rCyl, 1.0], [b.rMax, 0.40], [0.45 * b.R, 0.24], [b.R, 0.18]];
  let tc = 1; for (let i = 1; i < pts.length; i++) if (r >= pts[i - 1][0]) tc = pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * smooth(pts[i - 1][0], pts[i][0], r);
  const twistIdeal = ideal(Math.max(r, b.rMax), b).twistDeg;   // hold the root twist from r_max inwards
  const twistDeg = r < b.rMax ? twistIdeal : id.twistDeg;
  return { r, c, twistDeg, tc, aero };
}

/** Stations for BEM / lofting: n annuli from the root flange to the tip. */
export function stations(n = 40, b = BLADE) {
  const out = [];
  for (let i = 0; i <= n; i++) { const r = b.rHub + (b.R - b.rHub) * (1 - Math.cos(Math.PI * i / n)) / 2; out.push(planform(r, b)); }
  return out;
}

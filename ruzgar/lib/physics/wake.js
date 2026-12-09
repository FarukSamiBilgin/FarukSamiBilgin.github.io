// Wake losses of the 30 MW plant: Jensen / Park top-hat wake (Jensen 1983, Risø-M-2411; Katić, Højstrup & Jensen 1986),
// sum-of-squares superposition, partial rotor overlap, directional AEP with the rose and a Weibull wind.
// Power curve: the BEM-based curve of chapter 2 (lib/physics/powercurve.js hawtPoint), tabulated every 0.1 m/s.
// Thrust: Ct(v) = Ct0 below the rated wind speed v_r (where the curve reaches P_r), Ct0 (v_r/v)^2.5 above
// (pitch regulation reduces thrust; typical).
import { DESIGN } from '../design.js';
import { hawtPoint } from './powercurve.js';

const H = DESIGN.hawt, S = DESIGN.site, F = DESIGN.farm;
export const WAKE_K = 0.075;                 // onshore, Katić et al. (offshore ≈ 0.04)
export const CT0 = 0.79;                      // thrust coefficient below rated (ideal rotor with Cp ≈ 0.47: a = 0.27, Ct = 4a(1−a))
const PC_DV = 0.1, PC = Array.from({ length: 301 }, (_, i) => hawtPoint(i * PC_DV).P);
export const V_RATED = PC_DV * PC.findIndex(p => p >= H.P * 0.999);
export const powerCurve = v => { if (v < H.vin || v >= H.vout) return 0; const x = v / PC_DV, i = Math.floor(x); if (i >= PC.length - 1) return PC[PC.length - 1]; return PC[i] + (PC[i + 1] - PC[i]) * (x - i); };
export const thrustCoef = v => v < H.vin || v >= H.vout ? 0 : v <= V_RATED ? CT0 : CT0 * (V_RATED / v) ** 2.5;
export const weibullPdf = (v, k = S.k, c = S.c) => k / c * (v / c) ** (k - 1) * Math.exp(-((v / c) ** k));

/** Annual energy of one unwaked turbine, Wh/yr, integrating P(v) f(v). */
export function aepFree(k = S.k, c = S.c, pc = powerCurve, dv = 0.25) {
  let s = 0; for (let v = dv / 2; v < 30; v += dv) s += pc(v) * weibullPdf(v, k, c) * dv; return s * 8760;
}

/** Area of the intersection of two discs (radii r1, r2) whose centres are d apart. */
export function discOverlap(r1, r2, d) {
  if (d >= r1 + r2) return 0;
  if (d <= Math.abs(r1 - r2)) return Math.PI * Math.min(r1, r2) ** 2;
  const a = Math.acos((d * d + r1 * r1 - r2 * r2) / (2 * d * r1)), b = Math.acos((d * d + r2 * r2 - r1 * r1) / (2 * d * r2));
  return r1 * r1 * (a - Math.sin(2 * a) / 2) + r2 * r2 * (b - Math.sin(2 * b) / 2);
}

/** Jensen centre-line deficit δ = (1 − √(1 − Ct)) / (1 + k x / r0)², r0 = D/2. */
export const jensenDeficit = (x, Ct, D = H.D, k = WAKE_K) => x <= 0 ? 0 : (1 - Math.sqrt(1 - Ct)) / (1 + k * x / (D / 2)) ** 2;

/** Default layout: two crosswind rows of five (4 D apart in the row, rows 7 D apart downwind of the prevailing W–WSW wind). Metres (east, north). */
export function defaultLayout(D = H.D) {
  const n = F.N / 2, out = [];
  for (let r = 0; r < 2; r++) for (let i = 0; i < n; i++) out.push([r * F.spacingDown * D, (i - (n - 1) / 2) * F.spacingCross * D]);
  return out;
}

/**
 * Wind speed at every turbine for wind FROM direction theta (deg, clockwise from north) at free speed v.
 * pos: [[east, north], ...] in metres. Returns { u: [m/s], deficit: [fraction], pairs: [{from, to, x, y, d}] }.
 * Superposition (Katić): (1 − u_j/v)² = Σ_i (δ_ij · A_overlap/A_rotor)².
 */
export function wakeField(pos, theta, v, { D = H.D, k = WAKE_K } = {}) {
  const th = theta * Math.PI / 180, fx = -Math.sin(th), fy = -Math.cos(th);   // unit vector of the flow (toward which the wind blows)
  const Ct = thrustCoef(v), r0 = D / 2, A0 = Math.PI * r0 * r0, n = pos.length, sum = new Array(n).fill(0), pairs = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    if (i === j) continue;
    const dx = pos[j][0] - pos[i][0], dy = pos[j][1] - pos[i][1], x = dx * fx + dy * fy, y = Math.abs(dx * fy - dy * fx);
    if (x <= 1e-6) continue;
    const rw = r0 + k * x, ov = discOverlap(rw, r0, y) / A0;
    if (ov <= 0) continue;
    const d = jensenDeficit(x, Ct, D, k) * ov;
    sum[j] += d * d; pairs.push({ from: i, to: j, x, y, d });
  }
  const u = sum.map(s => v * (1 - Math.sqrt(s)));
  return { u, deficit: sum.map(s => Math.sqrt(s)), pairs };
}

/**
 * Directional AEP of an array. Each rose sector is represented by `sub` wind directions across its 22.5° width;
 * one Weibull (k, c) for all sectors (the example rose carries no per-sector speeds).
 * Returns { aep (Wh/yr), aepFree, eff (array efficiency), cf, perTurbine [Wh/yr], bySector [{ theta, f, eff }] }.
 */
export function arrayAep(pos, { k = S.k, c = S.c, rose = S.rose, sub = 3, dv = 0.5, D = H.D, wk = WAKE_K } = {}) {
  const n = pos.length, tot = rose.reduce((a, b) => a + b, 0), sec = 360 / rose.length, e = new Array(n).fill(0), free = aepFree(k, c, powerCurve, dv);
  const bySector = []; let eAll = 0;
  rose.forEach((f, s) => {
    const w = f / tot; let es = 0;
    for (let q = 0; q < sub; q++) {
      const theta = s * sec + (q + 0.5 - sub / 2) * sec / sub;
      for (let v = dv / 2; v < 30; v += dv) {
        const pv = weibullPdf(v, k, c) * dv, u = wakeField(pos, theta, v, { D, k: wk }).u;
        u.forEach((uj, j) => { const p = powerCurve(uj) * pv * w / sub; e[j] += p; es += p; });
      }
    }
    bySector.push({ theta: s * sec, f: f / tot, eff: w > 0 ? es / (w * n * free / 8760) : 1 });
    eAll += es;
  });
  const perTurbine = e.map(x => x * 8760), aep = eAll * 8760;
  return { aep, aepFree: n * free, eff: aep / (n * free), cf: aep / (n * H.P * 8760), perTurbine, bySector };
}

/** Power at each turbine for one direction and speed (W), for the bar chart. */
export function powers(pos, theta, v, opt) { const w = wakeField(pos, theta, v, opt); return { P: w.u.map(powerCurve), u: w.u, deficit: w.deficit, pairs: w.pairs }; }

/**
 * Rough VAWT alternative for the same 30 MW (marked rough in the page): N = 30 MW / 50 kW machines,
 * swept area A = 2 R H, spaced s rotor diameters in both directions, a cubic power curve, hub height ≈ H/2 + 3 m,
 * speed from the power law v = v_hub · (z/z_hub)^α, Weibull c scaled by the same factor, no wake loss (optimistic).
 */
export function vawtAlternative({ spacingD = 5, zRise = 3 } = {}) {
  const V = DESIGN.vawt, N = Math.round(F.N * H.P / V.P), A = 2 * V.R * V.H, z = V.H / 2 + zRise, fz = (z / H.hub) ** S.alpha;
  const pc = v => v < V.vin || v >= V.vout ? 0 : v >= V.vr ? V.P : V.P * (v / V.vr) ** 3;
  const aep1 = aepFree(S.k, S.c * fz, pc), Dv = 2 * V.R, area = N * (spacingD * Dv) ** 2;
  const hawtArea = F.N * (F.spacingDown * H.D) * (F.spacingCross * H.D);
  return { N, A, swept: N * A, sweptHawt: F.N * Math.PI * (H.D / 2) ** 2, aep: N * aep1, aep1, cf: aep1 / (V.P * 8760), hubZ: z, fz, c: S.c * fz, footprint: area, footprintHawt: hawtArea };
}

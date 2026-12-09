// Two-dimensional field of a surface-mounted PM machine, unrolled (the curvature of a 5 m machine is negligible).
//   x along the air gap (periodic over `pairs` pole pairs), y radially outwards from the stator yoke.
//   harmonics   : analytical slotless field (Fourier series of the magnetisation, planar Laplace solution)
//   slotted     : slotless field x relative permeance of the slot openings (cosine dip, area fixed by Carter's factor)
//   cogging     : energy method, T = -dW/dtheta with W = (L g_t / 2 mu0) * integral (B lambda)^2 dx
//   solveSection: finite-difference solution of div(mu grad phi) = div(Br) on the real tooth/slot geometry (flux lines, |B|)
// Pure functions, SI units.
import { DESIGN } from '../design.js';
import { MU0, carter, harmonicB } from './pmsg.js';

const R = DESIGN.pmsgR;
export const FIELD = {
  Br: R.Br, mur: R.mur, hm: R.hm, g: R.g, alpha: R.magnetFrac,
  tauP: Math.PI * R.Dg / R.poles, slotsPerPair: R.slots / (R.poles / 2),
  b0Frac: 0.46,                       // open slot: opening as a share of the slot pitch (tooth width 1.7 T limit gives about 0.46)
  hs: 0.105, hys: 0.037, hyr: 0.03,   // slot depth, stator yoke, rotor yoke (m)
  pairs: 2, Lstk: R.Lstk, r: R.Dg / 2, poles: R.poles, murFe: 1500
};

/** Geometry derived from a parameter set. */
export function geom(par = {}) {
  const G = { ...FIELD, ...par };
  G.W = 2 * G.pairs * G.tauP; G.Qw = Math.round(G.slotsPerPair * G.pairs);
  G.tauS = G.W / G.Qw; G.b0 = G.b0Frac * G.tauS;
  G.kc = carter(G.tauS, G.b0, G.g, G.hm, G.mur);
  G.gt = G.g + G.hm / G.mur;
  const dip = G.tauS * (1 - 1 / G.kc), w = Math.min(G.tauS / 2, G.b0 / 2 + G.g);
  G.dipW = w; G.dipBeta = Math.min(1, dip / w);
  return G;
}

/** Fourier coefficients of the slotless radial flux density at height y above the stator surface. */
export function harmonics(G, nMax = 151) {
  const h = [];
  for (let n = 1; n <= nMax; n += 2) {
    const k = n * Math.PI / G.tauP, ge = G.g, D = Math.cosh(k * ge) + G.mur * Math.sinh(k * ge) / Math.tanh(k * G.hm);
    h.push({ n, k, D, Bn: 4 / (n * Math.PI) * Math.sin(n * G.alpha * Math.PI / 2) * G.Br / D });
  }
  return h;
}
/** Slotless B_y at the stator surface at x (pole centre at x = xr), and its fundamental. */
export function slotlessAt(hs, x) { let s = 0; for (const c of hs) s += c.Bn * Math.cos(c.k * x); return s; }

/** Relative permeance of the slot openings at x (slot centres at (j + 1/2) tau_s). */
export function lambda(G, x) {
  const v = Math.abs(((x / G.tauS) % 1 + 1) % 1 - 0.5) * G.tauS;     // distance to the nearest slot centre at (j + 1/2) tau_s
  return v < G.dipW ? 1 - G.dipBeta * (1 + Math.cos(Math.PI * v / G.dipW)) / 2 : 1;
}

/** B_r(x) over the window for rotor offset xr: slotless, slotted, fundamental. n samples. */
export function airgapProfile(G, xr = 0, n = 720) {
  const hs = harmonics(G), xs = [], b0 = [], b1 = [], bf = [];
  const c1 = hs[0];
  for (let i = 0; i <= n; i++) {
    const x = G.W * i / n, xe = x - xr - G.tauP / 2, B = slotlessAt(hs, xe);
    xs.push(x); b0.push(B); b1.push(B * lambda(G, x)); bf.push(c1.Bn * Math.cos(c1.k * xe));
  }
  return { x: xs, slotless: b0, slotted: b1, fundamental: bf, B1: c1.Bn, hs };
}


/** lambda^2 with its slot harmonics j weighted by the depth average of exp(-k_j y) over the gap and magnet
 *  (first-order cross term of the perturbation with the main field), kappa_j = (1 - exp(-k_j d)) / (k_j d), k_j = 2 pi j / tau_s, d = g + hm: the slot perturbation dies out towards the rotor. */
export function lambda2Filtered(G, M = 128) {
  const d = G.g + G.hm, c = [], J = M / 2 - 1;
  for (let j = 0; j <= J; j++) { let re = 0, im = 0; for (let m = 0; m < M; m++) { const u = (m + 0.5) / M, l = lambda(G, u * G.tauS); re += l * l * Math.cos(2 * Math.PI * j * u); im -= l * l * Math.sin(2 * Math.PI * j * u); } c.push([re / M, im / M]); }
  const kap = c.map((_, j) => { if (!j) return 1; const a = (2 * Math.PI * j / G.tauS) * d; return (1 - Math.exp(-a)) / a; });
  return x => { const u = ((x / G.tauS) % 1 + 1) % 1; let v = c[0][0]; for (let j = 1; j <= J; j++) v += 2 * kap[j] * (c[j][0] * Math.cos(2 * Math.PI * j * u) - c[j][1] * Math.sin(2 * Math.PI * j * u)); return v; };
}

/** Cogging torque of the whole machine over `periods` cogging periods (energy method).
 *  W(xr) = (L g_t / 2 mu0) * integral B(x - xr)^2 lambda(x)^2 dx,  T = -(p/pairs) r dW/dxr  (window repeated p/pairs times).
 *  Returns xr (m), theta (deg mechanical), T (N m), peak, period (m). */
export function coggingCurve(G, { M = 48, periods = 2 } = {}) {
  const hs = harmonics(G), sInt = Math.round(G.slotsPerPair), lcm = sInt * 2 / gcdn(sInt, 2), period = 2 * G.tauP / lcm;
  const nx = Math.round(G.W / period) * M, dx = G.W / nx, nWin = G.poles / 2 / G.pairs, lamF = lambda2Filtered(G);
  const bb = new Float64Array(nx), lam2 = new Float64Array(nx);
  for (let i = 0; i < nx; i++) {
    const xi = (i + 0.5) * dx - G.tauP / 2; let b = 0, db = 0;
    for (const c of hs) { b += c.Bn * Math.cos(c.k * xi); db -= c.Bn * c.k * Math.sin(c.k * xi); }
    bb[i] = b * db; lam2[i] = lamF((i + 0.5) * dx);
  }
  const C = G.Lstk * G.gt / (2 * MU0), out = { xr: [], theta: [], T: [], period, lcm };
  for (let j = 0; j <= periods * M; j++) {
    let acc = 0; for (let i = 0; i < nx; i++) acc += bb[((i - j) % nx + nx) % nx] * lam2[i];
    out.xr.push(j * dx); out.theta.push(j * dx / G.r * 180 / Math.PI); out.T.push(nWin * G.r * C * 2 * acc * dx);
  }
  out.peak = Math.max(...out.T.map(Math.abs));
  return out;
}
function gcdn(a, b) { return b ? gcdn(b, a % b) : a; }

/** Peak cogging torque against magnet arc fraction (same machine otherwise). */
export function coggingVsArc(G, arcs) { return arcs.map(a => [a, coggingCurve(geom({ ...G, alpha: a }), { M: 24, periods: 1 }).peak]); }

/* ------------------------------------------------------------------ finite-difference section */

const overlap = (a0, a1, b0, b1) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));

/** Build the material arrays of the section (tooth/slot pattern fixed, magnets moved by section.setRotor). */
export function buildSection(par = {}, cell = 0.0025) {
  const G = geom(par), iG = Math.max(2, Math.round(G.g / cell)), dy = G.g / iG;
  const nHm = Math.max(2, Math.round(G.hm / dy)), nS = Math.round(G.hs / dy), nYs = Math.round(G.hys / dy), nYr = Math.max(2, Math.round(G.hyr / dy));
  const ny = nYs + nS + iG + nHm + nYr, nx = Math.round(G.W / dy), dx = G.W / nx;
  const j0S = nYs, j0G = nYs + nS, j0M = j0G + iG, j0R = j0M + nHm;
  const mu = new Float64Array(nx * ny).fill(1), Br = new Float64Array(nx * ny), ironFrac = new Float64Array(nx * ny);
  const muFe = G.murFe;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const c = j * nx + i; let fe = 0;
    if (j < j0S || j >= j0R) fe = 1;
    else if (j < j0G) {                                  // teeth: iron outside the slot opening, slot centre at (s + 1/2) tau_s
      const x0 = i * dx, x1 = x0 + dx; let slot = 0;
      for (let s = 0; s < G.Qw; s++) { const c0 = (s + 0.5) * G.tauS - G.b0 / 2; slot += overlap(x0, x1, c0, c0 + G.b0); }
      fe = 1 - slot / dx;
    }
    ironFrac[c] = fe; mu[c] = 1 + (muFe - 1) * fe;
  }
  const S = { G, nx, ny, dx, dy, j0S, j0G, j0M, j0R, mu, Br, iron: ironFrac, phi: new Float64Array(nx * ny), xr: null, res: 0,
    magnetRows: [j0M, j0R], gapRows: [j0G, j0M] };
  S.setRotor = xr => setRotor(S, xr); S.solve = (iters, tol) => solve(S, iters, tol); S.result = () => result(S);
  setRotor(S, 0);
  return S;
}
function setRotor(S, xr) {
  const { G, nx, dx, j0M, j0R, mu, Br } = S; S.xr = xr;
  const wMag = G.alpha * G.tauP;
  for (let j = j0M; j < j0R; j++) for (let i = 0; i < nx; i++) {
    let cov = 0;                                       // signed overlap of the cell with the magnets (pole k centred at k tau_p + tau_p/2 + xr)
    for (const sh of [-G.W, 0, G.W]) for (let k = 0; k < 2 * G.pairs; k++) {
      const a0 = (k + 0.5) * G.tauP + xr + sh - wMag / 2;
      cov += (k % 2 === 0 ? 1 : -1) * overlap(i * dx, (i + 1) * dx, a0, a0 + wMag);
    }
    const c = j * nx + i;
    Br[c] = G.Br * cov / dx; mu[c] = 1 + (G.mur - 1) * Math.min(1, Math.abs(cov) / dx);
  }
}
/** SOR sweeps on the scalar potential (warm start from the previous solution). 600 sweeps give flux lines good to a few per cent;
 *  returns the last largest potential change. */
function solve(S, iters = 600, tol = 0) {
  const { nx, ny, dx, dy, mu, Br, phi } = S, w = 1.88;
  const hm = (a, b) => 2 * a * b / (a + b);
  let res = 0;
  for (let it = 0; it < iters; it++) {
    res = 0;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const c = j * nx + i, ie = j * nx + (i + 1) % nx, iw = j * nx + (i + nx - 1) % nx, mc = mu[c];
      const gE = hm(mc, mu[ie]) * dy / dx, gW = hm(mc, mu[iw]) * dy / dx;
      let gN = 0, gS = 0, sum = gE * phi[ie] + gW * phi[iw], gt = gE + gW, src = 0;
      if (j < ny - 1) { const n = c + nx; gN = hm(mc, mu[n]) * dx / dy; sum += gN * phi[n]; gt += gN; src -= dx * (mu[n] * Br[c] + mc * Br[n]) / (mc + mu[n]); }
      if (j > 0) { const s = c - nx; gS = hm(mc, mu[s]) * dx / dy; sum += gS * phi[s]; gt += gS; src += dx * (mc * Br[s] + mu[s] * Br[c]) / (mc + mu[s]); }
      const nv = (sum + src) / gt, d = nv - phi[c]; phi[c] += w * d;
      const a = Math.abs(d); if (a > res) res = a;
    }
    if (it % 50 === 0) { let m = 0; for (let k = 0; k < phi.length; k++) m += phi[k]; m /= phi.length; for (let k = 0; k < phi.length; k++) phi[k] -= m; }
    if (tol && res < tol * (S.G.Br / MU0 * S.G.hm)) break;
  }
  S.res = res; return res;
}
/** Flux function A (corner nodes, nx x (ny+1)), |B| per cell, and B_y along the middle of the gap. */
function result(S) {
  const { nx, ny, dx, dy, mu, Br, phi } = S, hm = (a, b) => 2 * a * b / (a + b);
  const A = new Float64Array(nx * (ny + 1)), Bmag = new Float64Array(nx * ny), Bx = new Float64Array(nx * ny), By = new Float64Array(nx * ny);
  const fx = (i, j) => { const e = j * nx + i, w = j * nx + (i + nx - 1) % nx; return hm(mu[e], mu[w]) * (phi[w] - phi[e]) / dx; };   // B_x at the west face of cell i
  const fy = (i, j) => { const n = (j + 1) * nx + i, c = j * nx + i; return hm(mu[c], mu[n]) * (phi[c] - phi[n]) / dy + (mu[n] * Br[c] + mu[c] * Br[n]) / (mu[c] + mu[n]); };  // B_y at the north face
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) A[(j + 1) * nx + i] = A[j * nx + i] + fx(i, j) * dy;
  let Bmax = 0;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const bx = 0.5 * (fx(i, j) + fx((i + 1) % nx, j)), byN = j < ny - 1 ? fy(i, j) : 0, byS = j > 0 ? fy(i, j - 1) : 0, by = 0.5 * (byN + byS);
    const c = j * nx + i; Bx[c] = bx; By[c] = by; Bmag[c] = Math.hypot(bx, by); if (Bmag[c] > Bmax) Bmax = Bmag[c];
  }
  const iG = S.j0M - S.j0G, jm = S.j0G + (iG >> 1), gap = [];
  for (let i = 0; i < nx; i++) gap.push([(i + 0.5) * dx, iG % 2 ? By[jm * nx + i] : 0.5 * (By[jm * nx + i] + By[(jm - 1) * nx + i])]);
  return { A, Bmag, Bx, By, Bmax, gap, nx, ny, dx, dy, res: S.res };
}

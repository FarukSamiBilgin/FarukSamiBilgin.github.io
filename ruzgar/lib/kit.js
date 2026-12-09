// Geometry and material kit shared by every 3-D model (lib/models/*.js).
// Works in the browser (three from the import map) and in Node (three from node_modules) for tests.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export { THREE };
export const TAU = Math.PI * 2, D2R = Math.PI / 180;
export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const UP = new THREE.Vector3(0, 1, 0);

/* ---------- scalar helpers ---------- */
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
/** smoothstep from a to b */
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const ease = u => u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
/** progress of teardown step k (1-based) when the master position is s ∈ [0, N-1]: 0 before, 1 after */
export const P = (s, k) => clamp(s - (k - 1), 0, 1);
export function rng(seed = 1) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* ---------- materials ---------- */
export function makeMats() {
  const S = (color, metalness, roughness, extra = {}) => new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });
  return {
    paint: S(0xe9e9e4, 0.05, 0.42),          // turbine white/light-grey coating
    paint2: S(0xcfd0cc, 0.08, 0.5),
    red: S(0xc8281c, 0.1, 0.45),             // aviation marking
    steel: S(0xc2c6cc, 1, 0.28, { envMapIntensity: 1.25 }),
    steelR: S(0xa6aab0, 0.95, 0.45, { envMapIntensity: 1.0 }),
    steelD: S(0x5d6168, 0.9, 0.4),
    galv: S(0xb7bcc0, 0.85, 0.5),
    cast: S(0x8a8e93, 0.6, 0.6),             // cast iron hub / frame
    alu: S(0xd3d6db, 0.92, 0.24, { envMapIntensity: 1.15 }),
    copper: S(0xc47e45, 1, 0.3, { envMapIntensity: 1.6 }),
    copperE: S(0xb8602c, 0.85, 0.36),        // enamelled winding wire
    lam: S(0x5e6268, 0.85, 0.38, { envMapIntensity: 0.9 }),   // electrical-steel laminations
    lamEdge: S(0x8b9096, 0.9, 0.3),
    magnet: S(0xc9ccd0, 1, 0.22, { envMapIntensity: 1.4 }),   // nickel-plated NdFeB
    magN: S(0xc8392e, 0.35, 0.4),            // north pole marking (for magnetisation views)
    magS: S(0x3d6a99, 0.35, 0.4),            // south pole marking
    insul: S(0xd9c47a, 0.05, 0.55),          // slot liner / insulation paper
    epoxy: S(0x2f5a3a, 0.1, 0.5),
    glass: S(0xe8e2cf, 0.02, 0.55),          // glass-fibre laminate
    carbon: S(0x1d1f22, 0.4, 0.35),
    foam: S(0xd9b880, 0, 0.8),               // balsa / PET core
    rubber: S(0x18191b, 0.1, 0.8),
    black: S(0x101012, 0.3, 0.6),
    dark: S(0x232428, 0.5, 0.4),
    plastic: S(0x2a2c30, 0.1, 0.55),
    pcb: S(0x1f5a3a, 0.1, 0.55),
    capBlue: S(0x2f4f7a, 0.3, 0.45),
    capGrey: S(0x9aa0a6, 0.6, 0.4),
    porcelain: S(0x7a4a2c, 0.05, 0.3),       // brown glazed insulator
    polymer: S(0x8f9598, 0.05, 0.6),         // silicone insulator
    oil: S(0xd9a441, 0.05, 0.2, { transparent: true, opacity: 0.55 }),
    concrete: S(0xa9a79f, 0, 0.92),
    ground: S(0x55584e, 0, 0.95),
    grass: S(0x4f5a43, 0, 0.95),
    water: S(0x2c4a5e, 0.2, 0.25),
    gold: S(0xe0b257, 1, 0.24, { envMapIntensity: 2.0 }),
    glow: new THREE.MeshBasicMaterial({ color: 0xffd28a }),
    glowRed: new THREE.MeshBasicMaterial({ color: 0xff5040 }),
    glowBlue: new THREE.MeshBasicMaterial({ color: 0x6aa8ff }),
    wire: new THREE.LineBasicMaterial({ color: 0xe2b65c })
  };
}

/** Fade a group; materials are cloned on first use so fading one part never fades another. */
export function fade(obj, o) {
  obj.traverse(m => {
    if (!m.material) return;
    if (!m.userData._own) { m.material = Array.isArray(m.material) ? m.material.map(x => x.clone()) : m.material.clone(); m.userData._own = true; m.userData._op = [].concat(m.material).map(x => x.opacity); }
    [].concat(m.material).forEach((mat, i) => {
      const base = m.userData._op[i] ?? 1, op = base * o, tr = op < 0.999 || base < 0.999;
      if (mat.transparent !== tr) { mat.transparent = tr; mat.needsUpdate = true; }
      mat.depthWrite = op > 0.6; mat.opacity = op;
    });
  });
  obj.visible = o > 0.003;
}

/* ---------- geometry ---------- */
export function prep(g) { if (g.index) g = g.toNonIndexed(); if (!g.attributes.normal) g.computeVertexNormals(); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); return g; }
export function merge(list) { return mergeGeometries(list.map(prep), false); }

/** Collects geometries per material and emits one merged mesh per material. */
export class Bucket {
  constructor() { this.map = new Map(); }
  add(mat, geo) { if (!this.map.has(mat)) this.map.set(mat, []); this.map.get(mat).push(geo); return this; }
  build(parent, { cast = true, recv = true } = {}) {
    const out = [];
    for (const [mat, gs] of this.map) { if (!gs.length) continue; const m = new THREE.Mesh(merge(gs), mat); m.castShadow = cast; m.receiveShadow = recv; parent.add(m); out.push(m); }
    this.map.clear(); return out;
  }
}
export const mesh = (geo, mat, parent, cast = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; if (parent) parent.add(m); return m; };
export const group = (parent, name) => { const g = new THREE.Group(); if (name) g.name = name; if (parent) parent.add(g); return g; };

export const boxG = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
export const rbox = (w, h, d, r, x = 0, y = 0, z = 0) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2)).translate(x, y, z);
/** vertical cylinder from y0 to y1 */
export const cylY = (r, y0, y1, x = 0, z = 0, seg = 24) => new THREE.CylinderGeometry(r, r, Math.abs(y1 - y0), seg).translate(x, (y0 + y1) / 2, z);
/** cone/frustum from y0 (radius r0) to y1 (radius r1) */
export const coneY = (r0, r1, y0, y1, x = 0, z = 0, seg = 24) => new THREE.CylinderGeometry(r1, r0, Math.abs(y1 - y0), seg).translate(x, (y0 + y1) / 2, z);
/** cylinder of radius r between two points A and B */
export function cylAx(r, A, B, seg = 12) {
  const d = B.clone().sub(A), L = d.length(), g = new THREE.CylinderGeometry(r, r, L, seg).translate(0, L / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize())); return g.translate(A.x, A.y, A.z);
}
/** arrow from A to B (shaft radius r, head 3r wide, 6r long) */
export function arrowG(A, B, r) {
  const d = B.clone().sub(A), L = d.length(), h = Math.min(6 * r, 0.5 * L);
  const g = merge([new THREE.CylinderGeometry(r, r, L - h, 10).translate(0, (L - h) / 2, 0), new THREE.ConeGeometry(3 * r, h, 14).translate(0, L - h / 2, 0)]);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize())); return g.translate(A.x, A.y, A.z);
}
export const tube = (pts, r, n = 32, rs = 8, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed, 'centripetal'), n, r, rs, closed);
/** lathe around Y from a profile of [r, y] points */
export const lathe = (prof, seg = 64, phi0 = 0, phiLen = TAU) => new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(Math.max(0, r), y)), seg, phi0, phiLen);
/** annular sector (ring segment) around Y: radii rIn..rOut, heights y0..y1, angle a0..a1 (rad) — closed solid */
export function ringY(rIn, rOut, y0, y1, a0 = 0, a1 = TAU, seg = 48) {
  const full = Math.abs(a1 - a0) >= TAU - 1e-6;
  const s = new THREE.Shape(), n = Math.max(2, Math.ceil(seg * Math.abs(a1 - a0) / TAU));
  if (full) {
    s.absarc(0, 0, rOut, 0, TAU, false); const h = new THREE.Path(); h.absarc(0, 0, rIn, 0, TAU, true); s.holes.push(h);
  } else {
    for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; i ? s.lineTo(rOut * Math.cos(a), rOut * Math.sin(a)) : s.moveTo(rOut * Math.cos(a), rOut * Math.sin(a)); }
    for (let i = n; i >= 0; i--) { const a = a0 + (a1 - a0) * i / n; s.lineTo(rIn * Math.cos(a), rIn * Math.sin(a)); }
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false, curveSegments: seg });
  g.rotateX(-Math.PI / 2); // shape XY -> XZ, extrusion along +Y
  return g.translate(0, y0, 0);   // note: angle a measured from +X towards -Z
}
/** extrude a 2-D polygon [[x, z], ...] (in the XZ plane) from y0 to y0 + h; holes optional */
export function prismXZ(outer, holes, y0, h) {
  const sh = new THREE.Shape(outer.map(([x, z]) => new THREE.Vector2(x, -z)));
  for (const hp of holes || []) sh.holes.push(new THREE.Path(hp.map(([x, z]) => new THREE.Vector2(x, -z))));
  const g = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false, curveSegments: 6 }); g.rotateX(-Math.PI / 2); return g.translate(0, y0, 0);
}
/** extrude a 2-D polygon [[x, y], ...] (in the XY plane) along Z from z0 to z0 + d */
export function prismXY(outer, holes, z0, d) {
  const sh = new THREE.Shape(outer.map(([x, y]) => new THREE.Vector2(x, y)));
  for (const hp of holes || []) sh.holes.push(new THREE.Path(hp.map(([x, y]) => new THREE.Vector2(x, y))));
  return new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, z0);
}

/** NACA 4-digit aerofoil, unit chord, n points per side; returns closed loop [[x, y], ...] from TE over the upper side to LE and back. */
export function naca4(code = '4412', n = 40) {
  const m = +code[0] / 100, p = +code[1] / 10, t = +code.slice(2) / 100;
  const up = [], lo = [];
  for (let i = 0; i <= n; i++) {
    const b = Math.PI * i / n, x = (1 - Math.cos(b)) / 2;
    const yt = 5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);
    let yc = 0, dy = 0;
    if (m > 0) { if (x < p) { yc = m / (p * p) * (2 * p * x - x * x); dy = 2 * m / (p * p) * (p - x); } else { yc = m / ((1 - p) ** 2) * (1 - 2 * p + 2 * p * x - x * x); dy = 2 * m / ((1 - p) ** 2) * (p - x); } }
    const th = Math.atan(dy);
    up.push([x - yt * Math.sin(th), yc + yt * Math.cos(th)]); lo.push([x + yt * Math.sin(th), yc - yt * Math.cos(th)]);
  }
  return up.reverse().concat(lo.slice(1, -1)); // TE(upper) -> LE -> TE(lower), closed implicitly
}

/** Skin through closed sections (arrays of Vector3 with equal length). caps: close both ends. */
export function loft(sections, caps = true) {
  const n = sections[0].length, pos = [];
  const push = (...v) => v.forEach(p => pos.push(p.x, p.y, p.z));
  for (let s = 0; s < sections.length - 1; s++) {
    const A = sections[s], B = sections[s + 1];
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; push(A[i], B[i], B[j]); push(A[i], B[j], A[j]); }
  }
  if (caps) for (const [S, flip] of [[sections[0], true], [sections[sections.length - 1], false]]) {
    const c = S.reduce((a, p) => a.add(p), V3()).multiplyScalar(1 / n);
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; flip ? push(c, S[j], S[i]) : push(c, S[i], S[j]); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
}

/** World position of a local point on an object (for label anchors that move with the part). */
export const worldOf = (obj, x = 0, y = 0, z = 0) => () => { obj.updateWorldMatrix(true, false); return V3(x, y, z).applyMatrix4(obj.matrixWorld); };

/** Bilingual helper for model text. */
export const L = (tr, en) => ({ tr, en });

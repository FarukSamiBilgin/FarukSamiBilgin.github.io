// T3 — the 3 MW rotor blade, lofted from lib/physics/blade-planform.js (the same planform the BEM solver uses).
// Blade frame: Y = span (radius from the rotor axis), X = towards the leading edge (direction of rotation), Z = downwind
// (suction side faces -Z, the pressure side faces the wind). Section outline: NACA 44xx with the local thickness ratio,
// blended into a circle at the root. The module also exports the geometry helpers that lib/models/hawt.js reuses.
import { BLADE, planform, stations } from '../physics/blade-planform.js';

export const NF = 26;   // outline points per side
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Section outline in (u, v): u from the pitch axis towards the trailing edge, v towards the suction side. TE(upper) -> LE -> TE(lower). */
export function sectionUV(K, st, nf = NF) {
  const { c, tc, aero } = st;
  const tcf = Math.min(0.40, Math.max(0.15, tc));
  const foil = K.naca4('44' + String(Math.round(tcf * 100)).padStart(2, '0'), nf);
  return foil.map((p, i) => {
    const a = i <= nf ? Math.PI * i / nf : Math.PI + Math.PI * (i - nf) / nf;
    const uc = 0.5 * c * Math.cos(a), vc = 0.5 * c * Math.sin(a);
    return [K.lerp(uc, (p[0] - 0.35) * c, aero), K.lerp(vc, p[1] * c, aero)];
  });
}
/** (u, v) of station st -> blade-frame (x, z) */
export function toXZ(K, st, u, v) {
  const th = st.twistDeg * K.D2R, cs = Math.cos(th), sn = Math.sin(th);
  return [-u * cs + v * sn, -u * sn - v * cs];
}
/** inward offset of a closed outline by d (outline is counter-clockwise in (u, v)) */
export function insetUV(loop, d) {
  const n = loop.length;
  return loop.map((p, i) => {
    const a = loop[(i + n - 1) % n], b = loop[(i + 1) % n];
    let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    return [p[0] - d * ty, p[1] + d * tx];
  });
}
/** laminate thickness of the outer skin at radius r (m): thick root laminate, thin sandwich panels outboard */
export const skinT = r => { const k = sm(2.5, 7, r); return 0.10 * (1 - k) + k * (0.012 + 0.020 * (1 - r / BLADE.R)); };
/** spar-cap thickness at radius r (m), typical */
export const capT = r => 0.008 + 0.06 * Math.pow(Math.max(0, 1 - r / BLADE.R), 0.8);

/** v on the upper (side=1) or lower (side=-1) side of an outline at chordwise position u */
export function vAt(loop, nf, side, u) {
  const pts = side > 0 ? loop.slice(0, nf + 1) : loop.slice(nf).concat([loop[0]]);
  let best = pts[0][1], bd = 1e9;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], lo = Math.min(a[0], b[0]), hi = Math.max(a[0], b[0]);
    if (u >= lo - 1e-9 && u <= hi + 1e-9 && hi > lo) return a[1] + (b[1] - a[1]) * (u - a[0]) / (b[0] - a[0]);
    const d = Math.min(Math.abs(u - a[0]), Math.abs(u - b[0])); if (d < bd) { bd = d; best = Math.abs(u - a[0]) < Math.abs(u - b[0]) ? a[1] : b[1]; }
  }
  return best;
}

/** Indexed lofted surface through equal-length point rows; smooth normals. */
export function loftGrid(K, secs, closed = false) {
  const { THREE } = K, ns = secs.length, n = secs[0].length, pos = new Float32Array(ns * n * 3);
  secs.forEach((S, s) => S.forEach((p, i) => { const o = (s * n + i) * 3; pos[o] = p.x; pos[o + 1] = p.y; pos[o + 2] = p.z; }));
  const idx = [], m = closed ? n : n - 1;
  for (let s = 0; s < ns - 1; s++) for (let i = 0; i < m; i++) {
    const j = (i + 1) % n, a = s * n + i, b = (s + 1) * n + i, c = (s + 1) * n + j, d = s * n + j; idx.push(a, b, c, a, c, d);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** Flip triangle winding so the normals agree with `hint`: 'out' (away from the span axis), 'in', 'vol' (closed solid: positive volume),
 *  a Vector3, or a function (centroid, areaNormal) -> signed number. Works on indexed and non-indexed geometry. */
export function orient(K, g, hint) {
  const P = g.attributes.position, I = g.index, nT = (I ? I.count : P.count) / 3, V = K.THREE.Vector3;
  const a = new V(), b = new V(), c = new V(), ctr = new V(), n = new V(); let sum = 0;
  for (let t = 0; t < nT; t++) {
    const i0 = I ? I.getX(3 * t) : 3 * t, i1 = I ? I.getX(3 * t + 1) : 3 * t + 1, i2 = I ? I.getX(3 * t + 2) : 3 * t + 2;
    a.fromBufferAttribute(P, i0); b.fromBufferAttribute(P, i1); c.fromBufferAttribute(P, i2);
    n.subVectors(b, a).cross(new V().subVectors(c, a)); ctr.copy(a).add(b).add(c).multiplyScalar(1 / 3);
    if (hint === 'vol') sum += a.dot(new V().crossVectors(b, c));
    else if (hint === 'out') sum += n.x * ctr.x + n.z * ctr.z;
    else if (hint === 'in') sum -= n.x * ctr.x + n.z * ctr.z;
    else if (typeof hint === 'function') sum += hint(ctr, n);
    else sum += n.dot(hint);
  }
  if (sum < 0) {
    if (I) for (let t = 0; t < nT; t++) { const k = I.getX(3 * t + 1); I.setX(3 * t + 1, I.getX(3 * t + 2)); I.setX(3 * t + 2, k); }
    else for (let t = 0; t < nT; t++) { const x = P.getX(3 * t + 1), y = P.getY(3 * t + 1), z = P.getZ(3 * t + 1); P.setXYZ(3 * t + 1, P.getX(3 * t + 2), P.getY(3 * t + 2), P.getZ(3 * t + 2)); P.setXYZ(3 * t + 2, x, y, z); }
    g.computeVertexNormals();
  }
  return g;
}
/** closed solid through rows (flat caps) with outward-facing normals */
export function solidLoft(K, secs) { return orient(K, K.loft(secs, true), 'vol'); }
/** Flat fan closing a section row (outward normal along `dir`). */
export function capFan(K, sec, dir) {
  const c = sec.reduce((a, p) => a.add(p), K.V3()).multiplyScalar(1 / sec.length), n = sec.length, pos = [];
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; pos.push(c.x, c.y, c.z, sec[i].x, sec[i].y, sec[i].z, sec[j].x, sec[j].y, sec[j].z); }
  const g = new K.THREE.BufferGeometry(); g.setAttribute('position', new K.THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return orient(K, g, dir);
}
/** InstancedMesh from a list of matrices */
export function instanced(K, geo, mat, mats, parent) {
  const im = new K.THREE.InstancedMesh(geo, mat, mats.length);
  mats.forEach((m, i) => im.setMatrixAt(i, m)); im.instanceMatrix.needsUpdate = true; im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false;
  if (parent) parent.add(im); return im;
}
export function mat4(K, [x, y, z], [rx, ry, rz] = [0, 0, 0], [sx, sy, sz] = [1, 1, 1]) {
  const o = new K.THREE.Object3D(); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.scale.set(sx, sy, sz); o.updateMatrix(); return o.matrix.clone();
}

/** Closed outer skin of the blade (for the turbine model): root cap included, vertex colours (white, red tip). */
export function bladeOuter(K, { n = 44, nf = NF, tipRed = 4.0 } = {}) {
  const sts = stations(n), secs = sts.map(st => sectionUV(K, st, nf).map(([u, v]) => { const [x, z] = toXZ(K, st, u, v); return K.V3(x, st.r, z); }));
  const g = orient(K, loftGrid(K, secs, true), 'out');
  const tip = capFan(K, secs[secs.length - 1], K.V3(0, 1, 0)), root = capFan(K, secs[0], K.V3(0, -1, 0));
  const out = K.merge([g, tip, root]), pos = out.attributes.position, col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) { const red = pos.getY(i) > BLADE.R - tipRed; col[3 * i] = red ? 0.78 : 1; col[3 * i + 1] = red ? 0.16 : 1; col[3 * i + 2] = red ? 0.11 : 1; }
  out.setAttribute('color', new K.THREE.BufferAttribute(col, 3)); return out;
}

/* =========================================================================================================== */
export default function build(K) {
  const { THREE, M, group, mesh, boxG, cylAx, cylY, P, sstep, L, worldOf, fade, V3, Bucket, D2R } = K;
  const R = BLADE.R, r0 = BLADE.rHub, span = R - r0, NS = 44, nf = NF;
  const sts = stations(NS), uvs = sts.map(st => sectionUV(K, st, nf));
  const fmt = (x, d = 1) => x.toFixed(d), fmtT = (x, d = 1) => x.toFixed(d).replace('.', ',');
  const v3 = (st, u, v, y = st.r) => { const [x, z] = toXZ(K, st, u, v); return V3(x, y, z); };
  const loop3 = (st, uv) => uv.map(([u, v]) => v3(st, u, v));
  const planAt = r => planform(r);
  const sect = r => { const st = planAt(r); return { st, uv: sectionUV(K, st, nf) }; };

  const root = group();
  // ---------- hall floor, cradles ----------
  mesh(boxG(66, 0.3, 18, 26, -0.15, 0), M.concrete, root, false);

  // blade frame: span -> world +X, suction side -> +Y, leading edge -> -Z
  const bf = group(root), bl = group(bf); bl.position.y = -r0;
  bf.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V3(0, 0, -1), V3(1, 0, 0), V3(0, -1, 0)));
  // lowest point of the blade in the cradle plane -> floor clearance
  let zmax = 0; sts.forEach((st, i) => uvs[i].forEach(([u, v]) => { zmax = Math.max(zmax, toXZ(K, st, u, v)[1]); }));
  bf.position.y = zmax + 0.55;

  // ---------- skins: suction and pressure half shells (outer paint, inner laminate, bond edges) ----------
  const outer = sts.map((st, i) => loop3(st, uvs[i]));
  const inner = sts.map((st, i) => loop3(st, insetUV(uvs[i], skinT(st.r))));
  const pick = (S, i0, i1) => S.map(row => { const o = []; for (let i = i0; i <= i1; i++) o.push(row[i % row.length]); return o; });
  const halves = (i0, i1, wrapTE) => {
    const A = pick(outer, i0, i1), B = pick(inner, i0, i1), m = A[0].length;
    const so = orient(K, loftGrid(K, A), 'out'), si = orient(K, loftGrid(K, B), 'in');
    const edge = (iAt, dir) => orient(K, loftGrid(K, A.map((row, s) => [row[iAt], B[s][iAt]])), dir);
    const t0 = A[0][1].clone().sub(A[0][0]), t1 = A[0][m - 1].clone().sub(A[0][m - 2]);
    const ends = [0, NS].map(s => orient(K, loftGrid(K, A[s].map((p, i) => [p, B[s][i]])), V3(0, s ? 1 : -1, 0)));
    return { so, si, edges: K.merge([edge(0, t0.clone().negate()), edge(m - 1, t1), ...ends]) };
  };
  const hs = halves(0, nf), hp = halves(nf, 2 * nf);
  const sucG = group(bl), preG = group(bl);
  const tipMat = M.red;
  for (const [G, h] of [[sucG, hs], [preG, hp]]) {
    mesh(h.so, M.paint, G); mesh(h.si, M.glass, G, false); mesh(h.edges, M.glass, G, false);
  }
  // red tip band, a thin copy of the outer skin over the outboard 4 m
  { const k0 = sts.findIndex(st => st.r > R - 4) - 1;
    for (const [G, i0, i1] of [[sucG, 0, nf], [preG, nf, 2 * nf]]) { const A = pick(outer.slice(k0), i0, i1).map(row => row.map(p => p.clone().multiplyScalar(1))); const g = orient(K, loftGrid(K, A), 'out'); g.scale(1.0015, 1, 1.0015); mesh(g, tipMat, G, false); } }

  // leading-edge protection (erosion shield over the outboard 60 % of the blade) and trailing-edge / leading-edge bond lines
  const leB = new Bucket(), leP = new Bucket(), bondB = new Bucket();
  { const k0 = sts.findIndex(st => st.r > 0.4 * R), k = 5;
    const mk = (i0, i1) => orient(K, loftGrid(K, sts.slice(k0).map((st, s) => uvs[s + k0].slice(i0, i1 + 1).map(([u, v]) => {
      const [x, z] = toXZ(K, st, u, v), l = Math.hypot(x, z) || 1; return V3(x * (1 + 0.004 / l), st.r, z * (1 + 0.004 / l)); }))), 'out');
    leP.add(M.rubber, mk(nf - k, nf)); leB.add(M.rubber, mk(nf, nf + k)); }
  const bead = (st, uv, u, hw, side) => {
    const g = vAt(uv, nf, 1, u) - vAt(uv, nf, -1, u) - 2 * skinT(st.r), hh = Math.max(0.006, Math.min(0.03, 0.4 * g)), ring = [];
    for (let i = 0; i < 8; i++) { const a = Math.PI * 2 * i / 8; ring.push(v3(st, u + hw * Math.cos(a), (side * 0.0) + hh * Math.sin(a))); } return ring;
  };
  { const k0 = sts.findIndex(st => st.r > 5);
    const te = [], le = [];
    for (let s = k0; s <= NS - 1; s++) { const st = sts[s], uv = uvs[s]; if (st.r > R - 0.8) break; te.push(bead(st, uv, 0.65 * st.c - 0.08 * Math.max(0.5, Math.min(1, st.c / 1.5)) - 0.015, 0.045, 0)); le.push(bead(st, uv, -0.35 * st.c + 0.1 * Math.min(1, st.c / 1.5) + 0.01, 0.04, 0)); }
    bondB.add(M.insul, solidLoft(K, te)); bondB.add(M.insul, solidLoft(K, le)); }
  // beads sit on the pressure shell, so they move with it
  bondB.build(preG, { cast: false }); leP.build(sucG, { cast: false }); leB.build(preG, { cast: false });

  // ---------- box spar: UD spar caps, two sandwich shear webs ----------
  const beam = group(bl), capsB = new Bucket(), webB = new Bucket();
  const sp = sts.map((st, i) => ({ st, uv: uvs[i], i })).filter(o => o.st.r >= 4.5 && o.st.r <= 0.965 * R);
  const U = (st, xc) => (xc - 0.35) * st.c, XC0 = 0.24, XC1 = 0.56, W1 = 0.28, W2 = 0.52, tsk = o => skinT(o.st.r) + 0.002;
  for (const side of [1, -1]) {
    const rows = sp.map(o => { const { st, uv } = o, a = U(st, XC0), b = U(st, XC1), ta = capT(st.r);
      const va = vAt(uv, nf, side, a) - side * tsk(o), vb = vAt(uv, nf, side, b) - side * tsk(o);
      return [v3(st, a, va), v3(st, b, vb), v3(st, b, vb - side * ta), v3(st, a, va - side * ta)]; });
    capsB.add(M.carbon, solidLoft(K, rows));
  }
  for (const xc of [W1, W2]) {
    const layers = [[-0.0195, -0.0155, M.glass], [-0.0155, 0.0155, M.foam], [0.0155, 0.0195, M.glass]];
    for (const [d0, d1, mat] of layers) {
      const rows = sp.map(o => { const { st, uv } = o, u = U(st, xc), vt = vAt(uv, nf, 1, u) - tsk(o) - capT(st.r) * 0.5, vb = vAt(uv, nf, -1, u) + tsk(o) + capT(st.r) * 0.5;
        return [v3(st, u + d0, vt), v3(st, u + d1, vt), v3(st, u + d1, vb), v3(st, u + d0, vb)]; });
      webB.add(mat, solidLoft(K, rows));
    }
  }
  capsB.build(beam, { cast: false }); webB.build(beam, { cast: false });

  // ---------- section plates (step 2) ----------
  const slices = group(bl), sliceStations = [4.5, 12, 22, 33, 44, 54];
  const slicePos = [];
  for (const r of sliceStations) {
    const { st, uv } = sect(r), shape = new THREE.Shape(uv.map(([u, v]) => { const [x, z] = toXZ(K, st, u, v); return new THREE.Vector2(x, -z); }));
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.10, bevelEnabled: false, curveSegments: 4 }).rotateX(-Math.PI / 2).translate(0, r - 0.05, 0);
    const m = mesh(g, M.paint2, slices); m.userData.r = r;
    const A = v3(st, -0.35 * st.c, 0, r), B = v3(st, 0.65 * st.c, 0, r);
    mesh(cylAx(0.035, A, B, 8), M.red, slices, false);
    mesh(new THREE.SphereGeometry(0.09, 12, 8).translate(0, r, 0), M.black, slices, false);
    slicePos.push({ r, st });
  }

  // ---------- root: T-bolts and cross barrels on the bolt circle ----------
  const rootG = group(bl), NB = 90, rb = BLADE.rootD / 2 - 0.058;
  { const studs = [], nuts = [], barrels = [];
    for (let i = 0; i < NB; i++) {
      const a = 2 * Math.PI * i / NB, x = rb * Math.cos(a), z = rb * Math.sin(a);
      studs.push(mat4(K, [x, r0 - 0.20, z]));
      nuts.push(mat4(K, [x, r0 - 0.34, z]));
      barrels.push(mat4(K, [x, r0 + 0.32, z], [Math.PI / 2, -a + Math.PI / 2 + Math.PI, 0]));
    }
    // studs: M36, protruding 0.55 m from the root face (r0 - 0.35 ... r0 + 0.2 inside the laminate)
    instanced(K, new THREE.CylinderGeometry(0.018, 0.018, 0.75, 10), M.steel, studs.map((m, i) => { const a = 2 * Math.PI * i / NB; return mat4(K, [rb * Math.cos(a), r0 - 0.02, rb * Math.sin(a)]); }), rootG);
    instanced(K, new THREE.CylinderGeometry(0.032, 0.032, 0.032, 6), M.steelD, nuts.map((m, i) => { const a = 2 * Math.PI * i / NB; return mat4(K, [rb * Math.cos(a), r0 - 0.18, rb * Math.sin(a)]); }), rootG);
    // cross barrels: axis tangential
    instanced(K, new THREE.CylinderGeometry(0.03, 0.03, 0.07, 10).rotateX(Math.PI / 2), M.steelD, barrels.map((m, i) => { const a = 2 * Math.PI * i / NB; return mat4(K, [rb * Math.cos(a), r0 + 0.30, rb * Math.sin(a)], [0, -a, 0]); }), rootG);
  }

  // ---------- lightning protection ----------
  const lightG = group(bl);
  const uc = st => W2 * 0 + U(st, W2) + 0.045;
  const condPts = [];
  for (let s = 0; s < NS; s++) { const st = sts[s]; if (st.r < 2.2 || st.r > R - 0.25) continue; condPts.push(v3(st, uc(st), 0)); }
  mesh(K.tube(condPts, 0.02, 90, 8), M.copper, lightG, false);
  const recR = [30, 38, 44, 49, 52, 54];
  const rcvB = new Bucket(), brB = new Bucket();
  for (const r of recR) {
    const { st, uv } = sect(r);
    for (const side of [1, -1]) {
      const u = U(st, 0.34), vS = vAt(uv, nf, side, u), p = v3(st, u, vS), pin = v3(st, u, vS - side * skinT(r) - 0.01);
      const n = v3(st, u, vS + side).sub(p).normalize();
      rcvB.add(M.steel, K.cylAx(0.06, p.clone().addScaledVector(n, -0.02), p.clone().addScaledVector(n, 0.02), 14));
      brB.add(M.copper, cylAx(0.006, p.clone().addScaledVector(n, -0.01), v3(st, uc(st), 0, r), 6));
    }
  }
  { const stT = planAt(R - 0.02); rcvB.add(M.steel, new THREE.SphereGeometry(0.05, 12, 8).translate(...v3(stT, 0.0, 0, R - 0.03).toArray())); brB.add(M.copper, cylAx(0.006, v3(stT, 0, 0, R - 0.05), v3(stT, uc(stT), 0, R - 0.5), 6)); }
  rcvB.build(lightG, { cast: false }); brB.build(lightG, { cast: false });
  { const stR = planAt(r0); const A = v3(stR, uc(stR), 0, 2.2), B = v3(stR, 0.9 * 1.5, 0, r0 - 0.25);
    mesh(K.tube([A, V3(A.x, 1.3, A.z), V3(B.x, r0 - 0.05, B.z)], 0.012, 20, 8), M.copper, lightG, false);
    mesh(K.rbox(0.18, 0.14, 0.05, 0.01, B.x, r0 - 0.3, B.z), M.copper, lightG); }

  // ---------- cradles (steel frame, foam saddle) ----------
  { const cb = new Bucket();
    for (const r of [5.5, 24, 42]) {
      const { st, uv } = sect(r), x = r - r0, topY = bf.position.y - Math.max(...uv.map(([u, v]) => toXZ(K, st, u, v)[1])), zc = 0.15 * st.c;
      cb.add(M.foam, K.rbox(0.9, topY, st.c * 0.55, 0.05, x, topY / 2, zc));
      cb.add(M.steelD, boxG(0.14, 0.34, st.c * 1.2, x - 0.55, 0.17, zc)); cb.add(M.steelD, boxG(0.14, 0.34, st.c * 1.2, x + 0.55, 0.17, zc));
    }
    cb.build(root); }

  // ---------- texts, steps ----------
  const kCap = sp.length ? capT(R / 2) : 0;
  const pf = r => { const p = planAt(r); return `${fmtT(p.c, 2)} m · ${fmtT(p.twistDeg, 1)}° · ${Math.round(p.tc * 100)} %`; };
  const pfEn = r => { const p = planAt(r); return `${fmt(p.c, 2)} m · ${fmt(p.twistDeg, 1)}° · ${Math.round(p.tc * 100)} %`; };
  const rM = planAt(BLADE.rMax);
  const steps = [
    { title: L('Kanat, bütün', 'The blade, whole'), meta: L(`${fmtT(span, 1)} m uzunluk`, `${fmt(span, 1)} m long`),
      text: L(`3 MW rotorun üç kanadından biri, taşıma kızağında yatıyor. Kök flanşından uca ${fmtT(span, 1)} m; kök ${fmtT(BLADE.rootD, 1)} m çaplı bir silindir, uca doğru incelen bir kanat profiline dönüşür.`,
        `One of the three blades of the 3 MW rotor, lying in its transport cradles. ${fmt(span, 1)} m from root flange to tip; the root is a ${fmt(BLADE.rootD, 1)} m cylinder that turns into a tapering aerofoil.`), cam: { tgt: [26, 1.5, 0], d: 84, az: 22, el: 16 } },
    { title: L('Profil kesitleri, kökten uca', 'Aerofoil sections, root to tip'), meta: L('kord ve burulma', 'chord and twist'),
      text: L(`Kesitler kök dairesinden en büyük korda (${fmtT(rM.c, 1)} m, r = ${BLADE.rMax} m) ve oradan ${fmtT(planAt(R).c, 1)} m'lik uç kordına küçülür. Her kesit, rüzgâra göre açısını korumak için biraz farklı çevrilmiştir: kökte ${fmtT(planAt(5).twistDeg, 0)}°, uçta ${fmtT(planAt(R).twistDeg, 1)}°.`,
        `The sections go from the root circle to the maximum chord (${fmt(rM.c, 1)} m at r = ${BLADE.rMax} m) and shrink to a ${fmt(planAt(R).c, 1)} m tip chord. Each is turned a little differently to keep its angle to the wind: ${fmt(planAt(5).twistDeg, 0)}° at the root, ${fmt(planAt(R).twistDeg, 1)}° at the tip.`), cam: { tgt: [27, 2, 0], d: 78, az: 14, el: 22 } },
    { title: L('Dış kabuk açılır', 'Outer shell opened'), meta: L('cam elyaf', 'glass fibre'),
      text: L('Kanat iki yarım kabuktan yapılır: emme tarafı ve basınç tarafı. Her biri cam elyaf kumaşın epoksi ile kalıpta infüzyonuyla üretilir; ön ve arka kenarda yapıştırılırlar. Kabuk kalınlığı kökte 100 mm, uçta birkaç mm\'dir (tipik).',
        'The blade is two half shells, suction side and pressure side, each infused with epoxy in a mould from glass-fibre fabric and bonded at the leading and trailing edges. Shell thickness runs from about 100 mm at the root to a few mm at the tip (typical).'), cam: { tgt: [16, 3.5, -0.5], d: 52, az: 28, el: 30 } },
    { title: L('Kiriş başlıkları ve kesme gövdeleri', 'Spar caps and shear webs'), meta: L('kutu kiriş', 'box beam'),
      text: L('Eğilme yükünü kutu kiriş taşır: iki tek yönlü (UD) kiriş başlığı ve aralarında iki kesme gövdesi. Gövdeler köpük çekirdekli sandviçtir (cam elyaf yüzey, köpük orta). Başlık kalınlığı kökten uca ince­lir; burada karbon varsayıldı (tipik, cam UD da kullanılır).',
        'Bending is carried by a box beam: two unidirectional (UD) spar caps joined by two shear webs. The webs are sandwiches (glass-fibre faces, foam core). Cap thickness tapers from root to tip; carbon is assumed here (typical; glass UD is also used).'), cam: { tgt: [10, 2, 0], d: 26, az: 40, el: 38 } },
    { title: L('Ön kenar koruması, arka kenar yapıştırması', 'Leading-edge protection, trailing-edge bond'), meta: L('yapıştırma hatları', 'bond lines'),
      text: L('Kabuklar arka kenarda ve ön kenarda macun yapıştırıcı şeritle birleştirilir; arka kenar yapıştırması kanadın en çok yorulan dikişlerinden biridir. Dış 60 % boyunca ön kenara, yağmur ve dolu aşınmasına karşı elastomer koruma bandı yapıştırılır.',
        'The shells are joined along the trailing and leading edge by a bead of paste adhesive; the trailing-edge bond is one of the most fatigue-loaded seams of the blade. Over the outer 60 % an elastomer erosion shield is bonded to the leading edge against rain and hail.'), cam: { tgt: [22, 2.2, 0.8], d: 22, az: 10, el: 18 } },
    { title: L('Kök: T-cıvatalar', 'Root: T-bolts'), meta: L(`${NB} cıvata (tipik)`, `${NB} bolts (typical)`),
      text: L(`Kök, laminata gömülü çapraz kovanlara vidalı ${NB} adet M36 saplamayla (tipik) pitch yatağına bağlanır. Cıvata dairesinin çapı yaklaşık ${fmtT(2 * rb, 2)} m, aralık ${fmtT(2 * Math.PI * rb / NB * 1000, 0)} mm'dir.`,
        `The root is bolted to the pitch bearing with ${NB} M36 studs (typical) threaded into cross barrels embedded in the laminate. The bolt circle is about ${fmt(2 * rb, 2)} m in diameter, a pitch of ${fmt(2 * Math.PI * rb / NB * 1000, 0)} mm.`), cam: { tgt: [0.2, 2.1, 0], d: 6.2, az: -58, el: 12 } },
    { title: L('Yıldırım koruması', 'Lightning protection'), meta: L('alıcılar ve iletken', 'receptors and conductor'),
      text: L('Uçta ve dış 25 m boyunca her iki yüzeyde metal alıcılar yıldırımı yakalar. Kanadın içinden, arka kesme gövdesi boyunca bakır bir iniş iletkeni kökteki bağlantı pabucuna iner; oradan hub ve kuleye topraklanır (tipik).',
        'Metal receptors at the tip and on both surfaces over the outer 25 m catch the strike. A copper down conductor runs inside the blade along the rear web to the root lug, and from there through the hub and tower to earth (typical).'), cam: { tgt: [43, 1.8, 0], d: 36, az: 18, el: 24 } },
    { title: L('Plan şekli verileri', 'Planform data'), meta: L('kord · burulma · t/c', 'chord · twist · t/c'),
      text: L(`Çizilen kanat, BEM çözücünün kullandığı plan şeklidir (Betz en iyisi, kord ${fmtT(BLADE.cMax, 1)} m ile sınırlı). Üç kesitte kord, burulma ve kalınlık oranı etiketlerde verilmiştir.`,
        `The drawn blade is the planform the BEM solver uses (Betz optimum, chord capped at ${fmt(BLADE.cMax, 1)} m). Chord, twist and thickness ratio at three stations are given in the labels.`), cam: { tgt: [26, 1.5, 0], d: 84, az: 22, el: 16 } }
  ];

  // ---------- labels ----------
  const A = (r, u, v) => { const st = planAt(r); const [x, z] = toXZ(K, st, u, v); return worldOf(bl, x, r, z); };
  const labels = [
    { at: A(r0, 0, 0), text: L('Kök flanşı', 'Root flange'), k0: 0, k1: 0, dx: -70, dy: 50 },
    { at: A(12, -0.35 * rM.c, 0), text: L('Ön kenar', 'Leading edge'), k0: 0, k1: 0, dx: 60, dy: 70 },
    { at: A(34, 0.65 * planAt(34).c, 0), text: L('Arka kenar', 'Trailing edge'), k0: 0, k1: 0, dx: 60, dy: -60 },
    { at: A(R, 0, 0), text: L('Uç', 'Tip'), k0: 0, k1: 0, dx: 0, dy: -55 },
    { at: A(24, 0, 0.5), text: L('Emme tarafı', 'Suction side'), k0: 0, k1: 0, dx: -40, dy: -60 },

    { at: A(4.5, 0, 0), text: L('Kök dairesi', 'Root circle'), k0: 1, k1: 1, dx: -70, dy: 60 },
    { at: A(12, 0.65 * 4.2, 0), text: L(`En büyük kord ${fmtT(rM.c, 1)} m`, `Max chord ${fmt(rM.c, 1)} m`), k0: 1, k1: 1, dx: 20, dy: 80 },
    { at: A(33, 0, 0), text: L(`r = 33 m · ${pf(33)}`, `r = 33 m · ${pfEn(33)}`), k0: 1, k1: 1, dx: 60, dy: -70 },
    { at: A(54, 0, 0), text: L('Uç kesiti', 'Tip section'), k0: 1, k1: 1, dx: 50, dy: -50 },

    { at: (() => { const st = planAt(14), [x, z] = toXZ(K, st, 0, 0.3 * st.c * 0 + vAt(uvs[0], nf, 1, 0) * 0 + 0.55); return worldOf(sucG, x, 14, z); })(), text: L('Emme tarafı kabuğu', 'Suction shell'), k0: 2, k1: 2, dx: 60, dy: -50 },
    { at: A(14, 0.3, -0.1), text: L('Basınç tarafı kabuğu', 'Pressure shell'), k0: 2, k1: 2, dx: -60, dy: 60 },
    { at: A(8, U(planAt(8), 0.4), -0.3), text: L('Kiriş başlığı', 'Spar cap'), k0: 2, k1: 2, dx: 60, dy: 40 },

    { at: A(10, U(planAt(10), 0.4), 0.35), text: L('Kiriş başlığı (UD)', 'Spar cap (UD)'), k0: 3, k1: 3, dx: 60, dy: -60 },
    { at: A(8, U(planAt(8), W1), 0), text: L('Ön kesme gövdesi', 'Front shear web'), k0: 3, k1: 3, dx: -70, dy: 50 },
    { at: A(12, U(planAt(12), W2), 0), text: L('Arka kesme gövdesi', 'Rear shear web'), k0: 3, k1: 3, dx: 70, dy: 70 },
    { at: A(6.5, U(planAt(6.5), W1) - 0.01, 0.05), text: L('Köpük çekirdek', 'Foam core'), k0: 3, k1: 3, dx: -80, dy: -40 },

    { at: A(20, 0.65 * planAt(20).c - 0.12, 0), text: L('Arka kenar yapıştırması', 'Trailing-edge bond'), k0: 4, k1: 4, dx: 60, dy: -60 },
    { at: A(20, -0.35 * planAt(20).c + 0.1, 0), text: L('Ön kenar yapıştırması', 'Leading-edge bond'), k0: 4, k1: 4, dx: -60, dy: 60 },
    { at: A(34, -0.35 * planAt(34).c, 0), text: L('Ön kenar koruma bandı', 'Leading-edge shield'), k0: 4, k1: 4, dx: -80, dy: -60 },

    { at: A(r0, 1.2, 0.95 * 0), text: L('Kök yüzü', 'Root face'), k0: 5, k1: 5, dx: -70, dy: -60 },
    { at: worldOf(bl, rb, r0 - 0.3, 0), text: L('Saplama M36', 'M36 stud'), k0: 5, k1: 5, dx: -60, dy: 50 },
    { at: worldOf(bl, 0, r0 + 0.3, rb), text: L('Çapraz kovan', 'Cross barrel'), k0: 5, k1: 5, dx: 60, dy: 60 },
    { at: worldOf(bl, -rb, r0 + 0.6, 0), text: L('Kök laminatı', 'Root laminate'), k0: 5, k1: 5, dx: 70, dy: -50 },

    { at: A(R, 0, 0), text: L('Uç alıcısı', 'Tip receptor'), k0: 6, k1: 6, dx: 40, dy: -60 },
    { at: A(44, U(planAt(44), 0.34), planAt(44).c * 0.04), text: L('Yüzey alıcısı', 'Surface receptor'), k0: 6, k1: 6, dx: 40, dy: 60 },
    { at: A(20, uc(planAt(20)), 0), text: L('İniş iletkeni', 'Down conductor'), k0: 6, k1: 6, dx: -50, dy: 60 },
    { at: A(2.4, uc(planAt(2.4)), 0), text: L('Kök bağlantısı', 'Root connection'), k0: 6, k1: 6, dx: -40, dy: 50 },

    ...[[12, 1, 60, -70], [30, 0, 60, -65], [50, 0, 50, 60]].map(([r, , dx, dy]) => ({ at: A(r, 0.2, 0), text: L(`r = ${r} m: ${pf(r)}`, `r = ${r} m: ${pfEn(r)}`), k0: 7, k1: 7, dx, dy })),
    { at: A(r0, 0, 0), text: L('kord · burulma · t/c', 'chord · twist · t/c'), k0: 7, k1: 7, dx: -40, dy: 60 }
  ];

  const xr = (s, k) => P(s, k - 1) * (1 - P(s, k));        // active at step k only
  return {
    title: L('T3: Kanat', 'T3: The blade'), unit: 1, root, steps, labels,
    apply(s) {
      const A = k => sstep(0, 1, P(s, k - 1)), D = k => A(k) * (1 - A(k + 1));
      const x2 = D(2), x4 = D(4), x6 = D(6), x7 = D(7), xs = Math.min(1, x2 + x6 + x7);
      // suction shell: lifts in step 3, vanishes in step 4, comes back low in step 5, closes in step 6
      sucG.position.z = -(7 * A(3) * (1 - A(5)) + 1.3 * A(5) * (1 - A(6)));
      fade(sucG, (1 - 0.86 * xs) * (1 - A(4) * (1 - A(5))));
      fade(preG, 1 - 0.86 * Math.min(1, xs + x4));
      fade(slices, x2);
    }
  };
}

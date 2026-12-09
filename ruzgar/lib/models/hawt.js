// T1 — 3 MW horizontal-axis PMSG wind turbine, taken apart from the outside in.
// World frame: Y up, the rotor looks towards +Z (the wind comes from +Z). The nacelle frame ("drive") is tilted by DESIGN.hawt.tiltDeg
// about X; the rotor frame spins about the drive Z axis; each blade is lofted from lib/physics/blade-planform.js (see blade.js).
import { DESIGN } from '../design.js';
import { BLADE } from '../physics/blade-planform.js';
import { bladeOuter, instanced, mat4, orient, loftGrid, capFan } from './blade.js';

export default function build(K) {
  const { THREE, M, group, mesh, boxG, rbox, cylY, cylAx, ringY, lathe, tube, P, sstep, L, worldOf, fade, V3, Bucket, D2R, TAU, clamp, lerp } = K;
  const H = DESIGN.hawt, G = DESIGN.pmsgR, TR = DESIGN.trafo, CV = DESIGN.conv;

  /* ---------- numbers ---------- */
  const R = H.D / 2, TILT = H.tiltDeg * D2R, CONE = H.coneDeg * D2R;
  const AXY = 3.0, HUBZ = 5.0;                                   // shaft axis above the yaw plane, hub centre along the shaft
  const HT = H.hub - AXY - HUBZ * Math.sin(TILT);                // tower height to the yaw-bearing plane
  const Y0 = 0.35;                                               // tower base (top of the pedestal)
  const roT = y => lerp(H.tower.base, H.tower.top, (y - Y0) / (HT - Y0)) / 2;       // outer radius of the tower
  const wallT = y => 0.045 - 0.015 * (y - Y0) / (HT - Y0);
  const riT = y => roT(y) - wallT(y);
  const RB = BLADE.rHub, NB = 90, RBC = BLADE.rootD / 2 - 0.058;
  const STACK = G.Lstk, RG = G.Dg / 2, GAP = G.g;
  const fmtT = (x, d = 1) => x.toFixed(d).replace('.', ',');
  const fmtE = (x, d = 1) => x.toFixed(d);
  let rpm = H.nRated;
  const tipSpeed = n => Math.PI * H.D * n / 60;
  const sweptA = Math.PI * R * R;

  /* ---------- small helpers ---------- */
  const Zc = (r, z0, z1, seg = 32) => new THREE.CylinderGeometry(r, r, z1 - z0, seg).rotateX(Math.PI / 2).translate(0, 0, (z0 + z1) / 2);
  const Zr = (ri, ro, z0, z1, seg = 72) => ringY(ri, ro, 0, z1 - z0, 0, TAU, seg).rotateX(Math.PI / 2).translate(0, 0, z0);
  const Zl = (prof, seg = 72) => lathe(prof, seg).rotateX(Math.PI / 2);
  const dbl = m => { const c = m.clone(); c.side = THREE.DoubleSide; return c; };
  const towerMat = dbl(M.paint), castD = dbl(M.cast), galvD = dbl(M.galv);
  const hexG = (r, h) => new THREE.CylinderGeometry(r, r, h, 6);
  const at = (g, x, y, z) => g.translate(x, y, z);
  const ringPos = (n, r, f) => { const o = []; for (let i = 0; i < n; i++) { const a = TAU * i / n; o.push(f(a, r * Math.cos(a), r * Math.sin(a), i)); } return o; };   // x = r cos a, z = r sin a

  const root = group();

  /* ============================ ground ============================ */
  const ground = (() => {
    const nr = 36, ns = 96, pos = [], idx = [];
    for (let i = 0; i <= nr; i++) {
      const r = 160 * Math.pow(i / nr, 1.5);
      for (let j = 0; j < ns; j++) {
        const a = TAU * j / ns, amp = sstep(24, 100, r) * 2.6;
        pos.push(r * Math.cos(a), -0.02 + amp * (0.5 * Math.sin(3 * a + 0.045 * r) + 0.3 * Math.sin(5 * a - 0.08 * r + 1.3) + 0.35 * Math.sin(0.03 * r + a)), r * Math.sin(a));
      }
    }
    for (let i = 0; i < nr; i++) for (let j = 0; j < ns; j++) { const k = (j + 1) % ns, a = i * ns + j, b = (i + 1) * ns + j, c = (i + 1) * ns + k, d = i * ns + k; idx.push(a, c, b, a, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    if (g.attributes.normal.getY(ns * 5) < 0) { for (let t = 0; t < idx.length; t += 3) { const q = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = q; } g.setIndex(idx); g.computeVertexNormals(); }
    return mesh(g, M.grass, root, false);
  })();

  /* ============================ foundation ============================ */
  const found = group(root), footG = group(found), pedG = group(found), cageG = group(found);
  mesh(lathe([[0, -3.6], [10.5, -3.6], [10.5, -2.8], [4.0, -1.0], [3.2, -1.0], [0, -1.0]], 72), M.concrete, footG);
  mesh(cylY(3.2, -1.0, Y0, 0, 0, 72), M.concrete, pedG);
  { const b = new Bucket(), bars = [];
    // reinforcement: lower mat of bars, circumferential hoops, anchor cage with embedded bottom and template rings
    for (let i = 0; i < 24; i++) bars.push(mat4(K, [0, -3.35, 0], [0, Math.PI * i / 24, Math.PI / 2]));
    instanced(K, new THREE.CylinderGeometry(0.016, 0.016, 19.6, 6), M.steelD, bars, footG);
    for (const [r, y] of [[2.6, -3.3], [4.4, -3.3], [6.2, -3.3], [8.0, -3.3], [9.6, -3.3], [3.0, -1.5], [5.0, -2.1], [3.0, -1.1]]) b.add(M.steelD, new THREE.TorusGeometry(r, 0.018, 5, 96).rotateX(Math.PI / 2).translate(0, y, 0));
    for (const [r, off] of [[1.88, 0], [2.04, 0.5]]) {
      const pos = []; for (let i = 0; i < 60; i++) { const a = TAU * (i + off) / 60; pos.push([r * Math.cos(a), -r * Math.sin(a)]); }
      instanced(K, new THREE.CylinderGeometry(0.018, 0.018, 3.2, 8), M.steel, pos.map(([x, z]) => mat4(K, [x, -1.15, z])), cageG);
      instanced(K, hexG(0.032, 0.03), M.steelD, pos.map(([x, z]) => mat4(K, [x, Y0 + 0.2, z])), cageG);
    }
    b.add(M.steelR, ringY(1.76, 2.18, -2.78, -2.72, 0, TAU, 64)); b.add(M.steelR, ringY(1.76, 2.18, -0.25, -0.2, 0, TAU, 64));
    b.build(cageG);
  }
  mesh(ringY(1.62, 2.16, Y0, Y0 + 0.14, 0, TAU, 72), M.galv, cageG);   // tower base flange sits on the grout

  /* ============================ tower ============================ */
  const secY = [Y0, 20, 44, 70, HT], towerG = group(root), secs = [], EXP = 12;
  const doorA = 25 * D2R, ladA = 270 * D2R, cabA = 305 * D2R;   // azimuths measured from +Z towards +X
  const polar = (a, r, y) => V3(r * Math.sin(a), y, r * Math.cos(a));
  for (let k = 0; k < 4; k++) {
    const y0 = secY[k], y1 = secY[k + 1], g = group(towerG), shell = group(g), fit = group(g), b = new Bucket();
    mesh(lathe([[roT(y0), y0], [roT(y1), y1]], 80), towerMat, shell);
    // flanges (inward L-flanges) and bolt sets
    const fl = (y, up) => b.add(M.galv, ringY(riT(y) - 0.30, riT(y) + 0.002, up ? y - 0.07 : y, up ? y : y + 0.07, 0, TAU, 72));
    fl(y1, true); if (k > 0) fl(y0, false);
    if (k < 3) {
      const rf = riT(y1) - 0.15, nb = 100;
      instanced(K, new THREE.CylinderGeometry(0.018, 0.018, 0.30, 8), M.steel, ringPos(nb, rf, (a, x, z) => mat4(K, [x, y1 + 0.07, -z])), fit);
      instanced(K, hexG(0.032, 0.026), M.steelD, ringPos(nb, rf, (a, x, z) => mat4(K, [x, y1 - 0.085, -z])), fit);
      secs.nuts = secs.nuts || []; secs.nuts[k] = ringPos(nb, rf, (a, x, z) => mat4(K, [x, y1 + 0.095 + 0.0, -z]));
    }
    // internal platform, ladder, cable tray
    const yp = y1 - 0.55;
    b.add(M.galv, ringY(0.62, riT(yp) - 0.03, yp, yp + 0.05, 0, TAU, 56));
    const lp = polar(ladA, riT((y0 + y1) / 2) - 0.28, 0), rails = [-0.2, 0.2];
    for (const o of rails) b.add(M.alu, boxG(0.04, y1 - y0 - 0.1, 0.04, lp.x + o * Math.cos(ladA), (y0 + y1) / 2, lp.z - o * Math.sin(ladA)));
    const nr = Math.floor((y1 - y0 - 0.4) / 0.28), rungs = [];
    for (let i = 0; i < nr; i++) rungs.push(mat4(K, [lp.x, y0 + 0.3 + i * 0.28, lp.z], [0, ladA, Math.PI / 2]));
    instanced(K, new THREE.CylinderGeometry(0.012, 0.012, 0.4, 6), M.alu, rungs, fit);
    // power cables (3 phases x 2) and cleats
    const cp = polar(cabA, riT((y0 + y1) / 2) - 0.2, 0);
    for (let c = 0; c < 6; c++) { const ox = (c % 3 - 1) * 0.09, oy = (c < 3 ? 0 : 0.09); const q = polar(cabA, riT((y0 + y1) / 2) - 0.14 - oy, 0), tx = Math.cos(cabA) * ox, tz = -Math.sin(cabA) * ox;
      b.add(M.rubber, cylAx(0.034, V3(q.x + tx, y0 + 0.2, q.z + tz), V3(q.x + tx, y1 - 0.1, q.z + tz), 10)); }
    const cl = [], ncl = Math.floor((y1 - y0) / 3);
    for (let i = 0; i < ncl; i++) cl.push(mat4(K, [cp.x, y0 + 1.5 + i * 3, cp.z], [0, cabA, 0]));
    instanced(K, new THREE.BoxGeometry(0.34, 0.05, 0.05), M.steelD, cl, fit);
    b.build(fit);
    secs.push({ g, shell, fit, y0, y1, k });
  }
  // nuts of flange k belong to section k+1
  for (let k = 0; k < 3; k++) instanced(K, hexG(0.032, 0.026), M.steelD, secs.nuts[k], secs[k + 1].fit);
  // door, frame, step plate, ventilation louvres (section 1)
  { const dg = group(secs[0].fit), b = new Bucket(), zr = roT(1.5) + 0.01; dg.rotation.y = doorA;
    b.add(M.steelR, rbox(1.3, 2.4, 0.16, 0.04, 0, 0.35 + 1.4, zr)); b.add(M.paint, rbox(1.0, 2.1, 0.1, 0.03, 0, 0.35 + 1.4, zr + 0.07));
    b.add(M.steel, new THREE.CylinderGeometry(0.02, 0.02, 0.22, 8).rotateZ(Math.PI / 2).translate(0.32, 1.75, zr + 0.16));
    for (let i = 0; i < 6; i++) b.add(M.dark, boxG(0.5, 0.025, 0.02, 0, 2.55 + i * 0.045, zr + 0.13));
    b.add(M.galv, rbox(1.4, 0.12, 0.9, 0.02, 0, 0.2, zr + 0.6)); b.add(M.galv, rbox(1.4, 0.06, 0.45, 0.02, 0, 0.12, zr + 1.2));
    b.build(dg); }
  // base platform and electrical equipment (converter cabinets, MV switchgear)
  const baseEq = group(secs[0].fit);
  { const b = new Bucket(), yb = 0.9;
    b.add(M.steelR, new THREE.CylinderGeometry(riT(yb) - 0.04, riT(yb) - 0.04, 0.06, 64).translate(0, yb, 0));
    const cab = (x, z, ry, w, d, h, tag) => {
      const T = new THREE.Matrix4().makeRotationY(ry).setPosition(x, 0, z), a = (m, g) => b.add(m, g.applyMatrix4(T)), y0 = yb + 0.03;
      a(M.paint2, rbox(w, h, d, 0.02, 0, y0 + h / 2, 0));
      a(M.dark, boxG(0.008, h - 0.2, 0.006, 0, y0 + h / 2, d / 2 + 0.003));
      for (let i = 0; i < 6; i++) a(M.dark, boxG(w * 0.62, 0.02, 0.012, 0, y0 + h * 0.8 + i * 0.045 - 0.1, d / 2 + 0.006));
      a(M.steel, new THREE.CylinderGeometry(0.014, 0.014, 0.2, 8).translate(w * 0.36, y0 + h * 0.5, d / 2 + 0.03));
      a(tag === 'c' ? M.glowBlue : M.glow, boxG(0.05, 0.025, 0.01, -w * 0.3, y0 + h * 0.62, d / 2 + 0.006));
      a(M.black, boxG(w * 0.7, h * 0.3, 0.2, 0, y0 + h * 0.1, -d / 2 - 0.1));
    };
    [[110, 'm'], [150, 'g'], [190, 'd'], [230, 'c']].forEach(([deg, tag]) => { const a = deg * D2R, p = polar(a, 1.42, 0); cab(p.x, p.z, a + Math.PI, 0.9, 0.72, 2.2, tag); });
    b.build(baseEq); }

  /* ---------- pad-mount transformer and cabling (outside, at the tower foot) ---------- */
  const trafoG = group(root), trafoP = V3(7.0, 0, 3.4);
  trafoG.position.copy(trafoP); trafoG.rotation.y = Math.atan2(-trafoP.x, -trafoP.z);
  { const b = new Bucket();
    b.add(M.concrete, rbox(3.8, 0.3, 2.8, 0.03, 0, 0.1, 0));
    b.add(M.epoxy, rbox(2.2, 1.55, 1.25, 0.05, 0, 0.25 + 0.78, 0)); b.add(M.epoxy, rbox(2.3, 0.07, 1.35, 0.03, 0, 0.25 + 1.58, 0));
    for (let i = 0; i < 14; i++) b.add(M.epoxy, boxG(0.012, 1.15, 0.45, -0.78 + i * 0.12, 1.05, -(0.625 + 0.24)));
    b.add(M.steelD, boxG(1.7, 0.06, 0.06, 0, 0.55, -0.64)); b.add(M.steelD, boxG(1.7, 0.06, 0.06, 0, 1.55, -0.64));
    b.add(M.epoxy, new THREE.CylinderGeometry(0.24, 0.24, 1.7, 24).rotateZ(Math.PI / 2).translate(0.0, 2.52, -0.2)); b.add(M.steelD, boxG(0.06, 0.45, 0.06, -0.7, 2.18, -0.2)); b.add(M.steelD, boxG(0.06, 0.45, 0.06, 0.7, 2.18, -0.2));
    for (let i = 0; i < 3; i++) { const x = -0.55 + i * 0.55, prof = [[0.05, 1.83], [0.07, 1.9]]; for (let j = 0; j < 6; j++) { prof.push([0.13, 1.95 + j * 0.1], [0.13, 1.99 + j * 0.1], [0.075, 2.02 + j * 0.1]); }
      prof.push([0.04, 2.6], [0.0, 2.6]); b.add(M.porcelain, lathe(prof, 20).translate(x, 0, 0.1)); b.add(M.copper, cylY(0.012, 2.6, 2.78, x, 0.1, 8)); }
    b.add(M.steelR, rbox(1.6, 0.7, 0.35, 0.03, 0, 1.0, 0.8));
    for (let i = 0; i < 4; i++) b.add(M.copper, cylY(0.03, 1.2, 1.55, -0.5 + i * 0.33, 0.78, 10));
    b.add(M.steel, boxG(0.32, 0.2, 0.01, 0.7, 1.3, 0.64 - 0.0));
    b.build(trafoG); }
  const cableG = group(root);
  { const b = new Bucket(), dp = polar(doorA, roT(1.5) + 0.6, 0.35), lvEnd = V3(0, 1.3, 1.0).applyAxisAngle(V3(0, 1, 0), trafoG.rotation.y).add(trafoP);
    for (let i = 0; i < 3; i++) { const o = (i - 1) * 0.1; b.add(M.rubber, tube([V3(dp.x, 0.4, dp.z), V3(dp.x + 0.8, 0.12 + o * 0.2, dp.z + 0.8), V3(lvEnd.x - 1.2, 0.14, lvEnd.z - 0.5 + o), V3(lvEnd.x - 0.3, 0.5, lvEnd.z - 0.1 + o), V3(lvEnd.x, lvEnd.y - 0.1 + o, lvEnd.z)], 0.045, 24, 8)); }
    for (let i = 0; i < 3; i++) { const x = -0.55 + i * 0.55, hv = V3(x, 2.78, 0.1).applyAxisAngle(V3(0, 1, 0), trafoG.rotation.y).add(trafoP);
      b.add(M.rubber, tube([hv, V3(hv.x, 3.1, hv.z), V3(hv.x + 1.2 + i * 0.3, 2.6, hv.z + 0.9), V3(hv.x + 3.2 + i * 0.3, 0.0, hv.z + 2.8 + 0.2 * i), V3(hv.x + 3.4 + i * 0.3, -0.9, hv.z + 3.0 + 0.2 * i), V3(hv.x + 18, -0.9, hv.z + 9 + 0.2 * i)], 0.04, 36, 8)); }
    b.build(cableG); }

  /* ============================ yaw system and nacelle ============================ */
  const topG = group(root);                       // follows the tower exploding upwards; static with respect to the tower top
  const upper = group(topG);                      // bedplate and everything above; lifts in the yaw step
  const tiltG = group(upper); tiltG.position.y = AXY; tiltG.rotation.x = -TILT;
  const yawStatic = group(topG);
  // yaw bearing, internal gear, brake disc, tower-top flange
  { const b = new Bucket();
    b.add(M.galv, ringY(1.18, 1.95, -0.12, 0, 0, TAU, 72));
    b.add(M.steelR, ringY(1.46, 1.95, 0, 0.45, 0, TAU, 72)); b.add(M.black, ringY(1.455, 1.465, 0.2, 0.25, 0, TAU, 72));
    b.add(M.steelD, ringY(0.78, 1.08, 0.10, 0.14, 0, TAU, 64));
    for (let i = 0; i < 6; i++) b.add(M.steelD, new THREE.BoxGeometry(0.40, 0.04, 0.14).translate(1.27, 0.12, 0).rotateY((45 + 60 * i) * D2R));
    b.build(yawStatic);
    instanced(K, new THREE.BoxGeometry(0.07, 0.30, 0.055), M.steel, ringPos(90, 1.43, (a, x, z) => mat4(K, [x, 0.24, -z], [0, a, 0])), yawStatic);
    instanced(K, hexG(0.03, 0.03), M.steelD, ringPos(80, 1.70, (a, x, z) => mat4(K, [x, 0.465, -z])), yawStatic);
    instanced(K, hexG(0.03, 0.03), M.steelD, ringPos(80, 1.70, (a, x, z) => mat4(K, [x, -0.135, -z])), yawStatic);
  }
  // bedplate (main frame), yaw drives, brake calipers, service crane, cabinets
  const bedG = group(upper);
  { const b = new Bucket();
    b.add(M.cast, rbox(3.8, 0.2, 8.8, 0.05, 0, 0.55, -3.8)); b.add(M.cast, rbox(2.8, 0.55, 2.6, 0.08, 0, 0.92, -0.1));
    for (const sx of [-1, 1]) b.add(M.cast, rbox(0.22, 0.55, 8.6, 0.04, sx * 1.75, 0.8, -3.8));
    for (let i = 0; i < 6; i++) b.add(M.cast, rbox(3.3, 0.3, 0.14, 0.02, 0, 0.78, -1.4 - i * 1.3));
    // yaw drives: gearbox below the plate, motor above, pinion on the internal gear
    for (let i = 0; i < 6; i++) { const a = (15 + 60 * i) * D2R, x = 1.27 * Math.cos(a), z = -1.27 * Math.sin(a);
      b.add(M.steel, cylY(0.17, 0.12, 0.60, x, z, 20)); b.add(M.dark, cylY(0.14, 0.65, 1.22, x, z, 20)); b.add(M.steelD, cylY(0.1, 0.10, 0.32, x, z, 16)); b.add(M.red, cylY(0.145, 1.22, 1.27, x, z, 16)); }
    // brake calipers on the disc
    for (let i = 0; i < 8; i++) { const a = (22.5 + 45 * i) * D2R, x = 0.93 * Math.cos(a), z = -0.93 * Math.sin(a); b.add(M.steelD, rbox(0.24, 0.30, 0.13, 0.02, x, 0.12, z)); b.add(M.steelD, boxG(0.08, 0.34, 0.08, x, 0.45, z)); }
    // service crane frame
    for (const sx of [-1, 1]) for (const z of [-7.6, -0.9]) b.add(M.galv, boxG(0.1, 3.3, 0.1, sx * 1.75, 2.3, z));
    for (const sx of [-1, 1]) b.add(M.galv, boxG(0.14, 0.2, 6.9, sx * 1.75, 3.95, -4.25));
    b.add(M.galv, boxG(3.6, 0.22, 0.2, 0, 3.7, -4.0)); b.add(M.steelD, rbox(0.5, 0.4, 0.5, 0.04, 0.2, 3.4, -4.0)); b.add(M.steel, cylY(0.03, 2.4, 3.2, 0.2, -4.0, 8)); b.add(M.steelD, rbox(0.2, 0.22, 0.15, 0.03, 0.2, 2.35, -4.0));
    // nacelle control cabinet, cooling units
    b.add(M.paint2, rbox(0.95, 2.0, 0.7, 0.03, -1.05, 1.75, -7.2)); b.add(M.dark, boxG(0.01, 1.7, 0.01, -1.05, 1.75, -6.84));
    for (const sx of [-1, 1]) { b.add(M.alu, rbox(1.3, 1.0, 0.9, 0.04, sx * 0.85, 1.25, -8.0)); for (let i = 0; i < 8; i++) b.add(M.dark, boxG(1.0, 0.02, 0.01, sx * 0.85, 0.95 + i * 0.07, -7.54)); }
    b.build(bedG); }
  // power-cable drip loop below the yaw bearing (follows the tower top)
  const loopG = group(topG);
  { const b = new Bucket();
    for (let c = 0; c < 6; c++) { const ox = (c % 3 - 1) * 0.1, oz = (c < 3 ? -0.05 : 0.05), wall = polar(cabA, riT(HT - 5) - 0.14 - (c < 3 ? 0 : 0.09), HT - 5), tz = -Math.sin(cabA) * ox, tx = Math.cos(cabA) * ox;
      const S = V3(0.15 + ox, 1.4, -1.3 + oz);
      b.add(M.rubber, tube([S, V3(0.2 + ox, 0.7, -0.6 + oz), V3(0.15 + ox, 0.1, 0 + oz), V3(0.1 + ox, -1.2, 0.4 + oz), V3(-0.6 + ox, -3.0, 0.6 + oz), V3(wall.x * 0.6 + tx, -4.2, wall.z * 0.6 + tz + 0.4), V3(wall.x + tx, -5.0, wall.z + tz)], 0.034, 48, 8)); }
    b.build(loopG);
  }

  // nacelle cover
  const coverG = group(upper);
  const rr = (w, h, cy, rc = 0.6, n = 7) => { const pts = [], cx = [w / 2 - rc, -(w / 2 - rc), -(w / 2 - rc), w / 2 - rc], cyy = [h / 2 - rc, h / 2 - rc, -(h / 2 - rc), -(h / 2 - rc)];
    for (let q = 0; q < 4; q++) for (let i = 0; i <= n; i++) { const a = q * Math.PI / 2 + Math.PI / 2 * i / n; pts.push([cx[q] + rc * Math.cos(a), cy + cyy[q] + rc * Math.sin(a)]); } return pts; };
  { const sec = [[0.3, 4.2, 4.0], [-1.0, 4.2, 4.0], [-6.5, 4.2, 4.0], [-8.4, 3.7, 3.6], [-9.2, 3.0, 3.0]];
    const rows = sec.map(([z, w, h]) => rr(w, h, 2.7, 0.6).map(([x, y]) => V3(x, y, z)));
    const gh = orient(K, loftGrid(K, rows, true), (c, n) => n.x * c.x + n.y * (c.y - 2.7));
    mesh(gh, M.paint, coverG);
    const front = orient(K, capFan(K, rows[0], V3(0, 0, 1)), V3(0, 0, 1)), back = orient(K, capFan(K, rows[rows.length - 1], V3(0, 0, -1)), V3(0, 0, -1));
    mesh(K.merge([front, back]), M.paint2, coverG);
    const b = new Bucket();
    b.add(M.paint2, rbox(1.2, 0.08, 1.4, 0.03, 0.0, 4.72, -3.0)); b.add(M.dark, boxG(1.0, 0.02, 1.2, 0, 4.77, -3.0));         // roof hatch
    for (const sx of [-1, 1]) for (let i = 0; i < 12; i++) b.add(M.dark, boxG(0.02, 0.07, 1.6, sx * 2.108, 1.6 + i * 0.12, -3.2));    // side louvres
    b.add(M.steelD, cylY(0.035, 4.7, 6.2, 0.8, -8.0, 8)); b.add(M.steel, boxG(0.5, 0.03, 0.03, 0.8, 6.2, -8.0)); b.add(M.steel, cylY(0.015, 6.2, 6.8, 0.0, -8.0, 6));
    b.add(M.steelD, cylY(0.035, 4.7, 6.0, -0.8, -8.0, 8)); for (const dx of [-0.12, 0, 0.12]) b.add(M.steel, new THREE.SphereGeometry(0.06, 8, 6).translate(-0.8 + dx, 6.0, -8.0));
    for (const sx of [-1, 1]) b.add(M.glowRed, new THREE.SphereGeometry(0.1, 10, 8).translate(sx * 1.6, 4.75, -8.6));
    b.build(coverG); }

  /* ---------- stationary shaft, carrier, stator ---------- */
  const shaftG = group(tiltG), statG = group(tiltG);
  { const b = new Bucket();
    b.add(M.cast, Zl([[0, -0.9], [1.9, -0.9], [1.9, -0.6], [1.75, -0.6], [1.2, 0.6], [1.2, 3.45], [0, 3.45]]));
    b.add(M.cast, rbox(3.0, 1.1, 1.5, 0.08, 0, -1.75, -0.35));
    b.add(M.steel, Zr(1.20, 1.28, 0.95, 1.35)); b.add(M.steel, Zr(1.20, 1.28, 2.55, 2.95));
    b.add(M.steelD, Zr(1.0, 1.2, 3.3, 3.45));
    b.build(shaftG);
    const rl = (z0) => ringPos(64, 1.34, (a, x, y) => mat4(K, [x, y, z0], [0, 0, 0]));
    for (const z0 of [1.15, 2.75]) instanced(K, new THREE.CylinderGeometry(0.058, 0.058, 0.34, 12).rotateX(Math.PI / 2), M.steelR, rl(z0), shaftG); }
  { const b = new Bucket(), z0 = 1.6, z1 = z0 + STACK, ns = G.slots, rm = RG - GAP / 2, dTooth = 0.12, ry0 = rm - dTooth - 0.08;
    b.add(M.lam, Zr(ry0, ry0 + 0.08, z0, z1, 120));
    b.add(castD, Zl([[1.8, 0.3], [2.30, 1.6], [2.24, 1.6], [1.74, 0.3], [1.8, 0.3]]));
    b.add(M.cast, Zr(1.34, 1.8, 0.25, 0.34));
    for (let i = 0; i < 12; i++) { const a = TAU * i / 12; b.add(M.cast, new THREE.BoxGeometry(0.4, 0.04, 0.8).translate(0, 0, 0).rotateZ(0).applyMatrix4(new THREE.Matrix4().makeRotationZ(a).multiply(new THREE.Matrix4().makeTranslation(2.04, 0, 0.95)))); }
    b.build(statG);
    const rt = rm - dTooth / 2 - 0.002, pitch = TAU * rt / ns, tw = pitch * 0.5, mk = [[], [], []];
    const teeth = ringPos(ns, rt, (a, x, y) => mat4(K, [x, y, (z0 + z1) / 2], [0, 0, a]));
    instanced(K, new THREE.BoxGeometry(dTooth, tw, STACK), M.lam, teeth, statG);
    ringPos(ns, rt, (a, x, y, i) => { const aa = a + TAU / ns / 2; mk[i % 3].push(mat4(K, [rt * Math.cos(aa), rt * Math.sin(aa), (z0 + z1) / 2], [0, 0, aa])); });
    [M.copper, M.copperE, M.gold].forEach((mat, j) => instanced(K, new THREE.BoxGeometry(dTooth * 0.96, pitch * 0.46, STACK + 0.22), mat, mk[j], statG));
  }

  /* ============================ rotor: hub, blades, generator rotor, spinner ============================ */
  const spinAll = group(tiltG);
  const hubShell = group(spinAll), sleeveG = group(spinAll), drumShell = group(spinAll), magnetG = group(spinAll), spinner = group(spinAll);
  { const b = new Bucket();
    b.add(M.cast, new THREE.SphereGeometry(1.7, 56, 32).translate(0, 0, HUBZ)); b.add(M.cast, Zr(0.3, 1.55, 3.25, 3.5));
    b.build(hubShell);
    const s = new Bucket();
    s.add(castD, Zr(1.48, 1.78, 0.9, 3.15)); s.add(M.cast, Zr(1.0, 2.0, 3.05, 3.25)); s.add(M.steel, Zr(1.40, 1.48, 0.95, 1.35)); s.add(M.steel, Zr(1.40, 1.48, 2.55, 2.95));
    s.build(sleeveG);
    instanced(K, hexG(0.04, 0.04).rotateX(Math.PI / 2), M.steelD, ringPos(48, 1.72, (a, x, y) => mat4(K, [x, y, 3.27])), sleeveG);
    // generator rotor: housing drum with longitudinal ribs, end plate with radial gussets, back iron, magnets
    const d = new Bucket(), z0 = 1.5, z1 = 3.0, rI = RG + GAP / 2 + G.hm, rBi = rI + 0.05;
    d.add(M.steelD, Zr(rI, rBi, 1.6, 1.6 + STACK)); d.add(castD, Zr(rBi, rBi + 0.03, z0, z1)); d.add(M.cast, Zr(1.7, rBi + 0.03, 2.92, 3.0));
    d.add(M.cast, Zr(rBi + 0.03, rBi + 0.1, z0, z0 + 0.06)); d.add(M.cast, Zr(rBi + 0.03, rBi + 0.1, z1 - 0.06, z1)); d.add(M.cast, Zr(rBi + 0.03, rBi + 0.08, 2.1, 2.16)); d.add(M.cast, Zr(rBi + 0.03, rBi + 0.08, 2.4, 2.46));
    for (let i = 0; i < 24; i++) { const a = TAU * i / 24; d.add(M.cast, new THREE.BoxGeometry(0.07, 0.04, z1 - z0 - 0.1).translate(rBi + 0.065, 0, (z0 + z1) / 2).applyMatrix4(new THREE.Matrix4().makeRotationZ(a))); }
    for (let i = 0; i < 24; i++) { const a = TAU * (i + 0.5) / 24; d.add(M.cast, new THREE.BoxGeometry(0.8, 0.04, 0.32).translate(2.1, 0, 3.16).applyMatrix4(new THREE.Matrix4().makeRotationZ(a))); }
    d.build(drumShell);
    const npole = G.poles, rmag = RG + GAP / 2 + G.hm / 2, wmag = TAU * rmag / npole * G.magnetFrac, seg = 4, mg = [[], []];
    for (let i = 0; i < npole; i++) for (let j = 0; j < seg; j++) { const a = TAU * (i + 0.5) / npole, zc = 1.6 + STACK * (j + 0.5) / seg; mg[i % 2].push(mat4(K, [rmag * Math.cos(a), rmag * Math.sin(a), zc], [0, 0, a])); }
    mg.forEach((m, j) => instanced(K, new THREE.BoxGeometry(G.hm, wmag, STACK / seg - 0.012), j ? M.magS : M.magN, m, magnetG));
    // spinner (nose cone)
    mesh(Zl([[0, 3.55], [1.2, 3.6], [1.85, 3.9], [2.05, 4.4], [2.02, 5.0], [1.78, 6.0], [1.35, 7.1], [0.85, 8.1], [0.32, 8.8], [0, 9.1]], 80), M.paint, spinner);
  }

  // blades, pitch bearings, hub stubs, pitch drives (three blade sets at 120 degrees)
  const bladeGeo = bladeOuter(K, { n: 44 }), bladeMat = M.paint.clone(); bladeMat.vertexColors = true;
  const sets = [];
  for (let i = 0; i < 3; i++) {
    const az = group(spinAll); az.position.z = HUBZ; az.rotation.z = TAU * i / 3;
    const coneG = group(az); coneG.rotation.x = CONE;
    const pitchG = group(coneG), bladeG = group(pitchG), inside = group(coneG), stub = group(coneG);
    const b = new Bucket();
    mesh(new THREE.CylinderGeometry(1.58, 1.58, 0.95, 48, 1, true).translate(0, 0.975, 0), castD, stub);
    b.add(M.cast, ringY(1.15, 1.9, 1.38, 1.45, 0, TAU, 64));
    b.add(M.steelR, ringY(1.52, 1.86, 1.45, 1.80, 0, TAU, 64)); b.add(M.black, ringY(1.495, 1.525, 1.58, 1.66, 0, TAU, 64));
    // pitch drive: motor + planetary gearbox + pinion on the internal gear
    b.add(M.dark, cylY(0.15, 0.30, 0.85, 1.0, 0, 20)); b.add(M.steel, cylY(0.18, 0.85, 1.40, 1.0, 0, 20)); b.add(M.steelD, cylY(0.09, 1.40, 1.66, 1.0, 0, 14)); b.add(M.red, cylY(0.155, 0.28, 0.32, 1.0, 0, 14));
    b.add(M.paint2, rbox(0.55, 0.5, 0.45, 0.04, -0.7, 0.85, -0.6)); b.add(M.capBlue, rbox(0.5, 0.35, 0.3, 0.03, -0.7, 0.45, 0.62)); b.add(M.dark, rbox(0.5, 0.18, 0.3, 0.03, 0.6, 0.55, 0.95));
    b.build(inside);
    instanced(K, hexG(0.03, 0.03), M.steelD, ringPos(60, 1.69, (a, x, z) => mat4(K, [x, 1.815, -z])), inside);
    // inner race with internal teeth: turns with the blade
    mesh(ringY(1.12, 1.50, 1.5, 1.8, 0, TAU, 64), M.steelR, pitchG);
    instanced(K, new THREE.BoxGeometry(0.05, 0.22, 0.05), M.steel, ringPos(72, 1.095, (a, x, z) => mat4(K, [x, 1.65, -z], [0, a, 0])), pitchG);
    // blade: skin, root studs with nuts below the bearing
    mesh(bladeGeo, bladeMat, bladeG);
    instanced(K, new THREE.CylinderGeometry(0.018, 0.018, 0.78, 8), M.steel, ringPos(NB, RBC, (a, x, z) => mat4(K, [x, RB - 0.01, -z])), bladeG);
    instanced(K, hexG(0.032, 0.03), M.steelD, ringPos(NB, RBC, (a, x, z) => mat4(K, [x, RB - 0.40, -z])), bladeG);
    sets.push({ az, coneG, pitchG, bladeG, inside, stub });
  }

  /* ============================ steps ============================ */
  const tq = H.P / H.eta / (H.nRated * TAU / 60) / 1e6;            // MN·m rated shaft torque
  const steps = [
    { title: L('Kapalı türbin', 'The closed turbine'), meta: L('3 MW · Ø 110 m · 15 dev/dk', '3 MW · D 110 m · 15 rpm'),
      text: L(`Rotor çapı ${H.D} m, göbek yüksekliği ${H.hub} m; uç ${H.hub + R} m yüksekliğe çıkar. Anma devri ${H.nRated} dev/dk'da kanat ucu hızı ${fmtT(tipSpeed(H.nRated), 1)} m/s, süpürme alanı ${Math.round(sweptA)} m².`,
        `Rotor diameter ${H.D} m, hub height ${H.hub} m; the tip reaches ${H.hub + R} m. At the rated ${H.nRated} rpm the tip speed is ${fmtE(tipSpeed(H.nRated), 1)} m/s and the swept area ${Math.round(sweptA)} m².`), cam: { tgt: [0, 86, 0], d: 345, az: 28, el: 5 } },
    { title: L('Temel', 'Foundation'), meta: L('yayılı temel · ankraj kafesi', 'spread footing · anchor cage'),
      text: L('Kule, betonarme yayılı bir temelin üzerindeki ankraj cıvata kafesine bağlanır. Burada Ø 21 m taban ve Ø 6,4 m ayak çizildi; iki halka üzerinde 120 ankraj cıvatası kullanılır (tipik, zemine göre değişir).',
        'The tower is bolted to an anchor-bolt cage cast into a reinforced-concrete spread footing. Drawn here: a 21 m diameter base and a 6.4 m pedestal, with 120 anchor bolts on two rings (typical; depends on the soil).'), cam: { tgt: [0, -1.2, 0], d: 36, az: 38, el: 24 } },
    { title: L('Kule: 4 konik çelik bölüm', 'Tower: 4 conical steel sections'), meta: L(`Ø ${H.tower.base} → ${H.tower.top} m`, `D ${H.tower.base} → ${H.tower.top} m`),
      text: L(`Kule, tabanda Ø ${fmtT(H.tower.base)} m'den tepede Ø ${fmtT(H.tower.top)} m'ye daralan dört bölümdür; bölümler iç flanşlardan, her flanşta yaklaşık 100 cıvatayla (tipik) birleşir. İçeride merdiven, bölüm sonu platformları ve kablo yolu bulunur.`,
        `The tower is four sections tapering from D ${fmtE(H.tower.base)} m at the base to D ${fmtE(H.tower.top)} m at the top, joined at inner flanges with about 100 bolts each (typical). Inside are a ladder, a platform at each joint and the cable route.`), cam: { tgt: [0, 80, 0], d: 300, az: 24, el: 6 } },
    { title: L('Nasel kapağı açılır', 'Nacelle cover off'), meta: L('9,5 × 4,2 × 4,0 m', '9.5 × 4.2 × 4.0 m'),
      text: L('Kapak kalkınca ana çerçeve (bedplate) görünür: kule tepesindeki yaw yatağına oturan dökme/kaynaklı bir plaka. Üstünde dönüş sürücüleri, vinç iskeleti, kontrol dolabı ve soğutucular durur; jeneratör nasel önünde, kapağın dışındadır.',
        'With the cover off the main frame (bedplate) shows: a cast/welded plate on the yaw bearing at the tower top. It carries the yaw drives, the service-crane frame, the control cabinet and the coolers; the generator sits in front of the nacelle, outside the cover.'), cam: { tgt: [0, 99, -1.5], d: 34, az: 128, el: 30 } },
    { title: L('Burun konisi ve göbek', 'Spinner and hub'), meta: L('dökme göbek', 'cast hub'),
      text: L('Burun konisi (spinner) rüzgârı göbeğin etrafından geçirir ve içindeki donanımı korur. Altındaki küresel dökme demir göbek üç kanadı taşır; kanat kökleri 120° aralıklı pitch yataklarına oturur.',
        'The spinner guides the flow around the hub and shelters what is inside. Under it the spherical cast-iron hub carries the three blades; the roots sit on pitch bearings 120° apart.'), cam: { tgt: [0, 100.3, 5.4], d: 24, az: 32, el: 20 } },
    { title: L('Bir kanat sökülür', 'One blade comes off'), meta: L(`${NB} saplama (tipik)`, `${NB} studs (typical)`),
      text: L(`Kanat kök flanşından pitch yatağına ${NB} saplamayla (tipik) bağlıdır; saplamalar kanadın kök laminatına gömülü kovanlara vidalıdır. Saplama çemberi yaklaşık ${fmtT(2 * RBC, 2)} m çaplıdır, kanat yaklaşık ${fmtT(R - RB, 0)} m uzunluğundadır.`,
        `The blade is held to the pitch bearing by ${NB} studs (typical) threaded into barrels embedded in the root laminate. The bolt circle is about ${fmtE(2 * RBC, 2)} m in diameter and the blade about ${fmtE(R - RB, 0)} m long.`), cam: { tgt: [0, 108, 6], d: 64, az: 40, el: 10 } },
    { title: L('Pitch sistemi', 'Pitch system'), meta: L('elektrikli pitch', 'electric pitch'),
      text: L('Her kanadın kendi pitch yatağı ve sürücüsü vardır: servo motor, planet dişli ve yatağın iç dişlisine geçen bir pinyon. Kanat açısını (pitch) anma gücünün üstünde ve duruşta değiştirir; yedek enerji göbekteki akülerden gelir.',
        'Each blade has its own pitch bearing and drive: a servo motor, a planetary gearbox and a pinion on the bearing\'s internal gear. It changes the blade angle above rated power and when stopping; backup energy comes from batteries in the hub.'), cam: { tgt: [0, 100, 5.2], d: 15, az: 26, el: 24 } },
    { title: L('Yaw sistemi', 'Yaw system'), meta: L('6 sürücü · fren diski', '6 drives · brake disc'),
      text: L('Yaw yatağı nasel ile kule arasındaki dönel bağlantıdır; iç dişli halkasını altı yaw sürücüsünün pinyonları sürer. Duruşta hidrolik kaliperler bir fren diskini sıkarak naseli tutar. Sürücü sayısı tipiktir.',
        'The yaw bearing is the rotating joint between nacelle and tower; six yaw drives turn its internal gear ring through pinions. At rest, hydraulic calipers clamp a brake disc to hold the nacelle. The drive count is typical.'), cam: { tgt: [0, HT + 2.0, -0.5], d: 17, az: 138, el: 13 } },
    { title: L('Ana yatak ve sabit mil', 'Main bearing and stationary shaft'), meta: L('doğrudan sürüş: dişli kutusu yok', 'direct drive: no gearbox'),
      text: L('Bu türbinde dişli kutusu yoktur: göbek, sabit bir mil üzerindeki iki büyük yatağa oturur ve jeneratör rotoru göbekle aynı devirde (15 dev/dk) döner. Mil eğimlidir (5°), böylece kanatlar kuleden uzak kalır.',
        'This turbine has no gearbox: the hub runs on two large bearings on a stationary shaft and the generator rotor turns with the hub at the same speed (15 rpm). The shaft is tilted by 5° to keep the blades clear of the tower.'), cam: { tgt: [0, 100, 1.9], d: 15, az: 66, el: 14 } },
    { title: L('Doğrudan sürüşlü KMSG yerinde', 'Direct-drive PMSG in place'), meta: L(`Ø ${G.Dg} m · ${G.Lstk} m paket`, `D ${G.Dg} m · ${G.Lstk} m stack`),
      text: L(`Dış rotorlu radyal akılı KMSG: hava aralığı çapı ${G.Dg} m, paket boyu ${G.Lstk} m, ${G.poles} kutup, ${G.slots} oluk. Rotor kasası nervürlü bir çelik kovan olup stator onun içinde, sabit mile bağlı durur.`,
        `Outer-rotor radial-flux PMSG: air-gap diameter ${G.Dg} m, stack length ${G.Lstk} m, ${G.poles} poles, ${G.slots} slots. The rotor housing is a ribbed steel drum; the stator sits inside it, carried by the stationary shaft.`), cam: { tgt: [0, 100, 2.3], d: 20, az: 58, el: 16 } },
    { title: L('Jeneratör açık', 'Generator opened'), meta: L('mıknatıs halkası · stator dişleri', 'magnet ring · stator teeth'),
      text: L(`Rotor kasası öne kayınca içindeki ${G.poles} mıknatıslı halka ve statorun ${G.slots} dişi görünür; ikisi arasında ${G.g * 1000} mm hava aralığı kalır. Mıknatıslar dönüşümlü N (kırmızı) ve S (mavi) kutupludur; oluklar bakır sargıyla doludur.`,
        `With the rotor housing slid forward, the ring of ${G.poles} magnets and the ${G.slots} stator teeth are visible, with a ${G.g * 1000} mm air gap between them. Magnets alternate N (red) and S (blue); the slots are filled with copper winding.`), cam: { tgt: [0, 100, 4.6], d: 18, az: 64, el: 14 } },
    { title: L('Dönüştürücü ve trafo, kule tabanında', 'Converter and transformer at the tower base'), meta: L('690 V → 34,5 kV', '690 V → 34.5 kV'),
      text: L(`Kule tabanında tam güçlü dönüştürücünün dolapları durur: şebeke tarafı, makine tarafı, DC bağ ve kontrol. Dışarıdaki kuru tip olmayan, yağlı türbin trafosu ${TR.V1} V'u ${TR.V2 / 1000} kV'a yükseltir (${TR.S / 1e6} MVA).`,
        `At the tower base stand the cabinets of the full-scale converter: machine side, grid side, DC link and control. The outdoor oil-filled turbine transformer steps ${TR.V1} V up to ${TR.V2 / 1000} kV (${TR.S / 1e6} MVA).`), cam: { tgt: [2.2, 1.9, 1.5], d: 23, az: 36, el: 22 } },
    { title: L('Güç kabloları ve sarkaç halkası', 'Power cables and drip loop'), meta: L('6 kablo (2 × 3 faz, tipik)', '6 cables (2 × 3 phase, typical)'),
      text: L(`Jeneratörden gelen güç kabloları, yaw yatağının altında, naselin dönmesine izin veren sarkaç halkası yapar; bu yüzden nasel aynı yönde sınırsız dönmez, kablo burulması sayılır. Kablolar sonra kule duvarı boyunca yaklaşık ${Math.round(HT)} m aşağı inip tabana ulaşır.`,
        `The power cables from the generator form a drip (twist) loop below the yaw bearing so the nacelle can turn; the twist is counted and unwound, so the nacelle does not turn endlessly in one direction. The cables then run about ${Math.round(HT)} m down the tower wall to the base.`), cam: { tgt: [0, HT - 3.5, 0], d: 18, az: 205, el: 8 } },
    { title: L('Bütün türbin, dönüyor', 'The whole turbine, turning'), meta: L('özet', 'summary'),
      text: L(`Rüzgârdan elektriğe zincir: ${H.blades} kanat, doğrudan sürüşlü KMSG, tam güçlü dönüştürücü, trafo. Anma devri ${H.nRated} dev/dk'da şebeke tarafı frekansı ${fmtT(G.poles / 2 * H.nRated / 60, 1)} Hz'dir (${G.poles} kutup).`,
        `From wind to electricity: ${H.blades} blades, direct-drive PMSG, full-scale converter, transformer. At the rated ${H.nRated} rpm the generator frequency is ${fmtE(G.poles / 2 * H.nRated / 60, 1)} Hz (${G.poles} poles).`), cam: { tgt: [0, 86, 0], d: 345, az: -32, el: 6 } }
  ];

  /* ---------- labels ---------- */
  const hubW = V3(0, H.hub, HUBZ * Math.cos(TILT));
  const pt = (x, y, z) => V3(x, y, z);
  const labels = [
    { at: hubW.toArray(), text: L('Rotor Ø 110 m', 'Rotor D 110 m'), k0: 0, k1: 0, dx: -110, dy: -50 },
    { at: [0, 97, -3], text: L('Nasel', 'Nacelle'), k0: 0, k1: 0, dx: 90, dy: -60 },
    { at: [1.9, 50, 0], text: L('Kule', 'Tower'), k0: 0, k1: 0, dx: 90, dy: 30 },
    { at: [0, 1, 0], text: L('Temel', 'Foundation'), k0: 0, k1: 0, dx: -70, dy: 30 },
    { at: [7.0, 1.8, 3.4], text: L('Trafo', 'Transformer'), k0: 0, k1: 0, dx: 90, dy: -30 },

    { at: [0, 0.6, 2.0], text: L('Ankraj cıvata kafesi', 'Anchor-bolt cage'), k0: 1, k1: 1, dx: 100, dy: -70 },
    { at: [-5.2, -3.4, 0], text: L('Taban donatısı', 'Base reinforcement'), k0: 1, k1: 1, dx: -110, dy: 60 },
    { at: [8.5, -2.6, 0], text: L('Yayılı temel Ø 21 m', 'Spread footing D 21 m'), k0: 1, k1: 1, dx: 100, dy: 30 },
    { at: [3.2, -0.3, 0], text: L('Ayak (pedestal)', 'Pedestal'), k0: 1, k1: 1, dx: 100, dy: -20 },
    { at: [0, 0.4, 2.12], text: L('Kule taban flanşı', 'Tower base flange'), k0: 1, k1: 1, dx: -90, dy: -50 },

    ...secs.map((sc, i) => ({ at: worldOf(sc.g, roT((sc.y0 + sc.y1) / 2), (sc.y0 + sc.y1) / 2, 0), text: L(`Bölüm ${i + 1}`, `Section ${i + 1}`), k0: 2, k1: 2, dx: 90, dy: 0 })),
    { at: worldOf(secs[1].g, 0, secs[1].y0, roT(secs[1].y0)), text: L('İç flanş + cıvatalar', 'Inner flange + bolts'), k0: 2, k1: 2, dx: -110, dy: -20 },
    { at: worldOf(secs[0].g, 1.0, 2.2, roT(1.5) + 0.2), text: L('Kapı', 'Door'), k0: 2, k1: 2, dx: -90, dy: -10 },

    { at: worldOf(coverG, 0, 4.7, -4.5), text: L('Nasel kapağı', 'Nacelle cover'), k0: 3, k1: 3, dx: 80, dy: -80 },
    { at: worldOf(bedG, -1.75, 1.1, -5.0), text: L('Ana çerçeve (bedplate)', 'Main frame (bedplate)'), k0: 3, k1: 3, dx: -120, dy: 40 },
    { at: worldOf(bedG, 1.75, 3.9, -3.5), text: L('Servis vinci', 'Service crane'), k0: 3, k1: 3, dx: 90, dy: -30 },
    { at: worldOf(bedG, -1.05, 2.7, -7.2), text: L('Kontrol dolabı', 'Control cabinet'), k0: 3, k1: 3, dx: -100, dy: -30 },
    { at: worldOf(tiltG, 0, 2.5, 2.3), text: L('KMSG (nasel dışında)', 'PMSG (outside the cover)'), k0: 3, k1: 3, dx: 90, dy: -70 },

    { at: worldOf(spinner, 0, 0, 8.2), text: L('Burun konisi', 'Spinner'), k0: 4, k1: 4, dx: 70, dy: -70 },
    { at: worldOf(hubShell, 0, 1.2, HUBZ - 1.0), text: L('Dökme göbek', 'Cast hub'), k0: 4, k1: 4, dx: -90, dy: -40 },
    { at: worldOf(sets[0].coneG, 0, 1.7, 0), text: L('Kanat kökü (pitch yatağı)', 'Blade root (pitch bearing)'), k0: 4, k1: 4, dx: 70, dy: 70 },

    { at: worldOf(sets[0].bladeG, 0, RB + 8, 1.0), text: L('Kanat (55 m)', 'Blade (55 m)'), k0: 5, k1: 5, dx: 80, dy: 20 },
    { at: worldOf(sets[0].bladeG, RBC, RB, 0), text: L('Kök saplama çemberi', 'Root stud circle'), k0: 5, k1: 5, dx: -110, dy: 60 },
    { at: worldOf(sets[0].pitchG, 0, 1.8, -1.5), text: L('Pitch yatağı', 'Pitch bearing'), k0: 5, k1: 5, dx: -100, dy: -20 },

    { at: worldOf(sets[1].coneG, 1.0, 1.1, 0), text: L('Pitch sürücüsü', 'Pitch drive'), k0: 6, k1: 6, dx: 90, dy: -50 },
    { at: worldOf(sets[1].coneG, 0, 1.65, 1.1), text: L('İç dişli halka', 'Internal gear ring'), k0: 6, k1: 6, dx: -110, dy: -30 },
    { at: worldOf(sets[1].coneG, -0.7, 0.85, -0.6), text: L('Pitch kontrol dolabı', 'Pitch cabinet'), k0: 6, k1: 6, dx: 100, dy: 50 },
    { at: worldOf(sets[1].coneG, -0.7, 0.45, 0.62), text: L('Yedek enerji (ultrakap./akü)', 'Backup energy (ultracap/battery)'), k0: 6, k1: 6, dx: -110, dy: 60 },
    { at: worldOf(sets[0].coneG, 0, 1.0, 1.4), text: L('Çıplak pitch yatağı', 'Bare pitch bearing'), k0: 6, k1: 6, dx: 60, dy: -70 },

    { at: worldOf(yawStatic, 1.7, 0.25, 0), text: L('Yaw yatağı', 'Yaw bearing'), k0: 7, k1: 7, dx: 100, dy: 30 },
    { at: worldOf(bedG, 1.27 * Math.cos(15 * D2R), 1.0, -1.27 * Math.sin(15 * D2R)), text: L('Yaw sürücüsü', 'Yaw drive'), k0: 7, k1: 7, dx: -100, dy: -40 },
    { at: worldOf(yawStatic, 0.93 * Math.cos(1.4), 0.12, -0.93 * Math.sin(1.4)), text: L('Fren diski', 'Brake disc'), k0: 7, k1: 7, dx: 90, dy: 70 },
    { at: worldOf(bedG, 0.93 * Math.cos(22.5 * D2R), 0.12, -0.93 * Math.sin(22.5 * D2R)), text: L('Fren kaliperi', 'Brake caliper'), k0: 7, k1: 7, dx: -90, dy: 60 },
    { at: worldOf(yawStatic, -1.2, 0.24, 0.5), text: L('İç dişli', 'Internal gear'), k0: 7, k1: 7, dx: -100, dy: 0 },

    { at: worldOf(shaftG, 0, 0, 1.6), text: L('Sabit mil', 'Stationary shaft'), k0: 8, k1: 8, dx: -110, dy: -40 },
    { at: worldOf(shaftG, 1.34, 0, 2.75), text: L('Ön yatak', 'Front bearing'), k0: 8, k1: 8, dx: 90, dy: -50 },
    { at: worldOf(shaftG, 0, 1.34, 1.15), text: L('Arka yatak', 'Rear bearing'), k0: 8, k1: 8, dx: -80, dy: -80 },
    { at: worldOf(sleeveG, 0, 1.65, 2.0), text: L('Dönen manşon', 'Rotating sleeve'), k0: 8, k1: 8, dx: 80, dy: -10 },
    { at: worldOf(shaftG, 0, -1.75, -0.35), text: L('Mil taşıyıcı döküm', 'Shaft carrier casting'), k0: 8, k1: 8, dx: -80, dy: 70 },
    { at: worldOf(tiltG, 0, 0, -0.9), text: L('Dişli kutusu yok', 'No gearbox'), k0: 8, k1: 8, dx: 70, dy: 90 },

    { at: worldOf(drumShell, 2.66, 0, 2.2), text: L('Rotor kasası (kovan)', 'Rotor housing (drum)'), k0: 9, k1: 9, dx: 90, dy: -60 },
    { at: worldOf(drumShell, 0.0, 2.7, 2.7), text: L('Dış nervürler', 'Outer ribs'), k0: 9, k1: 9, dx: -90, dy: -60 },
    { at: worldOf(drumShell, 2.1, 0, 3.16), text: L('Ön plaka ve gusetler', 'Front plate and gussets'), k0: 9, k1: 9, dx: 100, dy: 50 },
    { at: worldOf(statG, 2.0, 0.6, 0.9), text: L('Stator taşıyıcı', 'Stator carrier'), k0: 9, k1: 9, dx: -100, dy: 40 },
    { at: worldOf(tiltG, 0, 2.62, 1.55), text: L(`Hava aralığı Ø ${G.Dg} m`, `Air-gap D ${G.Dg} m`), k0: 9, k1: 9, dx: -110, dy: -40 },

    { at: worldOf(magnetG, 0, RG + 0.03, 2.2), text: L(`${G.poles} mıknatıs (N/S)`, `${G.poles} magnets (N/S)`), k0: 10, k1: 10, dx: 100, dy: -50 },
    { at: worldOf(statG, 0, RG - 0.08, 2.2), text: L('Stator dişleri + bakır', 'Stator teeth + copper'), k0: 10, k1: 10, dx: -110, dy: 20 },
    { at: worldOf(statG, 0, RG - 0.2, 1.62), text: L('Stator boyunduruğu', 'Stator yoke'), k0: 10, k1: 10, dx: -80, dy: 70 },
    { at: worldOf(drumShell, 0, 2.66, 2.2), text: L('Rotor kasası (saydam)', 'Rotor housing (translucent)'), k0: 10, k1: 10, dx: 60, dy: -80 },

    { at: worldOf(baseEq, 1.42 * Math.sin(150 * D2R), 2.0, 1.42 * Math.cos(150 * D2R)), text: L('Dönüştürücü dolapları', 'Converter cabinets'), k0: 11, k1: 11, dx: -110, dy: -50 },
    { at: worldOf(trafoG, 0, 1.0, 0), text: L('Türbin trafosu', 'Turbine transformer'), k0: 11, k1: 11, dx: 90, dy: -30 },
    { at: worldOf(trafoG, 0.55, 2.6, 0.1), text: L('34,5 kV buşing', '34.5 kV bushing'), k0: 11, k1: 11, dx: 80, dy: -80 },
    { at: worldOf(trafoG, 0, 1.2, 0.9), text: L('690 V kablo girişi', '690 V cable entry'), k0: 11, k1: 11, dx: -80, dy: 70 },
    { at: worldOf(secs[0].g, roT(1.5) * Math.sin(doorA), 1.6, roT(1.5) * Math.cos(doorA)), text: L('Kapı', 'Door'), k0: 11, k1: 11, dx: -110, dy: 30 },

    { at: worldOf(loopG, 0.0, -2.0, 0.5), text: L('Sarkaç (burulma) halkası', 'Drip (twist) loop'), k0: 12, k1: 12, dx: 100, dy: -40 },
    { at: worldOf(secs[3].fit, polar(cabA, riT(80) - 0.12, 80).x, 80, polar(cabA, riT(80) - 0.12, 80).z), text: L('Güç kabloları (2 × 3 faz)', 'Power cables (2 × 3 phase)'), k0: 12, k1: 12, dx: -110, dy: 20 },
    { at: worldOf(yawStatic, 1.7, 0.2, 0), text: L('Yaw yatağı', 'Yaw bearing'), k0: 12, k1: 12, dx: 100, dy: 60 },
    { at: worldOf(secs[3].fit, polar(ladA, riT(80) - 0.28, 80).x, 80, polar(ladA, riT(80) - 0.28, 80).z), text: L('Merdiven', 'Ladder'), k0: 12, k1: 12, dx: 100, dy: -50 },
    { at: worldOf(secs[3].fit, polar(ladA, riT(HT - 0.6) * 0.5, HT - 0.6).x, HT - 0.6, polar(ladA, riT(HT - 0.6) * 0.5, HT - 0.6).z), text: L('Platform', 'Platform'), k0: 12, k1: 12, dx: -100, dy: 70 },

    { at: hubW.toArray(), text: L('Göbek 100 m', 'Hub 100 m'), k0: 13, k1: 13, dx: -110, dy: -40 },
    { at: [0, 97, -3], text: L('KMSG ve nasel', 'PMSG and nacelle'), k0: 13, k1: 13, dx: 100, dy: -60 },
    { at: [1.9, 40, 0], text: L('Kule (4 bölüm)', 'Tower (4 sections)'), k0: 13, k1: 13, dx: 100, dy: 20 },
    { at: [7.0, 1.8, 3.4], text: L('Dönüştürücü + trafo', 'Converter + transformer'), k0: 13, k1: 13, dx: 100, dy: -20 }
  ];

  /* ---------- pose ---------- */
  let ang = 0, lastT = null, jPull = 0, sfNow = 1, psiNow = 0;
  const wrap = a => { a = (a % TAU + TAU) % TAU; return a > Math.PI ? a - TAU : a; };
  return {
    title: L('T1: 3 MW yatay eksenli KMSG türbini', 'T1: 3 MW horizontal-axis PMSG wind turbine'), unit: 1, root, steps, labels,
    animated: s => s < 3.05 || s > 12.5,
    setParams(p) {
      const v = p && (p['rotor-speed'] && p['rotor-speed'].rpm !== undefined ? p['rotor-speed'].rpm : p.rpm);
      if (v !== undefined && isFinite(+v)) rpm = clamp(+v, 0, 40);
    },
    live(s) {
      if (sfNow < 0.02) return [];
      const n = rpm * sfNow;
      return [{ k: L('devir', 'rotor speed'), v: `${fmtE(n, 1)} rpm` }, { k: L('uç hızı', 'tip speed'), v: `${fmtE(tipSpeed(n), 1)} m/s` }];
    },
    apply(s, time) {
      const A = k => sstep(0, 1, P(s, k - 1)), D = k => A(k) * (1 - A(k + 1)), R14 = A(14), gone = k => A(k) * (1 - R14);
      // spin: rotor turns when assembled (steps 1-3 and 14); in between it is parked with a blade pointing up
      const sf = Math.min(1, (1 - A(4)) + sstep(0.55, 1, P(s, 13))); sfNow = sf;
      const dt = lastT === null ? 0 : clamp(time - lastT, 0, 0.1); lastT = time;
      ang -= rpm * TAU / 60 * sf * dt;
      const kRest = sstep(2.0, 3.0, s) * (1 - sstep(12.5, 13, s)), rest = Math.round(ang / (TAU / 3)) * (TAU / 3);
      const psi = ang + kRest * (rest - ang); psiNow = psi;
      spinAll.rotation.z = psi;
      // tower: sections move apart in step 3; x-ray in steps 3, 12, 13
      const ex = D(3) * EXP;
      secs.forEach((sc, k) => {
        sc.g.position.y = k * ex;
        fade(sc.shell, 1 - 0.78 * Math.max(k < 2 ? D(3) : 0, k === 0 ? D(12) : 0, D(13)));
      });
      topG.position.y = 3 * ex; loopG.position.y = HT; yawStatic.position.y = HT; upper.position.y = HT + 3.5 * D(8);
      // ground and foundation
      fade(ground, 1 - 0.85 * Math.max(D(2), 0.7 * D(12)));
      fade(footG, 1 - 0.65 * D(2)); fade(pedG, 1 - 0.8 * D(2));
      // nacelle cover, spinner, blade
      const gC = gone(4), gS = gone(5), gB = gone(6);
      coverG.position.y = 14 * gC; coverG.position.z = 0; fade(coverG, 1 - sstep(0.2, 1, gC));
      spinner.position.z = 9 * gS; fade(spinner, 1 - sstep(0.3, 1, gS));
      // hub x-ray in the pitch step
      fade(hubShell, 1 - 0.8 * D(7));
      // pulled blade: slides out along its own axis, then fades
      const jTop = [0, 1, 2].reduce((best, j) => Math.abs(wrap(psi + TAU * j / 3)) < Math.abs(wrap(psi + TAU * best / 3)) ? j : best, 0);
      if (gB < 1e-4) jPull = jTop;
      sets.forEach((st, j) => {
        const mine = j === jPull;
        st.bladeG.position.y = mine ? 14 * gB : 0;
        fade(st.bladeG, mine ? 1 - A(7) * (1 - R14) : 1);
        st.pitchG.rotation.y = 0; fade(st.stub, 1 - 0.8 * D(7));
      });
      // generator and shaft
      const hide9 = 1 - D(9);
      fade(statG, hide9); fade(drumShell, hide9 * (1 - 0.82 * D(11))); fade(magnetG, hide9);
      const slideIn = 2.5 * A(9) * (1 - A(10));
      drumShell.position.z = slideIn; magnetG.position.z = slideIn;
      fade(sleeveG, 1 - 0.85 * D(9));
      spinAll.position.z = 3.6 * D(11);
    }
  };
}

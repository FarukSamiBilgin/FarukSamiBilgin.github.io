// T7: STATCOM, ±16 Mvar class, modular multilevel converter (double-star, half-bridge submodules) at a 34.5 kV wind-farm substation.
// Generic class representative; every rating is an example. The reactive-power chapter computes the real need.
import { DESIGN } from '../design.js';

export default function build(K, opts) {
  const { THREE, M, group, mesh, Bucket, boxG, rbox, cylY, cylAx, tube, lathe, ringY, prismXZ, prismXY, sstep, P, L, worldOf, fade, clamp, lerp, V3, TAU } = K;
  const F = DESIGN.farm;
  const root = group();

  /* ---------- example ratings and the numbers derived from them ---------- */
  const R = { Q: 16e6, Vgrid: F.Vmv, Vconv: 11e3, Xpu: 0.15, Vsm: 2000, Csm: 3e-3, margin: 1.15, tr: 18e6, loss: 0.009 };
  R.Vp = R.Vconv * Math.SQRT2 / Math.sqrt(3);
  R.Vdc = 2 * R.Vp * R.margin;
  R.Nact = Math.ceil(R.Vdc / R.Vsm); R.N = R.Nact + 1;
  R.Esm = 0.5 * R.Csm * R.Vsm ** 2; R.Etot = R.Esm * R.N * 6;
  R.Ig = R.Q / (Math.sqrt(3) * R.Vgrid); R.Ic = R.Q / (Math.sqrt(3) * R.Vconv);
  const NSM = R.N;                         // 12: layout is 2 columns × 6 levels
  const st = { q: 1 };                     // reactive power set-point, per unit of 16 Mvar (+ = capacitive, supplies Q)

  /* ---------- helpers ---------- */
  const S_ = (c, m, r, e = {}) => new THREE.MeshStandardMaterial({ color: c, metalness: m, roughness: r, ...e });
  const X = {
    wallA: S_(0xdadcd8, 0.2, 0.5), wallB: S_(0xb4b8b8, 0.3, 0.5), trim: S_(0x5d6168, 0.6, 0.45), louv: S_(0x80868b, 0.4, 0.5),
    tin: S_(0xcdd1d6, 1, 0.22, { envMapIntensity: 1.3 }), pad: S_(0xa4a39c, 0, 0.92), gravel: S_(0x6a6a64, 0, 0.98),
    hoseC: S_(0x3f78b5, 0.15, 0.45), hoseH: S_(0xb5473a, 0.15, 0.45), pipe: S_(0xb9bec4, 0.9, 0.3),
    fibre: new THREE.MeshBasicMaterial({ color: 0xffa23a }), screen: S_(0x0c1b2b, 0.2, 0.1, { emissive: 0x0a3a66, emissiveIntensity: 1.2 }),
    sm: S_(0xc3c7ca, 0.35, 0.45), smF: S_(0x3b3f45, 0.4, 0.45), led: new THREE.MeshBasicMaterial({ color: 0x66e08a }),
    white: S_(0xf1efe8, 0, 0.35), housing: S_(0x34373d, 0.1, 0.55), cover: S_(0xb9bdc0, 0.4, 0.45, { transparent: true, opacity: 0.45, depthWrite: false }),
    cab: S_(0xc4c9cc, 0.25, 0.48), yel: S_(0xd8a21c, 0.1, 0.5), red: S_(0xc8281c, 0.1, 0.45),
    pOr: new THREE.MeshBasicMaterial({ color: 0xffa24a }), pBl: new THREE.MeshBasicMaterial({ color: 0x6aa8ff }),
    trafo: S_(0x6d7b72, 0.4, 0.5), trafoD: S_(0x56625b, 0.4, 0.55), glassW: S_(0xbfd4e4, 0, 0.1, { transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }),
    wireStat: S_(0xff9a3c, 0.2, 0.4, { emissive: 0xff7a1c, emissiveIntensity: 0.55 }), wireSvc: S_(0x8a9099, 0.2, 0.5), panel: S_(0x16181c, 0.3, 0.6)
  };
  const bx = (b, m, w, h, d, x, y, z) => b.add(m, boxG(w, h, d, x, y, z));
  const cy = (b, m, r, y0, y1, x, z, seg = 16) => b.add(m, cylY(r, y0, y1, x, z, seg));
  const cx = (b, m, r, A, B, seg = 12) => b.add(m, cylAx(r, V3(...A), V3(...B), seg));
  const tb = (b, m, pts, r, n = 24, rs = 8) => b.add(m, tube(pts.map(p => V3(...p)), r, n, rs));
  const tr = (x = 0, y = 0, z = 0) => new THREE.Matrix4().makeTranslation(x, y, z);
  const inst = (parent, geo, mat, ms, name) => { const im = new THREE.InstancedMesh(geo, mat, ms.length); ms.forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = im.receiveShadow = true; if (name) im.name = name; parent.add(im); return im; };
  const rectP = (x0, x1, y0, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const knots = (arr, s) => { const i = clamp(Math.floor(s), 0, arr.length - 1), j = Math.min(i + 1, arr.length - 1); return lerp(arr[i], arr[j], sstep(0, 1, s - i)); };
  const zc = (r, z0, z1, x, y, seg = 12) => new THREE.CylinderGeometry(r, r, z1 - z0, seg).rotateX(Math.PI / 2).translate(x, y, (z0 + z1) / 2);
  function shed(r0, r1, h, n) { const ds = h / n, pr = [[0, 0], [r0, 0]]; for (let i = 0; i < n; i++) { const y = i * ds; pr.push([r0, y], [r1, y + 0.2 * ds], [r1, y + 0.4 * ds], [r0, y + 0.7 * ds]); } pr.push([r0, h], [0, h]); return lathe(pr, 24); }

  const parts = [];                       // { g, arr } with per-step opacity, indexed by s
  const part = (arr, parent = root) => { const g = group(parent); parts.push({ g, arr }); return g; };

  /* ---------- layout ---------- */
  const HALL = { x: 4.9, z: 3.3, h: 4.6 }, LEGX = [-3.2, 0, 3.2], ZA = 2.1, ZR = 0.75;

  /* ---------- yard, pads ---------- */
  { const b = new Bucket(), g = part([1, 1, 1, 1, 1, 1, 1, 1, 1]);
    bx(b, X.gravel, 46, 0.04, 28, 2.2, -0.17, 0);
    bx(b, X.pad, HALL.x * 2 + 0.6, 0.15, HALL.z * 2 + 0.6, 0, -0.075, 0); bx(b, X.pad, 6.4, 0.15, 3.0, -8.8, -0.075, -2.2); bx(b, X.pad, 6.4, 0.15, 3.0, -8.8, -0.075, 2.2);
    bx(b, X.pad, 3.8, 0.15, 4.6, 9.2, -0.075, 0); bx(b, X.pad, 5.0, 0.15, 4.4, 13.6, -0.075, 0);
    b.build(g); }

  /* ---------- valve hall: shell, floor ---------- */
  const hallShell = part([1, 0, 0, 0, 0, 0, 0, 0, 0.1]), hallRoof = group(root); parts.push({ g: hallRoof, arr: [1, 0, 0, 0, 0, 0, 0, 0, 0.1] });
  { const b = new Bucket(), W = HALL.x, D = HALL.z, H = HALL.h;
    bx(b, X.wallA, 0.1, H, D * 2, -W, H / 2, 0); bx(b, X.wallA, 0.1, H, D * 2, W, H / 2, 0); bx(b, X.wallA, W * 2, H, 0.1, 0, H / 2, -D); bx(b, X.wallA, W * 2, H, 0.1, 0, H / 2, D);
    for (let i = -8; i <= 8; i++) { bx(b, X.wallB, 0.04, H - 0.4, 0.03, i * 0.58, H / 2, D + 0.06); bx(b, X.wallB, 0.04, H - 0.4, 0.03, i * 0.58, H / 2, -D - 0.06); }
    for (const sz of [-1, 1]) bx(b, X.trim, W * 2 + 0.3, 0.3, 0.12, 0, 0.15, sz * (D + 0.06)); bx(b, X.trim, 0.12, 0.3, D * 2 + 0.3, W + 0.06, 0.15, 0); bx(b, X.trim, 0.12, 0.3, D * 2 + 0.3, -W - 0.06, 0.15, 0);
    bx(b, X.trim, 1.9, 2.5, 0.08, 2.4, 1.25, D + 0.06); bx(b, X.wallB, 0.9, 2.3, 0.04, 1.95, 1.2, D + 0.12); bx(b, X.wallB, 0.9, 2.3, 0.04, 2.85, 1.2, D + 0.12);
    for (let i = 0; i < 8; i++) for (const sx of [-3.4, -2.2]) bx(b, X.louv, 0.9, 0.04, 0.04, sx, 2.2 + i * 0.1, D + 0.12);
    b.build(hallShell);
    const br = new Bucket();
    bx(br, X.wallA, W * 2 + 0.3, 0.2, D * 2 + 0.3, 0, H + 0.1, 0); bx(br, X.trim, W * 2 + 0.4, 0.08, D * 2 + 0.4, 0, H + 0.24, 0);
    for (const hx of [-1.6, 1.6]) { bx(br, X.cab, 1.6, 0.5, 1.0, hx, H + 0.5, 2.2); cy(br, X.trim, 0.25, H + 0.75, H + 0.8, hx - 0.4, 2.2, 20); cy(br, X.trim, 0.25, H + 0.75, H + 0.8, hx + 0.4, 2.2, 20); }
    br.build(hallRoof); }
  { const b = new Bucket(), g = part([1, 1, 0.3, 0.3, 0.1, 0.3, 0.3, 0.3, 1]);
    bx(b, X.trim, HALL.x * 2, 0.06, HALL.z * 2, 0, 0.03, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(b, X.trim, 0.2, HALL.h, 0.2, sx * (HALL.x - 0.1), HALL.h / 2, sz * (HALL.z - 0.1));
    for (let i = -4; i <= 4; i++) bx(b, X.trim, 0.1, 0.1, HALL.z * 2, i * 1.1, HALL.h - 0.05, 0);
    b.build(g); }

  /* ---------- one arm: insulated rack with 12 half-bridge submodules ---------- */
  const PITCH = 0.42, Y0 = 0.5, SMW = 0.52, SMH = 0.32, SMD = 0.95;
  const smSlot = i => ({ col: i % 2, lvl: Math.floor(i / 2) });
  const smPos = i => { const { col, lvl } = smSlot(i); return V3(col ? 0.28 : -0.28, Y0 + lvl * PITCH + 0.2, 0); };
  const rack = group();
  const rackFrame = group(rack), rackSM = group(rack), rackCool = group(rack);
  { const b = new Bucket(), bs = new Bucket();
    for (const [px, pz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      bx(b, X.trim, 0.05, 2.55, 0.05, px * 0.6, Y0 + 1.275, pz * 0.49);
      b.add(M.polymer, shed(0.045, 0.1, Y0, 6).translate(px * 0.55, 0, pz * 0.45)); bx(b, X.trim, 0.2, 0.02, 0.2, px * 0.55, Y0 + 0.01, pz * 0.45);
    }
    for (let k = 0; k <= 6; k++) for (const sx of [-0.6, 0, 0.6]) bx(b, X.trim, 0.04, 0.04, 0.98, sx, Y0 + k * PITCH, 0);
    for (const sx of [-0.6, 0.6]) bx(b, X.trim, 0.04, 0.04, 1.0, sx, Y0 + 6 * PITCH + 0.04, 0);
    bx(b, M.copper, 0.3, 0.02, 0.3, 0, Y0 + 6 * PITCH + 0.07, 0); cy(b, M.copper, 0.03, Y0 + 6 * PITCH + 0.07, Y0 + 6 * PITCH + 0.2, 0, 0, 10);
    bx(b, M.copper, 0.3, 0.02, 0.14, 0, Y0 + 0.05, 0.55);
    b.build(rackFrame);
    const ms = [...Array(NSM).keys()].map(i => { const p = smPos(i); return tr(p.x, p.y, p.z); });
    inst(rackSM, new THREE.BoxGeometry(SMW, SMH, SMD - 0.02), X.sm, ms, 'smBody');
    inst(rackSM, new THREE.BoxGeometry(SMW + 0.02, SMH + 0.02, 0.02).translate(0, 0, SMD / 2 - 0.01), X.smF, ms, 'smFront');
    inst(rackSM, new THREE.BoxGeometry(0.012, 0.012, 0.01).translate(-0.2, 0.1, SMD / 2 + 0.01), X.led, ms, 'smLed');
    inst(rackSM, new THREE.BoxGeometry(0.2, 0.03, 0.03).translate(0.1, -0.06, SMD / 2 + 0.03), M.steel, ms, 'smHandle');
    // deionised-water manifolds at the back (supply left, return right) with a branch to every submodule
    const bc = new Bucket();
    cx(bc, X.pipe, 0.035, [-0.5, Y0 - 0.2, -0.62], [-0.5, 3.05, -0.62], 14); cx(bc, X.pipe, 0.035, [0.5, Y0 - 0.2, -0.62], [0.5, 3.05, -0.62], 14);
    for (let i = 0; i < NSM; i++) { const p = smPos(i), sx = p.x < 0 ? -1 : 1; cx(bc, X.hoseC, 0.014, [-0.5, p.y, -0.62], [-0.5 + (sx < 0 ? 0.2 : 0.5), p.y + 0.04, -SMD / 2], 8); cx(bc, X.hoseH, 0.014, [0.5, p.y, -0.62], [0.5 - (sx > 0 ? 0.2 : 0.5), p.y - 0.04, -SMD / 2], 8); }
    for (const yy of [0.6, 1.5, 2.4]) { cy(bc, X.hoseC, 0.045, yy, yy + 0.05, -0.5, -0.62, 14); cy(bc, X.hoseH, 0.045, yy, yy + 0.05, 0.5, -0.62, 14); }
    bc.build(rackCool); }
  const arms = [];   // { g, leg, side }
  for (const lx of LEGX) for (const side of [-1, 1]) { const r = rack.clone(); r.position.set(lx, 0, side * ZA); if (side > 0) r.rotation.y = Math.PI; arms.push({ g: r, lx, side }); root.add(r); }
  const armsArr = [1, 1, 1, 0.14, 0.08, 0.14, 0.14, 0.14, 1], coolArr = [1, 1, 1, 0.14, 0.08, 1, 0.14, 0.14, 1];
  arms.forEach(a => { parts.push({ g: a.g.children[0], arr: armsArr }); parts.push({ g: a.g.children[1], arr: armsArr }); parts.push({ g: a.g.children[2], arr: coolArr }); });

  /* ---------- air-core arm reactors, DC buses, AC bushings ---------- */
  const reactors = part([1, 1, 0.3, 1, 0.08, 0.14, 0.14, 0.14, 1]), busG = part([1, 1, 0.55, 0.55, 0.08, 0.14, 0.14, 0.4, 1]);
  { const b = new Bucket(), RR = 0.72, H = 1.2, B = 0.6;
    for (const lx of LEGX) for (const side of [-1, 1]) {
      const cz = side * ZR, g = (m, geo) => b.add(m, geo.translate(lx, 0, cz));
      const rad = [[0.5, 0.56], [0.6, 0.66], [0.7, RR]];
      rad.forEach(([ri, ro], i) => { g(M.alu, ringY(ri, ro, B + 0.1, B + H - 0.1, 0, TAU, 56)); g(M.glass, ringY(ri - 0.004, ro + 0.004, B + 0.15, B + H - 0.15, 0, TAU, 56)); });
      for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; b.add(M.glass, boxG(0.03, H - 0.1, 0.012, 0, 0, 0).rotateY(-a).translate(lx + Math.cos(a) * 0.58, B + H / 2, cz + Math.sin(a) * 0.58)); }
      for (const yy of [B + 0.05, B + H - 0.05]) { g(M.alu, ringY(0.49, 0.74, yy - 0.04, yy + 0.04, 0, TAU, 40)); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; b.add(M.alu, boxG(0.26, 0.06, 0.1, 0, 0, 0).rotateY(-a).translate(lx + Math.cos(a) * 0.62, yy, cz + Math.sin(a) * 0.62)); } }
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3; b.add(M.polymer, shed(0.05, 0.09, B, 5).translate(lx + Math.cos(a) * 0.62, 0, cz + Math.sin(a) * 0.62)); }
      b.add(M.copper, boxG(0.2, 0.03, 0.1, lx, B + H + 0.05, cz - side * (RR - 0.05))); b.add(M.copper, boxG(0.2, 0.03, 0.1, lx, B + 0.05, cz + side * (RR - 0.05)));
    }
    b.build(reactors); }
  { const b = new Bucket(), by = 3.4;
    for (const [side, m] of [[-1, X.pOr], [1, X.pBl]]) { cx(b, M.alu, 0.05, [LEGX[0], by, side * ZA], [LEGX[2], by, side * ZA], 16); for (const lx of LEGX) cx(b, M.alu, 0.03, [lx, by, side * ZA], [lx, 3.22, side * ZA], 10); }
    for (const lx of LEGX) {
      // series path: upper arm bottom -> reactor, reactor top -> AC node -> lower reactor -> lower arm
      for (const sd of [-1, 1]) {
        tb(b, M.alu, [[lx, Y0 + 0.05, sd * (ZA - 0.55)], [lx, Y0 + 0.1, sd * (ZR + 0.65)], [lx, 0.7, sd * (ZR + RRv())]], 0.035, 12, 8);
        tb(b, M.alu, [[lx, 1.85, sd * (ZR - RRv() + 0.05)], [lx, 2.2, sd * 0.08], [lx, 2.2, 0]], 0.035, 14, 8);
      }
      cx(b, M.alu, 0.05, [lx, 2.2, 0], [lx, 4.7, 0], 14);
      b.add(M.polymer, shed(0.06, 0.13, 1.0, 9).translate(lx, HALL.h, 0)); bx(b, M.alu, 0.3, 0.04, 0.2, lx, HALL.h + 1.04, 0); bx(b, X.trim, 0.5, 0.04, 0.5, lx, HALL.h + 0.02, 0);
    }
    b.build(busG); }
  function RRv() { return 0.72; }

  /* ---------- cooling container and piping ---------- */
  const coolShell = part([1, 1, 0.14, 0.14, 0.08, 0.04, 0.14, 0.14, 0.5]), coolIn = part([0, 0, 0, 0, 0, 1, 0, 0, 0.14]), coolExt = part([1, 1, 0.14, 0.14, 0.08, 1, 0.14, 0.14, 1]);
  const CX = -8.8, CZ = 2.2;
  { const b = new Bucket();
    bx(b, X.wallA, 6.0, 2.6, 0.06, CX, 1.3, CZ - 1.25); bx(b, X.wallA, 6.0, 2.6, 0.06, CX, 1.3, CZ + 1.25); bx(b, X.wallA, 0.06, 2.6, 2.5, CX - 3.0, 1.3, CZ); bx(b, X.wallA, 0.06, 2.6, 2.5, CX + 3.0, 1.3, CZ); bx(b, X.wallA, 6.0, 0.08, 2.5, CX, 2.6, CZ);
    for (let i = 0; i < 10; i++) bx(b, X.wallB, 0.03, 2.4, 0.03, CX - 2.7 + i * 0.6, 1.3, CZ + 1.28);
    for (let i = 0; i < 6; i++) bx(b, X.louv, 0.8, 0.04, 0.04, CX + 1.8, 1.2 + i * 0.12, CZ + 1.28);
    b.build(coolShell);
    const be = new Bucket();   // dry cooler on the roof
    bx(be, X.trim, 5.0, 0.4, 1.6, CX, 2.9, CZ);
    for (let i = 0; i < 4; i++) { const fx = CX - 1.8 + i * 1.2; be.add(X.trim, ringY(0.42, 0.5, 3.1, 3.25, 0, TAU, 28).translate(fx, 0, CZ)); be.add(M.black, cylY(0.1, 3.1, 3.3, fx, CZ, 12)); for (let k = 0; k < 4; k++) be.add(M.steelD, boxG(0.8, 0.008, 0.05, 0, 3.2, 0).rotateY(k * Math.PI / 4).translate(fx, 0, CZ)); }
    for (let i = 0; i < 5; i++) bx(be, X.louv, 4.8, 0.02, 0.012, CX, 2.78 + i * 0.07, CZ + 0.82);
    tb(be, X.hoseC, [[CX + 2.4, 2.7, CZ + 0.4], [CX + 2.4, 1.2, CZ + 0.45]], 0.05, 6, 10); tb(be, X.hoseH, [[CX + 2.2, 2.7, CZ - 0.4], [CX + 2.2, 1.4, CZ - 0.45]], 0.05, 6, 10);
    be.build(coolExt);
    const bi = new Bucket();   // pumps, expansion vessel, deioniser vessels, valves
    for (const pz of [-0.45, 0.45]) { cx(bi, M.alu, 0.13, [CX - 2.3, 0.45, CZ + pz], [CX - 1.7, 0.45, CZ + pz], 20); cx(bi, M.cast, 0.2, [CX - 1.7, 0.45, CZ + pz], [CX - 1.55, 0.45, CZ + pz], 24); cx(bi, X.pipe, 0.06, [CX - 1.6, 0.45, CZ + pz], [CX - 1.6, 1.4, CZ + pz], 12); bx(bi, M.steelD, 1.0, 0.06, 0.4, CX - 1.9, 0.03, CZ + pz); }
    cy(bi, X.red, 0.3, 0.1, 1.5, CX - 0.2, CZ - 0.6, 24); bi.add(X.red, new THREE.SphereGeometry(0.3, 20, 10, 0, TAU, 0, Math.PI / 2).translate(CX - 0.2, 1.5, CZ - 0.6));
    for (const dx of [0.6, 1.3]) { cy(bi, X.hoseC, 0.22, 0.1, 1.7, CX + dx, CZ - 0.6, 24); bi.add(X.hoseC, new THREE.SphereGeometry(0.22, 20, 10, 0, TAU, 0, Math.PI / 2).translate(CX + dx, 1.7, CZ - 0.6)); }
    cx(bi, X.hoseH, 0.06, [CX - 1.6, 1.4, CZ - 0.45], [CX + 3.4, 1.4, CZ - 0.45], 12); cx(bi, X.hoseC, 0.06, [CX - 1.6, 1.2, CZ + 0.45], [CX + 3.4, 1.2, CZ + 0.45], 12);
    bx(bi, X.cab, 0.8, 2.0, 0.4, CX + 2.5, 1.1, CZ + 0.9);
    bi.build(coolIn); }
  { const b = new Bucket();   // pipe rack across the yard and the headers inside the hall (under the racks)
    b.build(coolExt); }
  { const b = new Bucket(), gI = part([1, 1, 0.14, 0.14, 0.08, 1, 0.14, 0.14, 1]);
    for (const side of [-1, 1]) {
      const zs = side * 2.85, zr = side * 3.05;
      cx(b, X.hoseC, 0.04, [-4.6, 0.2, zs], [LEGX[2] + 0.55, 0.2, zs], 14); cx(b, X.hoseH, 0.04, [-4.6, 0.36, zr], [LEGX[2] + 0.55, 0.36, zr], 14);
      for (const lx of LEGX) {
        const sx = side > 0 ? 1 : -1;
        const px = lx - 0.5 * sx, rx = lx + 0.5 * sx, wz = side * (ZA + 0.62);
        tb(b, X.hoseC, [[px, 0.2, zs], [px, 0.3, wz], [px, 0.5, wz]], 0.03, 8, 8); tb(b, X.hoseH, [[rx, 0.36, zr], [rx, 0.4, wz], [rx, 0.5, wz]], 0.03, 8, 8);
      }
    }
    cx(b, X.hoseC, 0.04, [-4.6, 0.2, -2.85], [-4.6, 0.2, 2.85], 14); cx(b, X.hoseH, 0.04, [-4.6, 0.36, -3.05], [-4.6, 0.36, 3.05], 14);
    tb(b, X.hoseC, [[-6.0, 0.9, 2.6], [-4.9, 0.9, 2.6], [-4.6, 0.2, 2.85]], 0.045, 14, 10); tb(b, X.hoseH, [[-6.0, 1.1, 1.8], [-4.8, 1.1, 1.8], [-4.6, 0.36, 3.05]], 0.045, 14, 10);
    b.build(gI); }

  /* ---------- control and protection container ---------- */
  const KZ = -2.2;
  const ctrlShell = part([1, 1, 0.14, 0.14, 0.08, 0.14, 0.04, 0.14, 0.5]), ctrlIn = part([0, 0, 0, 0, 0, 0, 1, 0, 0.14]), ctrlTray = part([1, 1, 0.14, 0.14, 0.08, 0.14, 1, 0.14, 1]);
  { const b = new Bucket();
    bx(b, X.wallA, 6.0, 2.6, 0.06, CX, 1.3, KZ - 1.25); bx(b, X.wallA, 6.0, 2.6, 0.06, CX, 1.3, KZ + 1.25); bx(b, X.wallA, 0.06, 2.6, 2.5, CX - 3.0, 1.3, KZ); bx(b, X.wallA, 0.06, 2.6, 2.5, CX + 3.0, 1.3, KZ); bx(b, X.wallA, 6.0, 0.08, 2.5, CX, 2.6, KZ);
    for (let i = 0; i < 10; i++) bx(b, X.wallB, 0.03, 2.4, 0.03, CX - 2.7 + i * 0.6, 1.3, KZ - 1.28);
    bx(b, X.trim, 1.0, 2.2, 0.08, CX - 1.5, 1.1, KZ + 1.28); bx(b, X.cab, 0.8, 0.5, 0.5, CX + 1.6, 2.9, KZ); cy(b, X.trim, 0.2, 3.15, 3.2, CX + 1.6, KZ, 20);
    b.build(ctrlShell);
    const bi = new Bucket();
    for (let i = 0; i < 7; i++) {
      const x = CX - 2.5 + i * 0.8; bx(bi, X.cab, 0.78, 2.2, 0.6, x, 1.2, KZ - 0.7); bx(bi, M.black, 0.6, 1.9, 0.01, x, 1.2, KZ - 0.39);
      for (let k = 0; k < 6; k++) { bx(bi, k % 2 ? M.pcb : X.smF, 0.56, 0.2, 0.02, x, 0.45 + k * 0.28, KZ - 0.37); for (let l = 0; l < 6; l++) bx(bi, l % 3 ? M.glowBlue : X.led, 0.008, 0.008, 0.01, x - 0.22 + l * 0.04, 0.5 + k * 0.28, KZ - 0.35); }
    }
    bx(bi, X.screen, 0.5, 0.32, 0.02, CX + 2.8 - 0.1, 1.5, KZ + 0.3); bx(bi, X.cab, 1.2, 0.04, 0.6, CX + 2.2, 0.75, KZ + 0.4); bx(bi, X.cab, 0.04, 0.75, 0.6, CX + 1.65, 0.38, KZ + 0.4); bx(bi, X.cab, 0.04, 0.75, 0.6, CX + 2.75, 0.38, KZ + 0.4);
    for (let i = 0; i < 10; i++) bx(bi, M.steelD, 0.04, 0.04, 2.3, CX - 2.8 + i * 0.58, 2.35, KZ);
    bi.build(ctrlIn);
    const bt = new Bucket();   // fibre-optic trunk to the hall and bundles to the six arms
    tb(bt, X.fibre, [[CX + 2.6, 2.35, KZ], [CX + 3.2, 2.7, KZ], [-4.9, 2.78, KZ], [-4.9, 2.78, -1.0], [-4.0, 3.4, -1.0]], 0.03, 30, 8);
    for (const lx of LEGX) for (const sd of [-1, 1]) tb(bt, X.fibre, [[-4.0, 3.4, -1.0], [lx, 3.9, sd * 0.5], [lx + 0.0, 3.3, sd * (ZA + 0.3)]], 0.018, 24, 6);
    bt.build(ctrlTray); }

  /* ---------- coupling transformer and the 34.5 kV connection ---------- */
  const trafoG = part([1, 1, 0.14, 0.14, 0.08, 0.14, 0.14, 1, 1]);
  const TX = 9.2;
  { const b = new Bucket();
    b.add(X.trafo, rbox(2.2, 2.6, 3.6, 0.06, TX, 1.7, 0)); bx(b, X.trafoD, 2.3, 0.14, 3.7, TX, 3.04, 0); bx(b, X.trim, 2.0, 0.3, 3.4, TX, 0.15, 0);
    for (const rz of [-1, 1]) for (const rx of [-0.8, 0.8]) { cy(b, X.trim, 0.14, 0, 0.3, TX + rx, rz * 1.5, 12); }
    // conservator, pipework, Buchholz relay
    b.add(X.trafoD, cylAx(0.38, V3(TX - 0.0, 3.9, -1.6), V3(TX, 3.9, 1.6), 24)); bx(b, X.trim, 0.1, 0.8, 0.1, TX, 3.5, -1.2); bx(b, X.trim, 0.1, 0.8, 0.1, TX, 3.5, 1.2);
    cx(b, X.pipe, 0.06, [TX - 0.1, 3.12, 0.4], [TX - 0.1, 3.6, 0.4], 10); cy(b, X.yel, 0.12, 3.2, 3.5, TX - 0.1, 0.4, 14); cy(b, M.glowRed ?? X.red, 0.06, 3.8, 3.88, TX + 0.0, 1.6, 10);
    // bushings (HV on the +x side, LV on the −x side) and neutral
    for (const z of [-1.2, 0, 1.2]) {
      b.add(M.porcelain, shed(0.07, 0.16, 1.3, 8).translate(TX + 0.65, 3.1, z)); bx(b, M.alu, 0.2, 0.06, 0.2, TX + 0.65, 4.46, z);
      b.add(M.porcelain, shed(0.06, 0.11, 0.7, 5).translate(TX - 0.65, 3.1, z)); bx(b, M.alu, 0.16, 0.05, 0.16, TX - 0.65, 3.83, z);
    }
    // on-load tap changer housing and radiators with fans
    bx(b, X.trafoD, 0.5, 1.2, 0.7, TX - 1.35, 1.9, 0.0); bx(b, X.cab, 0.2, 0.3, 0.02, TX - 1.35, 2.1, 0.36);
    const rad = [], rib = [];
    for (let i = 0; i < 14; i++) { const z = -1.5 + i * 0.23; rad.push(tr(TX + 1.5, 1.5, z)); rib.push(tr(TX + 1.5, 1.5, z)); }
    b.add(X.trafoD, boxG(0.2, 0.2, 3.6, TX + 1.1, 2.8, 0)); b.add(X.trafoD, boxG(0.2, 0.2, 3.6, TX + 1.1, 0.5, 0));
    b.build(trafoG);
    inst(trafoG, new THREE.BoxGeometry(0.1, 2.1, 0.19), X.trafo, rad); inst(trafoG, new THREE.BoxGeometry(0.14, 1.9, 0.03), X.trafoD, rib);
    }
  { const b = new Bucket(), g = part([1, 1, 0.14, 0.14, 0.08, 0.14, 0.14, 1, 1]);
    // roof busbars from the hall bushings to the LV bushings, staggered in height
    const hts = [6.5, 6.1, 5.7];
    LEGX.forEach((lx, i) => { const zt = [-1.2, 0, 1.2][i]; tb(b, M.alu, [[lx, 5.65, 0], [lx, hts[i], 0], [TX - 1.8, hts[i], 0], [TX - 0.65, hts[i] - 0.3, zt], [TX - 0.65, 3.85, zt]], 0.045, 60, 10); });
    // 34.5 kV yard: disconnector, circuit breaker, current transformers, surge arresters on steel stands, then the bus
    const stand = (x, h) => { for (const z of [-1.2, 0, 1.2]) { bx(b, X.trim, 0.12, h, 0.12, x, h / 2, z - 0.35); bx(b, X.trim, 0.12, h, 0.12, x, h / 2, z + 0.35); } bx(b, X.trim, 0.12, 0.12, 3.2, x, h, 0); };
    stand(11.4, 2.4); stand(12.6, 2.4); stand(13.8, 2.4); stand(15.0, 2.4);
    for (const z of [-1.2, 0, 1.2]) {
      for (const dz of [-0.35, 0.35]) b.add(M.porcelain, shed(0.06, 0.12, 0.9, 6).translate(11.4, 2.45, z + dz)); cx(b, M.alu, 0.03, [11.4, 3.4, z - 0.35], [11.4, 3.75, z + 0.45], 10);
      b.add(M.polymer, cylY(0.14, 2.5, 3.4, 12.6, z, 20)); cy(b, X.cab, 0.12, 2.5, 2.6, 12.6, z, 12); bx(b, X.cab, 0.5, 0.5, 0.4, 12.6, 2.2, z + 0.0);
      b.add(M.porcelain, shed(0.09, 0.18, 1.0, 5).translate(13.8, 2.5, z)); b.add(M.polymer, shed(0.07, 0.14, 1.3, 9).translate(15.0, 2.45, z));
      tb(b, M.alu, [[TX + 0.65, 4.5, z], [TX + 0.65, 5.0, z], [11.4, 5.0, z], [11.4, 3.75, z + 0.0]], 0.04, 20, 8);
      cx(b, M.alu, 0.04, [11.4, 3.75, z], [12.6, 3.4, z], 10); cx(b, M.alu, 0.04, [12.6, 3.4, z], [13.8, 3.5, z], 10); cx(b, M.alu, 0.04, [13.8, 3.5, z], [15.0, 3.8, z], 10);
      cx(b, M.alu, 0.04, [15.0, 3.8, z], [19.0, 3.8, z], 10); b.add(M.polymer, shed(0.06, 0.12, 1.4, 8).translate(17.0, 2.4, z));
    }
    for (const sz of [-2.2, 2.2]) bx(b, X.trim, 0.2, 5.4, 0.2, 19.0, 2.7, sz); bx(b, X.trim, 0.2, 0.2, 4.6, 19.0, 5.4, 0);
    b.build(g); }

  /* ---------- picked submodule, exploded (step 5) ---------- */
  const PICK = { arm: 0, i: 11 };    // top level, right column of the first upper arm (leg A)
  const smD = group(root), smL = {};
  { for (const k of ['tray', 'pow', 'cap', 'bus', 'drv', 'lid']) smL[k] = group(smD);
    const B = {}; for (const k of Object.keys(smL)) B[k] = new Bucket();
    const W = 0.52, D = 0.95;
    // tray: floor, walls, front panel with handles and LEDs, rear plate with water couplings, fibre ports and the two power terminals
    bx(B.tray, X.sm, W, 0.012, D, 0, 0.006, 0); bx(B.tray, X.sm, 0.012, 0.3, D, -W / 2 + 0.006, 0.15, 0); bx(B.tray, X.sm, 0.012, 0.3, D, W / 2 - 0.006, 0.15, 0); bx(B.tray, X.sm, W, 0.3, 0.012, 0, 0.15, -D / 2 + 0.006);
    bx(B.tray, X.smF, W + 0.02, 0.32, 0.02, 0, 0.16, D / 2 + 0.01); bx(B.tray, M.steel, 0.2, 0.03, 0.03, 0.1, 0.1, D / 2 + 0.035); bx(B.tray, M.steel, 0.2, 0.03, 0.03, 0.1, 0.22, D / 2 + 0.035);
    for (let i = 0; i < 3; i++) bx(B.tray, i ? X.yel : X.led, 0.014, 0.014, 0.01, -0.2 + i * 0.03, 0.26, D / 2 + 0.025);
    for (const [x, m] of [[-0.14, X.hoseC], [-0.06, X.hoseH]]) { B.tray.add(m, zc(0.02, -D / 2 - 0.05, -D / 2, x, 0.1, 12)); B.tray.add(M.steel, zc(0.026, -D / 2 - 0.03, -D / 2 - 0.0, x, 0.1, 12)); }
    for (const x of [0.04, 0.09]) B.tray.add(M.black, zc(0.012, -D / 2 - 0.02, -D / 2, x, 0.1, 10));
    for (const x of [0.15, 0.22]) { bx(B.tray, M.copper, 0.05, 0.1, 0.07, x, 0.17, -D / 2 - 0.035); B.tray.add(X.tin, zc(0.008, -D / 2 - 0.08, -D / 2 - 0.07, x, 0.17, 8)); }
    // power stage: water-cooled plate, half-bridge IGBT module (two IGBTs with their diodes), bypass thyristor, bypass contactor
    bx(B.pow, M.alu, 0.32, 0.03, 0.34, -0.06, 0.03, -0.27); B.pow.add(X.hoseC, cylAx(0.014, V3(-0.14, 0.03, -D / 2 + 0.01), V3(-0.14, 0.03, -0.44), 8)); B.pow.add(X.hoseH, cylAx(0.014, V3(-0.06, 0.03, -D / 2 + 0.01), V3(-0.06, 0.03, -0.44), 8));
    bx(B.pow, M.copper, 0.19, 0.004, 0.14, -0.06, 0.047, -0.27); bx(B.pow, X.housing, 0.17, 0.034, 0.12, -0.06, 0.066, -0.27);
    for (const x of [-0.11, -0.06, 0]) { bx(B.pow, X.tin, 0.026, 0.012, 0.018, x, 0.089, -0.235); B.pow.add(M.steelD, new THREE.CylinderGeometry(0.005, 0.005, 0.004, 8).translate(x, 0.097, -0.235)); }
    bx(B.pow, M.black, 0.04, 0.008, 0.014, -0.12, 0.085, -0.31);
    cy(B.pow, M.copper, 0.05, 0.02, 0.05, 0.16, -0.18, 24); cy(B.pow, M.alu, 0.065, 0.05, 0.065, 0.16, -0.18, 24); cy(B.pow, M.copper, 0.05, 0.065, 0.095, 0.16, -0.18, 24);
    for (const dy of [0.01, 0.1]) bx(B.pow, M.alu, 0.16, 0.012, 0.16, 0.16, dy + 0.02, -0.18);
    bx(B.pow, M.plastic, 0.12, 0.16, 0.14, 0.16, 0.1, -0.38); bx(B.pow, X.red, 0.03, 0.02, 0.01, 0.16, 0.1, -0.30);
    // film capacitors (6 × 0.5 mF, lying), laminated busbar, driver board, lid
    for (const [x, y] of [[-0.15, 0.08], [0, 0.08], [0.15, 0.08], [-0.15, 0.22], [0, 0.22], [0.15, 0.22]]) { B.cap.add(M.capGrey, zc(0.065, 0.02, 0.4, x, y, 24)); B.cap.add(M.black, zc(0.06, 0.4, 0.412, x, y, 24)); B.cap.add(X.tin, zc(0.008, 0.0, 0.02, x - 0.02, y + 0.0, 8)); }
    bx(B.bus, M.copper, 0.46, 0.27, 0.004, 0, 0.15, 0.0); bx(B.bus, M.insul, 0.462, 0.27, 0.005, 0, 0.15, 0.0045); bx(B.bus, M.copper, 0.46, 0.27, 0.004, 0, 0.15, 0.009);
    bx(B.bus, M.copper, 0.03, 0.05, 0.3, -0.06, 0.12, -0.15); bx(B.bus, M.copper, 0.03, 0.05, 0.3, 0.1, 0.12, -0.15); bx(B.bus, M.copper, 0.22, 0.02, 0.1, 0.12, 0.2, -0.36);
    bx(B.drv, M.pcb, 0.34, 0.003, 0.2, -0.04, 0.22, -0.27); for (let i = 0; i < 6; i++) bx(B.drv, M.black, 0.03, 0.01, 0.02, -0.18 + i * 0.05, 0.228, -0.22); bx(B.drv, M.plastic, 0.06, 0.03, 0.03, -0.1, 0.235, -0.36); bx(B.drv, M.capBlue, 0.02, 0.02, 0.02, 0.08, 0.232, -0.2);
    B.drv.add(X.fibre, zc(0.004, -D / 2 - 0.1, -0.36, -0.12, 0.235, 6));
    for (const x of [-0.2, 0.2]) for (const z of [-0.37, -0.1]) B.drv.add(M.steelD, new THREE.CylinderGeometry(0.004, 0.004, 0.04, 6).translate(x, 0.2, z));
    B.lid.add(X.cover, boxG(W - 0.01, 0.006, D - 0.03, 0, 0.318, 0));
    for (const k of Object.keys(B)) B[k].build(smL[k]);
    smD.visible = false; }

  /* ---------- V–I characteristic (flat panel in the scene, summary) ---------- */
  const viG = part([0, 0, 0, 0, 0, 0, 0, 0, 1]);
  const VI = { x: 3.0, y: 0.0, z: 8.6, sx: 2.6, sy: 2.4 };
  const viPt = (I, V) => V3(VI.x + I * VI.sx, 1.05 + V * VI.sy, VI.z + 0.07);
  let viDot;
  { const b = new Bucket();
    bx(b, X.panel, 7.4, 4.4, 0.1, VI.x, 2.9, VI.z); for (const sx of [-3.2, 3.2]) bx(b, X.trim, 0.14, 1.15, 0.14, VI.x + sx, 0.58, VI.z - 0.05);
    bx(b, X.tin, 0.03, 3.12, 0.03, VI.x, 2.61, VI.z + 0.06); bx(b, X.tin, 6.0, 0.03, 0.03, VI.x, 1.05, VI.z + 0.06);
    for (let i = -2; i <= 2; i++) if (i) bx(b, M.steelD, 0.012, 3.12, 0.012, VI.x + i * 1.3, 2.61, VI.z + 0.055);
    for (let v = 0.25; v <= 1.25; v += 0.25) bx(b, M.steelD, 6.0, 0.012, 0.012, VI.x, 1.05 + v * VI.sy, VI.z + 0.055);
    // STATCOM: constant-current limits to very low voltage, slope in between
    const sp = [viPt(-1, 1.3), viPt(-1, 1.03), viPt(1, 0.97), viPt(1, 0.12)].map(p => p.toArray());
    for (let i = 0; i < 3; i++) { cx(b, X.wireStat, 0.03, sp[i], sp[i + 1], 10); b.add(X.wireStat, new THREE.SphereGeometry(0.03, 10, 8).translate(...sp[i + 1])); }
    // SVC with fixed capacitors: capacitive current falls with voltage (I ∝ V)
    cx(b, X.wireSvc, 0.022, viPt(0, 0).toArray(), viPt(1.3, 1.3).toArray(), 8);
    b.build(viG);
    viDot = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffffff })); viG.add(viDot); }

  /* ---------- summary arrows (reactive-power direction) ---------- */
  const qG = group(root); parts.push({ g: qG, arr: [0, 0, 0, 0, 0, 0, 0, 0, 1] });
  const qArrow = new THREE.Mesh(new THREE.BufferGeometry(), X.pOr); qG.add(qArrow);
  const qFl = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), 8); qFl.frustumCulled = false; qG.add(qFl);
  const m4 = new THREE.Matrix4();
  const qQ = { dir: 1, len: 3, x0: 1.0 };
  function rebuildQ() {
    qArrow.geometry.dispose();
    const sgn = st.q >= 0 ? 1 : -1, len = 2 + 9 * Math.min(1, Math.abs(st.q)), x0 = qQ.x0, y = 7.4;
    qArrow.visible = Math.abs(st.q) > 0.01;
    qArrow.geometry = K.arrowG(V3(sgn > 0 ? x0 : x0 + len, y, 0), V3(sgn > 0 ? x0 + len : x0, y, 0), 0.16);
    qArrow.material = sgn > 0 ? X.pOr : X.pBl; qQ.dir = sgn; qQ.len = len;
  }
  rebuildQ();

  /* ---------- steps ---------- */
  const f1 = (v, d = 1) => v.toFixed(d).replace('.', ',');
  const steps = [
    { title: L('Trafo merkezi kurulumu', 'Substation installation'), meta: L('±16 Mvar, örnek', '±16 Mvar, example'),
      text: L(`Rüzgâr santralının 34,5 kV barasına bağlı örnek bir STATCOM: açık sahada vana salonu, kontrol ve soğutma konteynerleri, kuplaj trafosu ve ayırıcı, kesici ve parafudrlardan oluşan bağlantı sahası. ±16 Mvar yalnızca örnek bir büyüklüktür; gerçek gereksinimi bölüm hesaplar.`,
        `An example STATCOM on the 34.5 kV bus of the wind plant: a valve hall in the open yard, control and cooling containers, a coupling transformer and a connection bay with disconnector, breaker and arresters. The ±16 Mvar is only an example size; the chapter computes the real need.`),
      cam: { tgt: [3.0, 2.2, 0.2], d: 40, az: 24, el: 20 } },
    { title: L('Vana salonu açık', 'Valve hall open'), meta: L('6 kol, 72 alt modül', '6 arms, 72 submodules'),
      text: L(`Salon açılınca üç faz bacağı görünür; her bacakta bir üst ve bir alt kol vardır. Altı kolun her biri izoleli bir rafta ${NSM} özdeş alt modül taşır, orta noktada hava çekirdekli reaktörler ve AA çıkışı bulunur. Salon yaklaşık 9,8 m × 6,6 m (örnek).`,
        `With the hall open, the three phase legs appear; each has an upper and a lower arm. Each of the six arms carries ${NSM} identical submodules on an insulated rack, with air-core reactors and the AC terminal in the middle. The hall is about 9.8 m × 6.6 m (example).`),
      cam: { tgt: [0, 1.8, 0.0], d: 21, az: 18, el: 28 } },
    { title: L('Kollar: alt modül yığınları', 'Arms: submodule stacks'), meta: L(`${NSM} × 2 kV`, `${NSM} × 2 kV`),
      text: L(`Bir koldaki alt modüller seri bağlıdır; her biri girişte ya DA kondansatör gerilimini (≈ 2 kV) ya da sıfırı gösterir. Açık alt modül sayısını değiştirerek kol, basamaklı bir dalga biçimi sentezler. Gerilim ${f1(R.Vdc / 1e3)} kV'a kadar çıkar: ${R.Nact} alt modül gerekir, ${NSM - R.Nact} yedek vardır.`,
        `The submodules in an arm are in series; each one shows either its capacitor voltage (≈ 2 kV) or zero at its terminals. Changing how many are switched in lets the arm synthesise a stepped waveform. The voltage reaches ${(R.Vdc / 1e3).toFixed(1)} kV: ${R.Nact} submodules are needed and ${NSM - R.Nact} is spare.`),
      cam: { tgt: [-3.2, 1.6, -0.9], d: 11, az: 26, el: 18 } },
    { title: L('Kol reaktörleri (hava çekirdekli)', 'Arm reactors (air-core)'), meta: L(`X ≈ ${R.Xpu} pu, örnek`, `X ≈ ${R.Xpu} pu, example`),
      text: L(`Reaktör, dönüştürücünün üreteceği V_c gerilimi ile şebeke gerilimi V arasındaki farkı üzerine alır; bu farkla Q ≈ V(V_c − V)/X akar. Örnekte X ≈ ${R.Xpu} pu (trafo ile birlikte) olduğundan +16 Mvar için V_c ≈ ${f1(1 + R.Xpu, 2)} V gerekir. Demir çekirdek yoktur; doymaz.`,
        `The reactor takes the difference between the converter voltage V_c and the grid voltage V; through it flows Q ≈ V(V_c − V)/X. In the example X ≈ ${R.Xpu} pu (including the transformer), so +16 Mvar needs V_c ≈ ${(1 + R.Xpu).toFixed(2)} V. There is no iron core, so it cannot saturate.`),
      cam: { tgt: [-1.6, 1.2, -0.4], d: 9.5, az: 24, el: 22 } },
    { title: L('Tek alt modül', 'One submodule'), meta: L(`${R.Csm * 1e3} mF, ${R.Esm / 1e3} kJ`, `${R.Csm * 1e3} mF, ${R.Esm / 1e3} kJ`),
      text: L(`İki IGBT'li yarım köprü, DA kondansatörü ve bypass düzeneği tek çekmecede toplanmıştır. Kondansatörler DA gerilimi tutar (${R.Csm * 1e3} mF × 2 kV = ${f1(R.Esm / 1e3, 0)} kJ); IGBT'ler onu kol çıkışına bağlar ya da atlar. Arızalı alt modülü bypass anahtarı ile tristör devreden çıkarır.`,
        `A half-bridge of two IGBTs, the DC capacitor and the bypass gear sit in one drawer. The capacitors hold the DC voltage (${R.Csm * 1e3} mF × 2 kV = ${(R.Esm / 1e3).toFixed(0)} kJ); the IGBTs insert it into the arm or bypass it. A faulty submodule is taken out by the bypass switch and thyristor.`),
      cam: { tgt: [-2.92, 2.7, -0.6], d: 2.8, az: 50, el: 42 } },
    { title: L('Soğutma', 'Cooling'), meta: L(`≈ ${f1(R.Q * R.loss / 1e3, 0)} kW kayıp`, `≈ ${(R.Q * R.loss / 1e3).toFixed(0)} kW loss`),
      text: L(`Alt modül plakalarından deiyonize su geçer: düşük iletkenlik, yüksek gerilimli parçalarda kaçak akım olmaması için şarttır. Pompalar suyu raf manifoldlarına yollar, kuru soğutucu ısıyı dışarı atar. Kayıp, örnekte anma gücünün %${f1(R.loss * 100)}'u kadardır (tipik, ≈ ${f1(R.Q * R.loss / 1e3, 0)} kW).`,
        `Deionised water runs through the submodule cold plates: its low conductivity is what keeps leakage current out of the high-voltage parts. Pumps feed the rack manifolds and a dry cooler rejects the heat. The loss is ${(R.loss * 100).toFixed(1)} % of rating in the example (typical, ≈ ${(R.Q * R.loss / 1e3).toFixed(0)} kW).`),
      cam: { tgt: [-5.0, 1.0, 1.8], d: 19, az: 28, el: 24 } },
    { title: L('Kontrol ve koruma', 'Control and protection'), meta: L('tipik < 20 ms', 'typical < 20 ms'),
      text: L(`Kontrol dolapları baradaki gerilimi ölçer, Q veya gerilim referansından kol gerilimi referansını üretir ve optik fiberlerle 72 alt modüle gönderir; kondansatör gerilimlerini de dengeler. Koruma, aşırı akım ve alt modül arızasında vanayı durdurur. Yanıt süresi tipik olarak 20 ms'nin altındadır.`,
        `The control cabinets measure the bus voltage, turn a Q or voltage reference into an arm-voltage reference and send it over optical fibres to the 72 submodules, which they also balance. Protection blocks the valve on over-current or submodule failure. Response time is typically below 20 ms.`),
      cam: { tgt: [-8.4, 1.3, -2.2], d: 13, az: 28, el: 22 } },
    { title: L('Kuplaj trafosu ve bağlantı sahası', 'Coupling transformer and connection bay'), meta: L(`34,5 / ${R.Vconv / 1e3} kV, ${R.tr / 1e6} MVA`, `34.5 / ${R.Vconv / 1e3} kV, ${R.tr / 1e6} MVA`),
      text: L(`Trafo, 34,5 kV barayı vana salonunun ${R.Vconv / 1e3} kV düzeyine indirir ve kısa devre empedansıyla X'in büyük kısmını sağlar (örnek 12 MVA). Ayırıcı bakım için, kesici korumada devreyi açar, akım trafoları ölçer, parafudrlar aşırı gerilimi sınırlar.`,
        `The transformer steps the 34.5 kV bus down to the ${R.Vconv / 1e3} kV level of the valve hall and supplies most of X through its short-circuit impedance (example 12 MVA). The disconnector isolates for maintenance, the breaker opens on protection, the current transformers measure and the arresters limit overvoltage.`),
      cam: { tgt: [11.0, 2.6, 0.0], d: 18, az: 40, el: 18 } },
    { title: L('Özet: V–I karakteristiği', 'Summary: V–I characteristic'), meta: L(`±${f1(R.Ig, 0)} A, 34,5 kV`, `±${R.Ig.toFixed(0)} A, 34.5 kV`),
      text: L(`STATCOM akımı, gerilim çok düşük olana kadar sabit tutabilir (≈ ±${f1(R.Ig, 0)} A, 34,5 kV'ta ±16 Mvar); sığaçlı SVC'de ise kapasitif akım gerilimle birlikte düşer. Q = V(V_c − V)/X: V_c'yi büyütmek Q verir, küçültmek Q çeker. Turuncu ok Q yönünü gösterir.`,
        `A STATCOM can hold its current limit down to very low voltage (≈ ±${R.Ig.toFixed(0)} A, ±16 Mvar at 34.5 kV); in a capacitor-based SVC the capacitive current falls with voltage. Q = V(V_c − V)/X: raising V_c supplies Q, lowering it absorbs Q. The orange arrow shows the direction of Q.`),
      cam: { tgt: [3.5, 3.2, 4.0], d: 32, az: 22, el: 16 } }
  ];

  /* ---------- labels ---------- */
  const HP = (x, y, z) => V3(x, y, z);
  const labels = [
    { at: [0, 4.6, 3.3], text: L('Vana salonu', 'Valve hall'), k0: 0, k1: 0, dx: -40, dy: -60 },
    { at: [CX, 2.6, KZ], text: L('Kontrol ve koruma', 'Control and protection'), k0: 0, k1: 0, dx: -50, dy: -50 },
    { at: [CX, 3.2, CZ], text: L('Soğutma, kuru soğutucu', 'Cooling, dry cooler'), k0: 0, k1: 0, dx: -50, dy: 30 },
    { at: [TX, 3.2, 0], text: L('Kuplaj trafosu', 'Coupling transformer'), k0: 0, k1: 0, dx: 20, dy: -70 },
    { at: [12.6, 3.4, 0], text: L('Kesici, parafudr', 'Breaker, arrester'), k0: 0, k1: 0, dx: 50, dy: -60 },
    { at: [18.5, 3.8, 0], text: L('34,5 kV bara', '34.5 kV bus'), k0: 0, k1: 0, dx: 50, dy: -20 },
    { at: [0, 5.7, 0], text: L('Çatı geçiti (AA)', 'Roof bushing (AC)'), k0: 0, k1: 0, dx: 0, dy: -70 },
    { at: [0, 3.4, -ZA], text: L('DA bara (iç)', 'Internal DC bus'), k0: 1, k1: 1, dx: -80, dy: -60 },
    { at: [0, 2.2, 0], text: L('AA terminali', 'AC terminal'), k0: 1, k1: 1, dx: 50, dy: -40 },
    { at: [-3.2, 1.0, -ZR], text: L('Kol reaktörü', 'Arm reactor'), k0: 1, k1: 1, dx: -70, dy: 30 },
    { at: [-3.2, 1.8, -ZA], text: L('Alt modül rafı', 'Submodule rack'), k0: 1, k1: 1, dx: -80, dy: -30 },
    { at: [3.2, 1.8, ZA], text: L('Alt kol', 'Lower arm'), k0: 1, k1: 1, dx: 70, dy: 20 },
    { at: [-3.2, 2.2, -ZA + 0.5], text: L('Yarım köprü alt modülü', 'Half-bridge submodule'), k0: 2, k1: 2, dx: 70, dy: 30 },
    { at: [-3.2, 0.3, -ZA + 0.5], text: L('Destek izolatörü', 'Post insulator'), k0: 2, k1: 2, dx: -80, dy: 40 },
    { at: [-3.2, 3.4, -ZA], text: L('DA+ bara', 'DC+ bus'), k0: 2, k1: 2, dx: -70, dy: -50 },
    { at: [-3.2, 2.0, -ZA - 0.6], text: L('Soğutma suyu manifoldu', 'Water manifold'), k0: 2, k1: 2, dx: -90, dy: 30 },
    { at: [-3.2, 0.9, -ZR + 0.7], text: L('Hava çekirdekli sargı', 'Air-core winding'), k0: 3, k1: 3, dx: -90, dy: 30 },
    { at: [-3.2, 1.7, -ZR - 0.7], text: L('Gerilim farkı V_c − V', 'Voltage step V_c − V'), k0: 3, k1: 3, dx: 70, dy: -50 },
    { at: [-3.2, 0.4, -ZR], text: L('Destek izolatörleri', 'Post insulators'), k0: 3, k1: 3, dx: 80, dy: 40 },
    { at: [-3.2, 2.0, 0.0], text: L('Faz çıkışı', 'Phase output'), k0: 3, k1: 3, dx: -50, dy: -60 },
    { at: () => smD.localToWorld(V3(0, 0.3, 0.46)), text: L('Çekmece ön paneli', 'Drawer front'), k0: 4, k1: 4, dx: -90, dy: 40 },
    { at: () => smL.cap.localToWorld(V3(0, 0.22, 0.25)), text: L('DA film kondansatörleri', 'DC film capacitors'), k0: 4, k1: 4, dx: -90, dy: -50 },
    { at: () => smL.pow.localToWorld(V3(-0.06, 0.09, -0.27)), text: L('IGBT yarım köprü modülü', 'IGBT half-bridge module'), k0: 4, k1: 4, dx: 90, dy: -60 },
    { at: () => smL.pow.localToWorld(V3(0.16, 0.1, -0.18)), text: L('Bypass tristörü', 'Bypass thyristor'), k0: 4, k1: 4, dx: 90, dy: -20 },
    { at: () => smL.pow.localToWorld(V3(0.16, 0.1, -0.38)), text: L('Bypass anahtarı', 'Bypass switch'), k0: 4, k1: 4, dx: 90, dy: 30 },
    { at: () => smL.drv.localToWorld(V3(-0.04, 0.22, -0.27)), text: L('Kapı sürücü kartı', 'Gate-driver board'), k0: 4, k1: 4, dx: -90, dy: -20 },
    { at: () => smL.tray.localToWorld(V3(-0.1, 0.1, -0.5)), text: L('Su bağlantıları', 'Water couplings'), k0: 4, k1: 4, dx: -90, dy: 50 },
    { at: [CX + 2.4, 3.4, CZ], text: L('Kuru soğutucu', 'Dry cooler'), k0: 5, k1: 5, dx: 60, dy: -50 },
    { at: [CX - 1.9, 0.6, CZ + 0.45], text: L('Pompa', 'Pump'), k0: 5, k1: 5, dx: -60, dy: 50 },
    { at: [CX + 0.6, 1.8, CZ - 0.6], text: L('Deiyonizasyon kabı', 'Deioniser vessel'), k0: 5, k1: 5, dx: -40, dy: -70 },
    { at: [-4.6, 0.36, 1.0], text: L('Besleme ve dönüş kolektörü', 'Supply and return header'), k0: 5, k1: 5, dx: 70, dy: 50 },
    { at: [-3.2, 2.0, -ZA - 0.6], text: L('Raf manifoldu', 'Rack manifold'), k0: 5, k1: 5, dx: 60, dy: -50 },
    { at: [CX - 2.5 + 2 * 0.8, 2.0, KZ - 0.4], text: L('Kontrol dolapları', 'Control cabinets'), k0: 6, k1: 6, dx: -50, dy: -70 },
    { at: [CX + 2.2, 1.5, KZ + 0.3], text: L('Operatör ekranı', 'Operator screen'), k0: 6, k1: 6, dx: 60, dy: -40 },
    { at: [-4.2, 2.75, -1.0], text: L('Optik fiber hattı', 'Fibre-optic trunk'), k0: 6, k1: 6, dx: 70, dy: -60 },
    { at: [CX + 1.2, 0.35, KZ + 0.1], text: L('Akü ve UPS', 'Battery and UPS'), k0: 6, k1: 6, dx: 60, dy: 50 },
    { at: [TX - 0.65, 3.8, 1.2], text: L('AG buşingleri', 'LV bushings'), k0: 7, k1: 7, dx: -80, dy: -50 },
    { at: [TX + 0.65, 4.4, 1.2], text: L('YG buşingleri', 'HV bushings'), k0: 7, k1: 7, dx: 50, dy: -60 },
    { at: [TX + 1.5, 1.6, 1.2], text: L('Radyatörler', 'Radiators'), k0: 7, k1: 7, dx: 70, dy: 40 },
    { at: [TX, 3.9, 0], text: L('Konservatör', 'Conservator'), k0: 7, k1: 7, dx: -40, dy: -80 },
    { at: [11.4, 3.2, 0], text: L('Ayırıcı', 'Disconnector'), k0: 7, k1: 7, dx: -40, dy: -60 },
    { at: [12.6, 3.3, 0], text: L('Kesici', 'Breaker'), k0: 7, k1: 7, dx: 0, dy: -80 },
    { at: [13.8, 3.2, 0], text: L('Akım trafosu', 'Current transformer'), k0: 7, k1: 7, dx: 40, dy: -60 },
    { at: [15.0, 3.6, 0], text: L('Parafudr', 'Surge arrester'), k0: 7, k1: 7, dx: 60, dy: -40 },
    { at: () => viPt(1.0, 0.5), text: L('STATCOM: akım sınırı sabit', 'STATCOM: constant current limit'), k0: 8, k1: 8, dx: 60, dy: 30 },
    { at: () => viPt(0.6, 0.6), text: L('SVC: I ∝ V', 'SVC: I ∝ V'), k0: 8, k1: 8, dx: -60, dy: 30 },
    { at: () => viDot.position.clone(), text: () => `Q = ${(st.q * R.Q / 1e6).toFixed(1)} Mvar`, k0: 8, k1: 8, dx: -60, dy: -50, value: true },
    { at: [VI.x + 2.6, 4.2, VI.z], text: L('Gerilim (pu) – kapasitif akım →', 'Voltage (pu) – capacitive current →'), k0: 8, k1: 8, dx: 40, dy: -30 },
    { at: [6.0, 7.4, 0], text: L('Q yönü', 'Direction of Q'), k0: 8, k1: 8, dx: 20, dy: -40 }
  ];

  /* ---------- pose ---------- */
  const pickRack = arms[PICK.arm].g, pickSM = pickRack.children[1];
  let slotHidden = false;
  const zeroM = new THREE.Matrix4().makeScale(0, 0, 0);
  function setSlot(hide) {
    if (hide === slotHidden) return; slotHidden = hide;
    const p = smPos(PICK.i), mA = tr(p.x, p.y, p.z);
    pickSM.children.forEach(im => { if (im.isInstancedMesh) { im.setMatrixAt(PICK.i, hide ? zeroM : mA); im.instanceMatrix.needsUpdate = true; } });
  }
  function apply(s, time) {
    for (const p of parts) fade(p.g, knots(p.arr, s));
    const lift = sstep(0, 1, P(s, 1)); hallRoof.position.y = 3.5 * lift;
    // submodule slides out of the rack, then the drawer opens up
    const pull = sstep(0, 0.5, P(s, 4)), expl = sstep(0.4, 1, P(s, 4));
    const sp = smPos(PICK.i), lx = arms[PICK.arm].lx, sd = arms[PICK.arm].side;
    smD.position.set(lx + sp.x, sp.y - 0.16, sd * ZA - sd * 1.5 * pull); smD.rotation.y = sd > 0 ? Math.PI : 0;
    const v = sstep(2.85, 3.2, s) * (1 - sstep(4.6, 5.0, s));
    setSlot(s > 3.02 && s < 4.9);
    smD.visible = v > 0.003; fade(smD, v);
    smL.tray.position.y = 0; smL.pow.position.y = 0.12 * expl; smL.cap.position.y = 0.0; smL.bus.position.y = 0.34 * expl; smL.drv.position.y = 0.22 * expl; smL.lid.position.y = 0.6 * expl;
    smL.cap.position.z = 0.0;
    // V–I operating point and the Q arrow
    const I = st.q, V = 1 - 0.03 * I; viDot.position.copy(viPt(clamp(I, -1, 1), V));
    const ph = (time * 0.35) % 1;
    for (let k = 0; k < 8; k++) { const u = ((k / 8 + ph) % 1) * qQ.len; m4.makeTranslation(qQ.x0 + (qQ.dir > 0 ? u : qQ.len - u), 7.4, 0); qFl.setMatrixAt(k, m4); }
    qFl.instanceMatrix.needsUpdate = true; qFl.visible = Math.abs(st.q) > 0.01;
  }

  const live = () => {
    const q = st.q, Vc = 1 + R.Xpu * q, qM = q * R.Q / 1e6;
    return [{ k: L('Q', 'Q'), v: `${qM.toFixed(1)} Mvar` }, { k: L('V_c / V', 'V_c / V'), v: Vc.toFixed(2) }, { k: L('I (34,5 kV)', 'I (34.5 kV)'), v: `${(Math.abs(q) * R.Ig).toFixed(0)} A` }, { k: L(`I (${R.Vconv / 1e3} kV)`, `I (${R.Vconv / 1e3} kV)`), v: `${(Math.abs(q) * R.Ic).toFixed(0)} A` }];
  };

  return {
    title: L('T7: STATCOM, ±16 Mvar sınıfı (MMC)', 'T7: STATCOM, ±16 Mvar class (MMC)'), unit: 1, root, steps, labels, apply, live,
    animated: s => s > 7.5,
    setParams(p) {
      const q = p && p['pq-point'] ? p['pq-point'] : p || {};
      const v = typeof q.Q === 'number' ? q.Q : typeof q.q === 'number' ? q.q : null;
      if (v !== null && isFinite(v)) { st.q = clamp(v, -1, 1); rebuildQ(); }
    }
  };
}

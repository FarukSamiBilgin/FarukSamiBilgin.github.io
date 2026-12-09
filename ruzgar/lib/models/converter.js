// T6: full-scale back-to-back converter, 3.3 MVA, 690 V, Vdc 1100 V (DESIGN.conv).
// Generic class representative: six-cabinet line-up, withdrawable power stacks, parallel half-bridge IGBT modules on liquid cold plates.
import { DESIGN } from '../design.js';

export default function build(K, opts) {
  const { THREE, M, group, mesh, Bucket, boxG, rbox, cylY, cylAx, arrowG, tube, prismXZ, prismXY, sstep, P, L, worldOf, fade, clamp, lerp, V3, TAU } = K;
  const C = DESIGN.conv, GEN = DESIGN.pmsgR;
  const root = group();

  /* ---------- materials, helpers ---------- */
  const S_ = (c, m, r, e = {}) => new THREE.MeshStandardMaterial({ color: c, metalness: m, roughness: r, ...e });
  const X = {
    cab: S_(0xc4c9cc, 0.25, 0.48), cabL: S_(0xd4d8da, 0.25, 0.42), louv: S_(0x80868b, 0.4, 0.5),
    tin: S_(0xcdd1d6, 1, 0.22, { envMapIntensity: 1.3 }), cuBase: S_(0xb86f3a, 1, 0.3),
    housing: S_(0x34373d, 0.1, 0.55),
    housingT: S_(0x4a4e55, 0.1, 0.4, { transparent: true, opacity: 0.38, depthWrite: false }), white: S_(0xf1efe8, 0, 0.35), die: S_(0x1f2c44, 0.7, 0.2),
    wire: S_(0xd7dade, 1, 0.3), solder: S_(0xa9adb2, 1, 0.3), screen: S_(0x0c1b2b, 0.2, 0.1, { emissive: 0x0a3a66, emissiveIntensity: 1.2 }),
    cable: S_(0x15161a, 0.1, 0.55), hoseC: S_(0x3f78b5, 0.15, 0.45), hoseH: S_(0xb5473a, 0.15, 0.45),
    fibre: new THREE.MeshBasicMaterial({ color: 0xffa23a }),
    resist: S_(0x6b6e73, 0.8, 0.45, { emissive: 0xff3a10, emissiveIntensity: 0 }),
    glass: S_(0xbfd4e4, 0, 0.1, { transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }),
    pOr: new THREE.MeshBasicMaterial({ color: 0xffa24a }), pBl: new THREE.MeshBasicMaterial({ color: 0x6aa8ff }), pGo: new THREE.MeshBasicMaterial({ color: 0xffd86b }),
    pRd: new THREE.MeshBasicMaterial({ color: 0xff6a5a }),
    pp: S_(0xb06a5a, 0.3, 0.5), fs: S_(0x6f7fb5, 0.3, 0.5), nd: S_(0x7fa3d8, 0.3, 0.5), pb: S_(0xc79a6c, 0.3, 0.5), nn: S_(0x4f6aa0, 0.3, 0.5),
    red: S_(0xc8281c, 0.1, 0.45), amber: S_(0xd8a21c, 0.1, 0.45), green: new THREE.MeshBasicMaterial({ color: 0x66e08a })
  };
  const bx = (b, m, w, h, d, x, y, z) => b.add(m, boxG(w, h, d, x, y, z));
  const cy = (b, m, r, y0, y1, x, z, seg = 16) => b.add(m, cylY(r, y0, y1, x, z, seg));
  const cx = (b, m, r, A, B, seg = 12) => b.add(m, cylAx(r, V3(...A), V3(...B), seg));
  const tb = (b, m, pts, r, n = 24, rs = 8) => b.add(m, tube(pts.map(p => V3(...p)), r, n, rs));
  const tr = (x = 0, y = 0, z = 0) => new THREE.Matrix4().makeTranslation(x, y, z);
  const zcyl = (r, z0, z1, x, y, seg = 10) => new THREE.CylinderGeometry(r, r, z1 - z0, seg).rotateX(Math.PI / 2).translate(x, y, (z0 + z1) / 2);
  const inst = (parent, geo, mat, ms) => { const im = new THREE.InstancedMesh(geo, mat, ms.length); ms.forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = im.receiveShadow = true; parent.add(im); return im; };
  const chamf = (w, d, c, x = 0, z = 0) => [[-w / 2 + c, -d / 2], [w / 2 - c, -d / 2], [w / 2, -d / 2 + c], [w / 2, d / 2 - c], [w / 2 - c, d / 2], [-w / 2 + c, d / 2], [-w / 2, d / 2 - c], [-w / 2, -d / 2 + c]].map(([a, b]) => [a + x, b + z]);
  const rectP = (x0, x1, y0, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const mk4 = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V3(s, s, s));
  const knots = (arr, s) => { const i = clamp(Math.floor(s), 0, arr.length - 1), j = Math.min(i + 1, arr.length - 1); return lerp(arr[i], arr[j], sstep(0, 1, s - i)); };

  function pulses(pts, n, r, mat) {
    const cp = new THREE.CurvePath(); for (let i = 0; i < pts.length - 1; i++) cp.add(new THREE.LineCurve3(V3(...pts[i]), V3(...pts[i + 1])));
    const len = cp.getLength(), im = new THREE.InstancedMesh(new THREE.SphereGeometry(r, 10, 8), mat, n), m4 = new THREE.Matrix4(), v = V3();
    im.frustumCulled = false; root.add(im);
    return { im, update(time, speed, sc = 1) { for (let i = 0; i < n; i++) { const u = (((i / n + time * speed / len) % 1) + 1) % 1; cp.getPointAt(u, v); m4.makeScale(sc, sc, sc).setPosition(v); im.setMatrixAt(i, m4); } im.instanceMatrix.needsUpdate = true; } };
  }

  /* ---------- line-up geometry ---------- */
  const DEP = 0.8, TOP = 2.3, X0 = -3.3;
  const spec = [['ms', 1.2], ['dc', 1.0], ['br', 1.0], ['gs', 1.2], ['lcl', 1.4], ['ctl', 0.8]];
  const cab = {}; { let x = X0; for (const [id, w] of spec) { cab[id] = { id, w, x0: x, x1: x + w, c: x + w / 2 }; x += w; } }
  const XEND = X0 + spec.reduce((a, [, w]) => a + w, 0);

  // floor with a cable trench
  { const b = new Bucket();
    b.add(M.concrete, prismXZ(rectP(-7.2, 7.2, -3.6, 3.6).map(([x, z]) => [x, z]), [rectP(-6.6, 6.6, -0.4, -0.05)], -0.4, 0.4));
    b.add(M.ground, boxG(13.2, 0.02, 0.35, 0, -0.39, -0.225)); b.build(root); }

  const asm = {}, parts = { plain: [], cool: [], elec: [] };
  const mkAsm = (id, k) => { const g = group(root), a = { id, k, stack: group(g), fixed: group(g), plain: [], cool: [], elec: [] }; asm[id] = a; return a; };
  const stackPart = (a, cat) => { const g = group(a.stack); a[cat].push(g); return g; };
  const fixedPart = (a, cat) => { const g = group(a.fixed); a[cat].push(g); return g; };
  const ids = ['ms', 'dc', 'br', 'gs', 'lcl', 'ctl'], ks = { ms: 2, dc: 3, br: 4, gs: 5, lcl: 6, ctl: 99 };
  ids.forEach(id => mkAsm(id, ks[id]));

  // frame, plinth, back plates, shell, fans (one common group each)
  const gFrame = group(root), gShell = group(root);
  { const bf = new Bucket(), bs = new Bucket();
    for (const id of ids) {
      const { w, x0, x1, c } = cab[id];
      bx(bf, M.steelD, w, 0.1, DEP, c, 0.05, 0);
      for (const [px, pz] of [[x0 + 0.02, DEP / 2 - 0.02], [x1 - 0.02, DEP / 2 - 0.02], [x0 + 0.02, -DEP / 2 + 0.02], [x1 - 0.02, -DEP / 2 + 0.02]]) bx(bf, M.steelD, 0.04, 2.2, 0.04, px, 1.2, pz);
      bx(bf, M.galv, w - 0.06, 2.12, 0.004, c, 1.18, -0.375);
      bx(bf, X.cab, w, 0.04, DEP, c, TOP - 0.02 + 0.0, 0);   // roof frame
      bx(bs, X.cab, 0.012, 2.2, DEP, x0, 1.2, 0); bx(bs, X.cab, w, 2.2, 0.012, c, 1.2, -DEP / 2);
      bx(bs, X.cab, w, 0.02, DEP, c, TOP + 0.01, 0);
      const nf = id === 'dc' || id === 'ctl' ? 1 : id === 'br' ? 0 : 2;
      for (let i = 0; i < nf; i++) {
        const fx = nf === 1 ? c : c + (i - 0.5) * 0.5;
        bs.add(X.cab, cylY(0.17, TOP + 0.02, TOP + 0.09, fx, -0.1, 28)); bs.add(M.black, cylY(0.15, TOP + 0.09, TOP + 0.094, fx, -0.1, 28));
        for (let a = 0; a < 3; a++) bs.add(M.steelD, boxG(0.3, 0.006, 0.012, fx, TOP + 0.097, -0.1).rotateY(a * Math.PI / 3 + 0.2).translate(0, 0, 0));
        bs.add(M.steelD, ringY0(0.05, 0.07, TOP + 0.094, TOP + 0.1, fx, -0.1));
      }
      if (id === 'br') for (let i = 0; i < 9; i++) bx(bs, X.louv, 0.7, 0.012, 0.05, c, TOP + 0.03, -0.3 + i * 0.075);
    }
    bx(bs, X.cab, 0.012, 2.2, DEP, XEND, 1.2, 0);
    bf.build(gFrame); bs.build(gShell);
  }
  function ringY0(ri, ro, y0, y1, x, z) { return K.ringY(ri, ro, y0, y1, 0, TAU, 20).translate(x, 0, z); }

  // doors
  const doors = {};
  for (const id of ids) {
    const { w, x0 } = cab[id], g = group(root), b = new Bucket(), dw = w - 0.006;
    g.position.set(x0 + 0.004, 0, DEP / 2 + 0.019);
    b.add(X.cab, rbox(dw, 2.18, 0.036, 0.008, dw / 2, 1.2, 0));
    b.add(X.cabL, boxG(dw - 0.16, 2.0, 0.004, dw / 2, 1.2, 0.019));
    for (const hy of [0.45, 1.2, 2.0]) { bx(b, M.steelD, 0.03, 0.09, 0.044, 0.004, hy, 0); }
    bx(b, M.steel, 0.022, 0.16, 0.022, dw - 0.05, 1.15, 0.03); b.add(M.steel, zcyl(0.016, 0.018, 0.024, dw - 0.05, 1.15, 12));
    bx(b, M.insul, 0.1, 0.07, 0.002, dw - 0.2, 1.62, 0.02);
    if (id !== 'ctl' && id !== 'lcl') for (let i = 0; i < 10; i++) bx(b, X.louv, dw - 0.34, 0.012, 0.012, dw / 2, 0.22 + i * 0.026, 0.022);
    if (id === 'lcl') for (let i = 0; i < 10; i++) bx(b, X.louv, dw - 0.34, 0.012, 0.012, dw / 2, 0.22 + i * 0.026, 0.022);
    if (id === 'ctl') {
      bx(b, M.black, 0.4, 0.28, 0.01, dw / 2, 1.5, 0.022); bx(b, X.screen, 0.36, 0.23, 0.004, dw / 2, 1.5, 0.028);
      b.add(X.red, zcyl(0.025, 0.019, 0.04, dw / 2 - 0.15, 1.15, 16));
      for (let i = 0; i < 3; i++) b.add([X.green, X.amber, X.red][i], zcyl(0.01, 0.019, 0.026, dw / 2 + (i - 1) * 0.06, 1.8, 10));
    }
    b.build(g); doors[id] = g;
  }

  /* ---------- module builders (local frame: x width, y height, z outward from the baseplate) ---------- */
  function moduleOuter(b, T) {
    const A = (m, g) => b.add(m, g.applyMatrix4(T));
    A(X.cuBase, boxG(0.19, 0.14, 0.004, 0, 0, 0.002));
    A(X.housing, rbox(0.17, 0.12, 0.034, 0.004, 0, 0, 0.021));
    A(X.white, boxG(0.06, 0.02, 0.0006, -0.025, -0.03, 0.0383));
    A(M.black, boxG(0.04, 0.014, 0.008, -0.06, 0.05, 0.041));
    for (const x of [-0.05, 0.03, 0.07]) { A(X.tin, boxG(0.026, 0.018, 0.012, x, 0.035, 0.044)); A(M.steelD, zcyl(0.005, 0.05, 0.053, x, 0.035, 8)); }
    for (const [hx, hy] of [[-0.0925, -0.045], [0.0925, -0.045], [-0.0925, 0.045], [0.0925, 0.045]]) A(M.black, zcyl(0.0035, 0.004, 0.0044, hx, hy, 10));
  }

  /* ---------- withdrawable phase leg: cold plate + 4 parallel half-bridge modules + drivers + laminated riser ---------- */
  const ZF = -0.3225, YM = [0.81, 1.01, 1.21, 1.41];
  const leg = group();
  const legPlate = group(leg), legMod = group(leg), legBus = group(leg);
  { const bp = new Bucket(), bm = new Bucket(), bb = new Bucket();
    bp.add(M.alu, rbox(0.30, 0.95, 0.025, 0.004, 0, 1.1, -0.335));
    for (const sx of [-1, 1]) for (const yy of [0.66, 1.1, 1.54]) bp.add(M.steelD, zcyl(0.007, -0.322, -0.318, sx * 0.135, yy, 8));
    cx(bp, M.alu, 0.019, [-0.06, 0.625, -0.335], [-0.06, 0.575, -0.335]); cx(bp, M.alu, 0.019, [0.06, 0.625, -0.335], [0.06, 0.575, -0.335]);
    tb(bp, X.hoseC, [[-0.06, 0.575, -0.335], [-0.06, 0.5, -0.335], [-0.06, 0.4, -0.29], [-0.06, 0.2, -0.29]], 0.014, 20, 8);
    tb(bp, X.hoseH, [[0.06, 0.575, -0.335], [0.06, 0.28, -0.335]], 0.014, 8, 8);
    for (const [hx, hy, hz] of [[-0.06, 0.55, -0.335], [-0.06, 0.25, -0.29], [0.06, 0.55, -0.335]]) cx(bp, M.steel, 0.019, [hx, hy - 0.01, hz], [hx, hy + 0.01, hz], 10);
    const yb = YM[0] - 0.12;
    // laminated riser (DC-: back layer, insulation, DC+: front layer) and AC bar
    bx(bb, M.copper, 0.08, 1.37, 0.004, 0.055, 1.385, -0.2155); bx(bb, M.insul, 0.082, 1.37, 0.005, 0.055, 1.385, -0.211); bx(bb, M.copper, 0.08, 1.37, 0.004, 0.055, 1.385, -0.2065);
    bx(bb, M.copper, 0.04, 1.14, 0.008, -0.05, 0.99, -0.21);
    bb.add(M.black, prismXZ(rectP(-0.0875, -0.0125, -0.235, -0.185), [rectP(-0.07, -0.03, -0.216, -0.204)], 0.52, 0.05));
    for (let j = 0; j < 4; j++) {
      const ym = YM[j], T = tr(0, ym, ZF); moduleOuter(bm, T);
      bx(bm, M.copper, 0.026, 0.018, 0.0665, -0.05, ym + 0.035, -0.2395); bx(bm, M.copper, 0.026, 0.018, 0.0575, 0.03, ym + 0.035, -0.244); bx(bm, M.copper, 0.026, 0.018, 0.0665, 0.07, ym + 0.035, -0.2395);
      // gate-driver board in the gap above the module, on standoffs
      const yd = ym + 0.1; bx(bm, M.pcb, 0.17, 0.045, 0.002, 0, yd, ZF + 0.03);
      for (const [sx, sy] of [[-0.075, -0.017], [0.075, -0.017], [-0.075, 0.017], [0.075, 0.017]]) bm.add(M.steelD, zcyl(0.003, ZF, ZF + 0.03, sx, yd + sy, 6));
      bx(bm, M.black, 0.02, 0.014, 0.008, -0.04, yd, ZF + 0.035); bx(bm, M.black, 0.02, 0.014, 0.008, -0.01, yd, ZF + 0.035); bx(bm, M.dark ?? M.plastic, 0.026, 0.026, 0.014, 0.04, yd, ZF + 0.038); bx(bm, M.capBlue, 0.012, 0.012, 0.012, 0.075, yd + 0.007, ZF + 0.037);
      bx(bm, M.pcb, 0.02, 0.03, 0.002, -0.06, ym + 0.075, ZF + 0.03);
      // optical fibres to the control cabinet
      for (let f = 0; f < 4; f++) if (j === f) {
        const fx = -0.095 + 0.008 * f;
        tb(bm, X.fibre, [[fx, yd, ZF + 0.03], [fx, yd + 0.04, -0.255], [fx, 1.98, -0.255]], 0.003, 14, 5);
      }
    }
    bx(bm, M.plastic, 0.06, 0.03, 0.02, -0.083, 2.0, -0.255);
    bp.build(legPlate); bm.build(legMod); bb.build(legBus);
  }
  const legX = [-0.38, 0, 0.38];
  function addLegs(a, id) {
    const st = a.stack, tray = new Bucket(), c = cab[id].c;
    bx(tray, M.steelD, cab[id].w - 0.1, 0.04, 0.74, c, 0.13, 0.0); bx(tray, X.cuBase, 0.05, 0.02, 0.02, c, 0.16, 0.34);
    tray.build(stackPart(a, 'plain'));
    legX.forEach(lx => {
      const l = leg.clone(); l.position.set(c + lx, 0, 0); st.add(l);
      a.cool.push(l.children[0]); a.elec.push(l.children[1]); a.plain.push(l.children[2]);
    });
    // fixed phase stubs and cable lugs (stay in the cabinet when the stack is withdrawn)
    const bf = new Bucket();
    legX.forEach(lx => { const x = c + lx - 0.05; bx(bf, M.copper, 0.04, 0.26, 0.008, x, 0.33, -0.21); bx(bf, M.copper, 0.06, 0.05, 0.012, x, 0.25, -0.21); for (const o of [-0.015, 0.015]) bf.add(M.steelD, zcyl(0.005, -0.204, -0.198, x + o, 0.25, 8)); });
    bf.build(fixedPart(a, 'plain'));
  }
  addLegs(asm.ms, 'ms'); addLegs(asm.gs, 'gs');

  // generator cables (left) and the cables between the grid-side stubs and the LCL filter
  { const b = new Bucket(), zk = [-0.32, -0.23, -0.14];
    legX.forEach((lx, k) => { const x = cab.ms.c + lx - 0.05; tb(b, X.cable, [[x, 0.3, -0.21], [x, -0.05, -0.21], [x - 0.2, -0.2, zk[k]], [-6.4, -0.25, zk[k]]], 0.028, 40, 10); });
    b.build(fixedPart(asm.ms, 'plain'));
    const b2 = new Bucket();
    legX.forEach((lx, k) => { const xl = cab.gs.c + lx - 0.05, lxl = 1.28 + 0.17 * k; tb(b2, X.cable, [[xl, 0.3, -0.21], [xl, 0.17, zk[k] - 0.0], [lxl, 0.17, zk[k]], [lxl, 0.3, -0.1]], 0.024, 40, 10); });
    b2.build(fixedPart(asm.gs, 'plain'));
  }

  // main DC bus (laminated), across MS, DC link, chopper and GS cabinets
  { const b = new Bucket(), x0 = -3.15, x1 = cab.gs.x1 - 0.15, w = x1 - x0, xc = (x0 + x1) / 2;
    bx(b, M.copper, w, 0.16, 0.004, xc, 2.15, -0.2155); bx(b, M.insul, w + 0.004, 0.164, 0.005, xc, 2.15, -0.211); bx(b, M.copper, w, 0.16, 0.004, xc, 2.15, -0.2065);
    for (let i = 0; i < 14; i++) b.add(M.steelD, zcyl(0.008, -0.2045, -0.1985, x0 + 0.1 + i * (w - 0.2) / 13, 2.2, 8));
    b.build(fixedPart(asm.dc, 'plain')); }

  /* ---------- DC link: film capacitor bank ---------- */
  const NCOL = 6, NROW = 4, NSH = 4;
  { const a = asm.dc, c = cab.dc.c, g = stackPart(a, 'elec'), gp = stackPart(a, 'plain'), bp = new Bucket();
    const cans = [], studs = [], nuts = [];
    for (let sh = 0; sh < NSH; sh++) {
      const y0 = 0.17 + sh * 0.45;
      bx(bp, M.galv, 0.9, 0.012, 0.66, c, y0 - 0.006, 0);
      const ys = y0 + 0.31;
      bx(bp, M.copper, 0.88, 0.004, 0.64, c, ys + 0.002, 0.0 - 0.0); bx(bp, M.insul, 0.89, 0.004, 0.65, c, ys - 0.002 + 0.0, 0); // sandwich: DC- below, DC+ above
      bx(bp, M.copper, 0.88, 0.004, 0.64, c, ys + 0.008, 0);
      for (let i = 0; i < NCOL; i++) for (let j = 0; j < NROW; j++) {
        const x = c + (i - (NCOL - 1) / 2) * 0.15, z = -0.02 + (j - (NROW - 1) / 2) * 0.165;
        cans.push(tr(x, y0, z)); for (const o of [-0.025, 0.025]) { studs.push(tr(x + o, y0, z)); nuts.push(tr(x + o, y0, z)); }
      }
    }
    // riser at the back, joined to the shelf sheets
    bx(bp, M.copper, 0.84, 1.75, 0.004, c, 1.07, -0.355); bx(bp, M.insul, 0.85, 1.75, 0.005, c, 1.07, -0.351); bx(bp, M.copper, 0.84, 1.75, 0.004, c, 1.07, -0.347);
    // fuses and pre-charge contactor
    for (let i = 0; i < 3; i++) { bp.add(X.white, cylAx(0.022, V3(c - 0.3 + i * 0.12, 1.98, 0.22), V3(c - 0.3 + i * 0.12, 1.98, 0.03), 12)); bx(bp, M.copper, 0.04, 0.03, 0.02, c - 0.3 + i * 0.12, 1.98, 0.23); }
    bx(bp, M.plastic, 0.22, 0.12, 0.12, c + 0.22, 1.99, 0.12); bx(bp, X.red, 0.04, 0.02, 0.02, c + 0.3, 2.04, 0.185);
    bx(bp, M.steelD, 0.9, 0.04, 0.74, c, 0.13, 0);
    bp.build(gp);
    inst(g, new THREE.CylinderGeometry(0.06, 0.06, 0.3, 24).translate(0, 0.15, 0), M.capGrey, cans);
    inst(g, new THREE.CylinderGeometry(0.058, 0.058, 0.012, 24).translate(0, 0.306, 0), M.black, cans);
    inst(g, new THREE.CylinderGeometry(0.007, 0.007, 0.036, 8).translate(0, 0.318, 0), X.tin, studs);
    inst(g, new THREE.CylinderGeometry(0.0115, 0.0115, 0.007, 6).translate(0, 0.347, 0), M.steelD, nuts);
  }

  /* ---------- brake chopper and resistor bank ---------- */
  let resistIM;
  { const a = asm.br, c = cab.br.c, gp = stackPart(a, 'plain'), ge = stackPart(a, 'elec'), gc = stackPart(a, 'cool'), bp = new Bucket(), be = new Bucket(), bc = new Bucket();
    bx(bp, M.steelD, 0.9, 0.04, 0.74, c, 0.13, 0);
    bc.add(M.alu, rbox(0.52, 0.34, 0.025, 0.004, c, 0.52, -0.335));
    cx(bc, M.alu, 0.019, [c - 0.06, 0.35, -0.335], [c - 0.06, 0.3, -0.335]); cx(bc, M.alu, 0.019, [c + 0.06, 0.35, -0.335], [c + 0.06, 0.3, -0.335]);
    tb(bc, X.hoseC, [[c - 0.06, 0.3, -0.335], [c - 0.06, 0.25, -0.31], [c - 0.06, 0.2, -0.29]], 0.014, 10, 8); tb(bc, X.hoseH, [[c + 0.06, 0.3, -0.335], [c + 0.06, 0.28, -0.335]], 0.014, 4, 8);
    moduleOuter(be, tr(c - 0.12, 0.52, ZF)); moduleOuter(be, tr(c + 0.12, 0.52, ZF));
    bx(be, M.pcb, 0.17, 0.045, 0.002, c - 0.12, 0.62, ZF + 0.03); bx(be, M.black, 0.02, 0.014, 0.008, c - 0.14, 0.62, ZF + 0.035);
    for (const [x, hh] of [[c - 0.12, 0.2], [c + 0.12, 0.2]]) bx(be, M.copper, 0.03, 0.018, 0.06, x + 0.05, 0.555, -0.24);
    // laminated riser from the DC bus down to the chopper
    bx(bp, M.copper, 0.12, 1.55, 0.004, c + 0.33, 1.32, -0.2155); bx(bp, M.insul, 0.122, 1.55, 0.005, c + 0.33, 1.32, -0.211); bx(bp, M.copper, 0.12, 1.55, 0.004, c + 0.33, 1.32, -0.2065);
    // resistor bank: frame, ceramic insulators, 3 shelves of rods
    const fy0 = 0.95, fy1 = 2.2;
    for (const [px, pz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) bx(bp, M.steelD, 0.03, fy1 - fy0, 0.03, c + px * 0.42, (fy0 + fy1) / 2, pz * 0.29 + 0.0);
    bx(bp, M.steelD, 0.9, 0.02, 0.62, c, fy0, 0); bx(bp, M.steelD, 0.9, 0.02, 0.62, c, fy1, 0);
    const rods = [];
    for (let sh = 0; sh < 3; sh++) {
      const y = 1.2 + sh * 0.33;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(bp, X.white, 0.045, 0.03, 0.045, c + sx * 0.395, y, sz * 0.26);
      bx(bp, X.white, 0.045, 0.03, 0.56, c - 0.395, y, 0); bx(bp, X.white, 0.045, 0.03, 0.56, c + 0.395, y, 0);
      for (let r = 0; r < 8; r++) rods.push(tr(c, y + 0.026, -0.245 + r * 0.07));
      for (let r = 0; r < 7; r++) bx(bp, M.steelD, 0.02, 0.012, 0.07, c + (r % 2 ? -0.385 : 0.385), y + 0.026, -0.21 + r * 0.07);
    }
    cx(be, X.cable, 0.02, [c - 0.02, 0.62, -0.2], [c - 0.2, 0.9, -0.2]); tb(be, X.cable, [[c + 0.17, 0.62, -0.15], [c + 0.3, 0.8, -0.15], [c + 0.3, 0.97, -0.1]], 0.02, 14, 8);
    resistIM = inst(ge, new THREE.CylinderGeometry(0.0085, 0.0085, 0.8, 10).rotateZ(Math.PI / 2), X.resist, rods);
    bp.build(gp); be.build(ge); bc.build(gc);
  }

  /* ---------- LCL filter ---------- */
  { const a = asm.lcl, c = cab.lcl.c, gp = stackPart(a, 'plain'), ge = stackPart(a, 'elec'), bp = new Bucket(), be = new Bucket(), P0 = [-0.17, 0, 0.17];
    bx(bp, M.steelD, 1.3, 0.04, 0.74, c, 0.13, 0);
    const reactor = (xc, zc) => {
      // three-limb laminated core, 9 packets, with a coil on each limb
      const win = [[-0.125, -0.04], [0.04, 0.125]];
      for (let k = 0; k < 9; k++) {
        const z0 = zc - 0.11 + k * 0.0245 + 0.0005;
        be.add(k % 2 ? M.lamEdge : M.lam, prismXY(rectP(xc - 0.21, xc + 0.21, 0.22, 0.74), win.map(([a_, b_]) => rectP(xc + a_, xc + b_, 0.32, 0.64)), z0, 0.0235));
      }
      for (const px of P0) {
        be.add(M.copperE, prismXZ(chamf(0.15, 0.31, 0.03, xc + px, zc), [chamf(0.082, 0.232, 0.01, xc + px, zc)], 0.33, 0.3));
        be.add(M.copper, prismXZ(chamf(0.152, 0.312, 0.03, xc + px, zc), [chamf(0.148, 0.308, 0.03, xc + px, zc)], 0.345, 0.012));
        be.add(M.copper, prismXZ(chamf(0.152, 0.312, 0.03, xc + px, zc), [chamf(0.148, 0.308, 0.03, xc + px, zc)], 0.595, 0.012));
      }
      bx(bp, M.steelD, 0.5, 0.025, 0.3, xc, 0.2, zc); bx(bp, M.steelD, 0.06, 0.02, 0.34, xc, 0.76, zc);
    };
    const zc = -0.1; reactor(c - 0.35, zc); reactor(c + 0.35, zc);
    // series connection L1 -> node -> L2 (one bar per phase) and the star-connected damped capacitors on the node
    const zk = [-0.17, -0.1, -0.03];
    P0.forEach((p, k) => {
      const x1 = c - 0.35 + p, x2 = c + 0.35 + p, xm = (x1 + x2) / 2;
      tb(be, M.copper, [[x1, 0.65, zc], [x1, 0.95, zk[k]], [x2, 0.95, zk[k]], [x2, 0.65, zc]], 0.012, 40, 8);
      tb(be, M.copper, [[xm, 0.95, zk[k]], [xm, 1.12, zk[k]]], 0.01, 6, 8);
      cy(be, M.capBlue, 0.055, 1.12, 1.34, xm, zk[k], 24); cy(be, M.steelD, 0.02, 1.34, 1.38, xm, zk[k], 10);
      cy(be, X.white, 0.03, 1.4, 1.62, xm, zk[k], 18); for (let f = 0; f < 6; f++) cy(be, M.steelD, 0.036, 1.43 + f * 0.033, 1.44 + f * 0.033, xm, zk[k], 18);
      bx(be, M.copper, 0.02, 0.05, 0.03, xm, 1.65, zk[k]);
      tb(be, X.cable, [[x2, 0.2, zc], [x2, -0.05, zc], [x2 + 0.2, -0.2, [-0.32, -0.23, -0.14][k]], [6.4, -0.25, [-0.32, -0.23, -0.14][k]]], 0.028, 40, 10);
      cy(be, M.copper, 0.012, 0.0, 0.2, x2, zc, 8);
    });
    bx(be, M.copper, 0.55, 0.02, 0.02, c, 1.67, zk[1]);
    bx(be, X.cabL, 0.4, 0.4, 0.2, c + 0.36, 1.95, -0.2); bx(be, M.black, 0.34, 0.1, 0.012, c + 0.36, 2.03, -0.095); bx(be, X.red, 0.06, 0.12, 0.05, c + 0.36, 1.9, -0.075);
    for (let i = 0; i < 3; i++) bx(be, M.steelD, 0.07, 0.08, 0.1, c + 0.25 + i * 0.11, 2.12, -0.2);
    bp.build(gp); be.build(ge);
  }

  /* ---------- control and auxiliary cabinet ---------- */
  { const a = asm.ctl, c = cab.ctl.c, g = stackPart(a, 'plain'), b = new Bucket(), sl = [];
    bx(b, M.steelD, 0.7, 0.04, 0.7, c, 0.13, 0);
    bx(b, M.alu, 0.5, 0.42, 0.26, c, 1.65, -0.2);
    for (let i = 0; i < 12; i++) { bx(b, i % 3 === 2 ? M.pcb : M.plastic, 0.034, 0.38, 0.004, c - 0.2 + i * 0.037, 1.65, -0.065); bx(b, i % 4 ? M.glowBlue : X.green, 0.006, 0.006, 0.004, c - 0.2 + i * 0.037, 1.8 - (i % 3) * 0.02, -0.062); }
    bx(b, M.plastic, 0.7, 0.06, 0.06, c, 2.05, -0.3); bx(b, M.plastic, 0.06, 1.0, 0.06, c - 0.3, 1.2, -0.3);
    for (const y of [0.82, 1.0]) { bx(b, M.galv, 0.7, 0.03, 0.02, c, y, -0.33); for (let i = 0; i < 20; i++) bx(b, i % 5 === 4 ? M.insul : M.capGrey, 0.014, 0.05, 0.04, c - 0.32 + i * 0.034, y + 0.03, -0.31); }
    bx(b, M.steelD, 0.2, 0.12, 0.1, c - 0.2, 1.2, -0.3); for (let i = 0; i < 8; i++) bx(b, M.alu, 0.18, 0.1, 0.004, c - 0.2, 1.2, -0.25 + i * 0.0);
    bx(b, M.lam, 0.18, 0.15, 0.1, c + 0.18, 0.45, -0.25); b.add(M.copperE, cylY(0.06, 0.38, 0.52, c + 0.18, -0.25, 16)); bx(b, X.cabL, 0.3, 0.18, 0.2, c, 0.3, 0.0);
    for (let i = 0; i < 5; i++) bx(b, M.paint2, 0.016, 0.08, 0.06, c - 0.18 + i * 0.045, 2.0, -0.2);
    b.build(g); }

  /* ---------- cooling manifold, pump skid, flow sketch ---------- */
  const gCool = group(root), gSkid = group(root), gChan = group(root);
  { const b = new Bucket(), x0 = -5.0, x1 = 0.95;
    b.add(X.hoseC, cylAx(0.022, V3(x0, 0.2, -0.29), V3(x1, 0.2, -0.29), 14)); b.add(X.hoseH, cylAx(0.022, V3(x0, 0.28, -0.335), V3(x1, 0.28, -0.335), 14));
    for (const x of [-3.0, -1.9, -0.8, 0.3]) { cx(b, M.steel, 0.03, [x, 0.17, -0.29], [x, 0.23, -0.29]); cx(b, M.steel, 0.03, [x, 0.25, -0.335], [x, 0.31, -0.335]); }
    b.build(gCool); }
  { const b = new Bucket(), sx = -5.4;
    bx(b, M.steelD, 1.5, 0.06, 0.9, sx, 0.03, -0.15); for (const [px, pz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) bx(b, M.steelD, 0.05, 0.06, 0.05, sx + px * 0.7, -0.0, -0.15 + pz * 0.4);
    cx(b, M.alu, 0.1, [sx - 0.45, 0.25, 0.1], [sx - 0.05, 0.25, 0.1], 24); for (let i = 0; i < 9; i++) cx(b, M.alu, 0.108, [sx - 0.43 + i * 0.04, 0.25, 0.1], [sx - 0.415 + i * 0.04, 0.25, 0.1], 24);
    cx(b, M.steelD, 0.04, [sx - 0.05, 0.25, 0.1], [sx + 0.0, 0.25, 0.1], 14); b.add(M.cast, cylY(0.15, 0.1, 0.17, sx + 0.03, 0.1, 28).rotateX(Math.PI / 2).translate(0, 0.08, 0));
    cx(b, M.cast, 0.15, [sx + 0.0, 0.25, 0.04], [sx + 0.0, 0.25, 0.14], 28); cx(b, M.steelD, 0.045, [sx + 0.03, 0.25, 0.14], [sx + 0.03, 0.55, 0.14], 14);
    bx(b, M.steel, 0.3, 0.55, 0.02, sx + 0.5, 0.42, -0.1); bx(b, M.steel, 0.3, 0.55, 0.02, sx + 0.5, 0.42, 0.1);
    for (let i = 0; i < 12; i++) bx(b, M.alu, 0.26, 0.5, 0.008, sx + 0.5, 0.42, -0.08 + i * 0.0145);
    for (const [py, c2] of [[0.62, X.hoseH], [0.62, X.hoseC], [0.22, X.hoseC], [0.22, X.hoseH]]) { }
    b.add(X.hoseC, cylY(0.1, 0.1, 0.62, sx - 0.45 + 0.0, -0.45, 20)); b.add(M.steel, new THREE.SphereGeometry(0.1, 20, 10, 0, TAU, 0, Math.PI / 2).translate(sx - 0.45, 0.62, -0.45));
    tb(b, X.hoseH, [[sx + 0.03, 0.55, 0.14], [sx + 0.03, 0.75, 0.14], [sx + 0.5, 0.75, 0.14], [sx + 0.5, 0.7, 0.1]], 0.025, 14, 8);
    tb(b, X.hoseC, [[sx + 0.5, 0.15, 0.1], [sx + 0.5, 0.08, 0.1], [sx + 0.85, 0.08, 0.1], [sx + 0.85, 0.2, -0.29], [-5.0, 0.2, -0.29]], 0.025, 30, 8);
    tb(b, X.hoseH, [[-5.0, 0.28, -0.335], [-5.1, 0.35, -0.2], [sx - 0.45, 0.35, 0.1]], 0.025, 14, 8);
    b.build(gSkid); }
  { const b = new Bucket(); // channel sketch on each cold plate
    [-2.7, -2.32, -2.7 + 0.38, 0.5 - 0.38, 0.5, 0.5 + 0.38].forEach(x => {
      const px = [-0.06, -0.02, 0.02, 0.06], pts = [];
      px.forEach((p, i) => { const up = i % 2 === 0; pts.push([x + p, up ? 0.68 : 1.52, -0.3225], [x + p, up ? 1.52 : 0.68, -0.3225]); });
      tb(b, X.hoseC, pts, 0.008, 80, 6);
    });
    b.build(gChan); gChan.visible = false; }

  /* ---------- exploded IGBT module (step 8) ---------- */
  const modD = group(root), mdL = {};
  { const B = {}; for (const k of ['base', 'dbc', 'die', 'bus', 'hou']) { B[k] = new Bucket(); mdL[k] = group(modD); }
    B.base.add(X.cuBase, boxG(0.19, 0.14, 0.004, 0, 0, 0.002)); B.base.add(X.solder, boxG(0.16, 0.115, 0.0006, 0, 0, 0.0043));
    for (const [hx, hy] of [[-0.0925, -0.045], [0.0925, -0.045], [-0.0925, 0.045], [0.0925, 0.045]]) B.base.add(M.black, zcyl(0.0035, 0.0038, 0.0042, hx, hy, 12));
    const sub = (cx_, cy_, hi) => {
      B.dbc.add(M.copper, boxG(0.048, 0.048, 0.0004, cx_, cy_, 0.0048)); B.dbc.add(X.white, boxG(0.048, 0.048, 0.0008, cx_, cy_, 0.0054));
      B.dbc.add(M.copper, boxG(0.042, 0.029, 0.0005, cx_, cy_ + 0.0065, 0.00605)); B.dbc.add(M.copper, boxG(0.042, 0.0085, 0.0005, cx_, cy_ - 0.01675, 0.00605)); B.dbc.add(M.copper, boxG(0.0025, 0.012, 0.0005, cx_ - 0.0225, cy_, 0.00605));
      const dies = [[-0.0105, 0.016, true], [0.01025, 0.0125, false]];
      for (const [dx, sz, ig] of dies) {
        const x = cx_ + dx, y = cy_ + 0.0065;
        B.die.add(X.solder, boxG(sz + 0.001, sz + 0.001, 0.0003, x, y, 0.0068)); B.die.add(X.die, boxG(sz, sz, 0.0008, x, y, 0.0074)); B.die.add(X.tin, boxG(sz - 0.003, sz - 0.003, 0.0003, x, y, 0.00795));
        if (ig) B.die.add(X.tin, boxG(0.0025, 0.0025, 0.0003, x - sz / 2 + 0.002, y + sz / 2 - 0.002, 0.00795));
        const nw = ig ? 5 : 4;
        for (let i = 0; i < nw; i++) { const wx = x - (sz - 0.008) / 2 + i * (sz - 0.008) / (nw - 1); tb(B.die, X.wire, [[wx, y - sz / 2 + 0.0035, 0.008], [wx, y - sz / 2 - 0.0015, 0.0105], [wx, cy_ - 0.0167, 0.0064]], 0.0004, 8, 4); }
      }
      tb(B.die, X.wire, [[cx_ - 0.0105 - 0.0062, cy_ + 0.0065 + 0.0062, 0.008], [cx_ - 0.0185, cy_ + 0.011, 0.0092], [cx_ - 0.0225, cy_ + 0.005, 0.0064]], 0.0003, 8, 4);
      const tgtC = hi ? 0.0545 : -0.004, tgtE = hi ? 0.004 : -0.0545, eY = cy_ - 0.021, cY = cy_ + 0.021 - (hi ? 0 : 0.0);
      for (const wx of [-0.012, 0, 0.012]) {
        tb(B.die, X.wire, [[cx_ + wx, cy_ - 0.0125 - 0.004, 0.0066], [cx_ + wx, cy_ - 0.0165 - 0.004, 0.01], [cx_ + wx, tgtE + (hi ? 0.0 : 0.0), 0.0078]].map((p, i) => i === 2 ? [p[0], tgtE + (hi ? 0.0 : 0.0), p[2]] : p), 0.0006, 10, 5);
        tb(B.die, X.wire, [[cx_ + wx, cy_ + 0.02, 0.0066], [cx_ + wx, cy_ + 0.0235, 0.0105], [cx_ + wx, tgtC, 0.0078]], 0.0006, 10, 5);
      }
    };
    for (let i = 0; i < 3; i++) { sub(-0.054 + i * 0.054, 0.028, true); sub(-0.054 + i * 0.054, -0.028, false); }
    for (const y of [0.0585, 0, -0.0585]) B.bus.add(M.copper, boxG(0.16, 0.008, 0.003, 0, y, 0.0078));
    for (const [tx, from] of [[-0.05, 0], [0.03, -0.0585], [0.07, 0.0585]]) {
      const y0 = Math.min(from, 0.035), y1 = Math.max(from, 0.035);
      B.bus.add(M.copper, boxG(0.02, y1 - y0, 0.003, tx, (y0 + y1) / 2, 0.0135)); B.bus.add(M.copper, boxG(0.02, 0.02, 0.006, tx, from, 0.0105)); B.bus.add(M.copper, boxG(0.02, 0.02, 0.006, tx, 0.035, 0.0105));
      B.bus.add(X.tin, boxG(0.026, 0.018, 0.026, tx, 0.035, 0.026)); B.bus.add(X.tin, boxG(0.026, 0.018, 0.012, tx, 0.035, 0.044)); B.bus.add(M.steelD, zcyl(0.005, 0.05, 0.053, tx, 0.035, 8));
    }
    const hw = [[0.083, 0, 0.004, 0.12], [-0.083, 0, 0.004, 0.12], [0, 0.058, 0.162, 0.004], [0, -0.058, 0.162, 0.004]];
    for (const [x, y, w, h] of hw) B.hou.add(X.housingT, boxG(w, h, 0.032, x, y, 0.02));
    B.hou.add(X.housingT, prismXY(rectP(-0.085, 0.085, -0.06, 0.06), [-0.05, 0.03, 0.07].map(x => rectP(x - 0.0145, x + 0.0145, 0.035 - 0.0105, 0.035 + 0.0105)), 0.036, 0.003));
    B.hou.add(X.white, boxG(0.06, 0.02, 0.0006, -0.025, -0.03, 0.0393)); B.hou.add(M.black, boxG(0.04, 0.014, 0.008, -0.06, 0.05, 0.043));
    for (const k of Object.keys(B)) B[k].build(mdL[k]);
    modD.position.set(0, 1.0, 1.9); modD.rotation.x = -Math.PI / 2; }

  /* ---------- half-bridge cut open, schematic in 3-D (step 9) ---------- */
  const hb = group(root); let hbPathA, hbPathB;
  { const b = new Bucket(), W = 0.13, Dp = 0.06;
    const cell = (x, yTop, ig) => {
      const lay = ig ? [[0.025, X.cuBase], [0.03, X.pp], [0.02, X.fs], [0.13, X.nd], [0.045, X.pb], [0.025, X.tin]] : [[0.025, X.cuBase], [0.03, X.nn], [0.13, X.nd], [0.045, X.pp], [0.025, X.tin]];
      let y = yTop; for (const [h, m] of lay) { b.add(m, boxG(W, h, Dp, x, y - h / 2, 0)); y -= h; }
      if (ig) { for (const gx of [-0.04, 0, 0.04]) b.add(M.carbon, boxG(0.01, 0.08, Dp + 0.004, x + gx, yTop - 0.215, 0)); for (const gx of [-0.04, 0, 0.04]) b.add(X.nn, boxG(0.022, 0.014, Dp + 0.002, x + gx + 0.0, yTop - 0.2, 0)); }
    };
    for (const [yT, sgn] of [[0.375, 1], [-0.1, -1]]) {
      cell(-0.12, yT, true); cell(0.12, yT, false);
      // conductors to the rails and to the output node
      for (const x of [-0.12, 0.12]) { cx(b, M.copper, 0.02, [x, yT, 0], [x, sgn > 0 ? 0.5 : 0.0, 0], 12); cx(b, M.copper, 0.02, [x, yT - 0.275, 0], [x, sgn > 0 ? 0.0 : -0.5, 0], 12); }
      // gate lead and driver
      const gy = yT - 0.2; tb(b, M.copper, [[-0.12 - 0.03, gy, 0.034], [-0.22, gy, 0.05], [-0.34, gy, 0.05]], 0.004, 8, 6);
      bx(b, M.pcb, 0.1, 0.07, 0.01, -0.4, gy, 0.05); bx(b, M.black, 0.04, 0.03, 0.014, -0.4, gy, 0.06);
    }
    cx(b, M.copper, 0.022, [-0.62, 0.5, 0], [0.32, 0.5, 0], 14); cx(b, M.copper, 0.022, [-0.62, -0.5, 0], [0.32, -0.5, 0], 14);
    cx(b, M.copper, 0.022, [-0.3, 0, 0], [1.0, 0, 0], 14);
    // DC-link capacitor
    b.add(M.capBlue, cylY(0.1, -0.22, 0.22, -0.55, 0, 28)); cx(b, M.copper, 0.015, [-0.55, 0.22, 0], [-0.55, 0.5, 0]); cx(b, M.copper, 0.015, [-0.55, -0.22, 0], [-0.55, -0.5, 0]);
    // output inductor (coil) of the LCL filter
    { const pts = []; for (let i = 0; i <= 60; i++) { const a = i / 60 * 6 * TAU; pts.push(V3(1.1 + i / 60 * 0.4, Math.sin(a) * 0.07, Math.cos(a) * 0.07)); } b.add(M.copper, tube(pts, 0.012, 120, 8)); cx(b, M.copper, 0.022, [1.0, 0, 0], [1.1, 0, 0.0], 14); cx(b, M.copper, 0.022, [1.5, 0, 0], [1.75, 0, 0], 14); }
    b.add(M.steelD, boxG(0.012, 1.3, 0.012, -0.78, 0, -0.1)); b.add(X.glass, boxG(2.6, 1.3, 0.004, 0.55, 0, -0.1));
    b.add(M.steelD, boxG(2.6, 0.012, 0.012, 0.55, 0.65, -0.1)); b.add(M.steelD, boxG(2.6, 0.012, 0.012, 0.55, -0.65, -0.1)); b.add(M.steelD, boxG(0.012, 1.3, 0.012, 1.85, 0, -0.1));
    b.build(hb);
    const gp = group(hb);
    const pa = [[-0.12, 0.5, 0.05], [-0.12, 0.0, 0.05], [1.75, 0, 0.05]], pbp = [[0.12, -0.5, 0.05], [0.12, 0.0, 0.05], [1.75, 0, 0.05]];
    hbPathA = pulses(pa, 16, 0.022, X.pOr); hbPathB = pulses(pbp, 16, 0.022, X.pBl);
    for (const p of [hbPathA, hbPathB]) { root.remove(p.im); hb.add(p.im); }
    hb.position.set(0.0, 1.1, 1.9); hb.scale.setScalar(1); }

  /* ---------- energy-flow arrows (summary) and grid-side P, Q arrows (live) ---------- */
  const flowG = group(root); let flows = [];
  { const defs = [[[-5.3, 2.8, 0.1], [-2.3, 2.8, 0.1], X.pOr], [[-2.1, 2.8, 0.1], [0.0, 2.8, 0.1], X.pGo], [[0.2, 2.8, 0.1], [3.4, 2.8, 0.1], X.pBl]], b = new Bucket();
    defs.forEach(([a, c2, m]) => { b.add(m, arrowG(V3(...a), V3(...c2), 0.045)); flows.push(pulses([a, c2], 7, 0.034, m)); });
    for (const x of [-2.7, 0.5]) for (const [m, dy] of [[X.pOr, 0]]) { }
    b.build(flowG); }
  const pq = { P: 1, Q: 0 };
  const pqG = group(root); pqG.position.set(XEND + 0.55, 1.1, -0.1);
  const pqP = new THREE.Mesh(new THREE.BufferGeometry(), X.pOr), pqQ = new THREE.Mesh(new THREE.BufferGeometry(), X.pBl);
  pqP.material = new THREE.MeshStandardMaterial({ color: 0xff9a3c, metalness: 0.2, roughness: 0.4, emissive: 0xff7a1c, emissiveIntensity: 0.5 });
  pqQ.material = new THREE.MeshStandardMaterial({ color: 0x5aa0ff, metalness: 0.2, roughness: 0.4, emissive: 0x2a70ff, emissiveIntensity: 0.5 });
  pqG.add(pqP, pqQ);
  const pqFl = [0, 1].map(() => { const im = new THREE.InstancedMesh(new THREE.SphereGeometry(0.03, 10, 8), X.pGo, 6); im.frustumCulled = false; pqG.add(im); return im; });
  const pqDir = [V3(1, 0, 0), V3(0, 1, 0)], pqLen = [1, 0.5];
  function rebuildPQ() {
    const lp = 0.3 + 1.6 * clamp(Math.abs(pq.P), 0, 1.3), lq = 0.2 + 1.3 * clamp(Math.abs(pq.Q), 0, 1.2);
    pqP.geometry.dispose(); pqQ.geometry.dispose();
    const sp = pq.P >= 0 ? 1 : -1, sq = pq.Q >= 0 ? 1 : -1;
    pqP.geometry = arrowG(V3(0, 0, 0), V3(sp * lp, 0, 0), 0.04);
    pqQ.visible = Math.abs(pq.Q) >= 0.005; pqQ.geometry = arrowG(V3(0, 0, 0), V3(0, sq * lq, 0), 0.04);
    pqQ.material.color.set(pq.Q >= 0 ? 0x5aa0ff : 0xd05a9a); pqQ.material.emissive.set(pq.Q >= 0 ? 0x2a70ff : 0xb02a78);
    pqDir[0] = V3(sp, 0, 0); pqLen[0] = lp; pqDir[1] = V3(0, sq, 0); pqLen[1] = Math.abs(pq.Q) < 0.005 ? 0 : lq;
  }
  rebuildPQ();
  const m4 = new THREE.Matrix4();
  function updatePQ(time) {
    [0, 1].forEach(i => { const im = pqFl[i], len = pqLen[i]; im.visible = len > 0;
      for (let k = 0; k < 6; k++) { const u = ((k / 6 + time * 0.35) % 1) * len; m4.makeTranslation(pqDir[i].x * u, pqDir[i].y * u, 0); im.setMatrixAt(k, m4); } im.instanceMatrix.needsUpdate = true;
      im.material.color?.set(i ? 0xffffff : 0xfff0cf); });
  }

  /* ---------- steps ---------- */
  const Sb = C.Smax, Vl = 690, Iac = Sb / (Math.sqrt(3) * Vl), Ec = 0.5 * C.Cdc * C.Vdc ** 2;
  const fres = Math.sqrt((C.Lf1 + C.Lf2) / (C.Lf1 * C.Lf2 * C.Cf)) / TAU, Rbr = (1.15 * C.Vdc) ** 2 / Sb, Ploss = Sb * 0.015;
  const fx = (v, d = 1) => v.toFixed(d).replace('.', ',');
  const steps = [
    { title: L('Dolap dizisi', 'Cabinet line-up'), meta: L(`${fx(Sb / 1e6)} MVA, ${Vl} V`, `${fx(Sb / 1e6, 1).replace(',', '.')} MVA, ${Vl} V`),
      text: L(`Tam ölçekli dönüştürücü, tipik olarak kule tabanında altı dolaplık bir sıra olarak durur: makine tarafı evirici, DA bara, kıyıcı, şebeke tarafı evirici, LCL filtre ve kontrol dolabı. Değişken frekanslı generatör gücünü ${Vl} V, 50 Hz şebeke gücüne çevirir; anma görünür gücü ${fx(Sb / 1e6)} MVA.`,
        `The full-scale converter stands, typically at the tower base, as a line-up of six cabinets: machine-side inverter, DC link, chopper, grid-side inverter, LCL filter and control cabinet. It turns variable-frequency generator power into ${Vl} V, 50 Hz grid power; the rated apparent power is ${(Sb / 1e6).toFixed(1)} MVA.`),
      cam: { tgt: [0, 1.15, 0.2], d: 13.5, az: 18, el: 14 } },
    { title: L('Kapılar açık', 'Doors open'), meta: L('örnek yerleşim', 'example layout'),
      text: L(`Kapılar açılınca her dolabın tek bir görevi okunur. Kablolar zemin kanalından girer: generatör kabloları sol uçta, şebeke kabloları sağ uçta. Dizi yaklaşık 6,6 m boyundadır (örnek yerleşim).`,
        `With the doors open each cabinet shows a single job. Cables enter through the floor trench: generator cables at the left end, grid cables at the right end. The line-up is about 6.6 m long (example layout).`),
      cam: { tgt: [0, 1.1, 0.6], d: 12.5, az: 6, el: 16 } },
    { title: L('Makine tarafı evirici', 'Machine-side inverter'), meta: L(`${C.fsw} Hz anahtarlama`, `${C.fsw} Hz switching`),
      text: L(`Üç faz kolunun her biri, sıvı soğutmalı bir soğutma plakasına vidalanmış dört paralel yarım köprü IGBT modülünden oluşur (1700 V sınıfı, tipik). Eviricidir ama generatör tarafında doğrultucu gibi çalışır: stator akımını döndürerek momenti ayarlar ve gücü DA baraya aktarır.`,
        `Each of the three phase legs is four parallel half-bridge IGBT modules screwed to a liquid-cooled cold plate (1700 V class, typical). On the generator side it works as a rectifier: it steers the stator current to set the torque and passes the power into the DC bus.`),
      cam: { tgt: [-2.6, 1.0, 0.6], d: 6.6, az: 28, el: 10 } },
    { title: L('DA bara kondansatörleri', 'DC-link capacitors'), meta: L(`${C.Vdc} V, ${C.Cdc * 1e3} mF`, `${C.Vdc} V, ${C.Cdc * 1e3} mF`),
      text: L(`Film kondansatör bankası iki eviricinin arasındaki tamponu oluşturur ve DA gerilimini ${C.Vdc} V'ta tutar; laminat bara kondansatörleri evirici kollarına düşük endüktansla bağlar. ½·C·V² = ${fx(Ec / 1e3)} kJ depolar; bu, anma gücünün yaklaşık ${fx(Ec / Sb * 1e3, 0)} ms'lik enerjisidir.`,
        `The film-capacitor bank is the buffer between the two inverters and holds the DC voltage at ${C.Vdc} V; a laminated busbar ties the capacitors to the inverter legs at low inductance. ½·C·V² = ${(Ec / 1e3).toFixed(1)} kJ is stored, about ${(Ec / Sb * 1e3).toFixed(0)} ms of rated power.`),
      cam: { tgt: [-1.5, 1.0, 0.7], d: 5.8, az: 28, el: 12 } },
    { title: L('Kıyıcı ve direnç', 'Brake chopper and resistor'), meta: L(`≈ ${fx(Rbr, 1)} Ω, örnek`, `≈ ${(Rbr).toFixed(1)} Ω, example`),
      text: L(`Şebeke gerilimi çöktüğünde şebeke tarafı eviricinin atabildiği güç düşer, DA baradaki fazla enerji gerilimi yükseltir. Kıyıcı IGBT, gerilim eşiği (örnek: anmanın %115'i) aşılınca direnç bankasını DA baraya bağlayıp fazlayı ısıya çevirir; örnek anma gücü için direnç ≈ ${fx(Rbr, 2)} Ω.`,
        `When the grid voltage dips, the grid-side inverter can export less power and the surplus pushes the DC voltage up. When it passes a threshold (example: 115 % of nominal) the chopper IGBT connects the resistor bank across the DC bus and turns the surplus into heat; for the example rating the resistor is about ${Rbr.toFixed(2)} Ω.`),
      cam: { tgt: [-0.5, 1.1, 0.7], d: 6.0, az: 26, el: 14 } },
    { title: L('Şebeke tarafı evirici', 'Grid-side inverter'), meta: L(`${fx(Iac / 1e3, 2)} kA`, `${(Iac / 1e3).toFixed(2)} kA`),
      text: L(`Yapı makine tarafıyla aynıdır, görevi farklıdır: DA gerilimini sabit tutar ve şebeke gerilimine göre döndürülmüş eksenlerde P ile Q akımlarını ayrı ayrı ayarlar. Anma görünür gücünde faz akımı ${fx(Iac / 1e3, 2)} kA'dır; sağdaki oklar anlık P ve Q'yu gösterir.`,
        `The hardware is the same as on the machine side; the job differs. It holds the DC voltage and, in axes rotated with the grid voltage, sets the P and Q currents independently. At rated apparent power the phase current is ${(Iac / 1e3).toFixed(2)} kA; the arrows on the right show the live P and Q.`),
      cam: { tgt: [0.6, 1.0, 0.6], d: 6.6, az: 28, el: 10 } },
    { title: L('LCL filtre', 'LCL filter'), meta: L(`${fx(fres / 1e3, 2)} kHz rezonans`, `${(fres / 1e3).toFixed(2)} kHz resonance`),
      text: L(`Eviricinin ${C.fsw} Hz anahtarlama dalgalanmasını şebekeden uzak tutar: evirici tarafı bobin ${C.Lf1 * 1e3} mH, ${C.Cf * 1e6} µF kondansatör ve şebeke tarafı bobin ${C.Lf2 * 1e3} mH (faz başına). Rezonans ${fx(fres / 1e3, 2)} kHz'tedir; seri dirençler onu sönümler.`,
        `It keeps the ${C.fsw} Hz switching ripple of the inverter out of the grid: converter-side inductor ${C.Lf1 * 1e3} mH, ${C.Cf * 1e6} µF capacitor and grid-side inductor ${C.Lf2 * 1e3} mH (per phase). The resonance sits at ${(fres / 1e3).toFixed(2)} kHz; series resistors damp it.`),
      cam: { tgt: [1.8, 0.9, 0.7], d: 6.4, az: 24, el: 14 } },
    { title: L('IGBT modülü', 'IGBT module'), meta: L('190 × 140 mm, tipik', '190 × 140 mm, typical'),
      text: L(`Modül bakır taban plakasından, ona lehimli seramik alttaşlardan (DBC), alttaş üstündeki IGBT ve diyot kalıplarından, alüminyum bağlantı tellerinden, güç ve kapı uçlarından oluşur. Seramik, kalıplardaki ısıyı soğutma plakasına iletirken elektriksel yalıtımı korur.`,
        `The module is a copper baseplate, ceramic substrates (DBC) soldered to it, the IGBT and diode dies on the substrates, aluminium bond wires, and the power and gate terminals. The ceramic carries the die heat to the cold plate while keeping the electrical insulation.`),
      cam: { tgt: [0, 1.12, 1.9], d: 0.85, az: 30, el: 34 } },
    { title: L('Tek yarım köprü', 'One half-bridge'), meta: L('akım yolları', 'current paths'),
      text: L(`Yarım köprü iki anahtardan ve her birine ters paralel bir diyottan oluşur. Üst IGBT iletimdeyken akım DA+'dan çıkışa akar; ikisi de kapalıyken yük akımı alt diyottan DA−'den sürer. Çıkış gerilimi, bu iki durum arasındaki 400 µs'lik (2,5 kHz) darbe genişlik oranıyla belirlenir.`,
        `A half-bridge is two switches, each with an anti-parallel diode. With the upper IGBT on, the current flows from DC+ to the output; when both are off, the load current continues through the lower diode from DC−. The output voltage follows the duty ratio of these two states over a 400 µs (2.5 kHz) period.`),
      cam: { tgt: [0.55, 1.05, 1.9], d: 4.6, az: 12, el: 8 } },
    { title: L('Soğutma', 'Cooling'), meta: L(`≈ ${fx(Ploss / 1e3, 0)} kW ısı`, `≈ ${(Ploss / 1e3).toFixed(0)} kW heat`),
      text: L(`Su-glikol karışımı, pompa ve plakalı eşanjör arasında dolaşır; besleme ve dönüş kolektörleri soğutma plakalarına paralel dağıtır. Plakadaki kanallar IGBT altındaki ısıyı taşır. Tipik %98,5 verimde bu yaklaşık ${fx(Ploss / 1e3, 0)} kW'tır; LCL bobinleri çatı fanlarıyla hava soğutmalıdır.`,
        `A water-glycol mixture circulates between a pump and a plate heat exchanger; supply and return manifolds feed the cold plates in parallel. Channels in the plate carry the heat from under the IGBTs. At a typical 98.5 % efficiency this is about ${(Ploss / 1e3).toFixed(0)} kW; the LCL inductors are air-cooled by the roof fans.`),
      cam: { tgt: [-2.5, 0.6, 0], d: 9.5, az: 20, el: 24 } },
    { title: L('Enerji akışı', 'Energy flow'), meta: L(`${fx(Sb / 1e6)} MVA`, `${(Sb / 1e6).toFixed(1)} MVA`),
      text: L(`Güç generatörden (anma ${GEN.fRated} Hz'e kadar değişken frekans) makine tarafı eviriciye, ${C.Vdc} V DA baraya, şebeke tarafı eviriciye ve LCL filtreden ${Vl} V, 50 Hz şebekeye akar. Şebeke tarafında P ve Q birbirinden bağımsız ayarlanır; sınır P² + Q² ≤ S_max².`,
        `Power flows from the generator (variable frequency, up to ${GEN.fRated} Hz at rating) through the machine-side inverter, the ${C.Vdc} V DC bus, the grid-side inverter and the LCL filter into the ${Vl} V, 50 Hz grid. On the grid side P and Q are set independently; the limit is P² + Q² ≤ S_max².`),
      cam: { tgt: [-0.1, 1.3, 0.2], d: 14.5, az: 14, el: 18 } }
  ];

  /* ---------- labels ---------- */
  const A_ = (id, x, y, z) => worldOf(asm[id].stack, x, y, z);
  const labels = [
    { at: [cab.ms.c, 2.3, 0.4], text: L('Makine tarafı evirici', 'Machine-side inverter'), k0: 0, k1: 1, dx: -60, dy: -50 },
    { at: [cab.dc.c, 2.3, 0.4], text: L('DA bara', 'DC link'), k0: 0, k1: 1, dx: -20, dy: -80 },
    { at: [cab.br.c, 2.3, 0.4], text: L('Kıyıcı + direnç', 'Chopper + resistor'), k0: 0, k1: 1, dx: 0, dy: -60 },
    { at: [cab.gs.c, 2.3, 0.4], text: L('Şebeke tarafı evirici', 'Grid-side inverter'), k0: 0, k1: 1, dx: 30, dy: -90 },
    { at: [cab.lcl.c, 2.3, 0.4], text: L('LCL filtre', 'LCL filter'), k0: 0, k1: 1, dx: 60, dy: -60 },
    { at: [cab.ctl.c, 2.3, 0.4], text: L('Kontrol ve yardımcı', 'Control and auxiliary'), k0: 0, k1: 1, dx: 90, dy: -40 },
    { at: [-5.2, -0.2, -0.2], text: L('Generatör kabloları', 'Generator cables'), k0: 1, k1: 1, dx: -50, dy: 40 },
    { at: [5.0, -0.2, -0.2], text: L('Şebeke kabloları', 'Grid cables'), k0: 1, k1: 1, dx: 50, dy: 40 },
    { at: [-2.7, 0.4, 0.2], text: L('Faz kolu (U V W)', 'Phase leg (U V W)'), k0: 2, k1: 2, dx: -80, dy: 50 },
    { at: A_('ms', -2.7 + 0.0, 1.0, -0.3), text: L('Paralel IGBT modülleri', 'Parallel IGBT modules'), k0: 2, k1: 2, dx: 90, dy: -50 },
    { at: A_('ms', -2.7, 1.55, -0.335), text: L('Sıvı soğutmalı plaka', 'Liquid cold plate'), k0: 2, k1: 2, dx: -90, dy: -50 },
    { at: A_('ms', -2.55, 1.5, -0.21), text: L('Laminat bara', 'Laminated busbar'), k0: 2, k1: 2, dx: 90, dy: -90 },
    { at: A_('dc', -1.6, 0.9, 0.3), text: L('Film kondansatörler', 'Film capacitors'), k0: 3, k1: 3, dx: 90, dy: 30 },
    { at: A_('dc', -1.6, 1.46, 0.0), text: L('Laminat bara levhası', 'Laminated bus sheet'), k0: 3, k1: 3, dx: -90, dy: -40 },
    { at: A_('dc', -1.9, 1.98, 0.2), text: L('DA sigortaları', 'DC fuses'), k0: 3, k1: 3, dx: -80, dy: -60 },
    { at: A_('br', -0.6, 0.55, -0.2), text: L('Kıyıcı IGBT ve diyot', 'Chopper IGBT, diode'), k0: 4, k1: 4, dx: -90, dy: 40 },
    { at: A_('br', -0.6, 1.55, 0.0), text: L('Direnç çubukları', 'Resistor rods'), k0: 4, k1: 4, dx: 90, dy: -40 },
    { at: A_('br', -0.2, 0.9, 0.0), text: L('Seramik yalıtkan', 'Ceramic insulators'), k0: 4, k1: 4, dx: 90, dy: 50 },
    { at: A_('gs', 0.5, 1.0, -0.3), text: L('Paralel IGBT modülleri', 'Parallel IGBT modules'), k0: 5, k1: 5, dx: 90, dy: -50 },
    { at: A_('gs', 0.12, 1.35, -0.335), text: L('Soğutma plakası', 'Cold plate'), k0: 5, k1: 5, dx: -90, dy: -40 },
    { at: A_('gs', 0.45, 1.5, -0.45 + 0.24), text: L('Optik kapı sinyali', 'Optical gate signal'), k0: 5, k1: 5, dx: -60, dy: -90 },
    { at: () => V3(pqG.position.x + pq.P * 0.9 + 0.2, pqG.position.y, pqG.position.z), text: () => `P = ${(pq.P * Sb / 1e6).toFixed(2)} MW`, k0: 5, k1: 6, dx: 40, dy: -30, value: true },
    { at: () => V3(pqG.position.x, pqG.position.y + pq.Q * 0.7 + 0.2, pqG.position.z), text: () => `Q = ${(pq.Q * Sb / 1e6).toFixed(2)} Mvar`, k0: 5, k1: 6, dx: 40, dy: -30, value: true },
    { at: A_('lcl', 1.45, 0.75, 0.0), text: L('Evirici tarafı bobin L1', 'Converter-side inductor L1'), k0: 6, k1: 6, dx: -90, dy: -40 },
    { at: A_('lcl', 2.15, 0.75, 0.0), text: L('Şebeke tarafı bobin L2', 'Grid-side inductor L2'), k0: 6, k1: 6, dx: 90, dy: -30 },
    { at: A_('lcl', 1.8, 1.25, -0.1), text: L('Süzgeç kondansatörü', 'Shunt capacitor'), k0: 6, k1: 6, dx: -80, dy: -50 },
    { at: A_('lcl', 1.8, 1.5, -0.1), text: L('Sönümleme direnci', 'Damping resistor'), k0: 6, k1: 6, dx: 90, dy: -60 },
    { at: A_('lcl', 2.16, 1.95, -0.2), text: L('Şebeke şalteri', 'Grid breaker'), k0: 6, k1: 6, dx: 90, dy: -80 },
    { at: () => V3(0, 1.1 + 0.0, 1.9 + 0.012), text: L('Taban plakası', 'Baseplate'), k0: 7, k1: 7, dx: -80, dy: 70 },
    { at: () => V3(-0.04, 1.0 + 0.04, 1.86), text: L('DBC seramik alttaş', 'DBC ceramic substrate'), k0: 7, k1: 7, dx: -90, dy: 20 },
    { at: () => V3(-0.01, 1.0 + 0.092, 1.88), text: L('IGBT ve diyot kalıpları', 'IGBT and diode dies'), k0: 7, k1: 7, dx: 90, dy: 10 },
    { at: () => V3(0.07, 1.0 + 0.14, 1.9 - 0.035), text: L('Güç uçları', 'Power terminals'), k0: 7, k1: 7, dx: 90, dy: -50 },
    { at: () => V3(-0.06, 1.0 + 0.16, 1.9 + 0.05), text: L('Kapı bağlantısı', 'Gate connector'), k0: 7, k1: 7, dx: -90, dy: -50 },
    { at: () => V3(-0.12, 1.1 + 0.2, 1.95), text: L('Üst IGBT', 'Upper IGBT'), k0: 8, k1: 8, dx: -80, dy: -40 },
    { at: () => V3(0.12, 1.1 - 0.25, 1.95), text: L('Alt diyot', 'Lower diode'), k0: 8, k1: 8, dx: 80, dy: 30 },
    { at: () => V3(-0.55, 1.1, 1.9), text: L('DA bara kondansatörü', 'DC-link capacitor'), k0: 8, k1: 8, dx: -80, dy: -40 },
    { at: () => V3(-0.4, 1.1 + 0.2, 1.95), text: L('Kapı sürücüsü', 'Gate driver'), k0: 8, k1: 8, dx: -90, dy: -90 },
    { at: () => V3(1.3, 1.1 + 0.07, 1.9), text: L('Çıkış bobini', 'Output inductor'), k0: 8, k1: 8, dx: 40, dy: -50 },
    { at: [-4.9, 0.3, 0.2], text: L('Pompa', 'Pump'), k0: 9, k1: 9, dx: -50, dy: -50 },
    { at: [-4.9, 0.4, -0.1], text: L('Plakalı eşanjör', 'Plate heat exchanger'), k0: 9, k1: 9, dx: -50, dy: -90 },
    { at: [-1.9, 0.2, -0.29], text: L('Besleme kolektörü', 'Supply manifold'), k0: 9, k1: 9, dx: 40, dy: 60 },
    { at: [-1.2, 0.28, -0.335], text: L('Dönüş kolektörü', 'Return manifold'), k0: 9, k1: 9, dx: 50, dy: 30 },
    { at: [-2.7, 1.1, -0.3225], text: L('Plakadaki kanallar', 'Channels in the plate'), k0: 9, k1: 9, dx: 60, dy: -70 },
    { at: [-3.8, 2.8, 0.1], text: L('Generatör AC, değişken f', 'Generator AC, variable f'), k0: 10, k1: 10, dx: -40, dy: -40 },
    { at: [-1.0, 2.8, 0.1], text: L(`DA ${C.Vdc} V`, `DC ${C.Vdc} V`), k0: 10, k1: 10, dx: 0, dy: -50 },
    { at: [1.7, 2.8, 0.1], text: L(`Şebeke ${Vl} V, 50 Hz`, `Grid ${Vl} V, 50 Hz`), k0: 10, k1: 10, dx: 40, dy: -50 },
    { at: () => V3(pqG.position.x + pq.P * 0.9 + 0.2, pqG.position.y, pqG.position.z), text: () => `P = ${(pq.P * Sb / 1e6).toFixed(2)} MW`, k0: 10, k1: 10, dx: 40, dy: 30, value: true },
    { at: () => V3(pqG.position.x, pqG.position.y + pq.Q * 0.7 + 0.2, pqG.position.z), text: () => `Q = ${(pq.Q * Sb / 1e6).toFixed(2)} Mvar`, k0: 10, k1: 10, dx: 40, dy: -30, value: true }
  ];

  /* ---------- pose ---------- */
  const BASE = [1, 1, 0.12, 0.12, 0.12, 0.12, 0.12, 0, 0, 0.12, 1], COOL = [1, 1, 0.12, 0.12, 0.12, 0.12, 0.12, 0, 0, 1, 1], ELEC = [1, 1, 0.12, 0.12, 0.12, 0.12, 0.12, 0, 0, 0, 1];
  const DOOR = [1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0], SHELL = [1, 1, 0.08, 0.08, 0.08, 0.08, 0.08, 0, 0, 0, 0.08];
  const bump = (s, k) => sstep(0, 1, P(s, k)) * (1 - sstep(0, 1, P(s, k + 1)));
  function apply(s, time) {
    const sd = s;
    const base = knots(BASE, sd), cool = knots(COOL, sd), elec = knots(ELEC, sd);
    for (const id of ids) {
      const a = asm[id], f = bump(sd, a.k);
      a.stack.position.z = 0.9 * f;
      for (const g of a.plain) fade(g, Math.max(base, f)); for (const g of a.cool) fade(g, Math.max(cool, f)); for (const g of a.elec) fade(g, Math.max(elec, f));
    }
    fade(gFrame, base); fade(gShell, knots(SHELL, sd)); fade(gCool, cool);
    fade(gSkid, sstep(8.3, 9, sd) * (1 - sstep(9.1, 9.8, sd))); gChan.visible = sd > 8.7 && sd < 9.6;
    const dOpen = sstep(0, 1, P(sd, 1)) * (105 * Math.PI / 180);
    ids.forEach(id => { doors[id].rotation.y = -dOpen; fade(doors[id], knots(DOOR, sd)); });
    // module detail
    const e8 = sstep(0, 1, P(sd, 7)), v8 = sstep(6.3, 7, sd) * (1 - sstep(7.2, 7.9, sd));
    modD.visible = v8 > 0.003; fade(modD, v8);
    mdL.base.position.z = 0; mdL.dbc.position.z = 0.02 * e8; mdL.die.position.z = 0.042 * e8; mdL.bus.position.z = 0.07 * e8; mdL.hou.position.z = 0.13 * e8;
    const v9 = sstep(7.3, 8, sd) * (1 - sstep(8.2, 8.9, sd)); fade(hb, v9);
    // half-bridge: the PWM state alternates between the IGBT path and the diode path
    const ph = (time * 0.5) % 1, up = ph < 0.55;
    hbPathA.update(time, 0.5, up ? 1 : 0.0001); hbPathB.update(time, 0.5, up ? 0.0001 : 1);
    // flows
    const fv = sstep(9.3, 10, sd); flowG.visible = fv > 0.003; fade(flowG, fv);
    flows.forEach(f => { f.im.visible = fv > 0.5; f.update(time, 0.7); });
    // grid output arrows
    const vq = knots([0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 1], sd); fade(pqG, vq); updatePQ(time);
    resistIM.material.emissiveIntensity = (0.4 + 0.6 * Math.abs(Math.sin(time * 2.2))) * bump(sd, asm.br.k);
  }

  const live = (s, time) => {
    const S = Math.hypot(pq.P, pq.Q), cph = S > 1e-6 ? Math.abs(pq.P) / S : 1, I = S * Iac;
    const out = [];
    if (s < 5.5) out.push({ k: L('DA gerilimi', 'DC voltage'), v: `${C.Vdc} V` });
    out.push({ k: L('P', 'P'), v: `${(pq.P * Sb / 1e6).toFixed(2)} MW` }, { k: L('Q', 'Q'), v: `${(pq.Q * Sb / 1e6).toFixed(2)} Mvar` },
      { k: L('S', 'S'), v: `${(S * Sb / 1e6).toFixed(2)} MVA${S > 1.001 ? ' > S_max' : ''}` }, { k: L('cos φ', 'cos φ'), v: `${cph.toFixed(3)}` }, { k: L('I', 'I'), v: `${(I / 1e3).toFixed(2)} kA` });
    return out;
  };

  return {
    title: L('T6: Tam ölçekli sırt sırta dönüştürücü', 'T6: Full-scale back-to-back converter'), unit: 1, root, steps, labels, apply, live,
    animated: s => s > 2.5,
    setParams(p) {
      const q = p && p['pq-point'] ? p['pq-point'] : p || {};
      if (typeof q.P === 'number' && isFinite(q.P)) pq.P = q.P; if (typeof q.Q === 'number' && isFinite(q.Q)) pq.Q = q.Q;
      rebuildPQ();
    }
  };
}

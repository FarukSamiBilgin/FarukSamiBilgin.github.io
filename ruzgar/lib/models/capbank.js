// T8 — switched shunt capacitor bank (34.5 kV, three stages) and SVC (TSC + TCR + filter).
// All ratings are typical / example values; derived numbers are computed below.
export default function build(K, opts) {
  const { THREE, M, group, mesh, Bucket, boxG, rbox, cylY, coneY, cylAx, lathe, ringY, tube, sstep, P, L, worldOf, fade, V3, TAU, lerp, clamp } = K;
  const root = group();

  /* ---------- numbers ---------- */
  const f0 = 50, w = TAU * f0, V = 34500;
  const unitKvar = 200, perPhase = 12, Qst = 3 * perPhase * unitKvar * 1e3;            // 7.2 Mvar per stage
  const Cph = Qst / (V * V * w), Xc = V * V / Qst, p7 = 0.07, Xl = p7 * Xc, Lph = Xl / w;
  const fres = f0 / Math.sqrt(p7), Qdel = Qst / (1 - p7);
  const Qtcr = 20e6, XLd = 3 * V * V / Qtcr, LLd = XLd / w, Ileg = V / XLd;               // delta legs
  const Qtsc = 7.5e6, Ctsc = Qtsc / (V * V * w), Qfil = 5e6, hF = 4.7;
  const XcF = (V * V / Qfil) / (1 - 1 / (hF * hF)), XlF = XcF / (hF * hF), LF = XlF / w, CF = 1 / (w * XcF);
  const nSer = 16, Vpk = V * Math.SQRT2, Vdev = Vpk / nSer;
  const T = (x, d = 1) => x.toFixed(d).replace('.', ','), E = (x, d = 1) => x.toFixed(d);
  const tcrQ = a => { const sg = 2 * (Math.PI - a); return Qtcr * (sg - Math.sin(sg)) / Math.PI; };   // a: firing angle (rad) 90..180°
  const Rad = d => d * Math.PI / 180;

  /* ---------- geometry helpers ---------- */
  const shed = (r, h, n, R = 1.6, seg = 10) => {
    const p = [[0, 0], [r * 1.25, 0]];
    for (let i = 0; i < n; i++) { const y = h * (i + 0.5) / n, d = h / n; p.push([r, y - d * 0.45], [r * R, y - d * 0.32], [r * R * 0.96, y - d * 0.1], [r, y + d * 0.05]); }
    p.push([r, h], [r * 1.25, h], [0, h]); return lathe(p, seg);
  };
  const dummy = new THREE.Object3D();
  function inst(geo, mat, pts, parent) {
    const im = new THREE.InstancedMesh(geo, mat, pts.length); im.castShadow = true; im.receiveShadow = true;
    pts.forEach((q, i) => { dummy.position.set(q[0], q[1], q[2]); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); });
    im.instanceMatrix.needsUpdate = true; parent.add(im); return im;
  }
  const bushG = shed(0.022, 0.17, 2, 1.7, 8).rotateX(Math.PI / 2);                       // along +z
  const capG = cylAx(0.03, V3(0, 0, 0.165), V3(0, 0, 0.2), 12);
  const canG = (() => { const b = new Bucket(); b.add(M.steel, rbox(0.5, 0.3, 0.62, 0.02)); return b.map.get(M.steel)[0]; })();
  const fuseGeo = (() => {
    const A = V3(0, 0, 0), B = V3(0, 0.30, 0.15), a = new THREE.CylinderGeometry(0.017, 0.017, 1, 10);
    const m = K.merge([cylAx(0.017, A.clone().lerp(B, 0.12), A.clone().lerp(B, 0.88), 10), cylAx(0.024, A, A.clone().lerp(B, 0.12), 10), cylAx(0.024, A.clone().lerp(B, 0.88), B, 10),
      boxG(0.012, 0.012, 0.07, 0, 0.05, 0.01)]); a.dispose(); return m;
  })();

  /* ---------- parts ---------- */
  const fuseGroups = [], wraps = [], tcrBands = [];
  const glowFib = new THREE.MeshBasicMaterial({ color: 0x44ff9a });
  const bandMat = new THREE.MeshBasicMaterial({ color: 0x2a2a2a });
  const fenceMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, metalness: 0.5, roughness: 0.6, transparent: true, opacity: 0.16, side: THREE.DoubleSide });

  /** capacitor rack: nT tiers x nC cans, bushings toward +z. Returns {g, fuses, w, top} */
  function capRack(parent, x, z, nT, nC, { pitch = 0.6, fuses = true } = {}) {
    const g = group(parent); g.position.set(x, 0, z);
    const wd = nC * pitch + 0.1, hw = wd / 2, y0 = 0.9, tp = 0.52, top = y0 + nT * tp + 0.1;
    const b = new Bucket();
    for (const sx of [-1, 1]) for (const zz of [-0.4, 0.3]) {
      b.add(M.galv, boxG(0.07, top - y0 + 0.1, 0.07, sx * hw, (top + y0 - 0.1) / 2, zz));
    }
    for (const sx of [-1, 1]) { b.add(M.porcelain, shed(0.06, 0.85, 4, 1.7).translate(sx * hw, 0.04, -0.05)); b.add(M.concrete, boxG(0.34, 0.06, 0.34, sx * hw, 0.03, -0.05)); b.add(M.steelD, boxG(0.22, 0.04, 0.5, sx * hw, y0 - 0.06, -0.05)); }
    for (let k = 0; k <= nT; k++) {
      const y = y0 + k * tp - 0.02;
      for (const zz of [-0.4, 0.3]) b.add(M.galv, boxG(wd, 0.05, 0.05, 0, y, zz));
      if (k < nT) b.add(M.galv, boxG(wd - 0.1, 0.02, 0.62, 0, y - 0.03 + 0.01, -0.06));
    }
    b.add(M.galv, cylAx(0.014, V3(-hw, y0, -0.4), V3(hw, top - 0.1, -0.4), 6)); b.add(M.galv, cylAx(0.014, V3(hw, y0, -0.4), V3(-hw, top - 0.1, -0.4), 6));
    b.build(g);
    const cans = [], bush = [], caps = [], fu = [];
    const fg = group(g); fuseGroups.push(fg); const fb = new Bucket();
    for (let k = 0; k < nT; k++) for (let c = 0; c < nC; c++) {
      const cx = (c - (nC - 1) / 2) * pitch, cy = y0 + k * tp + 0.17 + 0.0;
      cans.push([cx, cy, -0.12]);
      for (const sx of [-1, 1]) { bush.push([cx + sx * 0.15, cy + 0.02, 0.19]); caps.push([cx + sx * 0.15, cy + 0.02, 0.19]); }
      if (fuses) { fu.push([cx - 0.15, cy + 0.02, 0.19 + 0.2]); }
      if (c < nC - 1) fb.add(M.copper, cylAx(0.008, V3(cx + 0.15, cy + 0.02, 0.4), V3(cx + pitch - 0.15, cy + 0.02, 0.4), 6));
    }
    inst(canG, M.steel, cans, g); inst(bushG, M.porcelain, bush, g); inst(capG, M.alu, caps, g);
    if (fuses) {
      inst(fuseGeo, M.polymer, fu, fg);
      for (let k = 0; k < nT; k++) { const cy = y0 + k * tp + 0.17 + 0.02 + 0.30; fb.add(M.alu, cylAx(0.012, V3(-hw + 0.1, cy, 0.4 + 0.15), V3(hw - 0.1, cy, 0.4 + 0.15), 8)); }
      fb.build(fg);
    } else fb.build(g);
    return { g, fuses: fg, w: wd, top };
  }

  /** air-core reactor: radius r (outer), height h; concentric aluminium layers, spacers, spider arms, wrap */
  function airReactor(parent, x, z, r, h, { layers = 3, y0 = 0.7, tcr = false, turns = 14 } = {}) {
    const g = group(parent); g.position.set(x, 0, z);
    const b = new Bucket(), t = r * 0.055;
    for (let i = 0; i < layers; i++) {
      const rr = r * (0.66 + 0.1 * i), ya0 = y0 + 0.1, tp = (h - 0.2) / turns;
      for (let j = 0; j < turns; j++) b.add(M.alu, lathe([[rr - t, ya0 + j * tp], [rr, ya0 + j * tp], [rr, ya0 + (j + 0.72) * tp], [rr - t, ya0 + (j + 0.72) * tp], [rr - t, ya0 + j * tp]], 12));
      if (i < layers - 1) for (let j = 0; j < 16; j++) { const a = j / 16 * TAU, rm = rr + r * 0.05; b.add(M.glass, boxG(r * 0.045, h - 0.2, r * 0.03, rm * Math.cos(a), y0 + h / 2, rm * Math.sin(a)).rotateY(0)); }
    }
    for (const yy of [y0, y0 + h - 0.06]) b.add(M.alu, ringY(r * 0.1, r * 0.2, yy, yy + 0.07));
    for (const yy of [y0, y0 + h - 0.06]) for (let j = 0; j < 6; j++) { const a = j / 6 * TAU; b.add(M.alu, cylAx(0.035, V3(0, yy + 0.03, 0), V3(r * 0.98 * Math.cos(a), yy + 0.03, r * 0.98 * Math.sin(a)), 6)); }
    for (let j = 0; j < 4; j++) { const a = j / 4 * TAU + Math.PI / 4, rr = r * 0.8; b.add(M.porcelain, shed(0.05, y0 - 0.02, 3, 1.7).translate(rr * Math.cos(a), 0, rr * Math.sin(a))); b.add(M.concrete, boxG(0.3, 0.05, 0.3, rr * Math.cos(a), 0.02, rr * Math.sin(a))); }
    b.add(M.alu, boxG(0.22, 0.28, 0.02, r * 0.5, y0 + h + 0.12, 0)); b.add(M.alu, boxG(0.22, 0.28, 0.02, -r * 0.5, y0 - 0.0 - 0.0, 0).translate(0, 0.14, 0));
    b.build(g);
    const wb = new Bucket(); wb.add(M.glass, ringY(r * 0.97, r, y0 + 0.02, y0 + h - 0.02, 0, TAU, 40)); wb.add(M.glass, ringY(r * 0.98, r * 1.0, y0 + 0.02, y0 + h - 0.02, 0, TAU, 8));
    const wg = group(g); wb.build(wg); wraps.push(wg);
    if (tcr) {
      const bm = mesh(ringY(r * 1.0, r * 1.02, y0 + h * 0.46, y0 + h * 0.54, 0, TAU, 40), bandMat, g, false); tcrBands.push(bm);
    }
    return { g, top: y0 + h + 0.3 };
  }

  /** vacuum breaker: three poles on a frame; sheath fades to show the interrupter */
  const sheaths = [];
  function vacBreaker(parent, x, z, pitch = 0.9) {
    const g = group(parent); g.position.set(x, 0, z);
    const b = new Bucket();
    b.add(M.galv, boxG(2.2 * pitch + 0.8, 0.06, 0.8, 0, 1.1, 0));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { b.add(M.galv, boxG(0.08, 1.1, 0.08, sx * (pitch + 0.3), 0.55, sz * 0.32)); b.add(M.concrete, boxG(0.3, 0.06, 0.3, sx * (pitch + 0.3), 0.03, sz * 0.32)); }
    b.add(M.galv, cylAx(0.02, V3(-pitch - 0.3, 0.1, 0.32), V3(pitch + 0.3, 1.05, 0.32), 6));
    b.add(M.paint2, rbox(2.2 * pitch + 0.4, 0.46, 0.56, 0.03, 0, 1.38, 0)); b.add(M.steelD, boxG(0.5, 0.3, 0.02, 0, 1.38, 0.29)); b.add(M.glowRed, boxG(0.05, 0.03, 0.01, 0.12, 1.42, 0.3));
    for (let i = -1; i <= 1; i++) {
      const px = i * pitch;
      b.add(M.polymer, shed(0.035, 0.28, 2, 1.5).translate(px, 1.61, 0));        // push-rod insulator
      b.add(M.steel, cylY(0.012, 1.85, 2.55, px, 0, 8));                          // moving rod (inside, visible when sheath fades)
      b.add(M.glass, cylY(0.055, 1.95, 2.4, px, 0, 20));                          // vacuum interrupter ceramic
      b.add(M.steelR, cylY(0.06, 2.4, 2.44, px, 0, 20)); b.add(M.steelR, cylY(0.06, 1.91, 1.95, px, 0, 20));
      b.add(M.copper, cylY(0.03, 2.15, 2.2, px, 0, 14)); b.add(M.copper, cylY(0.03, 2.2, 2.25, px, 0, 14).translate(0, 0.012, 0));
      b.add(M.alu, cylY(0.08, 2.2, 2.205, px, 0, 14));
      for (let k = 0; k < 6; k++) b.add(M.steelR, cylY(0.052, 1.97 + k * 0.012, 1.975 + k * 0.012, px, 0, 14));   // bellows
      b.add(M.alu, boxG(0.12, 0.04, 0.08, px, 2.6, 0).translate(0, 0.0, 0)); b.add(M.alu, boxG(0.12, 0.04, 0.08, px, 1.85, 0.07));
      b.add(M.steel, cylY(0.07, 1.84, 1.9, px, 0, 14));
    }
    b.build(g);
    const sb = new Bucket(); for (let i = -1; i <= 1; i++) sb.add(M.polymer, shed(0.09, 0.78, 6, 1.35).translate(i * pitch, 1.86, 0));
    const sg = group(g); sb.build(sg); sheaths.push(sg);
    return g;
  }

  /** one phase of a thyristor valve: two anti-parallel columns of n thyristors in series */
  function valveTower(parent, x, z, n = nSer) {
    const g = group(parent); g.position.set(x, 0, z);
    const b = new Bucket(), fib = [], cx = [-0.27, 0.27], h0 = 0.62, pitch = 0.078, ytop = h0 + 0.06 + n * pitch + 0.03;
    b.add(M.steelD, boxG(0.95, 0.06, 0.5, 0, h0 - 0.05, 0)); b.add(M.steelD, boxG(0.95, 0.06, 0.5, 0, ytop + 0.03, 0));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { b.add(M.porcelain, shed(0.045, h0 - 0.08, 4, 1.7).translate(sx * 0.4, 0, sz * 0.18)); b.add(M.concrete, boxG(0.24, 0.03, 0.24, sx * 0.4, 0.015, sz * 0.18)); }
    cx.forEach((c, ci) => {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.add(M.glass, cylY(0.011, h0 - 0.02, ytop, c + sx * 0.145, sz * 0.145, 8));
      b.add(M.steelD, boxG(0.34, 0.03, 0.34, c, h0 - 0.0, 0)); b.add(M.steel, cylY(0.05, h0 + 0.015, h0 + 0.05, c, 0, 14));
      b.add(M.steelD, boxG(0.34, 0.03, 0.34, c, ytop - 0.04, 0)); b.add(M.steel, cylY(0.05, ytop - 0.09, ytop - 0.055, c, 0, 14));
      b.add(M.rubber, cylY(0.013, h0, ytop - 0.06, c + 0.16, -0.08, 8)); b.add(M.epoxy, boxG(0.01, n * pitch + 0.08, 0.17, c - 0.2, h0 + 0.04 + n * pitch / 2, 0.01));
      for (let i = 0; i < n; i++) {
        const y = h0 + 0.075 + i * pitch;
        b.add(M.alu, boxG(0.25, 0.03, 0.25, c, y, 0));
        b.add(M.paint2, cylY(0.057, y + 0.015, y + 0.04, c, 0, 12)); b.add(M.copper, cylY(0.046, y + 0.04, y + 0.046, c, 0, 10));
        b.add(M.rubber, cylAx(0.006, V3(c + 0.125, y, -0.08), V3(c + 0.16, y, -0.08), 6));
        b.add(M.insul, cylAx(0.012, V3(c - 0.19, y + 0.01, -0.05), V3(c - 0.19, y + 0.01, 0.07), 8));
        b.add(M.capBlue, boxG(0.03, 0.04, 0.05, c - 0.2, y + 0.032, 0.04));
        b.add(M.copper, cylAx(0.003, V3(c - 0.19, y + 0.01, 0.0), V3(c - 0.06, y + 0.04, 0.0), 4));
        fib.push(cylAx(0.0035, V3(c - 0.057, y + 0.03, 0), V3(c - 0.215, y + 0.03, 0.095), 5));
      }
      fib.push(cylY(0.005, h0 - 0.2, ytop - 0.1, c - 0.215, 0.095, 6));
      b.add(M.copper, boxG(0.18, 0.03, 0.07, c, ytop + 0.0, 0)); b.add(M.copper, boxG(0.18, 0.03, 0.07, c, h0 - 0.02, 0));
    });
    b.add(M.copper, boxG(0.58, 0.04, 0.07, 0, ytop + 0.07, 0)); b.add(M.copper, boxG(0.58, 0.04, 0.07, 0, h0 - 0.1, 0));
    b.add(M.alu, new THREE.TorusGeometry(0.42, 0.012, 8, 36).rotateX(Math.PI / 2).translate(0, ytop + 0.14, 0));
    b.add(M.alu, cylY(0.025, ytop + 0.07, ytop + 0.2, 0, 0, 10)); b.add(M.alu, cylY(0.025, 0.55, h0 - 0.1, 0, 0, 10));
    b.build(g);
    mesh(K.merge(fib), glowFib, g, false);
    return { g, top: ytop + 0.2 };
  }

  /* ---------- scene: ground ---------- */
  const ground = group(root);
  mesh(new THREE.BoxGeometry(220, 0.1, 80).translate(36, -0.05, -2), M.ground, ground, false);
  const gravelBank = mesh(new THREE.BoxGeometry(37, 0.06, 17).translate(0, 0.03, -0.5), M.concrete, ground, false);
  const gravelSvc = mesh(new THREE.BoxGeometry(41, 0.06, 26).translate(48 + 4.5, 0.03, -2), M.concrete, ground, false);
  function fence(parent, x0, x1, z0, z1, gate) {
    const b = new Bucket(), g = group(parent);
    const seg = (a, c, gt) => { const n = Math.max(1, Math.round(a.distanceTo(c) / 2.5));
      for (let i = 0; i <= n; i++) { const q = a.clone().lerp(c, i / n); b.add(M.galv, cylY(0.03, 0, 2.3, q.x, q.z, 6)); }
      b.add(M.galv, cylAx(0.014, V3(a.x, 2.25, a.z), V3(c.x, 2.25, c.z), 5)); b.add(M.galv, cylAx(0.012, V3(a.x, 0.1, a.z), V3(c.x, 0.1, c.z), 5)); b.add(M.galv, cylAx(0.01, V3(a.x, 2.35, a.z), V3(c.x, 2.35, c.z), 4));
      const m = new THREE.Mesh(new THREE.PlaneGeometry(a.distanceTo(c), 2.1), fenceMat); m.position.set((a.x + c.x) / 2, 1.2, (a.z + c.z) / 2); m.rotation.y = -Math.atan2(c.z - a.z, c.x - a.x); g.add(m); };
    seg(V3(x0, 0, z0), V3(x1, 0, z0)); seg(V3(x1, 0, z0), V3(x1, 0, z1)); seg(V3(x1, 0, z1), V3(x0, 0, z1)); seg(V3(x0, 0, z1), V3(x0, 0, z0));
    b.add(M.red, boxG(0.5, 0.35, 0.02, gate, 1.6, z1 + 0.04));
    b.build(g, { cast: false }); return g;
  }
  const bankFence = fence(ground, -18, 18, -8.5, 8.0, 0);

  /* ---------- bank: three stages ---------- */
  const bank = group(root);
  const stageX = [-11, 0, 11], phX = [-3.4, 0, 3.4], zRack = 3.2, zReact = -0.4, zBrk = -4.0;
  const racks = [], reactG = [], brkG = [], busB = new Bucket();
  const heroSlot = { x: 0, k: 1, c: 1 };
  stageX.forEach((X, si) => phX.forEach((px, pi) => {
    const r = capRack(bank, X + px, zRack, 3, 4); racks.push(r);
  }));
  // hero can: take the slot out of the middle rack of stage 2 by overwriting its instance with a hidden scale
  const midRack = racks[4];
  const hero = group(bank);
  const heroPos = V3(0 + (heroSlot.c - 1.5) * 0.6, 0.9 + heroSlot.k * 0.52 + 0.17, zRack - 0.12);
  midRack.g.children.forEach(o => { if (o.isInstancedMesh && o.count === 12) { const m = new THREE.Matrix4(); const zero = new THREE.Matrix4().makeScale(0, 0, 0); const idx = heroSlot.k * 4 + heroSlot.c; if (o.geometry === canG) { o.setMatrixAt(idx, zero); o.instanceMatrix.needsUpdate = true; } } });
  midRack.g.children.forEach(o => { if (o.isInstancedMesh && o.count === 24) { const zero = new THREE.Matrix4().makeScale(0, 0, 0); const idx = (heroSlot.k * 4 + heroSlot.c) * 2; if (o.geometry === bushG || o.geometry === capG) { o.setMatrixAt(idx, zero); o.setMatrixAt(idx + 1, zero); o.instanceMatrix.needsUpdate = true; } } });
  hero.position.copy(heroPos).add(V3(0, 0, 0));
  hero.position.x = 0 + (heroSlot.c - 1.5) * 0.6 + phX[1] + stageX[1];
  const heroShell = group(hero), heroIn = group(hero);
  {
    const sb = new Bucket();
    sb.add(M.steel, boxG(0.5, 0.012, 0.62, 0, 0.144, 0)); sb.add(M.steel, boxG(0.5, 0.012, 0.62, 0, -0.144, 0));
    sb.add(M.steel, boxG(0.012, 0.3, 0.62, 0.244, 0, 0)); sb.add(M.steel, boxG(0.012, 0.3, 0.62, -0.244, 0, 0));
    sb.add(M.steel, boxG(0.5, 0.3, 0.012, 0, 0, -0.304)); sb.add(M.steel, boxG(0.5, 0.3, 0.012, 0, 0, 0.304));
    sb.build(heroShell);
    const ib = new Bucket();
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const cx = sx * 0.105, cz = sz * 0.13;
      for (let i = 0; i < 14; i++) { ib.add(i % 2 ? M.alu : M.insul, boxG(0.18, 0.0085, 0.2, cx, -0.12 + i * 0.0085 * 2 + (i % 2) * 0.0, cz)); }
      ib.add(M.copper, boxG(0.18, 0.003, 0.05, cx, 0.0, cz + 0.1));
    }
    ib.add(M.copper, boxG(0.22, 0.012, 0.03, 0, 0.0, 0.0)); ib.add(M.copper, boxG(0.02, 0.2, 0.03, 0.0, 0.0, 0.14));
    ib.add(M.insul, cylAx(0.012, V3(-0.2, -0.13, -0.26), V3(0.2, -0.13, -0.26), 8)); ib.add(M.black, boxG(0.04, 0.03, 0.04, 0, -0.1, -0.25));
    for (const sx of [-1, 1]) { ib.add(M.copper, cylAx(0.005, V3(sx * 0.15, 0.02, 0.19), V3(sx * 0.105, 0.1, 0.13), 6)); ib.add(M.porcelain, shed(0.022, 0.17, 3, 1.7).rotateX(Math.PI / 2).translate(sx * 0.15, 0.02, 0.19)); ib.add(M.alu, cylAx(0.03, V3(sx * 0.15, 0.02, 0.355), V3(sx * 0.15, 0.02, 0.39), 12)); }
    ib.build(heroIn);
  }
  const heroOil = mesh(boxG(0.46, 0.27, 0.58), M.oil, hero, false);
  const heroPorc = group(hero);
  hero.userData.base = hero.position.clone();
  // fuse tube for hero is part of the rack's fuse instances (slot kept); hero keeps own bushings via heroIn

  // reactors, breakers, wiring per stage
  const wire = new Bucket(), wire2 = new Bucket(), wireG1 = group(bank), wireG2 = group(bank);
  stageX.forEach((X, si) => {
    const rg = group(bank), bg = group(bank); reactG.push(rg); brkG.push(bg);
    phX.forEach((px, pi) => {
      const r = airReactor(rg, X + px, zReact, 0.55, 1.45, { y0: 0.7 });
      const rk = racks[si * 3 + pi];
      wire.add(M.alu, tube([V3(X + px - 0.28, 2.15 + 0.3, zReact + 0.0), V3(X + px - 0.3, 2.8, 1.0), V3(X + px - 1.0, 3.0, 2.6), V3(X + px - 1.1, 2.62 + 0.1, zRack + 0.55)], 0.016, 20, 6));
      wire2.add(M.alu, tube([V3(X + px + 0.28, 0.98, zReact), V3(X + px + 0.3, 0.7, -1.4), V3(X + pi * 0.9 - 0.9 + 0.0, 2.3, zBrk + 0.0)].map((q, i) => i == 2 ? V3(X + (pi - 1) * 0.9, 2.65, zBrk + 0.0) : q), 0.016, 20, 6));
      wire2.add(M.alu, tube([V3(X + (pi - 1) * 0.9, 2.65, zBrk), V3(X + (pi - 1) * 0.9, 4.2, zBrk - 0.5), V3(X + (pi - 1) * 0.9, 5.5, -6)], 0.016, 20, 6));
    });
    vacBreaker(bg, X, zBrk);
  });
  // main bus on post insulators, fed by the incoming cable
  const bus = new Bucket();
  bus.add(M.alu, cylAx(0.05, V3(-16.5, 5.5, -6), V3(16.5, 5.5, -6), 14));
  for (const bx of [-16, -8, 0, 8, 16]) { bus.add(M.galv, boxG(0.16, 3.0, 0.16, bx, 3.9, -6.2)); bus.add(M.porcelain, shed(0.07, 0.95, 5, 1.7).translate(bx, 4.45, -6)); bus.add(M.steelD, boxG(0.3, 0.04, 0.3, bx, 4.4, -6)); bus.add(M.concrete, boxG(0.5, 0.2, 0.5, bx, 0.1, -6.2)); }
  // incoming cable termination (left)
  bus.add(M.alu, cylAx(0.05, V3(-16.5, 5.5, -6), V3(-19.5, 5.5, -6), 14));
  bus.add(M.galv, boxG(0.16, 3.2, 0.16, -19.5, 1.6, -6)); bus.add(M.polymer, shed(0.06, 0.8, 4, 1.7).translate(-19.5, 4.2, -6)); bus.add(M.alu, cylAx(0.04, V3(-19.5, 5.0, -6), V3(-19.5, 5.5, -6), 10));
  bus.add(M.rubber, tube([V3(-19.5, 2.0, -6), V3(-19.5, 0.3, -6), V3(-23, 0.1, -6.5)], 0.07, 12, 8));
  bus.build(bank); wire.build(wireG1); wire2.build(wireG2);

  /* ---------- SVC compound ---------- */
  const nWrapBank = wraps.length;
  const svc = group(root); svc.position.set(48, 0, 0);
  const svcFence = fence(svc, -14.5, 23.5, -13.5, 9.5, 4.5);
  svcFence.position.set(0, 0, 0);
  const hall = group(svc), hallFront = group(hall), hallRoof = group(hall);
  const hx = 0, hz = -9.5, HW = 24, HD = 7, HH = 5.6;
  {
    const hb = new Bucket(); hb.add(M.concrete, boxG(HW + 0.6, 0.2, HD + 0.6, hx, 0.1, hz));
    hb.add(M.paint2, boxG(HW, HH, 0.2, hx, HH / 2 + 0.2, hz - HD / 2)); hb.add(M.paint2, boxG(0.2, HH, HD, hx - HW / 2, HH / 2 + 0.2, hz)); hb.add(M.paint2, boxG(0.2, HH, HD, hx + HW / 2, HH / 2 + 0.2, hz));
    for (let i = -10; i <= 10; i++) { hb.add(M.paint, boxG(0.08, HH, 0.05, hx + i * 1.15, HH / 2 + 0.2, hz - HD / 2 - 0.12)); }
    for (let i = -2; i <= 2; i++) hb.add(M.paint, boxG(0.05, HH, 0.08, hx - HW / 2 - 0.12, HH / 2 + 0.2, hz + i * 1.4)), hb.add(M.paint, boxG(0.05, HH, 0.08, hx + HW / 2 + 0.12, HH / 2 + 0.2, hz + i * 1.4));
    hb.add(M.steelD, boxG(HW, 0.15, 0.3, hx, HH + 0.1, hz - HD / 2 + 0.2)); hb.add(M.steelD, boxG(HW, 0.1, 0.1, hx, 5.0, hz)); hb.add(M.steelD, boxG(0.1, 0.1, HD, hx, 5.0, hz)); // crane rail / tray hints
    for (let i = -2; i <= 2; i++) hb.add(M.steelD, boxG(0.12, 0.12, HD, hx + i * 5, 5.1, hz));
    hb.build(hall);
    const fb = new Bucket(); fb.add(M.paint2, boxG(HW, HH, 0.2, hx, HH / 2 + 0.2, hz + HD / 2));
    for (let i = -10; i <= 10; i++) fb.add(M.paint, boxG(0.08, HH, 0.05, hx + i * 1.15, HH / 2 + 0.2, hz + HD / 2 + 0.12));
    fb.add(M.steelD, boxG(2.2, 2.9, 0.08, hx - 3.5, 1.65, hz + HD / 2 + 0.22)); fb.add(M.red, boxG(0.9, 0.35, 0.02, hx - 3.5, 3.4, hz + HD / 2 + 0.24));
    for (const wx of [-9, 4, 8]) { fb.add(M.dark, boxG(2.2, 0.9, 0.04, hx + wx, 4.4, hz + HD / 2 + 0.22)); for (let l = 0; l < 7; l++) fb.add(M.steelR, boxG(2.2, 0.03, 0.08, hx + wx, 4.0 + l * 0.12, hz + HD / 2 + 0.25)); }
    fb.build(hallFront);
    const rb = new Bucket(); rb.add(M.paint, boxG(HW + 0.8, 0.25, HD + 0.8, hx, HH + 0.35, hz)); rb.add(M.paint2, boxG(HW + 1.0, 0.1, 0.2, hx, HH + 0.5, hz + HD / 2 + 0.4));
    rb.build(hallRoof);
  }
  // valves inside the hall
  const valves = [];
  const branchC = { tcr: -8, tsc1: 0, tsc2: 8.5, fil: 17.5 };
  for (const key of ['tcr', 'tsc1', 'tsc2']) for (const p of [-1.5, 0, 1.5]) valves.push(valveTower(svc, branchC[key] + p, hz + 0.3));
  // outdoor: reactors and capacitor racks
  const zR2 = -2.6, zC2 = 2.6;
  const tcrReactors = [];
  for (const p of [-3.4, 0, 3.4]) tcrReactors.push(airReactor(svc, branchC.tcr + p, zR2, 0.95, 2.3, { layers: 4, y0: 0.9, tcr: true, turns: 18 }));
  const svcCaps = [];
  for (const key of ['tsc1', 'tsc2', 'fil']) for (const p of [-2.4, 0, 2.4]) {
    airReactor(svc, branchC[key] + p, zR2, key === 'fil' ? 0.55 : 0.5, 1.3, { layers: 2, y0: 0.7, turns: 10 });
    svcCaps.push(capRack(svc, branchC[key] + p, zC2, 3, 3, { pitch: 0.6, fuses: false }));
  }
  const filG = group(svc);   // filter is re-parented below for the step-9 reveal
  const svcBus = new Bucket();
  svcBus.add(M.alu, cylAx(0.05, V3(-14, 5.6, -5.4), V3(22.5, 5.6, -5.4), 14));
  for (const bx of [-12, -4, 4, 12, 20]) { svcBus.add(M.galv, boxG(0.16, 3.0, 0.16, bx, 4.0, -5.6)); svcBus.add(M.porcelain, shed(0.07, 0.95, 5, 1.7).translate(bx, 4.5, -5.4)); svcBus.add(M.concrete, boxG(0.5, 0.2, 0.5, bx, 0.1, -5.6)); }
  for (const key of ['tcr', 'tsc1', 'tsc2', 'fil']) for (const p of key === 'tcr' ? [-3.4, 0, 3.4] : [-2.4, 0, 2.4]) {
    const x = branchC[key] + p, ry = key === 'tcr' ? 3.5 : 2.1;
    svcBus.add(M.alu, tube([V3(x, 5.6, -5.4), V3(x, 4.2, -4.4), V3(x, ry + 0.4, zR2)], 0.014, 14, 6));
    if (key !== 'tcr') svcBus.add(M.alu, tube([V3(x + 0.3, 0.9, zR2), V3(x + 0.4, 1.8, 0.2), V3(x + 0.3, 2.6, zC2 - 0.2)], 0.014, 14, 6));
    // valve leads through the hall front wall
    svcBus.add(M.porcelain, shed(0.05, 0.7, 4, 1.7).rotateX(-Math.PI / 2).translate(x, 3.6, -5.9));
  }
  svcBus.build(svc);
  // dry coolers (valve cooling water)
  {
    const cb = new Bucket(), cx0 = 14.8, cz0 = -9.5;
    cb.add(M.galv, boxG(4.2, 0.1, 2.4, cx0, 1.0, cz0));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cb.add(M.galv, boxG(0.1, 1.0, 0.1, cx0 + sx * 2, 0.5, cz0 + sz * 1.1));
    cb.add(M.alu, boxG(4.0, 0.8, 2.2, cx0, 1.5, cz0));
    for (let i = 0; i < 40; i++) cb.add(M.steelR, boxG(0.015, 0.78, 2.22, cx0 - 1.95 + i * 0.1, 1.5, cz0));
    for (const fx of [-1, 1]) { cb.add(M.dark, new THREE.TorusGeometry(0.75, 0.04, 8, 28).rotateX(Math.PI / 2).translate(cx0 + fx, 2.0, cz0)); for (let a = 0; a < 5; a++) cb.add(M.black, boxG(0.7, 0.01, 0.16, 0, 0, 0).rotateY(a / 5 * TAU).translate(cx0 + fx, 1.95, cz0)); }
    cb.build(svc);
  }

  /* groups for staged reveal: reactors/breakers (bank), SVC pieces */
  const svcAll = [svc];
  // filter branch objects: collect by index (last 3 reactors and last 3 racks were filter)
  // (kept simple: whole filter branch fades in at step 9 via filRoots)
  const filRoots = [];
  for (let i = svc.children.length - 1; i >= 0; i--) { /* placeholder to keep ordering stable */ break; }

  /* ---------- steps ---------- */
  const total = Qst * 3;
  const steps = [
    { title: L('Kademeli kondansatör bankası', 'Staged capacitor bank'), meta: L('34,5 kV · 3 kademe · örnek', '34.5 kV · 3 stages · example'),
      text: L(`Açık hava bankası çitle çevrilidir; ortak baradan üç kademe beslenir, her kademe üç faz rafıdır. Kondansatör Q_C = V²·ω·C kapasitif reaktif güç üretir: örnek kademede C = ${T(Cph * 1e6)} µF/faz için 34,5 kV'ta ${T(Qst / 1e6)} Mvar, üç kademe toplam ${T(total / 1e6)} Mvar.`,
        `The outdoor bank sits inside a fence and three stages hang on one bus; each stage is three phase racks. A capacitor delivers capacitive reactive power Q_C = V²·ω·C: for the example C = ${E(Cph * 1e6)} µF per phase it is ${E(Qst / 1e6)} Mvar at 34.5 kV, ${E(total / 1e6)} Mvar for three stages.`),
      cam: { tgt: [0, 2, -1], d: 52, az: 20, el: 24 } },
    { title: L('Kondansatör ünitesi', 'Capacitor unit'), meta: L(`${unitKvar} kvar/ünite (tipik)`, `${unitKvar} kvar per unit (typical)`),
      text: L(`Paslanmaz kazanın içinde alüminyum folyo ve polipropilen film sarımlı elemanlar seri-paralel bağlıdır; boşluk dielektrik sıvıyla doludur. Her ünite ${unitKvar} kvar verir, bir faz rafında ${perPhase} ünite vardır.`,
        `Inside the stainless can, wound aluminium-foil and polypropylene-film elements are wired in series and parallel and the can is filled with a dielectric fluid. Each unit gives ${unitKvar} kvar and a phase rack carries ${perPhase} of them.`),
      cam: { tgt: [0, 1.95, 3.6], d: 3.4, az: 26, el: 14 } },
    { title: L('Sigortalar ve bağlantı', 'Fuses and wiring'), meta: L('harici sigorta (tipik)', 'external fuses (typical)'),
      text: L(`Her ünitenin kendi harici sigortası vardır: bir eleman delinirse sigorta yalnız o üniteyi ayırır ve bank çalışmaya devam eder. Üniteler kademede seri-paralel gruplanır; dengesizlik koruması grupların orta noktasındaki kaymayı izler.`,
        `Every unit has its own external fuse: if an element fails, the fuse isolates only that unit and the bank keeps running. Units are grouped in series-parallel strings and unbalance protection watches the neutral shift between the groups.`),
      cam: { tgt: [0.2, 2.2, 3.7], d: 5.0, az: 22, el: 16 } },
    { title: L('Ayırma reaktörleri', 'Detuning reactors'), meta: L(`%${T(p7 * 100, 0)} · ${T(Lph * 1e3)} mH · f_r ≈ ${T(fres, 0)} Hz`, `${E(p7 * 100, 0)} % · ${E(Lph * 1e3)} mH · f_r ≈ ${E(fres, 0)} Hz`),
      text: L(`Kondansatöre seri hava çekirdekli reaktör (X_L = %7·X_C = ${T(Xl)} Ω) rezonansı ${T(fres, 0)} Hz'e, yani 3. ve 5. harmoniğin altına çeker ve devreye girme akımını sınırlar. Kademe şebekeye ${T(Qdel / 1e6)} Mvar = Q_C/(1−0,07) verir.`,
        `A series air-core reactor (X_L = 7 % of X_C = ${E(Xl)} Ω) moves the resonance to ${E(fres, 0)} Hz, below the 3rd and 5th harmonics, and limits the inrush current. The stage then delivers ${E(Qdel / 1e6)} Mvar = Q_C/(1−0.07) to the grid.`),
      cam: { tgt: [0, 1.4, -0.4], d: 10, az: 28, el: 36 } },
    { title: L('Vakum kesici', 'Vacuum switch'), meta: L('kademe başına bir kesici', 'one breaker per stage'),
      text: L('Her kademe kendi vakum kesicisiyle devreye alınır: vakum arayıcıdaki kontaklar akım sıfırından geçerken ayrılınca ark söner ve geri-ateşleme olmaz. Kondansatör anahtarlamasında kesici kapasitif akım için tanımlı olmalıdır.',
        'Each stage is switched by its own vacuum breaker: when the contacts in the interrupter part at a current zero the arc is extinguished with no restrike. For capacitor switching the breaker must be rated for capacitive current.'),
      cam: { tgt: [0, 1.9, -4.0], d: 6.2, az: 30, el: 16 } },
    { title: L('SVC: TSC + TCR', 'SVC: TSC + TCR'), meta: L(`−${T(Qtcr / 1e6 - Qfil / 1e6, 0)} … +${T((2 * Qtsc + Qfil) / 1e6, 0)} Mvar (örnek)`, `−${E(Qtcr / 1e6 - Qfil / 1e6, 0)} … +${E((2 * Qtsc + Qfil) / 1e6, 0)} Mvar (example)`),
      text: L(`Tristörlü kondansatör (TSC) kademeleri adım adım kapasitif Q ekler; tristör kontrollü reaktör (TCR) ise sürekli ayarlanır. Net Q = Q_TSC + Q_filtre − Q_TCR(α): iki ${T(Qtsc / 1e6)} Mvar'lık TSC, ${T(Qfil / 1e6)} Mvar'lık filtre ve ${T(Qtcr / 1e6, 0)} Mvar'lık TCR ile aralık −${T(Qtcr / 1e6 - Qfil / 1e6, 0)} … +${T((2 * Qtsc + Qfil) / 1e6, 0)} Mvar.`,
        `Thyristor-switched capacitor (TSC) stages add capacitive Q in steps; the thyristor-controlled reactor (TCR) is adjusted continuously. Net Q = Q_TSC + Q_filter − Q_TCR(α): two ${E(Qtsc / 1e6)} Mvar TSCs, a ${E(Qfil / 1e6)} Mvar filter and a ${E(Qtcr / 1e6, 0)} Mvar TCR give −${E(Qtcr / 1e6 - Qfil / 1e6, 0)} … +${E((2 * Qtsc + Qfil) / 1e6, 0)} Mvar.`),
      cam: { tgt: [53, 2.5, -3], d: 50, az: 18, el: 26 } },
    { title: L('Tristör vana kulesi', 'Thyristor valve stack'), meta: L(`${nSer} seri tristör/kol (örnek)`, `${nSer} series thyristors per arm (example)`),
      text: L(`Vana, iki ters-paralel koldan oluşur; her kolda ${nSer} tristör su soğutmalı soğutucular arasında sıkıştırılmıştır, her tristör tepe geriliminin yaklaşık ${T(Vdev / 1e3)} kV'unu taşır. RC snubber gerilimi paylaştırır, tetikleme optik fiberle gelir.`,
        `The valve is two anti-parallel arms; each arm clamps ${nSer} thyristors between water-cooled heat sinks and each carries about ${E(Vdev / 1e3)} kV of the ${E(Vpk / 1e3)} kV peak. RC snubbers share the voltage and the firing pulses arrive over optical fibre.`),
      cam: { tgt: [40, 1.35, -9.2], d: 4.6, az: 18, el: 10 } },
    { title: L('TCR hava çekirdekli reaktörleri', 'TCR air-core reactors'), meta: L(`${T(Qtcr / 1e6, 0)} Mvar · L = ${T(LLd, 2)} H (üçgen kol)`, `${E(Qtcr / 1e6, 0)} Mvar · L = ${E(LLd, 2)} H (delta leg)`),
      text: L(`TCR reaktörleri üçgen bağlıdır ve vana ile seridir. Ateşleme açısı α = 90°'de reaktör tam, α = 180°'de hiç iletmez; kol akımı bu arada ${T(Ileg, 0)} A tepe-etkin değerinden kesilir. Üçgen bağlantı 3. harmonik akımı içeride hapseder.`,
        `The TCR reactors are delta-connected, in series with the valve. At firing angle α = 90° the reactor conducts fully, at 180° not at all; the full-conduction leg current is ${E(Ileg, 0)} A rms and in between it is chopped. The delta traps the triplen harmonic currents.`),
      cam: { tgt: [40, 1.6, -2.6], d: 17, az: 25, el: 20 } },
    { title: L('Harmonik filtre kolu', 'Harmonic filter branch'), meta: L(`${T(hF)}. harmonik · ${T(LF * 1e3)} mH · ${T(CF * 1e6)} µF`, `${E(hF)}th harmonic · ${E(LF * 1e3)} mH · ${E(CF * 1e6)} µF`),
      text: L(`TCR kısmi iletimle 5., 7., 11. harmonik akım üretir. Seri L–C filtre, ${T(hF)}. harmoniğe ayarlıdır (bileşen toleransı için 5'in biraz altı); temel frekansta ${T(Qfil / 1e6)} Mvar kapasitif verir ve harmoniği şebekeden önce sığdırır.`,
        `Partial conduction makes the TCR inject 5th, 7th and 11th harmonic currents. A series L–C filter is tuned to the ${E(hF)}th (just below 5 for component tolerance); at fundamental frequency it supplies ${E(Qfil / 1e6)} Mvar capacitive and sinks the harmonic before it reaches the grid.`),
      cam: { tgt: [65.5, 1.6, 0.6], d: 15, az: 22, el: 22 } },
    { title: L('Özet', 'Summary'), meta: L('Q_C = V²ωC · TCR: α → Q', 'Q_C = V²ωC · TCR: α → Q'),
      text: L(`Banka kademeli ve ucuzdur ama Q basamaklıdır ve anahtarlama geçici üretir; SVC ise birkaç çevrimde sürekli Q verir fakat harmonik filtre ve vana kaybı ister. Bu santralde ana kondansatör Q_C = V²ωC, TCR ise Q = Q_tam·(σ − sin σ)/π ile ayarlanır, σ = 2(π − α).`,
        `The bank is cheap and staged, with discrete Q and switching transients; the SVC gives continuous Q within a few cycles but needs filters and valve losses. The bank follows Q_C = V²ωC, the TCR follows Q = Q_full·(σ − sin σ)/π with σ = 2(π − α).`),
      cam: { tgt: [32, 3, -2], d: 125, az: 14, el: 32 } }
  ];

  const filtRoot = { objs: [] };
  return {
    title: L('T8: Kondansatör bankası ve SVC', 'T8: Capacitor bank and SVC'), unit: 1, root, steps,
    labels: [
      { at: [-16.5, 5.6, -6], text: L('34,5 kV ana bara', '34.5 kV main bus'), k0: 0, k1: 0, dx: -70, dy: -50 },
      { at: [11, 2, 3.2], text: L('Faz rafı (çelik)', 'Phase rack (steel)'), k0: 0, k1: 0, dx: 70, dy: -50 },
      { at: [0, 2.6, 8.0], text: L('Çit', 'Fence'), k0: 0, k1: 0, dx: 60, dy: 40 },
      { at: [-14.2, 0.3, -6.6], text: L('Kablo girişi', 'Cable entry'), k0: 0, k1: 0, dx: -60, dy: 40 },
      { at: () => hero.getWorldPosition(V3()).add(V3(0.15, 0.18, 0.2)), text: L('Üniteler (kazan)', 'Unit (can)'), k0: 1, k1: 1, dx: 90, dy: -60 },
      { at: () => hero.getWorldPosition(V3()).add(V3(0.0, 0.0, 0.0)), text: L('Folyo/film elemanları', 'Foil/film elements'), k0: 1, k1: 1, dx: -100, dy: -30 },
      { at: () => hero.getWorldPosition(V3()).add(V3(0.15, 0.02, 0.37)), text: L('Geçit (bushing)', 'Bushing'), k0: 1, k1: 1, dx: 90, dy: 30 },
      { at: () => hero.getWorldPosition(V3()).add(V3(0.0, -0.12, -0.26)), text: L('Boşaltma direnci', 'Discharge resistor'), k0: 1, k1: 1, dx: -90, dy: 50 },
      { at: [-0.55, 2.38, 3.9], text: L('Harici sigorta', 'External fuse'), k0: 2, k1: 2, dx: -80, dy: -60 },
      { at: [-0.3, 2.55, 3.95], text: L('Kademe barası', 'Tier bus'), k0: 2, k1: 2, dx: 70, dy: -60 },
      { at: [0.3, 2.0, 3.95], text: L('Seri bağ', 'Series link'), k0: 2, k1: 2, dx: 90, dy: 30 },
      { at: [-1.3, 0.5, 3.1], text: L('Destek izolatörü', 'Post insulator'), k0: 2, k1: 2, dx: -80, dy: 30 },
      { at: [0, 1.7, -0.4], text: L('Hava çekirdekli reaktör', 'Air-core reactor'), k0: 3, k1: 3, dx: -90, dy: -70 },
      { at: [0.55, 2.0, -0.4], text: L('Sargı katmanları', 'Winding layers'), k0: 3, k1: 3, dx: 90, dy: -60 },
      { at: [0, 0.4, -0.4], text: L('Destek izolatörleri', 'Insulator posts'), k0: 3, k1: 3, dx: 90, dy: 40 },
      { at: [0, 2.2, -4.0], text: L('Vakum arayıcı', 'Vacuum interrupter'), k0: 4, k1: 4, dx: -90, dy: -60 },
      { at: [0, 1.4, -3.8], text: L('Mekanizma kutusu', 'Mechanism box'), k0: 4, k1: 4, dx: 90, dy: 50 },
      { at: [0.9, 2.0, -4.0], text: L('Kutup (silikon kılıf)', 'Pole (silicone sheath)'), k0: 4, k1: 4, dx: 90, dy: -50 },
      { at: [40, 6.2, -10], text: L('Vana salonu', 'Valve hall'), k0: 5, k1: 5, dx: -70, dy: -50 },
      { at: [40, 0.8, -3], text: L('TCR reaktörleri', 'TCR reactors'), k0: 5, k1: 5, dx: -70, dy: 50 },
      { at: [48, 0.8, 3], text: L('TSC kondansatörleri', 'TSC capacitors'), k0: 5, k1: 5, dx: 70, dy: 40 },
      { at: [65.5, 0.8, 3], text: L('Filtre kolu', 'Filter branch'), k0: 5, k1: 5, dx: 70, dy: -40 },
      { at: [40, 1.4, -9.2], text: L('Tristör (disk)', 'Thyristor (press-pack)'), k0: 6, k1: 6, dx: -90, dy: -70 },
      { at: [40.1, 1.2, -9.3], text: L('Soğutucu (su)', 'Heat sink (water)'), k0: 6, k1: 6, dx: 90, dy: -60 },
      { at: [39.8, 1.0, -9.2], text: L('RC snubber', 'RC snubber'), k0: 6, k1: 6, dx: -90, dy: 30 },
      { at: [40.3, 1.8, -9.1], text: L('Optik fiber', 'Optical fibre'), k0: 6, k1: 6, dx: 90, dy: 30 },
      { at: [40, 2.1, -9.3], text: L('Korona halkası', 'Corona ring'), k0: 6, k1: 6, dx: 60, dy: -80 },
      { at: [40, 2.0, -2.6], text: L('TCR reaktörü', 'TCR reactor'), k0: 7, k1: 7, dx: -90, dy: -60 },
      { at: [40, 2.05, -1.7], text: L('Akım α ile ayarlanır', 'Current set by α'), k0: 7, k1: 7, dx: 90, dy: -60 },
      { at: [43.4, 0.8, -2.6], text: L('Destek izolatörü', 'Post insulator'), k0: 7, k1: 7, dx: 90, dy: 40 },
      { at: [65.5, 1.2, -2.6], text: L('Filtre reaktörü', 'Filter reactor'), k0: 8, k1: 8, dx: -80, dy: -60 },
      { at: [65.5, 1.6, 2.6], text: L('Filtre kondansatörü', 'Filter capacitor'), k0: 8, k1: 8, dx: 80, dy: -40 },
      { at: [0, 2.5, 4.0], text: L('Kademeli banka', 'Capacitor bank'), k0: 9, k1: 9, dx: -60, dy: -80 },
      { at: [53, 2, -9.5], text: L('Vana salonu', 'Valve hall'), k0: 9, k1: 9, dx: 40, dy: -80 },
      { at: [65.5, 1, 0], text: L('Harmonik filtre', 'Harmonic filter'), k0: 9, k1: 9, dx: 60, dy: -80 }
    ],
    apply(s, time) {
      const q = k => P(s, k);
      // hero can slides out of the rack (arrives at step 2) and returns when the reactors arrive
      const out = sstep(0, 1, q(1)) - sstep(0, 1, q(3));
      hero.position.set(hero.userData.base.x, hero.userData.base.y, hero.userData.base.z + 1.3 * out);
      fade(heroShell, 1 - 0.94 * sstep(0.4, 1, q(1)) + 0.94 * sstep(0, 0.6, q(3)));
      heroOil.visible = false;
      for (const fg of fuseGroups) fade(fg, sstep(0, 0.8, q(2)));
      // reactors drop in with step 4, breakers with step 5
      reactG.forEach(g => { g.position.y = (1 - sstep(0, 1, q(3))) * 6; fade(g, sstep(0, 0.5, q(3))); });
      brkG.forEach(g => { g.position.y = (1 - sstep(0, 1, q(4))) * 6; fade(g, sstep(0, 0.5, q(4))); });
      fade(wireG1, sstep(0.5, 1, q(3))); fade(wireG2, sstep(0.5, 1, q(4)));
      // reactor wrap and breaker sheath go transparent on their own step, then return
      const wrapOp = 1 - 0.92 * sstep(0.4, 1, q(3)) * (1 - sstep(0.1, 0.6, s - 3));
      const wrapOp2 = 1 - 0.92 * sstep(0.4, 1, q(7)) * (1 - sstep(0.1, 0.6, s - 7));
      const shOp = 1 - 0.92 * sstep(0.4, 1, q(4)) * (1 - sstep(0.1, 0.6, s - 4));
      sheaths.forEach(sg => fade(sg, shOp));
      // SVC compound fades in with step 6; the hall front wall and roof open with step 7
      const svcO = sstep(0, 1, q(5));
      svc.children.forEach(c => { if (c !== hallFront && c !== hallRoof) fade(c, svcO); });
      const wallO = 1 - sstep(0.2, 1, q(6)) * (1 - sstep(0.1, 0.6, s - 6));
      fade(hallFront, svcO * wallO); fade(hallRoof, svcO * wallO);
      svc.visible = svcO > 0.003;
      wraps.forEach((wg, i) => fade(wg, i < nWrapBank ? wrapOp : wrapOp2));
      const a = Rad(90 + 90 * (0.5 + 0.5 * Math.sin(time * 0.9))), qq = tcrQ(a) / Qtcr;
      bandMat.color.setRGB(0.16 + 0.84 * qq, 0.16 + 0.55 * qq, 0.16 + 0.1 * qq);
      const fl = 0.35 + 0.65 * Math.abs(Math.sin(time * 6.0)); glowFib.color.setRGB(0.1 * fl, 1.0 * fl, 0.6 * fl);
    },
    animated: s => s > 4.5,
    live(s, time) {
      const out = [];
      if (s < 3.5) { out.push({ k: L('Q_C (3 kademe)', 'Q_C (3 stages)'), v: `${E(total / 1e6)} Mvar` }); out.push({ k: L('C (faz, kademe)', 'C (phase, stage)'), v: `${E(Cph * 1e6)} µF` }); }
      else if (s < 4.5) { out.push({ k: L('f_rezonans', 'f_resonance'), v: `${E(fres, 0)} Hz` }); out.push({ k: L('X_L / X_C', 'X_L / X_C'), v: `${E(Xl)} / ${E(Xc)} Ω` }); }
      else {
        const a = 90 + 90 * (0.5 + 0.5 * Math.sin(time * 0.9)), q = tcrQ(Rad(a));
        out.push({ k: L('α (ateşleme)', 'α (firing)'), v: `${E(a, 0)}°` });
        out.push({ k: L('Q_TCR', 'Q_TCR'), v: `${E(q / 1e6)} Mvar` });
        out.push({ k: L('Q_net (TSC 1 devrede)', 'Q_net (one TSC on)'), v: `${E((Qtsc + Qfil - q) / 1e6)} Mvar` });
      }
      return out;
    }
  };
}

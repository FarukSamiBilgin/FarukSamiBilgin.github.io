// T9 — power transformer: the 40 MVA 154/34.5 kV main transformer of the plant (DESIGN.farm.mainTrafo).
// The turbine transformer (DESIGN.trafo, 3.3 MVA, 0.69/34.5 kV) has the same anatomy at a smaller size.
// Dimensions are typical for the class; nothing here is a particular manufacturer's design.
export default function build(K, opts) {
  const { THREE, M, group, mesh, Bucket, boxG, rbox, cylY, cylAx, lathe, ringY, tube, prismXY, sstep, P, L, worldOf, fade, V3, TAU, clamp, lerp, merge } = K;
  const root = group();

  /* ---------- numbers (computed) ---------- */
  const Sn = 40e6, V1 = 154e3, V2 = 34.5e3, uk = 0.12, i0 = 0.003, w = TAU * 50;       // i0: typical
  const I1 = Sn / (Math.sqrt(3) * V1), I2 = Sn / (Math.sqrt(3) * V2);
  const Xk = uk * V1 * V1 / Sn, Lk = Xk / w;                                             // per phase, HV side
  const Qfull = uk * Sn + i0 * Sn;
  const qLoad = f => uk * Sn * f * f + i0 * Sn;                                         // f = S/Sn
  const S1 = 3.3e6, uk1 = 0.06, Qfull1 = uk1 * S1;
  const E = (x, d = 1) => x.toFixed(d), T = (x, d = 1) => x.toFixed(d).replace('.', ',');

  /* ---------- helpers ---------- */
  const shed = (r, h, n, R = 1.6, seg = 14) => {
    const p = [[0, 0], [r * 1.2, 0]];
    for (let i = 0; i < n; i++) { const y = h * (i + 0.5) / n, d = h / n; p.push([r, y - d * 0.45], [r * R, y - d * 0.32], [r * R * 0.96, y - d * 0.1], [r, y + d * 0.05]); }
    p.push([r, h], [r * 1.2, h], [0, h]); return lathe(p, seg);
  };
  const dummy = new THREE.Object3D();
  function inst(geo, mat, pts, parent) {
    const im = new THREE.InstancedMesh(geo, mat, pts.length); im.castShadow = true; im.receiveShadow = true;
    pts.forEach((q, i) => { dummy.position.set(q[0], q[1], q[2]); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); });
    im.instanceMatrix.needsUpdate = true; parent.add(im); return im;
  }
  const flat = c => new THREE.MeshStandardMaterial({ color: c, metalness: 0.35, roughness: 0.55 });
  const tankMat = flat(0x8e9892), tankRib = flat(0x7a847e), oilMat = M.oil;
  const gelBlue = new THREE.MeshStandardMaterial({ color: 0x3b6fd0, roughness: 0.5 });
  const fluxA = new THREE.MeshBasicMaterial({ color: 0x5aa6ff, transparent: true, opacity: 0.55 });
  const fluxB = new THREE.MeshBasicMaterial({ color: 0xff9a3d, transparent: true, opacity: 0.6 });
  const arrA = new THREE.MeshBasicMaterial({ color: 0x9fd0ff }), arrB = new THREE.MeshBasicMaterial({ color: 0xffc27a });
  const rad = d => d * Math.PI / 180;

  /* ---------- layout ---------- */
  const TX = 2.9, TZ = 1.45, TY0 = 0.6, TY1 = 3.9;                 // tank half-length, half-width, base and cover heights
  const limbX = [-1.5, 0, 1.5];
  const R = 0.3, yW0 = 1.45, yW1 = 2.85;                           // core limb radius, winding height range

  /* ---------- foundation and oil pit ---------- */
  const found = group(root);
  {
    const b = new Bucket();
    b.add(M.concrete, boxG(11.4, 0.3, 7.6, 0, 0.15, 0));
    b.add(M.concrete, boxG(11.8, 0.32, 0.25, 0, 0.16, 3.9)); b.add(M.concrete, boxG(11.8, 0.32, 0.25, 0, 0.16, -3.9));
    b.add(M.concrete, boxG(0.25, 0.32, 7.6, 5.8, 0.16, 0)); b.add(M.concrete, boxG(0.25, 0.32, 7.6, -5.8, 0.16, 0));
    for (const z of [-0.95, 0.95]) { b.add(M.concrete, boxG(7.6, 0.28, 0.5, 0, 0.44, z)); b.add(M.steelD, boxG(7.6, 0.06, 0.12, 0, 0.61, z)); }
    b.add(M.concrete, boxG(0.5, 0.28, 3.2, -3.4, 0.44, 0)); b.add(M.concrete, boxG(0.5, 0.28, 3.2, 3.4, 0.44, 0));
    // earthing pads and lifting bollards
    for (const [x, z] of [[-3.6, 1.8], [3.6, -1.8]]) b.add(M.steelD, cylY(0.05, 0.3, 0.5, x, z, 8));
    b.build(found);
    const rocks = [], rnd = K.rng(7), g0 = new THREE.IcosahedronGeometry(0.07, 0);
    for (let i = 0; i < 900; i++) { const x = (rnd() - 0.5) * 10.9, z = (rnd() - 0.5) * 7.1; if (Math.abs(z) < 1.5 && Math.abs(x) < 3.4) continue; rocks.push([x, 0.32 + rnd() * 0.02, z]); }
    const im = inst(g0, M.ground, rocks, found); im.castShadow = false;
    mesh(boxG(11.2, 0.04, 7.4, 0, 0.3, 0), M.ground, found, false);
  }

  /* ---------- tank (walls, cover) ---------- */
  const tankG = group(root);
  {
    const b = new Bucket(), t = 0.02, h = TY1 - TY0, yc = (TY0 + TY1) / 2;
    b.add(tankMat, boxG(2 * TX, t, 2 * TZ, 0, TY0, 0));
    b.add(tankMat, boxG(2 * TX, h, t, 0, yc, TZ)); b.add(tankMat, boxG(2 * TX, h, t, 0, yc, -TZ));
    b.add(tankMat, boxG(t, h, 2 * TZ, TX, yc, 0)); b.add(tankMat, boxG(t, h, 2 * TZ, -TX, yc, 0));
    for (let i = -5; i <= 5; i++) { const x = i * 0.5; b.add(tankRib, boxG(0.06, h - 0.1, 0.06, x, yc, TZ + 0.04)); b.add(tankRib, boxG(0.06, h - 0.1, 0.06, x, yc, -TZ - 0.04)); }
    for (let i = -2; i <= 2; i++) { const z = i * 0.5; b.add(tankRib, boxG(0.06, h - 0.1, 0.06, TX + 0.04, yc, z)); b.add(tankRib, boxG(0.06, h - 0.1, 0.06, -TX - 0.04, yc, z)); }
    for (const yy of [1.2, 2.3, 3.4]) { b.add(tankRib, boxG(2 * TX + 0.12, 0.05, 0.05, 0, yy, TZ + 0.07)); b.add(tankRib, boxG(2 * TX + 0.12, 0.05, 0.05, 0, yy, -TZ - 0.07)); }
    b.add(tankRib, boxG(2 * TX + 0.2, 0.1, 2 * TZ + 0.2, 0, TY0 - 0.02, 0));
    b.add(tankMat, boxG(2 * TX + 0.12, 0.08, 2 * TZ + 0.12, 0, TY1 + 0.04, 0)); b.add(tankRib, boxG(2 * TX + 0.2, 0.06, 0.1, 0, TY1 - 0.04, TZ + 0.0)); b.add(tankRib, boxG(2 * TX + 0.2, 0.06, 0.1, 0, TY1 - 0.04, -TZ));
    // cover bolts, manholes, lifting lugs, wheels
    for (let i = -14; i <= 14; i++) { b.add(M.steelD, boxG(0.04, 0.02, 0.04, i * 0.2, TY1 + 0.09, TZ + 0.03)); b.add(M.steelD, boxG(0.04, 0.02, 0.04, i * 0.2, TY1 + 0.09, -TZ - 0.03)); }
    for (const x of [-2.1, 2.1]) { b.add(M.steelR, cylY(0.26, TY1 + 0.08, TY1 + 0.13, x, 0.2, 24)); for (let k = 0; k < 8; k++) b.add(M.steelD, cylY(0.015, TY1 + 0.13, TY1 + 0.16, x + 0.22 * Math.cos(k * TAU / 8), 0.2 + 0.22 * Math.sin(k * TAU / 8), 6)); }
    for (const [x, z] of [[-2.5, 1.2], [2.5, 1.2], [-2.5, -1.2], [2.5, -1.2]]) { b.add(M.steelD, boxG(0.3, 0.3, 0.04, x, TY1 + 0.25, z)); }
    for (const x of [-2.5, 2.5]) for (const z of [-0.95, 0.95]) { b.add(M.steelD, cylY(0.14, TY0 - 0.12, TY0 - 0.0, x, z, 14).rotateX(0)); }
    b.add(M.steel, boxG(0.7, 0.45, 0.012, 1.0, 2.4, TZ + 0.16));                         // nameplate
    b.add(M.black, boxG(0.6, 0.36, 0.004, 1.0, 2.4, TZ + 0.17));
    b.build(tankG);
  }
  // oil volume (visible when the tank is cut away)
  const oilV = mesh(boxG(2 * TX - 0.06, TY1 - TY0 - 0.2, 2 * TZ - 0.06, 0, (TY0 + TY1) / 2 - 0.08, 0), oilMat, root, false);

  /* ---------- bushings, arresters ---------- */
  const furn = group(root), sleeveHero = group(root);
  function bushing(x, z, yF, hUp, r, n, { cut = false, hero = false } = {}) {
    const b = new Bucket(), g = group(furn); g.position.set(x, 0, z);
    b.add(M.porcelain, shed(r * 0.8, 0.62, 4, 1.35, 12).translate(0, yF - 0.62, 0));
    b.add(M.steelR, cylY(r * 2.1, yF, yF + 0.06, 0, 0, 22));
    for (let k = 0; k < 8; k++) b.add(M.steelD, cylY(0.012, yF + 0.06, yF + 0.085, r * 1.8 * Math.cos(k * TAU / 8), r * 1.8 * Math.sin(k * TAU / 8), 6));
    b.add(M.alu, cylY(0.026, yF - 0.58, yF + hUp, 0, 0, 10));
    b.add(M.steelR, cylY(r * 1.25, yF + hUp - 0.16, yF + hUp - 0.02, 0, 0, 16));
    b.add(M.alu, cylY(0.04, yF + hUp, yF + hUp + 0.14, 0, 0, 12)); b.add(M.alu, boxG(0.16, 0.02, 0.09, 0.07, yF + hUp + 0.14, 0));
    if (cut) {
      for (let k = 0; k < 7; k++) { const rr = 0.04 + k * 0.006, y0 = yF + 0.08 + k * 0.05, y1 = yF + hUp - 0.2 - k * 0.05; b.add(M.alu, ringY(rr, rr + 0.0025, y0, y1, 0, TAU, 14)); b.add(M.insul, ringY(rr + 0.0025, rr + 0.006, y0 - 0.02, y1 + 0.02, 0, TAU, 14)); }
      b.add(M.glass, cylY(r * 1.15, yF + hUp - 0.34, yF + hUp - 0.18, 0, 0, 16)); b.add(M.oil, cylY(r * 1.0, yF + hUp - 0.33, yF + hUp - 0.24, 0, 0, 16));
    }
    b.build(g);
    const sb = new Bucket(); sb.add(hero ? M.polymer : M.porcelain, shed(r, hUp - 0.18, n, 1.65, 14).translate(0, yF + 0.06, 0));
    const sg = group(hero ? sleeveHero : g); if (hero) sg.position.set(x, 0, z); sb.build(sg);
    return { g, sg };
  }
  const hv = limbX.map((x, i) => bushing(x, 0.6, TY1 + 0.08, 2.0, 0.065, 15, { cut: i === 1, hero: i === 1 }));
  const mv = limbX.map(x => bushing(x, -0.6, TY1 + 0.08, 0.75, 0.05, 6));
  const neut = bushing(2.2, 0.6, TY1 + 0.08, 0.8, 0.045, 6);
  function arrester(x, z, y0, h, r, n) {
    const g = group(furn), b = new Bucket(); g.position.set(x, 0, z);
    b.add(M.galv, boxG(0.34, 0.04, 0.34, 0, y0 - 0.55, 0)); b.add(M.galv, boxG(0.06, 0.55, 0.06, 0, y0 - 0.28, 0)); b.add(M.polymer, cylY(r * 1.3, y0 - 0.02, y0 + 0.04, 0, 0, 16));
    b.add(M.polymer, shed(r, h, n, 1.5, 14).translate(0, y0 + 0.04, 0)); b.add(M.alu, new THREE.TorusGeometry(r * 3.0, 0.011, 8, 28).rotateX(Math.PI / 2).translate(0, y0 + h + 0.0, 0));
    b.add(M.alu, cylY(0.03, y0 + h, y0 + h + 0.12, 0, 0, 10));
    b.add(M.steelR, boxG(0.14, 0.18, 0.1, 0.14, y0 - 0.3, 0.03)); b.add(M.glass, boxG(0.08, 0.1, 0.02, 0.14, y0 - 0.3, 0.09));      // surge counter
    b.build(g); return g;
  }
  limbX.forEach(x => { arrester(x, 1.2, TY1 + 0.6, 1.25, 0.075, 12); arrester(x, -1.2, TY1 + 0.6, 0.55, 0.06, 5); });

  /* conductors from the bushing tops to the arresters (static) */
  {
    const b = new Bucket();
    limbX.forEach(x => {
      b.add(M.alu, tube([V3(x + 0.08, TY1 + 2.22, 0.6), V3(x + 0.35, TY1 + 2.3, 0.9), V3(x, TY1 + 2.0, 1.2), V3(x, TY1 + 1.95, 1.2)], 0.012, 12, 6));
      b.add(M.alu, tube([V3(x + 0.04, TY1 + 0.97, -0.6), V3(x + 0.2, TY1 + 1.05, -0.9), V3(x, TY1 + 1.2, -1.2)], 0.012, 12, 6));
    });
    b.build(furn);
  }

  /* ---------- conservator, Buchholz relay, breather, pressure relief ---------- */
  const cons = group(root);
  {
    const b = new Bucket(), yC = 5.55, zC = -1.0;
    b.add(M.paint2, cylAx(0.4, V3(-2.1, yC, zC), V3(2.3, yC, zC), 28));
    b.add(M.paint2, new THREE.SphereGeometry(0.4, 20, 10, 0, TAU, 0, Math.PI / 2).rotateZ(-Math.PI / 2).translate(2.3, yC, zC)); b.add(M.paint2, new THREE.SphereGeometry(0.4, 20, 10, 0, TAU, 0, Math.PI / 2).rotateZ(Math.PI / 2).translate(-2.1, yC, zC));
    for (const x of [-1.6, 1.6]) { b.add(M.galv, boxG(0.12, yC - 0.4 - TY1 - 0.1, 0.12, x, (yC - 0.4 + TY1 + 0.1) / 2, zC)); b.add(M.galv, boxG(0.4, 0.04, 0.4, x, yC - 0.42, zC)); }
    // oil-level gauge on the end
    b.add(M.steelR, cylAx(0.17, V3(2.62, yC, zC), V3(2.66, yC, zC), 24)); b.add(M.black, cylAx(0.14, V3(2.665, yC, zC), V3(2.675, yC, zC), 24)); b.add(M.glowRed, boxG(0.005, 0.12, 0.015, 2.68, yC + 0.02, zC).rotateZ(0));
    // main pipe tank -> relay -> conservator
    b.add(M.paint2, cylAx(0.075, V3(-2.2, TY1 + 0.1, zC), V3(-2.2, yC - 0.3, zC), 12)); b.add(M.paint2, cylAx(0.075, V3(-2.2, yC - 0.3, zC), V3(-2.0, yC - 0.3, zC), 12));
    b.add(M.paint2, rbox(0.34, 0.26, 0.28, 0.03, -2.2, TY1 + 0.9, zC)); b.add(M.glass, boxG(0.18, 0.14, 0.01, -2.2, TY1 + 0.9, zC + 0.145)); b.add(M.glowRed, boxG(0.03, 0.03, 0.005, -2.2, TY1 + 0.92, zC + 0.152));
    b.add(M.steelR, cylY(0.1, TY1 + 1.03, TY1 + 1.15, -2.2, zC, 12));
    // silica-gel breather
    b.add(M.paint2, cylAx(0.025, V3(2.45, yC - 0.35, zC), V3(2.45, 1.95, TZ + 0.45), 6)); b.add(M.paint2, cylAx(0.03, V3(2.45, yC - 0.4, zC), V3(2.45, 2.05, zC), 6));
    b.add(M.paint2, tube([V3(2.45, yC - 0.4, zC), V3(2.45, 2.2, zC), V3(2.45, 2.15, TZ + 0.5)], 0.025, 12, 6));
    b.add(M.glass, cylY(0.11, 1.35, 1.95, 2.45, TZ + 0.5, 16)); b.add(M.steelR, cylY(0.12, 1.3, 1.35, 2.45, TZ + 0.5, 16)); b.add(M.steelR, cylY(0.12, 1.95, 2.0, 2.45, TZ + 0.5, 16));
    // pressure relief device
    b.add(M.steelR, cylY(0.14, TY1 + 0.08, TY1 + 0.3, 1.9, -0.2, 16)); b.add(M.red, cylY(0.03, TY1 + 0.3, TY1 + 0.5, 1.9, -0.2, 8));
    b.build(cons);
    mesh(cylY(0.095, 1.4, 1.62, 2.45, TZ + 0.5, 14), gelBlue, cons);
  }

  /* ---------- radiators and fans ---------- */
  const radG = group(root), fanG = group(root), blades = [];
  {
    const panelG = (() => {
      const b = new Bucket(); b.add(M.paint2, boxG(0.52, 2.3, 0.026));
      for (let i = 0; i < 6; i++) b.add(M.paint, boxG(0.045, 2.25, 0.04, -0.22 + i * 0.088, 0, 0));
      b.add(M.paint2, boxG(0.52, 0.06, 0.05, 0, 1.15, 0)); b.add(M.paint2, boxG(0.52, 0.06, 0.05, 0, -1.15, 0));
      return merge(b.map.get(M.paint2).concat(b.map.get(M.paint)));
    })();
    function bank(side, n, pitch) {
      const sgn = side, x0 = sgn * (TX + 0.12), yC = 2.35, len = (n - 1) * pitch, bb = new Bucket();
      const pts = []; for (let i = 0; i < n; i++) pts.push([sgn * (TX + 0.12 + 0.3), yC, -len / 2 + i * pitch]);
      inst(panelG, M.paint2, pts, radG);
      for (const yy of [yC + 1.1, yC - 1.1]) { bb.add(M.paint2, cylAx(0.07, V3(x0 + sgn * 0.12, yy, -len / 2 - 0.1), V3(x0 + sgn * 0.12, yy, len / 2 + 0.1), 14)); bb.add(M.paint2, cylAx(0.05, V3(x0, yy, 0), V3(x0 + sgn * 0.12, yy, 0), 10)); bb.add(M.steelR, cylAx(0.1, V3(x0 + sgn * 0.02, yy, 0), V3(x0 + sgn * 0.06, yy, 0), 14)); bb.add(M.red, boxG(0.02, 0.02, 0.2, x0 + sgn * 0.04, yy + 0.12, 0)); }
      bb.build(radG);
      // fans below the bank
      const nF = Math.max(2, Math.round(len / 0.95)), fb = new Bucket();
      for (let k = 0; k < nF; k++) {
        const z = -len / 2 + (k + 0.5) * len / nF, x = sgn * (TX + 0.42), y = 0.82;
        fb.add(M.galv, boxG(0.72, 0.04, 0.72, x, y - 0.14, z)); fb.add(M.dark, new THREE.TorusGeometry(0.35, 0.025, 8, 28).rotateX(Math.PI / 2).translate(x, y + 0.1, z));
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) fb.add(M.galv, boxG(0.03, 0.28, 0.03, x + sx * 0.34, y - 0.01, z + sz * 0.34));
        fb.add(M.black, cylY(0.05, y - 0.1, y + 0.1, x, z, 10));
        const bg = new Bucket(); for (let a = 0; a < 5; a++) bg.add(M.black, boxG(0.3, 0.012, 0.09, 0.2, 0, 0).rotateZ(0.12).rotateY(a * TAU / 5)); bg.add(M.dark, cylY(0.07, -0.02, 0.04, 0, 0, 10));
        const blade = group(fanG); blade.position.set(x, y, z); bg.build(blade); blades.push(blade);
        // guard grille
        for (let r2 = 0.12; r2 < 0.36; r2 += 0.08) fb.add(M.steelR, new THREE.TorusGeometry(r2, 0.004, 5, 24).rotateX(Math.PI / 2).translate(x, y + 0.115, z));
      }
      fb.build(fanG);
    }
    bank(-1, 20, 0.13); bank(1, 16, 0.13);
  }

  /* ---------- on-load tap changer: external diverter compartment + drive ---------- */
  const oltc = group(root), oltcShell = group(root);
  const ox = -0.8, oz = TZ + 0.38;
  {
    const b = new Bucket();
    b.add(M.paint2, rbox(0.8, 0.9, 0.42, 0.04, 0.35, 1.6, TZ + 0.24)); b.add(M.steelD, boxG(0.5, 0.4, 0.01, 0.35, 1.7, TZ + 0.46)); b.add(M.glowRed, boxG(0.06, 0.03, 0.005, 0.5, 1.9, TZ + 0.47));
    b.add(M.steelR, cylAx(0.025, V3(0.35, 2.1, TZ + 0.24), V3(ox, 2.1, oz), 8)); b.add(M.steelR, cylY(0.025, 2.1, TY1 + 0.15, ox, oz, 8));
    // selector: three decks inside the lower part of the compartment
    for (let d = 0; d < 3; d++) {
      const y = 1.55 + d * 0.28; b.add(M.epoxy, cylY(0.24, y, y + 0.02, ox, oz, 24));
      for (let k = 0; k < 17; k++) { const a = k * TAU / 17; b.add(M.copper, cylAx(0.012, V3(ox + 0.2 * Math.cos(a), y + 0.02, oz + 0.2 * Math.sin(a)), V3(ox + 0.2 * Math.cos(a), y + 0.075, oz + 0.2 * Math.sin(a)), 6)); }
      b.add(M.copper, cylAx(0.014, V3(ox, y + 0.05, oz), V3(ox + 0.2 * Math.cos(d * 0.9), y + 0.05, oz + 0.2 * Math.sin(d * 0.9)), 6));
    }
    // diverter switch: insulating cylinder, resistors, contact tulips
    b.add(M.glass, cylY(0.14, 2.45, 3.35, ox, oz, 20)); b.add(M.steelR, cylY(0.16, 2.4, 2.45, ox, oz, 20)); b.add(M.steelR, cylY(0.16, 3.35, 3.4, ox, oz, 20));
    for (let k = 0; k < 4; k++) { const a = k * TAU / 4 + 0.4; b.add(M.porcelain, cylY(0.018, 2.5, 3.25, ox + 0.2 * Math.cos(a), oz + 0.2 * Math.sin(a), 8)); b.add(M.copper, cylY(0.03, 2.45, 2.52, ox + 0.2 * Math.cos(a), oz + 0.2 * Math.sin(a), 8)); }
    for (let k = 0; k < 6; k++) { const a = k * TAU / 6; b.add(M.copper, cylY(0.02, 2.7 + (k % 3) * 0.2, 2.78 + (k % 3) * 0.2, ox + 0.1 * Math.cos(a), oz + 0.1 * Math.sin(a), 8)); }
    b.add(M.steel, cylY(0.012, 2.1, 3.3, ox, oz, 6)); b.add(M.red, boxG(0.18, 0.05, 0.02, ox, 3.45, oz + 0.2));
    // leads from the tap winding region into the selector
    b.add(M.insul, tube([V3(ox, 1.6, TZ + 0.02), V3(ox + 0.3, 1.9, TZ - 0.3), V3(-0.3, 2.2, 0.35)], 0.02, 10, 6));
    b.build(oltc);
    const sb = new Bucket(); sb.add(M.paint2, cylY(0.32, 1.3, 3.45, ox, oz, 30)); sb.add(M.paint2, cylY(0.34, 3.4, 3.58, ox, oz, 30)); sb.add(M.paint2, cylY(0.34, 1.25, 1.35, ox, oz, 30));
    for (let k = 0; k < 12; k++) sb.add(M.steelD, cylY(0.016, 3.58, 3.62, ox + 0.28 * Math.cos(k * TAU / 12), oz + 0.28 * Math.sin(k * TAU / 12), 6));
    sb.add(M.steelR, cylY(0.1, 3.58, 3.9, ox, oz, 14)); sb.add(M.paint2, rbox(0.2, 0.22, 0.2, 0.03, ox + 0.26, 3.85, oz)); sb.add(M.glass, boxG(0.12, 0.1, 0.01, ox + 0.26, 3.86, oz + 0.105));
    sb.build(oltcShell);
  }

  /* ---------- active part: three-limb core, windings, leads ---------- */
  const act = group(root), coreG = group(act), windG = group(act);
  const nSt = 7, hh = Array.from({ length: nSt + 1 }, (_, k) => R * Math.sin(k * (Math.PI / 2) / (nSt + 1)));
  const stepW = p => 2 * Math.sqrt(R * R - hh[p + 1] * hh[p + 1]);
  const yoke = 0.78;
  {
    const b = new Bucket(), yB = 0.9 + 0.23, yT = 2.95 + 0.23;       // yoke centre lines
    const mat = p => (p % 2 ? M.lamEdge : M.lam);
    limbX.forEach(cx => {
      for (let p = 0; p < nSt; p++) {
        const x0 = p === 0 ? -hh[1] : hh[p], x1 = hh[p + 1], wz = stepW(p);
        if (p === 0) b.add(mat(p), boxG(2 * hh[1], 1.6 + 0.02, wz, cx, 2.15, 0));
        else for (const sg of [-1, 1]) b.add(mat(p), boxG(x1 - x0, 1.6 + 0.02, wz, cx + sg * (x0 + x1) / 2, 2.15, 0));
      }
    });
    const xL = limbX[0] - R, xR = limbX[2] + R;
    for (const yc of [yB, yT]) for (let p = 0; p < nSt; p++) {
      const y0 = p === 0 ? -hh[1] * yoke : hh[p] * yoke, y1 = hh[p + 1] * yoke, wz = stepW(p);
      if (p === 0) b.add(mat(p), boxG(xR - xL, 2 * hh[1] * yoke, wz, 0, yc, 0));
      else for (const sg of [-1, 1]) b.add(mat(p), boxG(xR - xL, y1 - y0, wz, 0, yc + sg * (y0 + y1) / 2, 0));
    }
    // clamping frames: channel beams, tie plates, pressure screws, lifting lugs
    for (const yc of [yB, yT]) for (const sz of [-1, 1]) {
      b.add(M.steelD, boxG(xR - xL + 0.35, 0.14, 0.025, 0, yc, sz * (R + 0.06)));
      b.add(M.steelD, boxG(xR - xL + 0.35, 0.025, 0.1, 0, yc + 0.07, sz * (R + 0.1))); b.add(M.steelD, boxG(xR - xL + 0.35, 0.025, 0.1, 0, yc - 0.07, sz * (R + 0.1)));
    }
    for (const cx of [xL - 0.1, xR + 0.1]) for (const sz of [-1, 1]) b.add(M.steelD, boxG(0.03, yT - yB + 0.28, 0.025, cx, (yT + yB) / 2, sz * (R + 0.06)));
    for (let i = 0; i < 9; i++) { const x = xL + 0.1 + i * (xR - xL - 0.2) / 8; for (const yc of [yB, yT]) for (const sz of [-1, 1]) { b.add(M.steel, cylAx(0.014, V3(x, yc - 0.12, sz * (R + 0.095)), V3(x, yc + 0.12, sz * (R + 0.095)), 6)); b.add(M.steel, cylY(0.022, yc + 0.12, yc + 0.135, x, sz * (R + 0.095), 6)); } }
    for (const x of [-1.5, 1.5]) { b.add(M.steelD, boxG(0.18, 0.08, 0.05, x, yT + 0.35, 0)); b.add(M.steelR, cylAx(0.04, V3(x, yT + 0.3, -0.04), V3(x, yT + 0.4, -0.04), 12)); }
    b.add(M.copper, boxG(0.012, 0.3, 0.12, limbX[0] - 0.2, yT + 0.2, 0.0)); b.add(M.copper, cylAx(0.01, V3(limbX[0] - 0.2, yT + 0.2, 0), V3(limbX[0] - 0.2, yB, -0.04), 6));   // core earth strap
    b.build(coreG);
  }
  {
    const wb = new Bucket(), nLV = 28, nHV = 50, nTap = 8;
    const disc = (rIn, rOut, y, hh2) => lathe([[rIn, y], [rOut, y], [rOut, y + hh2], [rIn, y + hh2], [rIn, y]], 22);
    limbX.forEach((cx, ci) => {
      const pitchLV = (yW1 - yW0) / nLV, pitchHV = (yW1 - yW0 - 0.1) / nHV;
      wb.add(M.insul, ringY(0.325, 0.336, yW0 - 0.08, yW1 + 0.08, 0, TAU, 28).translate(cx, 0, 0));
      for (let i = 0; i < nLV; i++) wb.add(M.copperE, disc(0.35, 0.43, yW0 + i * pitchLV, pitchLV * 0.78).translate(cx, 0, 0));
      wb.add(M.insul, ringY(0.43, 0.44, yW0 - 0.05, yW1 + 0.05, 0, TAU, 28).translate(cx, 0, 0)); wb.add(M.insul, ringY(0.455, 0.465, yW0 - 0.05, yW1 + 0.05, 0, TAU, 28).translate(cx, 0, 0));
      for (let i = 0; i < nHV; i++) wb.add(M.copper, disc(0.47, 0.56, yW0 + 0.05 + i * pitchHV, pitchHV * 0.8).translate(cx, 0, 0));
      for (let i = 0; i < nTap; i++) wb.add(M.copperE, lathe([[0.572, yW0 + 0.35 + i * 0.075], [0.61, yW0 + 0.35 + i * 0.075], [0.61, yW0 + 0.41 + i * 0.075], [0.572, yW0 + 0.41 + i * 0.075], [0.572, yW0 + 0.35 + i * 0.075]], 22).translate(cx, 0, 0));
      wb.add(M.insul, ringY(0.56, 0.57, yW0 + 0.3, yW0 + 1.0, 0, TAU, 28).translate(cx, 0, 0));
      for (let k = 0; k < 14; k++) { const a = k * TAU / 14, rm = 0.445; wb.add(M.glass, boxG(0.012, yW1 - yW0 + 0.02, 0.025, cx + rm * Math.cos(a), (yW0 + yW1) / 2, rm * Math.sin(a)).rotateY(0)); }
      for (const y of [yW0 - 0.1, yW1 + 0.04]) { wb.add(M.insul, ringY(0.33, 0.63, y, y + 0.06, 0, TAU, 28).translate(cx, 0, 0)); }
      // leads to the bushings
      wb.add(M.insul, tube([V3(cx + 0.52, yW1, 0.1), V3(cx + 0.5, 3.2, 0.3), V3(cx, 3.5, 0.6), V3(cx, TY1 - 0.5, 0.6)], 0.028, 24, 8));
      wb.add(M.insul, tube([V3(cx + 0.39, yW1, -0.1), V3(cx + 0.3, 3.1, -0.35), V3(cx, 3.45, -0.6), V3(cx, TY1 - 0.5, -0.6)], 0.028, 24, 8));
    });
    wb.build(windG);
  }
  const actY0 = act.position.y;

  /* ---------- hero: limb cross-section with step-lap joint ---------- */
  const sect = group(root); sect.position.set(10, 0, 0);
  const sectCut = group(sect), joint = group(sect);
  {
    const b = new Bucket(), yb = 0.7, yh = 0.45;
    const stand = new Bucket();
    stand.add(M.steelD, boxG(4.0, 0.06, 2.2, -0.8, yb - 0.04, 0)); for (const sx of [-1, 1]) for (const sz of [-1, 1]) stand.add(M.steelD, boxG(0.08, yb - 0.07, 0.08, -0.8 + sx * 1.9, (yb - 0.07) / 2, sz * 1.0));
    stand.build(sect);
    for (let p = 0; p < nSt; p++) {
      const x0 = p === 0 ? -hh[1] : hh[p], x1 = hh[p + 1], wz = stepW(p), nL = Math.max(4, Math.round((x1 - x0) / 0.025));
      for (const sg of p === 0 ? [1] : [-1, 1]) for (let l = 0; l < (p === 0 ? 8 : 4); l++) {
        const th = p === 0 ? 2 * hh[1] : x1 - x0, lt = th / (p === 0 ? 8 : 4);
        const cxp = p === 0 ? -hh[1] + (l + 0.5) * lt : sg * (x0 + (l + 0.5) * lt);
        b.add(l % 2 ? M.lamEdge : M.lam, boxG(lt * 0.92, yh, wz, cxp, yb + yh / 2, 0));
      }
    }
    b.build(sect);
    const cb = new Bucket(), a0 = 0, a1 = TAU * 0.75, yc = yb;
    // LV ring made of rectangular conductor blocks + radial/axial spacers
    const wing = (rIn, rOut, mat, nr, nc, y, ho) => { for (let k = 0; k < nc; k++) { const a = a0 + (k + 0.5) * (a1 - a0) / nc, da = (a1 - a0) / nc * 0.8, dr = (rOut - rIn) / nr; for (let q = 0; q < nr; q++) cb.add(mat, ringY(rIn + q * dr + dr * 0.08, rIn + (q + 1) * dr - dr * 0.08, y, y + ho, a - da / 2, a + da / 2, 6)); } };
    wing(0.35, 0.43, M.copperE, 3, 36, yc, yh);
    cb.add(M.insul, ringY(0.325, 0.34, yc, yc + yh, a0, a1, 40)); cb.add(M.insul, ringY(0.43, 0.44, yc, yc + yh, a0, a1, 40)); cb.add(M.insul, ringY(0.455, 0.465, yc, yc + yh, a0, a1, 40));
    for (let k = 0; k < 16; k++) { const a = k * TAU / 16; if (a > a1) continue; cb.add(M.glass, boxG(0.012, yh, 0.025, 0.445 * Math.cos(a), yc + yh / 2, -0.445 * Math.sin(a))); }
    wing(0.47, 0.56, M.copper, 3, 44, yc, yh);
    cb.add(M.insul, ringY(0.56, 0.57, yc, yc + yh, a0, a1, 40)); wing(0.572, 0.61, M.copperE, 1, 40, yc, yh);
    cb.build(sectCut);
    // step-lap joint: sheets with 45-degree mitres, mitre line shifted every layer (thickness exaggerated)
    const jb = new Bucket(), t = 0.016, n = 10;
    for (let j = 0; j < n; j++) {
      const d = (j % 4) * 0.045, z0 = j * (t + 0.002) - n * (t + 0.002) / 2, m = j % 2 ? M.lamEdge : M.lam;
      jb.add(m, prismXY([[0, -0.7], [0.3, -0.7], [0.3, d], [d, 0.3], [0, 0.3]], null, z0, t));
      jb.add(m, prismXY([[d, 0.3], [0.9, 0.3], [0.9, 0], [0.3, 0], [0.3, d]], null, z0, t));
    }
    jb.build(joint); joint.position.set(-1.95, 1.4, 0.3); joint.rotation.y = 0;
  }
  sect.visible = false;

  /* ---------- flux paths ---------- */
  const fluxG = group(root), arrows = [];
  {
    const mk = (pts, r, mat, n, amat) => {
      const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal', 0.4);
      mesh(new THREE.TubeGeometry(curve, 90, r, 6, true), mat, fluxG, false);
      const cones = new THREE.InstancedMesh(new THREE.ConeGeometry(r * 3.2, r * 9, 8).rotateX(Math.PI / 2), amat, n); fluxG.add(cones);
      arrows.push({ curve, cones, n });
    };
    const yb = 1.12, yt = 3.18;
    mk([V3(-1.5, yb, 0.05), V3(-0.75, yb - 0.03, 0.05), V3(0, yb, 0.05), V3(0, 2.15, 0.05), V3(0, yt, 0.05), V3(-0.75, yt + 0.03, 0.05), V3(-1.5, yt, 0.05), V3(-1.5, 2.15, 0.05)], 0.018, fluxA, 6, arrA);
    mk([V3(1.5, yb, 0.05), V3(0.75, yb - 0.03, 0.05), V3(0, yb, 0.05), V3(0, 2.15, 0.05), V3(0, yt, 0.05), V3(0.75, yt + 0.03, 0.05), V3(1.5, yt, 0.05), V3(1.5, 2.15, 0.05)], 0.018, fluxA, 6, arrA);
    // leakage flux: runs axially in the LV-HV duct and closes outside the windings (central phase, both sides)
    for (const sg of [-1, 1]) for (const cx of [-1.5, 0, 1.5]) {
      const r0 = 0.45, r1 = 0.76;
      mk([V3(cx + sg * r0, 1.5, 0.0), V3(cx + sg * r0, 2.15, 0.0), V3(cx + sg * r0, 2.8, 0.0), V3(cx + sg * (r0 + 0.16), 3.0, 0.0), V3(cx + sg * r1, 2.6, 0.0), V3(cx + sg * r1, 2.15, 0.0), V3(cx + sg * r1, 1.7, 0.0), V3(cx + sg * (r0 + 0.16), 1.3, 0.0)], 0.011, fluxB, 3, arrB);
    }
  }
  const tmpO = new THREE.Object3D(), tmpP = new THREE.Vector3(), tmpT = new THREE.Vector3();

  /* ---------- small turbine transformer (same anatomy, ~1/3 size) ---------- */
  const small = group(root); small.position.set(-12.5, 0, 2);
  {
    const b = new Bucket(), tm = tankMat;
    b.add(M.concrete, boxG(3.4, 0.3, 2.2, 0, 0.15, 0)); b.add(tm, rbox(1.7, 1.3, 1.0, 0.04, 0, 1.0, 0)); b.add(tm, boxG(1.8, 0.05, 1.1, 0, 1.68, 0));
    for (let i = 0; i < 24; i++) b.add(M.paint2, boxG(0.012, 1.0, 0.14, -0.84 + i * 0.07, 1.0, 0.57));
    for (let i = 0; i < 24; i++) b.add(M.paint2, boxG(0.012, 1.0, 0.14, -0.84 + i * 0.07, 1.0, -0.57));
    for (const x of [-0.55, 0, 0.55]) { b.add(M.porcelain, shed(0.04, 0.5, 6, 1.6, 10).translate(x, 1.7, 0.25)); b.add(M.alu, cylY(0.02, 2.2, 2.3, x, 0.25, 8)); b.add(M.porcelain, shed(0.05, 0.22, 3, 1.5, 10).translate(x, 1.7, -0.25)); }
    b.add(M.paint2, cylAx(0.17, V3(-0.5, 2.25, 0.0), V3(0.7, 2.25, 0.0), 16)); for (const x of [-0.3, 0.5]) b.add(M.galv, boxG(0.05, 0.4, 0.05, x, 1.95, 0));
    b.build(small);
  }
  small.visible = false;

  /* ---------- steps ---------- */
  const steps = [
    { title: L('Güç trafosu, bütün', 'Power transformer, complete'), meta: L('40 MVA · 154/34,5 kV · u_k %12', '40 MVA · 154/34.5 kV · u_k 12 %'),
      text: L(`Santralin ana trafosu 34,5 kV toplama şebekesini 154 kV iletime yükseltir: ${T(I2, 0)} A'lik MV akımı ${T(I1, 0)} A'e iner. Ünite beton temel üzerindedir; çevresindeki çakıllı yağ çukuru olası bir yağ sızıntısını tutar.`,
        `The main transformer steps the 34.5 kV collector grid up to 154 kV: ${E(I2, 0)} A on the MV side becomes ${E(I1, 0)} A. The unit stands on a concrete foundation and the gravel-filled oil pit around it retains any leaked oil.`),
      cam: { tgt: [0.2, 3.0, 0], d: 24, az: 30, el: 18 } },
    { title: L('Geçitler ve parafudrlar', 'Bushings and surge arresters'), meta: L('154 kV geçit ≈ 2 m (tipik)', '154 kV bushing ≈ 2 m (typical)'),
      text: L('Yüksek gerilim geçidi iletkeni tanktan geçirir; içi eşmerkezli alüminyum folyolu kondansatör gövdedir ve alanı eşit dağıtır. Parafudrlar geçitlerin yanında yıldırım ve anahtarlama aşırı gerilimini toprağa alır; orta gerilim geçitleri daha kısadır.',
        'The HV bushing carries the conductor through the tank; inside is a condenser body of concentric aluminium foils that grades the field. Surge arresters beside the bushings divert lightning and switching overvoltages to earth; the MV bushings are shorter.'),
      cam: { tgt: [0, 5.0, 0.4], d: 9.5, az: 22, el: 14 } },
    { title: L('Konservatör, Buchholz, radyatör', 'Conservator, Buchholz, radiators'), meta: L('ONAN/ONAF · fan 5 kW ölçeği (tipik)', 'ONAN/ONAF · fans (typical)'),
      text: L('Konservatör yağın ısıl genleşmesini alır ve silika-jel kurutucu ile nefes verir. Tankla konservatör arasındaki boruda Buchholz rölesi yağ içindeki gazı ve ani yağ akışını algılayıp arızada açtırır. Radyatörler yağı doğal dolaşımla (ONAN), fanlarla da zorlamalı (ONAF) soğutur.',
        'The conservator takes up the thermal expansion of the oil and breathes through a silica-gel dryer. The Buchholz relay in the pipe to the tank senses gas and a sudden oil surge and trips the unit. Radiators cool the oil by natural circulation (ONAN) and, with fans, forced air (ONAF).'),
      cam: { tgt: [-1.4, 3.3, -0.3], d: 15, az: -52, el: 17 } },
    { title: L('Yük altında kademe değiştirici', 'On-load tap changer'), meta: L('17 kademe (tipik)', '17 positions (typical)'),
      text: L('Kademe seçici, kademe sargısında bir ucu seçerken yük akımını ayırma anahtarı (diverter) üstlenir ve geçiş dirençleriyle akımı kesmeden bir kademe değiştirir. Ayrı bir yağ bölmesindedir, motor sürücüsü tank duvarındadır; 17 kademede gerilim yaklaşık ±%10 ayarlanır.',
        'While the selector picks the next tap on the tap winding, the diverter switch carries the load current and moves one step without interrupting it, using transition resistors. It sits in its own oil compartment with the motor drive on the tank wall; 17 positions give roughly ±10 % voltage adjustment.'),
      cam: { tgt: [-0.5, 2.6, 1.8], d: 6.5, az: 20, el: 12 } },
    { title: L('Tank açık, yağ', 'Tank cut away, oil'), meta: L('mineral yağ', 'mineral oil'),
      text: L('Tank ve yağ izolasyon ile soğutmayı birlikte yapar: yağ aktif parçayı doldurur, ısıyı radyatöre taşır ve selüloz yalıtımı nemden korur. Çelik tank aynı zamanda aktif parçayı taşır ve kısa devre kuvvetlerini karşılar.',
        'The tank and its oil insulate and cool at the same time: oil fills the active part, carries the heat to the radiators and protects the cellulose insulation from moisture. The steel tank also carries the active part and takes the short-circuit forces.'),
      cam: { tgt: [0, 2.3, 0], d: 12, az: 35, el: 24 } },
    { title: L('Aktif parça: üç bacaklı çekirdek', 'Active part: three-limb core'), meta: L('kademeli dairesel kesit · 7 paket', 'stepped round section · 7 packets'),
      text: L(`Çekirdek, yönlü silisli sacın ${nSt} paketle kademelendirilmiş yaklaşık dairesel kesitli bacaklarından yapılır; kademeler bakır alanını doldurur ve boşluğu azaltır. Sac paketleri çelik kuşak ve bağlama plakalarıyla sıkıştırılır; boşta akım i₀ ≈ %${T(i0 * 100)} (tipik).`,
        `The core is built from grain-oriented silicon-steel limbs stepped into ${nSt} packets to approximate a round section, which fills the winding bore and saves copper. Steel frames and tie plates clamp the packets; no-load current i₀ ≈ ${E(i0 * 100)} % (typical).`),
      cam: { tgt: [0, 6.7, 0], d: 10, az: 22, el: 14 } },
    { title: L('Sargılar: AG iç, YG dış', 'Windings: LV inside, HV outside'), meta: L(`YG ${E(I1, 0)} A · AG ${E(I2, 0)} A`, `HV ${E(I1, 0)} A · MV ${E(I2, 0)} A`),
      text: L('Sargılar bacağın etrafında eşmerkezlidir: 34,5 kV sargısı çekirdeğe yakın, 154 kV disk sargısı dışta, aralarında yalıtım silindirleri ve yağ kanalları vardır. Kademe sargısı YG sargının dış tarafında bir bölgede durur ve kademe seçiciye bağlanır.',
        'The windings are concentric around each limb: the 34.5 kV winding next to the core, the 154 kV disc winding outside, with insulating cylinders and oil ducts between. The tap winding sits as a section outside the HV winding and runs to the tap selector.'),
      cam: { tgt: [0, 6.7, 0.4], d: 9.0, az: 18, el: 12 } },
    { title: L('Bacak kesiti: step-lap sac', 'Limb cross-section: step-lap sheet'), meta: L('0,27 mm sac · kalınlık abartılı', '0.27 mm sheet · thickness exaggerated'),
      text: L('Kesitte merkezden dışa: kademeli sac paketi, yalıtım silindiri, AG disk sargısı, yağ kanalı ve bariyer, YG sargısı ve kademe sargısı. Köşe bağlantısında saclar 45° gönyeli ve her sacda kaydırılmış (step-lap) olduğundan akı yönlü çelikte kalır, boşta kayıp ve gürültü düşer.',
        'From the centre out the section shows the stepped steel packet, insulating cylinder, MV disc winding, oil duct with barrier, HV winding and tap winding. At the corner the sheets are mitred at 45° and shifted layer by layer (step-lap), keeping the flux in the grain direction and lowering no-load loss and noise.'),
      cam: { tgt: [9.2, 1.2, 0.3], d: 5.4, az: 28, el: 32 } },
    { title: L('Kaçak akı ve reaktif güç', 'Leakage flux and reactive power'), meta: L(`Q ≈ u_k·S·(S/S_n)² + i₀·S_n`, `Q ≈ u_k·S·(S/S_n)² + i₀·S_n`),
      text: L(`Ana akı çekirdekte, kaçak akı sargılar arasındaki kanalda ve yağda kapanır; kaçak akı bir seri reaktans doğurur: X_k = u_k·V²/S_n = ${T(Xk)} Ω (YG tarafı, ${T(Lk, 3)} H). Tam yükte trafo ${T(uk * Sn / 1e6)} Mvar, boşta ${T(i0 * Sn / 1e6, 2)} Mvar çeker; yük ve şebeke arasında reaktif tüketici olarak davranır.`,
        `The main flux closes in the core, the leakage flux in the duct between the windings and in the oil; the leakage flux appears as a series reactance X_k = u_k·V²/S_n = ${E(Xk)} Ω (HV side, ${E(Lk, 3)} H). At full load the unit draws ${E(uk * Sn / 1e6)} Mvar, at no load ${E(i0 * Sn / 1e6, 2)} Mvar: it is a reactive consumer between the load and the grid.`),
      cam: { tgt: [0, 6.7, 0], d: 10.5, az: 18, el: 12 } },
    { title: L('Özet: türbin trafosu aynı yapıda', 'Summary: the turbine transformer has the same anatomy'), meta: L(`3,3 MVA · 0,69/34,5 kV · u_k %${T(uk1 * 100, 0)}`, `3.3 MVA · 0.69/34.5 kV · u_k ${E(uk1 * 100, 0)} %`),
      text: L(`Türbin trafosu (3,3 MVA, 0,69/34,5 kV, u_k %6) aynı parçalardan oluşur, yalnızca küçüktür: tam yükte ${T(Qfull1 / 1e6, 2)} Mvar çeker. Ana trafo tam yükte ${T(Qfull / 1e6)} Mvar; on türbinin trafoları ile birlikte santralin reaktif denge hesabına girer.`,
        `The turbine transformer (3.3 MVA, 0.69/34.5 kV, u_k 6 %) has the same parts, only smaller: at full load it draws ${E(Qfull1 / 1e6, 2)} Mvar. The main transformer draws ${E(Qfull / 1e6)} Mvar at full load; together with the ten turbine transformers it enters the plant's reactive balance.`),
      cam: { tgt: [-3, 3.0, 0.5], d: 30, az: 28, el: 18 } }
  ];

  const lbl = (at, tr, en, k0, k1, dx, dy) => ({ at, text: L(tr, en), k0, k1, dx, dy });
  const labels = [
    lbl([0, 6.1, 0.6], '154 kV geçit', '154 kV bushing', 0, 0, 80, -70), lbl([0, TY1 + 0.9, -0.6], '34,5 kV geçit', '34.5 kV bushing', 0, 0, -90, -40), lbl([-3.7, 2.5, 0], 'Radyatörler', 'Radiators', 0, 0, -80, -50),
    lbl([0.2, 5.55, -1.0], 'Konservatör', 'Conservator', 0, 0, 40, -80), lbl([3.2, 0.3, 3.0], 'Yağ çukuru', 'Oil pit', 0, 0, 80, 40), lbl([1.0, 2.4, TZ + 0.2], 'Tank', 'Tank', 0, 0, 90, 40),
    lbl([0, 5.0, 0.6], 'Kondansatör gövdesi', 'Condenser body', 1, 1, 90, -60), lbl([0, 5.6, 1.2], 'Parafudr', 'Surge arrester', 1, 1, 100, -20), lbl([0.0, 3.99, 0.6], 'Geçit flanşı', 'Bushing flange', 1, 1, -100, 40), lbl([-1.5, TY1 + 0.55, -0.6], 'MV geçidi', 'MV bushing', 1, 1, -90, -30),
    lbl([-2.2, TY1 + 0.9, -1.0], 'Buchholz rölesi', 'Buchholz relay', 2, 2, -90, -50), lbl([0.2, 5.55, -1.0], 'Konservatör', 'Conservator', 2, 2, 90, -70), lbl([-3.6, 2.4, 0], 'Radyatör paneli', 'Radiator panel', 2, 2, -90, 30), lbl([-3.8, 0.8, 0.3], 'Soğutma fanı', 'Cooling fan', 2, 2, -90, 60),
    lbl([2.45, 1.7, TZ + 0.5], 'Silika-jel nefeslik', 'Silica-gel breather', 2, 2, 90, 60), lbl([1.9, TY1 + 0.5, -0.2], 'Basınç tahliye', 'Pressure relief', 2, 2, 90, -40),
    lbl([ox, 2.95, oz], 'Ayırma anahtarı', 'Diverter switch', 3, 3, -90, -40), lbl([ox, 1.8, oz], 'Kademe seçici', 'Tap selector', 3, 3, -100, 40), lbl([0.35, 1.7, TZ + 0.47], 'Motor sürücü', 'Motor drive', 3, 3, 90, 40), lbl([ox + 0.2, 2.5, oz], 'Geçiş direnci', 'Transition resistor', 3, 3, 90, -50),
    lbl([0, 1.3, 0], 'Yağ', 'Oil', 4, 4, 90, 60), lbl([1.5, 3.7, 0], 'Aktif parça', 'Active part', 4, 4, 90, -60), lbl([-2.9, 2.0, 0.0], 'Çelik tank', 'Steel tank', 4, 4, -90, 40),
    lbl(() => V3(0.7, 7.68, 0.0), 'Üst boyunduruk', 'Top yoke', 5, 5, 90, -70), lbl(() => V3(-1.5, 7.0, 0.3), 'Bacak (kademeli)', 'Limb (stepped)', 5, 5, -90, -50), lbl(() => V3(-0.8, 7.68, 0.38), 'Bağlama çerçevesi', 'Clamping frame', 5, 5, -90, -50), lbl(() => V3(0.7, 5.6, 0.0), 'Alt boyunduruk', 'Bottom yoke', 5, 5, 90, 60),
    lbl(() => V3(0.0, 6.7, 0.58), 'YG disk sargısı', 'HV disc winding', 6, 6, 100, -60), lbl(() => V3(0.0, 6.9, 0.42), 'AG sargısı', 'MV winding', 6, 6, -100, -60), lbl(() => V3(0.0, 6.3, 0.6), 'Kademe sargısı', 'Tap winding', 6, 6, 100, 40), lbl(() => V3(0.46, 7.2, 0.0), 'Yağ kanalı', 'Oil duct', 6, 6, -90, 60),
    lbl([10, 1.15, 0.0], 'Kademeli sac paketi', 'Stepped core packets', 7, 7, -60, 70), lbl([10.52, 1.15, -0.2], 'AG sargısı', 'MV winding', 7, 7, 100, 20), lbl([10.9, 1.15, -0.3], 'YG sargısı', 'HV winding', 7, 7, 100, -30), lbl([10.0, 1.15, -0.45], 'Yağ kanalı / bariyer', 'Oil duct / barrier', 7, 7, 100, 50), lbl([8.2, 1.75, 0.35], 'Step-lap köşe', 'Step-lap corner', 7, 7, -100, -40),
    lbl(() => V3(0, 6.7, 0.0), 'Ana akı (çekirdek)', 'Main flux (core)', 8, 8, -100, -60), lbl(() => V3(0.46, 7.15, 0.0), 'Kaçak akı', 'Leakage flux', 8, 8, 110, -50),
    lbl([-12.5, 2.2, 2.0], 'Türbin trafosu 3,3 MVA', 'Turbine transformer 3.3 MVA', 9, 9, -30, -80), lbl([0.2, 4.9, 0.6], 'Ana trafo 40 MVA', 'Main transformer 40 MVA', 9, 9, 60, -80)
  ];

  const actHeight = 4.5;
  return {
    title: L('T9: Güç trafosu', 'T9: Power transformer'), unit: 1, root, steps, labels,
    apply(s, time) {
      const q = k => P(s, k);
      const cut = sstep(0, 1, q(4)), lift = sstep(0, 1, q(5)), back = sstep(0, 1, q(9));
      const furnOp = 1 - 0.93 * (lift - back), tankOp = 1 - 0.9 * (cut - back);
      fade(tankG, tankOp); fade(oilV, 0.55 * (cut - back) * 0.9 + 0.0); oilV.visible = cut - back > 0.02;
      fade(furn, furnOp); fade(cons, furnOp); fade(radG, furnOp); fade(fanG, furnOp);
      const hop = (1 - 0.93 * sstep(0.35, 1, q(1)) * (1 - sstep(0.1, 0.6, s - 1))) * furnOp;
      fade(sleeveHero, hop);
      const oop = (1 - 0.9 * sstep(0.35, 1, q(3)) * (1 - sstep(0.1, 0.6, s - 3))) * furnOp;
      fade(oltcShell, oop); fade(oltc, furnOp);
      act.position.y = actY0 + actHeight * (lift - back);
      fade(windG, 1 - 0.85 * (sstep(0, 1, q(5)) - sstep(0, 1, q(6))));
      fade(sect, sstep(6, 7, s) * (1 - sstep(7.2, 8, s)));
      fade(small, sstep(8, 9, s));
      fade(fluxG, sstep(7.2, 8, s) * (1 - sstep(8.3, 9, s)));
      fluxG.position.y = act.position.y;
      blades.forEach((g, i) => { g.rotation.y = time * (14 + (i % 3)); });
      arrows.forEach(a => {
        for (let i = 0; i < a.n; i++) {
          const u = (time * 0.12 + i / a.n) % 1; a.curve.getPointAt(u, tmpP); a.curve.getTangentAt(u, tmpT);
          tmpO.position.copy(tmpP); tmpO.lookAt(tmpP.clone().add(tmpT)); tmpO.updateMatrix(); a.cones.setMatrixAt(i, tmpO.matrix);
        }
        a.cones.instanceMatrix.needsUpdate = true;
      });
    },
    animated: s => (s > 1.4 && s < 3.6) || (s > 7.4 && s < 9.4),
    live(s, time) {
      if (s < 7.5) return [{ k: L('I₁ / I₂', 'I₁ / I₂'), v: `${E(I1, 0)} / ${E(I2, 0)} A` }, { k: L('u_k', 'u_k'), v: `${E(uk * 100, 0)} %` }];
      const f = 0.6 + 0.4 * Math.sin(time * 0.6);
      return [{ k: L('S / S_n', 'S / S_n'), v: `${E(f, 2)}` }, { k: L('Q_trafo', 'Q_trafo'), v: `${E(qLoad(f) / 1e6, 2)} Mvar` }, { k: L('X_k (YG)', 'X_k (HV)'), v: `${E(Xk)} Ω` }];
    }
  };
}

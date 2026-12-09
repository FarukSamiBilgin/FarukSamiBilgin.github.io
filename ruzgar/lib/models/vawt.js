// T2 — 50 kW vertical-axis (H-Darrieus) PMSG turbine. Dead-axle layout: a fixed mast/axle runs the whole height,
// the rotor (sleeve, hubs, struts, blades) turns on two bearings, the axial-flux PMSG sits under the rotor.
// Numbers come from DESIGN.vawt / DESIGN.pmsgA; everything else is a typical value, marked so in the step texts.
import { DESIGN } from '../design.js';
import { num } from '../i18n.js';

export default function build(K, opts = {}) {
  const { THREE, M, group, mesh, cylY, coneY, ringY, lathe, prismXZ, prismXY, cylAx, arrowG, tube, boxG, rbox, naca4, Bucket, fade, worldOf, P, sstep, clamp, L, V3, TAU } = K;
  const D = DESIGN.vawt, G = DESIGN.pmsgA;
  const R = D.R, H = D.H, B = D.blades, C = D.chord, U = D.vr, RHO = DESIGN.site.rho;
  const prm = { rpm: D.nRated };
  const SLOW = 0.25;                                   // display speed relative to real time
  const A = 2 * R * H, sigma = B * C / R;
  const PAERO = 0.5 * RHO * A * U ** 3 * D.CpMax, PEL = PAERO * D.eta;
  const fRated = G.poles / 2 * D.nRated / 60;

  /* ---------- layout (m) ---------- */
  const Y0 = 11.5, YT = Y0 + H;                        // blade bottom / top
  const yS1 = Y0 + 1.8, yS2 = YT - 1.8;                // strut levels
  const R_AX = 0.30, R_SI = 0.46, R_SO = 0.49;         // fixed axle, sleeve inner / outer
  const yFl = 8.95, yBk = 9.12, yG0 = 9.35, yG1 = 9.55; // mast head flange, brake disc, generator housing
  const yB0 = 9.6, yB1 = 10.15, yT0 = 24.45, yT1 = 25.0, yAx = 26.3;
  const mastR = y => 0.52 + (0.40 - 0.52) * clamp((y - 0.3) / (yFl - 0.3), 0, 1);
  const NACA = naca4('0018', 36), NACA_S = naca4('0030', 28);
  const dummy = new THREE.Object3D();
  const inst = (geo, mat, parent, list) => {
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((m, i) => { dummy.position.set(...m.p); dummy.rotation.set(...(m.r || [0, 0, 0])); const s = m.s ?? 1; dummy.scale.set(...(Array.isArray(s) ? s : [s, s, s])); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); });
    im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; parent.add(im); return im;
  };
  const circle = (n, r, y, f = {}) => Array.from({ length: n }, (_, i) => { const a = TAU * i / n + (f.a0 || 0); return { p: [r * Math.cos(a), y, -r * Math.sin(a)], r: f.r ? f.r(a) : [0, 0, 0], s: f.s ?? 1 }; });
  const boltHead = new THREE.CylinderGeometry(0.022, 0.022, 0.025, 6);

  /* ---------- scene graph ---------- */
  const root = group();
  const fixedG = group(root), rotor = group(root);
  const ground = mesh(new THREE.CircleGeometry(60, 64).rotateX(-Math.PI / 2), M.grass, fixedG, false); ground.position.y = -0.02;

  /* foundation, mast, axle, flange, stator carrier */
  {
    const b = new Bucket();
    b.add(M.concrete, rbox(4.4, 1.0, 4.4, 0.04, 0, -0.2, 0));                       // top at +0.3
    b.add(M.steelR, ringY(0.52, 0.84, 0.30, 0.36, 0, TAU, 48));                      // base flange
    b.add(M.paint, lathe([[0.52, 0.36], [0.50, 1.0], [mastR(4) - 0.0, 4], [mastR(yFl), yFl - 0.05], [mastR(yFl) - 0.02, yFl - 0.05]], 56));
    b.add(M.paint, ringY(0.30, 0.78, yFl - 0.05, yFl, 0, TAU, 48));                  // head flange
    b.add(M.steelD, ringY(0.28, 0.42, yFl, yFl + 0.55, 0, TAU, 40));                // stator carrier (fixed)
    b.add(M.steelD, ringY(0.28, 0.62, yFl + 0.55, yFl + 0.62, 0, TAU, 40));
    b.add(M.steel, cylY(R_AX, yFl, yAx, 0, 0, 40));                                  // fixed axle
    b.add(M.steel, cylY(0.36, yAx - 0.08, yAx, 0, 0, 32));
    b.add(M.black, cylY(0.12, yAx, yAx + 0.14, 0, 0, 20));
    b.add(M.red, cylY(0.08, yAx + 0.14, yAx + 0.3, 0, 0, 16));                       // aviation light
    // door on the mast foot (+z), cable gland box under the head flange, cleat rail
    b.add(M.paint2, rbox(0.42, 0.9, 0.04, 0.01, 0, 1.0, mastR(1.0) + 0.0));
    b.add(M.black, rbox(0.03, 0.14, 0.02, 0.005, 0.12, 1.0, mastR(1.0) + 0.03));
    b.add(M.galv, rbox(0.34, 0.26, 0.22, 0.02, mastR(8.4) + 0.12, 8.5, 0));
    b.build(fixedG);
    const bl = [];
    bl.push(...circle(16, 0.68, 0.36).map(p => ({ p: p.p, s: 1.3 })));
    inst(boltHead, M.steelD, fixedG, bl);
    inst(new THREE.CylinderGeometry(0.03, 0.03, 0.6, 8), M.steelD, fixedG, circle(16, 0.68, 0.0));
    inst(boltHead, M.steelD, fixedG, circle(16, 0.70, yFl, { a0: 0.1 }));
    // lightning/earth strap and cable cleats
    const cleat = [];
    for (let y = 0.9; y < 8.3; y += 1.2) cleat.push({ p: [mastR(y) + 0.04, y, 0], r: [0, 0, 0], s: 1 });
    inst(rbox(0.06, 0.07, 0.14, 0.01), M.steelD, fixedG, cleat);
  }
  // power cable: gland on the head -> down the mast -> trench -> cabinet
  const CAB = V3(3.2, 0, 1.4), TRF = V3(8.2, 0, 3.2);
  {
    const pts = [V3(mastR(8.4) + 0.3, 8.5, 0), V3(mastR(8.4) + 0.12, 8.2, 0)];
    for (let y = 8.0; y > 0.8; y -= 1.2) pts.push(V3(mastR(y) + 0.06, y, 0));
    pts.push(V3(mastR(0.5) + 0.2, 0.35, 0.0), V3(1.5, 0.12, 0.5), V3(CAB.x - 0.45, 0.12, CAB.z - 0.2));
    const cab = new Bucket();
    cab.add(M.black, tube(pts, 0.032, 120, 8));
    cab.add(M.black, tube([V3(CAB.x + 0.35, 0.3, CAB.z), V3(CAB.x + 1.5, 0.1, CAB.z + 0.5), V3(TRF.x - 0.9, 0.1, TRF.z - 0.3)], 0.04, 24, 8));
    cab.build(fixedG);
  }

  /* converter cabinet (door opens in step 8) and pad-mount transformer */
  const cabG = group(fixedG), cabDoor = group(cabG), doorHinge = group(cabDoor);
  cabG.position.copy(CAB); cabG.rotation.y = 0.55;
  {
    const b = new Bucket(), W = 1.2, Dp = 0.7, Hc = 1.9;
    b.add(M.paint2, boxG(W, 0.08, Dp, 0, 0.04, 0)); b.add(M.paint2, boxG(W, 0.04, Dp, 0, Hc, 0));
    b.add(M.paint2, boxG(0.03, Hc, Dp, -W / 2 + 0.015, Hc / 2, 0)); b.add(M.paint2, boxG(0.03, Hc, Dp, W / 2 - 0.015, Hc / 2, 0));
    b.add(M.paint2, boxG(W, Hc, 0.03, 0, Hc / 2, -Dp / 2 + 0.015));
    b.add(M.steelD, boxG(W - 0.08, 0.1, Dp, 0, 0.05, 0));          // plinth
    b.add(M.insul, boxG(W - 0.1, Hc - 0.2, 0.012, 0, Hc / 2, -Dp / 2 + 0.04)); // mounting plate
    // IGBT converter module with heatsink fins, DC-link capacitors, line reactor, contactor, busbars
    b.add(M.dark, boxG(0.5, 0.55, 0.12, -0.2, 1.3, -Dp / 2 + 0.11));
    for (let i = 0; i < 14; i++) b.add(M.alu, boxG(0.012, 0.5, 0.1, -0.42 + i * 0.032, 1.3, -Dp / 2 + 0.2));
    b.add(M.plastic, boxG(0.46, 0.18, 0.1, -0.2, 1.64, -Dp / 2 + 0.11));
    for (let i = 0; i < 3; i++) b.add(M.capBlue, cylY(0.06, 0.55, 0.9, 0.08 + i * 0.16, -Dp / 2 + 0.14, 18));
    for (let i = 0; i < 3; i++) { b.add(M.lam, boxG(0.12, 0.14, 0.08, -0.35 + i * 0.15, 0.62, -Dp / 2 + 0.1)); b.add(M.copperE, cylY(0.05, 0.55, 0.7, -0.35 + i * 0.15, -Dp / 2 + 0.1, 16)); }
    for (let i = 0; i < 3; i++) b.add(M.copper, boxG(0.02, 0.5, 0.01, -0.48 + i * 0.03, 1.0, -Dp / 2 + 0.05));
    b.add(M.dark, boxG(0.5, 0.1, 0.1, 0.0, 1.0, -Dp / 2 + 0.1));
    for (let i = 0; i < 4; i++) b.add(M.plastic, boxG(0.07, 0.12, 0.09, 0.28 + i * 0.09, 1.6, -Dp / 2 + 0.1));
    b.add(M.copper, boxG(0.5, 0.01, 0.012, 0.0, 0.5, -Dp / 2 + 0.05));
    b.build(cabG);
    // door
    doorHinge.position.set(-W / 2, 0, Dp / 2);
    const d = new Bucket();
    d.add(M.paint2, boxG(W - 0.02, Hc - 0.1, 0.03, (W - 0.02) / 2, Hc / 2, 0));
    d.add(M.black, boxG(0.12, 0.2, 0.012, 0.9, 1.4, 0.022));
    d.add(M.glow, boxG(0.08, 0.04, 0.004, 0.9, 1.43, 0.03));
    d.add(M.steelD, cylY(0.015, 1.0, 1.15, 1.08, 0.04, 8));
    d.build(doorHinge);
    inst(new THREE.CylinderGeometry(0.02, 0.02, 0.05, 8).rotateX(Math.PI / 2), M.steelD, doorHinge, [{ p: [1.0, 0.95, 0.03] }]);
    // pad-mount transformer
    const t = new Bucket(), tg = group(fixedG); tg.position.copy(TRF); tg.rotation.y = -0.5;
    t.add(M.concrete, boxG(1.9, 0.12, 1.5, 0, 0.06, 0)); t.add(M.paint, rbox(1.5, 1.1, 1.1, 0.03, 0, 0.67, 0)); t.add(M.paint2, rbox(1.56, 0.1, 1.16, 0.04, 0, 1.27, 0));
    for (let i = 0; i < 3; i++) { t.add(M.polymer, cylY(0.05, 1.32, 1.52, -0.4 + i * 0.4, 0.2, 14)); t.add(M.steelD, cylY(0.015, 1.52, 1.6, -0.4 + i * 0.4, 0.2, 8)); }
    t.add(M.dark, boxG(0.6, 0.5, 0.02, 0.0, 0.5, 0.56)); t.add(M.red, boxG(0.12, 0.08, 0.004, 0.0, 0.84, 0.566));
    t.build(tg);
  }

  /* ---------- rotor ---------- */
  const rotG = group(rotor);                            // turns about Y
  const sleeveG = group(rotG), hubG = group(rotG), houseTop = group(rotG), capTop = group(rotG), brgTop = group(rotG), brgBot = group(rotG);
  // sleeve (rotating tube) + bearing housings
  {
    const b = new Bucket();
    b.add(M.steelR, lathe([[R_SO, yB0], [R_SO, yT1], [R_SI, yT1], [R_SI, yB0]], 56));
    b.add(M.steelR, ringY(R_SO, 0.66, yB0, yB1, 0, TAU, 48));                         // lower housing (rotating)
    b.add(M.steelR, ringY(R_SO, 0.66, yT0, yT1 - 0.06, 0, TAU, 48));                 // upper housing
    b.add(M.steelD, ringY(R_AX + 0.02, 0.62, yB0 - 0.02, yB0 + 0.02, 0, TAU, 40));    // seal plate bottom
    b.add(M.steelD, ringY(R_SO, 0.82, yB0 - 0.04, yB0, 0, TAU, 48));                  // flange to generator
    b.build(sleeveG);
    inst(boltHead, M.steelD, sleeveG, circle(24, 0.74, yB0 - 0.04, { a0: 0.05 }));
    inst(boltHead, M.steelD, sleeveG, circle(16, 0.58, yB1, { a0: 0.1 }));
    inst(boltHead, M.steelD, sleeveG, circle(16, 0.58, yT0 - 0.0125, { a0: 0.1 }));
    // top cover plate (lifts) with labyrinth seal
    const c = new Bucket();
    c.add(M.steelR, ringY(0.1, 0.66, yT1 - 0.06, yT1 + 0.04, 0, TAU, 48)); c.add(M.steelD, ringY(R_AX + 0.005, 0.4, yT1 + 0.04, yT1 + 0.08, 0, TAU, 40));
    c.build(capTop);
    inst(boltHead, M.steelD, capTop, circle(16, 0.58, yT1 + 0.04 + 0.0125, { a0: 0.1 }));
  }
  const bearing = (parent, y) => {
    const b = new Bucket(), h = 0.2, y0 = y - h / 2;
    b.add(M.steel, ringY(R_AX, 0.335, y0, y0 + h, 0, TAU, 40)); b.add(M.steel, ringY(0.425, R_SI, y0, y0 + h, 0, TAU, 40));
    b.add(M.alu, ringY(0.36, 0.40, y0 + 0.04, y0 + h - 0.04, 0, TAU, 40)); b.add(M.rubber, ringY(0.335, 0.425, y0, y0 + 0.012, 0, TAU, 40)); b.add(M.rubber, ringY(0.335, 0.425, y0 + h - 0.012, y0 + h, 0, TAU, 40));
    b.build(parent);
    const bar = new THREE.CylinderGeometry(0.036, 0.036, 0.16, 10);
    inst(bar, M.steelR, parent, circle(20, 0.38, y, { s: [1, 1, 1] }));
  };
  bearing(brgBot, (yB0 + yB1) / 2); bearing(brgTop, (yT0 + yT1 - 0.06) / 2);
  // hubs at strut levels: plate, gussets, bolt circle; collars for the braces
  {
    const b = new Bucket();
    for (const y of [yS1, yS2]) {
      b.add(M.steelD, ringY(R_SO, 1.0, y - 0.04, y + 0.04, 0, TAU, 48));
      b.add(M.steelR, ringY(R_SO, 0.56, y - 0.2, y + 0.2, 0, TAU, 40));
    }
    for (const y of [yS1 - 1.7, yS2 + 1.7]) b.add(M.steelR, ringY(R_SO, 0.55, y - 0.1, y + 0.1, 0, TAU, 40));
    b.build(hubG);
    for (const y of [yS1, yS2]) inst(boltHead, M.steelD, hubG, circle(24, 0.9, y + 0.04 + 0.0125));
  }

  /* blades, struts, braces — one radial arm per blade (arm.rotation.y = azimuth, inner.position.x = explode offset) */
  const arms = [];
  const foilXZ = (c, k = 1, pts = NACA) => pts.map(([xc, yc]) => [R + yc * c * k, (xc - 0.25) * c * k]);
  const foilXY = (c, k = 1, pts = NACA_S) => pts.map(([xc, yc]) => [(0.25 - xc) * c * k, yc * c * k]);
  for (let i = 0; i < B; i++) {
    const arm = group(rotG); arm.rotation.y = TAU * i / B;
    const bl = group(arm), st = group(arm), br = group(arm);
    // blade
    const b = new Bucket();
    const shell = foilXZ(C), tip = foilXZ(C, 1.05), band = foilXZ(C, 1.012);
    b.add(M.paint2, prismXZ(shell, null, Y0, H));
    b.add(M.paint, prismXZ(tip, null, YT, 0.02)); b.add(M.paint, prismXZ(tip, null, Y0 - 0.02, 0.02));
    b.add(M.red, prismXZ(band, null, YT - 0.55, 0.55)); b.add(M.red, prismXZ(band, null, Y0, 0.4));
    for (const y of [yS1, yS2]) b.add(M.steelD, prismXZ(foilXZ(C, 1.1), null, y - 0.22, 0.44));      // strut clamp collar
    b.build(bl);
    // struts: aerofoil-section arms, root bracket, tip lug
    const s = new Bucket(), SC = 0.5, r0 = 1.0, r1 = R - 0.16;
    for (const y of [yS1, yS2]) {
      s.add(M.paint2, prismXY(foilXY(SC), null, r0, r1 - r0).rotateY(Math.PI / 2).translate(0, y, 0));
      s.add(M.steelD, boxG(0.22, 0.34, 0.5, r0 + 0.1, y, 0)); s.add(M.steelD, boxG(0.2, 0.3, 0.22, r1 - 0.06, y, 0));
    }
    s.build(st);
    // braces (tension tubes) from sleeve collar to the strut at 0.55 R
    const bb = new Bucket(), rb = 0.55 * R;
    bb.add(M.galv, cylAx(0.035, V3(0.56, yS1 - 1.7, 0), V3(rb, yS1 - 0.08, 0), 10));
    bb.add(M.galv, cylAx(0.035, V3(0.56, yS2 + 1.7, 0), V3(rb, yS2 + 0.08, 0), 10));
    bb.add(M.steelD, boxG(0.12, 0.12, 0.12, rb, yS1 - 0.07, 0)); bb.add(M.steelD, boxG(0.12, 0.12, 0.12, rb, yS2 + 0.07, 0));
    bb.build(br);
    arms.push({ arm, bl, st, br });
  }
  // blade section inset (step 2): shell, spar tube, rib web, trailing-edge bond
  const sect = group(fixedG);
  {
    const k = 5.0, b = new Bucket(), pts = naca4('0018', 40).map(([x, y]) => [(0.25 - x) * C * k, y * C * k]);
    const inner = pts.map(([x, y]) => [x * 0.9, y * 0.82]);
    b.add(M.paint2, prismXY(pts, [inner.slice().reverse()], 0, 0.5));
    b.add(M.steelR, ringY(0.13, 0.18, -0.23, 0.23, 0, TAU, 28).rotateX(Math.PI / 2).translate(0, 0, 0.25)); // spar tube at quarter chord, axis along Z
    b.add(M.alu, boxG(0.03, 0.3, 0.46, 0.42, 0, 0.25));                       // web behind the spar
    b.add(M.alu, boxG(0.9, 0.012, 0.46, -0.9, 0, 0.25));                      // mid-chord stiffener
    b.add(M.red, boxG(0.2, 0.05, 0.46, -1.25, 0, 0.25));                      // trailing-edge bond
    b.build(sect);
    sect.position.set(-14.5, Y0 + H / 2 + 0.5, 0); sect.rotation.y = 0.38; sect.scale.setScalar(1.8);
  }

  /* generator (outer shape; the axial-flux machine itself is model T5) */
  const genOff = group(fixedG), genRot = group(genOff), brakeG = group(fixedG);
  {
    const b = new Bucket(), Ro = G.Do / 2 + 0.08;
    b.add(M.paint, lathe([[R_SO, yG0], [Ro - 0.04, yG0], [Ro, yG0 + 0.04], [Ro, yG1 - 0.04], [Ro - 0.04, yG1], [R_SO, yG1]], 64));
    b.add(M.steelR, ringY(0.4, Ro - 0.02, yG0 - 0.012, yG0, 0, TAU, 64)); b.add(M.steelR, ringY(0.5, Ro - 0.02, yG1, yG1 + 0.012, 0, TAU, 64));
    b.add(M.steelD, ringY(0.18 + R_AX, 0.58, yG0 - 0.05, yG0, 0, TAU, 40));
    // brake disc with rotating hub bell
    b.add(M.steel, ringY(0.44, 0.80, yBk, yBk + 0.035, 0, TAU, 64)); b.add(M.steelD, lathe([[0.4, yG0 - 0.05], [0.4, yBk + 0.035], [0.46, yBk + 0.035], [0.46, yBk], [0.5, yBk], [0.5, yG0 - 0.05]], 40));
    b.build(genRot);
    const fins = [], vent = [];
    for (let i = 0; i < 32; i++) { const a = TAU * i / 32, r = Ro - 0.2; fins.push({ p: [r * Math.cos(a) * 0.9, yG1 + 0.012 + 0.016, -r * Math.sin(a) * 0.9], r: [0, a, 0] }); }
    inst(boxG(0.34, 0.032, 0.03, 0, 0, 0).translate(0.0, 0, 0), M.alu, genRot, fins);
    for (let i = 0; i < 48; i++) { const a = TAU * i / 48; vent.push({ p: [0.62 * Math.cos(a), yBk + 0.0175, -0.62 * Math.sin(a)] }); }
    inst(new THREE.CylinderGeometry(0.017, 0.017, 0.037, 10), M.black, genRot, vent);
    inst(boltHead, M.steelD, genRot, circle(24, 0.74, yG1 + 0.012 + 0.0125, { a0: 0.05 }));
    inst(boltHead, M.steelD, genRot, circle(24, Ro - 0.07, yG0 - 0.012 - 0.0125 + 0.0, { a0: 0.05 }));
    // caliper bracket and caliper (fixed): radially out in +z
    const c = new Bucket();
    c.add(M.steelD, boxG(0.16, 0.2, 0.14, 0, yFl + 0.1, 0.72)); c.add(M.steelD, boxG(0.2, 0.05, 0.18, 0, yFl + 0.02, 0.72));
    c.add(M.red, rbox(0.2, 0.26, 0.22, 0.02, 0, yBk + 0.02, 0.72)); c.add(M.steelD, cylY(0.04, yBk + 0.14, yBk + 0.3, 0, 0.72, 14)); c.add(M.black, boxG(0.12, 0.012, 0.07, 0, yBk - 0.035, 0.72)); c.add(M.black, boxG(0.12, 0.012, 0.07, 0, yBk + 0.075, 0.72));
    c.add(M.black, tube([V3(0, yBk + 0.3, 0.72), V3(0.1, yBk + 0.28, 0.5), V3(0.25, yFl + 0.5, 0.35)], 0.014, 16, 6));
    c.build(brakeG);
  }

  /* wind ring, relative-flow arrows */
  const ringG = group(fixedG), flowG = group(fixedG);
  const NR = 12, RR = 11.5, yMid = Y0 + H / 2 + 0.5;
  const ringA = [];
  for (let i = 0; i < NR; i++) {
    const a = TAU * i / NR, g = group(ringG);
    const p0 = V3(RR * Math.cos(a), yMid, -RR * Math.sin(a)), dir = V3(-Math.cos(a), 0, Math.sin(a));
    mesh(arrowG(p0, p0.clone().addScaledVector(dir, 3.4), 0.1), M.glowBlue, g, false);
    ringA.push({ a, g });
  }
  const flows = Array.from({ length: B }, () => { const m = new THREE.MeshBasicMaterial({ color: 0x6aa8ff }); const g = new THREE.Mesh(arrowG(V3(0, 0, 0), V3(1, 0, 0), 0.03), m); flowG.add(g); return g; });
  const windDir = time => time * 0.35;                // direction the wind blows towards (rad, same convention as azimuth)

  /* ---------- steps ---------- */
  const fmt = (v, d = 1) => num(v, d);
  const steps = [
    { title: L('Kapalı türbin', 'Closed turbine'), meta: L(`R = ${fmt(R)} m · H = ${fmt(H, 0)} m`, `R = ${fmt(R)} m · H = ${fmt(H, 0)} m`),
      text: L(`50 kW'lık H-Darrieus rotoru, 11,5 m yükseklikteki bir mastın başında döner; altta doğrudan sürüşlü jeneratör, mast dibinde dönüştürücü dolabı vardır. Rüzgâr hangi yönden eserse essin rotor aynı yöne döner, yaw sistemi yoktur. Süpürülen alan 2RH = ${fmt(A, 0)} m².`,
        `The 50 kW H-Darrieus rotor turns on top of a mast with its lowest blade point 11.5 m above ground; the direct-drive generator sits under it and the converter cabinet at the mast foot. The rotor accepts wind from any direction, so there is no yaw system. Swept area 2RH = ${fmt(A, 0)} m².`),
      cam: { tgt: [2, 12.5, 0], d: 74, az: 28, el: 8 } },
    { title: L('Kanatlar', 'Blades'), meta: L(`${B} kanat · NACA 0018 · kord ${fmt(C, 2)} m`, `${B} blades · NACA 0018 · chord ${fmt(C, 2)} m`),
      text: L(`Üç düz, sabit kordlu kanat (${fmt(H, 0)} m boy) mast eksenine paralel durur; katılık σ = Nc/R = ${fmt(sigma, 3)}. Her kanat kolların bağlandığı yerde kelepçe bileziği, uçlarda kapak ve kırmızı işaret bandı taşır; yanda 5 kat büyütülmüş kesit: kabuk, çeyrek kordda taşıyıcı boru, gövde ve firar kenarı yapıştırması (tipik).`,
        `Three straight constant-chord blades (${fmt(H, 0)} m long) stand parallel to the mast axis; solidity σ = Nc/R = ${fmt(sigma, 3)}. Each carries clamp collars where the struts join, tip caps and a red marking band. The inset shows the section at 5×: skin, spar tube at quarter chord, web and trailing-edge bond (typical).`),
      cam: { tgt: [-2, 17, 0], d: 66, az: 22, el: 10 } },
    { title: L('Kollar', 'Struts'), meta: L('2 seviye · NACA 0030', '2 levels · NACA 0030'),
      text: L(`Her kanat, boyunun yaklaşık %14'ü ve %86'sında (yS = ${fmt(1.8, 1)} m içeride) aerodinamik kesitli iki kolla göbeğe bağlanır; kordu 0,5 m, kalınlık %30 (tipik). Kol sürükleme kaybı yapar ama kanatları R = ${fmt(R)} m'de tutan eğilme yükünü taşır; çapraz tijler kolları göbeğe asar.`,
        `Each blade is tied to a hub by two aerofoil-section struts at about 14 % and 86 % of its length (1.8 m in from the ends); chord 0.5 m, 30 % thick (typical). They cost some drag but carry the bending that holds the blades at R = ${fmt(R)} m; diagonal tension tubes hang them from the hub.`),
      cam: { tgt: [0, 16.5, 0], d: 44, az: 38, el: 24 } },
    { title: L('Dönen tüp ve göbekler', 'Rotating tube and hubs'), meta: L('Ø 0,98 m manşon', 'Ø 0.98 m sleeve'),
      text: L(`Ortadaki manşon (dönen tüp) rotorun tüm yükünü iki yatağa aktarır; içinden mastın sabit ekseni geçer (ölü akslı düzen). Kol göbekleri manşona cıvata halkasıyla bağlıdır ve yalnız burulma ile eksenel yük taşır. Manşon şeffaflaştırıldı: içte Ø ${fmt(2 * R_AX * 100, 0)} cm sabit aks görünür.`,
        `The central sleeve (rotating tube) carries the whole rotor to two bearings, with the fixed mast axle running through it (dead-axle layout). The strut hubs are bolted to the sleeve and carry torque and axial load. The sleeve is shown translucent, with the Ø ${fmt(2 * R_AX * 100, 0)} cm fixed axle inside.`),
      cam: { tgt: [0, 16.8, 0], d: 46, az: 40, el: 8 } },
    { title: L('Yataklar', 'Bearings'), meta: L('üst ve alt yatak yuvası', 'upper and lower bearing housing'),
      text: L(`Üst ve alt yatak yuvalarında sabit aksı saran silindirik makaralı yataklar vardır; alt yatak ağırlığı, üst yatak yalnızca yatay yükü karşılar. Kapak ve yatak yukarı çekilmiş görünür: iç bilezik akstan, dış bilezik manşondan döner. Rotor kütlesi ~ 3–4 t (tipik) olarak düşünülmüştür.`,
        `Both bearing housings hold cylindrical roller bearings around the fixed axle; the lower one carries the weight, the upper one only horizontal load. The cover and bearings are drawn pulled out: the inner ring sits on the axle, the outer ring in the sleeve. A rotor mass of about 3–4 t (typical) is assumed.`),
      cam: { tgt: [0, 24.9, 0], d: 9.5, az: 35, el: 20 } },
    { title: L('Disk fren', 'Disc brake'), meta: L('durdurma ve park', 'stop and park'),
      text: L(`Mekanik disk fren jeneratörün altındaki Ø 0,8 m diske etki eder; kaliper mast flanşındaki braketle sabittir. Aşırı rüzgârda veya şebeke kaybında rotoru durdurur, bakımda kilitler. 67 d/dk'dan elektrikle de önce yavaşlatılır, fren yalnız son hızı alır.`,
        `The mechanical disc brake acts on a Ø 0.8 m disc under the generator; the caliper is held by a bracket on the mast head flange. It stops the rotor in over-speed or grid loss and locks it for maintenance. The converter first slows it electrically from 67 rpm, so the brake takes only the last part.`),
      cam: { tgt: [0.4, 9.5, 0.3], d: 7.5, az: 50, el: 12 } },
    { title: L('Doğrudan sürüşlü KMSG', 'Direct-drive PMSG'), meta: L(`${G.poles} kutup · ${fmt(G.Do, 2)} m`, `${G.poles} poles · ${fmt(G.Do, 2)} m`),
      text: L(`Eksenel akılı KMSG manşonun altında, sabit aksın etrafında durur: dış rotor kabuğu manşonla döner, stator mast başına bağlıdır. Dişli kutusu yoktur; ${num(D.nRated, 0)} d/dk'da ${num(G.poles / 2, 0)} kutup çifti f = ${num(fRated, 1)} Hz verir. Ayrıntısı T5 modelindedir.`,
        `The axial-flux PMSG sits under the sleeve around the fixed axle: the outer rotor shell turns with the sleeve, the stator is fixed to the mast head. There is no gearbox; ${num(D.nRated, 0)} rpm with ${num(G.poles / 2, 0)} pole pairs gives f = ${num(fRated, 1)} Hz. Details are in model T5.`),
      cam: { tgt: [1.4, 9.5, 0], d: 11, az: 36, el: 14 } },
    { title: L('Dönüştürücü ve şebeke', 'Converter and grid'), meta: L('400 V, tam ölçekli', '400 V, full-scale'),
      text: L(`Üç faz kablo mastın dışından inip dibindeki dolaba girer; dolapta makine tarafı doğrultucu, DA bara kondansatörleri, evirici ve filtre reaktörü vardır. Çıkış ${num(G.VLL, 0)} V'luk şebeke tarafı, yandaki pad-mount trafoyla orta gerilime bağlanır (tipik). Güç: ≈ ${fmt(PEL / 1e3, 0)} kW elektrik, anma 50 kW.`,
        `The three-phase cable runs down the outside of the mast into the cabinet at its foot: machine-side rectifier, DC-link capacitors, inverter and filter reactor. The ${num(G.VLL, 0)} V output goes to a pad-mount transformer next to it for the medium-voltage connection (typical). Power at ${U} m/s: about ${fmt(PEL / 1e3, 0)} kW electrical, rated 50 kW.`),
      cam: { tgt: [2.8, 1.2, 1.4], d: 11, az: 55, el: 10 } },
    { title: L('Rüzgâr yönünden bağımsızlık', 'Independent of wind direction'), meta: L(`λ = ${fmt(2 * Math.PI * D.nRated / 60 * R / U, 1)} · α_maks ≈ ${fmt(Math.atan(1 / Math.sqrt((2 * Math.PI * D.nRated / 60 * R / U) ** 2 - 1)) * 180 / Math.PI, 0)}°`, `λ = ${fmt(2 * Math.PI * D.nRated / 60 * R / U, 1)} · α_max ≈ ${fmt(Math.atan(1 / Math.sqrt((2 * Math.PI * D.nRated / 60 * R / U) ** 2 - 1)) * 180 / Math.PI, 0)}°`),
      text: L('Halka, rüzgârın her yönden gelebileceğini gösterir; rotor yön aramaz. Her kanatta oklar, kanadın gördüğü bağıl akışı verir: devir başına bir kez hücum açısı + ve − değer alır, renk büyüdükçe kırmızıya döner. Bu salınım tork dalgalanması ve yorulma yükünün kaynağıdır.',
        'The ring shows that wind may come from any direction; the rotor never has to find it. The arrows on each blade are the relative flow it sees: once per revolution the angle of attack swings through + and −, and the colour turns red as it grows. This swing is the source of torque ripple and fatigue load.'),
      cam: { tgt: [0, 16.5, 0], d: 64, az: 20, el: 38 } },
    { title: L('Toplu görünüm', 'Full view'), meta: L(`${num(D.nRated, 0)} d/dk · ${fmt(U, 0)} m/s`, `${num(D.nRated, 0)} rpm · ${fmt(U, 0)} m/s`),
      text: L(`Rüzgârdan elektriğe zincir: kanat → kol → manşon → doğrudan sürüş KMSG → dönüştürücü → trafo. Cp = ${fmt(D.CpMax, 2)} ve η = ${fmt(D.eta, 2)} ile ${U} m/s'de ≈ ${fmt(PAERO / 1e3, 0)} kW aerodinamik, ≈ ${fmt(PEL / 1e3, 0)} kW elektrik hesaplanır; anma gücü 50 kW'a sınırlanır.`,
        `The chain from wind to grid: blade → strut → sleeve → direct-drive PMSG → converter → transformer. With Cp = ${fmt(D.CpMax, 2)} and η = ${fmt(D.eta, 2)} the rotor gives about ${fmt(PAERO / 1e3, 0)} kW aerodynamic, ${fmt(PEL / 1e3, 0)} kW electrical at ${U} m/s; the rated power is capped at 50 kW.`),
      cam: { tgt: [2, 12.5, 0], d: 74, az: 40, el: 10 } }
  ];

  /* ---------- labels ---------- */
  const bladeW = i => () => { const a = state.theta + TAU * i / B; return V3(R * Math.cos(a), Y0 + H * 0.78, -R * Math.sin(a)); };
  const labels = [
    { at: [0.7, 6, 0.2], text: L('Boru mast', 'Tubular mast'), k0: 0, k1: 0, dx: -70, dy: 20 },
    { at: [0, 20, 0], text: L('Dönen tüp', 'Rotating tube'), k0: 0, k1: 0, dx: -80, dy: -10 },
    { at: bladeW(0), text: L('Kanat', 'Blade'), k0: 0, k1: 0, dx: 70, dy: -30 },
    { at: [2, 0.2, 2], text: L('Temel', 'Foundation'), k0: 0, k1: 0, dx: -70, dy: 20 },
    { at: [3.2, 1.9, 1.4], text: L('Dönüştürücü dolabı', 'Converter cabinet'), k0: 0, k1: 0, dx: 70, dy: -35 },
    { at: [0, 9.45, 0.78], text: L('KMSG', 'PMSG'), k0: 0, k1: 0, dx: -60, dy: -25 },
    { at: [7.0, Y0 + H / 2, 0], text: L('Düz kanat NACA 0018', 'Straight blade, NACA 0018'), k0: 1, k1: 1, dx: 60, dy: -30 },
    { at: [10.2, Y0 + 0.2, 0], text: L('Uç kapağı', 'Tip cap'), k0: 1, k1: 1, dx: 50, dy: 40 },
    { at: [10.2, yS2, 0], text: L('Kol kelepçesi', 'Strut collar'), k0: 1, k1: 1, dx: 60, dy: -10 },
    { at: () => sect.localToWorld(V3(-0.9, 0.2, 0.25)), text: L('Kesit ×5: taşıyıcı boru', 'Section ×5: spar tube'), k0: 1, k1: 1, dx: -40, dy: 50 },
    { at: [3.2, yS1, 0], text: L('Aerodinamik kol', 'Aerofoil strut'), k0: 2, k1: 2, dx: 60, dy: 30 },
    { at: [1.5, yS1 - 0.85, 0], text: L('Çapraz tij', 'Tension tube'), k0: 2, k1: 2, dx: -50, dy: 30 },
    { at: [0.8, yS2, 0], text: L('Kol göbeği', 'Strut hub'), k0: 2, k1: 3, dx: -70, dy: -30 },
    { at: [0, 18.5, 0.49], text: L('Manşon Ø 0,98 m', 'Sleeve Ø 0.98 m'), k0: 3, k1: 3, dx: 80, dy: 10 },
    { at: [0, 15.5, 0.0], text: L('Sabit aks Ø 0,6 m', 'Fixed axle Ø 0.6 m'), k0: 3, k1: 3, dx: -80, dy: 0 },
    { at: [0.52, 22.7, 0], text: L('Göbek plakası', 'Hub plate'), k0: 3, k1: 3, dx: 70, dy: -35 },
    { at: worldOf(brgTop, 0.38, (yT0 + yT1) / 2, 0), text: L('Makaralı yatak', 'Roller bearing'), k0: 4, k1: 4, dx: 70, dy: -20 },
    { at: worldOf(capTop, 0.5, yT1, 0), text: L('Yatak kapağı', 'Bearing cover'), k0: 4, k1: 4, dx: 70, dy: -50 },
    { at: [0.55, 24.7, 0], text: L('Üst yatak yuvası', 'Upper housing'), k0: 4, k1: 4, dx: -80, dy: 20 },
    { at: [0.2, yAx + 0.2, 0], text: L('Hav. işığı', 'Beacon'), k0: 4, k1: 4, dx: -60, dy: -30 },
    { at: worldOf(brakeG, 0, yBk + 0.1, 0.8), text: L('Fren kaliperi', 'Brake caliper'), k0: 5, k1: 5, dx: 70, dy: -40 },
    { at: [0.0, yBk + 0.02, -0.8], text: L('Fren diski Ø 0,8 m', 'Brake disc Ø 0.8 m'), k0: 5, k1: 5, dx: -70, dy: -10 },
    { at: worldOf(brgBot, 0.38, (yB0 + yB1) / 2, 0), text: L('Alt yatak', 'Lower bearing'), k0: 5, k1: 5, dx: 70, dy: -20 },
    { at: [0, yFl + 0.3, 0.7], text: L('Mast başı flanşı', 'Mast head flange'), k0: 5, k1: 5, dx: -70, dy: 40 },
    { at: worldOf(genOff, 0.82, (yG0 + yG1) / 2, 0), text: L('Jeneratör gövdesi', 'Generator housing'), k0: 6, k1: 6, dx: 70, dy: -20 },
    { at: [0.5, yFl + 0.3, 0], text: L('Stator taşıyıcı (sabit)', 'Stator carrier (fixed)'), k0: 6, k1: 6, dx: -90, dy: 20 },
    { at: [0, yFl + 2, 0.3], text: L('Sabit aks', 'Fixed axle'), k0: 6, k1: 6, dx: -80, dy: -30 },
    { at: [mastR(8.4) + 0.3, 8.5, 0], text: L('Kablo rakoru', 'Cable gland'), k0: 6, k1: 6, dx: -70, dy: 20 },
    { at: worldOf(cabG, 0, 1.0, -0.2), text: L('Evirici / IGBT', 'Inverter / IGBT'), k0: 7, k1: 7, dx: -60, dy: -40 },
    { at: worldOf(cabG, 0.15, 0.72, -0.2), text: L('DA bara kondansatörleri', 'DC-link capacitors'), k0: 7, k1: 7, dx: -60, dy: 30 },
    { at: [mastR(3) + 0.06, 3, 0], text: L('Güç kablosu', 'Power cable'), k0: 7, k1: 7, dx: -70, dy: 0 },
    { at: [TRF.x, 1.5, TRF.z], text: L('Şebeke trafosu', 'Grid transformer'), k0: 7, k1: 7, dx: 60, dy: -30 },
    { at: [RR, yMid, 0], text: L('Rüzgâr her yönden', 'Wind from any side'), k0: 8, k1: 8, dx: 60, dy: -30 },
    { at: () => flows[0].position.clone(), text: L('Bağıl akış (α)', 'Relative flow (α)'), k0: 8, k1: 8, dx: -60, dy: -30 },
    { at: bladeW(1), text: L('Kanat, devirde bir tur', 'Blade, one lap per turn'), k0: 8, k1: 8, dx: 60, dy: -20 },
    { at: [-0.6, Y0 + H + 0.9, 0], text: L('Üst yatak', 'Upper bearing'), k0: 9, k1: 9, dx: -70, dy: -10 },
    { at: [R, Y0 + H * 0.3, 0.4], text: L('Kanatlar', 'Blades'), k0: 9, k1: 9, dx: 60, dy: -30 },
    { at: [0.2, 9.45, 0.8], text: L('Doğrudan sürüş KMSG', 'Direct-drive PMSG'), k0: 9, k1: 9, dx: -70, dy: 10 },
    { at: [3.2, 1.9, 1.4], text: L('Dönüştürücü', 'Converter'), k0: 9, k1: 9, dx: 70, dy: -35 }
  ];

  /* ---------- state and pose ---------- */
  const state = { theta: 0, last: null };
  let sleeveOp = -1;
  const radial = (g, off) => { g.position.x = off; };
  const tmp = V3();
  const col = new THREE.Color();
  function apply(s, time) {
    const dt = state.last === null ? 0 : time - state.last; state.last = time;
    if (dt > 0 && dt < 0.2) state.theta += prm.rpm * TAU / 60 * SLOW * dt;
    rotG.rotation.y = state.theta;
    genRot.rotation.y = state.theta;
    const back = 1 - sstep(0, 1, P(s, 8));              // 1 until the move into step 9 reassembles everything
    const p2 = sstep(0, 1, P(s, 1)) * back, p3 = sstep(0, 1, P(s, 2)) * back, p5 = sstep(0, 1, P(s, 4)) * back;
    const p6 = sstep(0, 1, P(s, 5)) * back, p7 = sstep(0, 1, P(s, 6)) * back, p8 = sstep(0, 1, P(s, 7)) * back;
    for (const a of arms) { radial(a.bl, 3.2 * p2); radial(a.st, 1.9 * p3); }
    fade(sect, sstep(0, 0.8, P(s, 1)) * (1 - sstep(0.2, 1, P(s, 2))));
    const so = 1 - 0.72 * sstep(0, 1, P(s, 3)) * back;
    if (Math.abs(so - sleeveOp) > 0.004) { fade(sleeveG, so); sleeveOp = so; }
    brgTop.position.y = 1.3 * p5; brgBot.position.y = 1.0 * p5; capTop.position.y = 2.5 * p5;
    brakeG.position.z = 1.6 * p6;
    genOff.position.x = 3.0 * p7;
    doorHinge.rotation.y = -1.9 * p8;
    // wind ring and relative flow
    const pw = sstep(0, 0.6, P(s, 8)), pe = pw * (1 - 0.6 * sstep(0, 1, P(s, 9)));
    const psi = windDir(time), wv = V3(Math.cos(psi), 0, -Math.sin(psi));
    ringA.forEach(({ a, g }) => { const w = Math.max(0, Math.cos(a - (psi + Math.PI))); fade(g, pe * (0.12 + 0.88 * w * w)); });
    ringG.visible = pe > 0.01;
    const om = prm.rpm * TAU / 60, vt = om * R;
    flows.forEach((f, i) => {
      const a = state.theta + TAU * i / B, rh = V3(Math.cos(a), 0, -Math.sin(a)), th = V3(-Math.sin(a), 0, -Math.cos(a));
      const W = wv.clone().multiplyScalar(U).addScaledVector(th, -vt), len = W.length();
      const al = Math.atan2(W.dot(rh), -W.dot(th)), dirW = W.clone().normalize();
      const L2 = 0.07 * len, pos = V3(R * Math.cos(a), yMid, -R * Math.sin(a)).addScaledVector(dirW, -L2);
      f.position.copy(pos); f.rotation.set(0, Math.atan2(-dirW.z, dirW.x), 0); f.scale.setScalar(L2);
      f.material.color.setHSL(0.58 * (1 - clamp(Math.abs(al) / (16 * Math.PI / 180), 0, 1)), 0.85, 0.6);
      f.visible = pe > 0.02;
      f.userData.al = al;
    });
    state.psi = psi;
  }
  const live = (s, time) => {
    const om = prm.rpm * TAU / 60, vt = om * R, lam = vt / U, out = [
      { k: L('devir', 'speed'), v: `${num(prm.rpm, 0)} ${'rpm'}` },
      { k: L('uç hızı', 'tip speed'), v: `${num(vt, 1)} m/s` },
      { k: L(`λ (${U} m/s)`, `λ (${U} m/s)`), v: num(lam, 2) }];
    if (s > 7.6) out.push({ k: L('α maks.', 'α max'), v: `${num(Math.atan(1 / Math.sqrt(Math.max(lam * lam - 1, 1e-6))) * 180 / Math.PI, 1)}°` });
    if (s > 7.6) out.push({ k: L('rüzgâr yönü', 'wind towards'), v: `${num(((windDir(time) * 180 / Math.PI) % 360 + 360) % 360, 0)}°` });
    out.push({ k: L('gösterim', 'display'), v: { tr: `×${SLOW} yavaş`, en: `×${SLOW} slow` } });
    return out;
  };
  return {
    title: L('T2: 50 kW dikey eksenli (H-Darrieus) KMSG türbini', 'T2: 50 kW vertical-axis (H-Darrieus) PMSG turbine'), unit: 1, root, steps, labels,
    apply, animated: () => true, live,
    setParams(p) { if (p && p.rpm != null) prm.rpm = clamp(+p.rpm || D.nRated, 0, 120); }
  };
}

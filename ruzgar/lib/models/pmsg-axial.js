// T5 — 50 kW axial-flux PMSG, double rotor, coreless stator. Dead-axle layout (fixed hollow axle, rotating can),
// the same arrangement the VAWT model (T2) shows from outside. Axis = +Y, stack drawn about y = 0.
// Sizes from DESIGN.pmsgA; winding turns and air-gap flux are computed below (first estimate, typical factors marked).
import { DESIGN } from '../design.js';
import { num } from '../i18n.js';

export default function build(K, opts = {}) {
  const { THREE, M, group, mesh, cylY, ringY, lathe, prismXZ, arrowG, tube, boxG, Bucket, fade, worldOf, P, sstep, clamp, L, V3, TAU } = K;
  const G = DESIGN.pmsgA, N_RATED = DESIGN.vawt.nRated;
  const prm = { rpm: N_RATED };

  /* ---------- design numbers ---------- */
  const NP = G.poles, NC = G.coils, PP = NP / 2;
  const R_OUT = 0.70, R_IN = 0.42;                              // active magnet radii (Do = 1.40 m outer, Di = 0.84 m inner)
  const hm = G.hm, stT = 0.018, mg = 0.0025;                    // magnet thickness, stator thickness, mechanical clearance per side
  const gMag = stT + 2 * mg;                                    // magnet-to-magnet air gap
  const MU_R = 1.05, ALPHA = 0.88, KW = 0.945;                  // recoil permeability, magnet arc fraction, winding factor of 24 coils / 32 poles (typical)
  const Bg = G.Br / (1 + MU_R * gMag / (2 * hm));               // air-gap flux density (magnetic circuit with unity-permeance iron)
  const tauM = TAU / NP, tauC = TAU / NC;
  const Amag = 0.5 * ALPHA * tauM * (R_OUT ** 2 - R_IN ** 2);   // area of one magnet face
  const Phi = Bg * Amag;                                        // flux per pole
  const fRated = PP * N_RATED / 60, Eph = G.VLL / Math.sqrt(3), cps = NC / 3;
  const Nt = Math.round(Eph / (cps * 4.44 * fRated * Phi * KW));  // turns per coil (coils of a phase in series)
  const EphCalc = cps * 4.44 * fRated * Phi * KW * Nt, ELLcalc = EphCalc * Math.sqrt(3);
  const magMass = 2 * NP * Amag * hm * 7500;

  /* ---------- helpers ---------- */
  const dummy = new THREE.Object3D();
  const inst = (geo, mat, parent, list) => {
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((m, i) => { dummy.position.set(...m.p); dummy.rotation.set(...(m.r || [0, 0, 0])); dummy.scale.setScalar(m.s ?? 1); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); });
    im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; parent.add(im); return im;
  };
  const circle = (n, r, y, a0 = 0) => Array.from({ length: n }, (_, i) => { const a = TAU * i / n + a0; return { p: [r * Math.cos(a), y, -r * Math.sin(a)] }; });
  const polar = (r, a, y) => V3(r * Math.cos(a), y, -r * Math.sin(a));
  const bolt = new THREE.CylinderGeometry(0.0085, 0.0085, 0.009, 6);
  const mid = k => (k + 0.5) * tauM;                            // magnet centre angle
  const cmid = k => (k + 0.5) * tauC;                           // coil centre angle

  /* heights */
  const yS = stT / 2, yM0 = yS + mg, yM1 = yM0 + hm, yI1 = yM1 + 0.015;        // magnet and back-iron levels above the stator
  const yC = yI1 + 0.010, yD = yC;                              // cover plate top
  const R_DRUM = 0.82, R_ID = 0.78, R_AX = 0.30, R_AXI = 0.22, Y_AX = 0.36;

  const EPOXY = M.epoxy.clone(); EPOXY.transparent = true; EPOXY.opacity = 0.5; EPOXY.depthWrite = false;

  /* ---------- scene graph ---------- */
  const root = group();
  const fixedG = group(root), rotG = group(root);
  const canG = group(rotG), lowerD = group(rotG), upperD = group(rotG), lidG = group(rotG), brgU = group(rotG), brgL = group(rotG), fluxG = group(rotG);
  const lowerIron = group(lowerD), lowerMag = group(lowerD), lowerMark = group(lowerD), upperIron = group(upperD), upperMag = group(upperD), upperMark = group(upperD);
  const statG = group(fixedG), coilOne = group(statG), magOne = group(rotG), magMark = group(magOne), magArrow = group(magOne);
  const K_COIL = 18, K_MAG = 24;                                 // the coil and the magnet that are pulled out (front of the view)

  /* axle (fixed, hollow), base flange, spacer sleeve, lock nuts, cable out */
  const spacer = group(fixedG), nutU = group(fixedG), nutL = group(fixedG);
  {
    const b = new Bucket();
    b.add(M.steel, lathe([[R_AXI, -Y_AX], [R_AX, -Y_AX], [R_AX, Y_AX], [R_AXI, Y_AX]], 48));
    b.add(M.steelR, ringY(R_AXI, 0.56, -Y_AX - 0.03, -Y_AX, 0, TAU, 56));                 // mast head flange
    b.add(M.steelR, ringY(R_AX, 0.40, -Y_AX, -Y_AX + 0.025, 0, TAU, 24));
    b.add(M.black, tube([V3(0, -Y_AX - 0.55, 0), V3(0, -Y_AX - 0.1, 0), V3(0, -Y_AX + 0.2, 0)], 0.045, 12, 12));  // 4-core cable out of the hollow axle
    b.build(fixedG);
    inst(bolt, M.steelD, fixedG, circle(12, 0.48, -Y_AX - 0.0045));
    const sp = new Bucket();
    sp.add(M.alu, ringY(R_AX + 0.002, R_AX + 0.035, -0.040, 0.040, 0, TAU, 40)); sp.build(spacer);
    for (const [g, s] of [[nutU, 1], [nutL, -1]]) {
      const n = new Bucket(); n.add(M.steelD, ringY(R_AX + 0.002, R_AX + 0.05, 0, 0.018, 0, TAU, 6).translate(0, s > 0 ? 0 : -0.018, 0));
      n.add(M.black, ringY(R_AX + 0.002, R_AX + 0.036, s > 0 ? 0.018 : -0.026, s > 0 ? 0.026 : -0.018, 0, TAU, 32)); n.build(g);
    }
  }
  /* rotor back-iron discs and magnets */
  {
    for (const [iron, mag, mark, sgn] of [[upperIron, upperMag, upperMark, 1], [lowerIron, lowerMag, lowerMark, -1]]) {
      const b = new Bucket(), m = new Bucket(), mk = new Bucket();
      const y0 = sgn > 0 ? yM1 : -yI1, y1 = sgn > 0 ? yI1 : -yM1;
      b.add(M.steelR, ringY(0.40, R_ID, y0, y1, 0, TAU, 96));
      b.add(M.steelD, ringY(0.40, 0.42, y0, y1, 0, TAU, 96));
      b.build(iron);
      for (let k = 0; k < NP; k++) {
        if (sgn < 0 && k === K_MAG) continue;
        const a0 = k * tauM + tauM * (1 - ALPHA) / 2, a1 = a0 + tauM * ALPHA, ya = sgn > 0 ? yM0 : -yM1, yb = sgn > 0 ? yM1 : -yM0;
        m.add(M.magnet, ringY(R_IN, R_OUT, ya, yb, a0, a1, 4));
        const face = k % 2 === 0 ? (sgn > 0 ? M.magN : M.magS) : (sgn > 0 ? M.magS : M.magN);       // pole facing the gap
        const yf = sgn > 0 ? yM0 - 0.0008 : -yM0, yf2 = sgn > 0 ? yM0 : -yM0 + 0.0008;
        mk.add(face, ringY(R_IN + 0.004, R_OUT - 0.004, yf, yf2, a0 + 0.004, a1 - 0.004, 4));
      }
      m.build(mag); mk.build(mark);
    }
  }
  /* the pulled-out magnet (lower disc, S pole facing the gap): body, pole faces, magnetisation arrow */
  {
    const a0 = K_MAG * tauM + tauM * (1 - ALPHA) / 2, a1 = a0 + tauM * ALPHA, ym = (yM0 + yM1) / 2;
    const b = new Bucket();
    b.add(M.magnet, ringY(R_IN, R_OUT, -yM1, -yM0, a0, a1, 6));
    b.add(M.magS, ringY(R_IN + 0.004, R_OUT - 0.004, -yM0, -yM0 + 0.0008, a0 + 0.004, a1 - 0.004, 6));
    b.add(M.magN, ringY(R_IN + 0.004, R_OUT - 0.004, -yM1 - 0.0008, -yM1, a0 + 0.004, a1 - 0.004, 6));
    b.build(magOne);
    const c = polar(0.56, mid(K_MAG), 0);
    mesh(arrowG(V3(c.x, -yM0 + 0.07, c.z), V3(c.x, -yM1 - 0.075, c.z), 0.0035), M.glow, magArrow, false);
  }
  /* back-iron fixing bolts, covers: lower can (drum + lower cover), lid (upper cover) */
  {
    const b = new Bucket();
    b.add(M.paint, ringY(R_ID, R_DRUM, -yC, yC, 0, TAU, 96));                             // drum
    b.add(M.paint, ringY(0.38, R_DRUM, -yC, -yI1, 0, TAU, 96));                          // lower cover
    b.add(M.paint2, ringY(0.38, 0.52, -yC - 0.030, -yC, 0, TAU, 64));                    // bearing boss
    b.add(M.steelR, ringY(R_ID - 0.002, R_ID + 0.0, -yI1, -yI1 + 0.02, 0, TAU, 8));
    b.build(canG);
    inst(bolt, M.steelD, canG, circle(32, 0.80, -yC - 0.0045, 0.05));
    const rb = []; for (let i = 0; i < 16; i++) { const a = TAU * i / 16; rb.push({ p: [0.62 * Math.cos(a), -yC - 0.0075, -0.62 * Math.sin(a)], r: [0, a, 0] }); }
    inst(boxG(0.34, 0.015, 0.016), M.paint2, canG, rb);
    const l = new Bucket();
    l.add(M.paint, ringY(0.38, R_DRUM, yI1, yC, 0, TAU, 96));
    l.add(M.paint2, ringY(0.38, 0.52, yC, yC + 0.030, 0, TAU, 64));
    l.build(lidG);
    inst(bolt, M.steelD, lidG, circle(32, 0.80, yC + 0.0045, 0.05));
    const rt = []; for (let i = 0; i < 16; i++) { const a = TAU * i / 16; rt.push({ p: [0.62 * Math.cos(a), yC + 0.0075, -0.62 * Math.sin(a)], r: [0, a, 0] }); }
    inst(boxG(0.34, 0.015, 0.016), M.paint2, lidG, rt);
    inst(bolt, M.steelD, lidG, circle(16, 0.46, yC + 0.030 + 0.0045));
    inst(bolt, M.steelD, canG, circle(16, 0.46, -yC - 0.030 - 0.0045));
  }
  /* bearings (deep-groove ball, one per cover boss) */
  const bearing = (parent, yc) => {
    const b = new Bucket(), h = 0.044, y0 = yc - h / 2;
    b.add(M.steel, ringY(R_AX, 0.332, y0, y0 + h, 0, TAU, 40)); b.add(M.steel, ringY(0.348, 0.38, y0, y0 + h, 0, TAU, 40));
    b.add(M.rubber, ringY(0.332, 0.348, y0, y0 + 0.004, 0, TAU, 24)); b.add(M.rubber, ringY(0.332, 0.348, y0 + h - 0.004, y0 + h, 0, TAU, 24));
    b.build(parent);
    inst(new THREE.SphereGeometry(0.0125, 10, 8), M.steelR, parent, circle(16, 0.34, yc));
  };
  bearing(brgU, yC + 0.0075 - 0.0); bearing(brgL, -(yC + 0.0075));
  brgU.position.y = 0; brgL.position.y = 0;

  /* coreless stator: translucent epoxy disc, 24 coils (23 instanced + 1 pulled out), clamp rings */
  const LAY = Math.ceil(Nt / 6), WW = 0.003;                      // layers across the thickness, wire width/height
  const HW = 6.15 * Math.PI / 180, RIc = 0.40, ROc = 0.72;
  const coilGeo = (() => {
    const t = Math.tan(HW), cr = 0.012, parts = [];
    const chamfer = pts => { const o = []; pts.forEach((p, i) => { const q = pts[(i + pts.length - 1) % pts.length], n = pts[(i + 1) % pts.length]; const dq = [q[0] - p[0], q[1] - p[1]], dn = [n[0] - p[0], n[1] - p[1]]; const lq = Math.hypot(...dq), ln = Math.hypot(...dn); const c = Math.min(cr, lq / 3, ln / 3); o.push([p[0] + dq[0] / lq * c, p[1] + dq[1] / lq * c], [p[0] + dn[0] / ln * c, p[1] + dn[1] / ln * c]); }); return o; };
    const trap = off => {
      const uI = RIc + off, uO = ROc - off, d = off / Math.cos(HW);
      return chamfer([[uI, -(uI * t - d)], [uI, uI * t - d], [uO, uO * t - d], [uO, -(uO * t - d)]].reverse());
    };
    for (let j = 0; j < Nt; j++) {
      const layer = Math.floor(j / 6), m = j % 6, y0 = layer * WW;
      parts.push(prismXZ(trap(m * WW), [trap(m * WW + WW * 0.92)], y0, WW * 0.92));
    }
    const g = K.merge(parts);
    return g.translate(0, -LAY * WW / 2, 0);
  })();
  {
    const b = new Bucket();
    const ep = mesh(ringY(R_AX, 0.74, -yS, yS, 0, TAU, 96), EPOXY, statG, false); ep.renderOrder = 2;
    b.add(M.alu, ringY(R_AX + 0.003, 0.40, yS, yS + 0.0035, 0, TAU, 48)); b.add(M.alu, ringY(R_AX + 0.003, 0.40, -yS - 0.0035, -yS, 0, TAU, 48));
    b.build(statG);
    inst(bolt, M.steelD, statG, circle(16, 0.37, yS + 0.0035 + 0.0045));
    const cl = [];
    for (let c = 0; c < NC; c++) if (c !== K_COIL) cl.push({ p: [0, 0, 0], r: [0, cmid(c), 0] });
    inst(coilGeo, M.copperE, statG, cl);
    mesh(coilGeo.clone(), M.copperE, coilOne).rotation.y = cmid(K_COIL);
    // coil leads (inner and outer end) with insulating sleeves
    const ld = new Bucket(), a = cmid(K_COIL), top = LAY * WW / 2;
    const p1 = polar(RIc + 0.008, a + 0.03, 0), p2 = polar(ROc - 0.008, a - 0.03, 0);
    ld.add(M.copper, tube([p1, p1.clone().add(V3(0, 0.03, 0)), polar(0.37, a + 0.06, 0.05)], 0.0022, 12, 6));
    ld.add(M.copper, tube([p2, p2.clone().add(V3(0, 0.03, 0)), polar(0.75, a - 0.07, 0.05)], 0.0022, 12, 6));
    ld.add(M.insul, tube([p1.clone().add(V3(0, 0.02, 0)), polar(0.37, a + 0.06, 0.05)], 0.0033, 8, 8));
    ld.add(M.insul, tube([p2.clone().add(V3(0, 0.02, 0)), polar(0.75, a - 0.07, 0.05)], 0.0033, 8, 8));
    ld.build(coilOne);
  }

  /* flux path over one pole pair: three loops at different radii */
  {
    const a0 = mid(K_MAG), a1 = mid(K_MAG + 1), yv = [yI1 - 0.0075, (yM0 + yM1) / 2, 0];
    const b = new Bucket();
    const cones = [], coneG = new THREE.ConeGeometry(0.016, 0.045, 12);
    const addCone = (pos, dir) => { const m = new THREE.Matrix4().compose(pos, new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), dir.clone().normalize()), V3(1, 1, 1)); cones.push(coneG.clone().applyMatrix4(m)); };
    for (const r of [0.48, 0.56, 0.64]) {
      const pts = [], n = 8;
      const col = (a, ys) => polar(r, a, ys);
      for (const ys of [yv[0], yv[1], yv[2], -yv[1], -yv[0]]) pts.push(col(a0, ys));
      for (let i = 1; i < n; i++) pts.push(col(a0 + (a1 - a0) * i / n, -yv[0]));
      for (const ys of [-yv[0], -yv[1], yv[2], yv[1], yv[0]]) pts.push(col(a1, ys));
      for (let i = 1; i < n; i++) pts.push(col(a1 + (a0 - a1) * i / n, yv[0]));
      const crv = new THREE.CatmullRomCurve3(pts, true, 'centripetal', 0.15);
      b.add(M.glow, new THREE.TubeGeometry(crv, 120, 0.0045, 8, true));
      const am = (a0 + a1) / 2, tg = a => V3(-Math.sin(a), 0, -Math.cos(a));
      addCone(col(a0, 0.0), V3(0, -1, 0)); addCone(col(a1, 0.0), V3(0, 1, 0));
      addCone(col(am, -yv[0]), tg(am)); addCone(col(am, yv[0]), tg(am).negate());
    }
    b.add(M.glow, K.merge(cones));
    b.build(fluxG, { cast: false, recv: false });
  }

  /* ---------- steps ---------- */
  const f1 = (v, d = 1) => num(v, d);
  const steps = [
    { title: L('Birleşik jeneratör', 'Assembled generator'), meta: L(`Ø ${f1(G.Do, 2)} m · ${NP} kutup`, `Ø ${f1(G.Do, 2)} m · ${NP} poles`),
      text: L(`Çekirdeksiz statorlu, çift rotorlu eksenel akılı KMSG, kovanı dönen bir tamburun içinde sabit içi boş akın üzerinde çalışır. Toplam kalınlık yalnızca ≈ ${f1((yC + 0.03) * 200, 0)} cm; dişli kutusu yoktur. ${f1(N_RATED, 0)} d/dk'da ${PP} kutup çifti f = ${f1(fRated, 1)} Hz üretir.`,
        `The double-rotor, coreless-stator axial-flux PMSG runs inside a rotating can on a fixed hollow axle. It is only about ${f1((yC + 0.03) * 200, 0)} cm thick and has no gearbox. At ${f1(N_RATED, 0)} rpm its ${PP} pole pairs give f = ${f1(fRated, 1)} Hz.`),
      cam: { tgt: [0, 0, 0], d: 5.2, az: 30, el: 24 } },
    { title: L('Kapak ve gövde açık', 'Housing and cover off'), meta: L('tambur, kapak, cıvatalar', 'can, lid, bolts'),
      text: L('Üst kapak 32 cıvatayla tambura bağlıdır; ışınsal kaburgalar ince kapağı sertleştirir ve yatak göbeğini taşır. Tambur ve alt kapak rotorun taşıyıcısıdır: iki disk arasındaki çekme kuvveti (tipik olarak birkaç ton) bu kabuk ve statorun kendi kalınlığı ile dengelenir.',
        'The upper cover is held to the can by 32 bolts; radial ribs stiffen the thin plate and carry the bearing boss. The can and the lower cover carry the rotor: the attraction between the two discs (typically several tonnes) is closed through this shell.'),
      cam: { tgt: [0, 0.2, 0], d: 5.2, az: 28, el: 26 } },
    { title: L('Üst rotor diski', 'Upper rotor disc'), meta: L(`${NP} mıknatıs · N/S değişimli`, `${NP} magnets · alternating N/S`),
      text: L(`Çelik geri dönüş diskine ${NP} adet NdFeB sektör mıknatıs yapıştırılmıştır; kutuplar N ve S dönüşümlü sıralanır, her mıknatıs ${f1(hm * 1000, 0)} mm kalınlığında, Br = ${f1(G.Br, 2)} T. Her biri yaklaşık ${f1(Amag * hm * 7500, 1)} kg gelir; ${2 * NP} mıknatısın toplamı ≈ ${f1(magMass, 0)} kg (hesap).`,
        `${NP} sector-shaped NdFeB magnets are bonded to a steel back-iron disc, alternating N and S; each is ${f1(hm * 1000, 0)} mm thick with Br = ${f1(G.Br, 2)} T. One weighs about ${f1(Amag * hm * 7500, 1)} kg; all ${2 * NP} magnets add up to ≈ ${f1(magMass, 0)} kg (computed).`),
      cam: { tgt: [0, 0.4, 0], d: 6.2, az: 22, el: 32 } },
    { title: L('Çekirdeksiz stator', 'Coreless stator'), meta: L(`${NC} bobin · epoksi`, `${NC} coils · epoxy`),
      text: L(`Statorda demir yoktur: ${NC} adet yoğun bobin epoksi reçine içine gömülür, bu yüzden mıknatıs-bobin çekimi ve oluk kaynaklı vuruntu torku sıfıra yakındır. Diskin kalınlığı ${f1(stT * 1000, 0)} mm; bobinler 3 faza 8'er bobin seri bağlanır, sargı çarpanı kw ≈ ${f1(KW, 3)} (tipik).`,
        `The stator has no iron: ${NC} concentrated coils are cast into epoxy resin, so there is no magnet-to-iron pull and almost no slot cogging. The disc is ${f1(stT * 1000, 0)} mm thick; 8 coils per phase are connected in series, winding factor kw ≈ ${f1(KW, 3)} (typical).`),
      cam: { tgt: [0, 0.18, 0], d: 4.4, az: 18, el: 52 } },
    { title: L('Tek bobin', 'One coil'), meta: L(`${Nt} sarım · bakır emaye tel`, `${Nt} turns · enamelled copper`),
      text: L(`Her bobin ${Nt} sarımlı yamuk bir halkadır: kenarları radyal, aktif boyu ${f1((R_OUT - R_IN) * 100, 0)} cm. Sarım sayısı ${f1(G.VLL, 0)} V hattan hatta EMK'yı ${f1(N_RATED, 0)} d/dk'da tutturmak için E = 4,44·f·N·Φ·kw bağıntısından bulundu (ilk tahmin); uçlar stator kenarından çıkar.`,
        `Each coil is a trapezoidal ring of ${Nt} turns with radial sides and an active length of ${f1((R_OUT - R_IN) * 100, 0)} cm. The turn count follows from E = 4.44·f·N·Φ·kw so that the ${f1(G.VLL, 0)} V line-to-line EMF is met at ${f1(N_RATED, 0)} rpm (first estimate); the leads leave at the stator rim.`),
      cam: { tgt: [0.1, 0.4, 0.5], d: 1.9, az: 8, el: 38 } },
    { title: L('Tek mıknatıs', 'One magnet'), meta: L(`Br = ${f1(G.Br, 2)} T · eksenel mıknatıslanma`, `Br = ${f1(G.Br, 2)} T · axial magnetisation`),
      text: L(`Mıknatıs eksen boyunca mıknatıslanmıştır: ok güney yüzünden kuzey yüzüne gider, hava aralığına bakan yüzey ${f1(Bg, 2)} T'lık akı yoğunluğu verir (Br / (1 + μr·g / 2hm), g = ${f1(gMag * 1000, 1)} mm). Nikel kaplama NdFeB'yi korozyondan korur; yüzey renkleri yalnız kutbu gösterir.`,
        `The magnet is magnetised along the axis: the arrow runs from the south face to the north face, and the air gap sees ${f1(Bg, 2)} T (Br / (1 + μr·g / 2hm), g = ${f1(gMag * 1000, 1)} mm). Nickel plating protects the NdFeB from corrosion; the face colours only mark the pole.`),
      cam: { tgt: [0.07, 0.0, 0.52], d: 1.4, az: 12, el: 32 } },
    { title: L('Akı yolu', 'Flux path'), meta: L(`Φ ≈ ${f1(Phi * 1000, 1)} mWb / kutup`, `Φ ≈ ${f1(Phi * 1000, 1)} mWb / pole`),
      text: L('Akı üst diskteki N mıknatısından çıkar, hava aralığındaki bobin kenarlarını eksenel geçer, alttaki S mıknatısına girer, alt geri dönüş demirinde bir kutup adımı yan kutba gider, orada yukarı çıkıp üst demirden başa döner. Bobin kenarı bu alanı keserek EMK üretir; demir yalnız yolu kapatır.',
        'Flux leaves an N magnet of the upper disc, crosses the coil sides in the gap axially, enters the S magnet below, runs one pole pitch through the lower back-iron to the neighbouring pole, climbs there and returns through the upper iron. The coil sides cut this field and produce the EMF; the iron only closes the path.'),
      cam: { tgt: [0.1, 0, 0.52], d: 1.35, az: 14, el: 22 } },
    { title: L('Aks, yataklar, ara halka', 'Axle, bearings, spacer'), meta: L('içi boş aks Ø 0,6 m', 'hollow axle Ø 0.6 m'),
      text: L('Sabit içi boş aks statoru kelepçeler ve üç faz kabloyu içinden geçirir. İki bilyalı yatak tamburu akta taşır; aradaki ara halka yatak iç bileziklerini ayırır ve kilit somunları ön yük verir. Hava aralığı yataktan çok statorun düzlemselliğine bağlıdır.',
        'The fixed hollow axle clamps the stator and carries the three-phase cable through its bore. Two ball bearings carry the can on the axle; the spacer ring between them separates the inner rings and lock nuts set the preload. The air gap depends on the flatness of the discs more than on the bearings.'),
      cam: { tgt: [0, 0, 0], d: 3.2, az: 22, el: 12 } },
    { title: L('Dönen jeneratör', 'Generator turning'), meta: L(`f = p·n/60, p = ${PP}`, `f = p·n/60, p = ${PP}`),
      text: L(`Kapalı jeneratör dönerken elektriksel frekans devirle doğru orantılıdır: ${f1(N_RATED, 0)} d/dk'da ${f1(fRated, 1)} Hz, boş EMK ≈ ${f1(ELLcalc, 0)} V (hat-hat, hesap). EMK de devirle doğru orantılı artar; dönüştürücü bu yüzden gerilimi DA barada sabitler.`,
        `With the generator closed and turning, the electrical frequency is proportional to speed: ${f1(fRated, 1)} Hz at ${f1(N_RATED, 0)} rpm, open-circuit EMF ≈ ${f1(ELLcalc, 0)} V line-to-line (computed). The EMF also rises in proportion to speed, which is why the converter holds the voltage on the DC link.`),
      cam: { tgt: [0, 0, 0], d: 5.2, az: 34, el: 22 } }
  ];

  /* ---------- labels ---------- */
  const labels = [
    { at: worldOf(lidG, 0.7, yC, 0), text: L('Üst kapak', 'Upper cover'), k0: 0, k1: 1, dx: 70, dy: -35 },
    { at: [0.82, 0, 0], text: L('Tambur (rotor kabuğu)', 'Can (rotor shell)'), k0: 0, k1: 1, dx: 70, dy: 20 },
    { at: [0, 0.3, 0.3], text: L('İçi boş sabit aks', 'Hollow fixed axle'), k0: 0, k1: 0, dx: -80, dy: -20 },
    { at: [0, -Y_AX - 0.4, 0], text: L('Güç kablosu', 'Power cable'), k0: 0, k1: 0, dx: 70, dy: 10 },
    { at: worldOf(lidG, 0.0, yC + 0.03, 0.5), text: L('Yatak göbeği', 'Bearing boss'), k0: 1, k1: 1, dx: -70, dy: -30 },
    { at: worldOf(lidG, 0.6, yC + 0.0075, 0.2), text: L('Sertleştirme kaburgaları', 'Stiffening ribs'), k0: 1, k1: 1, dx: 70, dy: -50 },
    { at: worldOf(canG, 0.8, 0.02, 0), text: L('Tambur cıvataları', 'Can bolts'), k0: 1, k1: 1, dx: 80, dy: 30 },
    { at: [0, 0.0, 0.85], text: L('Çekirdeksiz stator', 'Coreless stator'), k0: 1, k1: 1, dx: -80, dy: 30 },
    { at: worldOf(upperIron, 0.72, yI1, 0), text: L('Çelik geri dönüş diski', 'Steel back-iron disc'), k0: 2, k1: 2, dx: 70, dy: -30 },
    { at: worldOf(upperMag, 0.56 * Math.cos(mid(8)), yM0, -0.56 * Math.sin(mid(8))), text: L('NdFeB mıknatıs', 'NdFeB magnet'), k0: 2, k1: 2, dx: -80, dy: -30 },
    { at: worldOf(upperMark, 0.56 * Math.cos(mid(6)), yM0, -0.56 * Math.sin(mid(6))), text: L('N / S dönüşümlü', 'alternating N / S'), k0: 2, k1: 2, dx: 80, dy: 40 },
    { at: worldOf(lowerD, 0.56 * Math.cos(mid(21)), -yM0, -0.56 * Math.sin(mid(21))), text: L('Alt rotor diski', 'Lower rotor disc'), k0: 2, k1: 3, dx: -70, dy: 40 },
    { at: worldOf(statG, 0.74, 0, 0), text: L('Epoksi stator diski', 'Epoxy stator disc'), k0: 3, k1: 3, dx: 70, dy: 10 },
    { at: worldOf(statG, 0.56 * Math.cos(cmid(8)), 0, -0.56 * Math.sin(cmid(8))), text: L('Gömülü bobin', 'Embedded coil'), k0: 3, k1: 3, dx: -80, dy: -30 },
    { at: worldOf(statG, 0.34, yS + 0.0035, 0), text: L('Kelepçe halkası', 'Clamp ring'), k0: 3, k1: 3, dx: -70, dy: 30 },
    { at: worldOf(coilOne, 0.56 * Math.cos(cmid(K_COIL)), 0.012, -0.56 * Math.sin(cmid(K_COIL))), text: L('Yamuk bobin', 'Trapezoidal coil'), k0: 4, k1: 4, dx: -70, dy: -40 },
    { at: worldOf(coilOne, 0.72 * Math.cos(cmid(K_COIL) - 0.07), 0.05, -0.72 * Math.sin(cmid(K_COIL) - 0.07)), text: L('Bobin ucu', 'Coil lead'), k0: 4, k1: 4, dx: 70, dy: -30 },
    { at: worldOf(coilOne, 0.58 * Math.cos(cmid(K_COIL)), -0.01, -0.58 * Math.sin(cmid(K_COIL))), text: L(`${Nt} sarım`, `${Nt} turns`), k0: 4, k1: 4, dx: 70, dy: 40 },
    { at: worldOf(magOne, 0.56 * Math.cos(mid(K_MAG)), -yM0 + 0.07, -0.56 * Math.sin(mid(K_MAG))), text: L('Mıknatıslanma yönü', 'Magnetisation'), k0: 5, k1: 5, dx: -80, dy: -30 },
    { at: worldOf(magOne, 0.56 * Math.cos(mid(K_MAG)), -yM0, -0.56 * Math.sin(mid(K_MAG))), text: L('S yüzü (aralığa bakan)', 'S face (towards gap)'), k0: 5, k1: 5, dx: 80, dy: -20 },
    { at: worldOf(magOne, 0.56 * Math.cos(mid(K_MAG)), -yM1, -0.56 * Math.sin(mid(K_MAG))), text: L('N yüzü (demire bakan)', 'N face (towards iron)'), k0: 5, k1: 5, dx: 80, dy: 40 },
    { at: worldOf(fluxG, 0.56 * Math.cos(mid(K_MAG)), 0, -0.56 * Math.sin(mid(K_MAG))), text: L('Hava aralığında eksenel akı', 'Axial flux in the gap'), k0: 6, k1: 6, dx: -90, dy: -30 },
    { at: worldOf(fluxG, 0.56 * Math.cos((mid(K_MAG) + mid(K_MAG + 1)) / 2), yI1 - 0.0075, -0.56 * Math.sin((mid(K_MAG) + mid(K_MAG + 1)) / 2)), text: L('Üst demirde dönüş', 'Return in upper iron'), k0: 6, k1: 6, dx: 80, dy: -40 },
    { at: worldOf(fluxG, 0.56 * Math.cos((mid(K_MAG) + mid(K_MAG + 1)) / 2), -yI1 + 0.0075, -0.56 * Math.sin((mid(K_MAG) + mid(K_MAG + 1)) / 2)), text: L('Alt demirde yol', 'Path in lower iron'), k0: 6, k1: 6, dx: 80, dy: 40 },
    { at: [0.33, 0.0, 0], text: L('Aks (içi boş)', 'Axle (hollow)'), k0: 7, k1: 7, dx: -70, dy: -40 },
    { at: worldOf(brgU, 0.34, yC + 0.0075, 0), text: L('Üst yatak', 'Upper bearing'), k0: 7, k1: 7, dx: 70, dy: -30 },
    { at: worldOf(brgL, 0.34, -yC - 0.0075, 0), text: L('Alt yatak', 'Lower bearing'), k0: 7, k1: 7, dx: 70, dy: 30 },
    { at: worldOf(spacer, 0.335, 0, 0), text: L('Ara halka', 'Spacer ring'), k0: 7, k1: 7, dx: -70, dy: 20 },
    { at: worldOf(nutU, 0.33, 0.01, 0), text: L('Kilit somunu', 'Lock nut'), k0: 7, k1: 7, dx: 70, dy: -70 },
    { at: [0.82, 0.0, 0.0], text: L('Dönen tambur', 'Rotating can'), k0: 8, k1: 8, dx: 70, dy: -20 },
    { at: [0, -Y_AX - 0.3, 0], text: L('Üç faz kablo', 'Three-phase cable'), k0: 8, k1: 8, dx: 70, dy: 20 },
    { at: [0, 0.2, 0.3], text: L('Sabit aks', 'Fixed axle'), k0: 8, k1: 8, dx: -70, dy: -20 }
  ];

  /* ---------- state and pose ---------- */
  const st = { theta: 0, last: null, cache: new Map() };
  const setOp = (g, o) => { o = Math.round(o * 200) / 200; if (st.cache.get(g) !== o) { st.cache.set(g, o); fade(g, o); } };
  function apply(s, time) {
    const dt = st.last === null ? 0 : time - st.last; st.last = time;
    const spin = 1 - sstep(0.0, 0.5, s) + sstep(7.5, 8.0, s);         // rotor turns in the first and last step only
    if (dt > 0 && dt < 0.2) st.theta += prm.rpm * TAU / 60 * 0.25 * dt * clamp(spin, 0, 1);
    const rest = Math.round(st.theta / (Math.PI / 4)) * (Math.PI / 4), set = 1 - clamp(spin, 0, 1);
    const th = st.theta + (rest - st.theta) * sstep(0, 1, set);
    rotG.rotation.y = th; spacer.rotation.y = 0;
    const home = 1 - sstep(0, 1, P(s, 6));                             // everything returns for the flux view
    const gone = sstep(0, 1, P(s, 1)) * (1 - sstep(0, 1, P(s, 8)));    // lid
    lidG.position.y = 0.75 * sstep(0, 1, P(s, 1)) * (1 - sstep(0, 1, P(s, 6)));
    setOp(lidG, 1 - gone * (1 - 0.0));
    const ghost = sstep(0, 1, P(s, 7)) * (1 - sstep(0, 1, P(s, 8)));
    const flux = sstep(0, 1, P(s, 6)) * (1 - sstep(0, 1, P(s, 7)));
    setOp(canG, (1 - 0.86 * gone) * (1 - 0.92 * ghost) * (1 - 0.0));
    upperD.position.y = 0.95 * sstep(0, 1, P(s, 2)) * home; upperD.rotation.x = Math.PI * sstep(0, 1, P(s, 2)) * home;
    statG.position.y = 0.30 * sstep(0, 1, P(s, 3)) * home;
    coilOne.position.y = 0.30 * sstep(0, 1, P(s, 4)) * home;
    magOne.position.y = 0.16 * sstep(0, 1, P(s, 5)) * home;
    setOp(upperIron, (1 - 0.8 * flux) * (1 - 0.92 * ghost)); setOp(lowerIron, (1 - 0.8 * flux) * (1 - 0.92 * ghost));
    setOp(upperMag, 1 - 0.92 * ghost); setOp(lowerMag, 1 - 0.92 * ghost);
    const mk = sstep(0, 1, P(s, 2)) * (1 - sstep(0, 1, P(s, 7)));
    setOp(upperMark, mk); setOp(lowerMark, mk);
    setOp(magMark, 1);
    setOp(magArrow, sstep(0, 1, P(s, 5)) * (1 - sstep(0, 1, P(s, 6))));
    setOp(fluxG, flux);
    setOp(statG, (1 - 0.88 * ghost)); setOp(coilOne, 1 - 0.88 * ghost);
    setOp(magOne, (1 - 0.92 * ghost));
    // axle detail: bearings and ring slide along the axle
    const ex = sstep(0, 1, P(s, 7)) * (1 - sstep(0, 1, P(s, 8)));
    brgU.position.y = 0.42 * ex; brgL.position.y = -0.42 * ex; spacer.position.y = 0; nutU.position.y = 0.2 + 0.0 + 0.25 * ex; nutL.position.y = -0.2 - 0.25 * ex;
    nutU.position.y = yC + 0.04 + 0.52 * ex - 0.0; nutL.position.y = -yC - 0.04 - 0.52 * ex;
    spacer.visible = true;
  }
  const live = () => {
    const f = PP * prm.rpm / 60, E = ELLcalc * prm.rpm / N_RATED, om = prm.rpm * TAU / 60;
    return [
      { k: L('devir', 'speed'), v: `${num(prm.rpm, 0)} rpm` },
      { k: L('f = p·n/60', 'f = p·n/60'), v: `${num(f, 1)} Hz` },
      { k: L('EMK hat-hat', 'EMF line-line'), v: `${num(E, 0)} V` },
      { k: L('tork (50 kW, η=1)', 'torque (50 kW, η=1)'), v: `${num(50e3 / Math.max(om, 1e-6) / 1000, 2)} kNm` }
    ];
  };
  return {
    title: L('T5: 50 kW eksenel akılı KMSG', 'T5: 50 kW axial-flux PMSG'), unit: 1, root, steps, labels,
    apply, animated: s => s < 0.7 || s > 7.3, live,
    setParams(p) { if (p && p.rpm != null) prm.rpm = clamp(+p.rpm || N_RATED, 0, 120); },
    info: { Nt, Bg, Phi, fRated, ELL: ELLcalc, magMass }
  };
}

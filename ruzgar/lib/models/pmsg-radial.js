// T4 — 3 MW direct-drive, outer-rotor, radial-flux PMSG (KMSG), taken apart from the whole machine down to one coil.
// Machine axis = local +Y (front = hub side). The `mach` group is turned so local Y points to world +Z (towards the viewer).
// Live link: setParams({ Dg, Lstk, poles, slots, hm, g, magnetFrac } | { 'pmsg-params': {...} }, { rpm } | { 'rotor-speed': { rpm } }).
import { DESIGN } from '../design.js';
import { lang } from '../i18n.js';

export default function build(K, opts) {
  const { THREE, M, group, mesh, Bucket, cylY, boxG, merge, arrowG, V3, sstep, P, L, worldOf, clamp, TAU, ease, fade } = K;
  const D = DESIGN.pmsgR, HW = DESIGN.hawt;

  /* ---------- parameters ---------- */
  const RANGE = { Dg: [2.5, 7], Lstk: [0.5, 2.5], hm: [0.006, 0.03], g: [0.002, 0.012], mf: [0.55, 0.9] };
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  const base = { Dg: D.Dg, Lstk: D.Lstk, poles: D.poles, slots: D.slots, hm: D.hm, g: D.g, mf: D.magnetFrac };
  let cfg = { ...base }, rpm = HW.nRated;
  function sanitize(c) {
    const o = { ...c };
    for (const k of Object.keys(RANGE)) o[k] = clamp(+o[k] || base[k], RANGE[k][0], RANGE[k][1]);
    o.poles = clamp(2 * Math.round((+o.poles || base.poles) / 2), 24, 192);
    // three-phase balance of the slot star: Q multiple of 3 and Q / (3 gcd(Q, p/2)) integer
    let Q = clamp(3 * Math.round((+o.slots || base.slots) / 3), Math.ceil(0.75 * o.poles / 3) * 3, 432);
    const okQ = q => (q / (3 * gcd(q, o.poles / 2))) % 1 === 0;
    for (let i = 0; i < 40 && !okQ(Q); i++) Q += 3;
    if (!okQ(Q) || Q > 432) { Q = 3 * o.poles; if (Q > 432) Q = 3 * Math.round(o.poles * 0.75 / 3) * 2; }
    o.slots = Q; return o;
  }
  function derive(c) {
    const d = { ...c }, p = c.poles;
    d.Rg = c.Dg / 2; d.Rso = d.Rg - c.g / 2; d.Rmi = d.Rg + c.g / 2; d.Rmo = d.Rmi + c.hm;
    d.Q = c.slots; d.tp = Math.PI * c.Dg / p; d.wm = c.mf * d.tp; d.tu = TAU * d.Rso / d.Q;
    d.q = d.Q / (3 * p); d.yc = Math.max(1, Math.floor(d.Q / p + 1e-9));
    d.Bg = D.Br * c.hm / (c.hm + D.mur * c.g);                       // no-load gap flux density under a magnet (linear magnet, no Carter)
    d.hs = clamp(1.75 * d.tu, 0.04, 0.14);
    d.kt = clamp(0.53 * d.Bg / 0.889, 0.38, 0.66); d.wt = d.kt * d.tu; d.ws = d.tu - d.wt;
    d.Phi = d.Bg * c.mf * d.tp * c.Lstk;
    d.hy = clamp(1.15 * d.Phi / (2 * 1.5 * c.Lstk * 0.96), 0.02, 0.09);   // yoke for By = 1.5 T, stacking factor 0.96, 15 % margin
    d.Bt = d.Bg * d.tu / (d.wt * 0.96);
    d.Rsb = d.Rso - d.hs; d.Ryi = d.Rsb - d.hy;
    d.rk = clamp(0.085 * c.Dg, 0.25, 0.6);
    d.ew = 0.07 + 0.55 * d.tp; d.Lr = c.Lstk + 2 * (d.ew + 0.07);
    d.tRy = clamp(0.007 * c.Dg, 0.02, 0.06); d.Rro = d.Rmo + d.tRy;
    // winding: turns per coil Nc and parallel paths a so that the open-circuit EMF sits ~8 % above the terminal phase voltage
    const Bg1 = 4 / Math.PI * d.Bg * Math.sin(c.mf * Math.PI / 2);
    d.Phi1 = 2 / Math.PI * Bg1 * d.tp * c.Lstk;
    d.kw = Number.isInteger(+d.q.toFixed(6)) ? Math.sin(d.yc * Math.PI / (2 * d.Q / p)) * (Math.sin(d.q * Math.PI / 6) / (d.q * Math.sin(Math.PI / (6 * d.q)))) : 0.93;
    d.fe = p / 2 * HW.nRated / 60;
    const Nt = 1.08 * D.VLL / Math.sqrt(3) / (4.44 * d.fe * d.kw * d.Phi1), cpp = d.Q / 3;
    let best = null;
    for (let a = 1; a <= cpp; a++) if (cpp % a === 0) { const Nc = Math.max(1, Math.round(Nt * a / cpp)); const sc = Math.abs(Nc - 4) + a * 0.01; if (!best || sc < best.sc) best = { sc, a, Nc }; }
    d.a = best.a; d.Nc = best.Nc; d.Nph = cpp * d.Nc / d.a;
    d.Eph = 4.44 * d.fe * d.kw * d.Nph * d.Phi1;
    d.Iph = HW.P / (Math.sqrt(3) * D.VLL); d.Ipath = d.Iph / d.a;
    d.ninS = Math.max(2, Math.min(6, Math.round(c.Lstk / 0.3)));            // glued magnet segments along the axis
    return d;
  }
  let d = derive(cfg);

  /* ---------- small helpers ---------- */
  const pt = (a, r, y) => V3(r * Math.cos(a), y, -r * Math.sin(a));
  const rad = a => V3(Math.cos(a), 0, -Math.sin(a));
  const tan = a => V3(-Math.sin(a), 0, -Math.cos(a));
  const YU = V3(0, 1, 0);
  const wp = (x, y, z) => V3(x, -z, y);                   // machine-local -> world (mach is turned about X)
  const mat4 = new THREE.Matrix4(), col = new THREE.Color();
  function put(im, i, c, ex, ey, ez, sx, sy, sz) {
    mat4.set(ex.x * sx, ey.x * sy, ez.x * sz, c.x, ex.y * sx, ey.y * sy, ez.y * sz, c.y, ex.z * sx, ey.z * sy, ez.z * sz, c.z, 0, 0, 0, 1);
    im.setMatrixAt(i, mat4);
  }
  const UB = new THREE.BoxGeometry(1, 1, 1);
  function inst(geo, mat, n, parent, cast = true) { const im = new THREE.InstancedMesh(geo, mat, n); im.castShadow = cast; im.receiveShadow = true; im.frustumCulled = false; parent.add(im); return im; }
  function clear(g) { for (const c of [...g.children]) { c.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); }); g.remove(c); } }
  function boxAt(geo, ex, ey, ez, c, sx, sy, sz) { return geo.applyMatrix4(new THREE.Matrix4().set(ex.x * sx, ey.x * sy, ez.x * sz, c.x, ex.y * sx, ey.y * sy, ez.y * sz, c.y, ex.z * sx, ey.z * sy, ez.z * sz, c.z, 0, 0, 0, 1)); }
  /** bar from A to B (width along tangent-ish, thickness along radial-ish) */
  function barFrame(A, B, a) {
    const ez = B.clone().sub(A), len = ez.length(); ez.normalize();
    const ex = rad(a).cross(ez).normalize(), ey = ez.clone().cross(ex);
    return { ex, ey, ez, c: A.clone().add(B).multiplyScalar(0.5), len };
  }
  const fmt = (v, dg = 1, lg = lang()) => { const s = v.toFixed(dg); return lg === 'tr' ? s.replace('.', ',') : s; };
  const dyn = f => ({ get tr() { return f('tr'); }, get en() { return f('en'); } });
  const setOp = (g, o) => { o = clamp(o, 0, 1); if (g.userData.op === undefined || Math.abs(o - g.userData.op) > 0.004 || (o === 0) !== (g.userData.op === 0)) { g.userData.op = o; fade(g, o); } };

  /** full ring around Y with flat-shaded walls, built directly (much faster than extruding a shape with a hole) */
  function ringF(ri, ro, y0, y1, a0, a1, seg = 64) {
    const pos = [], nor = [], push = (x, y, z, nx, ny, nz) => { pos.push(x, y, z); nor.push(nx, ny, nz); };
    for (let i = 0; i < seg; i++) {
      const A = i * TAU / seg, B = (i + 1) * TAU / seg, cA = Math.cos(A), sA = -Math.sin(A), cB = Math.cos(B), sB = -Math.sin(B), cm = Math.cos((A + B) / 2), sm = -Math.sin((A + B) / 2);
      const quad = (p1, p2, p3, p4, n) => { for (const q of [p1, p2, p3, p1, p3, p4]) push(q[0], q[1], q[2], n[0], n[1], n[2]); };
      quad([ro * cA, y0, ro * sA], [ro * cB, y0, ro * sB], [ro * cB, y1, ro * sB], [ro * cA, y1, ro * sA], [cm, 0, sm]);
      quad([ri * cB, y0, ri * sB], [ri * cA, y0, ri * sA], [ri * cA, y1, ri * sA], [ri * cB, y1, ri * sB], [-cm, 0, -sm]);
      quad([ri * cA, y1, ri * sA], [ro * cA, y1, ro * sA], [ro * cB, y1, ro * sB], [ri * cB, y1, ri * sB], [0, 1, 0]);
      quad([ri * cB, y0, ri * sB], [ro * cB, y0, ro * sB], [ro * cA, y0, ro * sA], [ri * cA, y0, ri * sA], [0, -1, 0]);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return g;
  }
  const BOLTS = [];
  const bolt = (parent, mat, p, r, h) => BOLTS.push([parent, mat, p, r, h]);
  function flushBolts() {
    const by = new Map();
    for (const e of BOLTS) { const k = e[0].uuid + e[1].uuid; if (!by.has(k)) by.set(k, []); by.get(k).push(e); }
    for (const list of by.values()) {
      const im = inst(new THREE.CylinderGeometry(1, 1, 1, 8), list[0][1], list.length, list[0][0]);
      list.forEach(([, , p, r, h], i) => { mat4.makeScale(r, h, r).setPosition(p); im.setMatrixAt(i, mat4); });
      im.instanceMatrix.needsUpdate = true;
    }
    BOLTS.length = 0;
  }

  /* ---------- scene graph ---------- */
  const root = group();
  const mach = group(root); mach.rotation.x = Math.PI / 2;
  const G = {};
  for (const n of ['king', 'stator', 'wind', 'sheet', 'coil', 'cool', 'term', 'field', 'gap']) G[n] = group(mach, n);
  G.hous = group(mach, 'hous'); G.mag = group(mach, 'mag'); G.cover = group(mach, 'cover'); G.brake = group(mach, 'brake');
  const ST = {};   // runtime state of the rebuilt parts

  /* ---------- lamination ring (flat-shaded, hand triangulated; 6 triangles per face and tooth) ---------- */
  function lamGeo(dd, y0, h, i0, n, closed) {
    const { Q, Ryi, Rsb, Rso, wt } = dd, al = TAU / Q, pos = [], y1 = y0 + h;
    const P2 = (th, r, s) => [r * Math.cos(th) - s * Math.sin(th), -(r * Math.sin(th) + s * Math.cos(th))];
    const tri = (A, B, C, hx, hy, hz) => {
      const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
      if ((uy * vz - uz * vy) * hx + (uz * vx - ux * vz) * hy + (ux * vy - uy * vx) * hz < 0) { const t = B; B = C; C = t; }
      pos.push(A[0], A[1], A[2], B[0], B[1], B[2], C[0], C[1], C[2]);
    };
    const V = (p, y) => [p[0], y, p[1]];
    const wall = (p, q, hx, hz) => { const a = V(p, y0), b = V(q, y0), c = V(q, y1), e = V(p, y1); tri(a, b, c, hx, 0, hz); tri(a, c, e, hx, 0, hz); };
    const Rt = Math.sqrt(Rso * Rso - wt * wt / 4);
    for (let k = 0; k < n; k++) {
      const th = (i0 + k) * al, u = [Math.cos(th), -Math.sin(th)], nn = [-Math.sin(th), -Math.cos(th)];
      const Lb = P2(th, Rsb, -wt / 2), Rb = P2(th, Rsb, wt / 2), Lt = P2(th, Rt, -wt / 2), Rt2 = P2(th, Rt, wt / 2);
      const Rbp = P2(th - al, Rsb, wt / 2), Lbn = P2(th + al, Rsb, -wt / 2);
      const Sa = [(Lb[0] + Rbp[0]) / 2, (Lb[1] + Rbp[1]) / 2], Sb = [(Rb[0] + Lbn[0]) / 2, (Rb[1] + Lbn[1]) / 2];
      const Ya = P2(th - al / 2, Ryi, 0), Yb = P2(th + al / 2, Ryi, 0);
      for (const [y, hy] of [[y1, 1], [y0, -1]]) {
        const f = p => V(p, y), T = (a, b, c) => tri(f(a), f(b), f(c), 0, hy, 0);
        T(Ya, Yb, Sb); T(Ya, Sb, Rb); T(Ya, Rb, Lb); T(Ya, Lb, Sa); T(Lb, Rb, Rt2); T(Lb, Rt2, Lt);
      }
      wall(Ya, Yb, -u[0], -u[1]); wall(Sa, Lb, u[0], u[1]); wall(Rb, Sb, u[0], u[1]);
      wall(Lb, Lt, -nn[0], -nn[1]); wall(Rb, Rt2, nn[0], nn[1]); wall(Lt, Rt2, u[0], u[1]);
      if (!closed && k === 0) wall(Sa, Ya, -nn[0], -nn[1]);
      if (!closed && k === n - 1) wall(Sb, Yb, nn[0], nn[1]);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
  }

  /* ---------- magnet materials ---------- */
  const magMat = M.magnet.clone(); magMat.vertexColors = false;
  const colN = new THREE.Color(1.0, 0.42, 0.36), colS = new THREE.Color(0.40, 0.62, 1.0), colW = new THREE.Color(1, 1, 1);
  const fieldMat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0, roughness: 0.6 });
  const fN = new THREE.Color(0xe03a2c), fS = new THREE.Color(0x2f6fe0);
  const windMat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.85, roughness: 0.34, envMapIntensity: 1.5 });
  const wedgeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.1, roughness: 0.55 });
  const tapeMat = M.insul.clone(); tapeMat.transparent = true; tapeMat.opacity = 0.5; tapeMat.depthWrite = false;
  const coolMat = new THREE.MeshBasicMaterial({ color: 0x66b6ff });
  const PCOL = [new THREE.Color(0xc9573a), new THREE.Color(0xc2a23c), new THREE.Color(0x6f8fbd)];   // A, B, C
  const PNAME = ['A', 'B', 'C'];
  const cableMat = PCOL.map(c => new THREE.MeshStandardMaterial({ color: c.clone().multiplyScalar(0.55), metalness: 0.1, roughness: 0.5 }));

  /* =================== ROTOR SIDE: kingpin, housing, cover, brake, magnets, field arrows =================== */
  function buildRotorSide() {
    for (const n of ['king', 'hous', 'mag', 'cover', 'brake', 'field', 'gap']) clear(G[n]);
    const { Dg, Lstk, poles, hm, g } = cfg, { Rg, Rso, Rmi, Rmo, Rro, rk, ew, Lr, tp, wm } = d;
    const yF = Lr / 2, yBack = -(Lstk / 2 + ew + 0.2), yFront = yF + 0.55;
    const yb1 = yF - 0.06, yb2 = yF + 0.20;

    /* kingpin: hollow stationary shaft, rear mounting flange, bearing inner races, front cap */
    let b = new Bucket();
    b.add(M.steelR, ringF(rk * 0.8, rk, yBack, yFront, 0, TAU, 64));
    b.add(M.steelR, ringF(rk * 0.8, rk * 1.9, yBack, yBack + 0.09, 0, TAU, 96));
    for (let i = 0; i < 24; i++) { const a = i * TAU / 24 + 0.05, p = pt(a, rk * 1.55, yBack - 0.012); bolt(G.king, M.steelD, p, 0.014, 0.03); }
    for (const yb of [yb1, yb2]) b.add(M.steel, ringF(rk, rk + 0.025, yb, yb + 0.14, 0, TAU, 64));
    b.add(M.steel, ringF(rk, rk + 0.05, yb2 + 0.14, yb2 + 0.18, 0, TAU, 48));
    b.add(M.paint2, cylY(rk, yFront - 0.07, yFront, 0, 0, 48));
    for (let i = 0; i < 12; i++) { const p = pt(i * TAU / 12, rk * 0.78, yFront + 0.006); bolt(G.king, M.steelD, p, 0.012, 0.014); }
    b.build(G.king);

    /* rotor housing: yoke drum, stiffening rings, front rim flange, 12 spokes, hub with outer bearing races */
    b = new Bucket();
    b.add(M.paint2, ringF(Rmo, Rro, -Lr / 2, Lr / 2, 0, TAU, 160));
    for (const yy of [-Lr / 4, Lr / 4]) b.add(M.paint2, ringF(Rro, Rro + 0.045, yy - 0.04, yy + 0.04, 0, TAU, 160));
    b.add(M.paint2, ringF(Rro - 0.22, Rro + 0.07, yF - 0.1, yF + 0.06, 0, TAU, 160));
    for (let i = 0; i < 48; i++) { const p = pt((i + 0.5) * TAU / 48, Rro - 0.06, yF + 0.062); bolt(G.hous, M.steelD, p, 0.02, 0.03); }
    const hubR = rk + 0.34, spR0 = hubR - 0.05, spR1 = Rro - 0.2;
    for (let i = 0; i < 12; i++) {
      const a = i * TAU / 12 + TAU / 24, gS = boxG(spR1 - spR0, 0.17, 0.15, (spR0 + spR1) / 2, yF + 0.085, 0).rotateY(a);
      b.add(M.paint2, gS);
      const gR = boxG(spR1 - spR0 - 0.1, 0.05, 0.4, (spR0 + spR1) / 2, yF + 0.025, 0).rotateY(a);   // web foot on the drum side
      b.add(M.paint2, gR);
    }
    b.add(M.cast, ringF(rk + 0.06, hubR, yF - 0.12, yF + 0.36, 0, TAU, 96));
    for (let i = 0; i < 24; i++) { const p = pt(i * TAU / 24, hubR - 0.1, yF + 0.362); bolt(G.hous, M.steelD, p, 0.016, 0.02); }
    for (const yb of [yb1, yb2]) b.add(M.steel, ringF(rk + 0.035, rk + 0.06, yb, yb + 0.14, 0, TAU, 64));
    b.build(G.hous);

    /* front cover and brake */
    const cy = yF + 0.17; b = new Bucket();
    b.add(M.paint, ringF(1.4, Rro, cy, cy + 0.014, 0, TAU, 160));
    b.add(M.paint, ringF(Rro - 0.04, Rro + 0.014, cy - 0.07, cy + 0.014, 0, TAU, 160));
    b.add(M.paint, ringF(1.4, 1.44, cy, cy + 0.06, 0, TAU, 96));
    for (let i = 0; i < 48; i++) { const p = pt((i + 0.5) * TAU / 48, Rro - 0.1, cy + 0.016); bolt(G.cover, M.steelD, p, 0.018, 0.012); }
    b.build(G.cover);
    const yd = yF + 0.40; G.brake.userData.yd = yd;
    const discG = group(G.brake, 'disc'), statG = group(G.brake, 'calip'); ST.disc = discG;
    b = new Bucket();
    b.add(M.steelR, ringF(0.78, 1.15, yd, yd + 0.04, 0, TAU, 96));
    for (let i = 0; i < 36; i++) { const a = i * TAU / 36; bolt(discG, M.steelD, V3(0.97 * Math.cos(a), yd + 0.02, -0.97 * Math.sin(a)), 0.02, 0.05); }
    b.add(M.steelD, ringF(0.74, 0.8, yd - 0.03, yd + 0.04, 0, TAU, 64));
    b.build(discG);
    b = new Bucket();
    for (const a of [Math.PI / 2, -Math.PI / 2]) {
      const c = pt(a, 1.12, yd + 0.02), e1 = tan(a), e3 = rad(a);
      b.add(M.red, boxAt(UB.clone(), e1, YU, e3, c, 0.22, 0.17, 0.3));
      const arm = boxAt(UB.clone(), e1, YU, e3, pt(a, (0.5 + 1.0) / 2, yd + 0.13), 0.12, 0.05, 0.55); b.add(M.steelD, arm);
    }
    b.build(statG);

    /* magnet ring: nseg glued segments per pole, alternating N/S, retaining bands */
    const nseg = d.ninS, gap = 0.0015, seg = (Lstk - (nseg - 1) * gap) / nseg, n = poles * nseg;
    const im = inst(new THREE.BoxGeometry(wm - 0.0015, seg, hm), magMat, n, G.mag); ST.magIm = im;
    const rm = Rmi + hm / 2;
    for (let k = 0; k < poles; k++) {
      const a = k * TAU / poles, t = tan(a), u = rad(a);
      for (let j = 0; j < nseg; j++) { const y = -Lstk / 2 + seg / 2 + j * (seg + gap); put(im, k * nseg + j, pt(a, rm, y), t, YU, u, 1, 1, 1); im.setColorAt(k * nseg + j, colW); }
    }
    im.instanceMatrix.needsUpdate = true; ST.tint = -1;
    b = new Bucket();
    for (let j = 0; j <= nseg; j++) { const y0 = clamp(-Lstk / 2 + j * (seg + gap) - gap / 2 - 0.01, -Lstk / 2, Lstk / 2 - 0.02); b.add(M.glass, ringF(Rmi - 0.0008, Rmi, y0, y0 + 0.02, 0, TAU, 160)); }
    b.build(G.mag);
    // magnetisation arrows (radial; into the gap on N poles, out of it on S poles)
    const ag = arrowG(V3(0, -0.5, 0), V3(0, 0.5, 0), 0.06), am = inst(ag, fieldMat, poles, G.mag, false); ST.magArr = am;
    const aLen = 0.11, rA = Rmi - 0.04;
    for (let k = 0; k < poles; k++) {
      const a = k * TAU / poles, u = rad(a), t = tan(a), dir = u.clone().multiplyScalar(k % 2 ? 1 : -1);   // N (even): towards the axis
      put(am, k, pt(a, rA, 0), t, dir, t.clone().cross(dir), aLen, aLen, aLen);
      am.setColorAt(k, k % 2 ? fS : fN);
    }
    am.instanceMatrix.needsUpdate = true; am.instanceColor.needsUpdate = true;
    // pole dimensions (tau_p and magnet width) at the pole nearest to the top of the ring
    const k0 = ST.k0 = 2 * Math.round(poles / 8) % poles, a0 = k0 * TAU / poles, yDim = Lstk / 2 + 0.012;
    ST.dim = group(G.mag, 'dim'); b = new Bucket();
    const dimBar = (r, ang0, ang1, y, mat, rr) => { const A = pt(ang0, r, y), B = pt(ang1, r, y); b.add(mat, K.cylAx(rr, A, B, 8)); for (const p of [A, B]) b.add(mat, K.cylAx(rr * 1.4, p.clone().addScaledVector(rad(ang0), -0.025), p.clone().addScaledVector(rad(ang0), 0.025), 6)); };
    dimBar(Rmi - 0.004, a0 - tp / 2 / Rg, a0 + tp / 2 / Rg, yDim, M.glow, 0.0025);
    dimBar(Rmi - 0.004, a0 - wm / 2 / Rg, a0 + wm / 2 / Rg, yDim + 0.045, M.glowBlue, 0.0025);
    b.build(ST.dim, { cast: false });
    ST.a0 = a0; ST.yDim = yDim;
    flushBolts();

    /* air-gap highlight and its dimension */
    b = new Bucket();
    b.add(new THREE.MeshBasicMaterial({ color: 0xffb040, transparent: true, opacity: 0.45, depthWrite: false }), ringF(Rso, Rmi, -Lstk / 2, Lstk / 2, 0, TAU, 200));
    b.build(G.gap, { cast: false });
    const gb = new Bucket(), p1 = pt(Math.PI / 2, Rso, Lstk / 2 + 0.004), p2 = pt(Math.PI / 2, Rmi, Lstk / 2 + 0.004);
    gb.add(M.glowRed, K.cylAx(0.0007, p1.clone().add(V3(0, 0, 0.0)), p2, 6));
    gb.build(G.gap, { cast: false });

    /* travelling-field arrows on the gap: 2 per pole, 3 axial rows */
    const nA = poles * 2, rows = 3, fa = arrowG(V3(0, 0, 0), V3(0, 1, 0), 0.035), fi = inst(fa, fieldMat, nA * rows, G.field, false);
    ST.fieldIm = fi; ST.nA = nA; ST.rows = rows;
    for (let i = 0; i < nA * rows; i++) fi.setColorAt(i, fN);
    fi.instanceColor.needsUpdate = true;
    updateField(0, 1);
  }

  function updateField(theta, amp) {
    const fi = ST.fieldIm; if (!fi) return;
    const { poles, Lstk } = cfg, { Rg } = d, nA = ST.nA, rows = ST.rows, L0 = Math.min(0.42, d.tp * 2.4) * amp;
    for (let r = 0; r < rows; r++) for (let i = 0; i < nA; i++) {
      const a = (i + 0.25) * TAU / nA, B = Math.cos(poles / 2 * (a - theta)), idx = r * nA + i, s = B >= 0 ? 1 : -1, len = Math.max(0.0005, Math.abs(B) * L0);
      const u = rad(a), t = tan(a), dir = u.clone().multiplyScalar(-s);        // + : towards the axis (flux leaving a N pole)
      const y = (r - (rows - 1) / 2) * Lstk * 0.36, c = pt(a, Rg + len / 2, y);   // drawn on the rotor side of the gap so the stator does not hide it
      put(fi, idx, c, t, dir, t.clone().cross(dir), len, len, len);
      fi.setColorAt(idx, B >= 0 ? fN : fS);
    }
    fi.instanceMatrix.needsUpdate = true; fi.instanceColor.needsUpdate = true;
  }

  /* =================== STATOR SIDE: stack, support, winding, sheet, coil, cooling, terminal box =================== */
  const belt = i => ((Math.floor((i * (cfg.poles / 2) * 360 / d.Q + 30) / 60) % 6) + 6) % 6;     // 0 A, 1 -C, 2 B, 3 -A, 4 C, 5 -B
  const PH = [0, 2, 1, 0, 2, 1];

  function buildStatorSide() {
    for (const n of ['stator', 'wind', 'sheet', 'coil', 'cool', 'term']) clear(G[n]);
    const { Lstk, poles } = cfg, { Q, Ryi, Rsb, Rso, ws, wt, hs, rk, ew, tu, yc } = d, al = TAU / Q;

    /* lamination stack in packets with radial ducts, finger spacers, pressure plates, carrier, two spiders */
    const np = Math.max(2, Math.round(Lstk / 0.12)), duct = 0.008, pl = (Lstk - (np - 1) * duct) / np;
    const stack = inst(lamGeo(d, 0, pl, 0, Q, true), M.lam, np, G.stator);
    for (let j = 0; j < np; j++) { mat4.makeTranslation(0, -Lstk / 2 + j * (pl + duct), 0); stack.setMatrixAt(j, mat4); }
    stack.instanceMatrix.needsUpdate = true;
    if (np > 1) {
      const sp = inst(UB, M.lamEdge, (np - 1) * Q, G.stator);
      for (let j = 0; j < np - 1; j++) for (let i = 0; i < Q; i++) { const a = i * al, y = -Lstk / 2 + (j + 1) * pl + j * duct + duct / 2; put(sp, j * Q + i, pt(a, (Rsb + Rso - 0.004) / 2 - 0.01, y), tan(a), YU, rad(a), 0.012, duct, hs - 0.02); }
      sp.instanceMatrix.needsUpdate = true;
    }
    let b = new Bucket();
    for (const sgn of [-1, 1]) b.add(M.steelD, ringF(Ryi, Rsb - 0.003, sgn > 0 ? Lstk / 2 : -Lstk / 2 - 0.025, sgn > 0 ? Lstk / 2 + 0.025 : -Lstk / 2, 0, TAU, 160));
    b.add(M.steelR, ringF(Ryi - 0.05, Ryi, -Lstk / 2 - 0.02, Lstk / 2 + 0.02, 0, TAU, 160));
    for (const yS of [-Lstk / 2 + 0.09, Lstk / 2 - 0.09]) {
      b.add(M.steelR, ringF(rk, rk + 0.1, yS - 0.1, yS + 0.1, 0, TAU, 64));
      b.add(M.steelR, ringF(Ryi - 0.09, Ryi - 0.04, yS - 0.07, yS + 0.07, 0, TAU, 160));
      for (let i = 0; i < 12; i++) { const a = i * TAU / 12, r0 = rk + 0.08, r1 = Ryi - 0.07; b.add(M.paint2, boxG(r1 - r0, 0.2, 0.09, (r0 + r1) / 2, yS, 0).rotateY(a)); }
    }
    b.build(G.stator);
    ST.np = np; ST.pl = pl; ST.duct = duct;

    /* winding: liners, copper layers, wedges, end arms, noses */
    const wedgeH = 0.011, sep = 0.002, lh = (hs - wedgeH - sep - 0.0024) / 2, cw = ws - 0.0018, rBot = Rsb + 0.0012 + lh / 2, rTop = rBot + lh + sep;
    const rN = (rTop + rBot) / 2, Y1 = Lstk / 2 + 0.05, ath = lh * 0.7, aw = cw * 0.9;
    ST.dimW = { lh, cw, rBot, rTop, rN, Y1, ath, aw, wedgeH };
    const liner = inst(UB, M.insul, Q, G.wind), lay = inst(UB, windMat, 2 * Q, G.wind), wed = inst(UB, wedgeMat, Q, G.wind);
    const arms = inst(UB, windMat, 4 * Q, G.wind), nose = inst(new THREE.SphereGeometry(1, 8, 6), windMat, 2 * Q, G.wind);
    const cc = i => { const ph = PH[belt(((i % Q) + Q) % Q)]; return PCOL[ph]; };
    for (let j = 0; j < Q; j++) {
      const a = (j + 0.5) * al, t = tan(a), u = rad(a);
      put(liner, j, pt(a, Rsb + (hs - wedgeH) / 2 + 0.0002, 0), t, YU, u, ws - 0.0004, Lstk + 0.04, hs - wedgeH);
      put(lay, 2 * j, pt(a, rTop, 0), t, YU, u, cw, Lstk + 0.1, lh); lay.setColorAt(2 * j, cc(j));
      put(lay, 2 * j + 1, pt(a, rBot, 0), t, YU, u, cw, Lstk + 0.1, lh); lay.setColorAt(2 * j + 1, cc(j - yc));
      put(wed, j, pt(a, Rso - wedgeH / 2 - 0.0003, 0), t, YU, u, ws - 0.0004, Lstk - 0.004, wedgeH - 0.0006); wed.setColorAt(j, cc(j).clone().lerp(new THREE.Color(0x9a8a60), 0.55));
    }
    const cmat = Array.from({ length: Q }, () => []);
    for (let i = 0; i < Q; i++) {
      const aT = (i + 0.5) * al, aB = (i + yc + 0.5) * al, aM = (aT + aB) / 2, colr = cc(i);
      let n = 0;
      for (const sg of [1, -1]) {
        const A = pt(aT, rTop, sg * Y1), N = pt(aM, rN, sg * (Y1 + ew)), B = pt(aB, rBot, sg * Y1);
        for (const [S, E, am] of [[A, N, (aT + aM) / 2], [N, B, (aM + aB) / 2]]) {
          const f = barFrame(S, E, am); put(arms, 4 * i + n, f.c, f.ex, f.ey, f.ez, aw, ath, f.len + 0.004); arms.setColorAt(4 * i + n, colr); n++;
        }
        const k = 2 * i + (sg > 0 ? 0 : 1);
        put(nose, k, N, tan(aM), YU, rad(aM), ath * 0.55, ath * 0.55, ath * 0.55); nose.setColorAt(k, colr);
      }
    }
    for (const im of [liner, lay, wed, arms, nose]) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
    ST.wind = { lay, arms, nose, saved: null, coil: -1 };

    /* one lamination: a 30-degree sheet segment shown 10x thicker than the real 0.5 mm */
    const nSeg = Math.max(6, Math.round(Q / 12)), iS = Math.round(Math.PI / 2 / al - nSeg / 2);
    ST.sheetI0 = iS; ST.sheetN = nSeg;
    mesh(lamGeo(d, 0, 0.005, iS, nSeg, false), M.steelR, G.sheet);

    /* one coil: Nc turns of rectangular enamelled copper, diamond shape, slot-liner tape */
    const k0 = ST.k0c = Math.round(Math.PI / 2 / al - 0.5), aT = (k0 + 0.5) * al, aB = (k0 + yc + 0.5) * al, aM = (aT + aB) / 2;
    ST.coilMid = aM; ST.coilIdx = k0;
    const Nc = d.Nc, cp = lh / Nc, cb = new Bucket(), tb = new Bucket();
    for (let j = 0; j < Nc; j++) {
      const o = (j - (Nc - 1) / 2) * cp, rt = rTop + o, rb = rBot + o, rn = rN + o, tT = tan(aT), tB = tan(aB);
      cb.add(M.copperE, boxAt(UB.clone(), tT, YU, rad(aT), pt(aT, rt, 0), cw * 0.9, Lstk + 0.1, cp * 0.88));
      cb.add(M.copperE, boxAt(UB.clone(), tB, YU, rad(aB), pt(aB, rb, 0), cw * 0.9, Lstk + 0.1, cp * 0.88));
      for (const sg of [1, -1]) {
        const A = pt(aT, rt, sg * Y1), N = pt(aM, rn, sg * (Y1 + ew)), B = pt(aB, rb, sg * Y1);
        for (const [S, E, am] of [[A, N, (aT + aM) / 2], [N, B, (aM + aB) / 2]]) { const f = barFrame(S, E, am); cb.add(M.copperE, boxAt(UB.clone(), f.ex, f.ey, f.ez, f.c, cw * 0.9, cp * 0.88, f.len + 0.004)); }
        cb.add(M.copperE, new THREE.SphereGeometry(cp * 0.46, 8, 6).translate(N.x, N.y, N.z));
      }
    }
    for (const [a, r] of [[aT, rTop], [aB, rBot]]) tb.add(tapeMat, boxAt(UB.clone(), tan(a), YU, rad(a), pt(a, r, 0), cw, Lstk + 0.04, lh * 1.04));
    for (const sg of [1, -1]) for (const f of [0.25, 0.55, 0.8]) for (const [S, E, am] of [[pt(aT, rTop, sg * Y1), pt(aM, rN, sg * (Y1 + ew)), (aT + aM) / 2], [pt(aM, rN, sg * (Y1 + ew)), pt(aB, rBot, sg * Y1), (aM + aB) / 2]]) {
      const fr = barFrame(S, E, am), c = S.clone().lerp(E, f);
      tb.add(M.insul, boxAt(UB.clone(), fr.ex, fr.ey, fr.ez, c, cw * 0.98, lh * 0.9, 0.02));
    }
    cb.build(G.coil); tb.build(G.coil, { cast: false });

    /* cooling: radial air through the ducts between the packets (typical choice), arrows move outwards */
    const nAng = 48, ca = K.arrowG(V3(0, 0, 0), V3(0, 1, 0), 0.04), ci = inst(ca, coolMat, Math.max(1, np - 1) * nAng, G.cool, false);
    ST.coolIm = ci; ST.nAng = nAng;

    /* terminal box, ring buses and 3 cable sets to the converter */
    const yR = -(Y1 + ew + 0.05), aTb = 0, rTb = 1.7, yTb = -1.0;
    b = new Bucket();
    b.add(M.paint, K.rbox(0.62, 0.34, 0.5, 0.02).applyMatrix4(new THREE.Matrix4().makeTranslation(...pt(aTb, rTb, yTb).toArray())));
    b.add(M.paint2, K.rbox(0.66, 0.05, 0.54, 0.015).applyMatrix4(new THREE.Matrix4().makeTranslation(...pt(aTb, rTb, yTb - 0.19).toArray())));
    for (let i = 0; i < 4; i++) for (const sx of [-1, 1]) { const p = pt(aTb, rTb, yTb - 0.218).add(V3(0.26 * sx, 0, (i - 1.5) * 0.12)); bolt(G.term, M.steelD, p, 0.012, 0.012); }
    b.build(G.term);
    const rC = rk * 1.9 + 0.17;
    for (let j = 0; j < 3; j++) {
      const z = (j - 1) * 0.1, rr = rN + (j - 1) * 0.034, aj = (j - 1) * 0.04;
      const ring = new THREE.Mesh(K.tube(Array.from({ length: 96 }, (_, i) => pt(i * TAU / 96, rr, yR)), 0.009, 192, 6, true), cableMat[j]); ring.castShadow = true; G.term.add(ring);
      const link = [pt(aj, rr, yR), pt(0, (rr + 2.05) / 2, (yR + yTb) / 2).add(V3(0, 0, z * 0.5)), pt(0, 2.03, yTb).add(V3(0, 0, z))];
      G.term.add(Object.assign(new THREE.Mesh(K.tube(link, 0.014, 24, 8), cableMat[j]), { castShadow: true }));
      for (const s2 of [-1, 1]) {
        const zz = z + s2 * 0.022, run = [pt(0, 1.39, yTb).add(V3(0, 0, zz)), pt(0, 1.2, yTb - 0.03).add(V3(0, 0, zz)), pt(0, rC, yTb - 0.25).add(V3(0, 0, zz)), pt(0, rC, yTb - 0.8).add(V3(0, 0, zz)), pt(0, rC, yTb - 1.15).add(V3(0, 0, zz))];
        G.term.add(Object.assign(new THREE.Mesh(K.tube(run, 0.024, 48, 10), cableMat[j]), { castShadow: true }));
        const cap = pt(0, rC, yTb - 1.15).add(V3(0, 0, zz)); G.term.add(Object.assign(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.06, 12).translate(cap.x, cap.y, cap.z), M.copper), { castShadow: true }));
      }
    }
    flushBolts();
    ST.termPos = { aTb, rTb, yTb, yR };
  }

  function hideCoil(on) {
    const w = ST.wind, k = ST.coilIdx, { yc } = d, Q = d.Q; if (!w || w.coil === (on ? k : -1)) return;
    const idx = [[w.lay, 2 * k], [w.lay, 2 * ((k + yc) % Q) + 1], [w.arms, 4 * k], [w.arms, 4 * k + 1], [w.arms, 4 * k + 2], [w.arms, 4 * k + 3], [w.nose, 2 * k], [w.nose, 2 * k + 1]];
    if (on) { w.saved = idx.map(([im, i]) => { const m = new THREE.Matrix4(); im.getMatrixAt(i, m); return m; }); idx.forEach(([im, i]) => { im.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0)); im.instanceMatrix.needsUpdate = true; }); w.coil = k; }
    else if (w.saved) { idx.forEach(([im, i], n) => { im.setMatrixAt(i, w.saved[n]); im.instanceMatrix.needsUpdate = true; }); w.saved = null; w.coil = -1; }
  }

  function setTint(v) {
    const im = ST.magIm; if (!im || Math.abs(v - ST.tint) < 0.01) return; ST.tint = v;
    const { poles } = cfg, ns = d.ninS;
    for (let k = 0; k < poles; k++) { col.copy(colW).lerp(k % 2 ? colS : colN, v); for (let j = 0; j < ns; j++) im.setColorAt(k * ns + j, col); }
    im.instanceColor.needsUpdate = true;
  }

  function updateCool(time, op) {
    const ci = ST.coolIm; if (!ci || op < 0.01) return;
    const { Lstk } = cfg, { Ryi, Rso } = d, np = ST.np, pl = ST.pl, duct = ST.duct, nAng = ST.nAng, span = Rso - Ryi + 0.5;
    for (let j = 0; j < np - 1; j++) for (let i = 0; i < nAng; i++) {
      const a = (i + 0.5) * TAU / nAng, f = (time * 0.35 + (i * 0.37 + j * 0.61) % 1) % 1, r0 = Ryi - 0.3 + f * span, len = 0.24 * Math.sin(Math.PI * f) + 0.001, y = -Lstk / 2 + (j + 1) * pl + j * duct + duct / 2;
      const u = rad(a); put(ci, j * nAng + i, pt(a, r0, y), tan(a), u, tan(a).cross(u), len * 0.7, len, len * 0.7);
    }
    ci.instanceMatrix.needsUpdate = true;
  }

  /* =================== build + rebuild =================== */
  buildRotorSide(); buildStatorSide();
  const touch = () => { for (const k of Object.keys(G)) G[k].userData.op = undefined; ST.wind && (ST.wind.coil = -1); };
  touch();

  /* =================== steps =================== */
  const yTop = () => d.Rso;                     // world height of the top of the stator
  const front = () => cfg.Lstk / 2;
  const cam = (tgt, dist, az, el) => ({ tgt, d: dist, az, el });
  const camOf = f => ({ get tgt() { return f().tgt; }, get d() { return f().d; }, get az() { return f().az; }, get el() { return f().el; } });
  const steps = [
    { title: L('Dış rotorlu KMSG, monte', 'Outer-rotor PMSG, assembled'), meta: L('3 MW · 15 dev/dk', '3 MW · 15 rpm'),
      text: dyn(lg => lg === 'tr' ? `Rüzgâr türbininin göbeği, sabit ana mil (kingpin) üzerinde dönen dış rotora doğrudan bağlanır; dişli kutusu yoktur. Stator mile bağlıdır, mıknatıslar dönen kasanın içindedir. Hava aralığı çapı ${fmt(cfg.Dg)} m, paket boyu ${fmt(cfg.Lstk)} m'dir.` : `The turbine hub drives the outer rotor directly on a stationary main shaft (kingpin); there is no gearbox. The stator is fixed to the shaft and the magnets sit inside the rotating housing. Air-gap diameter is ${fmt(cfg.Dg)} m, stack length ${fmt(cfg.Lstk)} m.`),
      cam: camOf(() => cam([0, -0.15, 0.7], 19.5, 38, 15)) },
    { title: L('Ön kapak ve fren diski', 'Front cover and brake disc'), meta: L('bakım kapağı', 'service cover'),
      text: dyn(lg => lg === 'tr' ? 'Ön kapak rotor kollarını kapatır ve içeri toz girmesini önler. Fren diski rotora bağlıdır; kaliperler duran ana mile tutturulmuştur ve rotoru park konumunda kilitler. İkisi önden çıkar.' : 'The front cover closes the rotor spokes and keeps dust out. The brake disc turns with the rotor; the callipers hang from the stationary shaft and hold the rotor when parked. Both come off the front.'),
      cam: camOf(() => cam([0, 0, 2.8], 22, 66, 12)) },
    { title: L('Rotor gövdesi', 'Rotor housing'), meta: L('yoke + kollar + uç plakası', 'yoke + spokes + end plate'),
      text: dyn(lg => lg === 'tr' ? `Rotor gövdesi, ${fmt(d.tRy * 1000, 0)} mm kalınlığında çelik bir yoktan (manyetik dönüş yolu), 12 yapısal koldan ve göbek yatağına bağlanan uç plakasından oluşur. Mıknatıslar yokun içine yapışıktır; gövde statorun üzerinden ileri doğru çekilir.` : `The housing is a ${fmt(d.tRy * 1000, 0)} mm steel yoke (the magnetic return path), 12 structural spokes and an end plate carried by the hub bearings. The magnets are bonded to the inside of the yoke; the housing is drawn forward off the stator.`),
      cam: camOf(() => cam([0, 0, 2.4], 21, 74, 10)) },
    { title: L('Mıknatıs halkası', 'Magnet ring'), meta: dyn(lg => `${cfg.poles} ${lg === 'tr' ? 'kutup' : 'poles'}`),
      text: dyn(lg => lg === 'tr' ? `Yokun iç yüzünde ${cfg.poles} kutup, N ve S dönüşümlü sıralanır; mıknatıslama yönü radyaldir (ok: S'den N'ye). Her kutup ${d.ninS} yapıştırılmış parçadan oluşur. Frekans f = p·n/60 ile ${fmt(cfg.poles / 2 * 15 / 60, 1)} Hz (p: kutup çifti).` : `${cfg.poles} poles, alternating N and S, line the inside of the yoke; magnetisation is radial (arrows point S to N). Each pole is ${d.ninS} glued segments. Frequency f = p·n/60 gives ${fmt(cfg.poles / 2 * 15 / 60, 1)} Hz at 15 rpm (p: pole pairs).`),
      cam: camOf(() => cam([0, 0, 3.4], 14, 56, 14)) },
    { title: L('Tek kutup', 'One pole'), meta: dyn(lg => `τp = ${fmt(d.tp * 1000, 0)} mm`),
      text: dyn(lg => lg === 'tr' ? `Kutup adımı τp = π·Dg/2p = ${fmt(d.tp * 1000, 1)} mm; mıknatıs bunun %${fmt(cfg.mf * 100, 0)}'i, yani ${fmt(d.wm * 1000, 1)} mm genişliğinde ve ${fmt(cfg.hm * 1000, 0)} mm kalınlığındadır (NdFeB, Br ${fmt(D.Br, 2)} T). Parçalar arasındaki yapıştırıcı hattı girdap akımı kaybını azaltır; ince cam elyaf bantlar parçaları tutar.` : `The pole pitch is τp = π·Dg/2p = ${fmt(d.tp * 1000, 1)} mm; the magnet covers ${fmt(cfg.mf * 100, 0)} % of it, ${fmt(d.wm * 1000, 1)} mm wide and ${fmt(cfg.hm * 1000, 0)} mm thick (NdFeB, Br ${fmt(D.Br, 2)} T). The glue lines between segments cut eddy-current loss; thin glass-fibre bands hold the segments.`),
      cam: camOf(() => cam([0, 2.52, 3.4], 0.95, 50, -42)) },
    { title: L('Hava aralığı', 'Air gap'), meta: dyn(lg => `g = ${fmt(cfg.g * 1000, 1)} mm`),
      text: dyn(lg => lg === 'tr' ? `Stator diş uçları ile mıknatıs yüzü arasındaki ${fmt(cfg.g * 1000, 1)} mm'lik boşluk akının geçtiği yerdir. Düz mıknatıs hattında Bg ≈ Br·hm/(hm+μr·g) = ${fmt(d.Bg, 2)} T (Carter ve kaçak ihmal). Aralık çizimde gerçek ölçüsündedir, büyütülmemiştir.` : `The ${fmt(cfg.g * 1000, 1)} mm between tooth tips and magnet faces is where the flux crosses. With a linear magnet, Bg ≈ Br·hm/(hm+μr·g) = ${fmt(d.Bg, 2)} T (Carter factor and leakage ignored). The gap is drawn at its true size, not enlarged.`),
      cam: camOf(() => cam([0, d.Rg, 0.62], 0.5, 22, 20)) },
    { title: L('Stator sac paketi', 'Stator lamination stack'), meta: dyn(lg => `${d.Q} ${lg === 'tr' ? 'oluk' : 'slots'}`),
      text: dyn(lg => lg === 'tr' ? `Paket, ${d.Q} açık oluklu ve dişli sac segmentlerinden oluşur; ${ST.np} paket arasında ${fmt(ST.duct * 1000, 0)} mm'lik radyal kanallar bırakılır. İç tarafta iki örümcek (kol takımı) paketi ana mil flanşına bağlar. q = Q/(3p) = ${fmt(d.q, 2)}.` : `The stack is built from sheet segments with ${d.Q} open slots and teeth; ${ST.np} packets are separated by ${fmt(ST.duct * 1000, 0)} mm radial ducts. Two spiders on the inside tie the stack to the shaft flange. q = Q/(3p) = ${fmt(d.q, 2)}.`),
      cam: camOf(() => cam([0, 0, 0], 13.5, 30, 20)) },
    { title: L('Tek sac', 'One lamination'), meta: L('0,5 mm silisli çelik', '0.5 mm silicon steel'),
      text: dyn(lg => lg === 'tr' ? `Sac 0,5 mm kalınlıkta silisli elektrik çeliğidir ve her yüzü yalıtım kaplıdır; paket içinde girdap akımı bu yüzden yolunu bulamaz. Diş genişliği ${fmt(d.wt * 1000, 1)} mm, oluk genişliği ${fmt(d.ws * 1000, 1)} mm, oluk derinliği ${fmt(d.hs * 1000, 0)} mm. Çizimde kalınlık 10 kat büyütülmüştür.` : `The sheet is 0.5 mm silicon electrical steel with an insulating coat on each face, so eddy currents cannot cross the stack. Tooth width is ${fmt(d.wt * 1000, 1)} mm, slot width ${fmt(d.ws * 1000, 1)} mm, slot depth ${fmt(d.hs * 1000, 0)} mm. Thickness is drawn 10 times too large.`),
      cam: camOf(() => cam([0, d.Rso - 0.04, front() + 0.9], 2.5, 12, 48)) },
    { title: L('Sargı', 'Winding'), meta: L('çift katlı, q = 1', 'double layer, q = 1'),
      text: dyn(lg => lg === 'tr' ? `Kalıpta sarılmış bobinler oluklara iki kat halinde yerleşir; bobin adımı ${d.yc} oluk. Faz sırası kutup çifti başına A, −C, B, −A, C, −B olur ve renkler yalnızca ayırt etmek içindedir. Bobin başları sacın iki yanında ${fmt(d.ew * 1000, 0)} mm taşar.` : `Form-wound coils sit in the slots in two layers with a coil span of ${d.yc} slots. The phase order per pole pair is A, −C, B, −A, C, −B; colours are only for telling phases apart. The end windings overhang the stack by ${fmt(d.ew * 1000, 0)} mm on each side.`),
      cam: camOf(() => cam([0, d.Rso - 0.1, front() + 0.1], 4.2, 28, 24)) },
    { title: L('Tek bobin', 'One coil'), meta: dyn(lg => `${d.Nc} ${lg === 'tr' ? 'sarım' : 'turns'}`),
      text: dyn(lg => lg === 'tr' ? `Bobin ${d.Nc} sarımlı, dikdörtgen kesitli emaye bakır iletkenden yapılır ve oluk yalıtımıyla bantlanır (sargı yapısı örnektir). ${d.a} paralel koldan faz başına ${fmt(d.Nph, 0)} seri sarım, kol başına ≈ ${fmt(d.Ipath, 0)} A düşer. Bu sarımla boşta EMK yaklaşık ${fmt(d.Eph * Math.sqrt(3), 0)} V (hat).` : `The coil is ${d.Nc} turns of rectangular enamelled copper, taped and fitted with slot insulation (the winding layout is an example). ${d.a} parallel paths give ${fmt(d.Nph, 0)} series turns per phase and ≈ ${fmt(d.Ipath, 0)} A per path. No-load line EMF comes to about ${fmt(d.Eph * Math.sqrt(3), 0)} V.`),
      cam: camOf(() => cam([0, d.Rso + 0.1, 0], 3.0, 52, 26)) },
    { title: L('Soğutma', 'Cooling'), meta: L('radyal kanallar (tipik)', 'radial ducts (typical)'),
      text: dyn(lg => lg === 'tr' ? `Sac paketleri arasındaki radyal kanallardan zorlamalı hava geçer ve bakır ile demir kayıplarını taşır; bu seçim tipiktir, sıvı soğutma da kullanılır. Kayıp ısı hava aralığından ve bobin başlarının yanından çıkarılır.` : `Forced air passes through the radial ducts between the packets and carries off copper and iron losses; this choice is typical, liquid cooling is also used. The heat leaves through the air gap and past the end windings.`),
      cam: camOf(() => cam([0, d.Rso - 0.1, 0.1], 4.0, 24, 40)) },
    { title: L('Klemens kutusu ve kablolar', 'Terminal box and cables'), meta: L('3 faz → konvertör', '3 phases → converter'),
      text: dyn(lg => lg === 'tr' ? `Üç faz halka baraları paralel kollar arasında bağlantıyı kurar ve klemens kutusuna iner. Oradan üç kablo seti içi boş ana milin içinden nasele geçer ve konvertöre gider. Anma hat akımı yaklaşık ${fmt(d.Iph, 0)} A'dır (690 V, 3 MW, cosφ = 1).` : `Three ring buses join the parallel paths and drop to the terminal box. From there three cable sets run through the hollow shaft to the nacelle and on to the converter. Rated line current is about ${fmt(d.Iph, 0)} A (690 V, 3 MW, cos φ = 1).`),
      cam: camOf(() => cam(wp(...pt(0, 1.55, -1.1).toArray()).toArray(), 6.5, 158, 8)) },
    { title: L('Çalışan makine', 'Running machine'), meta: dyn(lg => `f = ${fmt(cfg.poles / 2 * rpm / 60, 1)} Hz`),
      text: dyn(lg => lg === 'tr' ? `Rotor döndükçe hava aralığındaki akı yoğunluğu dalga olarak ilerler; oklar yönü ve büyüklüğü gösterir. f = p·n/60 olduğundan ${fmt(rpm, 1)} dev/dk'da ${cfg.poles} kutup ${fmt(cfg.poles / 2 * rpm / 60, 1)} Hz verir. Kasa, kapak ve mıknatıslar okları görmek için yarı saydam çizilmiştir.` : `As the rotor turns, the flux density in the air gap travels as a wave; the arrows show direction and size. Since f = p·n/60, ${cfg.poles} poles at ${fmt(rpm, 1)} rpm give ${fmt(cfg.poles / 2 * rpm / 60, 1)} Hz. The housing, cover and magnets are drawn translucent so the arrows can be seen.`),
      cam: camOf(() => cam([0, 0, 0.3], 14, 36, 16)) }
  ];

  /* =================== labels =================== */
  const at = (grp, f) => () => { const q = f(); return worldOf(grp, q.x, q.y, q.z)(); };      // anchor on a moving group, evaluated lazily
  const aw = f => () => { const q = f(); return wp(q.x, q.y, q.z); };                          // anchor in the fixed machine frame
  const lb = (a, tr, en, k0, k1, dx, dy) => ({ at: a, text: L(tr, en), k0, k1, dx, dy });
  const vl = (a, f, k0, k1, dx, dy) => ({ at: a, text: () => f(lang()), k0, k1, dx, dy, value: true });
  const top = (r, y) => pt(Math.PI / 2, r, y);
  const labels = [
    lb(aw(() => V3(0, 0, 0)), 'Sabit ana mil (kingpin)', 'Stationary shaft (kingpin)', 0, 0, -90, 60),
    lb(at(G.cover, () => top(d.Rro - 0.2, d.Lr / 2 + 0.2)), 'Ön kapak', 'Front cover', 0, 1, 70, -50),
    lb(at(G.brake, () => pt(Math.PI / 2, 1.0, d.Lr / 2 + 0.42)), 'Fren diski + kaliper', 'Brake disc + calliper', 0, 1, -80, -50),
    lb(at(G.hous, () => pt(Math.PI * 0.75, d.Rro, 0)), 'Dış rotor gövdesi', 'Outer rotor housing', 0, 0, -90, -20),
    vl(aw(() => pt(0, d.Rro, 0)), lg => `Dg = ${fmt(cfg.Dg, 1)} m`, 0, 0, 80, 40),
    lb(at(G.cover, () => pt(-Math.PI / 4, d.Rro - 0.1, d.Lr / 2 + 0.2)), 'Kapak (çıkarıldı)', 'Cover (off)', 1, 1, 70, 50),
    lb(at(G.hous, () => pt(Math.PI / 2, d.Rro, d.Lr / 2 - 0.1)), 'Rotor yoku', 'Rotor yoke', 2, 2, 80, -60),
    lb(at(G.hous, () => pt(Math.PI / 4, 1.5, d.Lr / 2 + 0.17)), '12 yapısal kol', '12 spokes', 2, 2, 80, 20),
    lb(at(G.hous, () => pt(Math.PI * 0.6, d.rk + 0.34, d.Lr / 2 + 0.36)), 'Göbek + yataklar', 'Hub + bearings', 2, 2, -90, -40),
    lb(aw(() => pt(0, d.rk, d.Lr / 2 + 0.3)), 'Sabit mil', 'Stationary shaft', 2, 2, -90, 50),
    lb(at(G.mag, () => pt(Math.PI / 4, d.Rmi, 0)), 'Mıknatıs halkası', 'Magnet ring', 3, 3, 80, -50),
    vl(at(G.mag, () => pt(0, d.Rmi - 0.04, 0)), lg => `${cfg.poles} ${lg === 'tr' ? 'kutup' : 'poles'}`, 3, 3, 80, 30),
    lb(at(G.mag, () => pt(-Math.PI / 3, d.Rmi - 0.04, 0)), 'Radyal mıknatıslama (N içe, S dışa)', 'Radial magnetisation (N in, S out)', 3, 3, -80, 50),
    lb(at(G.hous, () => pt(Math.PI * 0.8, d.Rro, 0.3)), 'Rotor yoku (saydam)', 'Rotor yoke (ghosted)', 3, 3, -90, -40),
    vl(at(G.mag, () => pt(ST.a0 - d.tp / 2 / d.Rg, d.Rmi - 0.004, ST.yDim)), lg => `τp = ${fmt(d.tp * 1000, 1)} mm`, 4, 4, -90, -50),
    vl(at(G.mag, () => pt(ST.a0 + d.wm / 2 / d.Rg, d.Rmi - 0.004, ST.yDim + 0.045)), lg => `${lg === 'tr' ? 'mıknatıs' : 'magnet'} ${fmt(d.wm * 1000, 1)} mm`, 4, 4, 90, -50),
    lb(at(G.mag, () => pt(ST.a0, d.Rmi + 0.0, cfg.Lstk / 2 - 0.15)), 'NdFeB parçası', 'NdFeB segment', 4, 4, 80, 40),
    lb(at(G.mag, () => pt(ST.a0 + 0.55 * d.tp / d.Rg, d.Rmi, cfg.Lstk / 2 - 0.3 - 0.0015)), 'Yapıştırıcı hattı', 'Glue line', 4, 4, 90, 90),
    lb(at(G.mag, () => pt(ST.a0 - 0.6 * d.tp / d.Rg, d.Rmi, cfg.Lstk / 2 - 0.01)), 'Cam elyaf bant', 'Glass-fibre band', 4, 4, -90, 40),
    vl(aw(() => top(d.Rg, front() + 0.004)), lg => `g = ${fmt(cfg.g * 1000, 1)} mm`, 5, 5, 90, -60),
    lb(aw(() => top(d.Rso - 0.01, front())), 'Stator diş ucu', 'Stator tooth tip', 5, 5, -90, -40),
    lb(aw(() => top(d.Rmi + 0.01, front())), 'Mıknatıs yüzü', 'Magnet face', 5, 5, 90, 50),
    vl(aw(() => top(d.Rg, -0.05)), lg => `Bg ≈ ${fmt(d.Bg, 2)} T`, 5, 5, -90, 40),
    lb(aw(() => top(d.Rso - 0.03, front())), 'Açık oluk ve diş', 'Open slot and tooth', 6, 6, 70, -60),
    lb(aw(() => top((d.Ryi + d.Rsb) / 2, front())), 'Stator yoku', 'Stator yoke', 6, 6, -80, -40),
    lb(aw(() => pt(Math.PI * 0.3, d.Ryi - 0.4, front() - 0.09)), 'Stator örümceği', 'Stator spider', 6, 6, 90, 70),
    lb(aw(() => pt(Math.PI * 1.1, d.rk * 1.9, -front() + 0.02)), 'Kingpin flanşı', 'Shaft flange', 6, 6, -90, 70),
    vl(aw(() => pt(0, d.Rso, 0)), lg => `Q = ${d.Q}`, 6, 6, 80, 20),
    lb(at(G.sheet, () => pt(Math.PI / 2, d.Rso - 0.03, 0.0)), 'Tek sac segmenti', 'One sheet segment', 7, 7, 90, -60),
    vl(at(G.sheet, () => pt(Math.PI / 2 + 0.01, d.Rso - 0.02, 0.0)), lg => `${lg === 'tr' ? 'diş' : 'tooth'} ${fmt(d.wt * 1000, 1)} mm`, 7, 7, -90, -50),
    vl(at(G.sheet, () => pt(Math.PI / 2 - 0.5 * TAU / d.Q, d.Rsb + 0.02, 0.0)), lg => `${lg === 'tr' ? 'oluk' : 'slot'} ${fmt(d.ws * 1000, 1)} mm`, 7, 7, 90, 50),
    lb(at(G.sheet, () => pt(Math.PI / 2, d.Ryi + 0.015, 0.0)), 'Yalıtım kaplaması (2–5 µm, tipik)', 'Insulating coat (2–5 µm, typical)', 7, 7, -90, 60),
    lb(aw(() => top(d.Rso - 0.005, front())), 'Oluk kaması', 'Slot wedge', 8, 8, 90, -60),
    lb(aw(() => top(ST.dimW.rN, front() + 0.2)), 'Bobin başı', 'End winding', 8, 8, -90, -50),
    lb(aw(() => top(d.Rsb + 0.03, front() + 0.03)), 'Oluk yalıtımı (liner)', 'Slot liner', 8, 8, 80, 50),
    vl(aw(() => pt(Math.PI / 2 + 3 * TAU / d.Q, d.Rso, front() + 0.1)), lg => 'A  −C  B  −A  C  −B', 8, 8, -100, 60),
    vl(at(G.coil, () => pt(ST.coilMid, ST.dimW.rN, front() + d.ew + 0.04)), lg => `${d.Nc} ${lg === 'tr' ? 'sarım / bobin' : 'turns / coil'}`, 9, 9, 80, -50),
    lb(at(G.coil, () => pt((ST.coilIdx + 0.5) * TAU / d.Q, ST.dimW.rTop, 0.25)), 'Bant yalıtımı', 'Ground-wall tape', 9, 9, -90, -40),
    lb(at(G.coil, () => pt((ST.coilIdx + 0.5) * TAU / d.Q, ST.dimW.rTop, -front() - 0.04)), 'Emaye bakır iletken', 'Enamelled copper', 9, 9, -90, 50),
    vl(at(G.coil, () => pt(ST.coilMid, ST.dimW.rN, -front() - d.ew)), lg => `${lg === 'tr' ? 'adım' : 'span'} ${d.yc} ${lg === 'tr' ? 'oluk' : 'slots'}`, 9, 9, 80, 40),
    lb(aw(() => top(d.Rsb + 0.03, -front() + ST.pl + ST.duct / 2)), 'Radyal kanal (8 mm)', 'Radial duct (8 mm)', 10, 10, 80, -60),
    lb(aw(() => V3(0, 0, 0)), 'Soğutma havası (tipik)', 'Cooling air (typical)', 10, 10, -90, 60),
    lb(aw(() => top(d.Rso + 0.04, front())), 'Hava aralığından çıkış', 'Exit through the gap', 10, 10, 90, 20),
    lb(aw(() => pt(0, 1.7, -1.0)), 'Klemens kutusu', 'Terminal box', 11, 11, 80, -60),
    lb(aw(() => pt(0, d.rk * 1.9 + 0.17, -2.0)), 'Kablo setleri → konvertör', 'Cable sets → converter', 11, 11, 80, 50),
    lb(aw(() => pt(Math.PI * 0.5, ST.dimW.rN, -(ST.dimW.Y1 + d.ew + 0.05))), 'Faz halka barası', 'Phase ring bus', 11, 11, -90, -40),
    lb(aw(() => pt(Math.PI * 0.4, d.rk * 1.9, -0.9)), 'Kingpin flanşı', 'Kingpin flange', 11, 11, -90, 60),
    vl(aw(() => V3(0, 0, 0)), lg => `n = ${fmt(rpm, 1)} ${lg === 'tr' ? 'dev/dk' : 'rpm'}`, 12, 12, -80, 60),
    vl(aw(() => top(d.Rg, 0)), lg => `f = p·n/60 = ${fmt(cfg.poles / 2 * rpm / 60, 1)} Hz`, 12, 12, 80, -60),
    vl(aw(() => pt(0, d.Rg, 0)), lg => `${cfg.poles} ${lg === 'tr' ? 'kutup' : 'poles'}`, 12, 12, 90, 20),
    lb(aw(() => top(d.Rg, front())), 'İlerleyen alan okları', 'Travelling-field arrows', 12, 12, -90, -50)
  ];

  /* =================== apply =================== */
  const N = steps.length;
  let tilt = 0;
  function apply(s, time) {
    const p2 = P(s, 1), p3 = P(s, 2), p4 = P(s, 3), p5 = P(s, 4), p6 = P(s, 5), p7 = P(s, 6), p8 = P(s, 7), p9 = P(s, 8), p10 = P(s, 9), p11 = P(s, 10), p12 = P(s, 11), p13 = P(s, 12);
    const e = ease, ret = (a, b) => sstep(a, b, p13);
    // p<k> is the progress of the motion that brings step k into its rest view (K.P(s, k-1))
    const w = 2 * Math.PI * rpm / 60, spin = sstep(0, 0.2, p13) * w * time;
    G.cover.position.y = 4.4 * e(p2) * (1 - ret(0.55, 1)); G.brake.position.y = 5.2 * e(p2) * (1 - ret(0.6, 1));
    G.hous.position.y = 3.4 * e(p3) * (1 - ret(0.0, 0.6));
    G.mag.position.y = 3.4 * e(p3) * (1 - e(p6));
    G.hous.rotation.y = G.mag.rotation.y = G.cover.rotation.y = ST.disc.rotation.y = spin;
    setOp(G.cover, (1 - sstep(0, 0.7, p4)) + 0.1 * sstep(0.4, 0.8, p13));
    setOp(G.brake, (1 - sstep(0, 0.7, p4)) + 0.1 * sstep(0.4, 0.8, p13));
    setOp(G.hous, (1 - 0.92 * sstep(0, 0.6, p4)) * (1 - sstep(0.2, 1, p6)) + 0.1 * sstep(0, 0.3, p13));
    setOp(G.mag, clamp((1 - sstep(0, 0.5, p7)) + 0.25 * sstep(0, 0.3, p13), 0, 1));
    setTint(0.85 * sstep(0, 0.8, p4));
    ST.magArr.visible = p4 > 0.5 && p6 < 0.5; ST.dim.visible = p5 > 0.02 && p6 < 0.4;
    setOp(G.gap, sstep(0.3, 1, p6) * (1 - sstep(0, 0.4, p7)));
    G.wind.position.y = 1.8 * (1 - e(p9)); setOp(G.wind, sstep(0, 0.3, p9));
    const shY = 0.9 * e(p8) * (1 - sstep(0, 0.6, p9)); G.sheet.position.y = front() + 0.0004 + shY;
    setOp(G.sheet, sstep(0, 0.12, p8) * (1 - sstep(0.2, 0.7, p9)));
    const off = 0.5 * e(p10) * (1 - e(p11)), aM = ST.coilMid;
    G.coil.position.copy(rad(aM)).multiplyScalar(off); setOp(G.coil, off > 0.002 ? 1 : 0); hideCoil(off > 0.002);
    const cop = sstep(0, 0.5, p11) * (1 - sstep(0.3, 0.9, p12)); setOp(G.cool, cop); updateCool(time, cop);
    setOp(G.term, sstep(0, 0.6, p12));
    const fop = Math.max(sstep(0.2, 0.7, p6) * (1 - sstep(0, 0.4, p7)), sstep(0.4, 0.9, p13));
    setOp(G.field, fop);
    if (fop > 0.01) updateField(spin, 1);
  }

  function live(s) {
    const i = Math.round(s), f = cfg.poles / 2 * rpm / 60, T = HW.P / (2 * Math.PI * HW.nRated / 60);
    const row = (k, v) => ({ k, v });
    switch (i) {
      case 0: return [row(L('Güç', 'Power'), '3 MW'), row(L('Tork', 'Torque'), `${fmt(T / 1e6, 2)} MN·m`), row(L('Gerilim', 'Voltage'), `${D.VLL} V`)];
      case 1: case 2: return [row(L('Hız', 'Speed'), `${fmt(rpm, 1)} rpm`), row(L('Rotor çapı', 'Rotor diameter'), `${fmt(2 * d.Rro, 2)} m`)];
      case 3: return [row(L('Kutup', 'Poles'), `${cfg.poles}`), row(L('Mıknatıs payı', 'Magnet fraction'), `${fmt(cfg.mf * 100, 0)} %`)];
      case 4: return [row(L('Kutup adımı', 'Pole pitch'), `${fmt(d.tp * 1000, 1)} mm`), row('Bg', `${fmt(d.Bg, 2)} T`)];
      case 5: return [row(L('Hava aralığı', 'Air gap'), `${fmt(cfg.g * 1000, 1)} mm`), row('Bg', `${fmt(d.Bg, 2)} T`), row(L('Akı/kutup', 'Flux/pole'), `${fmt(d.Phi * 1000, 0)} mWb`)];
      case 6: return [row(L('Oluk', 'Slots'), `${d.Q}`), row('q', `${fmt(d.q, 2)}`), row(L('Diş B', 'Tooth B'), `${fmt(d.Bt, 2)} T`)];
      case 7: return [row(L('Sac', 'Sheet'), '0,5 mm'), row(L('Diş / oluk', 'Tooth / slot'), `${fmt(d.wt * 1000, 1)} / ${fmt(d.ws * 1000, 1)} mm`)];
      case 8: return [row(L('Bobin adımı', 'Coil span'), `${d.yc} ${lang() === 'tr' ? 'oluk' : 'slots'}`), row(L('Faz sargısı', 'Per phase'), `${fmt(d.Nph, 0)} ${lang() === 'tr' ? 'sarım' : 'turns'}`)];
      case 9: return [row(L('Sarım/bobin', 'Turns/coil'), `${d.Nc}`), row(L('Paralel kol', 'Parallel paths'), `${d.a}`), row(L('Kol akımı', 'Path current'), `${fmt(d.Ipath, 0)} A`)];
      case 10: return [row(L('Kanal', 'Ducts'), `${ST.np - 1} × 8 mm`), row(L('Soğutma', 'Cooling'), lang() === 'tr' ? 'hava (tipik)' : 'air (typical)')];
      case 11: return [row(L('Hat akımı', 'Line current'), `${fmt(d.Iph, 0)} A`), row(L('Hat gerilimi', 'Line voltage'), `${D.VLL} V`)];
      default: return [row(L('Hız', 'Speed'), `${fmt(rpm, 1)} rpm`), row('f = p·n/60', `${fmt(f, 2)} Hz`), row(L('Kutup', 'Poles'), `${cfg.poles}`)];
    }
  }

  /* =================== live link =================== */
  function setParams(p) {
    if (!p || typeof p !== 'object') return;
    const src = p['pmsg-params'] && typeof p['pmsg-params'] === 'object' ? { ...p, ...p['pmsg-params'] } : p;
    const nx = { ...cfg };
    for (const k of ['Dg', 'Lstk', 'poles', 'slots', 'hm', 'g']) if (isFinite(+src[k]) && src[k] !== null && src[k] !== '') nx[k] = +src[k];
    const mfv = src.magnetFrac ?? src.mf; if (isFinite(+mfv) && mfv !== null && mfv !== '') nx.mf = +mfv;
    const r = p['rotor-speed'] && typeof p['rotor-speed'] === 'object' ? p['rotor-speed'].rpm : src.rpm;
    if (isFinite(+r) && r !== null && r !== '' && r !== undefined) rpm = clamp(+r, 0, 40);
    const c2 = sanitize(nx), rotorKeys = ['Dg', 'Lstk', 'poles', 'hm', 'g', 'mf'], statorKeys = ['Dg', 'Lstk', 'poles', 'slots', 'g'];
    const chR = rotorKeys.some(k => c2[k] !== cfg[k]), chS = statorKeys.some(k => c2[k] !== cfg[k]) || (c2.hm !== cfg.hm);
    if (!chR && !chS) return;
    cfg = c2; d = derive(cfg);
    if (chR) buildRotorSide();
    if (chS) buildStatorSide();
    touch();
  }

  return {
    title: L('T4 · 3 MW doğrudan sürüşlü, dış rotorlu radyal akılı KMSG', 'T4 · 3 MW direct-drive outer-rotor radial-flux PMSG'),
    unit: 1, root, steps, labels, apply, live, setParams,
    animated: s => s > 9.5,
    dispose() { for (const k of Object.keys(G)) clear(G[k]); }
  };
}

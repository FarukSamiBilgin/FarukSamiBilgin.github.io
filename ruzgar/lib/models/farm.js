// T10 — 30 MW wind power plant: site, rows, wakes, 34.5 kV collector, substation, PCC, 154 kV line, reactive power flows.
// Drawn from DESIGN.farm / DESIGN.site / DESIGN.hawt / DESIGN.trafo; layout is a schematic of the design point, not a surveyed site.
import { DESIGN } from '../design.js';

export default function build(K, opts) {
  const { THREE, M, group, mesh, Bucket, boxG, rbox, cylY, coneY, cylAx, lathe, tube, loft, naca4, sstep, P, L, fade, V3, clamp, lerp, TAU, merge, rng } = K;
  const root = group();
  const Dd = DESIGN, F = Dd.farm, H = Dd.hawt, rose = Dd.site.rose;

  /* ---------- numbers ---------- */
  const D = H.D, hub = H.hub, N = F.N, perRow = N / 2, sx = F.spacingDown * D, sy = F.spacingCross * D;
  let kMax = 0; rose.forEach((v, i) => { if (v > rose[kMax]) kMax = i; });
  const thetaP = kMax * 22.5;                                                         // prevailing wind FROM (deg clockwise from N)
  const secTR = ['K', 'KKD', 'KD', 'DKD', 'D', 'DGD', 'GD', 'GGD', 'G', 'GGB', 'GB', 'BGB', 'B', 'BKB', 'KB', 'KKB'];
  const secEN = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  const th = thetaP * Math.PI / 180;
  const flow = V3(-Math.sin(th), 0, Math.cos(th)), cross = V3(-flow.z, 0, flow.x);   // world: x east, z south; flow = direction the wind blows to
  const psi = Math.atan2(-flow.z, flow.x);                                           // yaw: local +X (downwind) -> flow
  const kW = 0.075, Ct = 0.8;                                                        // Jensen decay constant and thrust coefficient (typical)
  const Dw = x => D + 2 * kW * x, defAt = x => (1 - Math.sqrt(1 - Ct)) * (D / Dw(x)) ** 2;
  const dw2 = Dw(sx), def2 = defAt(sx), pRatio = (1 - def2) ** 3;
  const Qc = F.Vmv ** 2 * (TAU * 50) * F.cable.c_uF_per_km * 1e-6 * F.cable.len / 1e3 / 1e6;   // V²ωC·ℓ (all cables), Mvar
  const S1 = Dd.trafo.S, uk1 = Dd.trafo.uk, i0t = 0.004, f1 = (H.P / S1);
  const Qt1 = N * (uk1 * S1 * f1 * f1 + i0t * S1) / 1e6;                                              // ten turbine transformers at rated output
  const Pn = N * H.P, fM = Pn / F.mainTrafo.S, Qm = (F.mainTrafo.uk * F.mainTrafo.S * fM * fM + 0.003 * F.mainTrafo.S) / 1e6;
  const Qneed = Qt1 + Qm - Qc;                                                                  // inductive demand the turbines/STATCOM must cover
  const Qcap = Math.sqrt(Dd.conv.Smax ** 2 - H.P ** 2);                                         // converter Q capability at rated P, per turbine
  const Zb = F.Vhv ** 2 / F.pcc.Ssc, Rpcc = Zb / Math.sqrt(1 + F.pcc.XR ** 2), Xpcc = Rpcc * F.pcc.XR;
  const dV1 = Xpcc * 1e6 / F.Vhv ** 2 * 100, dVP = Rpcc * Pn / F.Vhv ** 2 * 100;
  const Ifeed = (Pn / 2) / (Math.sqrt(3) * F.Vmv);
  const T = (x, d = 1) => x.toFixed(d).replace('.', ','), E = (x, d = 1) => x.toFixed(d);

  /* ---------- terrain ---------- */
  const SX = 4000, SZ = 3000;
  const sub = { u: 1000, v: 640 };
  const W = (u, v, y = 0) => V3(flow.x * u + cross.x * v, y, flow.z * u + cross.z * v);
  const roseC = V3(-1500, 0, 950);
  const raw = (x, z) => 60 + 44 * Math.sin(x * 0.0016 + 0.7) * Math.cos(z * 0.0021 - 0.3) + 24 * Math.sin(x * 0.0043 + z * 0.0037) + 13 * Math.cos(x * 0.0071 - z * 0.0052 + 1.2) + 5 * Math.sin(x * 0.019 + z * 0.013);
  const subC = W(sub.u, sub.v), hSub = raw(subC.x, subC.z), hRose = raw(roseC.x, roseC.z);
  const hf = (x, z) => {
    let h = raw(x, z);
    const m1 = 1 - sstep(130, 260, Math.hypot(x - subC.x, z - subC.z)); h = lerp(h, hSub, m1);
    const m2 = 1 - sstep(360, 520, Math.hypot(x - roseC.x, z - roseC.z)); h = lerp(h, hRose, m2);
    return h;
  };
  const gy = (x, z, dh = 0) => hf(x, z) + dh;
  const at = (u, v, dh = 0) => { const p = W(u, v); p.y = gy(p.x, p.z, dh); return p; };
  const terrain = group(root);
  {
    const g = new THREE.PlaneGeometry(SX, SZ, 100, 75).rotateX(-Math.PI / 2), pos = g.attributes.position, col = [], rnd = rng(11);
    for (let i = 0; i < pos.count; i++) pos.setY(i, hf(pos.getX(i), pos.getZ(i)));
    const c0 = new THREE.Color(0x4d5d3a), c1 = new THREE.Color(0x7a7a4b), c2 = new THREE.Color(0x8c8466), tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) { const y = (pos.getY(i) - 20) / 120, n = (rnd() - 0.5) * 0.1; tmp.copy(c0).lerp(c1, clamp(y + n, 0, 1)).lerp(c2, clamp(y * 1.3 - 0.8 + n, 0, 1)); col.push(tmp.r, tmp.g, tmp.b); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const gm = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.96, metalness: 0 });
    const tm = new THREE.Mesh(g.toNonIndexed(), gm); tm.receiveShadow = true; terrain.add(tm);
    // skirt so the site reads as a tile
    const sk = new Bucket(), edge = [];
    const strip = (a, b) => { const n = 80, pts = []; for (let i = 0; i <= n; i++) { const q = a.clone().lerp(b, i / n); pts.push(V3(q.x, hf(q.x, q.z), q.z)); }
      const pos2 = []; for (let i = 0; i < n; i++) { const p = pts[i], q = pts[i + 1]; pos2.push(p.x, p.y, p.z, p.x, -60, p.z, q.x, q.y, q.z, q.x, q.y, q.z, p.x, -60, p.z, q.x, -60, q.z); }
      const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(pos2, 3)); gg.computeVertexNormals(); return gg; };
    const hx = SX / 2, hz = SZ / 2;
    const soil = new THREE.MeshStandardMaterial({ color: 0x3a342c, roughness: 1, side: THREE.DoubleSide });
    for (const [a, b] of [[V3(-hx, 0, -hz), V3(hx, 0, -hz)], [V3(hx, 0, -hz), V3(hx, 0, hz)], [V3(hx, 0, hz), V3(-hx, 0, hz)], [V3(-hx, 0, hz), V3(-hx, 0, -hz)]]) sk.add(soil, strip(a, b));
    sk.build(terrain);
  }

  /* ---------- wind-rose glyph on the ground ---------- */
  const roseG = group(root);
  {
    const b = new Bucket(), Rr = 330, y0 = hRose + 0.8, mx = Math.max(...rose);
    b.add(M.concrete, new THREE.CylinderGeometry(Rr + 25, Rr + 25, 1.2, 48).translate(roseC.x, y0 - 0.2, roseC.z));
    for (const f of [0.25, 0.5, 0.75, 1]) b.add(M.steelD, new THREE.TorusGeometry(Rr * f, 1.4, 6, 64).rotateX(Math.PI / 2).translate(roseC.x, y0 + 0.9, roseC.z));
    const hi = new Bucket();
    rose.forEach((v, i) => {
      const a = (90 - i * 22.5) * Math.PI / 180, a0 = a - 0.19, a1 = a + 0.19, len = Rr * v / mx, seg = 8;
      const sh = new THREE.Shape(); sh.moveTo(0, 0); for (let k = 0; k <= seg; k++) { const aa = a0 + (a1 - a0) * k / seg; sh.lineTo(len * Math.cos(aa), -len * Math.sin(aa)); } sh.lineTo(0, 0);
      const g = new THREE.ExtrudeGeometry(sh, { depth: 7, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(roseC.x, y0 + 0.4, roseC.z);
      (i === kMax ? hi : b).add(i === kMax ? M.gold : M.paint2, g);
    });
    // north arrow
    b.add(M.red, new THREE.ConeGeometry(26, 70, 3).rotateX(-Math.PI / 2).translate(roseC.x, y0 + 3, roseC.z - Rr - 70));
    b.build(roseG); hi.build(roseG);
  }

  /* ---------- turbines (instanced) ---------- */
  const pos = [];                                     // base positions
  for (let r = 0; r < 2; r++) for (let i = 0; i < perRow; i++) pos.push(at((r - 0.5) * sx, (i - (perRow - 1) / 2) * sy));
  const turbG = group(root);
  const towerG = lathe([[2.15, 0], [2.15, 0.6], [2.0, 12], [1.85, 30], [1.7, 55], [1.58, 80], [1.5, 98]], 14);
  const nacG = (() => { const b = new Bucket(); b.add(M.paint2, rbox(10, 4, 4, 0.6, 1.2, 100, 0)); b.add(M.paint2, rbox(3.5, 3.2, 3.2, 0.5, 7.4, 99.8, 0)); b.add(M.dark, boxG(1.4, 0.2, 0.2, 5.5, 102.2, 0)); b.add(M.red, new THREE.SphereGeometry(0.28, 6, 4).translate(5.8, 102.5, 0)); return merge(b.map.get(M.paint2).concat(b.map.get(M.dark), b.map.get(M.red))); })();
  const rotG = (() => {
    const secs = [], R0 = 1.8, Lb = D / 2 - R0, n = 7, parts = [];
    const prof = [[0, 3.4, 1.0], [0.04, 4.0, 0.95], [0.16, 4.5, 0.6], [0.4, 3.2, 0.3], [0.7, 1.9, 0.2], [0.92, 1.0, 0.16], [1, 0.4, 0.14]];
    const loop = naca4('0018', 10);
    for (const [f, ch, thk] of prof) {
      const tw = (14 * (1 - f) ** 1.5) * Math.PI / 180, rad = R0 + f * Lb;
      secs.push(loop.map(([x, y]) => { const cz = (x - 0.3) * ch, tx = y * ch * thk * 3.2; return V3(tx * Math.cos(tw) + cz * Math.sin(tw), rad, cz * Math.cos(tw) - tx * Math.sin(tw)); }));
    }
    const bl = loft(secs, true);
    for (let k = 0; k < 3; k++) parts.push(bl.clone().rotateX(k * TAU / 3));
    parts.push(new THREE.SphereGeometry(2.1, 12, 8)); parts.push(new THREE.ConeGeometry(1.9, 4.0, 12).rotateZ(Math.PI / 2).translate(-2.6, 0, 0));
    return merge(parts);
  })();
  const padG = (() => { const b = new Bucket(); b.add(M.concrete, boxG(7, 0.3, 4.6, 6.5, 0.15, 3.0)); b.add(M.galv, rbox(3.2, 2.3, 2.4, 0.1, 6.5, 1.5, 3.0)); for (let i = 0; i < 10; i++) b.add(M.galv, boxG(0.05, 1.7, 0.4, 5.0 + i * 0.18, 1.4, 4.35)); b.add(M.dark, boxG(1.0, 2.0, 0.1, 0, 1.2, 2.1)); return merge(b.map.get(M.concrete).concat(b.map.get(M.galv), b.map.get(M.dark))); })();
  const mk = (geo, mat, n = N) => { const im = new THREE.InstancedMesh(geo, mat, n); im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; turbG.add(im); return im; };
  const iTower = mk(towerG, M.paint), iNac = mk(nacG, M.paint2), iRot = mk(rotG, M.paint2), iPad = mk(padG, M.galv);
  const hubLocal = V3(-5.2, 100, 0), qY = new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), psi), qX = new THREE.Quaternion(), one = new THREE.Vector3(), m4 = new THREE.Matrix4();
  const rotSpeed = H.nRated * TAU / 60;
  function poseTurbines(grow, time) {
    for (let i = 0; i < N; i++) {
      const e = grow(i), p = pos[i];
      one.set(e, e, e);
      m4.compose(p, qY, one); iTower.setMatrixAt(i, m4); iNac.setMatrixAt(i, m4); iPad.setMatrixAt(i, m4);
      const hp = hubLocal.clone().applyQuaternion(qY).multiplyScalar(e).add(p);
      qX.setFromAxisAngle(V3(1, 0, 0), time * rotSpeed + i * 0.7); m4.compose(hp, qY.clone().multiply(qX), one); iRot.setMatrixAt(i, m4);
    }
    for (const im of [iTower, iNac, iRot, iPad]) im.instanceMatrix.needsUpdate = true;
  }

  /* ---------- wakes ---------- */
  const wakeG = group(root), wakeMat = new THREE.MeshBasicMaterial({ color: 0x7fc4ff, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false });
  const ringHi = group(root);
  {
    const len = 1700, g = new THREE.CylinderGeometry(D / 2 + kW * len, D / 2, len, 28, 1, true).rotateZ(-Math.PI / 2).translate(len / 2, 0, 0);   // along +x, widens downwind
    pos.forEach((p, i) => { const m = new THREE.Mesh(g, wakeMat); m.position.set(p.x, p.y + hub, p.z); m.rotation.y = psi; m.position.add(hubLocal.clone().applyQuaternion(qY).setY(0)); wakeG.add(m); });
    const hb = new Bucket();
    for (let i = perRow; i < N; i++) { const p = pos[i], h = hubLocal.clone().applyQuaternion(qY).add(p); hb.add(M.glowRed, new THREE.TorusGeometry(D / 2 + 3, 1.6, 6, 48).rotateY(Math.PI / 2).rotateY(psi + Math.PI).translate(h.x, h.y, h.z)); }
    hb.build(ringHi, { cast: false });
  }
  // wind particles: slowed inside the wake (Jensen), drawn as small spheres at hub height
  const nP = 200, pg = new THREE.IcosahedronGeometry(3.2, 0), pm = new THREE.MeshBasicMaterial({ color: 0xe9f3ff, transparent: true, opacity: 0.85 });
  const windG = group(root), pInst = new THREE.InstancedMesh(pg, pm, nP); pInst.frustumCulled = false; windG.add(pInst);
  const rP = rng(5), pu = [], pv = [], py = [], uMin = -1700, uMax = 1700;
  for (let i = 0; i < nP; i++) { pu.push(uMin + rP() * (uMax - uMin)); pv.push((rP() - 0.5) * 2300); py.push(hub + (rP() - 0.5) * 80); }
  const Vref = 9;                                                                // m/s, drawn speed scale: 1 s of model time = 40 s of real time (display only)
  function windStep(dt) {
    for (let i = 0; i < nP; i++) {
      let u = pu[i], v = pv[i], d2 = 0;
      for (let k = 0; k < N; k++) { const tu = ((k < perRow ? 0 : 1) - 0.5) * sx, tv = ((k % perRow) - (perRow - 1) / 2) * sy, x = u - tu; if (x > 0 && Math.abs(v - tv) < Dw(x) / 2) d2 += defAt(x) ** 2; }
      pu[i] = u + Vref * (1 - Math.sqrt(d2)) * dt * 40; if (pu[i] > uMax) { pu[i] = uMin; pv[i] = (rP() - 0.5) * 2300; }
      const p = at(pu[i], pv[i]); p.y += py[i]; m4.compose(p, new THREE.Quaternion(), one.set(1, 1, 1)); pInst.setMatrixAt(i, m4);
    }
    pInst.instanceMatrix.needsUpdate = true;
  }

  /* ---------- collector cables ---------- */
  const cabG = group(root), feeders = [], cabMat = [new THREE.MeshBasicMaterial({ color: 0xffc766 }), new THREE.MeshBasicMaterial({ color: 0x6fd2ff })];
  class Poly {
    constructor(pts) { this.pts = pts; this.cum = [0]; for (let i = 1; i < pts.length; i++) this.cum.push(this.cum[i - 1] + pts[i].distanceTo(pts[i - 1])); this.len = this.cum[this.cum.length - 1]; }
    at(u, outP, outT) {
      const s = clamp(u, 0, 1) * this.len; let i = 1; while (i < this.cum.length - 1 && this.cum[i] < s) i++;
      const a = this.pts[i - 1], b = this.pts[i], f = (s - this.cum[i - 1]) / Math.max(1e-6, this.cum[i] - this.cum[i - 1]);
      outP.copy(a).lerp(b, f); outT.copy(b).sub(a).normalize();
    }
  }
  const drape = (corners, step = 40) => { const out = []; for (let k = 0; k < corners.length - 1; k++) { const a = corners[k], b = corners[k + 1], n = Math.max(1, Math.round(a.distanceTo(b) / step)); for (let i = (k ? 1 : 0); i <= n; i++) { const q = a.clone().lerp(b, i / n); q.y = gy(q.x, q.z, 2.2); out.push(q); } } return out; };
  const laneV = [930, 1000];
  const feederRoutes = [0, 1].map(r => {
    const u0 = (r - 0.5) * sx, ends = [];
    for (let i = 0; i < perRow; i++) ends.push(W(u0, (i - (perRow - 1) / 2) * sy));
    const uIn = sub.u - 40 + 12 * r;
    return ends.concat([W(u0, laneV[r]), W(uIn, laneV[r]), W(uIn, sub.v + 38)]);
  });
  feederRoutes.forEach((corn, r) => {
    const pts = drape(corn), b = new Bucket(), segs = [];
    for (let i = 0; i < pts.length - 1; i++) segs.push(cylAx(4, pts[i], pts[i + 1], 6));
    const geo = merge(segs), mm = new THREE.Mesh(geo, cabMat[r]); cabG.add(mm);
    feeders.push({ mesh: mm, segs: segs.length, poly: new Poly(pts), per: geo.attributes.position.count / segs.length });
  });
  // junction boxes at the turbine bases
  { const jb = new Bucket(); pos.forEach(p => jb.add(M.galv, boxG(7, 4, 7, p.x, p.y + 2, p.z))); jb.build(cabG); }

  /* ---------- substation yard ---------- */
  const yard = group(root); yard.position.set(subC.x, hSub, subC.z); yard.rotation.y = psi;
  const lat = (b, mat, x, z, h, w0, w1) => { const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; for (const [a, d] of c) b.add(mat, cylAx(h > 20 ? 0.25 : 0.12, V3(x + a * w0, 0, z + d * w0), V3(x + a * w1, h, z + d * w1), 5)); for (let k = 1; k < 6; k++) { const f = k / 6, w = lerp(w0, w1, f); b.add(mat, cylAx(0.07, V3(x - w, h * f, z - w), V3(x + w, h * f, z - w), 4)); b.add(mat, cylAx(0.07, V3(x - w, h * f, z + w), V3(x + w, h * f, z + w), 4)); } };
  {
    const b = new Bucket(), HX = 55, HZ = 38;
    b.add(M.concrete, boxG(2 * HX, 0.3, 2 * HZ, 0, 0.15, 0));
    for (const sz of [-1, 1]) b.add(M.galv, boxG(2 * HX, 0.06, 0.06, 0, 2.1, sz * HZ)); for (const sxx of [-1, 1]) b.add(M.galv, boxG(0.06, 0.06, 2 * HZ, sxx * HX, 2.1, 0));
    for (let i = -11; i <= 11; i++) { b.add(M.galv, boxG(0.08, 2.2, 0.08, i * 5, 1.1, HZ)); b.add(M.galv, boxG(0.08, 2.2, 0.08, i * 5, 1.1, -HZ)); }
    for (let i = -7; i <= 7; i++) { b.add(M.galv, boxG(0.08, 2.2, 0.08, HX, 1.1, i * 5)); b.add(M.galv, boxG(0.08, 2.2, 0.08, -HX, 1.1, i * 5)); }
    // 34.5 kV switchgear building
    b.add(M.paint2, boxG(22, 4.6, 8, -30, 2.6, -20)); b.add(M.paint, boxG(23, 0.4, 9, -30, 5.1, -20)); b.add(M.steelD, boxG(2.4, 3.0, 0.15, -34, 1.7, -15.9)); b.add(M.steelD, boxG(2.4, 3.0, 0.15, -26, 1.7, -15.9));
    for (let i = 0; i < 6; i++) b.add(M.dark, boxG(1.2, 0.6, 0.1, -39 + i * 3.4, 3.9, -15.9));
    // control building and mast
    b.add(M.paint2, boxG(14, 3.8, 7, -30, 2.2, 22)); b.add(M.paint, boxG(15, 0.4, 8, -30, 4.3, 22)); b.add(M.steelD, boxG(1.6, 2.6, 0.15, -26, 1.6, 18.5)); for (let i = 0; i < 4; i++) b.add(M.dark, boxG(1.6, 1.0, 0.1, -36 + i * 2.8, 2.6, 18.5));
    lat(b, M.galv, -40, 28, 22, 0.8, 0.25);
    // main transformer (simplified low-poly: tank, radiators, conservator, bushings, arresters)
    b.add(M.concrete, boxG(12, 0.5, 8, 10, 0.3, 0)); b.add(M.steelD, boxG(11, 0.12, 7, 10, 0.55, 0));
    const tm = new THREE.MeshStandardMaterial({ color: 0x8e9892, metalness: 0.35, roughness: 0.55 });
    b.add(tm, boxG(5.8, 3.3, 2.9, 10, 2.35, 0)); b.add(tm, boxG(6.0, 0.2, 3.1, 10, 4.1, 0));
    for (let i = 0; i < 18; i++) b.add(M.paint2, boxG(0.5, 2.5, 0.08, 6.7 - 0.0, 2.2, -1.2 + i * 0.14)), b.add(M.paint2, boxG(0.5, 2.5, 0.08, 13.3, 2.2, -1.0 + i * 0.13));
    b.add(M.paint2, cylAx(0.45, V3(7.6, 5.6, -1.2), V3(12.4, 5.6, -1.2), 14));
    for (const dx of [-1.5, 0, 1.5]) { b.add(M.porcelain, cylAx(0.17, V3(10 + dx, 4.2, 0.6), V3(10 + dx, 6.4, 0.6), 8)); b.add(M.porcelain, cylAx(0.1, V3(10 + dx, 4.2, -0.6), V3(10 + dx, 5.0, -0.6), 8)); b.add(M.polymer, cylAx(0.12, V3(10 + dx, 0.9, 2.2), V3(10 + dx, 4.0, 2.2), 8)); }
    b.add(M.paint2, boxG(0.6, 2.4, 3.0, 6.3, 2.2, 0));
    // STATCOM: two containers + dry coolers + coupling reactors
    for (const x of [-6, 8]) { b.add(M.paint2, boxG(12.2, 2.9, 2.9, x, 1.8, 28)); for (let i = 0; i < 6; i++) b.add(M.dark, boxG(0.9, 1.0, 0.06, x - 4.5 + i * 1.8, 2.2, 26.5)); b.add(M.steelD, boxG(12.4, 0.2, 3.1, x, 3.35, 28)); }
    b.add(M.alu, boxG(8, 1.6, 2.4, 24, 1.1, 28)); for (let i = 0; i < 4; i++) b.add(M.dark, new THREE.TorusGeometry(0.8, 0.06, 5, 20).rotateX(Math.PI / 2).translate(21 + i * 2, 2.0, 28));
    for (const x of [-9, -5.5, -2]) { b.add(M.alu, new THREE.CylinderGeometry(1.2, 1.2, 3.2, 20, 1, true).translate(x, 2.2, 16)); b.add(M.porcelain, cylAx(0.18, V3(x, 0.4, 16), V3(x, 0.8, 16), 8)); }
    // capacitor bank: racks of cans
    for (let k = 0; k < 3; k++) { const x = 18 + k * 5.5; b.add(M.galv, boxG(4.2, 0.08, 1.6, x, 1.4, -22)); b.add(M.galv, boxG(4.2, 0.08, 1.6, x, 3.2, -22)); for (const sxx of [-1, 1]) for (const sz of [-1, 1]) b.add(M.galv, boxG(0.1, 3.8, 0.1, x + sxx * 2.1, 1.9, -22 + sz * 0.75)); for (let t = 0; t < 3; t++) for (let c = 0; c < 6; c++) b.add(M.steel, boxG(0.5, 0.3, 0.6, x - 1.8 + c * 0.7, 1.7 + t * 0.6, -22)); }
    // 154 kV gantry: two lattice columns with a beam, live-tank breaker and disconnector poles
    for (const z of [-9, 0, 9]) { lat(b, M.galv, 40, z, 13, 0.7, 0.3); }
    b.add(M.galv, boxG(0.3, 0.3, 24, 40, 12.8, 0)); for (const z of [-7, 0, 7]) { b.add(M.porcelain, cylAx(0.14, V3(40, 12.8, z), V3(40, 10.8, z), 6)); b.add(M.alu, cylAx(0.05, V3(40, 10.8, z), V3(52, 11.0, z), 5)); }
    for (const z of [-7, 0, 7]) { b.add(M.polymer, cylAx(0.2, V3(32, 0.5, z), V3(32, 3.2, z), 8)); b.add(M.porcelain, cylAx(0.14, V3(44, 0.5, z), V3(44, 4.0, z), 8)); b.add(M.polymer, cylAx(0.18, V3(48, 0.5, z), V3(48, 3.6, z), 8)); b.add(M.steel, cylAx(0.3, V3(36, 2.6, z), V3(36.0, 2.6 + 0.0, z + 0.0), 8)); b.add(M.paint2, boxG(1.4, 1.0, 1.0, 36, 2.6, z)); b.add(M.alu, cylAx(0.05, V3(32, 3.2, z), V3(40, 10.8, z), 4)); }
    lat(b, M.galv, -48, -30, 24, 0.8, 0.25); lat(b, M.galv, 48, 30, 24, 0.8, 0.25); lat(b, M.galv, 48, -30, 24, 0.8, 0.25);
    b.build(yard);
  }
  // cable trenches in the yard (glow)
  { const tb = new Bucket(); tb.add(cabMat[0], boxG(0.5, 0.1, 54, -40, 0.34, 11)); tb.add(cabMat[1], boxG(0.5, 0.1, 54, -28, 0.34, 11)); tb.build(yard, { cast: false }); }

  /* ---------- 154 kV line and PCC ---------- */
  const lineG = group(root), pccG = group(root);
  const towerU = [1150, 1430, 1710, 1990];
  {
    const tb = new Bucket(), tpts = towerU.map(u => at(u, sub.v));
    const tg = (() => { const b = new Bucket(); lat(b, M.galv, 0, 0, 28, 1.8, 0.35); for (const [h, l] of [[22, 4.6], [25.5, 4.6], [29, 3.4]]) b.add(M.galv, boxG(0.3, 0.3, l * 2, 0, h, 0)); for (const h of [22, 25.5]) for (const z of [-4.4, 4.4]) b.add(M.polymer, cylAx(0.12, V3(0, h, z), V3(0, h - 2.2, z), 6)); b.add(M.polymer, cylAx(0.12, V3(0, 29, 0), V3(0, 29, 0.0), 6)); return merge([].concat(...[...b.map.values()])); })();
    const im = new THREE.InstancedMesh(tg, M.galv, towerU.length); im.castShadow = true; im.frustumCulled = false; lineG.add(im);
    tpts.forEach((p, i) => { m4.compose(p, qY, one.set(1, 1, 1)); im.setMatrixAt(i, m4); });
    // conductors: three phases (arms at 22 m: +-4.4, 25.5 m: one side), catenary sag
    const sag = 5.5, offs = [[22 - 2.2, -4.4], [22 - 2.2, 4.4], [25.5 - 2.2, 4.4]], cb = new Bucket();
    const gantry = [W(sub.u + 12, sub.v - 7), W(sub.u + 12, sub.v), W(sub.u + 12, sub.v + 7)].map(q => { q.y = hSub + 11; return q; });
    const nodes = [gantry.map((q, k) => q)].concat(tpts.map(p => offs.map(([h, z]) => V3(p.x, p.y + h, p.z).add(cross.clone().multiplyScalar(z)))));
    for (let s = 0; s < nodes.length - 1; s++) for (let k = 0; k < 3; k++) {
      const A = nodes[s][k], B = nodes[s + 1][k], pts = [];
      for (let i = 0; i <= 10; i++) { const f = i / 10, q = A.clone().lerp(B, f); q.y -= sag * 4 * f * (1 - f) * (s === 0 ? 0.5 : 1); pts.push(q); }
      cb.add(M.alu, tube(pts, 0.14, 12, 5));
    }
    // earth wire above
    const ew = tpts.map(p => V3(p.x, p.y + 29, p.z)); for (let s = 0; s < ew.length - 1; s++) { const pts = []; for (let i = 0; i <= 10; i++) { const f = i / 10, q = ew[s].clone().lerp(ew[s + 1], f); q.y -= 4 * 4 * f * (1 - f); pts.push(q); } cb.add(M.steelD, tube(pts, 0.1, 12, 4)); }
    cb.build(lineG);
    // PCC marker at the line terminal
    const pb = new Bucket(), pp = W(sub.u + 22, sub.v); pp.y = hSub;
    pb.add(M.red, cylY(1.2, 0, 22, pp.x, pp.z, 10)); pb.add(M.gold, new THREE.TorusGeometry(10, 0.7, 8, 40).rotateX(Math.PI / 2).translate(pp.x, hSub + 0.6, pp.z));
    pb.add(M.glowRed, new THREE.SphereGeometry(2.4, 12, 8).translate(pp.x, hSub + 24, pp.z));
    pb.build(pccG);
  }
  // PCC measurement is on the 154 kV side of the main transformer
  const pccPos = W(sub.u + 22, sub.v); pccPos.y = hSub;

  /* ---------- reactive-power flow arrows ---------- */
  const qG = group(root), flows = [];
  const arrowGeo = (r, l) => new THREE.ConeGeometry(r, l, 8).rotateX(Math.PI / 2);                     // points along +z; lookAt aligns it
  function addFlow(poly, n, size, color, speed, dir = 1, osc = false) {
    const mat = new THREE.MeshBasicMaterial({ color }), im = new THREE.InstancedMesh(arrowGeo(size * 0.35, size), mat, n); im.frustumCulled = false; qG.add(im);
    flows.push({ poly, n, im, speed, dir, osc, size });
  }
  const qObj = new THREE.Object3D(), qP = V3(), qT = V3();
  function stepFlows(time) {
    for (const f of flows) {
      for (let i = 0; i < f.n; i++) {
        const u = f.osc ? 0.5 + 0.5 * Math.sin(time * f.speed * 6 + i * 1.7) : ((time * f.speed + i / f.n) % 1 + 1) % 1;
        f.poly.at(u, qP, qT); const sgn = f.osc ? (Math.cos(time * f.speed * 6 + i * 1.7) > 0 ? 1 : -1) : f.dir;
        qObj.position.copy(qP); qObj.position.y += 12; qObj.lookAt(qP.x + qT.x * sgn, qP.y + 12, qP.z + qT.z * sgn); qObj.updateMatrix(); f.im.setMatrixAt(i, qObj.matrix);
      }
      f.im.instanceMatrix.needsUpdate = true;
    }
  }
  // cables charge (blue, toward the substation), turbine converters (green, into the feeder), turbine transformers draw (orange)
  feeders.forEach(f => addFlow(f.poly, 14, 90, 0x4aa8ff, 0.012, 1));
  pos.forEach((p, i) => {
    const gp = new Poly([p.clone().add(V3(0, 4, 0)).add(cross.clone().multiplyScalar(-70)), p.clone().add(V3(0, 4, 0)).add(cross.clone().multiplyScalar(-8))]); gp.pts.forEach(q => q.y = gy(q.x, q.z, 4));
    addFlow(new Poly(gp.pts.map(q => q.clone())), 2, 80, 0x59e08a, 0.35, 1);
    const tp = new Poly([p.clone().add(flow.clone().multiplyScalar(80)), p.clone().add(flow.clone().multiplyScalar(14)).add(cross.clone().multiplyScalar(6))]); tp.pts.forEach(q => q.y = gy(q.x, q.z, 4));
    addFlow(tp, 2, 70, 0xff9a3d, 0.3, 1);
  });
  {
    const yq = (x, z, y = 0) => { const q = V3(x, y, z).applyQuaternion(qY); return q.add(subC).setY(hSub + 3); };
    addFlow(new Poly([yq(-30, -10), yq(0, -3)]), 3, 14, 0xff9a3d, 0.4, 1);                  // main transformer draws
    addFlow(new Poly([yq(-6, 22), yq(-8, 3)]), 3, 14, 0xffe36b, 0.25, 1, true);              // STATCOM, either direction
  }
  qG.visible = false;

  /* ---------- steps ---------- */
  const secName = (secTR[kMax]), secNameE = secEN[kMax];
  const area1 = sx * sy / 1e6, dens = (H.P / 1e6) / area1;
  const subCam = [subC.x, hSub + 5, subC.z];
  const mid = at(0, 0);
  const steps = [
    { title: L('Saha ve rüzgâr gülü', 'Site and wind rose'), meta: L(`${E(SX / 1e3, 0)} × ${E(SZ / 1e3, 0)} km · hakim ${secName} (${thetaP}°)`, `${E(SX / 1e3, 0)} × ${E(SZ / 1e3, 0)} km · prevailing ${secNameE} (${thetaP}°)`),
      text: L(`Saha hafif dalgalı bir arazidir (şematik). Zemindeki rüzgâr gülü rüzgârın 16 sektörden esme yüzdesini gösterir; en uzun çubuk ${secName} (${thetaP}°) sektörüdür: %${T(rose[kMax])} (örnek veri). Türbin dizisi bu yöne göre kurulur.`,
        `The site is gently rolling terrain (schematic). The wind rose on the ground shows the share of time from each of 16 sectors; the longest bar is ${secNameE} (${thetaP}°) at ${E(rose[kMax])} % (example data). The turbine layout is set by this direction.`),
      cam: { tgt: [0, 20, 0], d: 7000, az: 8, el: 52 } },
    { title: L('On türbin, iki sıra', 'Ten turbines in two rows'), meta: L(`${N} × ${E(H.P / 1e6, 0)} MW · ${F.spacingDown} D × ${F.spacingCross} D`, `${N} × ${E(H.P / 1e6, 0)} MW · ${F.spacingDown} D × ${F.spacingCross} D`),
      text: L(`Sıralar hakim rüzgâra dik durur ve rotorlar rüzgâra bakar. Aralık rüzgâr yönünde ${F.spacingDown} D = ${E(sx, 0)} m, yanlamasına ${F.spacingCross} D = ${E(sy, 0)} m; türbin başına ${T(area1, 2)} km², yani ${T(dens, 1)} MW/km².`,
        `The rows stand across the prevailing wind and the rotors face it. Spacing is ${F.spacingDown} D = ${E(sx, 0)} m downwind and ${F.spacingCross} D = ${E(sy, 0)} m crosswind: ${E(area1, 2)} km² per turbine, ${E(dens, 1)} MW/km².`),
      cam: { tgt: [mid.x, 60, mid.z], d: 3300, az: 28, el: 30 } },
    { title: L('Bir türbin ve kendi trafosu', 'One turbine and its transformer'), meta: L(`${E(Dd.trafo.S / 1e6, 1)} MVA · 0,69/34,5 kV`, `${E(Dd.trafo.S / 1e6, 1)} MVA · 0.69/34.5 kV`),
      text: L(`Her türbinin tabanında kendi trafosu durur: ${E(Dd.conv.Smax / 1e6, 1)} MVA'lık dönüştürücünün 690 V çıkışı (${T(Dd.trafo.S / (Math.sqrt(3) * 690), 0)} A) 34,5 kV'a (${T(Dd.trafo.S / (Math.sqrt(3) * 34500), 0)} A) yükseltilir. u_k %${T(uk1 * 100, 0)} olduğundan trafo tam yükte ${T(uk1 * S1 / 1e6, 2)} Mvar reaktif güç çeker.`,
        `Every turbine has its own transformer at the base: it steps the 690 V converter output (${E(Dd.trafo.S / (Math.sqrt(3) * 690), 0)} A) up to 34.5 kV (${E(Dd.trafo.S / (Math.sqrt(3) * 34500), 0)} A). With u_k ${E(uk1 * 100, 0)} % it draws ${E(uk1 * S1 / 1e6, 2)} Mvar of reactive power at full load.`),
      cam: { tgt: [pos[0].x, pos[0].y + 62, pos[0].z], d: 400, az: 38, el: 8 } },
    { title: L('İz bölgeleri (wake)', 'Wake zones'), meta: L(`Jensen, k = ${kW} · C_T = ${Ct} (tipik)`, `Jensen, k = ${kW} · C_T = ${Ct} (typical)`),
      text: L(`Her rotorun arkasında hız azalır ve iz konisi k = ${kW} ile genişler. İkinci sıra ${F.spacingDown} D arkada olduğundan iz çapı ${E(dw2, 0)} m (${T(dw2 / D, 2)} D) ve hız kaybı ≈ %${T(def2 * 100, 0)} olur; rüzgâr hızı küçük kaybı üçüncü kuvvetle büyütür: güç ≈ %${T(pRatio * 100, 0)} (kısmi yük bölgesi).`,
        `Behind each rotor the speed drops and the wake cone widens with k = ${kW}. The second row sits ${F.spacingDown} D behind: wake diameter ${E(dw2, 0)} m (${E(dw2 / D, 2)} D) and speed deficit ≈ ${E(def2 * 100, 0)} %; since power goes with the cube, the second row yields ≈ ${E(pRatio * 100, 0)} % (below rated wind).`),
      cam: { tgt: [mid.x + flow.x * 300, 90, mid.z + flow.z * 300], d: 3000, az: 38, el: 36 } },
    { title: L('34,5 kV toplama şebekesi', '34.5 kV collector system'), meta: L('2 radyal fider · gömülü XLPE kablo', '2 radial feeders · buried XLPE cable'),
      text: L(`Beşer türbinlik iki radyal fider, gömülü 34,5 kV kablo ile trafo merkezine gelir; fider akımı tam güçte ≈ ${T(Ifeed, 0)} A. Kablolar kapasitiftir: tasarım noktasında ${F.cable.len / 1e3} km × ${F.cable.c_uF_per_km} µF/km ile Q = V²ωC·ℓ ≈ ${T(Qc, 2)} Mvar üretirler.`,
        `Two radial feeders of five turbines each run in buried 34.5 kV cable to the substation; the feeder current is ≈ ${E(Ifeed, 0)} A at full output. Cables are capacitive: at the design point ${F.cable.len / 1e3} km × ${F.cable.c_uF_per_km} µF/km give Q = V²ωC·ℓ ≈ ${E(Qc, 2)} Mvar.`),
      cam: { tgt: [mid.x + flow.x * 500, 40, mid.z + flow.z * 500 + cross.z * 300], d: 3600, az: 25, el: 52 } },
    { title: L('Trafo merkezi', 'Substation yard'), meta: L(`${E(F.mainTrafo.S / 1e6, 0)} MVA · 34,5/154 kV`, `${E(F.mainTrafo.S / 1e6, 0)} MVA · 34.5/154 kV`),
      text: L(`Çit içinde ${E(F.mainTrafo.S / 1e6, 0)} MVA ana trafo (u_k %${T(F.mainTrafo.uk * 100, 0)}), 34,5 kV şalt binası, kontrol binası, STATCOM konteynerleri ve kondansatör bankası vardır. Reaktif güç gereksinimini hızlı STATCOM ve kademeli banka karşılar (boyutlar örnek).`,
        `Inside the fence are the ${E(F.mainTrafo.S / 1e6, 0)} MVA main transformer (u_k ${E(F.mainTrafo.uk * 100, 0)} %), the 34.5 kV switchgear building, the control building, STATCOM containers and a capacitor bank. The fast STATCOM and the switched bank cover the reactive-power requirement (sizes are examples).`),
      cam: { tgt: subCam, d: 210, az: 215, el: 28 } },
    { title: L('Bağlantı noktası (PCC) ve 154 kV hat', 'Point of common coupling and 154 kV line'), meta: L(`S_k = ${E(F.pcc.Ssc / 1e6, 0)} MVA · X/R = ${F.pcc.XR} (örnek)`, `S_sc = ${E(F.pcc.Ssc / 1e6, 0)} MVA · X/R = ${F.pcc.XR} (example)`),
      text: L(`PCC, 154 kV barada şebekeyle sınırdır; ölçüm ve şebeke yönetmeliği buraya bakar. S_k = ${E(F.pcc.Ssc / 1e6, 0)} MVA'da her 1 Mvar gerilimi ≈ %${T(dV1, 3)}, ${E(Pn / 1e6, 0)} MW etkin güç ≈ %${T(dVP, 2)} oynatır; bu yüzden gerilim büyük ölçüde Q ile ayarlanır.`,
        `The PCC is the border to the grid on the 154 kV bus; metering and the grid code refer to it. At S_sc = ${E(F.pcc.Ssc / 1e6, 0)} MVA each 1 Mvar shifts the voltage by ≈ ${E(dV1, 3)} %, ${E(Pn / 1e6, 0)} MW of active power by ≈ ${E(dVP, 2)} %, so voltage is set mostly by Q.`),
      cam: { tgt: [pccPos.x + flow.x * 260, pccPos.y + 15, pccPos.z + flow.z * 260], d: 620, az: 62, el: 20 } },
    { title: L('Reaktif güç akışları', 'Reactive power flows'), meta: L(`Q_kablo +${T(Qc, 1)} · Q_trafolar −${T(Qt1 + Qm, 1)} Mvar`, `Q_cable +${E(Qc, 1)} · Q_transformers −${E(Qt1 + Qm, 1)} Mvar`),
      text: L(`Kablolar Q üretir (mavi), türbin trafoları ve ana trafo Q tüketir (turuncu); türbin dönüştürücüleri Q verir veya çeker (yeşil), STATCOM iki yöne akar (sarı). Tam güçte trafolar ${T(Qt1 + Qm, 1)} Mvar çeker, kablolar ${T(Qc, 2)} Mvar verir; PCC'de Q ≈ 0 için kalan ${T(Qneed, 1)} Mvar türbinlerden gelir (her biri ±${T(Qcap / 1e6, 2)} Mvar yetenekli).`,
        `Cables generate Q (blue), the turbine transformers and the main transformer consume Q (orange); the turbine converters supply or absorb Q (green) and the STATCOM flows either way (yellow). At full output the transformers draw ${E(Qt1 + Qm, 1)} Mvar and the cables give ${E(Qc, 2)} Mvar; to keep Q ≈ 0 at the PCC the remaining ${E(Qneed, 1)} Mvar comes from the turbines (each capable of ±${E(Qcap / 1e6, 2)} Mvar).`),
      cam: { tgt: [mid.x + flow.x * 450, 40, mid.z + flow.z * 450 + cross.z * 250], d: 3700, az: 25, el: 48 } },
    { title: L('Özet: tek bakışta santral', 'Summary: the plant at a glance'), meta: L(`${E(Pn / 1e6, 0)} MW · 34,5 kV → 154 kV`, `${E(Pn / 1e6, 0)} MW · 34.5 kV → 154 kV`),
      text: L(`${N} türbin, iki fider, bir trafo merkezi ve bir PCC: ${E(Pn / 1e6, 0)} MW etkin güç şebekeye verilir. İz kaybı yerleşimle, gerilim ise Q ile yönetilir; ikisi de sonraki bölümlerdeki hesapların konusudur.`,
        `${N} turbines, two feeders, one substation and one PCC: ${E(Pn / 1e6, 0)} MW of active power go to the grid. Wake loss is managed by the layout and voltage by Q; both are worked out in the following chapters.`),
      cam: { tgt: [mid.x + flow.x * 500, 30, mid.z + flow.z * 500 + cross.z * 200], d: 5400, az: 14, el: 38 } }
  ];

  /* ---------- labels ---------- */
  const lb = (p, tr, en, k0, k1, dx, dy) => ({ at: [p.x, p.y, p.z], text: L(tr, en), k0, k1, dx, dy });
  const rP2 = at(0, 0); const roseP = V3(roseC.x, hRose + 10, roseC.z);
  const wk = at(-sx / 2 + 770, -sy * 2 - 160, hub);
  const labels = [
    lb(V3(roseC.x + 0, hRose + 10, roseC.z + 0), 'Rüzgâr gülü', 'Wind rose', 0, 1, -80, -80),
    lb(V3(roseC.x + Math.sin(th) * 280 * -1, hRose + 12, roseC.z + Math.cos(th) * 280 * 0 - 0), `Hakim: ${secName} %${T(rose[kMax])}`, `Prevailing: ${secNameE} ${E(rose[kMax])} %`, 0, 1, 100, 60),
    lb(V3(roseC.x, hRose + 6, roseC.z - 420), 'Kuzey', 'North', 0, 0, 60, -30),
    lb(at(0, 0), 'Saha ≈ 4 × 3 km', 'Site ≈ 4 × 3 km', 0, 0, 100, -90),
    lb(subC.clone().setY(hSub + 12), 'Trafo merkezi', 'Substation', 0, 1, 80, -60),
    lb(pos[0].clone().setY(pos[0].y + hub + 20), 'Rüzgâra bakan rotor', 'Rotor facing the wind', 1, 1, 70, -80),
    lb(pos[N - 1].clone().setY(pos[N - 1].y + hub + 20), 'İkinci sıra', 'Second row', 1, 1, 80, -80),
    lb(pos[2].clone().setY(pos[2].y + hub + 20), 'Birinci sıra', 'First row', 1, 1, -90, -70),
    lb(pos[0].clone().setY(pos[0].y + hub + 12), 'Rotor Ø 110 m', 'Rotor Ø 110 m', 2, 2, -90, -70),
    lb(pos[0].clone().setY(pos[0].y + hub + 1), 'Nasel', 'Nacelle', 2, 2, 100, -60),
    lb(pos[0].clone().setY(pos[0].y + 55), 'Kule', 'Tower', 2, 2, -100, 0),
    lb(pos[0].clone().add(V3(0, 1.5, 0)).add(flow.clone().multiplyScalar(6.5 * 0)).add(V3(0, 0, 0)), 'Türbin trafosu', 'Turbine transformer', 2, 2, 90, 50),
    lb(pos[N - 1].clone().setY(pos[N - 1].y + hub), 'İkinci sıra izin içinde', 'Second row sits in the wake', 3, 3, 80, -70),
    lb(pos[0].clone().add(flow.clone().multiplyScalar(500)).setY(pos[0].y + hub), 'İz konisi', 'Wake cone', 3, 3, 80, 60),
    lb(pos[2].clone().add(flow.clone().multiplyScalar(-120)).setY(pos[2].y + hub + 60), 'Serbest rüzgâr', 'Free wind', 3, 3, -90, -60),
    lb(at(-sx / 2, 0, 5), 'Fider 1 (5 türbin)', 'Feeder 1 (5 turbines)', 4, 4, -90, -50),
    lb(at(sx / 2, 0, 5), 'Fider 2 (5 türbin)', 'Feeder 2 (5 turbines)', 4, 4, 90, -50),
    lb(at(sub.u - 60, 940, 5), 'Gömülü 34,5 kV kablo', 'Buried 34.5 kV cable', 4, 4, 0, 60),
    lb(subC.clone().setY(hSub + 12), 'Trafo merkezi', 'Substation', 4, 4, 80, -60),
    lb(subC.clone().add(V3(0, 7, 0)).add(W(0, 0).multiplyScalar(0)).add(flow.clone().multiplyScalar(10)).add(cross.clone().multiplyScalar(0)), 'Ana trafo 40 MVA', 'Main transformer 40 MVA', 5, 5, -100, -70),
    lb(subC.clone().add(flow.clone().multiplyScalar(-30)).add(cross.clone().multiplyScalar(-20)).setY(hSub + 6), '34,5 kV şalt binası', '34.5 kV switchgear', 5, 5, -110, -30),
    lb(subC.clone().add(flow.clone().multiplyScalar(-6)).add(cross.clone().multiplyScalar(28)).setY(hSub + 5), 'STATCOM', 'STATCOM', 5, 5, -80, 50),
    lb(subC.clone().add(flow.clone().multiplyScalar(24)).add(cross.clone().multiplyScalar(-22)).setY(hSub + 5), 'Kondansatör bankası', 'Capacitor bank', 5, 5, 90, -60),
    lb(subC.clone().add(flow.clone().multiplyScalar(-30)).add(cross.clone().multiplyScalar(22)).setY(hSub + 6), 'Kontrol binası', 'Control building', 5, 5, -100, 60),
    lb(subC.clone().add(flow.clone().multiplyScalar(40)).setY(hSub + 14), '154 kV portal', '154 kV gantry', 5, 5, 90, -40),
    lb(pccPos.clone().setY(pccPos.y + 24), 'PCC (154 kV)', 'PCC (154 kV)', 6, 6, 70, -60),
    lb(at(towerU[1], sub.v, 29), '154 kV iletim hattı', '154 kV overhead line', 6, 6, 90, -60),
    lb(at(towerU[3], sub.v, 29), 'Şebekeye', 'To the grid', 6, 6, 70, -40),
    lb(subC.clone().add(flow.clone().multiplyScalar(10)).setY(hSub + 8), 'Ana trafo', 'Main transformer', 6, 6, -90, -50),
    lb(at(-sx / 2, 0, 40), 'Türbin: Q verir/çeker', 'Turbine: supplies/absorbs Q', 7, 7, -90, -60),
    lb(at(0, 480, 30), 'Kablo: Q üretir', 'Cable: generates Q', 7, 7, 0, 70),
    lb(subC.clone().setY(hSub + 30), 'Ana trafo: Q çeker; STATCOM: ±Q', 'Main transformer draws Q; STATCOM ±Q', 7, 7, 90, -80),
    lb(pos[N - 1].clone().add(flow.clone().multiplyScalar(60)).setY(pos[N - 1].y + 25), 'Türbin trafosu: Q çeker', 'Turbine transformer draws Q', 7, 7, 90, -60),
    lb(subC.clone().setY(hSub + 12), 'Trafo merkezi', 'Substation', 8, 8, 70, -70), lb(roseP, 'Rüzgâr gülü', 'Wind rose', 8, 8, -70, -50), lb(at(towerU[3], sub.v, 29), '154 kV hat', '154 kV line', 8, 8, 70, -40)
  ];

  /* ---------- pose ---------- */
  const tmpCol = new THREE.Color();
  return {
    title: L('T10: 30 MW rüzgâr santrali', 'T10: 30 MW wind power plant'), unit: 1, root, steps, labels,
    apply(s, time) {
      const g1 = P(s, 1), g4 = P(s, 3), g5 = P(s, 4), g6 = P(s, 5), g7 = P(s, 6), g8 = P(s, 7);
      poseTurbines(i => sstep(i * 0.05, i * 0.05 + 0.55, g1) * (1 + 1.8 * sstep(6.2, 7, s)), time);
      turbG.visible = g1 > 0.005;
      const wo = sstep(0, 1, g4) * (1 - sstep(0, 1, g5)); fade(wakeG, wo); fade(ringHi, sstep(0.4, 1, g4) * (1 - sstep(0, 1, g5)));
      const pw = sstep(0, 0.7, g1) * (1 - sstep(0, 1, g5)); fade(windG, pw);
      windStep(0.016 * (s > 0.99 && s < 4.4 ? 1 : 0));
      cabG.visible = g5 > 0.005;
      feeders.forEach((f, r) => { const u = sstep(0, 1, clamp(g5 * 1.1 - r * 0.05, 0, 1)); f.mesh.geometry.setDrawRange(0, Math.floor(u * f.segs) * f.per); });
      fade(yard, sstep(0, 1, g6)); yard.scale.y = 0.3 + 0.7 * sstep(0, 1, g6);
      fade(lineG, sstep(0, 1, g7)); fade(pccG, sstep(0.3, 1, g7));
      fade(qG, sstep(0, 0.6, g8));
      stepFlows(time);
      
    },
    animated: s => true,
    live(s, time) {
      if (s < 3.5) return [{ k: L('Hakim yön', 'Prevailing wind'), v: `${secNameE} ${thetaP}°` }, { k: L('Rotor', 'Rotor'), v: `${E(H.nRated, 0)} rpm` }];
      if (s < 4.5) return [{ k: L('İz çapı @ 7 D', 'Wake dia @ 7 D'), v: `${E(dw2, 0)} m` }, { k: L('Hız kaybı', 'Deficit'), v: `${E(def2 * 100, 0)} %` }, { k: L('P₂/P₁', 'P₂/P₁'), v: `${E(pRatio * 100, 0)} %` }];
      if (s < 7.5) return [{ k: L('Q_kablo', 'Q_cable'), v: `+${E(Qc, 2)} Mvar` }, { k: L('Fider akımı', 'Feeder current'), v: `${E(Ifeed, 0)} A` }];
      return [{ k: L('Q_kablo', 'Q_cable'), v: `+${E(Qc, 2)} Mvar` }, { k: L('Q_trafolar', 'Q_transformers'), v: `−${E(Qt1 + Qm, 2)} Mvar` }, { k: L('Türbinlerden', 'From turbines'), v: `${E(Qneed, 2)} Mvar` }];
    }
  };
}

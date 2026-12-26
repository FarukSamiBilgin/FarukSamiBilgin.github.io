// Halka + plaka kondansatör rezonatörü. Birim: mikrometre. R = 2, w = 0,5, kalınlık 0,1 µm; L = 6,31 pH, C = 40 pF, V_c = 75 µm³.
import ortak from './ortak.js';
export default function build(K) {
  const { THREE, M, group, mesh, boxG, rbox, ringY, cylY, V3, TAU, sstep, clamp, fade } = K, U = ortak(K), { RENK, isi, say } = U;
  const root = group(), R = 2, w = 0.5, h = 0.1, ga = 0.06, nb = new THREE.MeshStandardMaterial({ color: 0xd9b36a, metalness: 1, roughness: 0.26, envMapIntensity: 1.6 }), pl = new THREE.MeshStandardMaterial({ color: 0xaab2bd, metalness: 0.95, roughness: 0.3 });
  mesh(ringY(R - w / 2, R + w / 2, -h / 2, h / 2, ga, TAU - ga, 120), nb, root);
  const S = 95, x0 = 2.7; const ust = group(root), alt = group(root);
  mesh(boxG(S, 0.6, S, x0 + 1.4 + S / 2, 0.45, 0), pl, ust); mesh(boxG(2.4, h, 0.24, R + w / 2 + 1.1, 0.0, 0.25), nb, ust); mesh(boxG(0.3, 0.5, 0.24, x0 + 1.3, 0.2, 0.25), nb, ust);
  mesh(boxG(S, 0.6, S, x0 + 1.4 + S / 2, -0.45, 0), pl, alt); mesh(boxG(2.4, h, 0.24, R + w / 2 + 1.1, 0.0, -0.25), nb, alt); mesh(boxG(0.3, 0.5, 0.24, x0 + 1.3, -0.2, -0.25), nb, alt);
  mesh(boxG(S, 0.28, S, x0 + 1.4 + S / 2, 0, 0), U.cam(0x7fd0e8, 0.35), root);
  // halka akımının alanı: Biot–Savart, (r, z) düzleminde alan çizgileri
  const NS = 72, sn = Array.from({ length: NS }, (_, i) => [Math.cos(TAU * i / NS), Math.sin(TAU * i / NS)]);
  const Bf = (r, z) => { let br = 0, bz = 0; for (const [c, s] of sn) { const dx = r - R * c, dy = -R * s, d3 = (dx * dx + dy * dy + z * z) ** 1.5; br += c * z / d3; bz += (R - r * c) / d3; } return [br, bz]; };
  const cz = [0.3, 0.7, 1.05, 1.35, 1.58].map(r0 => { const P = [[r0, 0]]; let r = r0, z = 0; for (let k = 0; k < 900; k++) { let [a, b] = Bf(r, z), n = Math.hypot(a, b), st = 0.035 * (1 + Math.hypot(r, z) * 0.4); const [a2, b2] = Bf(r + a / n * st / 2, z + b / n * st / 2), m = Math.hypot(a2, b2); r += a2 / m * st; z += b2 / m * st; P.push([r, z]); if (Math.hypot(r, z) > 11) break; if (k > 8 && z <= 0 && r > R) break; } return P; });
  const alanG = group(root), HAT = []; const NAZ = 10;
  cz.forEach((P, ci) => { for (let k = 0; k < NAZ; k++) { const a = TAU * (k + (ci % 2) / 2) / NAZ, c = Math.cos(a), s = Math.sin(a); for (const y of [1, -1]) { const pts = P.map(([r, z]) => V3(r * c, y * z, r * s)); const L = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: RENK.B, transparent: true, opacity: 0.7 })); alanG.add(L); } if (k % 2 === 0) HAT.push([...P.slice().reverse().map(([r, z]) => V3(r * c, -z, r * s)), ...P.map(([r, z]) => V3(r * c, z, r * s))]); } });
  const bon = U.noktalar(alanG, HAT.length * 3, isi(RENK.B, 1.3), 0.045, 10), NA = 14, ak = U.oklar(root, NA, isi(RENK.E, 1), 0.07);
  const yig = group(root); mesh(cylY(0.62, -0.096, 0.096, 0, 0, 48), new THREE.MeshPhysicalMaterial({ color: 0x3f8f4a, emissive: 0x1c5a26, emissiveIntensity: 0.6, roughness: 0.15, clearcoat: 1 }), yig); const Mg = U.oklar(yig, 7, isi(RENK.m, 1.1), 0.09);
  const Ey = U.oklar(root, 36, isi(RENK.E, 0.9), 0.25);
  const steps = [
    { title: 'Gerçek oranlarıyla', meta: 'halka 4 µm, plakalar 95 µm', text: 'Kutuyu küçültemeyiz: boyunu dalga boyu belirler. Çare, manyetik alanı minik bir halkaya, elektrik alanı ayrı bir kondansatöre koymak. Halka soldaki sarı noktadır.', cam: { tgt: [45, 0, 0], d: 215, az: -24, el: 34 } },
    { title: 'Halka: tek sarımlık bobin', meta: 'R = 2 µm, w = 0,5 µm', text: 'Çevresi 13 µm, dalga boyu 30 mm. Bu yüzden akım halkanın her yerinde aynıdır ve parça tam anlamıyla bir bobindir: 3B çözümde L = 6,31 pH.', cam: { tgt: [0.4, 0, 0], d: 12, az: 18, el: 34 } },
    { title: 'Akım ve alan çizgileri', meta: 'Biot–Savart ile hesaplandı', text: 'Akım (kırmızı) döner, manyetik alan (mavi) halkanın içinden geçip dışından kapanır. Tek bir fotonun alanı burada 200 nT’yi bulur; kutudakinin yüz bin katından fazla.', cam: { tgt: [0, 0.1, 0], d: 14, az: 12, el: 16 } },
    { title: 'Enerji plakalarda', meta: 'C = 40 pF', text: 'Çeyrek periyot sonra akım durur, enerji plakalar arasındaki elektrik alana geçer. Büyük plaka, küçük halkanın bedelidir: L küçülünce C büyümek zorundadır.', cam: { tgt: [34, 0, 0], d: 150, az: -34, el: 18 } },
    { title: 'YIG’i ortaya koy', meta: 'V_c = 75 µm³', text: 'Örnek, alanın en yoğun olduğu yere oturur. Bağ 1/√V ile büyür. Kutuya göre hacim 30 milyar kat küçüktür: magnonla konuşmanın yolu budur.', cam: { tgt: [0, 0.15, 0], d: 7.5, az: -20, el: 26 } }
  ];
  const labels = [
    { at: [0, 0.4, 0], text: 'Halka', k0: 0, k1: 0, dx: -50, dy: -70, value: true }, { at: [50, 1, 20], text: 'Plaka kondansatör', k0: 0, k1: 0, dx: 60, dy: -70 },
    { at: [-1.4, 0.05, 1.4], text: 'Süperiletken şerit', k0: 1, k1: 1, dx: -70, dy: 50 }, { at: [2, 0, 0], text: 'Aralık', k0: 1, k1: 1, dx: 40, dy: -80 },
    { at: [0, 1.6, 0], text: 'B', k0: 2, k1: 2, dx: 50, dy: -40, value: true }, { at: [-1.4, 0.1, 1.4], text: 'Akım', k0: 2, k1: 2, dx: -80, dy: 50 }, { at: [35, 0, 48], text: 'E', k0: 3, k1: 3, dx: -40, dy: 60, value: true },
    { at: [0.4, 0.1, 0.4], text: 'YIG disk', k0: 4, k1: 4, dx: 70, dy: 60 }, { at: [0, 0.9, 0], text: 'Presesyon', k0: 4, k1: 4, dx: -80, dy: -30 }];
  let wt = 0, son = null, i = 0, q = 0;
  function apply(s, time) {
    const dt = son === null ? 0 : clamp(time - son, 0, 0.1); son = time; wt += 1.7 * dt; i = Math.cos(wt); q = Math.sin(wt);
    const a = U.arasi(s, 2, 2) + 0.5 * U.arasi(s, 4, 4); alanG.visible = a > 0.02; if (alanG.visible) { alanG.children.forEach(l => { if (l.isLine) l.material.opacity = a * (0.12 + 0.62 * Math.abs(i)); }); HAT.forEach((P, j) => { for (let k = 0; k < 3; k++) { const u = ((k / 3 + 0.055 * Math.sin(wt) + j * 0.071) % 1 + 1) % 1, p = P[Math.floor(u * (P.length - 1))]; bon.set(3 * j + k, p.x, p.y, p.z, a * Math.abs(i) * 1.1); } }); bon.bitti(); }
    const wa = U.arasi(s, 1, 2) + U.arasi(s, 4, 4); for (let k = 0; k < NA; k++) { const t = TAU * (k + 0.5) / NA, L = 0.8 * i * wa; ak.set(k, R * Math.cos(t) + Math.sin(t) * L / 2, 0.12, R * Math.sin(t) - Math.cos(t) * L / 2, -Math.sin(t) * L, 0, Math.cos(t) * L, 1.3); } ak.bitti();
    const wE = U.arasi(s, 3, 3); for (let k = 0; k < 36; k++) { const L = 9 * q * wE; Ey.set(k, x0 + 10 + 15 * (k % 6), L / 2, -38 + 15.2 * Math.floor(k / 6), 0, -L, 0, 0.9); } Ey.bitti(); if (wE > 0.02) { ust.position.y = 5 * wE; alt.position.y = -5 * wE; } else ust.position.y = alt.position.y = 0;
    const y = U.arasi(s, 4, 4); fade(yig, y); if (y > 0.02) { for (let k = 0; k < 7; k++) { const t = TAU * k / 6, r = k < 6 ? 0.4 : 0, L = 0.85; Mg.set(k, r * Math.cos(t), 0.05, r * Math.sin(t), L * 0.36 * Math.cos(2 * wt), L * 0.93, L * 0.36 * Math.sin(2 * wt), 1.2); } Mg.bitti(); }
  }
  const live = () => [{ k: 'bobinde', v: '%' + say(100 * i * i, 0) }, { k: 'kondansatörde', v: '%' + say(100 * q * q, 0) }];
  return { title: 'Halka rezonatör', unit: 1e-6, root, steps, labels, apply, animated: s => s > 0.6, live };
}

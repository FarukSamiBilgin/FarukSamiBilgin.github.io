// Fonon: atomlar ve yaylar, duran kayma dalgaları, presesyonun kristali sallaması ve 3B sonlu elemandan gelen disk modu.
import ortak from './ortak.js';
export default function build(K) {
  const { THREE, M, group, mesh, boxG, V3, TAU, sstep, clamp, fade } = K, U = ortak(K), { RENK, isi, say } = U, PI = Math.PI;
  const root = group(); const yer = mesh(new THREE.CircleGeometry(90, 72).rotateX(-PI / 2), M.dark, root, false); yer.position.y = -5.2;
  const NX = 11, NY = 9, NZ = 5, N = NX * NY * NZ, org = group(root), mA = new THREE.MeshPhysicalMaterial({ color: 0xc59ad6, roughness: 0.25, clearcoat: 0.6 }), at = U.noktalar(org, N, mA, 0.2, 18);
  const X = i => (i - (NX - 1) / 2) * 1.05, Y = j => (j - (NY - 1) / 2) * 0.95, Z = k => (k - (NZ - 1) / 2) * 1.05, id = (i, j, k) => (i * NY + j) * NZ + k, bag = [];
  for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) for (let k = 0; k < NZ; k++) { if (i + 1 < NX) bag.push([id(i, j, k), id(i + 1, j, k)]); if (j + 1 < NY) bag.push([id(i, j, k), id(i, j + 1, k)]); if (k + 1 < NZ) bag.push([id(i, j, k), id(i, j, k + 1)]); }
  const bg = new THREE.BufferGeometry(), bp = new Float32Array(bag.length * 6); bg.setAttribute('position', new THREE.BufferAttribute(bp, 3)); const bl = new THREE.LineSegments(bg, new THREE.LineBasicMaterial({ color: 0x8d8a84, transparent: true, opacity: 0.75 })); bl.frustumCulled = false; org.add(bl);
  const P = new Float32Array(N * 3), col = new THREE.Color(), prof = U.ip(root, 80, 0xffe2a0), prof2 = U.ip(root, 80, 0xffe2a0, 0.35);
  const Mm = U.oklar(root, 15, isi(RENK.m, 1), 0.09);
  // sonlu eleman diski
  const disk = group(root); disk.position.set(50, 0, 0); let D = null; const YK = [];
  fetch(new URL('../../veri/fonon.json', import.meta.url)).then(r => r.json()).then(o => { D = o;
    const izg = (n1, n2, poz, yd) => { const g = new THREE.BufferGeometry(), p = new Float32Array(n1 * n2 * 3), c = new Float32Array(n1 * n2 * 3), ix = []; for (let a = 0; a < n1 - 1; a++) for (let b = 0; b < n2 - 1; b++) { const q = a * n2 + b; ix.push(q, q + 1, q + n2, q + 1, q + n2 + 1, q + n2); } g.setIndex(ix); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.42, metalness: 0.05 })); m.frustumCulled = false; disk.add(m); YK.push({ g, p, c, n1, n2, poz, yd }); };
    const k = 8, zo = 0.096; for (const [ad, z] of [['ust', o.z[o.z.length - 1]], ['alt', o.z[0]]]) izg(o.r.length, o.th.length, (a, b) => [k * o.r[a] * Math.cos(o.th[b]), k * (z - zo), k * o.r[a] * Math.sin(o.th[b])], (a, b) => o[ad][a][b]);
    izg(o.th.length, o.z.length, (a, b) => [k * 0.499 * Math.cos(o.th[a]), k * (o.z[b] - zo), k * 0.499 * Math.sin(o.th[a])], (a, b) => o.yan[a][b]); }).catch(e => console.error(e));
  const steps = [
    { title: 'Kristal: kütleler ve yaylar', meta: 'dengede', text: 'Atomlar yerlerinde komşularına yaylarla bağlı durur. Bu ağ bir LC merdivenidir: kütle kondansatör, yay bobin yerine geçer.', cam: { tgt: [-1.2, -1, 0], d: 28, az: 26, el: 18 } },
    { title: 'İtme yayılır: ses', meta: 'v = 3843 m/s', text: 'Alttan yana doğru sallayınca itme yukarı tırmanır. Aynı frekansta sesin dalga boyu mikrodalganınkinden 78 bin kat kısadır: 10 GHz’te 384 nm.', cam: { tgt: [-1.2, -1, 0], d: 26.88, az: 8, el: 8 } },
    { title: 'Yarım dalga sığar', meta: 'n = 1 · 192 nm film · 10 GHz', text: 'Serbest yüzler sesi tümüyle geri yansıtır, dalga filmde kalır. Yüzler karşıt yönlere gider, orta durur. Kullandığımız fonon bu moddur.', cam: { tgt: [0.7, -1, 0], d: 28.5, az: 10, el: 8 } },
    { title: 'Tam dalga', meta: 'n = 2 · 20 GHz', text: 'Burada iki yüz aynı yöne gider, film toplamda uzamaz. Düzgün bir magnon bu modu hiç süremez: katkılar birbirini götürür.', cam: { tgt: [0.7, -1, 0], d: 28.5, az: 10, el: 8 } },
    { title: 'Üç yarım dalga', meta: 'n = 3 · 30 GHz', text: 'Yüzler yine karşıt. Magnon bunu sürebilir ama bağ 1/√3’e iner. Tek sayılı modlar konuşur, çift sayılılar susar.', cam: { tgt: [0.7, -1, 0], d: 28.5, az: 10, el: 8 } },
    { title: 'Presesyon kristali sallar', meta: 'manyetoelastik etki', text: 'Mıknatıslanma dönünce kristal biraz biçim değiştirir. Dönen mıknatıslanma (yeşil) filmi dönen bir kaymayla sürükler: iki yöndeki sesi birden, √2 kat güçlü.', cam: { tgt: [0, 0.6, 0], d: 29.12, az: 24, el: 26 } },
    { title: 'Gerçek disk', meta: '3B sonlu eleman · 10,12 GHz', text: 'Çapı 1 µm, kalınlığı 192 nm olan YIG diskin hesaplanmış kayma modu. Renk yana gidişi gösterir. Kenarlar sesi karıştırdığı için bağın karesi filmdekinin %66’sına iner.', cam: { tgt: [50, 0, 0], d: 20.16, az: 14, el: 22 } }
  ];
  const labels = [
    { at: [X(10), Y(8), Z(4)], text: 'Atom', k0: 0, k1: 0, dx: 60, dy: -30 }, { at: [X(9.5), Y(6), Z(4)], text: 'Yay (kimyasal bağ)', k0: 0, k1: 0, dx: 70, dy: 10 }, { at: [X(0), Y(0), Z(4)], text: 'Burası sallanıyor', k0: 1, k1: 1, dx: -40, dy: 40, value: true }, { at: [X(0), Y(6), Z(4)], text: 'Ses yukarı gidiyor ↑', k0: 1, k1: 1, dx: -60, dy: -20 },
    { at: [X(10), Y(8), Z(4)], text: 'Üst yüz', k0: 2, k1: 2, dx: 70, dy: -20 }, { at: [X(10), Y(4), Z(4)], text: 'Orta duruyor', k0: 2, k1: 2, dx: 70, dy: 0, value: true }, { at: [X(10), Y(0), Z(4)], text: 'Alt yüz', k0: 2, k1: 2, dx: 70, dy: 20 },
    { at: [0, Y(8) + 2.4, 0], text: 'Dönen mıknatıslanma', k0: 5, k1: 5, dx: 80, dy: -40, value: true }, { at: [50, 1, 0], text: 'sağa', k0: 6, k1: 6, dx: 50, dy: -80 }, { at: [50, -0.8, 3.9], text: 'sola', k0: 6, k1: 6, dx: 60, dy: 40 }];
  let ph = 0, son = null;
  const c0 = new THREE.Color(0xc59ad6), cp = new THREE.Color(0xff6a55), cn = new THREE.Color(0x5aa0ff);
  function apply(s, time) {
    const dt = son === null ? 0 : clamp(time - son, 0, 0.1); son = time; ph += 3.2 * dt; const H = Y(8) - Y(0), k1 = U.arasi(s, 1, 1), k5 = U.arasi(s, 5, 5), w = [2, 3, 4].map(k => U.arasi(s, k, k)); org.visible = s < 5.7;
    const fy = (y, faz) => { const u = (y - Y(0)) / H; let v = 0; if (k1) v += k1 * 0.85 * Math.sin(ph + faz - TAU * 1.1 * u); w.forEach((a, i) => { if (a) v += a * 0.95 * Math.cos((i + 1) * PI * u) * Math.cos(ph + faz); }); if (k5) v += -k5 * 0.85 * Math.cos(PI * u) * Math.cos(ph + faz); return v; };
    if (org.visible) {
      for (let j = 0; j < NY; j++) { const ux = fy(Y(j), 0), uz = k5 ? fy(Y(j), -PI / 2) * k5 : 0, a = clamp(Math.abs(ux) / 0.95, 0, 1); col.copy(c0).lerp(ux > 0 ? cp : cn, a * 0.85); for (let i = 0; i < NX; i++) for (let k = 0; k < NZ; k++) { const n = id(i, j, k); P[3 * n] = X(i) + ux; P[3 * n + 1] = Y(j); P[3 * n + 2] = Z(k) + uz; at.set(n, P[3 * n], P[3 * n + 1], P[3 * n + 2]); at.im.setColorAt(n, col); } }
      at.bitti(); at.im.instanceColor.needsUpdate = true; bag.forEach(([a, b], i) => { for (let q = 0; q < 3; q++) { bp[6 * i + q] = P[3 * a + q]; bp[6 * i + 3 + q] = P[3 * b + q]; } }); bg.attributes.position.needsUpdate = true;
    }
    const wp = Math.max(k1, ...w); prof.l.visible = prof2.l.visible = wp > 0.4; if (wp > 0.4) { for (let i = 0; i < 80; i++) { const y = Y(0) + H * i / 79; prof.set(i, X(0) - 2.6 + 1.3 * fy(y, 0), y, Z(4)); prof2.set(i, X(0) - 2.6, y, Z(4)); } prof.bitti(); prof2.bitti(); }
    Mm.im.visible = k5 > 0.05; if (k5 > 0.05) { for (let i = 0; i < 15; i++) { const L = 2.2, a = 0.55; Mm.set(i, X(2 * (i % 5) + 1), Y(8) + 0.7, Z(2 * Math.floor(i / 5)), L * Math.sin(a) * Math.cos(ph), L * Math.cos(a), -L * Math.sin(a) * Math.sin(-ph), 1.6); } Mm.bitti(); }
    disk.visible = s > 5.3; if (disk.visible && D) for (const q of YK) { const A = 0.62 * Math.cos(ph); for (let a = 0; a < q.n1; a++) for (let b = 0; b < q.n2; b++) { const m = 3 * (a * q.n2 + b), p = q.poz(a, b), u = q.yd(a, b); q.p[m] = p[0] + A * u[0]; q.p[m + 1] = p[1] + A * u[2]; q.p[m + 2] = p[2] + A * u[1]; const v = clamp(u[0] * Math.cos(ph), -1, 1); col.copy(c0).lerp(v > 0 ? cp : cn, Math.abs(v)); q.c[m] = col.r; q.c[m + 1] = col.g; q.c[m + 2] = col.b; } q.g.attributes.position.needsUpdate = q.g.attributes.color.needsUpdate = true; q.g.computeVertexNormals(); }
  }
  const live = s => { const n = Math.round(s) - 1; return s > 1.6 && s < 4.5 ? [{ k: 'n', v: String(n) }, { k: 'fₙ = nv/2d', v: `${10 * n},0 GHz` }, { k: 'bağ', v: n === 2 ? '0' : n === 1 ? 'g₁' : 'g₁/√3' }] : []; };
  return { title: 'Fonon', schematic: true, root, steps, labels, apply, animated: s => s > 0.4, live };
}

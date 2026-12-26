// Hattın tamamı: iki soğutucu ve aralarında fiber. Şematik; parçaların kendi modelleri ayrı slaytlardadır.
import ortak from './ortak.js';
export default function build(K) {
  const { THREE, M, group, mesh, boxG, rbox, cylY, cylAx, ringY, tube, V3, TAU, sstep, clamp, fade } = K, U = ortak(K), { RENK, isi, say } = U, PI = Math.PI;
  const root = group(), yer = mesh(boxG(60, 0.4, 26, 0, -3.4, 0), new THREE.MeshStandardMaterial({ color: 0x26272a, roughness: 0.75, metalness: 0.2 }), root);
  const bak = new THREE.MeshStandardMaterial({ color: 0xc27a48, metalness: 0.95, roughness: 0.32 }), si = new THREE.MeshStandardMaterial({ color: 0x3b4553, metalness: 0.6, roughness: 0.3 });
  const uc = yon => { const g = group(root), X = x => yon * x, o = {};
    // soğutucu: cam gövde, altın kaplı taban
    const cx = X(10.2), sg = group(g); o.sg = sg; mesh(new THREE.CylinderGeometry(6.6, 6.6, 7.2, 72, 1, true).translate(cx, 0.6, 0), U.cam(0xdfe9f2, 0.09), sg, false); for (const y of [-3, 4.2]) mesh(new THREE.TorusGeometry(6.6, 0.09, 12, 90).rotateX(PI / 2).translate(cx, y, 0), M.steel, sg); mesh(cylY(6.45, -3.15, -2.9, cx, 0, 72), M.gold, sg);
    for (const [x, h] of [[14.4, 1.55], [11.6, 1.2], [8.8, 1.45], [6.0, 1.2]]) mesh(cylY(0.28, -2.9, -h, X(x), 0, 20), M.gold, g);
    // eklem çipi
    mesh(rbox(1.9, 0.18, 1.9, 0.03, X(14.4), -1.4, 0), M.gold, g); mesh(boxG(1.5, 0.12, 1.5, X(14.4), -1.25, 0), si, g); for (const s of [-1, 1]) mesh(boxG(0.5, 0.05, 1.0, X(14.4) + 0.36 * s, -1.17, 0), M.alu, g); o.q = mesh(new THREE.BoxGeometry(0.16, 0.08, 0.1).translate(X(14.4), -1.15, 0), isi(RENK.q, 1), g);
    // kavite (önü açık) ve içinde YIG
    { const x = X(11.6); mesh(boxG(2.6, 0.25, 2.2, x, -1.08, 0), bak, g); mesh(boxG(2.6, 0.25, 2.2, x, 0.72, 0), bak, g); mesh(boxG(0.25, 1.6, 2.2, x - 1.2, -0.18, 0), bak, g); mesh(boxG(0.25, 1.6, 2.2, x + 1.2, -0.18, 0), bak, g); mesh(boxG(2.6, 1.6, 0.25, x, -0.18, -1.0), bak, g); }
    o.E = U.oklar(g, 5, isi(RENK.c, 0.9), 0.05);
    // magnon + fonon diski
    mesh(cylY(0.95, -1.45, -1.25, X(8.8), 0, 48), M.gold, g); o.disk = mesh(cylY(0.72, -0.12, 0.12, 0, 0, 48), new THREE.MeshPhysicalMaterial({ color: 0x4d9a58, transparent: true, opacity: 0.75, roughness: 0.12, clearcoat: 1, emissive: 0x1c5a26, emissiveIntensity: 0.4 }), g); o.disk.position.set(X(8.8), -1.05, 0); o.M = U.oklar(g, 5, isi(RENK.m, 1), 0.06);
    // optik kavite
    for (const s of [-1, 1]) { const m = new THREE.MeshPhysicalMaterial({ color: s < 0 ? 0x9fd8e8 : 0xd9b56a, transparent: true, opacity: 0.6, roughness: 0.05, clearcoat: 1 }); for (let i = 0; i < 4; i++) mesh(cylAx(0.75, V3(X(6) + s * (0.95 + 0.1 * i), -0.35, 0), V3(X(6) + s * (1.03 + 0.1 * i), -0.35, 0), 48), m, g); mesh(cylAx(0.08, V3(X(6) + s * 1.1, -1.1, 0), V3(X(6) + s * 1.1, -2.9, 0), 12), M.steel, g); }
    mesh(boxG(0.1, 0.9, 0.9, X(6), -0.35, 0), new THREE.MeshPhysicalMaterial({ color: 0x4d9a58, transparent: true, opacity: 0.6, roughness: 0.1 }), g);
    // pompa lazeri: arkadan
    mesh(cylAx(0.05, V3(X(6), -0.35, -9), V3(X(6), -0.35, -0.5), 12), isi(0xff3b28, 1.2, 0.8), g); mesh(rbox(1.3, 1, 2.2, 0.08, X(6), -0.35, -10), M.dark, g); mesh(cylY(0.09, -3.2, -0.85, X(6), -10, 12), M.steel, g);
    return o; };
  const A = uc(-1), B = uc(1);
  // fiber: sarmal bobinden geçer
  const fp = [V3(-4.6, -0.35, 0), V3(-3.4, -0.35, 0), V3(-2.4, -1.4, 0.4)]; const NS = 5; for (let i = 0; i <= NS * 24; i++) { const a = TAU * i / 24; fp.push(V3(-1.2 * Math.cos(a) * 1 + 0, -1.6 + 0.02 * i / 24, 0).add(V3(-0.6 + 1.2 * i / (NS * 24), 0.0, 1.7 * Math.sin(a) + 0.2))); } fp.push(V3(2.4, -1.4, 0.4), V3(3.4, -0.35, 0), V3(4.6, -0.35, 0));
  const fc = new THREE.CatmullRomCurve3(fp, false, 'centripetal'); mesh(new THREE.TubeGeometry(fc, 700, 0.055, 8), new THREE.MeshStandardMaterial({ color: 0xe0b030, roughness: 0.45, emissive: 0x3a2a00, emissiveIntensity: 0.6 }), root);
  const fpts = fc.getSpacedPoints(600);
  // uyarımın yolu
  const yol = [V3(-14.4, -1.0, 0), V3(-12.9, -0.4, 0), V3(-11.6, -0.2, 0), V3(-10.1, -0.3, 0), V3(-8.8, -0.75, 0), V3(-7.4, -0.5, 0), V3(-6, -0.35, 0), V3(-4.6, -0.35, 0)], c1 = new THREE.CatmullRomCurve3(yol), c2 = new THREE.CatmullRomCurve3(yol.map(p => V3(-p.x, p.y, 0)).reverse()), top = mesh(new THREE.SphereGeometry(0.2, 28, 20), isi(0xffffff, 1.6), root), NZ = 34, kuy = U.noktalar(root, NZ, isi(0xffffff, 1.2), 0.12, 10), renk = new THREE.Color(), RK = [RENK.q, RENK.c, RENK.m, RENK.b, RENK.a].map(x => new THREE.Color(x));
  const isik = new THREE.PointLight(0xffffff, 12, 6); root.add(isik);
  const konum = u => u < 0.38 ? c1.getPoint(u / 0.38) : u < 0.62 ? fpts[Math.round((u - 0.38) / 0.24 * 600)] : c2.getPoint((u - 0.62) / 0.38);
  const katman = u => { const v = u < 0.38 ? u / 0.38 : u < 0.62 ? 1 : 1 - (u - 0.62) / 0.38; return v < 0.13 ? 0 : v < 0.38 ? 1 : v < 0.53 ? 2 : v < 0.7 ? 3 : 4; };
  const steps = [
    { title: 'Hattın tamamı', meta: 'iki soğutucu, bir fiber', text: 'Solda bilgiyi tutan Josephson eklemi, sağda onu alacak olan. Mikrodalga oda sıcaklığında yaşayamaz; ışık yaşar. Beyaz top tek bir kuantumluk uyarımdır, renk değiştirerek katman katman ilerler.', cam: { tgt: [0, -0.6, 0], d: 52.64, az: 0, el: 20 } },
    { title: 'Soğutucu A: eklem', meta: '20 mK', text: 'Çipteki iki plakanın arasında eklem durur. Bilgi önce burada, sıfır ile birin karışımı olarak yazılır.', cam: { tgt: [-14.2, -1, 0], d: 9, az: -22, el: 26 } },
    { title: 'Kavite', meta: 'eklem → mikrodalga', text: 'Uyarım bakır kutuya geçer: tek bir mikrodalga fotonu, duvardan duvara binlerce kez gidip gelir.', cam: { tgt: [-11.6, -0.3, 0], d: 9, az: 14, el: 14 } },
    { title: 'Magnon ve fonon', meta: 'aynı kristalde iki dalga', text: 'YIG diskte mıknatıslanma dönmeye başlar, dönen mıknatıslanma kristali sallar. Mikrodalganın frekansı aynı kalır ama dalga boyu yüz bin kat kısalır.', cam: { tgt: [-8.8, -0.7, 0], d: 7.5, az: 10, el: 20 } },
    { title: 'Işığa dönüş', meta: 'pompa lazeri arkadan gelir', text: 'Lazer, sesi ışığa çevirir. Frekans 10 GHz’ten 200 THz’e çıkar. Artık soğutucudan çıkabilir.', cam: { tgt: [-6, -0.5, -1], d: 12, az: -32, el: 22 } },
    { title: 'Fiber', meta: '1 km · 4,9 µs', text: 'Işık fiberde yol alır. Yolun yarısında uyarım ne A’dadır ne B’dedir; camın içindedir.', cam: { tgt: [0, -1.2, 0], d: 13, az: 12, el: 30 } },
    { title: 'Soğutucu B: ters sıra', meta: 'ışık → fonon → magnon → kavite → eklem', text: 'Aynı aygıt, ters yönde. Hiçbir parça değişmez; karşılıklılık işi halleder. Örnek değerlerle uyarımın yüzde 72,6’sı ikinci ekleme varır.', cam: { tgt: [10, -0.6, 0], d: 18, az: 16, el: 20 } }
  ];
  const labels = [
    { at: [-14.4, -1, 0], text: 'Eklem A', k0: 0, k1: 0, dx: -40, dy: 110 }, { at: [-11.6, 0.8, 0], text: 'Kavite', k0: 0, k1: 0, dx: -40, dy: -70 }, { at: [-8.8, -0.9, 0], text: 'Magnon + fonon', k0: 0, k1: 0, dx: -30, dy: 130 }, { at: [-6, 0.4, 0], text: 'Optik kavite', k0: 0, k1: 0, dx: 20, dy: -90 }, { at: [0, -1.3, 1.5], text: 'Fiber', k0: 0, k1: 0, dx: 40, dy: 80, value: true }, { at: [14.4, -1, 0], text: 'Eklem B', k0: 0, k1: 0, dx: 40, dy: 110 },
    { at: [-14.4, -1.1, 0], text: 'Josephson eklemi', k0: 1, k1: 1, dx: 60, dy: -60, value: true }, { at: [-11.6, -0.1, 0], text: 'Mikrodalga alanı', k0: 2, k1: 2, dx: 90, dy: -90 }, { at: [-8.8, -0.2, 0], text: 'Mıknatıslanma döner', k0: 3, k1: 3, dx: 70, dy: -50 }, { at: [-8.2, -1.05, 0.4], text: 'Disk titreşir', k0: 3, k1: 3, dx: 80, dy: 60 }, { at: [-6, -0.35, -6], text: 'Pompa', k0: 4, k1: 4, dx: -60, dy: -60 }, { at: [-7, 0.4, 0], text: 'Aynalar', k0: 4, k1: 4, dx: -60, dy: -30 }, { at: [6, 0.4, 0], text: 'ışık', k0: 6, k1: 6, dx: -30, dy: -70 }, { at: [8.8, -0.6, 0], text: 'ses, presesyon', k0: 6, k1: 6, dx: 10, dy: -110 }, { at: [11.6, 0.8, 0], text: 'mikrodalga', k0: 6, k1: 6, dx: 30, dy: -80 }, { at: [14.4, -1.1, 0], text: 'Eklem B', k0: 6, k1: 6, dx: 40, dy: -60, value: true }];
  const ARA = [[0, 1], [0, 0.07], [0.03, 0.17], [0.13, 0.27], [0.22, 0.38], [0.36, 0.64], [0.62, 1]]; let uu = 0;
  function apply(s, time) {
    const k = Math.round(s), [a, b] = ARA[k], T = k === 0 ? 11 : k === 6 ? 6 : 3.4; uu = a + (b - a) * ((time / T) % 1); const kk = katman(uu), p = konum(uu);
    renk.copy(RK[kk]); top.material.color.copy(renk); top.material.emissive.copy(renk); kuy.im.material.color.copy(renk); kuy.im.material.emissive.copy(renk); isik.color.copy(renk); top.position.copy(p); isik.position.copy(p).add(V3(0, 0.5, 0.5)); const sc = k === 0 ? 1.7 : 1; top.scale.setScalar(sc * (1 + 0.12 * Math.sin(9 * time)));
    for (let i = 0; i < NZ; i++) { const u = uu - (i + 1) * 0.0035 * (b - a < 0.3 ? 0.35 : 1); const q = konum(Math.max(a, u)); kuy.set(i, q.x, q.y, q.z, u > a ? sc * (1 - i / NZ) : 0); } kuy.bitti();
    const et = [A, B].map((_, j) => (j ? uu > 0.6 : uu < 0.4)); [A, B].forEach((o, j) => { const x = j ? 1 : -1, akt = q => et[j] && kk === q ? 1 : 0.18; const e = akt(1); for (let i = 0; i < 5; i++) { const xx = -0.85 + 0.425 * i, L = 1.2 * Math.sin(PI * (i + 0.5) / 5) * Math.cos(6 * time) * e; o.E.set(i, x * 11.6 + xx, -0.18 - L / 2, 0, 0, L, 0, 1.5); } o.E.bitti(); const m = Math.max(akt(2), 0.7 * akt(3)) * 0.7; for (let i = 0; i < 5; i++) { const t = TAU * i / 4, r = i < 4 ? 0.42 : 0, L = 0.75; o.M.set(i, x * 8.8 + r * Math.cos(t), -0.9, r * Math.sin(t), L * Math.sin(m) * Math.cos(5 * time), L * Math.cos(m), L * Math.sin(m) * Math.sin(5 * time), 1.4); } o.M.bitti(); o.disk.position.x = x * 8.8 + 0.07 * akt(3) * Math.sin(8 * time); o.q.material.emissiveIntensity = akt(0) * 1.6; });
    fade(A.sg, s < 0.6 || s > 5.4 ? 1 : 0.25); fade(B.sg, s < 0.6 ? 1 : 0.3);
  }
  const AD = ['Josephson eklemi', 'mikrodalga fotonu', 'magnon', 'fonon', 'ışık fotonu'];
  return { title: 'Kuantum hattı', schematic: true, root, steps, labels, apply, animated: () => true, live: () => [{ k: 'uyarım şu an', v: uu > 0.38 && uu < 0.62 ? 'fiberde ışık' : AD[katman(uu)] }, { k: 'uç', v: uu < 0.5 ? 'A' : 'B' }] };
}

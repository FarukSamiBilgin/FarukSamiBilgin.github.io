// LC osilatörü: bobin ile kondansatör arasında gidip gelen enerji, kuantum basamakları ve ikinci bir LC'ye geçiş.
import ortak from './ortak.js';
export default function build(K) {
  const { THREE, M, group, mesh, tube, rbox, cylAx, V3, TAU, sstep, clamp, fade } = K, U = ortak(K), { RENK, isi, say } = U;
  const root = group(), ZE = mesh(new THREE.CircleGeometry(30, 64).rotateX(-Math.PI / 2), M.dark, root, false); ZE.position.y = -2.6;
  const arti = isi(RENK.E, 0.8), eksi = isi(RENK.B, 0.8), mB = isi(RENK.B, 0.9), mE = isi(RENK.E, 0.9), mEl = isi(0xffe2a0, 1.2);
  function devre(parent, x0, tel) {
    const g = group(parent); g.position.x = x0;
    const hel = [], NT = 6, R = 0.85; for (let i = 0; i <= NT * 28; i++) { const a = TAU * i / 28; hel.push(V3(-2.3 + R * Math.cos(a), 1.25 - 2.5 * i / (NT * 28), R * Math.sin(a))); }
    const yol = [V3(2.1, 0.32, 0), V3(2.1, 1.75, 0), V3(1.9, 1.9, 0), V3(-1.25, 1.9, 0), V3(-1.45, 1.75, 0), ...hel, V3(-1.45, -1.75, 0), V3(-1.25, -1.9, 0), V3(1.9, -1.9, 0), V3(2.1, -1.75, 0), V3(2.1, -0.32, 0)];
    mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(yol, false, 'centripetal'), 900, 0.075, 10), tel, g);
    for (const s of [1, -1]) mesh(rbox(2.3, 0.1, 2.3, 0.03, 2.1, 0.32 * s, 0), M.steel, g);
    const crv = new THREE.CatmullRomCurve3(yol, false, 'centripetal'); crv.arcLengthDivisions = 1500; const ORN = crv.getSpacedPoints(1200);
    const NP = 36, kare = Array.from({ length: NP }, (_, i) => [2.1 - 0.95 + 0.38 * (i % 6), -0.95 + 0.38 * Math.floor(i / 6)]);
    const ust = [U.noktalar(g, NP, arti, 0.075), U.noktalar(g, NP, eksi, 0.075)], alt = [U.noktalar(g, NP, arti, 0.075), U.noktalar(g, NP, eksi, 0.075)];
    const E = U.oklar(g, 16, mE, 0.05), B = U.oklar(g, 5, mB, 0.05), NE = 46, el = U.noktalar(g, NE, mEl, 0.085, 10);
    let yer = 0;
    return { g, ayar(q, i, dt) {
      const aq = Math.abs(q), poz = q > 0;
      kare.forEach(([x, z], j) => { const s = clamp(aq * NP * 1.05 - ((j * 17) % NP), 0, 1);
        ust[0].set(j, x, 0.45, z, poz ? s : 0); ust[1].set(j, x, 0.45, z, poz ? 0 : s); alt[0].set(j, x, -0.45, z, poz ? 0 : s); alt[1].set(j, x, -0.45, z, poz ? s : 0); });
      [...ust, ...alt].forEach(o => o.bitti());
      for (let j = 0; j < 16; j++) { const x = 2.1 - 0.84 + 0.56 * (j % 4), z = -0.84 + 0.56 * (j >> 2), L = 0.52 * q; E.set(j, x, L / 2, z, 0, -L, 0, 1.3); } E.bitti();
      for (let j = 0; j < 5; j++) { const a = TAU * j / 4, r = j < 4 ? 0.42 : 0, L = 3.6 * i; B.set(j, -2.3 + r * Math.cos(a), -L / 2, r * Math.sin(a), 0, L, 0, 1.2); } B.bitti();
      yer += i * dt * 0.045;                                                       // elektronlar akımla ilerler
      for (let j = 0; j < NE; j++) { const u = (((j + 0.5) / NE - yer) % 1 + 1) % 1, p = ORN[Math.floor(u * 1200)]; el.set(j, p.x, p.y, p.z, 1); } el.bitti();
    } };
  }
  const A = devre(root, 0, M.copper), B2 = devre(root, 7.6, M.copper);
  // basamaklar: eşit aralıklı
  const mer = group(root); mer.position.set(6.2, -1.7, 0); const NB = 6, bas = [];
  for (let n = 0; n < NB; n++) bas.push(mesh(rbox(2.6 + 0.25 * n, 0.06, 0.5, 0.02, 0, 0.35 + 0.68 * n, 0), isi(0xbab7ad, 0.12), mer));
  const top = mesh(new THREE.SphereGeometry(0.17, 24, 16), isi(RENK.c, 1.2), mer);
  const steps = [
    { title: 'LC devresi', meta: 'bobin + kondansatör', text: 'Bütün sunumun yapı taşı. Kondansatör yük, bobin akım biriktirir. Josephson eklemi, kavite, magnon, fonon ve ışık: hepsini bu devreye benzeterek okuyacağız.', cam: { tgt: [0, -0.1, 0], d: 12.88, az: 24, el: 16 } },
    { title: 'Enerji kondansatörde', meta: 'q en büyük, akım sıfır', text: 'Plakalar dolu, akım durmuş. Bütün enerji plakalar arasındaki elektrik alandadır: q²/2C. Sarkacın en yüksekte bir an durması gibi.', cam: { tgt: [1.4, 0, 0], d: 8.96, az: 34, el: 14 } },
    { title: 'Enerji bobinde', meta: 'akım en büyük, q sıfır', text: 'Plakalar boşalmış, akım en büyük. Enerji bobinin içindeki manyetik alandadır: φ²/2L. Akım birden duramaz; plakaları ters yönde doldurmaya başlar.', cam: { tgt: [-1.6, 0, 0], d: 8.96, az: 10, el: 14 } },
    { title: 'Salınım', meta: 'ω = 1/√(LC)', text: 'Enerji saniyede milyarlarca kez iki alan arasında gidip gelir. Yük ile akı çeyrek periyot farklıdır; ikisini tek karmaşık sayıda, a’da toplarız.', cam: { tgt: [0, -0.1, 0], d: 12.32, az: 22, el: 18 } },
    { title: 'Kuantum basamakları', meta: 'Eₙ = ħω(n + ½)', text: 'Çok soğukta enerji her değeri alamaz; eşit aralıklı basamaklarda durur. a† bir basamak çıkarır, a bir basamak indirir. En altta bile titreşim bitmez.', cam: { tgt: [2.6, 0, 0], d: 15.68, az: 6, el: 10 } },
    { title: 'İki LC yan yana', meta: 'g: bağın hızı', text: 'İki eş devre hafifçe bağlanınca enerji birinden ötekine tümüyle geçer ve geri döner. Kuantum hattı bu işin art arda on kez yapılmasıdır.', cam: { tgt: [3.8, -0.1, 0], d: 19.04, az: 14, el: 18 } }
  ];
  const labels = [
    { at: [-2.3, 1.3, 0.85], text: 'Bobin L', k0: 0, k1: 0, dx: -60, dy: -40 }, { at: [2.9, 0.4, 1], text: 'Kondansatör C', k0: 0, k1: 0, dx: 50, dy: -50 },
    { at: [2.9, 0.4, 1], text: '+q', k0: 1, k1: 1, dx: 60, dy: -30 }, { at: [2.9, -0.4, 1], text: '−q', k0: 1, k1: 1, dx: 60, dy: 40 }, { at: [1.5, 0, 1.1], text: 'Elektrik alan', k0: 1, k1: 1, dx: -90, dy: 60 },
    { at: [-2.3, 1.8, 0], text: 'Manyetik alan', k0: 2, k1: 2, dx: -80, dy: -30 }, { at: [0, 1.9, 0], text: 'Akım', k0: 2, k1: 2, dx: 40, dy: -40 },
    { at: [4.9, -1.35, 0], text: 'n = 0', k0: 4, k1: 4, dx: -40, dy: 0 }, { at: [4.6, -0.67, 0], text: 'n = 1', k0: 4, k1: 4, dx: -40, dy: 0 }, { at: [4.5, 0.01, 0], text: 'n = 2', k0: 4, k1: 4, dx: -40, dy: 0 },
    { at: [0, 1.9, 0], text: 'Birinci devre', k0: 5, k1: 5, dx: -40, dy: -46 }, { at: [7.6, 1.9, 0], text: 'İkinci devre', k0: 5, k1: 5, dx: 40, dy: -46 }];
  let q = 1, i = 0, son = null, ph = 0, g2 = 0;
  function apply(s, time) {
    const dt = son === null ? 0 : clamp(time - son, 0, 0.1); son = time;
    const w1 = U.an(s, 1), w2 = U.an(s, 2), w5 = sstep(4.4, 5, s); ph += 2.4 * dt; g2 = w5 > 0.5 ? g2 + 0.42 * dt : 0;
    const w4 = U.an(s, 4), n = 1 + Math.floor((time * 0.55) % 5), nn = [0, 1, 2, 3, 2, 1][n] ?? 0;
    let amp = 1; if (w4 > 0) amp = 1 + (0.35 + 0.33 * nn - 1) * w4;
    const c2 = Math.cos(g2), s2 = Math.sin(g2);
    q = Math.cos(ph) * amp * c2; i = -Math.sin(ph) * amp * c2;
    if (w1) { q += (1 - q) * w1; i *= 1 - w1; } if (w2) { i += (1 - i) * w2; q *= 1 - w2; }
    A.ayar(q, i, dt);
    fade(B2.g, w5); if (w5 > 0.01) B2.ayar(Math.sin(ph) * s2, Math.cos(ph) * s2, dt);
    fade(mer, U.arasi(s, 4, 4)); top.position.set(0.7 * Math.sin(ph), 0.35 + 0.68 * nn + 0.22, 0); bas.forEach((b, j) => { b.material.emissiveIntensity = j === nn ? 0.9 : 0.12; });
  }
  const live = s => s > 4.5 ? [{ k: 'birincide', v: '%' + say(100 * Math.cos(g2) ** 2, 0) }, { k: 'ikincide', v: '%' + say(100 * Math.sin(g2) ** 2, 0) }] : [{ k: 'elektrik enerjisi', v: '%' + say(100 * q * q / (q * q + i * i || 1), 0) }, { k: 'manyetik enerji', v: '%' + say(100 * i * i / (q * q + i * i || 1), 0) }];
  return { title: 'LC osilatörü', schematic: true, root, steps, labels, apply, animated: () => true, live };
}

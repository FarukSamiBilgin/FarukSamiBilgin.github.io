// Magnon: tek spinin presesyonundan spin dalgasına ve Kittel modlarına. Şematik; hareketin yasası LLG'dir.
import ortak from './ortak.js';
export default function build(K) {
  const { THREE, M, group, mesh, boxG, rbox, cylY, cylAx, V3, TAU, sstep, clamp, fade, worldOf } = K, U = ortak(K), { RENK, isi, say } = U;
  const root = group(), yer = mesh(new THREE.CircleGeometry(90, 72).rotateX(-Math.PI / 2), M.dark, root, false); yer.position.y = -4.4;
  // tek spin
  const tek = group(root); mesh(new THREE.SphereGeometry(0.55, 48, 32), new THREE.MeshPhysicalMaterial({ color: 0x4a86c0, roughness: 0.25, clearcoat: 0.8 }), tek); const halk = group(tek); mesh(new THREE.TorusGeometry(0.62, 0.03, 10, 60).rotateX(Math.PI / 2), isi(0xdfe8f2, 0.4), halk);
  const Mm = U.oklar(tek, 1, isi(RENK.m, 1), 0.1), Bb = U.oklar(tek, 1, isi(RENK.c, 0.9), 0.07), hh = U.oklar(tek, 1, isi(RENK.B, 1), 0.06), tork = U.oklar(tek, 1, isi(RENK.E, 1), 0.055), iz = U.ip(tek, 420, 0xffffff, 0.85);
  // örgü
  const NX = 13, NY = 5, NZ = 5, N = NX * NY * NZ, org = group(root), at = U.noktalar(org, N, new THREE.MeshStandardMaterial({ color: 0x8f98a3, roughness: 0.4, metalness: 0.3 }), 0.13), sp = U.oklar(org, N, isi(RENK.m, 0.75), 0.075);
  const X = i => (i - (NX - 1) / 2) * 1.05, Yy = j => (j - (NY - 1) / 2) * 1.35, Z = k => (k - (NZ - 1) / 2) * 1.05; let n = 0; for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) for (let k = 0; k < NZ; k++) at.set(n++, X(i), Yy(j), Z(k)); at.bitti();
  const zarf = U.ip(org, 120, 0xffe2a0, 0.9);
  // biçimler
  const bic = group(root); bic.position.set(60, 0, 0); const gov = new THREE.MeshPhysicalMaterial({ color: 0x4d9a58, transparent: true, opacity: 0.34, roughness: 0.1, clearcoat: 1, depthWrite: false, side: THREE.DoubleSide }), arti = isi(RENK.E, 1), eksi = isi(RENK.B, 1);
  const BC = [{ x: -6.4, ad: 'Film, alan dik', N: [0, 0, 1], f: 'ω = γ(B − μ₀M)', B: 533 }, { x: 0, ad: 'Küre', N: [1 / 3, 1 / 3, 1 / 3], f: 'ω = γB', B: 357 }, { x: 5.6, ad: 'İğne', N: [0.5, 0.5, 0], f: 'ω = γ(B + ½μ₀M)', B: 269 }];
  mesh(cylY(2.4, -0.3, 0.3, -6.4, 0, 64), gov, bic, false); mesh(new THREE.SphereGeometry(1.7, 48, 32), gov, bic, false); mesh(cylY(0.42, -3, 3, 5.6, 0, 40), gov, bic, false);
  const yukP = [], yukM = []; for (let r = 0; r < 4; r++) for (let k = 0; k < Math.max(1, 7 * r); k++) { const a = TAU * k / Math.max(1, 7 * r), q = 0.68 * r; yukP.push([-6.4 + q * Math.cos(a), 0.36, q * Math.sin(a)]); }
  for (let r = 0; r < 4; r++) for (let k = 0; k < Math.max(1, 5 * r); k++) { const a = TAU * k / Math.max(1, 5 * r), t = 0.34 * r, q = 1.74 * Math.sin(t); yukP.push([q * Math.cos(a), 1.74 * Math.cos(t), q * Math.sin(a)]); } for (let k = 0; k < 4; k++) yukP.push([5.6 + (k ? 0.24 * Math.cos(TAU * k / 3) : 0), 3.05, k ? 0.24 * Math.sin(TAU * k / 3) : 0]);
  const yp = U.noktalar(bic, yukP.length, arti, 0.11), ym = U.noktalar(bic, yukP.length, eksi, 0.11); yukP.forEach((p, i) => { yp.set(i, ...p); ym.set(i, p[0], -p[1], p[2]); }); yp.bitti(); ym.bitti();
  const Mb = U.oklar(bic, 3, isi(RENK.m, 1.1), 0.1), ters = U.oklar(bic, 2, isi(RENK.E, 1), 0.09), dis = U.oklar(bic, 1, isi(RENK.c, 1), 0.09); dis.set(0, 9.2, -2, 0, 0, 4, 0, 1.1); dis.bitti();
  const steps = [
    { title: 'Tek bir spin', meta: 'presesyon: ω = γB', text: 'Elektron hem minik bir mıknatıs hem bir topaçtır. Alan onu devirmek ister; topaç devrilmez, alanın çevresinde döner. Kırmızı ok, onu yana iten torktur.', cam: { tgt: [0, 0.9, 0], d: 13.02, az: 28, el: 14 } },
    { title: 'Sönüm', meta: 'Gilbert: γₘ = 2αω', text: 'Sürtünme koniyi yavaşça kapatır, uç sarmal çizerek alana yatar. Burada görünsün diye çok güçlü. YIG’de on bin tur boyunca neredeyse hiç kapanmaz.', cam: { tgt: [0, 0.9, 0], d: 13.02, az: 40, el: 24 } },
    { title: 'Rezonansta sürme', meta: 'mavi: mikrodalga alanı', text: 'Mikrodalganın manyetik alanı spinle aynı hızda dönerse her turda aynı yöne iter, açı büyür. Salıncağı tam zamanında itmek gibi. Frekans tutmazsa hiçbir şey olmaz.', cam: { tgt: [0, 0.9, 0], d: 13.02, az: 18, el: 20 } },
    { title: 'Kristal: Kittel modu', meta: 'hepsi aynı fazda, k = 0', text: 'Kristalde milyarlarca spin yan yana durur ve birbirine paralel kalmak ister. Hepsi birlikte dönerse buna Kittel modu denir. Kullandığımız magnon budur.', cam: { tgt: [-1.3, -1.2, 0], d: 28, az: 24, el: 20 } },
    { title: 'Spin dalgası', meta: 'komşular arası küçük faz farkı', text: 'Komşular biraz gecikmeli dönerse kristal boyunca bir dalga ilerler. Komşular paralellikten ayrıldığı için enerjisi daha yüksektir: ω = γB + Dk².', cam: { tgt: [-1.3, -1, 0], d: 27, az: 6, el: 16 } },
    { title: 'Duran spin dalgası', meta: 'kalınlıkta yarım dalga, p = 1', text: 'Filmin kalınlığına bir yarım dalga sığar: üst yüz sağa giderken alt yüz sola gider, orta durur. 192 nm’lik filmde Kittel modunun 343 MHz üstündedir.', cam: { tgt: [-1.5, -1.2, 0], d: 26, az: 10, el: 6 } },
    { title: 'Biçim frekansı değiştirir', meta: '10 GHz için gereken alan', text: 'Yüzeye çıkan mıknatıslanma orada yük biriktirir (kırmızı +, mavi −) ve içeride ters alan doğurur. Filmde güçlü, küredeki orta, iğnede yok. Aynı malzeme, üç ayrı alan.', cam: { tgt: [60, -1, 0], d: 28, az: 8, el: 12 } }
  ];
  const labels = [
    { at: [0, 3.2, 0], text: 'Alan B', k0: 0, k1: 2, dx: 50, dy: -10 }, { at: () => V3(uc[0], uc[1], uc[2]), text: 'Mıknatıslanma M', k0: 0, k1: 2, dx: 70, dy: 10, value: true }, { at: () => V3(uc[0] + tk[0], uc[1] + tk[1], uc[2] + tk[2]), text: 'Tork', k0: 0, k1: 0, dx: -60, dy: 10 }, { at: () => V3(hb[0], 0, hb[2]), text: 'Mikrodalga alanı h', k0: 2, k1: 2, dx: -70, dy: 50 },
    { at: [X(0), Yy(4) + 1, 0], text: 'Dalga ilerliyor →', k0: 4, k1: 4, dx: -20, dy: -50 }, { at: [X(12), Yy(4), Z(4)], text: 'Üst yüz', k0: 5, k1: 5, dx: 50, dy: -30 }, { at: [X(12), Yy(2), Z(4)], text: 'Orta: duruyor', k0: 5, k1: 5, dx: 50, dy: 0, value: true }, { at: [X(12), Yy(0), Z(4)], text: 'Alt yüz', k0: 5, k1: 5, dx: 50, dy: 30 },
    ...BC.map((b, i) => ({ at: [60 + b.x, i === 2 ? 3.1 : i === 1 ? 1.8 : 0.5, 0], text: `${b.ad}: ${b.B} mT`, k0: 6, k1: 6, dx: 30, dy: i === 2 ? -26 : i === 1 ? -60 : -110, value: true })), { at: [55.4, 0, 2.2], text: 'Ters alan', k0: 6, k1: 6, dx: 60, dy: 80 }];
  let uc = [0, 2, 0], tk = [0, 0, 0], hb = [0, 0, 0], ph = 0, th = 0.6, son = null, izn = 0, mod = -1; const IZ = [];
  function apply(s, time) {
    const dt = son === null ? 0 : clamp(time - son, 0, 0.1); son = time; ph += 3 * dt; const k = Math.round(s);
    if (k !== mod) { mod = k; izn = 0; IZ.length = 0; th = k === 1 ? 1.15 : k === 2 ? 0.03 : 0.6; }
    tek.visible = s < 2.6;
    if (tek.visible) {
      if (k === 1) { th = 2 * Math.atan(Math.tan(th / 2) * Math.exp(-0.32 * dt)); if (th < 0.05) { th = 1.15; IZ.length = 0; } } else if (k === 2) { th += 0.13 * dt; if (th > 1.2) { th = 0.03; IZ.length = 0; } } else th = 0.6;
      const L = 2.3, sT = Math.sin(th); uc = [L * sT * Math.cos(ph), L * Math.cos(th), -L * sT * Math.sin(ph)]; Mm.set(0, 0, 0, 0, ...uc, 1.1); Mm.bitti(); Bb.set(0, 0, -1.6, 0, 0, 4.8, 0, 1); Bb.bitti();
      tk = [-0.95 * Math.sin(ph) * sT * 1.4, 0, -0.95 * Math.cos(ph) * sT * 1.4]; const g0 = 1 - sstep(0.4, 0.9, s); tork.set(0, ...uc, tk[0] * g0, 0, tk[2] * g0, 1); tork.bitti();
      const g2 = U.arasi(s, 2, 2), p2 = ph + Math.PI / 2; hb = [1.5 * Math.cos(p2) * g2, 0, -1.5 * Math.sin(p2) * g2]; hh.set(0, 0, 0, 0, ...hb, 1.1); hh.bitti();
      halk.rotation.set(0, 0, 0); halk.quaternion.setFromUnitVectors(V3(0, 1, 0), V3(...uc).normalize());
      IZ.push(uc); if (IZ.length > 420) IZ.shift(); for (let i = 0; i < 420; i++) iz.set(i, ...(IZ[i] || uc)); iz.bitti();
    }
    org.visible = s > 2.4 && s < 5.7;
    if (org.visible) { const w4 = U.arasi(s, 4, 4), w5 = U.arasi(s, 5, 5), kx = TAU / 8 * w4; let n = 0;
      for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) { const y = (j + 0.5) / NY, a = (0.5 * (1 - w5) + 0.62 * w5 * Math.cos(Math.PI * y)), p = ph - kx * i, L = 1.05, sx = L * Math.sin(a) * Math.cos(p), sz = -L * Math.sin(a) * Math.sin(p), sy = L * Math.cos(a); for (let k = 0; k < NZ; k++) sp.set(n++, X(i) - sx / 2, Yy(j) - sy / 2, Z(k) - sz / 2, sx, sy, sz, 1.35); } sp.bitti();
      zarf.l.visible = w4 > 0.5 || w5 > 0.5; if (w4 > 0.5) for (let i = 0; i < 120; i++) { const x = X(0) + (X(12) - X(0)) * i / 119; zarf.set(i, x, Yy(4) + 1 + 0.45 * Math.cos(ph - kx * (x - X(0)) / 1.05), 0); } else for (let i = 0; i < 120; i++) { const y = i / 119; zarf.set(i, X(0) - 1.4 + 0.9 * Math.cos(Math.PI * y) * Math.cos(ph), Yy(0) - 0.6 + y * (Yy(4) - Yy(0) + 1.2), 0); } zarf.bitti(); }
    bic.visible = s > 5.3; if (bic.visible) { BC.forEach((b, i) => { const L = i === 2 ? 3 : i === 1 ? 2 : 1.7, a = 0.4; Mb.set(i, b.x, -L / 2 * Math.cos(a), 0, L * Math.sin(a) * Math.cos(ph), L * Math.cos(a), -L * Math.sin(a) * Math.sin(ph), 1.1); }); Mb.bitti(); ters.set(0, -7.9, 1.6, 0, 0, -2.6, 0, 1.1); ters.set(1, -1.15, 0.45, 0.6, 0, -0.95, 0, 1.1); ters.bitti(); }
  }
  const live = s => s < 2.6 ? [{ k: 'açı θ', v: say(th * 180 / Math.PI, 0) + '°' }, { k: 'gösterim', v: '20 milyar kat yavaş' }] : [];
  return { title: 'Magnon', schematic: true, root, steps, labels, apply, animated: () => true, live };
}

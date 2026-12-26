// Optik kavite: iki ayna, duran ışık dalgası, titreşen film, pompa ve yan bantlar. Şematik.
import ortak from './ortak.js';
export default function build(K) {
  const { THREE, M, group, mesh, boxG, rbox, cylAx, lathe, V3, TAU, sstep, clamp, fade, worldOf } = K, U = ortak(K), { RENK, isi, say } = U, PI = Math.PI;
  const root = group(), masa = group(root); mesh(rbox(34, 0.6, 9, 0.12, 2, -3.1, 0), M.steelD, masa); { const g = []; for (let i = 0; i < 21; i++) for (let k = 0; k < 5; k++) g.push([-14 + 1.6 * i, -2.79, -3.2 + 1.6 * k]); const d = U.noktalar(masa, g.length, M.black, 0.09, 8); g.forEach((p, i) => d.set(i, ...p)); d.bitti(); }
  const A = new THREE.MeshPhysicalMaterial({ color: 0x9fd8e8, roughness: 0.05, transparent: true, opacity: 0.55, clearcoat: 1, side: THREE.DoubleSide }), B = new THREE.MeshPhysicalMaterial({ color: 0xd9b56a, roughness: 0.08, transparent: true, opacity: 0.62, clearcoat: 1, side: THREE.DoubleSide }), diskX = (r, x0, x1) => cylAx(r, V3(x0, 0, 0), V3(x1, 0, 0), 64);
  const ayna = (x, yon, n) => { const g = group(root), kat = []; g.position.x = x; for (let i = 0; i < n; i++) { const q = group(g); mesh(diskX(1.7, yon * 0.14 * i, yon * (0.14 * i + 0.13)), i % 2 ? B : A, q); kat.push(q); } mesh(new THREE.TorusGeometry(1.85, 0.16, 16, 72).rotateY(PI / 2).translate(yon * 0.07 * n, 0, 0), M.dark, g); mesh(cylAx(0.13, V3(yon * 0.07 * n, -2.0, 0), V3(yon * 0.07 * n, -2.8, 0), 16), M.steel, g); mesh(rbox(1.1, 0.22, 1.3, 0.05, yon * 0.07 * n, -2.72, 0), M.dark, g); return { g, kat, yon }; };
  const G = ayna(-3, -1, 9), C = ayna(3, 1, 7);
  const film = group(root); mesh(boxG(0.3, 2.3, 2.3), new THREE.MeshPhysicalMaterial({ color: 0x4d9a58, transparent: true, opacity: 0.62, roughness: 0.12, clearcoat: 1, emissive: 0x1c5a26, emissiveIntensity: 0.4 }), film); { const c = group(root); mesh(rbox(0.36, 3, 0.2, 0.04, 0, 0, 1.3), M.dark, c); mesh(rbox(0.36, 3, 0.2, 0.04, 0, 0, -1.3), M.dark, c); mesh(rbox(0.36, 0.2, 2.8, 0.04, 0, -1.4, 0), M.dark, c); mesh(cylAx(0.12, V3(0, -1.5, 0), V3(0, -2.8, 0), 14), M.steel, c); }
  // duran dalga
  const ND = 260, dal = U.ip(root, ND, RENK.a), za = U.ip(root, ND, 0xffb0a4, 0.55), zb = U.ip(root, ND, 0xffb0a4, 0.55), NM = 9, sab = x => Math.sin(NM * PI * (x + 3) / 6);
  // pompa ve çıkan ışık
  const pom = mesh(diskX(0.34, -15, -4.3), new THREE.MeshBasicMaterial({ color: 0xff3b28, transparent: true, opacity: 0.2, depthWrite: false }), root, false);
  const mens = group(root); mesh(lathe([[0, 0.38], [0.6, 0.3], [1.15, 0.04], [1.2, 0], [1.15, -0.04], [0.6, -0.3], [0, -0.38]], 64).rotateZ(PI / 2), U.cam(0xd8ecf6, 0.42), mens); mesh(new THREE.TorusGeometry(1.26, 0.12, 14, 64).rotateY(PI / 2), M.dark, mens); mesh(cylAx(0.11, V3(0, -1.4, 0), V3(0, -2.8, 0), 14), M.steel, mens); mens.position.x = 7;
  const fib = group(root); fib.position.x = 11.5; mesh(diskX(0.42, 0, 8), U.cam(0xbfe3f5, 0.35), fib); mesh(diskX(0.075, 0, 8), isi(RENK.a, 0.9), fib); mesh(diskX(0.62, 1.6, 8), M.dark, fib); mesh(rbox(1.2, 0.7, 1.3, 0.05, 2.6, -0.95, 0), M.steel, fib); mesh(cylAx(0.13, V3(2.6, -1.2, 0), V3(2.6, -2.8, 0), 14), M.steel, fib);
  const NF = 26, fg = [U.noktalar(root, NF, isi(0xff3b28, 1.3), 0.12, 12), U.noktalar(root, NF, isi(0x9a6bff, 1.5), 0.15, 12), U.noktalar(root, NF, isi(0xffb03a, 1.4), 0.15, 12)];
  const steps = [
    { title: 'Işığın kavitesi', meta: 'iki ayna, bir film, bir fiber', text: 'Mikrodalga kavitesinin yirmi bin kat yüksek frekanslı kardeşi. Işık iki ayna arasında gidip gelir; ortada sallanan YIG film vardır. Sağda fibere giden yol.', cam: { tgt: [1.5, -0.2, 0], d: 30, az: 24, el: 16 } },
    { title: 'Ayna: katman katman', meta: 'çeyrek dalga yığını', text: 'Metal ayna ışığı yutar. Bunun yerine iki saydam malzeme dönüşümlü dizilir; her sınırdan dönen küçük yansımalar aynı fazda toplanır. Katman sayısı geçirgenliği belirler.', cam: { tgt: [-3.6, 0, 0], d: 15, az: 34, el: 14 } },
    { title: 'Duran ışık dalgası', meta: 'uzunluğa tam sayıda yarım dalga', text: 'Aynalarda alan sıfırdır, aralarında karınlar dizilir. Film bir karnın üstüne konur: ışığın en güçlü olduğu yere.', cam: { tgt: [0, 0, 0], d: 13.5, az: 14, el: 12 } },
    { title: 'Ses ışığın notasını oynatır', meta: 'fotoelastik etki', text: 'Film sallandıkça kırılma indisi değişir, kavitenin frekansı saniyede on milyar kez aşağı yukarı kayar. Çalan bir telin gergisini oynatmak gibi.', cam: { tgt: [0, 0, 0], d: 11, az: 30, el: 16 } },
    { title: 'Pompa ve yan bantlar', meta: 'kırmızı lazer · mor anti-Stokes · sarı Stokes', text: 'Lazer fotonu bir fonon yutarsa daha enerjik çıkar: anti-Stokes. Bir fonon bırakırsa zayıflar: Stokes. Lazeri kaviteye göre bir fonon alta koyunca yalnız anti-Stokes öne çıkar.', cam: { tgt: [1, 0, 0], d: 23, az: 10, el: 14 } },
    { title: 'Fibere giriş', meta: 'bel uydurma', text: 'Mercek, demetin belini fiberin moduna eşitler. Trafonun empedans uydurması gibi: iki genişlik eşitse kayıpsız geçer. Bilgi artık ışıktadır.', cam: { tgt: [9.5, -0.2, 0], d: 15, az: 28, el: 16 } }
  ];
  const labels = [
    { at: [-3.6, 1.8, 0], text: 'Giriş aynası', k0: 0, k1: 0, dx: -60, dy: -50 }, { at: [3.6, 1.8, 0], text: 'Çıkış aynası', k0: 0, k1: 0, dx: 40, dy: -60 }, { at: [0, 1.2, 0], text: 'YIG film', k0: 0, k1: 0, dx: -30, dy: -90, value: true }, { at: [7, 1.3, 0], text: 'Mercek', k0: 0, k1: 0, dx: 50, dy: -40 }, { at: [14, 0.6, 0], text: 'Fiber', k0: 0, k1: 0, dx: 40, dy: -50 }, { at: [-11, 0.3, 0], text: 'Pompa lazeri', k0: 0, k1: 0, dx: -20, dy: -60 },
    { at: worldOf(G.kat[2], -0.3, 1.7, 0), text: 'yüksek indis', k0: 1, k1: 1, dx: 60, dy: -50 }, { at: worldOf(G.kat[5], -0.7, 1.7, 0), text: 'düşük indis', k0: 1, k1: 1, dx: -60, dy: -50 },
    { at: [0, 1.25, 0], text: 'Karın', k0: 2, k1: 2, dx: 60, dy: -60, value: true }, { at: [-3, 0, 0], text: 'Aynada alan sıfır', k0: 2, k1: 2, dx: -60, dy: 90 }, { at: worldOf(film, 0, 0.9, 1), text: 'Sallanan film', k0: 3, k1: 3, dx: 80, dy: -60 },
    { at: [-8, 0, 0], text: 'Lazer', k0: 4, k1: 4, dx: 50, dy: -60 }, { at: [5.6, 0.6, 0], text: 'anti-Stokes: sinyal', k0: 4, k1: 4, dx: -30, dy: -110, value: true }, { at: [6, -0.75, 0], text: 'Stokes: %0,16', k0: 4, k1: 4, dx: 50, dy: 80 }, { at: [11.5, 0, 0], text: 'Çekirdek 8 µm', k0: 5, k1: 5, dx: 50, dy: -80 }];
  let ph = 0, son = null; const gor = [];
  function apply(s, time) {
    const dt = son === null ? 0 : clamp(time - son, 0, 0.1); son = time; ph += 3 * dt; const a1 = U.arasi(s, 1, 1);
    for (const m of [G, C]) m.kat.forEach((k, i) => { k.position.x = m.yon * i * 0.34 * a1; });
    const x3 = U.arasi(s, 3, 4), y = 0.16 * Math.sin(ph) * x3; film.position.set(0, y * 1.6, 0); film.rotation.z = 0; film.children[0].scale.x = 1 + 0.55 * Math.sin(ph) * x3;
    const wd = 0.35 + 0.65 * U.arasi(s, 2, 3), A0 = 0.85 * wd; for (let i = 0; i < ND; i++) { const x = -3 + 6 * i / (ND - 1), e = A0 * sab(x); dal.set(i, x, e * Math.cos(ph * 3.1), 0); za.set(i, x, Math.abs(e), 0); zb.set(i, x, -Math.abs(e), 0); } dal.bitti(); za.bitti(); zb.bitti();
    pom.material.opacity = 0.1 + 0.18 * (U.arasi(s, 0, 0) + U.arasi(s, 4, 4));
    const w4 = U.arasi(s, 4, 5), w0 = 0.6 * U.arasi(s, 0, 0); for (let i = 0; i < NF; i++) { const u = (i / NF + time * 0.11) % 1; const xp = -15 + 10.7 * u; fg[0].set(i, xp, 0, 0, (w4 + w0) * 0.9 * (s < 4.6 ? 1 : 0)); const xo = 4.1 + 9 * u, sap = clamp((xo - 4.1) / 3, 0, 1) * (1 - clamp((xo - 7) / 4.5, 0, 1)); fg[1].set(i, xo, 0.75 * sap, 0, (w4 + w0) * (xo < 13 ? 1 : 0)); fg[2].set(i, xo, -0.75 * sap, 0, i % 13 === 0 && xo < 7 ? w4 : 0); } fg.forEach(q => q.bitti());
  }
  return { title: 'Optik kavite', schematic: true, root, steps, labels, apply, animated: () => true, live: s => s > 2.5 && s < 4.6 ? [{ k: 'κₐ/2π', v: '1,6 GHz' }, { k: 'G/2π', v: '21,2 MHz' }, { k: 'n̄', v: '11 240 foton' }] : [] };
}

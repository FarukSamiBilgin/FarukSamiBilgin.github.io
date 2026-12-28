// Josephson eklemi ve transmon. Birim: mikrometre. Ölçüler makaledeki örnekten (kenar 325 nm); yalıtkan 15 kat kalın çizildi.
import ortak from './ortak.js';
export default function build(K) {
  const { THREE, M, group, mesh, boxG, rbox, prismXZ, cylAx, V3, TAU, sstep, clamp, fade, merge, worldOf } = K, U = ortak(K), { RENK, isi, say } = U;
  const root = group();
  const si = new THREE.MeshStandardMaterial({ color: 0x39424f, metalness: 0.55, roughness: 0.32 }), al = new THREE.MeshStandardMaterial({ color: 0xc9ced6, metalness: 0.95, roughness: 0.3 }), al2 = new THREE.MeshStandardMaterial({ color: 0xe6d9bd, metalness: 0.95, roughness: 0.28 });
  mesh(boxG(1500, 280, 1100, 0, -140, -60), si, root);
  // plakalar ve incelen bağlantılar
  const T = 0.2, sol = [[-310, -240], [-20, -240], [-20, -9], [-3, -0.35], [-1.2, -0.1625], [-1.2, 0.1625], [-3, 0.35], [-20, 9], [-20, 240], [-310, 240]];
  mesh(prismXZ(sol, [], 0, 0.05), al, root); mesh(prismXZ(sol.slice(0, 3).concat([[-20, 9], [-20, 240], [-310, 240]]), [], 0.05, T), al, root);
  const sag = sol.map(([x, z]) => [-x, z]).reverse(); mesh(prismXZ(sag, [], 0, 0.05), al2, root); mesh(prismXZ([[20, 240], [20, 9], [20, -9], [20, -240], [310, -240], [310, 240]].reverse(), [], 0.05, T), al2, root);
  const w = 0.325, a = 0.05, ox = 0.03, b = 0.08;
  const alt = group(root), oks = group(root), ust = group(root);
  mesh(rbox(1.4, a, w, 0.008, -0.5, a / 2, 0), al, alt);
  const okM = new THREE.MeshPhysicalMaterial({ color: 0x7fd0e8, emissive: 0x2a8fb0, emissiveIntensity: 0.55, transparent: true, opacity: 0.85, roughness: 0.2 });
  mesh(boxG(w + 0.03, ox, w + 0.03, 0.02, a + ox / 2, 0), okM, oks);
  mesh(merge([rbox(0.5, b, w, 0.01, 0.1, a + ox + b / 2, 0), rbox(0.1, a + ox + b, w, 0.01, 0.31, (a + ox + b) / 2, 0), rbox(1.0, b, w, 0.01, 0.76, b / 2, 0)]), al2, ust);
  // Cooper çiftleri
  const NC = 26, cift = U.noktalar(root, 2 * NC, isi(RENK.q, 1.0), 0.0135, 12);
  // faz saatleri
  const saat = (x, col) => { const g = group(root); g.position.set(x, 0.62, 0); mesh(new THREE.TorusGeometry(0.17, 0.008, 10, 60), M.steel, g); const k = group(g); mesh(cylAx(0.011, V3(0, 0, 0), V3(0, 0.15, 0), 10), isi(col, 1), k); mesh(new THREE.ConeGeometry(0.028, 0.06, 14).translate(0, 0.165, 0), isi(col, 1), k); return { g, k }; };
  const S1 = saat(-0.45, RENK.q), S2 = saat(0.55, RENK.c);
  // elektriksel sarkaç
  const sar = group(root); sar.position.set(0, 1.55, 0); mesh(rbox(0.6, 0.03, 0.2, 0.01, 0, 0.02, 0), M.steelD, sar); const kol = group(sar);
  mesh(cylAx(0.011, V3(0, 0, 0), V3(0, -0.72, 0), 10), M.steel, kol); mesh(new THREE.SphereGeometry(0.085, 32, 20).translate(0, -0.76, 0), M.gold, kol); mesh(new THREE.TorusGeometry(0.76, 0.004, 8, 60, Math.PI * 0.7).rotateZ(-Math.PI / 2 - Math.PI * 0.35), isi(0x8a8880, 0.3), sar);
  // kuplör ve rezonatör hattı (kıvrımlı)
  const hat = group(root), yol = []; for (let i = 0; i < 9; i++) { const z = -330 - 24 * i, s = i % 2 ? 1 : -1; yol.push(V3(-s * 420, 0.3, z), V3(s * 420, 0.3, z)); }
  yol.forEach((p, i) => { if (i) { const q = yol[i - 1]; mesh(boxG(Math.abs(p.x - q.x) + 7, 0.3, Math.abs(p.z - q.z) + 7, (p.x + q.x) / 2, 0.3, (p.z + q.z) / 2), M.copper, hat); } });
  mesh(boxG(16, 0.3, 66, 165, 0.3, -285), M.copper, hat); for (const k of [-1, 1]) mesh(boxG(4, 0.4, 26, 165 + 14 * k, 0.4, -288), M.copper, hat); for (const k of [-1, 1]) mesh(boxG(32, 0.4, 4, 165, 0.4, -288 + 12 * k), M.copper, hat);
  const dalga = U.noktalar(hat, 40, isi(RENK.c, 1.3), 5, 12);
  const steps = [
    { title: 'Kübitin tamamı', meta: 'iki plaka + bir eklem', text: 'Silisyum üstünde iki alüminyum plaka. Plakalar kondansatördür (77,5 fF). Aralarındaki incecik köprünün ortasında, çıplak gözle görülmeyen eklem durur.', cam: { tgt: [0, 0, -40], d: 1250, az: 22, el: 38 } },
    { title: 'Ekleme yaklaş', meta: '325 nm × 325 nm', text: 'İki alüminyum şerit üst üste biner; aralarında birkaç nanometrelik yalıtkan vardır. Üst üste binen kare, bir bakteriden küçüktür. Kritik akımı 106 nA’dir.', cam: { tgt: [0, 0.05, 0], d: 3.0, az: 28, el: 30 } },
    { title: 'Katmanları ayır', meta: 'Al / AlOₓ / Al', text: 'Altta alüminyum, ortada oksit, üstte yine alüminyum. Oksit gerçekte 1–2 nm’dir; görünsün diye yaklaşık 15 kat kalın çizildi. Elektronların onu aşması için tünellemesi gerekir.', cam: { tgt: [0, 0.3, 0], d: 3.2, az: 34, el: 16 } },
    { title: 'Çiftler tüneller', meta: 'i = I_c sin θ', text: 'Süperiletkende elektronlar çift gezer ve hepsi tek dalga gibi davranır. İki saat, iki dalganın fazıdır. Akımı gerilim değil, fazların farkı sürer.', cam: { tgt: [-0.1, 0.22, 0], d: 3.2, az: 6, el: 9 } },
    { title: 'Elektriksel sarkaç', meta: 'θ ↔ açı, C ↔ kütle', text: 'Eklem ile kondansatörün denklemi sarkacınkiyle aynıdır. Büyük salınımda yavaşlar. Bu küçük kusur, basamakları eşitsiz yapar ve kübiti mümkün kılar.', cam: { tgt: [-0.35, 0.55, 0], d: 4.5, az: 0, el: 6 } },
    { title: 'Kaviteye bağla', meta: 'g_q / 2π = 8,7 MHz', text: 'Akımla ayarlanan küçük bir halka (kuplör) açılınca uyarım rezonatör hattına geçer. Kapalıyken kübit bilgisini saklar. Hattın yolculuğu burada başlar.', cam: { tgt: [40, 0, -260], d: 1150, az: -18, el: 40 } }
  ];
  const labels = [
    { at: [-170, 0.3, 120], text: 'Plaka 1', k0: 0, k1: 0, dx: -50, dy: 40 }, { at: [170, 0.3, 120], text: 'Plaka 2', k0: 0, k1: 0, dx: 60, dy: 40 }, { at: [0, 0.2, 0], text: 'Eklem burada', k0: 0, k1: 0, dx: 60, dy: -80, value: true },
    { at: [-0.8, 0.05, 0.1], text: 'Alt alüminyum', k0: 1, k1: 2, dx: -70, dy: 50 }, { at: worldOf(ust, 0.8, 0.09, 0.05), text: 'Üst alüminyum', k0: 1, k1: 2, dx: 70, dy: -40 }, { at: worldOf(oks, 0.02, a + ox, w / 2), text: 'Yalıtkan (AlOₓ)', k0: 2, k1: 2, dx: 90, dy: 60, value: true },
    { at: [-0.45, 0.8, 0], text: 'faz θ₁', k0: 3, k1: 3, dx: -50, dy: -30 }, { at: [0.55, 0.8, 0], text: 'faz θ₂', k0: 3, k1: 3, dx: 50, dy: -30 }, { at: [-0.7, 0.06, 0.17], text: 'Cooper çiftleri', k0: 3, k1: 3, dx: -60, dy: 60 },
    { at: worldOf(kol, 0, -0.76, 0), text: 'θ', k0: 4, k1: 4, dx: 60, dy: 10, value: true }, { at: [165, 1, -288], text: 'Kuplör', k0: 5, k1: 5, dx: 70, dy: 40 }, { at: [-300, 1, -430], text: 'Mikrodalga rezonatörü', k0: 5, k1: 5, dx: 70, dy: -70 }, { at: [0, 0.3, 0], text: 'Kübit', k0: 5, k1: 5, dx: 50, dy: 60 }];
  let phi = 0, yer = 0, son = null;
  function apply(s, time) {
    const dt = son === null ? 0 : clamp(time - son, 0, 0.1); son = time;
    const A = 0.95; phi = A * Math.sin(2.1 * time); yer += Math.sin(phi) * dt * 0.5;
    const ac = U.arasi(s, 2, 2), c3 = U.arasi(s, 3, 4); oks.position.y = 0.26 * ac; ust.position.y = 0.55 * ac;
    fade(ust, 1 - 0.45 * U.arasi(s, 3, 3)); fade(oks, 1);
    cift.im.visible = c3 > 0.05 && s < 4.6;
    if (cift.im.visible) { for (let i = 0; i < NC; i++) { const u = ((i / NC + yer * 0.55) % 1 + 1) % 1, z = 0.13 * Math.sin(i * 2.4); let x, y; if (u < 0.44) { x = -1.0 + u / 0.44 * 1.05; y = 0.032; } else if (u < 0.56) { x = 0.05; y = 0.032 + (u - 0.44) / 0.12 * 0.085; } else { x = 0.05 + (u - 0.56) / 0.44 * 1.05; y = x > 0.3 ? 0.045 : 0.117; } cift.set(2 * i, x - 0.014, y, z, c3); cift.set(2 * i + 1, x + 0.014, y, z + 0.012, c3); } cift.bitti(); }
    fade(S1.g, U.arasi(s, 3, 4)); fade(S2.g, U.arasi(s, 3, 4)); S1.k.rotation.z = phi / 2; S2.k.rotation.z = -phi / 2;
    fade(sar, U.arasi(s, 4, 4)); kol.rotation.z = phi;
    const w5 = U.arasi(s, 5, 5); hat.visible = s < 0.6 || s > 4.5; dalga.im.visible = w5 > 0.05;
    if (w5 > 0.05) { const top = yol.length - 1; for (let i = 0; i < 40; i++) { const u = ((time * 0.055 + i * 0.0035) % 1) * top, k = Math.floor(u), p = yol[k], q = yol[Math.min(k + 1, top)]; dalga.set(i, p.x + (q.x - p.x) * (u - k), 3, p.z + (q.z - p.z) * (u - k), w5 * (i / 40)); } dalga.bitti(); }
  }
  const live = s => s > 2.5 && s < 4.6 ? [{ k: 'θ', v: say(phi * 180 / Math.PI, 0) + '°' }, { k: 'i', v: say(106 * Math.sin(phi), 0) + ' nA' }] : [{ k: 'ω/2π', v: '10 GHz' }, { k: 'E_J/h', v: '52,6 GHz' }, { k: 'E_C/h', v: '250 MHz' }];
  return { title: 'Josephson eklemi', unit: 1e-6, root, steps, labels, apply, animated: () => true, live };
}

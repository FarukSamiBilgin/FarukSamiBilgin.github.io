// Tek modlu fiber, gerçek çapları: çekirdek 8,2, kılıf 125, kaplama 250, dış kılıf 900 µm. Birim: mikrometre.
import ortak from './ortak.js';
export default function build(K) {
  const { THREE, M, group, mesh, cylAx, V3, TAU, sstep, clamp, fade, worldOf } = K, U = ortak(K), { RENK, isi, say } = U;
  const root = group(), dx = (r, a, b, s = 72) => cylAx(r, V3(a, 0, 0), V3(b, 0, 0), s), boru = (ri, ro, a, b) => { const sh = new THREE.Shape(); sh.absarc(0, 0, ro, 0, TAU, false); const h = new THREE.Path(); h.absarc(0, 0, ri, 0, TAU, true); sh.holes.push(h); return new THREE.ExtrudeGeometry(sh, { depth: b - a, bevelEnabled: false, curveSegments: 56 }).rotateY(Math.PI / 2).translate(a, 0, 0); };
  const kilif = group(root), kapl = group(root), cam = group(root), cek = group(root);
  mesh(boru(127, 450, -4200, 0), new THREE.MeshStandardMaterial({ color: 0xe0b030, roughness: 0.55 }), kilif); mesh(boru(63, 125, -4200, 0), new THREE.MeshPhysicalMaterial({ color: 0x4f9fe0, transparent: true, opacity: 0.75, roughness: 0.25, clearcoat: 0.6 }), kapl);
  const cl = new THREE.MeshPhysicalMaterial({ color: 0xcfeaf6, transparent: true, opacity: 0.26, roughness: 0.03, clearcoat: 1, depthWrite: false, side: THREE.DoubleSide }); mesh(dx(62.5, -4200, 0), cl, cam, false); const cm = isi(RENK.a, 0.35, 0.5); mesh(dx(4.1, -4200, 0, 40), cm, cek, false);
  // uç yüzeyinde mod: şiddet haritası (bel 5,0 µm)
  const nr = 40, nt = 64, pg = new THREE.RingGeometry(0.01, 14, nt, nr).rotateY(Math.PI / 2), c = [], p = pg.attributes.position, a = new THREE.Color(0x120808), b = new THREE.Color(0xff5a40), w = new THREE.Color(0xfff2d8), t = new THREE.Color(); for (let i = 0; i < p.count; i++) { const r = Math.hypot(p.getY(i), p.getZ(i)), I = Math.exp(-2 * r * r / 25); t.copy(a).lerp(b, Math.min(1, I * 1.6)).lerp(w, Math.max(0, I - 0.6) * 2); c.push(t.r, t.g, t.b); } pg.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); const mod = group(root); mesh(pg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), mod, false).position.x = 1; mesh(new THREE.TorusGeometry(4.1, 0.09, 8, 80).rotateY(Math.PI / 2), isi(0xffffff, 0.8), mod).position.x = 1.3;
  const NP = 120, isn = U.noktalar(root, NP, isi(0xff8a70, 1.6), 3.3, 12), zig = U.ip(root, 200, 0xffd0c4);
  const steps = [
    { title: 'Fiber kablo', meta: 'dış çap 0,9 mm', text: 'Soğutucular arasındaki yol. Sarı kılıf yalnız korumadır; ışık en içteki, saçtan on kat ince çekirdekte gider. Örneğimizde boyu 1 km.', cam: { tgt: [-700, 0, 0], d: 5200, az: 44, el: 22 } },
    { title: 'Kılıfları sıyır', meta: '900 → 250 → 125 µm', text: 'Sarı dış kılıf, mavi plastik kaplama, sonra camın kendisi. Kaplama camı çizikten korur: çizik, camın en büyük düşmanıdır.', cam: { tgt: [-500, 0, 0], d: 3000, az: 40, el: 20 } },
    { title: 'Cam: kılıf ve çekirdek', meta: '125 µm içinde 8,2 µm', text: 'İkisi de camdır. Çekirdeğin kırılma indisi yalnız binde birkaç fazladır. Bu küçücük fark ışığı onlarca kilometre içeride tutmaya yeter.', cam: { tgt: [-60, 0, 0], d: 420, az: 48, el: 16 } },
    { title: 'Tek mod', meta: '𝒱 = 2,06 < 2,405', text: 'Çekirdek o kadar dar ki ışık yalnız tek biçimde sığar: yumuşak bir Gauss lekesi. Bir bölümü çekirdeğin (beyaz çember) dışına taşar. Tek yol, tek varış anı demektir.', cam: { tgt: [0, 0, 0], d: 62, az: 72, el: 12 } },
    { title: 'Tam yansıma', meta: 'yatık gelen dışarı çıkamaz', text: 'Işın resmiyle: çekirdek sınırına çok yatık gelen ışık tümüyle geri döner. En büyük giriş açısı 7 derecedir. Gerçekte tek modda dalga düz ilerler.', cam: { tgt: [-60, 0, 0], d: 110, az: 8, el: 10 } },
    { title: 'Yol: 1 km', meta: '%95,5 geçer · 4,9 µs', text: 'Fotonun yüzde 4,5’i yolda kaybolur. Ama kalanı kirlenmez: oda sıcaklığında ışığın frekansında ısıl foton yok denecek kadar azdır. Mikrodalga kablosunda 625 tane olurdu.', cam: { tgt: [-1400, 0, 0], d: 1300, az: 26, el: 14 } }
  ];
  const labels = [
    { at: worldOf(kilif, -60, 440, 60), text: 'Dış kılıf 0,9 mm', k0: 0, k1: 1, dx: 70, dy: -40 }, { at: worldOf(kapl, -250, 125, 0), text: 'Kaplama 250 µm', k0: 1, k1: 1, dx: 20, dy: -90 }, { at: [-120, 62, 0], text: 'Cam 125 µm', k0: 1, k1: 2, dx: 60, dy: -50 }, { at: [-4, 0, 0], text: 'Çekirdek 8,2 µm', k0: 2, k1: 2, dx: 60, dy: 60, value: true },
    { at: [1, 4.1, 0], text: 'Çekirdek sınırı', k0: 3, k1: 3, dx: 50, dy: -90 }, { at: [1, 0, 0], text: 'Işık şiddeti', k0: 3, k1: 3, dx: -110, dy: 100, value: true }, { at: [-60, 4.1, 0], text: 'Sınır', k0: 4, k1: 4, dx: 50, dy: -90 }, { at: [-1200, 0, 0], text: 'Foton darbesi', k0: 5, k1: 5, dx: 40, dy: -110, value: true }];
  function apply(s, time) {
    const a = sstep(0, 1, s); kilif.position.x = -1500 * a; kapl.position.x = -650 * a; fade(kilif, 1 - 0.0 * a); const g = sstep(1.4, 2, s) * (1 - sstep(2.6, 3, s)); fade(cam, 1 - 0.55 * sstep(2.4, 3, s)); cm.opacity = 0.5;
    if (s > 4.4) { kilif.position.x = -1500 - 2700 * sstep(4.4, 5, s); kapl.position.x = -650 - 3500 * sstep(4.4, 5, s); }
    mod.visible = s > 1.5; const wp = U.arasi(s, 5, 5), w2 = U.arasi(s, 1, 2);
    for (let i = 0; i < NP; i++) { if (wp > 0.02) { const m = i % 3, k = Math.floor(i / 3) - 20, x = ((time * 420 + m * 900 + k * 9) % 2700) - 2700; isn.set(i, x, 0, 0, wp * 1.25 * Math.exp(-((k / 9) ** 2))); } else if (w2 > 0.02) { const x = -((1 - ((i / NP + time * 0.09) % 1)) * 1500); isn.set(i, x, 0, 0, w2 * (i % 4 ? 0 : 1)); } else isn.set(i, 0, 0, 0, 0); } isn.bitti();
    zig.l.visible = s > 3.5 && s < 4.6; if (zig.l.visible) { const L = 26; for (let i = 0; i < 200; i++) { const x = -130 + 130 * i / 199, u = ((x - time * 0) / L % 2 + 2) % 2; zig.set(i, x, 3.9 * (u < 1 ? 2 * u - 1 : 3 - 2 * u), 0); } zig.bitti(); for (let i = 0; i < 6; i++) { const x = -130 + ((time * 22 + i * 21.7) % 130), u = (x / L % 2 + 2) % 2; isn.set(i, x, 3.9 * (u < 1 ? 2 * u - 1 : 3 - 2 * u), 0, 0.25); } isn.bitti(); }
  }
  return { title: 'Optik fiber', unit: 1e-6, root, steps, labels, apply, animated: s => s > 0.4, live: s => s > 4.5 ? [{ k: 'T', v: '0,955' }, { k: 'τ', v: '4,9 µs' }, { k: 'ısıl foton', v: '≈ 10⁻¹⁴' }] : [] };
}

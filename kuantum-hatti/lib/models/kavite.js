// Mikrodalga kavitesi. Birim: milimetre. İç ölçüler 21,2 × 10 × 21,2 mm (TE101 = 10 GHz), WR-90 besleme, delik yarıçapı 2,83 mm, YIG küre 0,8 mm.
import ortak from './ortak.js';
export default function build(K) {
  const { THREE, M, group, mesh, boxG, rbox, prismXZ, prismXY, cylY, cylAx, V3, TAU, sstep, clamp, fade, Bucket, worldOf } = K, U = ortak(K), { RENK, isi, say } = U;
  const LX = 21.2, LY = 10, LZ = 21.2, D = 5, root = group(), PI = Math.PI;
  const bak = new THREE.MeshStandardMaterial({ color: 0xc27a48, metalness: 0.95, roughness: 0.34, envMapIntensity: 1.3 });
  const dik = (w, h) => [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
  const govde = group(root), kapak = group(root), kil = group(root), W = LX + 2 * D;
  { const b = new Bucket();
    b.add(bak, boxG(W, 4, LZ + D + 4, 0, -LY / 2 - 2, (D - 4) / 2));
    b.add(bak, boxG(D, LY, LZ, -(LX + D) / 2, 0, 0)); b.add(bak, boxG(D, LY, LZ, (LX + D) / 2, 0, 0)); b.add(bak, boxG(W, LY, D, 0, 0, (LZ + D) / 2));
    const halka = Array.from({ length: 48 }, (_, i) => [2.83 * Math.cos(TAU * i / 48), 2.83 * Math.sin(TAU * i / 48)]);
    b.add(bak, prismXY(dik(W, LY), [halka], -LZ / 2 - 1, 1)); b.add(bak, prismXY(dik(W, LY), [dik(22.86, LY - 0.01)], -LZ / 2 - 4, 3)); b.build(govde);
    const c = new Bucket(); c.add(bak, boxG(W, 4, LZ + D + 4, 0, LY / 2 + 2, (D - 4) / 2)); for (const x of [-1, 1]) for (const z of [-0.8, 0, 0.8]) { c.add(M.steelD, cylY(1.1, LY / 2 + 4, LY / 2 + 5.1, x * (LX + D) / 2, z * LZ / 2, 6)); c.add(M.steel, cylY(0.6, LY / 2 - 3, LY / 2, x * (LX + D) / 2, z * LZ / 2, 12)); } c.build(kapak);
    const z0 = -LZ / 2 - 4, k = new Bucket(); k.add(M.alu, prismXY(dik(25.4, 12.7), [dik(22.86, 10.16)], z0 - 34, 34)); k.add(M.alu, prismXY(dik(41, 41), [dik(22.86, 10.16)], z0 - 4.5, 4.5)); for (const x of [-1, 1]) for (const y of [-1, 1]) k.add(M.steelD, cylAx(1.8, V3(16 * x, 16 * y, z0 - 6.5), V3(16 * x, 16 * y, z0 - 4.5), 6)); k.build(kil); }
  // alan haritası ve oklar
  const ic = group(root), H = U.harita(ic, LX, LZ, 44, 0x1a1512, 0xff7a4a); H.m.position.y = -LY / 2 + 0.06;
  const NE = 7, NB = 10, E = U.oklar(ic, NE * NE, isi(RENK.E, 0.75), 0.24), B = U.oklar(ic, NB * NB, isi(RENK.B, 0.75), 0.2);
  // YIG
  const yig = group(root), YX = LX / 2 - 1.3; mesh(new THREE.SphereGeometry(0.8, 40, 28), new THREE.MeshPhysicalMaterial({ color: 0x3f8f4a, roughness: 0.12, clearcoat: 1, emissive: 0x1c5a26, emissiveIntensity: 0.5 }), yig).position.set(YX, 0, 0);
  mesh(cylY(0.25, -LY / 2, -0.7, YX, 0, 16), U.cam(0xffffff, 0.5), yig); const Bd = U.oklar(yig, 1, isi(RENK.c, 1), 0.09), Mg = U.oklar(yig, 1, isi(RENK.m, 1.1), 0.12);
  const steps = [
    { title: 'Kapalı kutu', meta: 'bakır, dalga kılavuzu ile beslenir', text: 'Bakır bir blok ve ona cıvatalı dalga kılavuzu. İçindeki boşluk bir çift küp şeker kadar. Yalnız tam sığan dalgalar yaşayabilir; en düşüğü 10 GHz’tedir.', cam: { tgt: [0, 0, -8], d: 147.8, az: 215, el: 26 } },
    { title: 'Kapağı kaldır', meta: '21,2 × 10 × 21,2 mm', text: 'İçerisi bomboştur. Frekansı kare tabanın kenarı belirler: ℓ = c/√2 f. Yükseklik frekansı değiştirmez, kaybı azaltır. On mikronluk işleme hatası 4,7 MHz kaydırır.', cam: { tgt: [0, 4, -2], d: 126.7, az: 28, el: 40 } },
    { title: 'Kapı: yuvarlak delik', meta: 'yarıçap 2,83 mm', text: 'Dalga kılavuzdan küçük bir delikten sızar. Deliğin yarıçapı giriş hızını, yani κₑ’yi belirler. 2,83 mm’de giriş hızı bakırın kaybına eşittir: yansıma sıfıra iner.', cam: { tgt: [0, 0, -10], d: 92, az: 200, el: 14 } },
    { title: 'Elektrik alan', meta: 'TE₁₀₁', text: 'Tavandan tabana uzanır ve ortada en büyüktür. Tavan ile taban bir kondansatörün plakaları gibidir. Kübit gibi elektrikle bağlanan parça ortaya konur.', cam: { tgt: [0, 0, 0], d: 87.12, az: 28, el: 38 } },
    { title: 'Manyetik alan', meta: 'çeyrek periyot sonra', text: 'Elektrik alanın çevresinde halkalar çizer, duvar dibinde en büyüktür. Yan duvarlardan akan akım, tek sarımlık bir bobindir. Kutu da bir LC devresidir.', cam: { tgt: [0, 0, 0], d: 87.12, az: 20, el: 48 } },
    { title: 'Bir sonraki mod', meta: 'TE₁₀₂ · 15,8 GHz', text: 'Aynı kutuya daha kısa dalgalar da sığar: burada boyuna iki yarım dalga var. 5,8 GHz yukarıda olduğu için 10 GHz’teki işimize karışmaz.', cam: { tgt: [0, 0, 0], d: 87.12, az: 32, el: 42 } },
    { title: 'YIG küreyi yerleştir', meta: 'duvar dibi, B en büyük', text: 'Manyetik alanın en güçlü olduğu yere 0,8 mm yarıçaplı YIG küre konur. Durağan alan (sarı) mikrodalga alanına diktir. Mıknatıslanma presesyona başlar.', cam: { tgt: [8, 0, 0], d: 39.6, az: -28, el: 24 } }
  ];
  const labels = [
    { at: [0, 11, -30], text: 'WR-90 dalga kılavuzu', k0: 0, k1: 0, dx: -60, dy: -50 }, { at: [10, 9, 6], text: 'Bakır kavite', k0: 0, k1: 0, dx: -60, dy: -60 },
    { at: worldOf(kapak, 13, 8, 4), text: 'Kapak', k0: 1, k1: 1, dx: 60, dy: -20 }, { at: [0, 0, 0], text: 'Boşluk', k0: 1, k1: 1, dx: 90, dy: 60 },
    { at: [0, 2.8, -LZ / 2 - 1], text: 'Delik', k0: 2, k1: 2, dx: 90, dy: -110, value: true }, { at: worldOf(kil, 0, 6, -30), text: 'Kılavuz', k0: 2, k1: 2, dx: -60, dy: -40 },
    { at: [0, 3, 0], text: 'E en büyük', k0: 3, k1: 3, dx: 70, dy: -70 }, { at: [LX / 2 - 0.5, 0, 0], text: 'B en büyük', k0: 4, k1: 4, dx: 70, dy: -50 }, { at: [0, 0, 0], text: 'Ortada B yok', k0: 4, k1: 4, dx: -70, dy: -80 },
    { at: [0, 0, 5.3], text: '+', k0: 5, k1: 5, dx: 30, dy: -60 }, { at: [0, 0, -5.3], text: '−', k0: 5, k1: 5, dx: 30, dy: -60 },
    { at: [YX, 0.8, 0], text: 'YIG küre', k0: 6, k1: 6, dx: -80, dy: -40 }, { at: [YX, 4.4, 0], text: 'Durağan alan 357 mT', k0: 6, k1: 6, dx: 40, dy: -20 }];
  let wt = 0, son = null;
  function apply(s, time) {
    const dt = son === null ? 0 : clamp(time - son, 0, 0.1); son = time; wt += 1.9 * dt;
    const ac = sstep(0, 1, s), a2 = U.arasi(s, 2, 2); kapak.position.y = 15 * ac + 34 * sstep(1.3, 2, s); fade(kapak, 1 - sstep(1.3, 1.9, s));
    kil.position.z = -10 * a2; fade(kil, (1 - 0.86 * a2) * (1 - sstep(2.4, 3, s)));
    const p = 1 + sstep(4.4, 5, s) * (1 - sstep(5.2, 5.8, s)), wE = U.arasi(s, 3, 3) + U.arasi(s, 5, 5) * 0.8, wB = U.arasi(s, 4, 6), co = Math.cos(wt), si = Math.sin(wt); ic.visible = s > 2.4;
    if (ic.visible) {
      H.boya((u, v) => 0.95 * Math.abs(Math.sin(PI * u) * Math.sin(p * PI * v) * (wE > 0.3 ? co : 0.55)));
      for (let i = 0; i < NE; i++) for (let j = 0; j < NE; j++) { const u = (i + 0.5) / NE, v = (j + 0.5) / NE, e = Math.sin(PI * u) * Math.sin(p * PI * v) * co * 8.2 * wE; E.set(i * NE + j, (u - 0.5) * LX, -e / 2, (v - 0.5) * LZ, 0, e, 0); } E.bitti();
      for (let i = 0; i < NB; i++) for (let j = 0; j < NB; j++) { const u = (i + 0.5) / NB, v = (j + 0.5) / NB, bx = p * Math.sin(PI * u) * Math.cos(p * PI * v), bz = -Math.cos(PI * u) * Math.sin(p * PI * v), k = 2.5 * si * wB / Math.hypot(1, p) * 1.3 * (s > 5.4 ? 0.8 : 1); B.set(i * NB + j, (u - 0.5) * LX - bx * k / 2, 0, (v - 0.5) * LZ - bz * k / 2, bx * k, 0, bz * k); } B.bitti();
    }
    const y = U.arasi(s, 6, 6); fade(yig, y); if (y > 0.02) { Bd.set(0, YX, 0.9, 0, 0, 3.6, 0, 1.2); Bd.bitti(); const th = 0.42 * Math.min(1, (time % 9) / 5); Mg.set(0, YX, 0, 0, 2.4 * Math.sin(th) * Math.cos(2 * wt), 2.4 * Math.cos(th), 2.4 * Math.sin(th) * Math.sin(2 * wt), 1.2); Mg.bitti(); }
  }
  const live = s => s > 4.5 && s < 5.5 ? [{ k: 'f', v: '15,81 GHz' }] : [{ k: 'f', v: '10,00 GHz' }, { k: 'Q', v: '7785' }, { k: 'κᵢ/2π', v: '1,28 MHz' }];
  return { title: 'Mikrodalga kavitesi', unit: 1e-3, root, steps, labels, apply, animated: s => s > 2.4, live };
}

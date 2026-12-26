// 3B modellerin ortak parçaları: örneklenmiş oklar ve noktalar, ışıyan malzemeler, canlı çizgiler.
export default function ortak(K) {
  const { THREE, V3, mesh } = K, dm = new THREE.Object3D(), Y = V3(0, 1, 0), v = V3();
  const RENK = { q: 0x5b8fc7, c: 0xe2b65c, m: 0x6fb56d, b: 0xb48ac4, a: 0xff5a48, E: 0xff6a55, B: 0x5aa0ff, beyaz: 0xf4f1e8 };
  const isi = (color, e = 0.7, op = 1) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: e * 0.36, roughness: 0.45, metalness: 0, transparent: op < 1, opacity: op, depthWrite: op > 0.6 });
  const cam = (color, op = 0.18) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.08, metalness: 0, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.4 });
  /** n ok; set(i, x,y,z, vx,vy,vz): ok (x,y,z)'den başlar, boyu |v|'dir; w kalınlık çarpanı */
  function oklar(parent, n, mat, r = 0.05) {
    const g = K.merge([new THREE.CylinderGeometry(r, r, 0.7, 10).translate(0, 0.35, 0), new THREE.ConeGeometry(2.6 * r, 0.3, 14).translate(0, 0.85, 0)]);
    const im = new THREE.InstancedMesh(g, mat, n); im.frustumCulled = false; im.castShadow = true; parent.add(im);
    return { im, set(i, x, y, z, vx, vy, vz, w = 1) {
      const L = Math.hypot(vx, vy, vz); dm.position.set(x, y, z);
      if (L < 1e-6) dm.scale.setScalar(1e-6); else { dm.quaternion.setFromUnitVectors(Y, v.set(vx / L, vy / L, vz / L)); const k = w * Math.min(1, L); dm.scale.set(k, L, k); }
      dm.updateMatrix(); im.setMatrixAt(i, dm.matrix); }, bitti() { im.instanceMatrix.needsUpdate = true; } };
  }
  function noktalar(parent, n, mat, r = 0.08, seg = 14) {
    const im = new THREE.InstancedMesh(new THREE.SphereGeometry(r, seg, seg * 0.7 | 0), mat, n); im.frustumCulled = false; im.castShadow = true; parent.add(im);
    return { im, set(i, x, y, z, s = 1) { dm.position.set(x, y, z); dm.quaternion.identity(); dm.scale.setScalar(Math.max(s, 1e-6)); dm.updateMatrix(); im.setMatrixAt(i, dm.matrix); }, bitti() { im.instanceMatrix.needsUpdate = true; } };
  }
  /** her karede yeniden yazılan çizgi */
  function ip(parent, n, color, op = 1) {
    const g = new THREE.BufferGeometry(), p = new Float32Array(n * 3); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color, transparent: op < 1, opacity: op })); l.frustumCulled = false; parent.add(l);
    return { l, set(i, x, y, z) { p[3 * i] = x; p[3 * i + 1] = y; p[3 * i + 2] = z; }, bitti() { g.attributes.position.needsUpdate = true; } };
  }
  /** köşe renkleri her karede değişen düzlem: f(u, v) → 0..1 */
  function harita(parent, w, d, n, renk0, renk1) {
    const g = new THREE.PlaneGeometry(w, d, n, n).rotateX(-Math.PI / 2), col = new Float32Array((n + 1) ** 2 * 3); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })), a = new THREE.Color(renk0), b = new THREE.Color(renk1), pos = g.attributes.position; parent.add(m);
    return { m, boya(f) { for (let i = 0; i < pos.count; i++) { const t = K.clamp(f(pos.getX(i) / w + 0.5, pos.getZ(i) / d + 0.5), 0, 1); col[3 * i] = a.r + (b.r - a.r) * t; col[3 * i + 1] = a.g + (b.g - a.g) * t; col[3 * i + 2] = a.b + (b.b - a.b) * t; } g.attributes.color.needsUpdate = true; } };
  }
  const say = (x, d = 2) => (Math.abs(x) < 0.5 * 10 ** -d ? 0 : x).toFixed(d).replace('.', ',').replace('-', '−');
  /** adım k'da 1, komşularda 0 */
  const an = (s, k, w = 0.5) => K.clamp(1 - Math.abs(s - k) / w, 0, 1);
  /** k0..k1 adımları arasında 1 */
  const arasi = (s, k0, k1) => K.sstep(k0 - 0.6, k0 - 0.1, s) * (1 - K.sstep(k1 + 0.1, k1 + 0.6, s));
  return { RENK, isi, cam, oklar, noktalar, ip, harita, say, an, arasi };
}

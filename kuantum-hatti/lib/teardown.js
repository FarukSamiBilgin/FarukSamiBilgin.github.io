// Teardown engine: mounts one model (lib/models/*.js) into a .td element.
// The model is taken apart by one master position s ∈ [0, N-1]; integer s are the rest views of the steps.
//
// Model contract — default export build(K, opts) returns:
//   { title: {tr,en}, unit: metres per world unit,
//     root: THREE.Group,
//     steps: [{ title, meta, text: {tr,en}, cam: { tgt:[x,y,z], d, az, el } }],   // az, el in degrees
//     apply(s, time),                       // pose everything for master position s (time in seconds)
//     labels: [{ at: [x,y,z] | () => Vector3, text: {tr,en} | () => string, k0, k1, dx, dy, value? }],
//     animated?(s) -> bool,                 // true while something moves on its own (rotor turning...)
//     live?(s, time) -> [{ k: {tr,en}, v: string }],   // live numbers shown in the caption
//     setParams?(p), dispose?() }
import { THREE, makeMats, clamp, lerp, ease, sstep, V3, D2R } from './kit.js';
import * as K from './kit.js';
import { t, onLang, lang } from './i18n.js';

// Reduced motion only on request (?reduce): many Windows laptops report 'reduce' by default, and the motion here is content.
const RM = typeof location !== 'undefined' && new URLSearchParams(location.search).has('reduce');
const UI = {
  steps: { tr: 'Adımlar', en: 'Steps' }, take: { tr: 'Adım', en: 'Take apart' }, prev: { tr: 'Önceki', en: 'Previous' },
  next: { tr: 'Sonraki', en: 'Next' }, reset: { tr: 'Görünümü sıfırla', en: 'Reset view' }, scale: { tr: 'Ölçek', en: 'Scale' },
  step: { tr: (i, n) => `Adım ${i} / ${n}`, en: (i, n) => `Step ${i} of ${n}` },
  nogl: { tr: 'Bu 3B model WebGL gerektiriyor; bu tarayıcıda kullanılamıyor.', en: 'This 3-D model needs WebGL, which is not available in this browser.' },
  loading: { tr: 'Model yükleniyor', en: 'Loading model' }
};

function studioEnv() {
  const s = new THREE.Scene(), geo = new THREE.SphereGeometry(50, 48, 24), pos = geo.attributes.position, col = [];
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 50;
    if (y > 0) col.push(lerp(0.2, 0.62, y), lerp(0.18, 0.58, y), lerp(0.15, 0.52, y));
    else col.push(lerp(0.2, 0.1, -y), lerp(0.17, 0.08, -y), lerp(0.13, 0.06, -y));
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  s.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const panel = (w, h, x, y, z, c, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  panel(44, 16, 0, 40, 16, 0xfff4e4, 3.0); panel(9, 46, -42, 4, 12, 0xffe8c8, 2.4); panel(9, 46, 40, 2, -18, 0xffdcb0, 2.0);
  panel(9, 46, 30, 0, 34, 0xfff6ea, 1.5); panel(36, 9, 0, -32, 28, 0xffc07a, 1.2); panel(22, 22, 8, 12, -45, 0xcfe0ff, 1.2);
  return s;
}

function lenText(m) {
  const f = v => String(+v.toPrecision(2)).replace('.', lang() === 'tr' ? ',' : '.');
  if (m >= 1000) return f(m / 1000) + ' km'; if (m >= 1) return f(m) + ' m'; if (m >= 0.01) return f(m * 100) + ' cm';
  if (m >= 1e-3) return f(m * 1e3) + ' mm'; if (m >= 1e-6) return f(m * 1e6) + ' µm'; return f(m * 1e9) + ' nm';
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class Teardown {
  constructor(el, build, opts = {}) {
    this.el = el; this.opts = opts;
    el.classList.add('td');
    el.innerHTML = `
      <canvas role="img"></canvas><svg class="ov" aria-hidden="true"></svg>
      <div class="ttl"></div>
      <div class="scale" aria-hidden="true"><span class="sl"></span> <span class="st"></span><span class="sb"></span></div>
      <nav class="steps"><div class="sh"></div>
        <button class="stoggle" type="button" aria-expanded="false"><span><span class="n">01</span><span class="tt"></span></span><span aria-hidden="true">▾</span></button>
        <ol></ol></nav>
      <div class="cap" aria-live="polite"><div class="ck"></div><h4></h4><p></p><div class="live"></div></div>
      <div class="ctl">
        <button class="dbtn prev" type="button"><span aria-hidden="true">←</span><span class="w"> </span></button>
        <label class="lab"></label><input type="range" min="0" max="1" step="0.0005" value="0">
        <output class="pos"></output>
        <button class="dbtn next" type="button"><span class="w"></span> <span aria-hidden="true">→</span></button>
        <button class="dbtn reset" type="button"></button>
      </div>`;
    const q = s => el.querySelector(s);
    this.$ = { cv: q('canvas'), ov: q('.ov'), ttl: q('.ttl'), sl: q('.scale .sl'), st: q('.scale .st'), sb: q('.scale .sb'), steps: q('.steps'), sh: q('.steps .sh'),
      tog: q('.stoggle'), togN: q('.stoggle .n'), togT: q('.stoggle .tt'), list: q('.steps ol'), ck: q('.cap .ck'), ch: q('.cap h4'), cp: q('.cap p'), live: q('.cap .live'),
      prev: q('.prev'), next: q('.next'), reset: q('.reset'), lab: q('.lab'), slider: q('input[type=range]'), pos: q('.pos'), cap: q('.cap') };

    let renderer;
    try { renderer = new THREE.WebGLRenderer({ canvas: this.$.cv, antialias: true, alpha: true, powerPreference: 'high-performance' }); }
    catch (e) { el.innerHTML = `<div class="nogl">${esc(t(UI.nogl))}</div>`; this.dead = true; return; }
    this.renderer = renderer;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const scene = this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(studioEnv(), 0.03).texture; pmrem.dispose();
    scene.add(new THREE.HemisphereLight(0xfff3e2, 0x1a1a1c, 0.35));
    const key = this.key = new THREE.DirectionalLight(0xfff0dc, 2.2); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004;
    this.rimA = new THREE.DirectionalLight(0xa9c4ff, 1.3); this.rimB = new THREE.DirectionalLight(0xffcf8f, 1.5);
    scene.add(key, key.target, this.rimA, this.rimA.target, this.rimB, this.rimB.target);
    this.FOV = 32; this.tanV = Math.tan(this.FOV * D2R / 2);
    this.camera = new THREE.PerspectiveCamera(this.FOV, 2, 0.01, 1e6);

    const M = makeMats();
    this.model = build({ ...K, M, t }, opts.params || {});
    scene.add(this.model.root);
    this.N = this.model.steps.length;
    this.s = 0; this.az = 0; this.elv = 0; this.zoom = 1; this.time = 0;
    this.cam = { tgt: V3(), d: 1 };
    this._build(); this._events();
    onLang(() => { this._texts(); this.lastStep = -1; this.request(); });
    new ResizeObserver(() => this.layout()).observe(el);
    new IntersectionObserver(es => { this.visible = es[es.length - 1].isIntersecting; if (this.visible) this.request(); }, { rootMargin: '100px' }).observe(el);
    this.visible = true;
    this.layout(); this._texts(); this.request();
  }

  /* ---------- static texts and step list ---------- */
  _build() {
    const { list } = this.$;
    this.btns = this.model.steps.map((S, i) => {
      const li = document.createElement('li'), b = document.createElement('button');
      b.type = 'button'; b.className = 'sbtn';
      b.addEventListener('click', () => { this.goTo(i); this.toggleList(false); });
      li.appendChild(b); list.appendChild(li); return b;
    });
  }
  _texts() {
    const $ = this.$, m = this.model;
    $.ttl.textContent = t(m.title || ''); $.sh.textContent = t(UI.steps); $.sl.textContent = t(UI.scale);
    $.lab.textContent = t(UI.take); $.prev.querySelector('.w').textContent = ' ' + t(UI.prev); $.next.querySelector('.w').textContent = t(UI.next);
    $.prev.setAttribute('aria-label', t(UI.prev)); $.next.setAttribute('aria-label', t(UI.next)); $.reset.textContent = t(UI.reset);
    $.slider.setAttribute('aria-label', t(UI.take));
    this.btns.forEach((b, i) => { b.innerHTML = `<span class="n">${String(i + 1).padStart(2, '0')}</span><span>${esc(t(m.steps[i].title))}</span>`; });
  }

  /* ---------- input ---------- */
  _events() {
    const $ = this.$;
    $.slider.addEventListener('input', () => { this.tween = null; this.set(+$.slider.value * (this.N - 1)); });
    $.next.addEventListener('click', () => this.next());
    $.prev.addEventListener('click', () => this.prev());
    $.reset.addEventListener('click', () => { this.az = this.elv = 0; this.zoom = 1; this.request(); });
    $.tog.addEventListener('click', () => this.toggleList(!$.steps.classList.contains('open')));
    $.slider.addEventListener('keydown', e => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); this.next(); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); this.prev(); }
    });
    // drag to turn, wheel to zoom once the stage has been clicked (so page scrolling is not hijacked)
    const cv = $.cv; let drag = null;
    cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, az: this.az, el: this.elv }; cv.setPointerCapture(e.pointerId); this.armed = true; });
    cv.addEventListener('pointermove', e => {
      if (!drag) return;
      this.az = drag.az - (e.clientX - drag.x) * 0.35; this.elv = clamp(drag.el + (e.clientY - drag.y) * 0.25, -80, 80); this.request();
    });
    const up = () => { drag = null; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('pointerleave', () => { if (!drag) this.armed = false; });
    cv.addEventListener('dblclick', () => { this.az = this.elv = 0; this.zoom = 1; this.request(); });
    cv.addEventListener('wheel', e => { if (!this.armed && !this.opts.wheel) return; e.preventDefault(); this.zoom = clamp(this.zoom * Math.exp(e.deltaY * 0.0012), 0.25, 4); this.request(); }, { passive: false });
    this.el_key = e => {
      if (this.opts.noKeys || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      const tg = e.target; if (tg && /INPUT|TEXTAREA|SELECT/.test(tg.tagName)) return;
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const r = this.el.getBoundingClientRect(); if (r.bottom < innerHeight * 0.4 || r.top > innerHeight * 0.6) return;
      e.preventDefault(); e.key === 'ArrowRight' ? this.next() : this.prev();
    };
    document.addEventListener('keydown', this.el_key);
  }
  toggleList(open) { this.$.steps.classList.toggle('open', open); this.$.tog.setAttribute('aria-expanded', String(open)); }

  /* ---------- navigation (also used by the slide deck) ---------- */
  set(s) { this.s = clamp(s, 0, this.N - 1); this.$.slider.value = this.N > 1 ? this.s / (this.N - 1) : 0; this.request(); }
  goTo(i) {
    i = clamp(i, 0, this.N - 1);
    if (RM) { this.tween = null; this.set(i); return; }
    const a = this.tween ? this.tween.b : this.s;
    this.tween = { a: this.s, b: i, t0: performance.now(), dur: clamp(Math.abs(i - a) * 1400, 450, 2600) }; this.request();
  }
  /** advance one step; returns false when already at the last step */
  next() { const cur = this.tween ? this.tween.b : this.s; const i = Math.floor(cur + 1e-3) + 1; if (i > this.N - 1) return false; this.goTo(i); return true; }
  prev() { const cur = this.tween ? this.tween.b : this.s; const i = Math.ceil(cur - 1e-3) - 1; if (i < 0) return false; this.goTo(i); return true; }
  get step() { return Math.round(this.tween ? this.tween.b : this.s); }
  setParams(p) { if (this.model.setParams) { this.model.setParams(p); this.request(); } }

  /* ---------- camera ---------- */
  _camAt(s) {
    const S = this.model.steps, i = Math.floor(clamp(s, 0, this.N - 1)), j = Math.min(i + 1, this.N - 1), f = ease(clamp(s - i, 0, 1));
    const A = S[i].cam, B = S[j].cam;
    const tgt = V3(...A.tgt).lerp(V3(...B.tgt), f);
    const d = Math.exp(lerp(Math.log(A.d), Math.log(B.d), f));
    let da = ((B.az - A.az) % 360 + 540) % 360 - 180;
    return { tgt, d, az: A.az + da * f, el: lerp(A.el, B.el, f) };
  }
  place() {
    const c = this._camAt(this.s), d = c.d * this.zoom, az = (c.az + this.az) * D2R, el = clamp(c.el + this.elv, -85, 85) * D2R;
    this.cam = { tgt: c.tgt, d };
    this.camera.position.set(c.tgt.x + d * Math.cos(el) * Math.sin(az), c.tgt.y + d * Math.sin(el), c.tgt.z + d * Math.cos(el) * Math.cos(az));
    this.camera.near = d / 200; this.camera.far = d * 400; this.camera.updateProjectionMatrix();
    this.camera.lookAt(c.tgt);
  }
  lights() {
    const q = this.camera.quaternion, half = Math.max(this.cam.d * this.tanV * Math.max(1, this.W / this.H) * 1.3, 1e-9), tg = this.cam.tgt;
    const put = (L, dir) => { L.target.position.copy(tg); L.position.copy(tg).addScaledVector(dir.clone().applyQuaternion(q).normalize(), half * 4); L.target.updateMatrixWorld(); };
    put(this.key, V3(-0.5, 0.72, 0.62)); put(this.rimA, V3(-0.85, 0.3, -0.75)); put(this.rimB, V3(0.9, 0.22, -0.6));
    const c = this.key.shadow.camera; c.left = -half; c.right = half; c.top = half; c.bottom = -half; c.near = half * 0.5; c.far = half * 9; c.updateProjectionMatrix();
    this.key.shadow.normalBias = half * 0.0012;
  }

  /* ---------- overlay labels ---------- */
  overlay() {
    const W = this.W, H = this.H, s = this.s, items = [];
    const blocks = this.blocks || [];
    for (const Lb of this.model.labels || []) {
      const k0 = Lb.k0 ?? 0, k1 = Lb.k1 ?? this.N - 1;
      const op = sstep(k0 - 0.45, k0 - 0.05, s) * (1 - sstep(k1 + 0.05, k1 + 0.45, s)); if (op < 0.03) continue;
      const p = (typeof Lb.at === 'function' ? Lb.at() : V3(...Lb.at)).project(this.camera);
      if (p.z > 1 || p.z < -1 || Math.abs(p.x) > 1.02 || Math.abs(p.y) > 1.02) continue;
      const x = (p.x + 1) / 2 * W, y = (1 - p.y) / 2 * H;
      if (blocks.some(b => x > b[0] && x < b[2] && y > b[1] && y < b[3])) continue;
      const txt = typeof Lb.text === 'function' ? Lb.text() : t(Lb.text);
      items.push({ x, y, dx: Lb.dx ?? 60, dy: Lb.dy ?? -30, txt, op, v: Lb.value });
    }
    // simple de-overlap: per side, sort by text y and push apart
    for (const side of [-1, 1]) {
      const g = items.filter(it => Math.sign(it.dx || 1) === side).map(it => (it.ty = it.y + it.dy, it)).sort((a, b) => a.ty - b.ty);
      for (let i = 1; i < g.length; i++) if (g[i].ty - g[i - 1].ty < 18) g[i].ty = g[i - 1].ty + 18;
    }
    let out = '';
    for (const it of items) {
      const tx = clamp(it.x + it.dx, 8, W - 8), ty = clamp(it.ty, 14, H - 70), anchor = it.dx < 0 ? 'end' : 'start';
      const ex = tx + (it.dx < 0 ? 4 : -4);
      out += `<g opacity="${it.op.toFixed(2)}"><circle cx="${it.x.toFixed(1)}" cy="${it.y.toFixed(1)}" r="2.2"/><line x1="${it.x.toFixed(1)}" y1="${it.y.toFixed(1)}" x2="${ex.toFixed(1)}" y2="${(ty - 4).toFixed(1)}"/>` +
        `<text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="${anchor}"${it.v ? ' class="v"' : ''}>${esc(it.txt)}</text></g>`;
    }
    this.$.ov.innerHTML = out;
  }
  measureBlocks() {
    const sr = this.el.getBoundingClientRect();
    this.blocks = [this.$.steps.querySelector('ol'), this.$.cap, this.$.tog, this.el.querySelector('.ctl')].map(e => {
      if (!e) return null; const r = e.getBoundingClientRect(); if (!r.width || !r.height) return null;
      return [r.left - sr.left - 4, r.top - sr.top - 4, r.right - sr.left + 4, r.bottom - sr.top + 4];
    }).filter(Boolean);
  }
  updateScale() {
    this.$.sb.parentNode.style.display = this.model.schematic ? 'none' : ''; if (this.model.schematic) return;
    const wpp = 2 * this.cam.d * this.tanV / this.H * (this.model.unit || 1), want = 96 * wpp, p = Math.pow(10, Math.floor(Math.log10(want)));
    let len = p; for (const k of [1, 2, 5, 10]) if (k * p <= want) len = k * p;
    this.$.sb.style.width = (len / wpp).toFixed(1) + 'px'; this.$.st.textContent = lenText(len);
  }
  updateUI() {
    const $ = this.$, N = this.N, i = Math.round(this.s), S = this.model.steps[i];
    $.pos.textContent = `${i + 1} / ${N}`;
    $.prev.disabled = this.s <= 0.001; $.next.disabled = this.s >= N - 1.001;
    if (this.model.live) {
      const lv = this.model.live(this.s, this.time) || [];
      $.live.innerHTML = lv.map(x => `<span><i>${esc(t(x.k)).replace(/_([A-Za-z0-9]+)/g, '<sub>$1</sub>')}</i>${esc(t(x.v))}</span>`).join('');
    }
    if (i === this.lastStep) return; this.lastStep = i;
    this.btns.forEach((b, j) => { if (j === i) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); b.classList.toggle('done', j < i); });
    const cb = this.btns[i], list = $.list; if (cb && list.scrollHeight > list.clientHeight) list.scrollTop = cb.offsetTop - list.clientHeight / 2 + cb.offsetHeight / 2;
    $.ck.innerHTML = `${esc(t(UI.step)(i + 1, N))} <span>·</span> ${esc(t(S.meta || '')).replace(/_([A-Za-z0-9]+)/g, '<sub>$1</sub>')}`;
    $.ch.textContent = t(S.title); $.cp.textContent = t(S.text);
    $.togN.textContent = String(i + 1).padStart(2, '0'); $.togT.textContent = t(S.title);
    $.slider.setAttribute('aria-valuetext', `${i + 1} / ${N}: ${t(S.title)}`);
    $.cv.setAttribute('aria-label', `${t(this.model.title || '')} — ${t(S.title)}. ${t(S.text)}`);
    this.measureBlocks();
  }

  /* ---------- render loop (on demand) ---------- */
  request() { if (!this.raf && !this.dead) this.raf = requestAnimationFrame(now => this.frame(now)); }
  frame(now) {
    this.raf = 0;
    if (this.tween) {
      const u = clamp((now - this.tween.t0) / this.tween.dur, 0, 1);
      this.set(lerp(this.tween.a, this.tween.b, ease(u))); if (u >= 1) this.tween = null;
    }
    if (!this.visible && !this.tween) { this.lastT = 0; return; }
    const anim = !RM && this.model.animated && this.model.animated(this.s);
    if (anim) { this.time += this.lastT ? Math.min(0.05, (now - this.lastT) / 1000) : 1 / 60; this.lastT = now; } else this.lastT = 0;
    this.model.apply(this.s, this.time);
    this.place(); this.lights();
    this.renderer.render(this.scene, this.camera);
    this.overlay(); this.updateScale(); this.updateUI();
    if (this.tween || anim) this.request();
  }
  layout() {
    const W = this.W = this.el.clientWidth, H = this.H = this.el.clientHeight; if (!W || !H) return;
    this.renderer.setSize(W, H, false); this.camera.aspect = W / H;
    // keep the model in the free area left of the step list and above the caption
    const inl = this.el.classList.contains('inl'), mobile = W < 721, x1 = mobile || inl ? W : W - (W < 981 ? 238 : 276), y1 = inl ? H : H - 62 - (mobile ? 120 : 40);
    const cx = x1 / 2, cy = (mobile && !inl ? 52 : 0) / 2 + y1 / 2; if (inl && !this._inl) { this._inl = 1; this.zoom = 1.13; }
    this.camera.setViewOffset(W, H, Math.round(W / 2 - cx), Math.round(H / 2 - cy), W, H);
    this.camera.updateProjectionMatrix(); this.measureBlocks(); this.request();
  }
  destroy() {
    this.dead = true; if (this.raf) cancelAnimationFrame(this.raf);
    document.removeEventListener('keydown', this.el_key);
    if (this.model) { this.model.dispose && this.model.dispose(); this.model.root.traverse(o => { o.geometry && o.geometry.dispose(); }); }
    if (this.renderer) { this.renderer.dispose(); this.renderer.forceContextLoss(); }
    this.el.innerHTML = ''; this.el._td = null; this.el._mounted = false;
  }
}

/** Mount the model named in el.dataset.model (file lib/models/<name>.js). */
export async function mountTeardown(el, name = el.dataset.model, opts = {}) {
  el.classList.add('td');
  el.innerHTML = `<div class="loading">${esc(t(UI.loading))}…</div>`;
  const mod = await import(new URL(`./models/${name}.js`, import.meta.url).href);
  const td = new Teardown(el, mod.default, opts);
  el._td = td; return td;
}

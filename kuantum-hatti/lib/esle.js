/* Etkileşim eşlemesi: bir ekranda oynatılan kaydırıcı, düğme, grafik imleci ve 3B model ötekinde de oynar.
 * Yalnız gerçek dokunuşlar (isTrusted) yollanır; karşıdan gelen değişiklik geri yankılanmaz. */
export class Esle {
  constructor({ slaytlar, gonder }) {
    Object.assign(this, { slaytlar, gonder, cur: 0, son: null, bek: new Map() });
    const icinde = (e, sec) => { const s = this.slaytlar[this.cur], h = e.isTrusted && s && e.target.closest && e.target.closest(sec); return h && s.contains(h) && !h.closest('.td') ? h : null; };
    document.addEventListener('input', e => { const h = icinde(e, 'input'); if (h) this.yolla('i' + this.sira(h, 'input'), { k: 'i', n: this.sira(h, 'input'), v: h.type === 'checkbox' ? +h.checked : +h.value }); }, true);
    document.addEventListener('click', e => { const h = icinde(e, 'button'); if (h) this.yolla(null, { k: 'c', n: this.sira(h, 'button') }); }, true);
    for (const ad of ['pointermove', 'pointerdown', 'pointerleave']) document.addEventListener(ad, e => {
      const h = icinde(e, 'canvas'); if (!h) return; const r = h.getBoundingClientRect(), n = this.sira(h, 'canvas');
      this.yolla('p' + n, { k: 'p', n, x: +((e.clientX - r.left) / r.width).toFixed(4), y: +((e.clientY - r.top) / r.height).toFixed(4), o: ad === 'pointerleave' ? 1 : 0 });
    }, true);
    this.iki(); setInterval(() => this.bak(), 60);
  }
  sira(h, sec) { return this.liste(sec).indexOf(h); }
  liste(sec, i = this.cur) { const s = this.slaytlar[i]; return s ? [...s.querySelectorAll(sec)].filter(x => !x.closest('.td')) : []; }
  /** aynı öğeden gelen değerlerin yalnız en yenisi, saniyede en çok 25 kez */
  yolla(ad, m) { m = { t: 'ui', s: this.cur + 1, ...m }; if (!ad) return this.gonder(m); const b = this.bek.get(ad); if (b) { b.m = m; return; } this.gonder(m); const y = {}; this.bek.set(ad, y); setTimeout(() => { this.bek.delete(ad); if (y.m) this.yolla(ad, y.m); }, 40); }
  get td() { const s = this.slaytlar[this.cur], el = s && s.querySelector('[data-model]'); return el && el._td && !el._td.dead ? el._td : null; }
  tdDurum(td) { return { b: +(td.tween ? td.tween.b : td.s).toFixed(3), a: Math.round(td.az * 10) / 10, e: Math.round(td.elv * 10) / 10, z: +td.zoom.toFixed(3) }; }
  bak() { const td = this.td; if (!td) { this.son = null; return; } const d = JSON.stringify(this.tdDurum(td)); if (this.son === null || this.sonTd !== td) { this.son = d; this.sonTd = td; return; } if (d !== this.son) { this.son = d; this.gonder({ t: 'td', s: this.cur + 1, d: JSON.parse(d) }); } }
  slaytaGit(i) { this.cur = i - 1; this.son = null; }
  tdUygula(d) { const td = this.td; if (!td) return false; const h = td.tween ? td.tween.b : td.s; if (Math.abs(h - d.b) > 1e-3) { if (Number.isInteger(d.b) && Math.abs(h - d.b) > .02) td.goTo(d.b); else { td.tween = null; td.set(d.b); } } td.az = d.a; td.elv = d.e; td.zoom = d.z; td.request(); this.son = JSON.stringify(this.tdDurum(td)); this.sonTd = td; return true; }
  /** iki parmakla yaklaştırma (3B modellerde) */
  iki() {
    const P = new Map(); let d0 = 0, z0 = 1; const el = e => e.target.closest && e.target.closest('.td canvas'), ara = () => { const [a, b] = [...P.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
    document.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch' || !el(e)) return; P.set(e.pointerId, [e.clientX, e.clientY]); if (P.size === 2 && this.td) { d0 = ara(); z0 = this.td.zoom; } }, true);
    document.addEventListener('pointermove', e => { if (!P.has(e.pointerId)) return; P.set(e.pointerId, [e.clientX, e.clientY]); if (P.size === 2 && this.td && d0) { e.stopPropagation(); this.td.zoom = Math.max(.25, Math.min(4, z0 * d0 / ara())); this.td.request(); } }, true);
    for (const a of ['pointerup', 'pointercancel']) document.addEventListener(a, e => { P.delete(e.pointerId); if (P.size < 2) d0 = 0; }, true);
  }
  al(m) {
    if (m.s !== this.cur + 1) return;
    if (m.t === 'td') return void this.tdUygula(m.d);
    if (m.t === 'tam') return this.tamUygula(m);
    if (m.k === 'i') this.deger(this.liste('input')[m.n], m.v);
    else if (m.k === 'c') { const b = this.liste('button')[m.n]; b && b.click(); }
    else if (m.k === 'p') { const c = this.liste('canvas')[m.n]; if (!c) return; const r = c.getBoundingClientRect(); c.dispatchEvent(new PointerEvent(m.o ? 'pointerleave' : 'pointermove', { bubbles: !m.o, clientX: r.left + m.x * r.width, clientY: r.top + m.y * r.height, pointerType: 'mouse' })); }
  }
  deger(h, v) { if (!h) return; if (h.type === 'checkbox') { if (h.checked !== !!v) { h.checked = !!v; h.dispatchEvent(new Event('change', { bubbles: true })); } } else if (+h.value !== v) { h.value = v; h.dispatchEvent(new Event('input', { bubbles: true })); } }
  /** yeni bağlanan ekrana o anki slaytın bütün ayarları */
  tam() { return { t: 'tam', s: this.cur + 1, i: this.liste('input').map(h => h.type === 'checkbox' ? +h.checked : +h.value), c: this.liste('button').map(b => b.getAttribute('aria-pressed') === 'true' ? 1 : 0), d: this.td ? this.tdDurum(this.td) : null }; }
  tamUygula(m, k = 0) {
    if (m.s !== this.cur + 1) return; const I = this.liste('input'), B = this.liste('button');
    if ((I.length < m.i.length || B.length < m.c.length || (m.d && !this.td)) && k < 40) return void setTimeout(() => this.tamUygula(m, k + 1), 150);
    m.c.forEach((v, n) => { if (v && B[n] && B[n].getAttribute('aria-pressed') !== 'true') B[n].click(); }); m.i.forEach((v, n) => this.deger(I[n], v)); if (m.d) this.tdUygula(m.d);
  }
}

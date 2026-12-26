// Small DOM helpers for simulations: sliders, segmented buttons, readouts, figure shells.
import { t, onLang } from './i18n.js';

/** h('div', {class: 'x', onclick: f}, child, ...) */
export function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') e.className = v; else if (k === 'html') e.innerHTML = v; else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null) e.append(c.nodeType ? c : document.createTextNode(c));
  return e;
}

/** Text node that follows the language: tx({tr, en}) */
/** düz metin → HTML; X_y alt simge olur */
export const alt = x => t(x).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])).replace(/_([A-Za-z0-9]+)/g, '<sub>$1</sub>');
export function tx(obj) { const s = document.createElement('span'); const up = () => { s.innerHTML = alt(obj); }; up(); onLang(up); return s; }

/**
 * controls(parent, defs, onChange) → state object (state[key] = value).
 * defs: { key, label: {tr,en}, min, max, step, value, fmt?: v => string, unit? }
 *    or { key, type: 'seg', label, options: [{ v, label }], value }
 *    or { key, type: 'check', label, value }
 */
export function controls(parent, defs, onChange) {
  const box = h('div', { class: 'ctrls' }), state = {}, refresh = [];
  for (const d of defs) {
    state[d.key] = d.value;
    if (d.type === 'seg') {
      const seg = h('div', { class: 'seg', role: 'group' });
      const btns = d.options.map(o => {
        const b = h('button', { type: 'button', onclick: () => { state[d.key] = o.v; sync(); onChange && onChange(state, d.key); } }, tx(o.label));
        seg.append(b); return [o.v, b];
      });
      const sync = () => btns.forEach(([v, b]) => b.setAttribute('aria-pressed', String(state[d.key] === v)));
      sync(); refresh.push(sync);
      box.append(h('div', { class: 'ctrl' }, h('span', {}, tx(d.label)), h('span'), h('div', { style: 'grid-column:1/-1' }, seg)));
    } else if (d.type === 'check') {
      const inp = h('input', { type: 'checkbox' }); inp.checked = !!d.value;
      inp.addEventListener('change', () => { state[d.key] = inp.checked; onChange && onChange(state, d.key); });
      box.append(h('label', { class: 'ctrl', style: 'grid-template-columns:auto 1fr;cursor:pointer' }, inp, tx(d.label)));
      refresh.push(() => { inp.checked = !!state[d.key]; });
    } else {
      const inp = h('input', { type: 'range', min: d.min, max: d.max, step: d.step ?? (d.max - d.min) / 200, value: d.value });
      const out = h('output');
      const show = () => { out.textContent = (d.fmt ? d.fmt(state[d.key]) : String(state[d.key])) + (d.unit ? ' ' + t(d.unit) : ''); };
      inp.addEventListener('input', () => { state[d.key] = +inp.value; show(); onChange && onChange(state, d.key); });
      const lab = h('label', { class: 'ctrl' }, h('span', {}, tx(d.label)), out, inp);
      box.append(lab); show(); onLang(show);
      refresh.push(() => { inp.value = state[d.key]; show(); });
    }
  }
  parent.append(box);
  /** set values programmatically (e.g. presets) */
  state.$set = (obj, fire = true) => { Object.assign(state, obj); refresh.forEach(f => f()); if (fire && onChange) onChange(state, null); };
  Object.defineProperty(state, '$set', { enumerable: false });
  return state;
}

/** readout(parent) → { set([{ k: {tr,en}, v: string, hi?: bool }]) } */
export function readout(parent) {
  const box = h('div', { class: 'readout' }); parent.append(box); let last = [];
  // on a slide at most six values fit at projector size: keep the highlighted ones, fill up in order
  const pick = items => {
    if (!box.closest('.slide') || items.length <= 6) return items;
    const keep = new Set(items.filter(r => r.hi).slice(0, 6));
    for (const r of items) { if (keep.size >= 6) break; keep.add(r); }
    return items.filter(r => keep.has(r));
  };
  const draw = () => { box.innerHTML = ''; for (const r of pick(last)) box.append(h('div', { class: r.hi ? 'hi' : '' }, h('span', { html: alt(r.k) }), h('b', {}, t(r.v)))); };
  onLang(draw);
  return { set(items) { last = items; draw(); }, el: box };
}

/** figure shell: returns { fig, box, cap, canvas(cls) } */
export function figure(parent, caption) {
  const box = h('div', { class: 'figbox' }), cap = h('figcaption');
  const fig = h('figure', { class: 'fig' }, box, cap);
  if (caption) { const up = () => { cap.innerHTML = t(caption); }; up(); onLang(up); }
  parent.append(fig);
  return { fig, box, cap, canvas: (cls = '') => { const c = h('canvas', { class: 'plot ' + cls }); box.append(c); return c; } };
}

/** Run f at most once per animation frame. */
export function throttle(f) { let q = false, args; return (...a) => { args = a; if (q) return; q = true; requestAnimationFrame(() => { q = false; f(...args); }); }; }

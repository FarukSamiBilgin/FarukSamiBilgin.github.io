// Sunum sayfası: üst çubuk, KaTeX, 3B modellerin ([data-model]) ve benzetimlerin ([data-sim]) yüklenmesi.
import { bus } from './bus.js';
export const ROOT = new URL('../', import.meta.url).href;

function topBar() {
  const bar = document.createElement('div'); bar.className = 'top';
  bar.innerHTML = '<a href="#1" class="home">Josephson’dan Josephson’a kuantum hattı</a>';
  document.body.prepend(bar);
}
function katex() {
  const go = () => window.renderMathInElement && window.renderMathInElement(document.body, { delimiters: [{ left: '$$', right: '$$', display: true }, { left: '\\(', right: '\\)', display: false }], throwOnError: false });
  if (window.renderMathInElement) go(); else window.addEventListener('load', go);
}
export async function mountModel(el, opts = {}) {
  if (el._mounted) return el._td; el._mounted = true;
  const { mountTeardown } = await import('./teardown.js');
  const td = await mountTeardown(el, el.dataset.model, opts);
  if (el.dataset.listen) for (const ev of el.dataset.listen.split(/\s+/)) bus.on(ev, p => td.setParams(p));
  if (el.dataset.step) td.set(+el.dataset.step);
  return td;
}
export async function mountSim(el, opts = {}) {
  if (el._mounted) return el._sim; el._mounted = true;
  const [dosya, ad] = el.dataset.sim.split(':');          // "mikro:s11" → lib/sims/mikro.js içindeki s11(el)
  try { const mod = await import(new URL(`./sims/${dosya}.js`, import.meta.url).href); el._sim = mod[ad](el, { ...el.dataset, ...opts }) || {}; }
  catch (e) { console.error(e); el.textContent = `[${el.dataset.sim}: ${e.message}]`; }
  return el._sim;
}
topBar(); katex();

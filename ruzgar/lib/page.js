// Page bootstrap for every page: top bar with language switch, chapter pager, KaTeX,
// lazy mounting of 3-D teardowns ([data-model]) and simulations ([data-sim]).
//   <div data-model="hawt"></div>               → lib/models/hawt.js
//   <div data-model="pmsg-radial" data-listen="pmsg-params"></div>   (model.setParams on bus events)
//   <div data-sim="bem"></div>                   → lib/sims/bem.js, mount(el, el.dataset)
import { t, lang, setLang, onLang } from './i18n.js';
import { bus } from './bus.js';

export const ROOT = new URL('../', import.meta.url).href;
export const CHAPTERS = [
  { slug: 'kaynak', tr: 'Rüzgâr kaynağı', en: 'The wind resource', ds: { tr: 'Weibull dağılımı, rüzgâr gülü, yükseklik profili, güç ve enerji yoğunluğu', en: 'Weibull distribution, wind rose, shear profile, power and energy density' } },
  { slug: 'aerodinamik', tr: 'Aerodinamik: iki rotor', en: 'Aerodynamics: two rotors', ds: { tr: 'Betz sınırı, yatay eksen için BEM, dikey eksen için DMST', en: 'Betz limit, BEM for the horizontal axis, DMST for the vertical axis' } },
  { slug: 'turbin', tr: 'İki türbin: tasarım ve sökme', en: 'Two turbines: design and teardown', ds: { tr: '3 MW yatay eksen ve 50 kW dikey eksen; güç eğrisi, yıllık enerji, kanat', en: '3 MW horizontal and 50 kW vertical axis; power curve, annual energy, the blade' } },
  { slug: 'generator', tr: 'Kalıcı mıknatıslı senkron generatör', en: 'The permanent-magnet synchronous generator', ds: { tr: 'Boyutlandırma, sargı, manyetik alan, kayıplar, dq modeli; radyal ve eksenel akı', en: 'Sizing, winding, magnetic field, losses, dq model; radial and axial flux' } },
  { slug: 'donusturucu', tr: 'Güç elektroniği ve kontrol', en: 'Power electronics and control', ds: { tr: 'Sırt sırta dönüştürücü, MPPT, FOC, şebeke tarafı kontrolü, SVPWM, arıza sırasında sürme', en: 'Back-to-back converter, MPPT, FOC, grid-side control, SVPWM, fault ride-through' } },
  { slug: 'reaktif', tr: 'Reaktif güç: kompanzasyon ve kontrol', en: 'Reactive power: compensation and control', ds: { tr: 'Fazörler, gerilim, P–Q yeteneği, kondansatör, SVC, STATCOM, trafo, kontrol modları', en: 'Phasors, voltage, P–Q capability, capacitors, SVC, STATCOM, transformer, control modes' } },
  { slug: 'santral', tr: 'Rüzgâr santrali', en: 'The wind power plant', ds: { tr: 'Yerleşim, iz kayıpları, toplama şebekesi, santralin reaktif güç dengesi', en: 'Layout, wake losses, collector system, the plant reactive-power balance' } },
  { slug: 'sonuc', tr: 'Sonuç ve karşılaştırma', en: 'Conclusions and comparison', ds: { tr: 'Yatay–dikey, radyal–eksenel, KMSG–DFIG; varsayımlar ve sınırlar', en: 'Horizontal vs vertical, radial vs axial, PMSG vs DFIG; assumptions and limits' } }
];
const NAV = { design: { tr: 'Tasarım', en: 'Design' }, deck: { tr: 'Sunum', en: 'Slides' }, home: { tr: 'Kalıcı mıknatıslı rüzgâr santrali', en: 'Permanent-magnet wind power plant' },
  prev: { tr: 'Önceki bölüm', en: 'Previous chapter' }, next: { tr: 'Sonraki bölüm', en: 'Next chapter' }, contents: { tr: 'İçindekiler', en: 'Contents' } };

function topBar() {
  if (document.body.dataset.notop != null) return;
  const bar = document.createElement('div'); bar.className = 'top';
  const page = document.body.dataset.page || '';
  bar.innerHTML = `<a href="${ROOT}" class="home"></a><div class="nav"><a class="opt d" href="${ROOT}tasarim/"></a><a class="opt s" href="${ROOT}sunum/"></a>
    <span class="lang" role="group" aria-label="Language"><button type="button" data-l="tr">TR</button><button type="button" data-l="en">EN</button></span></div>`;
  document.body.prepend(bar);
  const up = () => {
    bar.querySelector('.home').textContent = t(NAV.home);
    bar.querySelector('.d').textContent = t(NAV.design); bar.querySelector('.s').textContent = t(NAV.deck);
    bar.querySelector('.d').classList.toggle('on', page === 'tasarim'); bar.querySelector('.s').classList.toggle('on', page === 'sunum');
    bar.querySelectorAll('.lang button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.l === lang())));
  };
  bar.querySelectorAll('.lang button').forEach(b => b.addEventListener('click', () => setLang(b.dataset.l)));
  up(); onLang(up);
}

function pager() {
  const slot = document.querySelector('[data-pager]'); if (!slot) return;
  const i = CHAPTERS.findIndex(c => c.slug === document.body.dataset.chapter);
  const prev = CHAPTERS[i - 1], next = CHAPTERS[i + 1];
  const link = (c, k, n) => c ? `<a href="${ROOT}tasarim/${c.slug}/"><span class="k">${t(k)}</span>${n}. ${t(c)}</a>` : `<a href="${ROOT}tasarim/"><span class="k">${t(NAV.contents)}</span>${t(NAV.design)}</a>`;
  const draw = () => { slot.className = 'pager'; slot.innerHTML = link(prev, NAV.prev, i - 1) + `<span style="text-align:right">${link(next, NAV.next, i + 1)}</span>`; };
  draw(); onLang(draw);
}

function chapterList() {
  const slot = document.querySelector('[data-chapters]'); if (!slot) return;
  const draw = () => {
    slot.className = 'chapters';
    slot.innerHTML = CHAPTERS.map((c, i) => `<li><a href="${ROOT}tasarim/${c.slug}/"><span class="num">${i}</span><span class="tt">${t(c)}</span><span class="ds">${t(c.ds)}</span></a></li>`).join('');
  };
  draw(); onLang(draw);
}

function katex() {
  const go = () => { if (window.renderMathInElement) window.renderMathInElement(document.body, { delimiters: [{ left: '$$', right: '$$', display: true }, { left: '\\(', right: '\\)', display: false }], throwOnError: false }); };
  if (window.renderMathInElement) go(); else window.addEventListener('load', go);
}

export async function mountModel(el, opts = {}) {
  if (el._mounted) return el._td; el._mounted = true;
  const { mountTeardown } = await import('./teardown.js');
  const td = await mountTeardown(el, el.dataset.model, { wheel: el.dataset.wheel != null, ...opts });
  if (el.dataset.listen) for (const ev of el.dataset.listen.split(/\s+/)) bus.on(ev, p => td.setParams({ [ev]: p, ...p }));
  if (el.dataset.step) td.set(+el.dataset.step);
  return td;
}
export async function mountSim(el, opts = {}) {
  if (el._mounted) return el._sim; el._mounted = true;
  try {
    const mod = await import(new URL(`./sims/${el.dataset.sim}.js`, import.meta.url).href);
    el._sim = mod.mount(el, { ...el.dataset, ...opts }) || {};
  } catch (e) { console.error(e); el.textContent = `[${el.dataset.sim}: ${e.message}]`; }
  return el._sim;
}

function lazy() {
  if (document.body.dataset.page === 'sunum') return;      // the deck mounts per slide
  const io = new IntersectionObserver(es => {
    for (const e of es) if (e.isIntersecting) { io.unobserve(e.target); e.target.dataset.model ? mountModel(e.target) : mountSim(e.target); }
  }, { rootMargin: '900px 0px' });
  document.querySelectorAll('[data-model],[data-sim]').forEach(el => io.observe(el));
}

topBar(); pager(); chapterList(); katex(); lazy();

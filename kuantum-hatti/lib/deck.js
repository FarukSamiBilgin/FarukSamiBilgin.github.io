// Slide deck: one <section class="slide"> per screen.
// Keys: → / Space / PageDown next (a 3-D slide with data-steps first walks through its teardown steps),
// ← / PageUp previous, Home / End, F full screen, N notes, P presenter window, O overview, T timer, B black screen,
// number + Enter jumps to that slide. The address keeps the slide (#3) so a reload stays put.
import { t, lang, setLang, onLang } from './i18n.js';
import { mountModel, mountSim } from './page.js';
import { Cizim } from './cizim.js';
import { Esle } from './esle.js';

const slides = [...document.querySelectorAll('.slide')];
const N = slides.length;
/** ana sunumun slayt sayısı: data-ayirici'den sonrakiler ek slaytlardır, sayaca ve süreye girmez */
const AY = slides.findIndex(s => s.dataset.ayirici != null), ANA = AY < 0 ? N : AY;
const etiket = i => i < ANA ? `${i + 1} / ${ANA}` : i === AY ? 'Ekler' : `Ek · ${i + 1}`;
const chan = 'BroadcastChannel' in window ? new BroadcastChannel('kh-deck') : null;
const PRESENTER = new URLSearchParams(location.search).has('presenter');
/** inside a fixed 16:9 frame (index.html scales a 1600×900 iframe): the frame page owns full screen, arrows and the address bar */
const FRAMED = (() => { try { return window.parent !== window && !!window.parent.document; } catch (e) { return false; } })();
if (FRAMED) document.documentElement.classList.add('framed');
let cur = -1, typed = '', t0 = null, cizim = null, esle = null;
/** tabletteki kopya: kumanda.html içinde açılır, sunumu bilgisayar yönetir */
const TABLET = new URLSearchParams(location.search).has('tablet');
if (TABLET) document.documentElement.classList.add('tablet');
const yay = m => { if (FRAMED) parent.postMessage({ deck: 'yay', m }, location.origin); };

const title = s => { const h = s.querySelector(`h1 [lang="${lang()}"], h2 [lang="${lang()}"]`) || s.querySelector('h1, h2'); return h ? h.textContent.trim() : ''; };
const notesOf = s => { const n = s.querySelector(`.notes[lang="${lang()}"]`) || s.querySelector('.notes'); return n ? n.innerHTML : ''; };
const budget = slides.map(s => +(s.dataset.time || 60));
const total = budget.slice(0, ANA).reduce((a, b) => a + b, 0);

function chrome() {
  const add = (cls, html = '') => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; document.body.append(d); return d; };
  const C = {
    bar: add('dk-bar'), num: add('dk-num'), timer: add('dk-timer'), notes: add('dk-notes'), over: add('dk-over', '<ol></ol>'), black: add('dk-black'),
    help: add('dk-help')
  };
  const helpTxt = { tr: '→ ileri · ← geri · F tam ekran · N notlar · P sunucu penceresi · O genel bakış · D fareyle çiz · W tahta', en: '→ next · ← back · F full screen · N notes · P presenter window · O overview' };
  const up = () => { C.help.textContent = t(helpTxt); };
  up(); onLang(up);
  setTimeout(() => C.help.style.opacity = 0, 9000);
  return C;
}
const C = PRESENTER ? null : chrome();

/** WebGL contexts are limited: keep 3-D models mounted only on this slide and its neighbours. */
async function mountAround(i) {
  slides.forEach((s, j) => {
    if (Math.abs(j - i) > 1) s.querySelectorAll('[data-model]').forEach(el => { if (el._td) el._td.destroy(); });
  });
  for (const j of [i, i + 1, i - 1]) {
    const s = slides[j]; if (!s) continue;
    for (const el of s.querySelectorAll('[data-model]')) if (!el._td && !el._mounting) {
      el._mounting = true;
      mountModel(el, { noKeys: true, wheel: true }).then(td => { el._mounting = false; if (td && el.dataset.step) td.set(+el.dataset.step); });
    }
    for (const el of s.querySelectorAll('[data-sim]')) mountSim(el, { compact: el.dataset.compact ?? 'true' });
  }
}

function show(i, from) {
  i = Math.max(0, Math.min(N - 1, i)); if (i === cur) return;
  if (t0 === null && i > 0) t0 = Date.now();
  slides.forEach((s, j) => s.classList.toggle('cur', j === i));
  cur = i;
  document.documentElement.classList.toggle('dark', slides[i].classList.contains('full') || slides[i].classList.contains('section'));
  document.documentElement.classList.toggle('td3d', slides[i].classList.contains('full'));
  if (location.hash !== '#' + (i + 1)) history.replaceState(null, '', '#' + (i + 1));
  if (FRAMED) parent.postMessage({ deck: 'slide', i: i + 1, n: N, ad: etiket(i) }, location.origin);
  mountAround(i);
  if (cizim) { cizim.slaytaGit(i + 1); esle.slaytaGit(i + 1); }
  if (C) {
    C.bar.style.width = (ANA > 1 ? Math.min(1, i / (ANA - 1)) * 100 : 100) + '%';
    C.num.textContent = etiket(i);
    C.notes.innerHTML = `<div class="k">${t({ tr: 'Sunucu notu', en: 'Speaker notes' })} · ${budget[i]} s</div>` + notesOf(slides[i]); C.notes.scrollTop = 0;
    C.over.querySelectorAll('button').forEach((b, j) => b.classList.toggle('cur', j === i));
  }
  if (chan && from !== 'remote') chan.postMessage({ i, lang: lang() });
  // let 3-D stages and plots re-measure after display:none → grid
  requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
  // simulations mount asynchronously: fit the slide a few times while they settle
  [60, 400, 1200, 2500].forEach(ms => setTimeout(() => { if (cur === i) fit(slides[i]); }, ms));
}
/** Shrink a slide's columns (CSS zoom) until they fit the screen; 3-D slides fill the screen anyway. */
function fit(s) {
  if (!s || s.classList.contains('full') || innerWidth < 821) return;
  const cs = getComputedStyle(s), avail = s.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  for (const col of s.children) {
    if (col.tagName === 'ASIDE') continue;
    col.style.zoom = '';
    // plots stacked in rows share the height (deck.css reads --np)
    const tops = new Set([...col.querySelectorAll('canvas.plot')].filter(c => c.offsetParent).map(c => Math.round(c.getBoundingClientRect().top / 20)));
    col.style.setProperty('--np', Math.max(1, tops.size));
    let z = 1;
    for (let k = 0; k < 4; k++) {          // vh-sized plots do not shrink linearly with zoom: iterate on the measured height
      const h = Math.max(col.scrollHeight * z, col.getBoundingClientRect().height);
      if (h <= avail + 2) break;
      z = Math.max(0.8, z * avail / h); col.style.zoom = z.toFixed(3);   // below 0.8 the slide has too much on it: cut, do not shrink
    }
  }
}
let fitT = 0;
window.addEventListener('resize', () => { clearTimeout(fitT); fitT = setTimeout(() => fit(slides[cur]), 150); });
document.addEventListener('input', () => { clearTimeout(fitT); fitT = setTimeout(() => fit(slides[cur]), 300); });
const tdOf = s => { const el = s && s.dataset.steps != null && s.querySelector('[data-model]'); return el && el._td; };
function next() { const td = tdOf(slides[cur]); if (td && td.next()) return; show(cur + 1); }
function prev() { const td = tdOf(slides[cur]); if (td && td.step > 0 && td.prev()) return; show(cur - 1); }

function overview() {
  const ol = C.over.querySelector('ol');
  ol.innerHTML = '';
  slides.forEach((s, j) => {
    const li = document.createElement('li'), b = document.createElement('button');
    b.innerHTML = `<span class="n">${String(j + 1).padStart(2, '0')}</span>${title(s)}`;
    b.addEventListener('click', () => { C.over.classList.remove('on'); show(j); });
    li.append(b); ol.append(li);
  });
  C.over.querySelectorAll('button').forEach((b, j) => b.classList.toggle('cur', j === cur));
}

function keys(e) {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  const tg = e.target; if (tg && /INPUT|TEXTAREA|SELECT/.test(tg.tagName) && tg.type !== 'range') return;
  if (tg && tg.type === 'range' && /Arrow/.test(e.key)) return;   // sliders keep their arrows
  const k = e.key;
  if (/^[0-9]$/.test(k)) { typed += k; return; }
  if (k === 'Enter' && typed) { show(+typed - 1); typed = ''; return; }
  typed = '';
  if (k === 'ArrowRight' || k === 'PageDown' || k === ' ' || k === 'ArrowDown') { e.preventDefault(); next(); }
  else if (k === 'ArrowLeft' || k === 'PageUp' || k === 'ArrowUp') { e.preventDefault(); prev(); }
  else if (k === 'Home') show(0); else if (k === 'End') show(N - 1);
  else if ((k === 'f' || k === 'F') && FRAMED) parent.postMessage({ deck: 'fs' }, location.origin);
  else if ((k === 'q' || k === 'Q') && FRAMED) parent.postMessage({ deck: 'remote' }, location.origin);
  else if (k === 'f' || k === 'F') { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => { }); }
  else if (k === 'n' || k === 'N') C.notes.classList.toggle('on');
  else if (k === 'o' || k === 'O') { overview(); C.over.classList.toggle('on'); }
  else if (k === 't' || k === 'T') { C.timer.classList.toggle('on'); }
  else if (k === 'b' || k === 'B' || k === '.') C.black.classList.toggle('on');
  else if (k === 'd' || k === 'D') { cizim.arac.fare = !cizim.arac.fare; document.documentElement.classList.toggle('cizer', cizim.arac.fare); }
  else if (k === 'w' || k === 'W') cizim.tahtaAc(cizim.tahta ? 0 : cizim.tahtaN);
  else if (k === 'z' || k === 'Z') cizim.geri();
  else if (k === 'p' || k === 'P') window.open(location.pathname + '?presenter&lang=' + lang() + '#' + (cur + 1), 'kh-presenter', 'width=900,height=700');
  else if (k === 'Escape') { C.over.classList.remove('on'); C.notes.classList.remove('on'); C.black.classList.remove('on'); }
}

function fmtT(s) { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
function planned(i) { return budget.slice(0, i).reduce((a, b) => a + b, 0); }

if (PRESENTER) {
  // presenter view: notes, next slide, clock and pace; drives the audience window through the channel
  document.body.className = 'presenter'; document.querySelector('.slides').style.display = 'none';
  const P = document.createElement('div'); document.body.append(P);
  let i = Math.max(0, (parseInt(location.hash.slice(1)) || 1) - 1), start = null;
  const draw = () => {
    const el = start ? (Date.now() - start) / 1000 : 0, plan = planned(i);
    P.innerHTML = `<div class="pt"><div><div class="now">${t({ tr: 'Slayt', en: 'Slide' })} ${etiket(i)}</div><h3>${title(slides[i])}</h3></div>
      <div style="text-align:right"><div class="clock">${fmtT(el)}</div><div class="pace">${t({ tr: 'plan', en: 'plan' })} ${fmtT(plan)} · ${t({ tr: 'toplam', en: 'total' })} ${fmtT(total)} · ${el - plan > 30 ? t({ tr: 'geride', en: 'behind' }) : el - plan < -30 ? t({ tr: 'önde', en: 'ahead' }) : t({ tr: 'zamanında', en: 'on time' })}</div></div></div>
      <div>${notesOf(slides[i]) || '—'}</div>
      <div class="nx">${t({ tr: 'Sonraki', en: 'Next' })}: <b>${slides[i + 1] ? title(slides[i + 1]) : '—'}</b></div>
      <div class="btns"><button data-a="p">←</button><button data-a="n">→</button><button data-a="s">${t({ tr: 'Saati başlat', en: 'Start clock' })}</button></div>`;
    P.querySelectorAll('button').forEach(b => b.onclick = () => {
      if (b.dataset.a === 's') start = Date.now();
      else chan && chan.postMessage({ cmd: b.dataset.a });
    });
  };
  chan && (chan.onmessage = e => { if (e.data.i != null) { if (e.data.i !== i) scrollTo(0, 0); i = e.data.i; if (!start) start = Date.now(); if (e.data.lang) setLang(e.data.lang); draw(); } });
  document.addEventListener('keydown', e => { if (e.key === 'ArrowRight' || e.key === ' ') chan.postMessage({ cmd: 'n' }); if (e.key === 'ArrowLeft') chan.postMessage({ cmd: 'p' }); });
  setInterval(draw, 1000); draw(); onLang(draw);
} else {
  document.documentElement.classList.add('deck');
  document.addEventListener('keydown', keys);
  window.addEventListener('hashchange', () => show((parseInt(location.hash.slice(1)) || 1) - 1));
  chan && (chan.onmessage = e => { if (e.data.cmd === 'n') next(); else if (e.data.cmd === 'p') prev(); });
  setInterval(() => { if (C.timer.classList.contains('on')) C.timer.textContent = t0 ? `${fmtT((Date.now() - t0) / 1000)} / ${fmtT(total)}` : fmtT(0); }, 1000);
  // on-screen arrows and swipe: phones and tablets have no arrow keys
  const nav = document.createElement('div'); nav.className = 'dk-nav';
  nav.innerHTML = '<button type="button" aria-label="Önceki slayt">‹</button><button type="button" aria-label="Sonraki slayt">›</button>';
  document.body.append(nav);
  const [bp, bn] = nav.querySelectorAll('button'); bp.onclick = () => prev(); bn.onclick = () => next();
  let tx0 = null, ty0 = 0;
  const noSwipe = el => el.closest('input, canvas, .td, .seg, .ctrls, svg, .dk-over');
  document.addEventListener('touchstart', e => { if (e.touches.length !== 1 || noSwipe(e.target)) { tx0 = null; return; } tx0 = e.touches[0].clientX; ty0 = e.touches[0].clientY; }, { passive: true });
  document.addEventListener('touchend', e => {
    if (tx0 === null) return; const dx = e.changedTouches[0].clientX - tx0, dy = e.changedTouches[0].clientY - ty0; tx0 = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > 1.5 * Math.abs(dy)) dx < 0 ? next() : prev();
  }, { passive: true });
  // click on the slide margin advances (not on controls or 3-D stages)
  document.querySelector('.slides').addEventListener('click', e => {
    if (e.target.closest('button, a, input, canvas, label, .td, .fig, summary, details')) return;
    if (e.clientX > innerWidth * 0.85) next(); else if (e.clientX < innerWidth * 0.1) prev();
  });
  onLang(() => { if (C.notes) show(cur, 'lang'); const c = cur; cur = -1; show(c); });
  cizim = new Cizim({ gonder: yay, degisti: () => { if (FRAMED) parent.postMessage({ deck: 'cizim' }, location.origin); } }); esle = new Esle({ slaytlar: slides, gonder: yay });
  show((parseInt(location.hash.slice(1)) || 1) - 1);
  if (FRAMED) document.querySelectorAll('.top a').forEach(a => { if (!a.getAttribute('href').startsWith('#')) a.target = '_top'; });
  window.deck = { get i() { return cur + 1; }, ad: i => etiket(i - 1), cizim, esle, al: m => m.t === 'cz' ? cizim.al(m) : esle.al(m), next, prev, show: i => show(i - 1), key: k => keys({ key: k, target: document.body, preventDefault() { } }) };
}

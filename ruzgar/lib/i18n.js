// Two languages, one switch. HTML text carries lang="tr" / lang="en" (CSS hides the inactive one);
// JS strings are objects {tr, en} passed through t().
const KEY = 'pmsg-lang';
const subs = new Set();
let cur = 'tr';

function initial() {
  try {
    const q = new URLSearchParams(location.search).get('lang');
    if (q === 'tr' || q === 'en') return q;
    const s = localStorage.getItem(KEY);
    if (s === 'tr' || s === 'en') return s;
  } catch (e) { /* node or blocked storage */ }
  return 'tr';
}
if (typeof document !== 'undefined') {
  cur = initial();
  document.documentElement.dataset.lang = cur;
  document.documentElement.lang = cur;
}

export const lang = () => cur;

export function setLang(l) {
  if (l !== 'tr' && l !== 'en' || l === cur) return;
  cur = l;
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.lang = l;
    document.documentElement.lang = l;
    try { localStorage.setItem(KEY, l); } catch (e) { }
    const u = new URL(location.href); u.searchParams.set('lang', l); history.replaceState(null, '', u);
  }
  subs.forEach(f => { try { f(l); } catch (e) { console.error(e); } });
}

/** Subscribe to language changes; returns an unsubscribe function. */
export function onLang(f) { subs.add(f); return () => subs.delete(f); }

/** Translate: a plain string passes through; {tr, en} picks the active language; a function is called. */
export function t(x) {
  if (x == null) return '';
  if (typeof x === 'function') return t(x());
  if (typeof x === 'object') return x[cur] ?? x.tr ?? x.en ?? '';
  return String(x);
}

/** Number formatting with the decimal separator of the active language. */
export function num(v, digits = 2) {
  if (!isFinite(v)) return '–';
  return v.toLocaleString(cur === 'tr' ? 'tr-TR' : 'en-GB', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
/** Significant-figure formatting (e.g. 3 → 1,23 / 12,3 / 123). */
export function sig(v, s = 3) {
  if (!isFinite(v)) return '–';
  if (v === 0) return '0';
  const d = Math.max(0, s - 1 - Math.floor(Math.log10(Math.abs(v))));
  return num(v, Math.min(d, 6));
}

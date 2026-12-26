// Devre şekilleri: LC, bağlı LC'ler, bir ucun GDD devresi ve matrisi, uçtan uca çözüm, verim, adımlama yöntemleri.
import { Plot } from '../plot.js';
import { controls, readout, h } from '../ui.js';
import { sahne, dongu, yazi, cizgi, egri, ok, daire, bobin, kond, direnc, eklem, toprak, f, clamp, KAT, KATAD, FG, MU, FA, LN, GR, RED, BLUE, GOLD, GREEN, MOR, TAU } from '../ciz.js';
import { O, hat, verim } from '../fizik.js';

/** akım noktaları: kapalı yol boyunca kayan toplar */
function akis(c, P, faz, n, col) { const L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const T = L[L.length - 1]; for (let k = 0; k < n; k++) { const s = (((k / n + faz) % 1) + 1) % 1 * T; let i = 1; while (L[i] < s) i++; const u = (s - L[i - 1]) / (L[i] - L[i - 1]); daire(c, P[i - 1][0] + u * (P[i][0] - P[i - 1][0]), P[i - 1][1] + u * (P[i][1] - P[i - 1][1]), 3, col); } }

export function lc(el) {
  const st = controls(el, [{ key: 'L', label: 'Bobin L', min: 0.5, max: 6, step: 0.05, value: 2.55, unit: 'nH', fmt: v => f(v) }, { key: 'C', label: 'Kondansatör C', min: 20, max: 300, step: 1, value: 99, unit: 'fF', fmt: v => f(v, 0) }, { key: 'k', label: 'Kayıp κ', min: 0, max: 0.12, step: 0.005, value: 0, unit: '·ω', fmt: v => f(v, 3) }], () => { ph = 0; T0 = 0; });
  let ph = 0, T0 = 0, kay = 0; const iz = [];
  const S = sahne(el, '', (c, W, H) => {
    const w0 = 1 / Math.sqrt(st.L * st.C / 252), A = Math.exp(-st.k * ph / 2), q = A * Math.cos(ph), i = -A * Math.sin(ph), x1 = W * .1, x2 = W * .36, y0 = H * .16, y1 = H * .62;
    cizgi(c, [[x1, y0], [x2, y0]], FG, 2.2); cizgi(c, [[x1, y1], [x2, y1]], FG, 2.2); bobin(c, x1, y0, y1, BLUE, 6, 2.6); const m = kond(c, x2, y0, y1, RED, 26, 2.6, 18);
    for (let k = 0; k < 7; k++) { const x = x2 - 21 + 7 * k; if (Math.abs(q) * 7 > (k * 3 % 7)) { yazi(c, q > 0 ? '+' : '−', x, m - 17, { col: RED, al: 'center', boy: 13, w: 700 }); yazi(c, q > 0 ? '−' : '+', x, m + 17, { col: BLUE, al: 'center', boy: 13, w: 700 }); } }
    kay += i * 0.0035; akis(c, [[x2, m - 12], [x2, y0], [x1, y0]], kay, 5, GOLD); akis(c, [[x1, y1], [x2, y1], [x2, m + 12]], kay, 5, GOLD);
    for (let k = -1; k <= 1; k++) if (Math.abs(i) > .06) ok(c, x1 - 4 + 7 * k, (y0 + y1) / 2 + 34 * i, x1 - 4 + 7 * k, (y0 + y1) / 2 - 34 * i, BLUE, 1.8, 7);
    yazi(c, 'L', x1 - 26, (y0 + y1) / 2, { al: 'right', boy: 15 }); yazi(c, 'C', x2 + 36, m, { boy: 15 }); 
    const eb = (yy, v, s, col) => { yazi(c, s, x1 - 22, yy, { col: MU, boy: 11.5 }); c.fillStyle = GR; c.fillRect(x1 + 92, yy - 5, x2 - x1 - 66, 10); c.fillStyle = col; c.fillRect(x1 + 92, yy - 5, (x2 - x1 - 66) * v, 10); }; eb(H * .78, q * q, 'elektrik enerjisi', RED); eb(H * .88, i * i, 'manyetik enerji', BLUE);
    // faz düzlemi
    const cx = W * .73, cy = H * .43, R = Math.min(W * .2, H * .34); cizgi(c, [[cx - R * 1.2, cy], [cx + R * 1.2, cy]], LN, 1); cizgi(c, [[cx, cy - R * 1.2], [cx, cy + R * 1.2]], LN, 1); yazi(c, 'φ (akı)', cx + R * 1.22, cy - 11, { al: 'right', col: BLUE }); yazi(c, 'q (yük)', cx + 8, cy - R * 1.18, { col: RED });
    iz.push([q, -i]); if (iz.length > 700) iz.shift(); cizgi(c, iz.map(p => [cx + R * p[1], cy - R * p[0]]), '#c9b28a', 1.4); const px = cx - R * i, py = cy - R * q; cizgi(c, [[px, py], [px, cy]], RED, 1.2, [4, 4]); cizgi(c, [[px, py], [cx, py]], BLUE, 1.2, [4, 4]); ok(c, cx, cy, px, py, FG, 2.6, 11); yazi(c, 'a', px + 10, py - 10, { boy: 17, w: 600 });
    yazi(c, 'İki gerçel büyüklük, tek dönen ok', cx, H * .93, { al: 'center', col: MU, boy: 12 });
  });
  const ro = readout(el); let son = 0;
  dongu(el, (T, dt) => { const w0 = 1 / Math.sqrt(st.L * st.C / 252.5); ph += dt * 1.9 * w0; if (st.k && Math.exp(-st.k * ph / 2) < .03) { ph = 0; iz.length = 0; } S.redraw(); if (T - son > .25) { son = T; const w = 1 / Math.sqrt(st.L * 1e-9 * st.C * 1e-15); ro.set([{ k: 'frekans', v: f(w / TAU / 1e9) + ' GHz', hi: true }, { k: 'empedans √(L/C)', v: f(Math.sqrt(st.L * 1e-9 / (st.C * 1e-15)), 0) + ' Ω' }, { k: 'kalite Q', v: st.k ? f(1 / st.k, 0) : '∞' }]); } });
}

export function merdiven(el) {
  const st = controls(el, [{ key: 'n', label: 'Basamak n', min: 0, max: 5, step: 1, value: 1, fmt: v => f(v, 0) }]);
  const HR = (n, x) => { let a = 1, b = 2 * x; if (!n) return 1; for (let k = 1; k < n; k++) [a, b] = [b, 2 * x * b - 2 * k * a]; return b; }, FK = [1, 1, 2, 6, 24, 120], psi = (n, x) => HR(n, x) * Math.exp(-x * x / 2) / Math.sqrt(2 ** n * FK[n] * Math.sqrt(Math.PI));
  let nn = 1, an = null;
  const S = sahne(el, '', (c, W, H) => {
    const cx = W * .4, X = x => cx + x * W * .078, y0 = H * .93, Y = e => y0 - e * H * .15; egri(c, x => [X(x), Y(x * x / 2)], -3.42, 3.42, 80, LN, 2.4);
    for (let n = 0; n < 6; n++) { const s = Math.sqrt(2 * n + 1), on = n === Math.round(st.n); cizgi(c, [[X(-s), Y(n + .5)], [X(s), Y(n + .5)]], on ? RED : FA, on ? 2.6 : 1.2); yazi(c, `|${n}⟩`, X(4.25), Y(n + .5), { col: on ? RED : MU, boy: on ? 15 : 12, w: on ? 650 : 500 }); }
    const n = Math.round(st.n); c.beginPath(); for (let i = 0; i <= 160; i++) { const x = -4 + 8 * i / 160, y = Y(n + .5) - psi(n, x) ** 2 * H * .16; i ? c.lineTo(X(x), y) : c.moveTo(X(x), y); } c.lineTo(X(4), Y(n + .5)); c.lineTo(X(-4), Y(n + .5)); c.fillStyle = 'rgba(218,41,28,.2)'; c.fill(); egri(c, x => [X(x), Y(n + .5) - psi(n, x) ** 2 * H * .16], -4, 4, 160, RED, 2);
    const xr = W * .84; for (let n = 0; n < 5; n++) { ok(c, xr - 13, Y(n + .5) - 3, xr - 13, Y(n + 1.5) + 3, GREEN, 2, 9); ok(c, xr + 13, Y(n + 1.5) + 3, xr + 13, Y(n + .5) - 3, BLUE, 2, 9); yazi(c, `√${n + 1}`, xr + 27, Y(n + 1), { col: MU, boy: 12.5 }); } yazi(c, 'a†', xr - 13, Y(5.95), { al: 'center', col: GREEN, boy: 17, w: 600 }); yazi(c, 'a', xr + 13, Y(5.95), { al: 'center', col: BLUE, boy: 17, w: 600 });
    if (an) { const e = an.a + (an.b - an.a) * an.u; daire(c, xr + (an.b > an.a ? -13 : 13), Y(e + .5), 6, RED); }
  });
  const bs = h('div', { class: 'seg', style: 'margin-top:.4em' }); for (const [t, d] of [['a† : bir foton ekle', 1], ['a : bir foton sil', -1]]) bs.append(h('button', { type: 'button', onclick: () => { const b = clamp(st.n + d, 0, 5); if (b !== st.n && !an) an = { a: st.n, b, u: 0 }; } }, t)); el.append(bs);
  const ro = readout(el), yaz = () => ro.set([{ k: 'enerji', v: `${f(st.n + .5, 1)} ħω`, hi: true }, { k: 'foton sayısı', v: f(st.n, 0) }, { k: 'titreşim ⟨φ²⟩', v: `${f(2 * st.n + 1, 0)} × boştaki` }]); yaz();
  dongu(el, (T, dt) => { if (an) { an.u += dt * 1.8; if (an.u >= 1) { st.$set({ n: an.b }, false); an = null; } } S.redraw(); yaz(); });
}

export function bagli(el) {
  const st = controls(el, [{ key: 'g', label: 'Bağ g/2π', min: 1, max: 20, step: 0.1, value: 8.7, unit: 'MHz', fmt: v => f(v, 1) }, { key: 'd', label: 'Frekans farkı', min: 0, max: 40, step: 0.5, value: 0, unit: 'MHz', fmt: v => f(v, 1) }, { key: 'k', label: 'Kayıp', min: 0, max: 5, step: 0.1, value: 0, unit: 'MHz', fmt: v => f(v, 1) }], () => ciz());
  let t = 0; const P2 = t => { const W2 = Math.sqrt(st.g ** 2 + st.d ** 2 / 4), a = (st.g / W2) ** 2 * Math.sin(TAU * W2 * t / 1e3) ** 2, e = Math.exp(-TAU * st.k * t / 1e3 / 2); return [(1 - a) * e, a * e]; };
  const S = sahne(el, 'short', (c, W, H) => { const [p, r] = P2(t), y0 = H * .22, y1 = H * .8; [[W * .2, p, BLUE, 'eklem'], [W * .66, r, GOLD, 'kavite']].forEach(([x, e, col, ad]) => { const w = W * .15; c.fillStyle = col; c.globalAlpha = .06 + .3 * e; c.fillRect(x - 24, y0 - 14, w + 48, y1 - y0 + 28); c.globalAlpha = 1; cizgi(c, [[x, y0], [x + w, y0]], FG, 2); cizgi(c, [[x, y1], [x + w, y1]], FG, 2); ad === 'eklem' ? eklem(c, x, y0, y1, col, 2.2) : bobin(c, x, y0, y1, col, 5, 2.2); kond(c, x + w, y0, y1, col, 15, 2.2, 9); yazi(c, ad, x + w / 2, H * .5, { al: 'center', boy: 14, w: 600 }); yazi(c, '%' + f(100 * e, 0), x + w / 2, H * .5 + 20, { al: 'center', boy: 13, col: MU }); });
    const xa = W * .35 + 28, xb = W * .66 - 28; ok(c, xa, H * .44, xb, H * .44, RED, 1 + 4 * p, 11); ok(c, xb, H * .56, xa, H * .56, RED, 1 + 4 * r, 11); yazi(c, 'g', (xa + xb) / 2, H * .3, { al: 'center', col: RED, boy: 16, w: 600 }); });
  const cv = h('canvas', { class: 'plot' }); el.append(cv); const pl = new Plot(cv, { x: { min: 0, max: 100, label: 'Süre (ns)' }, y: { min: 0, max: 1.02, label: 'Uyarım' }, legendPos: 'right' });
  const ro = readout(el); function ciz() { const s = k => Array.from({ length: 301 }, (_, i) => [i / 3, P2(i / 3)[k]]); pl.draw({ series: [{ data: s(0), color: BLUE, label: 'eklem' }, { data: s(1), color: GOLD, label: 'kavite' }], marks: [{ type: 'vline', x: t, color: RED, dash: [4, 4] }] }); const W2 = Math.sqrt(st.g ** 2 + st.d ** 2 / 4); ro.set([{ k: 'ilk geçiş', v: f(1e3 / 4 / W2, 1) + ' ns', hi: true }, { k: 'en çok aktarılan', v: '%' + f(100 * (st.g / W2) ** 2, 0) }, { k: 'yarılma', v: f(2 * W2, 1) + ' MHz' }]); }
  dongu(el, (T, dt) => { t = (t + dt * 11) % 100; S.redraw(); ciz(); });
}

/* ---- bir ucun devresi ve matrisi: üstüne gelinen eleman matristeki yerini gösterir ---- */
const MH = [['Γ₁/2', 'i·gq', '', '', ''], ['i·gq', 'κc/2', 'i·gmc', '', ''], ['', 'i·gmc', 'γm/2', 'i·gmb', ''], ['', '', 'i·gmb', 'γb/2', 'i·G'], ['', '', '', 'i·G', 'κa/2']], MS = [['0,0016', '8,7 i', '', '', ''], ['8,7 i', '1,5', '180 i', '', ''], ['', '180 i', '0,5', '10 i', ''], ['', '', '10 i', '0,0005', '21,2 i'], ['', '', '', '21,2 i', '800']];
const NE = [...['Eklemin kaybı: uyarım ortalama 50 µs yaşar', 'Kavitenin duvar kaybı', 'Magnonun sönümü (Gilbert)', 'Sesin sönümü: en uzun ömürlüsü', 'Işık aynadan hızla kaçar: fibere giden yol'].map((t, i) => ({ r: [i, i], t })), ...['Kuplör bobini: eklem ↔ kavite', 'Manyetik alan ↔ spin', 'Gerinim ↔ spin (manyetoelastik)', 'Pompalı kapasite: ses ↔ ışık'].map((t, i) => ({ r: [i, i + 1], t }))];
export function gdd(el) {
  let sec = 6, oto = true; const st = controls(el, [{ key: 'm', type: 'seg', label: 'Matris', value: 's', options: [{ v: 's', label: 'sayılar (MHz)' }, { v: 'h', label: 'simgeler' }] }], () => S.redraw());
  const yer = [];
  const S = sahne(el, '', (c, W, H) => {
    yer.length = 0; const y0 = H * .15, y1 = H * .37, dx = W * .19, x0 = W * .035, on = (i, j) => NE[sec].r[0] === i && NE[sec].r[1] === j;
    for (let i = 0; i < 5; i++) { const x = x0 + dx * i, w = dx * .6, col = KAT[i]; cizgi(c, [[x + 4, y0], [x + w, y0]], FG, 1.8); cizgi(c, [[x + 4, y1], [x + w, y1]], FG, 1.8); i ? bobin(c, x + 4, y0, y1, col, 4, 2) : eklem(c, x + 4, y0, y1, col, 2); kond(c, x + 4 + (w - 4) / 2, y0, y1, col, 10, 2, 6); direnc(c, x + w, y0, y1, on(i, i) ? RED : col, on(i, i) ? 3.2 : 2); toprak(c, x + 4 + (w - 4) / 2, y1 + 1, MU); yazi(c, KATAD[i], x + w / 2 + 2, y1 + 24, { al: 'center', col, boy: 13, w: 600 }); yer.push([x + w, (y0 + y1) / 2, i]);
      if (i < 4) { const a = x + w + 2, b = x + dx + 2, o = on(i, i + 1); c.strokeStyle = c.fillStyle = o ? RED : FA; c.lineWidth = o ? 3 : 1.6; if (i === 3) c.setLineDash([5, 4]); c.beginPath(); c.moveTo(a, y0 - 4); c.quadraticCurveTo((a + b) / 2, y0 - 34, b, y0 - 4); c.stroke(); c.setLineDash([]); yazi(c, ['gq', 'gmc', 'gmb', 'G'][i], (a + b) / 2, y0 - 33, { al: 'center', col: o ? RED : MU, boy: 12.5, w: 600 }); yer.push([(a + b) / 2, y0 - 20, 5 + i]); } else { ok(c, x + w + 6, (y0 + y1) / 2, x + w + 34, (y0 + y1) / 2, RED, 2, 9); } }
    const M = st.m === 's' ? MS : MH, mx = W * .1, my = H * .52, cw = W * .118, ch = H * .092; c.strokeStyle = FG; c.lineWidth = 1.8; c.beginPath(); c.moveTo(mx + 8, my - 4); c.lineTo(mx, my - 4); c.lineTo(mx, my + 5 * ch + 4); c.lineTo(mx + 8, my + 5 * ch + 4); c.moveTo(mx + 5 * cw - 8, my - 4); c.lineTo(mx + 5 * cw, my - 4); c.lineTo(mx + 5 * cw, my + 5 * ch + 4); c.lineTo(mx + 5 * cw - 8, my + 5 * ch + 4); c.stroke(); yazi(c, 'M =', mx - 12, my + 2.5 * ch, { al: 'right', boy: 16, w: 600 });
    for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) { const o = on(i, j) || on(j, i), x = mx + cw * (j + .5), y = my + ch * (i + .5); if (o) { c.fillStyle = 'rgba(218,41,28,.13)'; c.fillRect(x - cw / 2 + 3, y - ch / 2 + 1, cw - 6, ch - 2); } M[i][j] ? yazi(c, M[i][j], x, y, { al: 'center', col: o ? RED : FG, boy: 13.5, w: o ? 650 : 500 }) : yazi(c, '·', x, y, { al: 'center', col: LN, boy: 13 }); if (M[i][j] && j >= i) yer.push([x, y, i === j ? i : 5 + i]); }
    const tx = mx + 5 * cw + 18, sat = NE[sec].t.split(': '); yazi(c, sec < 5 ? 'direnç' : 'bağ', tx, my + ch * .7, { col: RED, boy: 13, w: 650 }); const kel = (sat[0] + (sat[1] ? ': ' + sat[1] : '')).split(' '); let l = '', yy = my + ch * 1.6; c.font = '500 12.5px "Archivo",sans-serif'; for (const k of kel) { if (c.measureText(l + ' ' + k).width > W - tx - 8) { yazi(c, l, tx, yy, { boy: 12.5 }); yy += 17; l = k; } else l = l ? l + ' ' + k : k; } yazi(c, l, tx, yy, { boy: 12.5 });
  });
  S.cv.style.height = 'min(66vh,600px)'; S.cv.style.cursor = 'pointer';
  S.cv.addEventListener('pointermove', e => { const r = S.cv.getBoundingClientRect(), x = (e.clientX - r.left) / S.k, y = (e.clientY - r.top) / S.k; let b = 34, s = sec; for (const [a, d, i] of yer) { const q = Math.hypot(x - a, y - d); if (q < b) { b = q; s = i; } } oto = false; if (s !== sec) { sec = s; S.redraw(); } }); S.cv.addEventListener('pointerleave', () => { oto = true; });
  let t = 0; dongu(el, (T, dt) => { t += dt; if (oto && t > 2.6) { t = 0; sec = (sec + 1) % NE.length; S.redraw(); } });
}

export function ucuca(el) {
  const st = controls(el, [{ key: 'gq', label: 'Kuplör g_q', min: 2, max: 25, step: 0.1, value: 8.7, unit: 'MHz', fmt: v => f(v, 1) }, { key: 'L', label: 'Fiber boyu', min: 0.1, max: 25, step: 0.1, value: 1, unit: 'km', fmt: v => f(v, 1) }, { key: 'T1', label: 'Eklem ömrü T₁', min: 2, max: 100, step: 1, value: 50, unit: 'µs', fmt: v => f(v, 0) }, { key: 'G', label: 'Pompa: G', min: 5, max: 45, step: 0.1, value: 21.2, unit: 'MHz', fmt: v => f(v, 1) }], () => hes());
  let R, t = 0; const TT = 4.2;
  const S = sahne(el, '', (c, W, H) => {
    if (!R) return; const oy = i => H * (.1 + .125 * i), tau = R.tau * 1e6, top = tau + TT, al = (D, tt) => { if (tt < 0) return [0, 0, 0, 0, 0]; const k = Math.min(D.length - 1, Math.floor(tt / (D[1][0] * 1e6))); return D[k].slice(1); }, a = al(R.A, t), b = al(R.B, t - tau), x1 = W * .13, x2 = W * .87;
    const mA = [0, 1, 2, 3, 4].map(i => Math.max(...R.A.map(r => r[i + 1]))), mB = [0, 1, 2, 3, 4].map(i => Math.max(...R.B.map(r => r[i + 1])));
    for (const [x, v, m, ad] of [[x1, a, mA, 'A'], [x2, b, mB, 'B']]) { for (let i = 0; i < 5; i++) { const y = oy(i), g = i ? v[i] / m[i] * .8 : v[0]; if (i < 4) cizgi(c, [[x, y + 15], [x, oy(i + 1) - 15]], LN, 3); c.globalAlpha = .13; daire(c, x, y, 15, KAT[i]); c.globalAlpha = clamp(g, 0, 1); daire(c, x, y, 15, KAT[i]); c.globalAlpha = 1; daire(c, x, y, 15, KAT[i], 1.8); yazi(c, KATAD[i], ad === 'A' ? x + 24 : x - 24, y, { al: ad === 'A' ? 'left' : 'right', boy: 12.5, w: 550 }); if (!i) yazi(c, '%' + f(100 * v[0], 0), ad === 'A' ? x + 74 : x - 74, y, { al: ad === 'A' ? 'left' : 'right', boy: 15, w: 650, col: BLUE }); } yazi(c, 'Uç ' + ad, x, H * .73, { al: 'center', boy: 13, col: MU }); }
    const y = oy(4); cizgi(c, [[x1 + 16, y], [x1 + 60, H * .7], [x2 - 60, H * .7], [x2 - 16, y]], '#d9b13a', 4); for (let k = 0; k < 90; k++) { const u = k / 89, tt = t - u * tau; if (tt < 0) continue; const s = al(R.A, tt)[4] / mA[4] * Math.exp(-u * .5 * -Math.log(R.TF)); if (s < .03) continue; const X = x1 + 40 + (x2 - x1 - 80) * u; c.globalAlpha = clamp(s, 0, 1); daire(c, X, H * .7, 6, RED); c.globalAlpha = 1; } yazi(c, `fiber ${f(st.L, 1)} km · ${f(tau, 1)} µs`, W / 2, H * .63, { al: 'center', col: MU, boy: 12.5 });
    const px = W * .06, pw = W * .88, py = H * .97, ph = H * .18, X = v => px + pw * v / top, Y = v => py - ph * v; cizgi(c, [[px, py], [px + pw, py]], LN, 1.2); cizgi(c, R.A.filter(r => r[0] * 1e6 < top).map(r => [X(r[0] * 1e6), Y(r[1])]), BLUE, 2); cizgi(c, R.B.filter(r => r[0] * 1e6 + tau < top).map(r => [X(r[0] * 1e6 + tau), Y(r[1])]), RED, 2.2); cizgi(c, [[X(t), py], [X(t), py - ph]], FG, 1, [3, 3]); yazi(c, 'eklem A', X(top * .02) + 26, Y(.9), { col: BLUE, boy: 11.5 }); yazi(c, 'eklem B', X(tau) - 8, Y(.6), { col: RED, boy: 11.5, al: 'right' });
  });
  S.cv.style.height = 'min(58vh,520px)'; const ro = readout(el); let bek = 0;
  function hes() { clearTimeout(bek); bek = setTimeout(() => { R = hat({ gq: st.gq * 1e6, L: st.L * 1e3, T1: st.T1 * 1e-6, G: st.G * 1e6 }, TT * 1e-6); t = 0; ro.set([{ k: 'karşıya ulaşan', v: '%' + f(100 * R.p, 1), hi: true }, { k: 'varış', v: f((R.tau + R.tp) * 1e6) + ' µs' }, { k: 'fiberin payı', v: '%' + f(100 * R.TF, 1) }]); }, 60); }
  hes(); dongu(el, (T, dt) => { if (R) { const top = R.tau * 1e6 + TT, hiz = t > 1.6 && t < R.tau * 1e6 - .2 ? Math.max(1.6, R.tau * 1e6 / 4) : .55; t += dt * hiz; if (t > top + .6) t = 0; } S.redraw(); });
}

export function verimS(el) {
  const st = controls(el, [{ key: 'G', label: 'Pompa: G', min: 1, max: 60, step: 0.1, value: 21.2, unit: 'MHz', fmt: v => f(v, 1) }, { key: 'gmc', label: 'Kavite–magnon g_mc', min: 5, max: 300, step: 1, value: 180, unit: 'MHz', fmt: v => f(v, 0) }, { key: 'gmb', label: 'Magnon–fonon g_mb', min: 0.5, max: 40, step: 0.1, value: 10, unit: 'MHz', fmt: v => f(v, 1) }], () => ciz());
  const cv = h('canvas', { class: 'plot tall' }); el.append(cv); const pl = new Plot(cv, { x: { min: 0.5, max: 60, label: 'G/2π (MHz): pompayla ayarlanır' }, y: { min: 0, max: 1, label: 'Verim ξ' } }), ro = readout(el);
  function ciz() { const p = { gmc: st.gmc * 1e6, gmb: st.gmb * 1e6 }, v = verim({ ...p, G: st.G * 1e6 }), eb = Math.sqrt((1 + v.mb / (1 + v.mc)) * 1.6e9 * 1e3) / 2e6; pl.draw({ series: [{ data: Array.from({ length: 240 }, (_, i) => { const G = .5 + 59.5 * i / 239; return [G, verim({ ...p, G: G * 1e6 }).xi]; }), color: BLUE, width: 2.6 }], marks: [...(eb < 60 ? [{ type: 'vline', x: eb, color: FA, dash: [4, 4], label: 'empedans uyumu' }] : []), { type: 'point', x: st.G, y: v.xi, r: 6, color: RED }] }); ro.set([{ k: 'verim ξ', v: f(v.xi, 3), hi: true }, { k: 'C_ab', v: f(v.ab, 0) }, { k: '1 + C_mb/(1+C_mc)', v: f(1 + v.mb / (1 + v.mc), 0) }]); }
  ciz();
}

export function yontem(el) {
  const st = controls(el, [{ key: 'n', label: 'Periyot başına adım', min: 6, max: 120, step: 1, value: 40, fmt: v => f(v, 0) }], () => ciz());
  const AD = [['Forward Euler', RED], ['Backward Euler', GOLD], ['Yamuk', BLUE]];
  const car = z => [[1, -z], [1 / (1 + z * z), -z / (1 + z * z)], [(1 - z * z / 4) / (1 + z * z / 4), -z / (1 + z * z / 4)]];
  let k = 0; const S = sahne(el, '', (c, W, H) => { const z = TAU / st.n, A = car(z); AD.forEach(([ad, col], m) => { const cx = W * (.18 + .32 * m), cy = H * .52, R = Math.min(W * .095, H * .27); daire(c, cx, cy, R, LN, 1.4); let x = 1, y = 0; const P = [[cx + R, cy]]; for (let i = 0; i < Math.min(k, 6 * st.n); i++) { [x, y] = [x * A[m][0] - y * A[m][1], x * A[m][1] + y * A[m][0]]; if (Math.hypot(x, y) > 1.75) break; P.push([cx + R * x, cy + R * y]); } cizgi(c, P, col, 1.6); const s = P[P.length - 1]; ok(c, cx, cy, ...s, col, 2.4, 10); yazi(c, ad, cx, H * .07, { al: 'center', boy: 14, w: 600 }); yazi(c, ['enerji büyür', 'enerji söner', 'enerji korunur'][m], cx, H * .96, { al: 'center', col: MU, boy: 12.5 }); }); });
  const cv = h('canvas', { class: 'plot' }); el.append(cv); const pl = new Plot(cv, { x: { min: 0, max: 10, label: 'Periyot sayısı' }, y: { min: 1e-3, max: 1e3, log: true, label: 'Enerji / ilk enerji' } }), ro = readout(el);
  function ciz() { const z = TAU / st.n, g = [Math.log10(1 + z * z), -Math.log10(1 + z * z), 0]; k = 0; pl.draw({ series: AD.map(([ad, col], m) => ({ data: Array.from({ length: 101 }, (_, i) => [i / 10, 10 ** clamp(g[m] * st.n * i / 10, -3, 3)]), color: col, label: ad, width: 2.4 })) }); ro.set([{ k: 'FE, 10 periyot', v: g[0] * st.n * 10 > 4 ? '10 binden çok kat' : f(10 ** (g[0] * st.n * 10), 1) + ' kat' }, { k: 'BE, 10 periyot', v: g[1] * st.n * 10 < -3 ? 'binde birden az' : f(10 ** (g[1] * st.n * 10), 3) + ' kat' }, { k: 'Yamuk', v: '1,000 kat', hi: true }]); }
  ciz(); dongu(el, (T, dt) => { k += dt * st.n * .9; if (k > 7 * st.n) k = 0; S.redraw(); });
}

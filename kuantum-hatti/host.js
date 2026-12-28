/* Computer side of the phone remote: pairing QR, encrypted link, and the commands the phone may send.
 * Loaded by index.html, which holds the deck (deck.html) in a scaled 16:9 frame. */
import { Relay, newKey, brokersFrom } from './relay.js';
import { qrSvg } from './qr.js';
import { AnaKanal } from './kanal.js';

const frame = document.getElementById('deck');
const D = () => { try { return frame.contentWindow.deck; } catch (e) { return null; } };
const params = new URLSearchParams(location.search);
const relayParam = params.get('relay') || '';
const STORE = 'kh-remote-key';

let relay = null, kanal = null, key = null, cur = 1, lastSeen = 0, autoClose = false;

/* ---------- UI: a phone button in the margin, a pairing panel, a small status chip ---------- */
const css = document.createElement('style');
css.textContent = `
#rbtn{position:fixed;left:10px;bottom:10px;z-index:6;height:40px;padding:0 14px 0 12px;border-radius:20px;border:1px solid #555;background:rgba(40,40,38,.9);color:#eee;font:500 13px/1 -apple-system,"Segoe UI",Helvetica,Arial,sans-serif;cursor:pointer;display:flex;align-items:center;gap:8px}
#rbtn:hover{border-color:#da291c}
#rbtn i{width:8px;height:8px;border-radius:50%;background:#777;display:inline-block}
#rbtn.on i{background:#4cc36b;box-shadow:0 0 0 3px rgba(76,195,107,.25)}
#rpanel{position:fixed;inset:0;z-index:20;display:none;align-items:center;justify-content:center;background:rgba(10,10,10,.72);backdrop-filter:blur(3px)}
#rpanel.on{display:flex}
#rpanel .box{background:#1d1d1b;color:#f2f2ee;border:1px solid #3a3a37;border-radius:18px;padding:22px 24px 20px;width:min(92vw,420px);font:15px/1.5 -apple-system,"Segoe UI",Helvetica,Arial,sans-serif;box-shadow:0 20px 60px rgba(0,0,0,.5)}
#rpanel small{letter-spacing:.14em;color:#a9a9a2;font-size:11px}
#rpanel h3{margin:4px 0 8px;font-size:21px;font-weight:600}
#rpanel p{margin:0 0 12px;color:#cfcfc8}
#rpanel .qr{background:#fff;border-radius:12px;padding:8px;width:min(64vw,260px);margin:6px auto 12px}
#rpanel .qr svg{display:block;width:100%;height:auto}
#rpanel .st{font-weight:600;margin:4px 0 12px}
#rpanel .st.ok{color:#6fd08a}#rpanel .st.wait{color:#e8c15a}#rpanel .st.bad{color:#ef7a6e}
#rpanel .row{display:flex;gap:8px;flex-wrap:wrap}
#rpanel button{flex:1;min-width:120px;height:40px;border-radius:12px;border:1px solid #4a4a46;background:#2a2a28;color:#eee;font-family:inherit;font-weight:500;font-size:14px;cursor:pointer}
#rpanel button.pri{background:#da291c;border-color:#da291c}
#rpanel .link{font-size:11.5px;color:#8e8e88;word-break:break-all;margin:-4px 0 12px;user-select:all}
`;
document.head.append(css);
const btn = document.createElement('button');
btn.id = 'rbtn'; btn.type = 'button'; btn.title = 'Telefonu ya da tableti bağla (Q)';
btn.innerHTML = '<i></i><span>Telefon / tablet</span>';
document.body.append(btn);
const panel = document.createElement('div');
panel.id = 'rpanel';
panel.innerHTML = `<div class="box" role="dialog" aria-label="Telefon ve tablet">
  <small>TELEFON · TABLET</small><h3>Telefon ya da tabletle eşleştir</h3>
  <p>Kamerayla QR kodunu okutun. Telefonda notlar ve kumanda açılır; tablette slayt da canlı görünür, parmakla oynatılır, kalemle üstüne çizilir. Wi-Fi aynı olmak zorunda değil; iki cihazın da internete bağlı olması yeter.</p>
  <div class="qr" id="rqr"></div>
  <div class="link" id="rlink"></div>
  <div class="st wait" id="rst">Bağlantı hazırlanıyor…</div>
  <div class="row"><button type="button" id="rnew">Yeni QR (eşleşmeyi sıfırla)</button><button type="button" class="pri" id="rclose">Kapat</button></div>
  <p style="margin:12px 0 0;font-size:12.5px;color:#9a9a93">Ekran paylaşırken bu pencereyi kapatın: QR kodunu gören herkes sunumu yönetebilir.</p>
</div>`;
document.body.append(panel);
const $ = id => document.getElementById(id);

function remoteUrl() {
  const u = new URL('kumanda.html', location.href);
  u.search = ''; u.hash = 'k=' + key + (relayParam ? '&r=' + encodeURIComponent(relayParam) : '');
  return u.toString();
}
function showPanel(on) {
  panel.classList.toggle('on', on);
  if (on) { ensureRelay(); autoClose = !connected(); render(); }
  else try { frame.contentWindow.focus(); } catch (e) { }
}
const tablet = () => !!kanal && kanal.canli.some(u => u.tur === 'tablet');
const connected = () => Date.now() - lastSeen < 12000;
function render() {
  const ok = connected(), up = relay ? relay.list.filter(b => b.up).length : 0, n = relay ? relay.list.length : 0;
  btn.classList.toggle('on', ok);
  btn.querySelector('span').textContent = ok ? (tablet() ? 'Tablet bağlı' : 'Telefon bağlı') : 'Telefon / tablet';
  const st = $('rst');
  if (!relay) { st.className = 'st wait'; st.textContent = 'Bağlantı hazırlanıyor…'; }
  else if (ok) { st.className = 'st ok'; st.textContent = tablet() ? '● Tablet bağlı' : '● Telefon bağlı'; }
  else if (up) { st.className = 'st wait'; st.textContent = `Cihaz bekleniyor… (${up}/${n} aktarım sunucusu hazır)`; }
  else { st.className = 'st bad'; st.textContent = 'Aktarım sunucularına ulaşılamıyor, yeniden deneniyor… İnternet bağlantısını kontrol edin.'; }
}

/* ---------- link ---------- */
async function ensureRelay(fresh = false) {
  if (relay && !fresh) return;
  if (relay) { relay.close(); if (kanal) kanal.kapat(); }
  if (fresh || !key) { try { key = fresh ? null : localStorage.getItem(STORE); } catch (e) { } }
  if (!key) { key = newKey(); try { localStorage.setItem(STORE, key); } catch (e) { } }
  $('rqr').innerHTML = qrSvg(remoteUrl());
  $('rlink').textContent = remoteUrl();
  relay = new Relay({ key, role: 'host', brokers: brokersFrom(relayParam), onMessage: m => m.t === 'rtc' ? kanal.rtc(m) : onMessage(m), onStatus: render });
  kanal = new AnaKanal({ relay, onMessage });
  await relay.start();
  render();
}

function slideInfo(i) {
  try {
    const doc = frame.contentDocument, all = [...doc.querySelectorAll('.slides > .slide')];
    const s = all[i - 1]; if (!s) return null;
    const title = el => { const h = el.querySelector('h1, h2'); return h ? h.textContent.replace(/\s+/g, ' ').trim() : ''; };
    const note = s.querySelector('aside.notes');
    const black = !!doc.querySelector('.dk-black.on');
    return { i, n: all.length, ad: D() && D().ad ? D().ad(i) : '', title: title(s), note: note ? (note.querySelector('p') ? [...note.querySelectorAll('p')] : [note]).map(x => x.textContent.replace(/\s+/g, ' ').trim()).join('\n\n') : '', next: all[i] ? title(all[i]) : '', black, titles: all.map(title) };
  } catch (e) { return null; }
}
function sendState(withTitles = false) {
  if (!relay) return;
  const s = slideInfo(cur); if (!s) return;
  if (!withTitles) delete s.titles;
  kanal.send({ t: 'state', ...s });
}
function onMessage(m) {
  lastSeen = Date.now(); kanal.gordu(m); render();
  const d = D();
  if (m.t === 'hello') { sendState(true); if (d && d.esle && m.tur === 'tablet') { kanal.send(d.esle.tam()); kanal.send({ t: 'cz', a: 'g', n: d.cizim.tahta, m: d.cizim.tahtaN }); d.cizim.esle(); } }
  else if (m.t === 'ping') kanal.send({ t: 'pong', i: cur });
  else if (m.t === 'iste' && d) kanal.send(d.esle.tam());
  else if ((m.t === 'cz' || m.t === 'ui' || m.t === 'td') && d && d.al) { d.al(m); if (kanal.canli.length > 1 && m.a !== 'v') kanal.send(m, m.kim); }
  else if (m.t === 'cmd' && d) {
    if (m.c === 'next') d.next();
    else if (m.c === 'prev') d.prev();
    else if (m.c === 'go' && m.i >= 1) d.show(m.i);
    else if (m.c === 'black') { d.key('b'); setTimeout(() => sendState(), 50); }
  }
  if (autoClose && panel.classList.contains('on')) { autoClose = false; setTimeout(() => showPanel(false), 1400); }
}

/* the deck reports every slide change; forward it to the phone */
addEventListener('message', e => {
  if (e.origin !== location.origin || !e.data) return;
  if (e.data.deck === 'slide') { cur = e.data.i; if (relay && connected()) sendState(); }
  if (e.data.deck === 'yay' && relay && tablet()) kanal.send(e.data.m);
  if (e.data.deck === 'remote') showPanel(!panel.classList.contains('on'));
});
addEventListener('keydown', e => {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === 'q' || e.key === 'Q') { e.stopImmediatePropagation(); showPanel(!panel.classList.contains('on')); }
  else if (e.key === 'Escape' && panel.classList.contains('on')) { e.stopImmediatePropagation(); showPanel(false); }
}, true);
btn.onclick = () => showPanel(!panel.classList.contains('on'));
$('rclose').onclick = () => showPanel(false);
$('rnew').onclick = async () => { await ensureRelay(true); autoClose = true; lastSeen = 0; render(); };
panel.addEventListener('click', e => { if (e.target === panel) showPanel(false); });
setInterval(render, 2000);

/* a phone paired earlier reconnects by itself: open the link at once when a key is already stored */
try { if (localStorage.getItem(STORE)) ensureRelay(); } catch (e) { }
window.__khRemote = { url: () => key && remoteUrl(), connected, relay: () => relay, kanal: () => kanal };

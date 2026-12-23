import http.server
import json
import os
import re
import secrets
import socket
import threading
import urllib.parse
import webbrowser
from pathlib import Path
from html import escape, unescape

ROOT = Path(__file__).resolve().parents[2]
PORT = 8765
TOKEN = secrets.token_urlsafe(15)
LOCK = threading.Lock()
STATE = {"slide": 1}
deck = (ROOT / "ruzgar/pmsg/deck.html").read_text(encoding="utf-8")
sections = re.findall(r'<section class="slide[^>]*>(.*?)</section>', deck, re.S)
slides = []
for section in sections:
    title = re.search(r'<h[12][^>]*>(.*?)</h[12]>', section, re.S)
    note = re.search(r'<aside class="notes" lang="tr">(.*?)</aside>', section, re.S)
    clean = lambda s: unescape(re.sub(r"<[^>]+>", "", s)).strip()
    slides.append({"title": clean(title.group(1)) if title else "", "note": clean(note.group(1)) if note else ""})
N = len(slides)

def local_ip():
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("192.0.2.1", 9))
            return s.getsockname()[0]
    except OSError:
        try:
            return socket.gethostbyname(socket.gethostname())
        except OSError:
            return "127.0.0.1"

HOST = os.environ.get("PMSG_LAN_IP", local_ip())
REMOTE = f"http://{HOST}:{PORT}/r/{TOKEN}"

# QR Model 2, version 3-L, byte mode, fixed mask 0. One Reed-Solomon block.
def qrsvg(msg):
    raw = msg.encode("utf-8")
    if len(raw) > 53:
        raise ValueError("Pairing URL is too long")
    bits = []
    def append(v, n):
        bits.extend((v >> i) & 1 for i in reversed(range(n)))
    append(4, 4)
    append(len(raw), 8)
    for b in raw:
        append(b, 8)
    bits.extend([0] * min(4, 440-len(bits)))
    bits.extend([0] * ((-len(bits)) % 8))
    data = [sum(bits[i+j] << (7-j) for j in range(8)) for i in range(0, len(bits), 8)]
    pad = 0
    while len(data) < 55:
        data.append([236, 17][pad % 2])
        pad += 1
    def mul(x, y):
        z = 0
        for i in reversed(range(8)):
            z = ((z << 1) ^ ((z >> 7) * 0x11D)) ^ (((y >> i) & 1) * x)
        return z
    divisor = [0] * 14 + [1]
    root = 1
    for _ in range(15):
        for j in range(15):
            divisor[j] = mul(divisor[j], root) ^ (divisor[j+1] if j+1 < 15 else 0)
        root = mul(root, 2)
    rem = [0] * 15
    for b in data:
        factor = b ^ rem[0]
        rem = rem[1:] + [0]
        rem = [r ^ mul(d, factor) for r, d in zip(rem, divisor)]
    stream = [(b >> i) & 1 for b in data+rem for i in reversed(range(8))]
    size = 29
    grid = [[None]*size for _ in range(size)]
    def setm(x,y,v):
        if 0 <= x < size and 0 <= y < size:
            grid[y][x] = bool(v)
    for i in range(size):
        setm(6,i,i%2==0); setm(i,6,i%2==0)
    for cx,cy in [(3,3),(size-4,3),(3,size-4)]:
        for dy in range(-4,5):
            for dx in range(-4,5):
                dist=max(abs(dx),abs(dy))
                setm(cx+dx,cy+dy,dist!=2 and dist!=4)
    for dy in range(-2,3):
        for dx in range(-2,3):
            setm(22+dx,22+dy,max(abs(dx),abs(dy))!=1)
    fmt=0x77C4
    bit=lambda i:(fmt>>i)&1
    for i in range(6): setm(8,i,bit(i))
    setm(8,7,bit(6));setm(8,8,bit(7));setm(7,8,bit(8))
    for i in range(9,15): setm(14-i,8,bit(i))
    for i in range(8): setm(size-1-i,8,bit(i))
    for i in range(8,15): setm(8,size-15+i,bit(i))
    setm(8,size-8,1)
    idx=0; right=size-1; upward=True
    while right>=1:
        if right==6: right=5
        for vert in range(size):
            y=size-1-vert if upward else vert
            for x in (right,right-1):
                if grid[y][x] is None:
                    v=stream[idx] if idx<len(stream) else 0
                    setm(x,y,v^((x+y)%2==0));idx+=1
        upward=not upward;right-=2
    assert idx == 567
    path="".join(f"M{x+4} {y+4}h1v1h-1z" for y,row in enumerate(grid) for x,v in enumerate(row) if v)
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 37 37" shape-rendering="crispEdges"><rect width="37" height="37" fill="white"/><path d="{path}" fill="black"/></svg>'

CSS = """*{box-sizing:border-box}body{margin:0;background:#121212;color:#f4f4f0;font:17px/1.55 system-ui,sans-serif}main{max-width:650px;margin:auto;padding:28px 22px 110px}h1{font-size:29px;line-height:1.2;margin:8px 0 14px}p{margin:0 0 18px}small{color:#a4a4a4}a{color:#fff;overflow-wrap:anywhere}button,.btn{display:inline-flex;align-items:center;justify-content:center;border:0;border-radius:14px;background:#ef4438;color:white;text-decoration:none;padding:16px 24px;font:600 19px system-ui;cursor:pointer}.qr{max-width:264px;margin:20px auto;background:#fff;padding:6px;border-radius:12px}.qr svg{display:block;width:100%}.status{color:#a6e4bb}.bar{position:fixed;bottom:0;left:0;right:0;background:#202020;padding:15px max(18px,env(safe-area-inset-right)) max(18px,env(safe-area-inset-bottom));display:flex;gap:10px;justify-content:center}.bar button{flex:1;max-width:300px}.bar button:disabled{opacity:.4}.meta{color:#aaa;font-size:15px}.next{padding:12px;border-top:1px solid #383838;color:#bbb}.notes{font-size:21px;line-height:1.6}"""
def page(title, body, script=""):
    return f'<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>{title}</title><style>{CSS}</style><main>{body}</main>{script}</html>'

class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass
    def do_HEAD(self):
        self.send_error(405)
    def __init__(self,*args,**kwargs):
        super().__init__(*args,directory=str(ROOT),**kwargs)
    def send(self, body, mime="text/html; charset=utf-8", status=200):
        data=body.encode("utf-8") if isinstance(body,str) else body
        self.send_response(status);self.send_header("Content-Type",mime);self.send_header("Cache-Control","no-store");self.send_header("Content-Length",str(len(data)));self.end_headers();self.wfile.write(data)
    def do_GET(self):
        path=urllib.parse.urlparse(self.path).path
        if path=="/":
            if self.client_address[0] != '127.0.0.1' or self.headers.get("Host") not in ("localhost:8765","127.0.0.1:8765"):
                return self.send("Eşleştirmeyi bilgisayarda açın.",status=403)
            body=f'<small>PMSG SUNUM KUMANDASI</small><h1>Telefonunu eşleştir</h1><p>Telefon ve bilgisayar aynı Wi-Fi ağına bağlı olsun. Telefon kamerasıyla QR kodunu okut.</p><div class="qr">{qrsvg(REMOTE)}</div><p><a href="{REMOTE}">{REMOTE}</a></p><a class="btn" href="/ruzgar/pmsg/index.html?room={TOKEN}#1" target="_blank">Sunumu aç ↗</a><p style="margin-top:18px">Meet üzerinden sadece açılan sunum sekmesini paylaş. Bu eşleştirme ekranını paylaşma.</p>'
            return self.send(page("PMSG eşleştir",body))
        if path=="/r/"+TOKEN:
            body='<small class="status" id="status">Bağlanıyor…</small><div class="meta" id="meta"></div><h1 id="title"></h1><div class="notes" id="note"></div><div class="next" id="upnext"></div><div class="bar"><button id="prev">← Geri</button><button id="next">İleri →</button></div>'
            script=f"""<script>const ep='/api/{TOKEN}';let cur=0,busy=false;const $=id=>document.getElementById(id);async function refresh(){{try{{let r=await fetch(ep,{{cache:'no-store'}});if(!r.ok)throw Error();let s=await r.json();$('status').textContent='● Bağlandı';if(cur!==s.slide){{cur=s.slide;$('meta').textContent='Slayt '+s.slide+' / '+s.total;$('title').textContent=s.title;$('note').textContent=s.note;$('upnext').textContent=s.next?'Sıradaki: '+s.next:'';$('prev').disabled=cur===1;$('next').disabled=cur===s.total;window.scrollTo(0,0)}}}}catch(e){{$('status').textContent='Bağlantı kesildi · Yeniden bağlanıyor'}}}}async function move(delta){{if(busy)return;busy=true;try{{await fetch(ep,{{method:'POST',headers:{{'Content-Type':'application/json'}},body:JSON.stringify({{delta}})}});await refresh()}}finally{{busy=false}}}}$('prev').onclick=()=>move(-1);$('next').onclick=()=>move(1);refresh();setInterval(refresh,400);</script>"""
            return self.send(page("PMSG uzaktan kumanda",body,script))
        if path=="/api/"+TOKEN:
            with LOCK: i=STATE["slide"]
            return self.send(json.dumps({"slide":i,"total":N,**slides[i-1],"next":slides[i]["title"] if i<N else ""},ensure_ascii=False),"application/json; charset=utf-8")
        if path.startswith("/ruzgar/"):
            if self.client_address[0] != '127.0.0.1' or not Path(self.translate_path(path)).resolve().is_relative_to(ROOT / "ruzgar"):
                return self.send("Bulunamadı",status=404)
            if path == "/ruzgar/pmsg/index.html":
                viewer = (ROOT/"ruzgar/pmsg/index.html").read_text(encoding="utf8")
                js = Path(__file__).with_name("sync.js").read_text(encoding="utf8")
                return self.send(viewer.replace("</body>", "<script>"+js+"</script></body>"))
            if not path.startswith(("/ruzgar/lib/", "/ruzgar/pmsg/")) or not Path(self.translate_path(path)).is_file():
                return self.send("Bulunamadı",status=404)
            return super().do_GET()
        self.send("Bulunamadı",status=404)
    def do_POST(self):
        if self.path!="/api/"+TOKEN: return self.send("Bulunamadı",status=404)
        try:
            length=int(self.headers.get("Content-Length","0"))
            if not 0<length<=1000: raise ValueError()
            if self.headers.get_content_type() != "application/json": raise ValueError()
            msg=json.loads(self.rfile.read(length))
            if not isinstance(msg,dict): raise ValueError()
            with LOCK:
                i=int(msg["slide"]) if "slide" in msg else STATE["slide"]+int(msg["delta"])
                STATE["slide"]=min(N,max(1,i))
            return self.send("{}", "application/json")
        except (ValueError, KeyError, TypeError):
            return self.send("Geçersiz komut",status=400)

if __name__=="__main__":
    assert N==48
    server = http.server.ThreadingHTTPServer(("0.0.0.0",PORT),Handler)
    print("Bilgisayar: http://127.0.0.1:8765/",flush=True)
    print("Wi-Fi:",HOST,flush=True)
    print("Durdurmak için Ctrl+C",flush=True)
    if "--open" in __import__('sys').argv:
        threading.Timer(0.3, lambda: webbrowser.open("http://127.0.0.1:8765/")).start()
    server.serve_forever()

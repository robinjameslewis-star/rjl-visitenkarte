"""Prüft Schritt 4a von „Ein Tal“ (11.11.2026) in einem frischen Headless-Chrome gegen die Worker-Attrappe:
Tablet und Rechner (über 720 px): Scrollt Goch aus dem Bild, läuft das offene Gespräch als festes Blatt unten rechts mit,
darüber der kleine Goch auf seinem Ast vom rechten Rand; „Seite ansehen“ verkleinert es zur Zeile. Handy: Der kleine Goch
sitzt auf seinem Ast und bleibt weg, solange der große im Bild ist.

Voraussetzungen wie goch_stimme_test.py (Chrome, websockets, laufende Seite und Attrappe).
Aufruf:  python3 tests/goch_blatt_test.py http://localhost:8788/ http://localhost:8787 [Ordner für Bildschirmfotos]"""
import asyncio, base64, json, os, shutil, subprocess, sys, tempfile, time, urllib.parse, urllib.request
import websockets
from goch_fenster import fenster_holen

BASE = sys.argv[1].rstrip('/') + '/'
FRAGE = "(t => { const i = document.getElementById('goch-input'); i.value = t; document.getElementById('goch-form').requestSubmit(); })('%s')"  # seit 30.12.2026 ohne vorgeschlagene Fragen (Robin)
FAKE = sys.argv[2].rstrip('/')
OUT = sys.argv[3] if len(sys.argv) > 3 else tempfile.mkdtemp(prefix='rjl-goch-blatt-fotos-')
os.makedirs(OUT, exist_ok=True)
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
PORT = 9452
failures = []

def check(cond, label, detail=""):
    print(('  ok   ' if cond else '  FAIL ') + label + (f" ({detail})" if detail != "" else ""))
    if not cond: failures.append(label)

def fake(path):
    return json.load(urllib.request.urlopen(FAKE + path))

# Zählt Mikrofonanfragen; das Mikrofon ist ein Sägezahn, hörbar nur, solange __sprich wahr ist (wie goch_stimme_test.py).
INSTRUMENT = """
// Schritt 6: Verlauf und Sprachschalter bleiben für den Besuch im Tab. Jeder Seitenaufruf der Tests beginnt frisch, außer mit &merken=1.
if (!/[?&]merken=1/.test(location.search)) { try { sessionStorage.removeItem('rjl-goch-stimme'); sessionStorage.removeItem('rjl-goch-verlauf'); sessionStorage.removeItem('rjl-goch-platz'); } catch (_) {} }
window.__z = { gum: 0, streams: [] }; window.__sprich = false;
(() => {
  const md = navigator.mediaDevices;
  if (md && md.getUserMedia) md.getUserMedia = async () => {
    __z.gum++;
    const ac = new AudioContext(), osc = ac.createOscillator(), tor = ac.createGain(), ziel = ac.createMediaStreamDestination();
    osc.type = 'sawtooth'; osc.frequency.value = 160; tor.gain.value = 0;
    osc.connect(tor); tor.connect(ziel); osc.start();
    const takt = setInterval(() => { tor.gain.value = __sprich ? .25 : 0; }, 10);
    ziel.stream.getTracks()[0].addEventListener('ended', () => clearInterval(takt));
    __z.streams.push(ziel.stream);
    return ziel.stream;
  };
})();
"""

async def main():
    profile = tempfile.mkdtemp(prefix='rjl-goch-blatt-')
    proc = subprocess.Popen([CHROME, '--headless=new', '--mute-audio', f'--remote-debugging-port={PORT}', f'--user-data-dir={profile}', '--no-first-run',
                             '--no-default-browser-check', '--window-size=1280,900', '--use-fake-ui-for-media-stream',
                             '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required', 'about:blank'],
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(50):
            try:
                targets = json.load(urllib.request.urlopen(f"http://127.0.0.1:{PORT}/json")); break
            except Exception: time.sleep(0.2)
        page = [t for t in targets if t["type"] == "page"][0]
        async with websockets.connect(page["webSocketDebuggerUrl"], max_size=80_000_000) as ws:
            mid = 0; console = []; pending = {}
            def handle(msg):
                if 'id' in msg and msg['id'] in pending:
                    pending[msg['id']].set_result(msg.get('result', msg)); return
                if msg.get('method') == 'Runtime.exceptionThrown':
                    console.append(msg['params']['exceptionDetails'].get('text', '') + ' ' + str(msg['params']['exceptionDetails'].get('exception', {}).get('description', ''))[:200])
            async def pump(timeout):
                end = time.time() + timeout
                while time.time() < end:
                    try: raw = await asyncio.wait_for(ws.recv(), timeout=max(0.01, end - time.time()))
                    except asyncio.TimeoutError: break
                    handle(json.loads(raw))
            async def send(method, params=None):
                nonlocal mid; mid += 1
                fut = asyncio.get_event_loop().create_future(); pending[mid] = fut
                await ws.send(json.dumps({"id": mid, "method": method, "params": params or {}}))
                while not fut.done(): handle(json.loads(await ws.recv()))
                del pending[mid]
                return fut.result()
            async def ev(expr):
                r = await send("Runtime.evaluate", {"expression": expr, "awaitPromise": True, "returnByValue": True})
                if 'exceptionDetails' in r: raise RuntimeError(r['exceptionDetails'].get('text') + ' ' + json.dumps(r['exceptionDetails'].get('exception', {}))[:300])
                return r.get("result", {}).get("value")
            async def shot(name):
                r = await send("Page.captureScreenshot", {"format": "jpeg", "quality": 82})
                open(os.path.join(OUT, name + '.jpg'), "wb").write(base64.b64decode(r["data"]))
            async def goto(url, wait=3):
                await send("Page.navigate", {"url": url})
                for _ in range(40):
                    if await ev("location.href.startsWith(" + json.dumps(BASE) + ") && document.readyState === 'complete'"): break
                    await pump(0.25)
                for _ in range(60):  # Goch muss gelandet sein, sonst öffnet der Klick kein Gespräch
                    if await ev("document.getElementById('scene').dataset.state") == 'rest': break
                    await pump(0.25)
                await pump(wait)
            async def klick(selector):  # echte Maus (Nutzergeste); meldet, wenn etwas anderes getroffen wird
                await fenster_holen(ev, punkt, pump, selector)
                box = await ev(f"(()=>{{const e=document.querySelector({json.dumps(selector)});e.scrollIntoView({{block:'nearest'}});const r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2];}})()")
                ziel = await ev(f"(()=>{{const e=document.elementFromPoint({box[0]},{box[1]});const t=document.querySelector({json.dumps(selector)});return t.contains(e)?'':(e&&(e.id||e.className||e.tagName));}})()")
                check(not ziel, f"Klick auf {selector} trifft das Ziel", ziel)
                await punkt(box[0], box[1])
            async def punkt(x, y):
                await send("Input.dispatchMouseEvent", {"type": "mouseMoved", "x": x, "y": y})
                await send("Input.dispatchMouseEvent", {"type": "mousePressed", "x": x, "y": y, "button": "left", "clickCount": 1})
                await send("Input.dispatchMouseEvent", {"type": "mouseReleased", "x": x, "y": y, "button": "left", "clickCount": 1})
                await pump(0.4)
            async def wisch(selector, dy):  # Finger auf die Mitte des Elements, dann dy Pixel nach unten (negativ: nach oben)
                x, y = await ev(f"(()=>{{const r=document.querySelector({json.dumps(selector)}).getBoundingClientRect();return [r.left+r.width*.3,r.top+r.height/2];}})()")
                await send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y}]})
                for i in range(1, 6):
                    await send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": x, "y": y + dy * i / 5}]})
                await send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
                await pump(0.4)
            async def bis(js, gut, dauer=14):  # wartet auf den Zustand statt auf eine feste Pause; gibt den letzten Stand zurück
                ende = time.time() + dauer
                while True:
                    wert = await ev(js)
                    if gut(wert) or time.time() > ende: return wert
                    await pump(0.2)
            z = lambda: ev("({gum: __z.gum, offen: __z.streams.filter(s => s.getTracks().some(t => t.readyState === 'live')).length})")
            an = lambda id: ev(f"document.getElementById('{id}').getAttribute('aria-pressed')")
            sichtbar = lambda sel: ev(f"!document.querySelector({json.dumps(sel)}).hidden && !!document.querySelector({json.dumps(sel)}).offsetParent")
            klasse = lambda k: ev(f"document.documentElement.classList.contains('{k}')")
            bubbles = "Array.from(document.querySelectorAll('.goch-bubble')).map(b => b.className.replace('goch-bubble goch-','') + ': ' + b.textContent)"
            q = lambda extra='': f"?goch={urllib.parse.quote(FAKE + '/chat', safe='')}&stimme=an&zwitschertakt=60000" + extra

            await send("Page.enable"); await send("Runtime.enable")
            await send("Page.addScriptToEvaluateOnNewDocument", {"source": INSTRUMENT})
            fake('/_modus?stimme=ok&hoeren=ok')
            listen0 = len(fake('/_listen'))
            neu_listen = lambda: fake('/_listen')[listen0:]

            frei = """(()=>{const p=document.getElementById('goch'),r=p.getBoundingClientRect();
              const pts=[[.08,.06],[.92,.06],[.5,.5],[.08,.94],[.92,.94]].map(([a,b])=>[r.left+r.width*a,r.top+r.height*b]);
              const zu=pts.filter(([x,y])=>!p.contains(document.elementFromPoint(x,y))).length;
              return {fest:getComputedStyle(p).position==='fixed',drin:r.left>=0&&r.top>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1,verdeckt:zu,amBody:p.parentNode===document.body,quer:document.documentElement.scrollWidth>innerWidth+1};})()"""
            klein = """(()=>{const m=document.getElementById('goch-mini'),r=m.getBoundingClientRect(),a=m.querySelector('.goch-mini-ast'),v=m.querySelector('.goch-mini-vogel'),p=document.getElementById('goch').getBoundingClientRect();
              const vr=v.getBoundingClientRect(),ar=a.getBoundingClientRect();
              return {ruht:!m.dataset.flug,da:getComputedStyle(m).display==='block',ast:a.complete&&a.naturalWidth>0,vogel:v.complete&&v.naturalWidth>0,fuesse:Math.abs((ar.top-vr.top)-vr.height*.8524)<1.5&&Math.abs(ar.left-vr.left)<1,rand:Math.round(innerWidth-r.right),astBisRand:a.getBoundingClientRect().right>=innerWidth-1,ueberBlatt:r.bottom<=p.top+2,neben:vr.left>=p.right-46&&vr.left+vr.width*.2<=innerWidth&&Math.abs(r.bottom-p.bottom)<40,imBild:r.top>=0};})()"""
            for name, breite, hoehe, touch in (('Tablet_hoch', 820, 1180, True), ('Tablet_quer', 1024, 768, True), ('Rechner', 1280, 800, False)):
                print(f"1. Mitlaufendes Blatt, {name} ({breite} × {hoehe})")
                await send("Emulation.setDeviceMetricsOverride", {"width": breite, "height": hoehe, "deviceScaleFactor": 1, "mobile": False})
                await send("Emulation.setTouchEmulationEnabled", {"enabled": touch, "maxTouchPoints": 1})
                await goto(BASE + q('&t=b1' + name))
                await ev("window.scrollTo(0,0)"); await klick('#scene')
                await ev(FRAGE % 'Was macht das Studio?'); await pump(0.3)
                if await sichtbar('#goch-consent'): await klick('#goch-allow')
                await pump(2.5)
                f = await ev(frei)
                check(not await klasse('goch-angeheftet') and not f['fest'] and not f['amBody'] and f['verdeckt'] == 0, "Goch im Bild: Das Blatt hängt an seinem Ast, nichts liegt darüber", f)
                check(not await klasse('goch-fokus'), "kein Vollbild")
                await ev("document.getElementById('goch-input').focus()")
                await ev("window.scrollTo(0,1000)"); await pump(0.8)
                f = await ev(frei)
                check(await klasse('goch-angeheftet') and f['fest'] and f['drin'] and f['amBody'], "Goch aus dem Bild: festes Blatt, ganz im Fenster", f)
                check(f['verdeckt'] == 0 and not f['quer'], "nichts liegt über dem Blatt, kein seitliches Scrollen", f)
                check(await ev("document.activeElement.id") == 'goch-input', "das Textfeld behält den Fokus")
                await pump(0.6)
                k = await bis(klein, lambda k: k['ruht'] and k['da'] and k['ast'])
                check(k['da'] and k['ast'] and k['vogel'] and k['astBisRand'] and k['rand'] == 0, "kleiner Goch sitzt auf seinem Ast, der Ast kommt vom rechten Rand", k)
                check(k['ueberBlatt'] and k['imBild'], "er sitzt über dem Blatt und verdeckt es nicht", k)
                await shot(f"blatt_{name}")
                await ev("window.scrollTo(0,1600)"); await pump(0.5)
                check((await ev(frei))['drin'] and await klasse('goch-angeheftet'), "weitergescrollt: Das Blatt bleibt stehen")
                await klick('#goch-zur-seite')
                check(await klasse('goch-zeile') and await ev("getComputedStyle(document.getElementById('goch-form')).display") == 'none', "„Seite ansehen“ verkleinert das Blatt zur Zeile")
                k = await bis(klein, lambda k: k['ruht'] and k['da'] and k['ast'])
                check(k['da'] and k['neben'] and k['fuesse'], "der kleine Goch sitzt rechts neben der Kapsel", k)
                kap = await ev("(()=>{const p=document.getElementById('goch').getBoundingClientRect();return [Math.round(p.height), getComputedStyle(document.querySelector('.goch-title small')).display, !!document.getElementById('goch-close').offsetParent];})()")
                check(kap[0] <= 70 and kap[1] == 'none' and kap[2], "die Zeile ist eine einzeilige Kapsel: „Goch“, letzter Satz, Schließen", kap)
                await shot(f"zeile_{name}")
                await klick('#goch-log')
                check(not await klasse('goch-zeile') and await sichtbar('#goch-form'), "Tipp auf die Zeile klappt das Blatt wieder auf")
                if touch:
                    await wisch('.goch-head', 90)
                    check(await klasse('goch-zeile'), "Wisch nach unten am Griff: Zeile")
                    await wisch('#goch', -90)
                    check(await klasse('goch-zeile'), "Wisch über die Kapsel öffnet nichts")
                    await klick('#goch-log')
                    check(not await klasse('goch-zeile'), "Tipp auf die Kapsel: Blatt")
                await klick('#goch-mini-knopf'); await pump(1.6)
                await bis("document.documentElement.classList.contains('goch-fort')", lambda x: not x, 6); await pump(0.5)  # Übergabe: Der Vogel fliegt erst hinauf
                f = await ev(frei)
                check(await ev("scrollY") < 5 and not await klasse('goch-angeheftet') and not f['fest'] and not f['amBody'] and f['verdeckt'] == 0, "Tipp auf den kleinen Goch führt zurück: Das Blatt hängt wieder am Ast", f)
                check(await bis("getComputedStyle(document.getElementById('goch-mini')).display", lambda d: d == 'none') == 'none', "der kleine Goch ist weg")
                await klick('#goch-close'); await ev("window.scrollTo(0,1000)"); await pump(0.6)
                # seit dem Begleiter mit Stationen (12.11.2026): Ohne offenes Gespräch begleitet der kleine Goch, ein Blatt gibt es nicht
                check(not await klasse('goch-angeheftet') and await bis("document.documentElement.classList.contains('goch-begleitet') && getComputedStyle(document.getElementById('goch-mini')).display", lambda d: d == 'block') == 'block' and await ev("document.getElementById('goch').hidden"), "Gespräch zu: kein Blatt, der kleine Goch begleitet")

            print("1b. Niedrige Bildschirme: Eingabefeld, Sprachknöpfe und X bleiben auch nach mehreren Antworten im Fenster")
            for breite, hoehe in ((1366, 625), (1440, 720)):
                await send("Emulation.setDeviceMetricsOverride", {"width": breite, "height": hoehe, "deviceScaleFactor": 1, "mobile": False})
                await send("Emulation.setTouchEmulationEnabled", {"enabled": False, "maxTouchPoints": 1})
                lage = """(()=>{const r=i=>document.getElementById(i).getBoundingClientRect(),h=innerHeight;
                  return {x:Math.round(r('goch-close').top),senden:Math.round(h-r('goch-send').bottom),sprache:Math.round(h-r('goch-sprache').bottom),y:Math.round(scrollY),ast:!document.documentElement.classList.contains('goch-angeheftet')};})()"""
                gut = lambda l: l['x'] >= 0 and l['senden'] >= 0 and l['sprache'] >= 0 and l['ast']
                await goto(BASE + q(f'&t=b1b{hoehe}')); await ev("window.scrollTo(0,0)"); await klick('#scene')
                l0 = await bis(lage, gut, 4)
                check(gut(l0), f"{breite} × {hoehe}: beim Öffnen alles im Fenster, Goch bleibt am Ast", l0)
                await ev(FRAGE % 'Was macht das Studio?'); await pump(0.3)
                if await sichtbar('#goch-consent'): await klick('#goch-allow')
                await pump(2.5)
                for _ in range(3): await ev("window.Goch.ask('Woran arbeitet Robin gerade?')"); await pump(1.6)
                l1 = await bis(lage, gut, 4)
                check(gut(l1), f"{breite} × {hoehe}: nach vier Antworten auch", l1)
                check(l1['y'] == l0['y'], "die Seite ist seit dem Öffnen nicht mehr gesprungen", [l0['y'], l1['y']])

            print("2. Handy: kleiner Goch mit Ast")
            await send("Emulation.setDeviceMetricsOverride", {"width": 375, "height": 667, "deviceScaleFactor": 2, "mobile": True})
            await send("Emulation.setTouchEmulationEnabled", {"enabled": True, "maxTouchPoints": 1})
            await goto(BASE + q('&t=b2'))
            await ev("window.__flug = []; new MutationObserver(() => __flug.push(document.getElementById('goch-mini').dataset.flug || 'ruht')).observe(document.getElementById('goch-mini'), { attributes: true, attributeFilter: ['data-flug'] })")
            await ev("window.scrollTo(0,0)"); await klick('#scene')
            await ev("window.scrollTo(0,700)"); await pump(0.3)
            await klick('#goch-laut'); await klick('#goch-stimme-allow'); await pump(0.6)
            check(await klasse('goch-unterwegs') and not await klasse('goch-angeheftet'), "Handy: Mit der Stimme wird das Gespräch zur Leiste (seit 22.11.2026)")
            await fenster_holen(ev, punkt, pump, '#goch-zur-seite')
            check(await klasse('goch-fokus') and not await klasse('goch-angeheftet'), "Handy: Ein Tipp auf die Leiste holt den Gesprächsmodus wie bisher")
            await klick('#goch-zur-seite'); await pump(0.8)
            k = await bis(klein, lambda k: k['ruht'] and k['da'] and k['ast'])
            check(await klasse('goch-unterwegs') and k['da'] and k['ast'] and k['astBisRand'] and k['rand'] == 0 and k['neben'], "kleiner Goch sitzt auf seinem Ast vom rechten Rand, neben der Kapsel", k)
            check(not await ev("document.documentElement.scrollWidth > innerWidth + 1"), "kein seitliches Scrollen")
            check(await ev("__flug.slice(-2)") == ['an', 'ruht'], "der kleine Goch ist angeflogen und sitzt dann", await ev("__flug"))  # davor kann ein abgebrochener Flug der Übergabe stehen (Vollbild holt Goch sofort nach oben)
            check(k['fuesse'], "der Ast liegt unter den Füßen (Lage in Prozent zum Vogel)", k)
            await shot("kleiner_Goch_mit_Ast_Handy")
            # Die Seite bleibt unter dem kleinen Goch bedienbar: Nur der Vogel selbst nimmt Tipps an
            durch = await ev("(()=>{const m=document.getElementById('goch-mini'),a=m.querySelector('.goch-mini-ast').getBoundingClientRect(),v=m.querySelector('.goch-mini-vogel').getBoundingClientRect();const p=(x,y)=>{const e=document.elementFromPoint(x,y);return !!e&&!m.contains(e);};return [p(innerWidth-6,a.top+a.height/2),p(v.left+2,v.top+2),m.contains(document.elementFromPoint(v.left+v.width*.5,v.top+v.height*.5))];})()")
            check(durch == [True, True, True], "Tipps neben dem Vogel gehen an die Seite, der Vogel selbst bleibt antippbar", durch)
            print("2b. Der kleine Goch bewegt den Schnabel, wenn Goch spricht")
            for _ in range(20):
                if await ev("!!document.getElementById('goch-mini').dataset.leben"): break
                await pump(0.25)
            kopf = "(()=>{const m=document.getElementById('goch-mini'),k=[...m.querySelectorAll('[data-kopf]')].find(i=>i.style.opacity==='1');return [m.dataset.schnabel||'', k?k.dataset.kopf:''];})()"
            check(await ev("!!document.getElementById('goch-mini').dataset.leben") and (await ev(kopf))[1] == 'rest', "kleiner Goch hat Körper, Kopf und Schwanz; Schnabel zu", await ev(kopf))
            await ev("window.Goch.ask('Woran arbeitet Robin gerade?')")
            gesehen = set()
            for _ in range(60):
                x = await ev(kopf); gesehen.add(x[1]); await pump(0.08)
                if x[0] != ('zu' if x[1] == 'rest' else x[1]): gesehen.add('ungleich:' + str(x))
            check(('offen' in gesehen or 'halb' in gesehen) and 'rest' in gesehen and not any(g.startswith('ungleich') for g in gesehen), "der Schnabel geht auf und zu, synchron zum großen Goch", sorted(gesehen))
            await pump(3.0)
            check((await ev(kopf))[1] == 'rest', "nach der Antwort ist der Schnabel wieder zu", await ev(kopf))
            k = await bis(klein, lambda k: k['ruht'] and k['da'] and k['ast'])
            check(k['fuesse'] and k['astBisRand'], "auch mit beweglichen Teilen sitzt er auf dem Ast", k)
            await shot("kleiner_Goch_spricht_Handy")
            # Nie zwei Gochs zugleich: Beim Hochscrollen ist der kleine sofort weg, sobald der große ins Bild kommt – ohne Abflug
            await ev("""__flug.length = 0; window.__beide = 0; window.__misst = true; (function bild() { const s = document.getElementById('scene').getBoundingClientRect(), m = document.getElementById('goch-mini');
              if (s.bottom > 2 && s.top < innerHeight - 2 && getComputedStyle(m).display !== 'none' && m.getBoundingClientRect().top < innerHeight && getComputedStyle(document.querySelector('#scene .bird-move')).visibility !== 'hidden') __beide++; if (__misst) requestAnimationFrame(bild); })()""")
            for y in (560, 420, 280, 140, 0):
                await ev(f"window.scrollTo(0,{y})"); await pump(0.25)
            await bis("document.documentElement.classList.contains('goch-fort')", lambda x: not x, 6); await pump(0.6)
            check(await ev("__misst = false, __beide") == 0 and await ev("getComputedStyle(document.getElementById('goch-mini')).display") == 'none', "hochgescrollt: nie beide Gochs zugleich, oben sitzt wieder der große (Übergabe, 12.11.2026)", await ev("__beide"))
            # Gespräch schließen: Die Seite springt zum großen Goch – auch dabei nie beide zugleich
            await ev("window.scrollTo(0,700)"); k = await bis(klein, lambda k: k['ruht'] and k['da'] and k['ast'])
            await ev("""window.__beide = 0; window.__misst = true; (function bild() { const s = document.getElementById('scene').getBoundingClientRect(), m = document.getElementById('goch-mini');
              if (s.bottom > 2 && s.top < innerHeight - 2 && getComputedStyle(m).display !== 'none' && m.getBoundingClientRect().top < innerHeight && getComputedStyle(document.querySelector('#scene .bird-move')).visibility !== 'hidden') __beide++; if (__misst) requestAnimationFrame(bild); })()""")
            await ev("document.getElementById('goch-close').click()"); await pump(1.5)
            await bis("document.documentElement.classList.contains('goch-fort')", lambda x: not x, 6); await pump(0.5)
            check(await ev("__misst = false, __beide") == 0 and await ev("getComputedStyle(document.getElementById('goch-mini')).display") == 'none', "Gespräch geschlossen: der kleine Goch ist weg, nie beide zugleich", await ev("__beide"))
            await ev("window.scrollTo(0,0)"); await bis("document.getElementById('scene').dataset.state", lambda x: x == 'rest'); await klick('#scene'); await klick('#goch-zur-seite'); await pump(0.5)
            print("2c. Reduzierte Bewegung: kein Flug")
            await send("Emulation.setEmulatedMedia", {"features": [{"name": "prefers-reduced-motion", "value": "reduce"}]})
            await ev("__flug.length = 0; window.scrollTo(0,700)"); await pump(0.8)
            k = await ev(klein)
            check(k['da'] and k['fuesse'] and 'an' not in await ev("__flug"), "er erscheint ohne Flug und sitzt auf dem Ast", [k, await ev("__flug")])
            await ev("window.scrollTo(0,0)"); await pump(0.6)
            check(await ev("getComputedStyle(document.getElementById('goch-mini')).display") == 'none' and 'ab' not in await ev("__flug"), "er verschwindet ohne Flug")
            await send("Emulation.setEmulatedMedia", {"features": []})
            await klick('#goch-close')

            print("2d. „Platz machen“ am Handy")
            zw = """(()=>{const z=document.getElementById('goch-zweig'),r=z.getBoundingClientRect(),i=z.querySelector('img');return {da:!z.hidden&&getComputedStyle(z).display!=='none',amRand:Math.round(innerWidth-r.right)===0,breit:Math.round(r.width),bild:!!i&&i.complete&&i.naturalWidth>0,name:z.getAttribute('aria-label')};})()"""
            await goto(BASE + q('&t=b2d'))
            await ev("window.scrollTo(0,0)"); await klick('#scene')
            await klick('#goch-laut'); await klick('#goch-stimme-allow'); await pump(0.6)
            await klick('#goch-zur-seite'); await ev("window.scrollTo(0,700)"); await pump(0.4)
            k = await bis(klein, lambda k: k['ruht'] and k['da'] and k['ast'])
            pk = await ev("(()=>{const b=document.getElementById('goch-platz'),r=b.getBoundingClientRect(),m=document.querySelector('#goch-mini .goch-mini-vogel').getBoundingClientRect();return {text:b.textContent,sichtbar:getComputedStyle(b).display!=='none'&&getComputedStyle(b).opacity==='1',imFenster:r.left>=0&&r.right<=innerWidth,ueberGoch:r.bottom<=m.top+14,hoch:Math.round(r.height)};})()")
            check(pk['text'] == 'Platz machen' and pk['sichtbar'] and pk['imFenster'] and pk['ueberGoch'], "Knopf „Platz machen“ steht über dem kleinen Goch, am Handy immer sichtbar", pk)
            await shot("platz_machen_Knopf_Handy")
            chats0 = len(fake('/_chats'))
            await klick('#goch-platz')
            wort = await bis("(document.querySelector('.goch-platz-wort') || {}).textContent || ''", lambda w: bool(w), 2)
            check(wort == 'Gern. Ich warte oben auf Sie.', "Goch antwortet „Gern. Ich warte oben auf Sie.“", wort)
            await shot("platz_machen_Antwort_Handy")
            await pump(2.0)  # seit 12.11.2026 (Gesprächsleiste): Nur Goch fliegt ab, die Leiste bleibt
            check(not await ev("document.getElementById('goch').hidden") and await klasse('goch-unterwegs'), "das Gespräch bleibt als Leiste offen")
            check(await bis("getComputedStyle(document.getElementById('goch-mini')).display", lambda d: d == 'none') == 'none', "der kleine Goch fliegt ab")
            z1 = await bis(zw, lambda z: z['da'] and z['bild'])
            check(z1['da'] and z1['amRand'] and z1['bild'] and z1['breit'] <= 60 and z1['name'] == 'Goch zurückrufen', "am rechten Rand bleibt nur die Spitze des Zweigs", z1)
            check(abs(await ev("scrollY") - 700) < 3 and len(fake('/_chats')) == chats0 and (await z())['offen'] == 0, "die Seite bleibt, wo sie war; keine Anfrage an den Worker; kein Mikrofon offen", await ev("scrollY"))
            await shot("platz_machen_Zweig_Handy")
            await ev("window.scrollTo(0,0)")
            check(await bis("document.getElementById('goch-zweig').hidden", lambda x: x, 3), "oben wartet der große Goch: kein Zweig")
            await ev("window.scrollTo(0,700)")
            check((await bis(zw, lambda z: z['da']))['da'], "weiter unten ist der Zweig wieder da")
            await klick('#goch-zweig')
            k = await bis(klein, lambda k: k['ruht'] and k['da'] and k['ast'])
            check(await klasse('goch-unterwegs') and not await ev("document.getElementById('goch').hidden") and k['da'] and await ev("document.getElementById('goch-zweig').hidden") and await ev("!sessionStorage.getItem('rjl-goch-platz')"), "Tipp auf den Zweig ruft Goch zurück: Kapsel und kleiner Goch wieder da", k)
            await klick('#goch-platz'); await pump(2.2)
            await goto(BASE + q('&t=b2e&merken=1'))
            await ev("window.scrollTo(0,700)")
            z2 = await bis(zw, lambda z: z['da'] and z['bild'])
            check(z2['da'] and await ev("document.getElementById('goch').hidden") and (await z())['gum'] == 0, "die Bitte gilt weiter nach dem Neuladen und Seitenwechsel: nur der Zweig", z2)
            await ev("window.scrollTo(0,0)"); await bis("document.getElementById('scene').dataset.state", lambda x: x == 'rest'); await klick('#scene')
            check(await ev("!sessionStorage.getItem('rjl-goch-platz')"), "wer Goch selbst antippt, hebt die Bitte auf")
            await klick('#goch-close'); await ev("sessionStorage.clear()")
            print("2e. „Platz machen“ am Rechner")
            await send("Emulation.setDeviceMetricsOverride", {"width": 1280, "height": 800, "deviceScaleFactor": 1, "mobile": False})
            await send("Emulation.setTouchEmulationEnabled", {"enabled": False})
            await goto(BASE + q('&t=b2f'))
            await ev("window.scrollTo(0,0)"); await klick('#scene'); await ev("window.scrollTo(0,1000)")
            k = await bis(klein, lambda k: k['ruht'] and k['da'] and k['ast'])
            check(await klasse('goch-angeheftet') and await ev("getComputedStyle(document.getElementById('goch-platz')).opacity") == '0', "Rechner: Der Knopf ist zunächst unsichtbar")
            await ev("document.getElementById('goch-platz').focus()"); await pump(0.4)
            check(await ev("getComputedStyle(document.getElementById('goch-platz')).opacity") == '1', "mit der Tastatur (Fokus) ist er zu sehen")
            await ev("document.getElementById('goch-platz').click()")
            z3 = await bis(zw, lambda z: z['da'] and z['bild'])
            check(z3['da'] and z3['amRand'] and not await ev("document.getElementById('goch').hidden") and await klasse('goch-zeile') and await ev("getComputedStyle(document.getElementById('goch-mini')).display") == 'none', "Goch fort, Zweig am Rand, die Leiste bleibt", z3)
            await shot("platz_machen_Zweig_Rechner")
            await klick('#goch-zweig')
            k = await bis(klein, lambda k: k['ruht'] and k['da'])
            check(await klasse('goch-angeheftet') and k['da'], "Tipp auf den Zweig: Blatt und kleiner Goch wieder da")
            await klick('#goch-close'); await ev("sessionStorage.clear()")
            await send("Emulation.setDeviceMetricsOverride", {"width": 375, "height": 667, "deviceScaleFactor": 2, "mobile": True})
            await send("Emulation.setTouchEmulationEnabled", {"enabled": True, "maxTouchPoints": 1})

            print("3. Handy: Leiste des Browsers am unteren Rand (simuliert, 80 px)")
            await goto(BASE + q('&t=b3&unten=80'))
            await ev("(()=>{const b=document.createElement('div');b.id='probe-leiste';b.style.cssText='position:fixed;left:8px;right:8px;bottom:6px;height:68px;border-radius:22px;background:rgba(245,245,247,.92);box-shadow:0 2px 12px rgba(0,0,0,.25);z-index:999;pointer-events:none;font:13px sans-serif;display:grid;place-items:center;color:#555';b.textContent='robin.vision';document.body.append(b);})()")
            await ev("window.scrollTo(0,0)"); await klick('#scene')
            await ev("window.scrollTo(0,700)"); await pump(0.3)
            await klick('#goch-mikro-an'); await klick('#goch-stimme-allow'); await pump(0.8)
            rand = lambda: ev("Math.round(innerHeight - document.getElementById('goch').getBoundingClientRect().bottom)")
            check(await rand() >= 80, "großer Goch: Das Blatt endet über der Leiste", await rand())
            await shot("leiste_unten_fokus_Handy")
            await klick('#goch-zur-seite'); await pump(0.8)
            k = await bis(klein, lambda k: k['ruht'] and k['da'] and k['ast'])
            check(await klasse('goch-unterwegs') and await rand() >= 80, "Begleitleiste endet über der Leiste des Browsers", await rand())
            pause = await ev("(()=>{const r=document.getElementById('goch-l-mikro').getBoundingClientRect();return Math.round(innerHeight-r.bottom);})()")
            check(pause >= 80 and await sichtbar('#goch-l-mikro'), "der Mikrofon-Schalter der Leiste liegt ganz über der Leiste des Browsers", pause)
            check(k['da'] and k['neben'] and k['astBisRand'], "kleiner Goch sitzt auf seinem Ast neben der Kapsel", k)
            await shot("leiste_unten_begleiter_Handy")
            await klick('#goch-close')
            check(console == [], "keine Skriptfehler", console[:3])
    finally:
        proc.terminate()
        # Das Temp-Profil dieses Laufs wieder löschen (12.11.2026: Über viele Läufe lief sonst die Platte voll)
        try: proc.wait(timeout=5)
        except Exception: proc.kill()
        shutil.rmtree(profile, ignore_errors=True)

asyncio.run(main())
print('\n' + ('ALLE PRÜFUNGEN BESTANDEN' if not failures else f'{len(failures)} FEHLER: ' + '; '.join(failures)))
sys.exit(1 if failures else 0)

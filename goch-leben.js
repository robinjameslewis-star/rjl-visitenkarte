// Goch lebt (Robin, 24.10.2026): Kopf und Schwanz sind eigene Teile aus der Sitzpose (tools/figur-teile.py, figur.json
// animation.teile). Die Seite bewegt sie einzeln: Kopfdrehen mit Pausen, Knicksen mit Schwanzzucken, Blinzeln, leises Atmen.
// Seit 28.12.2026 (Robin) weich: Jede Bewegung ist eine Feder, die sanft anläuft und ausschwingt, statt eines festen Rucks;
// dazwischen sitzt Goch still. Schnabel und Blinzeln wechseln nur den Kopf. Nur transform, translate
// und opacity (Grafikkarte, kein Video). Die Teile laden erst, wenn Goch sitzt (rund 90 KB, Schnabelköpfe erst mit der
// Stimme); bis dahin, ohne Skript und bei reduzierter Bewegung bleibt die Sitzpose. Startseite: baut sich selbst in
// #scene; Messegerät: figur.js ruft GochLeben.bauen.
(() => {
  'use strict';
  const ruhig = matchMedia('(prefers-reduced-motion: reduce)');
  const zufall = (a, b) => a + Math.random() * (b - a);
  // Posen aus figur.json und ihre Namen in der Szene (wie NAMEN in figur.js)
  const NAMEN = { sitzend: 'rest', 'schnabel-halb': 'halb', 'schnabel-offen': 'offen', blinzelnd: 'blinzeln' };

  // Eigene Regeln, damit Startseite und Messegerät dieselben haben. Die Füße bleiben beim Knicksen und Atmen auf dem
  // Ast (Drehpunkt auf der Fußlinie).
  function regeln() {
    if (document.getElementById('goch-leben-css')) return;
    const s = document.createElement('style');
    s.id = 'goch-leben-css';
    s.textContent = `
.leben { position: absolute; left: 0; top: 0; width: 100%; display: none; pointer-events: none; transform-origin: 44% 94%; }
.leben[data-an] { display: block; animation: leben-atmen 2.1s ease-in-out infinite alternate; }
.leben-knicks, .leben-glied, .leben-teil { position: absolute; left: 0; top: 0; width: 100%; height: 100%; max-width: none; }
.leben-knicks { transform-origin: 44% 94%; }
.leben-knicks, .leben-glied { will-change: transform; }
.leben-teil { opacity: 1; }
.leben-teil[data-kopf="blinzeln"] { transition: opacity 60ms ease-in-out; }
.leben-koerper { clip-path: inset(0 0 2.5% 0); }
@keyframes leben-atmen { to { transform: scaleY(1.008) scaleX(.998); } }
@media (prefers-reduced-motion: reduce) { .leben { display: none !important; } }`;
    document.head.append(s);
  }

  // Eine Feder mit sanftem Anlauf: Erst wird das Ziel geglättet (`lauf`, Sekunden), dann folgt ihm die Feder. omega: Tempo,
  // daempfung: 1 kommt ohne Nachschwingen an, darunter schwingt sie nach. genug: ab dieser Abweichung steht sie still.
  const feder = (omega, daempfung, lauf, genug) => ({ x: 0, v: 0, z: 0, ziel: 0, omega, daempfung, lauf, genug });
  function schritt(f, dt) {
    f.z += (f.ziel - f.z) * Math.min(1, dt / f.lauf);
    f.v += (f.omega * f.omega * (f.z - f.x) - 2 * f.daempfung * f.omega * f.v) * dt;
    f.x += f.v * dt;
  }
  const still = f => Math.abs(f.ziel - f.x) < f.genug && Math.abs(f.v) < f.genug * f.omega;
  const grenze = (x, w) => Math.max(-w, Math.min(w, x));

  // Baut die Teile in `ziel` (Element über der Sitzpose, gleiche Breite). basis: Ordner des Figurenpakets.
  // sitzt(): darf sich die Figur gerade bewegen (Startseite: nicht im Flug). bereit(): Teile geladen, Sitzpose ausblenden.
  // federt: Elemente, die Vogel und Ast zusammen tragen; sie geben beim Knicks und im Wind gemeinsam nach.
  function bauen({ ziel, basis, teile, breite, hoehe, sitzt = () => true, bereit = () => {}, federt = [] }) {
    regeln();
    const pz = (v, gesamt) => (v / gesamt * 100).toFixed(3) + '%';
    const ordner = basis + teile.ordner;
    const huelle = document.createElement('span');
    huelle.className = 'leben'; huelle.setAttribute('aria-hidden', 'true');
    huelle.style.aspectRatio = breite + ' / ' + hoehe;
    const knicks = document.createElement('span'); knicks.className = 'leben-knicks';
    const bild = (datei, klasse) => {
      const i = document.createElement('img');
      i.className = 'leben-teil' + (klasse ? ' ' + klasse : ''); i.alt = ''; i.decoding = 'async'; i.draggable = false;
      i.dataset.src = ordner + datei;
      return i;
    };
    const glied = (name, cfg) => {
      const g = document.createElement('span');
      g.className = 'leben-glied leben-' + name;
      g.style.transformOrigin = pz(cfg.drehpunkt[0], breite) + ' ' + pz(cfg.drehpunkt[1], hoehe);
      return g;
    };
    const koerper = bild(teile.koerper, 'leben-koerper');
    const schwanz = glied('schwanz', teile.schwanz); schwanz.append(bild(teile.schwanz.datei));
    const kopf = glied('kopf', teile.kopf);
    const koepfe = {};
    for (const [pose, datei] of Object.entries(teile.kopf.posen || {})) {
      if (!NAMEN[pose]) continue;
      const i = bild(datei); i.dataset.kopf = NAMEN[pose]; i.style.opacity = NAMEN[pose] === 'rest' ? '1' : '0';
      kopf.append(koepfe[NAMEN[pose]] = i);
    }
    knicks.append(koerper, schwanz, kopf);
    huelle.append(knicks);
    ziel.append(huelle);

    const W = teile.kopf.winkel || 6, WS = teile.schwanz.winkel || 8;
    let aktiv = false, an = false, timer = 0, basisWinkel = 0, lauscht = false, spricht = false, leiseSeit = 0, gewendet = 0;
    const KOPF_TEMPO = 15;
    const F = {
      kopf: feder(KOPF_TEMPO, .78, .055, .01),      // Grad; gut 0,3 s bis zum neuen Blick
      neigung: feder(7, .9, .09, .005),     // Grad; der Körper folgt dem Kopf ein wenig und etwas später
      schwanz: feder(17, .55, .04, .01),    // Grad; schwingt einmal nach
      hocke: feder(13, .62, .05, .001),     // Knicks: 0 steht, 1 geduckt
      wind: feder(3, .9, .2, .00005),       // Anteil der Vogelbreite
      ast: feder(9.5, .22, .06, .00005),    // Anteil der Vogelbreite; wippt aus
    };
    // Alle Federn in einem Bild: Vogel und Ast bekommen denselben Weg (`translate`, damit transform von Flug und Landung
    // unberührt bleibt), die Füße bleiben also genau auf dem Ast. Steht alles still, läuft nichts.
    let laeuft = 0, zuletzt = 0, breitePx = 0;
    function malen() {
      kopf.style.transform = 'rotate(' + grenze(F.kopf.x, W).toFixed(2) + 'deg)';
      schwanz.style.transform = 'rotate(' + grenze(F.schwanz.x, WS).toFixed(2) + 'deg)';
      knicks.style.transform = `rotate(${F.neigung.x.toFixed(3)}deg) scaleY(${(1 - .036 * F.hocke.x).toFixed(4)}) skewX(${(1.1 * F.hocke.x).toFixed(3)}deg)`;
      const weg = F.ast.x ? '0 ' + (F.ast.x * breitePx).toFixed(2) + 'px' : '';
      federt.forEach(e => { if (e) e.style.translate = weg; });
    }
    function lauf(jetzt) {
      let rest = Math.min(.05, Math.max(0, jetzt - zuletzt) / 1000); zuletzt = jetzt;
      F.neigung.ziel = F.kopf.ziel * .03; // mehr, und die Füße verlassen ihren Platz auf dem Ast
      for (; rest > 0; rest -= 1 / 240) {
        F.ast.ziel = F.hocke.x * .009 + F.wind.x;
        Object.values(F).forEach(f => schritt(f, Math.min(rest, 1 / 240)));
      }
      const fertig = Object.values(F).every(still);
      if (fertig) Object.values(F).forEach(f => { f.x = f.z = f.ziel; f.v = 0; });
      if (fertig && !F.hocke.ziel && !F.wind.ziel) F.ast.x = F.ast.z = F.ast.ziel = 0;
      malen();
      laeuft = fertig ? 0 : requestAnimationFrame(lauf);
    }
    function los() { if (!laeuft) { zuletzt = performance.now(); breitePx = huelle.offsetWidth; laeuft = requestAnimationFrame(lauf); } }
    const kopfWinkel = grad => { F.kopf.ziel = grenze(grad, W); los(); };
    const schwanzWinkel = grad => { F.schwanz.ziel = grenze(grad, WS); los(); };
    const laden = img => {
      if (!img.getAttribute('src')) img.src = img.dataset.src;
      return img.decode ? img.decode().catch(() => {}) : Promise.resolve();
    };
    const darf = () => aktiv && an && !ruhig.matches && !document.hidden && sitzt();

    // Ruheverhalten: alle ein bis drei Sekunden eine kleine Handlung – meist ein neuer Blick (weich hin, dann still),
    // manchmal ein Knicks mit gehobenem Schwanz, ein Schwanzzucken oder ein Blinzeln, oft gar nichts.
    function takt() {
      clearTimeout(timer);
      if (!an) return;
      timer = setTimeout(() => { if (darf() && !spricht && !lauscht) handlung(); takt(); }, zufall(900, 3200));
    }
    function handlung() {
      const r = Math.random();
      if (r < .48) { basisWinkel = Math.random() < .3 ? 0 : zufall(-W, W * .6); kopfWinkel(basisWinkel); }
      else if (r < .64) knicksen();
      else if (r < .82) schwanzZucken(Math.random() < .3);
      else if (r < .94) blinzeln();
    }
    function blinzeln() {
      if (!steuerung.kopf('blinzeln')) return;
      setTimeout(() => { if (!spricht) steuerung.kopf('rest'); }, 130);
    }
    // Hebt er ab, endet Knicks und Nachgeben sofort
    let windT = 0, stoss = [], knicksT = [];
    function ruhe() {
      [...stoss, ...knicksT].forEach(clearTimeout); delete knicks.dataset.knickst;
      [F.hocke, F.schwanz, F.wind, F.ast].forEach(f => { f.x = f.v = f.z = f.ziel = 0; });
      malen();
    }
    // Ein leiser Windstoß, alle 8 bis 16 Sekunden; beim Sprechen und Zuhören ruht der Ast
    function wind() {
      clearTimeout(windT);
      if (!an || !federt.length) return;
      windT = setTimeout(() => {
        if (darf() && !spricht && !lauscht) stoss = [[0, .0035], [1100, -.0022], [2100, .001], [2900, 0]].map(([ms, z]) => setTimeout(() => { F.wind.ziel = z; los(); }, ms));
        wind();
      }, zufall(8000, 16000));
    }
    function knicksen() {
      knicksT.forEach(clearTimeout);
      knicks.dataset.knickst = '1'; F.hocke.ziel = 1; schwanzWinkel(-WS * .9);
      knicksT = [setTimeout(() => { delete knicks.dataset.knickst; F.hocke.ziel = 0; los(); }, 210), setTimeout(() => schwanzWinkel(0), 290)];
    }
    function schwanzZucken(doppelt) {
      schwanzWinkel(-zufall(WS * .5, WS * .9));
      setTimeout(() => { schwanzWinkel(0); if (doppelt) setTimeout(() => schwanzZucken(false), 330); }, 190);
    }

    const steuerung = {
      // Körper, Schwanz und Kopf laden; danach übernehmen die Teile die Sitzpose
      async laden() {
        await Promise.all([koerper, schwanz.firstChild, koepfe.rest, koepfe.blinzeln].filter(Boolean).map(laden));
        if (!koerper.naturalWidth || !koepfe.rest || !koepfe.rest.naturalWidth) return false;
        aktiv = true; huelle.dataset.an = '1'; bereit();
        return true;
      },
      // Schnabel- und Blinzelköpfe (erst mit der Stimme, goch-stimme.js posenLaden)
      posenLaden() { Object.values(koepfe).forEach(laden); },
      aktiv: () => aktiv,
      ruhe,
      start() { an = true; takt(); wind(); },
      stopp() { an = false; clearTimeout(timer); clearTimeout(windT); ruhe(); kopfWinkel(0); schwanzWinkel(0); },
      // Kopf in einer Pose zeigen ('rest', 'halb', 'offen', 'blinzeln'); false, wenn es den Kopf (noch) nicht gibt
      kopf(pose) {
        const img = koepfe[pose];
        if (!aktiv || !img || !img.complete || !img.naturalWidth) return false;
        // Beim Blinzeln bleibt der offene Kopf darunter stehen: Das Lid blendet weich darüber, ohne dass der Hals durchscheint
        Object.values(koepfe).forEach(i => { i.style.opacity = i === img || (pose === 'blinzeln' && i === koepfe.rest) ? '1' : '0'; });
        return true;
      },
      // Beim Sprechen (je Bild, solange die Stimme spielt) ruht der Kopf, statt mit den Silben zu nicken (Robin, 30.12.2026).
      // Nur in einer Sprechpause und höchstens alle fünf Sekunden wendet er sich langsam um ein, zwei Grad.
      stimme(rms) {
        if (!darf()) return;
        const jetzt = performance.now();
        if (!spricht) { spricht = true; gewendet = jetzt; leiseSeit = 0; F.kopf.omega = 5; kopfWinkel(basisWinkel * .4); }
        if (rms >= .02) leiseSeit = 0;
        else if (!leiseSeit) leiseSeit = jetzt;
        else if (jetzt - leiseSeit > 250 && jetzt - gewendet > 5000) { gewendet = jetzt; kopfWinkel(zufall(-1.6, 1.2)); }
      },
      ende() { spricht = false; F.kopf.omega = KOPF_TEMPO; if (aktiv) kopfWinkel(lauscht ? -W * .7 : basisWinkel * .4); },
      // Zuhören: Kopf aufmerksam leicht gesenkt
      lauschen(ja) { lauscht = !!ja; if (aktiv && !ruhig.matches) kopfWinkel(lauscht ? -W * .7 : 0); },
    };
    return steuerung;
  }

  // Steuerung für eine Szene oder Bühne (goch-stimme.js, goch-audio.js); Startseite und figur.js hängen sie dort an
  const fuer = el => { for (let e = el; e; e = e.parentElement) if (e.__gochLeben) return e.__gochLeben; return null; };

  window.GochLeben = { bauen, fuer };

  // Startseite: in die Szene über der Sitzpose; Teile laden, sobald Goch gelandet ist
  const scene = document.getElementById('scene'), tilt = scene && scene.querySelector('.bird-tilt');
  if (!scene || !tilt || ruhig.matches) return;
  const wurzel = window.RJLWurzel || ''; // Unterseiten: Adresse der Wurzel (goch-seite.js)
  fetch(wurzel + 'figuren/goch/figur.json').then(r => r.ok ? r.json() : null).then(figur => {
    const a = figur && figur.animation, t = a && a.teile, s = a && a.posen && a.posen.sitzend;
    if (!t || !s) return;
    const leben = bauen({ ziel: tilt, basis: wurzel + 'figuren/goch/', teile: t, breite: s.breite, hoehe: s.hoehe,
      sitzt: () => scene.dataset.state === 'rest', federt: [scene.querySelector('.bird-move'), scene.querySelector('.branch')],
      // war die Stimme schon vor der Landung an (ganze Schnabelposen angefordert), gleich auch die Schnabelköpfe laden
      bereit: () => { scene.dataset.leben = '1'; if (scene.querySelector('.bird-mund[src]')) leben.posenLaden(); } });
    scene.__gochLeben = leben;
    // Zuhören (goch-stimme.js setzt data-lauscht, solange keine eigene Pose dafür da ist)
    // Hebt er ab, endet das Nachgeben sofort: Der Flug beginnt immer genau auf dem Ast
    new MutationObserver(() => { if (scene.dataset.state !== 'rest') leben.ruhe(); }).observe(scene, { attributes: true, attributeFilter: ['data-state'] });
    new MutationObserver(() => leben.lauschen(!!scene.dataset.lauscht)).observe(scene, { attributes: true, attributeFilter: ['data-lauscht'] });
    let gestartet = false;
    const los = () => {
      if (gestartet || scene.dataset.state !== 'rest') return;
      gestartet = true; beobachter.disconnect();
      leben.laden().then(ok => { if (ok) leben.start(); });
    };
    const beobachter = new MutationObserver(los);
    beobachter.observe(scene, { attributes: true, attributeFilter: ['data-state'] });
    los();
  }).catch(() => {});
})();

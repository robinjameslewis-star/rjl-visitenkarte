// Prüft den Schalter „Startseite – Landschaft“ ohne Worker: applyLandscape (worker/src/admin.js) auf der echten
// index.html und ob die Startseite in sich stimmig ist – die Bildpfade von Vogel und Ast passen zu data-landschaft
// (sonst blitzt beim Laden erst der lange und dann der kurze Ast auf).
//   node tests/site_test.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { applyLandscape } from "../worker/src/admin.js";
let fails = 0;
const check = (ok, label, detail = "") => { console.log((ok ? "  ok   " : "  FEHLT ") + label + (detail ? ` (${detail})` : "")); if (!ok) fails++; };
const root = new URL("..", import.meta.url).pathname;
const html = readFileSync(root + "index.html", "utf8");
const scene = h => (h.match(/<button class="scene"[\s\S]*?<\/button>/) || [""])[0];
const paths = h => [...scene(h).matchAll(/ (?:src|data-src)="([^"]+)"/g)].map(m => m[1]);
const spaet = h => [...scene(h).matchAll(/data-src-spaet="([^"]+)"/g)].map(m => m[1]); // Schnabelposen, erst beim Sprechen geladen
const state = h => (h.match(/data-landschaft="(an|aus)"/) || [])[1];
const branchWidth = h => +(scene(h).match(/ast\.webp"[^>]*?width="(\d+)"/) || [])[1];
const preloads = h => [...h.matchAll(/<link rel="preload" as="image" href="([^"]+)"/g)].map(m => m[1]);

// 1. Die Startseite, wie sie liegt
const s = state(html), p = paths(html);
check(s === "an" || s === "aus", "data-landschaft am <body> gesetzt", s);
check(p.length === 6, "Szene enthält sechs Bilder (Vogel, vier Flugposen, Ast)", p.length);
// Ordner der Szene (seit 23.10.2026): Ast in assets/, Vogel im Figurenpaket figuren/goch/bilder/, je mit bestand/ ohne Landschaft
const isBestand = x => /^(?:assets|figuren\/[a-z0-9-]+\/bilder)\/bestand\//.test(x);
const isLive = x => /^(?:assets|figuren\/[a-z0-9-]+\/bilder)\/(?!bestand\/)/.test(x);
const bestand = p.filter(isBestand).length;
check(s === "aus" ? bestand === 6 : bestand === 0, `Bildpfade passen zum Schalter „${s}“`, `${bestand} × …/bestand/`);
check(p.filter(x => x.startsWith("figuren/goch/bilder/")).length === 5 && p.filter(x => x.startsWith("assets/")).length === 1, "Vogel aus dem Figurenpaket, Ast aus assets/", p.join(", "));
check(branchWidth(html) === (s === "aus" ? 1153 : 2800), "Astbreite passt zum Schalter", branchWidth(html));
const pre = preloads(html);
// Seit 03.12.2026 lädt der <head> nur noch die Sitzpose vor. Die vier Flugposen fordert bird-flight.js erst an, wenn der Ast
// geladen ist, spätestens beim load-Ereignis (vorher je zwei preload-Zeilen mit media für Handy und Original, rund 290 KB vor dem ersten vollständigen
// Bild am Handy); geflogen wird weiter erst, wenn alle vier dekodiert sind (tests/bird-flight.test.cjs).
check(pre.length >= 1 && pre.every(x => p.includes(x)) && !pre.some(x => /flugpose-/.test(x)), "Vorabladen im <head> nennt nur Bilder der Szene, keine Flugpose", pre.join(", "));
check(/astBild\.addEventListener\('load', beginnen/.test(readFileSync(root + "bird-flight.js", "utf8")) && /window\.addEventListener\('load', beginnen\)/.test(readFileSync(root + "bird-flight.js", "utf8")), "Flugposen laden erst nach dem Ast, spätestens beim load-Ereignis (bird-flight.js)");
// Ast mit kleineren Fassungen (srcset, 03.12.2026): nur mit Landschaft; ohne ruht die Liste in data-srcset-landschaft
const srcset = h => ((scene(h).match(/ srcset="([^"]+)"/) || [])[1] || "").split(",").map(x => x.trim().split(" ")[0]).filter(Boolean);
check(s !== "an" || (srcset(html).length === 3 && srcset(html).every(x => /^assets\/ast(-\d+)?\.webp$/.test(x) && (() => { try { return readFileSync(root + x).length > 1000; } catch { return false; } })())), "Ast: srcset mit drei vorhandenen Fassungen", srcset(html).join(", "));

// 2. Umschalten in beide Richtungen
const on = applyLandscape(html, "an"), off = applyLandscape(on, "aus");
check(state(on) === "an" && [...paths(on), ...preloads(on)].every(isLive) && branchWidth(on) === 2800, "an: ohne bestand/ (Szene und Vorabladen), Ast 2800 px");
check(state(off) === "aus" && [...paths(off), ...preloads(off)].every(isBestand) && branchWidth(off) === 1153, "aus: …/bestand/ (Szene und Vorabladen), Ast 1153 px");
check([...paths(off), ...preloads(off)].every(x => { try { readFileSync(root + x); return true; } catch { return false; } }) && [...paths(on), ...preloads(on)].every(x => { try { readFileSync(root + x); return true; } catch { return false; } }), "alle Bildpfade beider Fassungen gibt es als Datei");
check(spaet(html).length === 3 && spaet(on).every(isLive) && spaet(off).every(isBestand) && [...spaet(on), ...spaet(off)].every(x => { try { readFileSync(root + x); return true; } catch { return false; } }), "Schnabelposen und Blinzeln schalten mit (data-src-spaet) und liegen als Datei vor");
check(/'data-src-spaet'/.test(readFileSync(root + "landscape.js", "utf8")), "landscape.js tauscht auch die Schnabelposen");
check(applyLandscape(html, s) === html && applyLandscape(on, "an") === on, "Umschalten auf den bestehenden Zustand ändert nichts");
check((s === "aus" ? off : on) === html, "Rundreise an → aus liefert die Datei unverändert zurück");
check(!/ srcset="/.test(scene(off)) && / data-srcset-landschaft="/.test(scene(off)) && srcset(on).length === 3, "aus: srcset des langen Asts ruht in data-srcset-landschaft, an: wieder da");
const rest = h => h.replace(scene(h), "").replace(/<link rel="preload" as="image"[^>]*>/g, "").replace(/data-landschaft="(an|aus)"/, "").replace(/ data-landschaft-satz="[a-z0-9-]*"/, "");
check(rest(on) === rest(html), "außerhalb von Szene, Vorabladen und Schalter bleibt alles unberührt");
// Übergang: Die neue Redaktion schaltet auch eine Startseite mit den alten Pfaden (alles in assets/) richtig um –
// wichtig, wenn der Worker vor der Startseite deployt wird.
const alt = html.replaceAll("figuren/goch/bilder/", "assets/"), altAus = applyLandscape(alt, "aus");
check(paths(altAus).every(x => x.startsWith("assets/bestand/")) && paths(applyLandscape(altAus, "an")).every(x => x.startsWith("assets/") && !x.includes("bestand/")), "Übergang: alte Pfade (alles in assets/) werden ebenfalls umgeschaltet");
check(applyLandscape("<body data-landschaft=\"aus\"><p>kein Vogel</p>", "an") === "<body data-landschaft=\"an\"><p>kein Vogel</p>", "ohne Szene wird nur das Attribut gesetzt");

// 2b. Welcher Satz (data-landschaft-satz): gesetzt, gewechselt, nachgerüstet
const satz = h => (h.match(/data-landschaft-satz="([a-z0-9-]*)"/) || [])[1];
check(satz(html) === "burgberg-herbst", "Startseite nennt den Satz burgberg-herbst", satz(html));
check(satz(applyLandscape(html, "an", "meer")) === "meer" && satz(applyLandscape(html, "aus")) === "burgberg-herbst", "Satz wechselt mit, bleibt ohne Angabe erhalten");
check(applyLandscape("<body data-landschaft=\"aus\">", "an", "meer") === "<body data-landschaft=\"an\" data-landschaft-satz=\"meer\">", "fehlendes Satz-Attribut wird ergänzt");
const setJson = JSON.parse(readFileSync(root + "assets/landschaften/burgberg-herbst/landschaft.json", "utf8"));
check(setJson.ebenen.herbst.ferne && setJson.ebenen.herbst.krone && ["ferne-herbst-1400.webp", "ferne-herbst-800.webp", "krone-herbst-1000.webp", "krone-herbst-560.webp"].every(f => { try { readFileSync(root + "assets/landschaften/burgberg-herbst/" + f); return true; } catch { return false; } }), "Satz burgberg-herbst: Beschreibung und Dateien vorhanden");
// Talebenen („Ein Tal“): im Datenmodell, im Satz für Herbst und Winter, jede Datei unter ihrem Budget
const landscapeApi = createRequire(import.meta.url)(root + "landscape.js");
const TAL = ["mitte", "hang", "grund"];
check(TAL.every(e => landscapeApi.LAYERS[e] && String(landscapeApi.LAYERS[e].sizes) === "1400,900" && landscapeApi.LAYERS[e].budget === 200000), "landscape.js kennt die Talebenen mitte, hang, grund (1400/900, 200 KB)");
check(landscapeApi.normalizeSet({ ebenen: { herbst: { hang: { bytes: 5 }, fremd: { bytes: 5 } } } }).ebenen.herbst.hang.bytes === 5 && !landscapeApi.normalizeSet({ ebenen: { herbst: { fremd: { bytes: 5 } } } }).ebenen.herbst, "normalizeSet behält Talebenen und verwirft Unbekanntes");
{ const n = landscapeApi.normalizeSet({ ...landscapeApi.normalizeSet({ falter: 3, blaetter: { sommer: "falter" } }), name: "x", blaetter: { sommer: "falter" } });
  check(n.falter === 3 && n.blaetter.sommer === "falter" && landscapeApi.PARTICLES.falter === "butterfly" && landscapeApi.normalizeSet({ falter: 99 }).falter === 5, "Schmetterlinge überstehen das Speichern in der Redaktion"); }
const talFehlt = [];
for (const jahr of ["herbst", "winter"]) for (const e of TAL) {
  if (!(setJson.ebenen[jahr] || {})[e]) talFehlt.push(`${e}-${jahr}: kein Eintrag`);
  for (const w of landscapeApi.LAYERS[e].sizes) {
    let bytes = -1; try { bytes = readFileSync(root + `assets/landschaften/burgberg-herbst/${e}-${jahr}-${w}.webp`).length; } catch {}
    if (bytes < 1000 || bytes > landscapeApi.LAYERS[e].budget) talFehlt.push(`${e}-${jahr}-${w}.webp: ${bytes} Bytes`);
    else if (w === landscapeApi.LAYERS[e].sizes[0] && setJson.ebenen[jahr][e] && setJson.ebenen[jahr][e].bytes !== bytes) talFehlt.push(`${e}-${jahr}: Beschreibung nennt ${setJson.ebenen[jahr][e].bytes}, Datei hat ${bytes}`);
  }
}
check(!talFehlt.length, "Satz burgberg-herbst: Talebenen für Herbst und Winter vorhanden, unter Budget, Beschreibung stimmt", talFehlt.join("; "));

// 3. landscape.js tauscht zur Laufzeit in beide Richtungen (dasselbe Muster wie im Skript)
const js = readFileSync(root + "landscape.js", "utf8");
check(/use\(true\)/.test(js) && /use\(false\)/.test(js), "landscape.js kennt beide Richtungen (use(true) = bestand/, use(false))");
const pattern = new RegExp((js.match(/SCENE_PATH = \/(.+)\/;/) || [])[1] || "^$");
const m1 = "figuren/goch/bilder/bestand/vogel.webp".match(pattern), m2 = "assets/ast.webp".match(pattern);
check(m1 && m1[1] === "figuren/goch/bilder/" && m1[2] === "vogel.webp" && m2 && m2[1] === "assets/" && m2[2] === "ast.webp", "Pfadmuster trennt Ordner und Dateinamen ab (Figurenpaket und assets/)");

// Nachtfarben der Unterseiten vor dem ersten Bild (12.11.2026): Der Seitenrahmen trägt wörtlich die Palette der Startseite und
// dieselbe Fassung von landscape.js; jede gebaute Seite mit Goch lädt sie im Kopf und ruft prepare() gleich dort (seit 13.11.2026: Stehen die
// Nachtfarben erst mit dem ersten Skript im <body>, hat WebKit das <body> unter Last schon in Tagfarben berechnet – ein Bild
// lang Tagpapier auf werkzeuge/) und noch einmal als Erstes im <body>.
{
  const { NACHT_CSS, LANDSCHAFT_SKRIPT, GOCH_SKRIPT } = await import("../worker/src/kopf.js");
  const glatt = t => t.replace(/\s+/g, " ").trim();
  const a = html.indexOf(":root {\n    --nacht: 0;"), b = html.indexOf(".landscape-on body, .landscape-on .consent-banner");
  check(a > 0 && b > a && glatt(NACHT_CSS).startsWith(glatt(html.slice(a, b))), "Seitenrahmen: Palette gleich der der Startseite (worker/src/kopf.js, NACHT_CSS)");
  check(html.includes(`<script src="${LANDSCHAFT_SKRIPT}"></script>`), "Seitenrahmen: dieselbe Fassung von landscape.js wie die Startseite", LANDSCHAFT_SKRIPT);
  const { execFileSync } = await import("node:child_process");
  const seiten = execFileSync("git", ["grep", "-l", "goch-seite.js", "--", "*.html"], { cwd: root, encoding: "utf8" }).trim().split("\n").filter(f => f !== "index.html");
  const schlecht = seiten.filter(f => { const h = readFileSync(root + f, "utf8"), up = "../".repeat(f.split("/").length - 1);
    const kopf = h.slice(0, h.indexOf("</head>")), body = h.slice(h.indexOf("<body"));
    return !(kopf.includes(`<script src="${up}${LANDSCHAFT_SKRIPT}"></script>\n<script>window.RJLLandscape?.prepare();</script>`) && kopf.includes("--paper-night") && /^<body[^>]*>\n<script>window\.RJLLandscape\?\.prepare\(\);<\/script>/.test(body) && h.includes(`${up}${GOCH_SKRIPT}`)); });
  check(seiten.length >= 26 && !schlecht.length, `alle ${seiten.length} Unterseiten mit Goch: Palette im Stil, landscape.js und prepare() im Kopf, prepare() auch als Erstes im <body>`, schlecht.join(", "));
}

console.log(fails ? `\n${fails} Prüfung(en) fehlgeschlagen.` : "\nStartseite und Schalter in Ordnung.");
process.exit(fails ? 1 : 0);

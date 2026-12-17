// Auffindbarkeit, Standarddateien und Anrede (Robin, 16.10.2026): Kopfdaten der Startseite, strukturierte Daten, sitemap.xml
// passt zu Beiträgen und Werkzeugen, robots.txt, 404-Seite, security.txt, Favicon an der Wurzel, Bild zum Teilen; alle deutschen
// Besuchertexte in der Sie-Form (Startseite, Worker, Gochs Profil); Kalender-Hinweis im Termin-Abschnitt. Kein Netz.
//   node tests/auffindbarkeit_test.mjs
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { parsePost, POSTS_DIR } from "../worker/src/blog.js";
import { WERKZEUGE } from "../worker/src/werkzeug.js";

let fails = 0;
const check = (ok, label, detail = "") => { console.log((ok ? "  ok   " : "  FEHLT ") + label + (detail ? ` (${detail})` : "")); if (!ok) fails++; };
const root = new URL("..", import.meta.url).pathname;
const lesen = p => readFileSync(root + p, "utf8");
const html = lesen("index.html");

console.log("Startseite: Kopfdaten");
// Titel wie vor dem 21.11.2026 (Robin: „robin.vision - werkzeuge und workshops bleibt“)
check(html.includes("<title>robin.vision – Werkzeuge und Workshops für Unternehmen und Kanzleien</title>") && html.includes('<meta property="og:title" content="robin.vision – Werkzeuge und Workshops für Unternehmen und Kanzleien">') && /og:site_name" content="robin\.vision"/.test(html), "Titel mit Marke robin.vision, nennt Werkzeuge und Workshops");
check(/<link rel="canonical" href="https:\/\/robin\.vision\/">/.test(html), "canonical");
check(["de", "en", "x-default"].every(l => html.includes(`hreflang="${l}"`)), "hreflang de, en, x-default");
check(/property="og:title"/.test(html) && /property="og:image" content="https:\/\/robin\.vision\/assets\/teilen\.jpg"/.test(html) && existsSync(root + "assets/teilen.jpg"), "Open Graph mit Bild zum Teilen, Bild vorhanden");
const ld = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1]));
check(ld.length === 1 && ld[0]["@graph"].some(e => e["@type"] === "Person") && ld[0]["@graph"].some(e => e["@type"] === "WebSite"), "JSON-LD: Person und WebSite, gültiges JSON");
check(/application\/rss\+xml/.test(html), "Feeds im Kopf angekündigt");

console.log("Startseite: Aufbau");
const pos = id => html.indexOf(`id="${id}"`);
// Option B (Robin, 23.10.2026): Workshops direkt nach den Werkzeugen, Hinweis für Anbieter ganz unten
check(pos("werkzeuge") > 0 && pos("werkzeuge") < pos("workshops") && pos("workshops") < pos("blog") && pos("blog") < pos("newsletter") && pos("newsletter") < pos("ueber-mich") && pos("ueber-mich") < pos("kontakt") && pos("kontakt") < pos("nachricht") && pos("nachricht") < pos("anbieter"),
  "Reihenfolge: Werkzeuge, Workshops, Impulse, Newsletter, Über mich, Termin, Nachricht, Hinweis für Anbieter");
check(!html.includes('class="claim"') && html.includes('<p class="kernzeile" data-i18n="kernzeile">Ich baue und finde KI-Lösungen für Kanzleien und Unternehmen – und zeige, wie man damit arbeitet.</p>') && !html.includes('class="saeulen"') && /class="cta-primary"[^>]*data-href-en="werkzeuge\/en\/"/.test(html) && /class="cta-secondary"[^>]*data-href-en="workshops\/en\/"/.test(html), "Einstieg mit Kernzeile, Werkzeugen und Workshops über der Falz, Ziele je Sprache; keine Kacheln (Robin, 21.11.2026)");
const booking = (html.match(/<div class="booking"[\s\S]*?<\/div>\n\n  <\/section>/) || [""])[0];
check(/id="consent-banner"/.test(booking), "Kalender-Hinweis steht im Termin-Abschnitt an der Stelle des Kalenders");
check(!/\.consent-banner \{[^}]*position: fixed/.test(html) && !/padding-bottom: var\(--consent-height/.test(html), "Kalender-Hinweis klebt nicht mehr am unteren Rand");
check(/<nav class="hauptnav"[^>]*><a href="werkzeuge\/" data-href-de="werkzeuge\/" data-href-en="werkzeuge\/en\/"/.test(html), "Menü beginnt mit Werkzeugen und führt auf die Unterseite");

console.log("Anrede Sie");
const DU = /\b(du|dich|dir|dein|deine|deinen|deinem|deiner|bist du|schreib|trag|frag)\b/i;
const lang = lesen("language.js");
const deBlock = lang.slice(lang.indexOf("de: {"), lang.indexOf("en: {"));
const deTexte = [...deBlock.matchAll(/^\s*[a-zA-Z0-9]+: (?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")/gm)].map(m => m[1] ?? m[2]);
const duTexte = deTexte.filter(t => DU.test(t));
check(deTexte.length > 40 && duTexte.length === 0, "language.js (Deutsch): kein Du", duTexte.map(t => t.slice(0, 40)).join(" | "));
const sichtbar = html.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ");
const duSichtbar = sichtbar.match(new RegExp(`[^.]{0,30}${DU.source}[^.]{0,30}`, "i"));
check(!duSichtbar, "Startseite (Standardtexte): kein Du", duSichtbar && duSichtbar[0].trim());
const worker = lesen("worker/src/index.js");
const deWorker = worker.slice(worker.indexOf("  de: {"), worker.indexOf("  en: {"));
check(!/\b(dir|dich|dein|deinen|bist du|schreib mir|sag es)\b/.test(deWorker), "Gochs Draht-Texte: kein Du");
const profil = lesen("worker/profile.md");
check(/- Du siezt/.test(profil) && /KI-Gastgeber von robin\.vision/.test(profil) && /Welche Aufgabe möchten Sie lösen/.test(profil), "Gochs Profil: siezt, Vorstellung und Formulierungen in der Sie-Form");
check(/Es ist der 10\./.test(profil) && /außerhalb des perfekten Prozesses/.test(profil), "Gochs Profil kennt die Geschichte vom 10. und die Positionierung");

console.log("Dateien");
const sitemap = lesen("sitemap.xml");
const posts = readdirSync(root + POSTS_DIR).filter(n => n.endsWith(".md")).map(n => parsePost(lesen(`${POSTS_DIR}/${n}`), n.slice(0, -3)));
const published = posts.filter(p => p.status === "published" && p.date), drafts = posts.filter(p => p.status !== "published");
check(published.every(p => sitemap.includes(`<loc>https://robin.vision/blog/${p.slug}/</loc>`)), `sitemap.xml nennt alle ${published.length} veröffentlichten Impulse`);
check(drafts.every(p => !sitemap.includes(`/blog/${p.slug}/`)), `sitemap.xml ohne Entwürfe (${drafts.length})`);
const llms = lesen("llms.txt");
check(/^# robin\.vision\n\n> /.test(llms) && WERKZEUGE.every(w => llms.includes(w.umgezogen ? `(${w.umgezogen})` : `(https://robin.vision/werkzeuge/${w.id}/)`)) && !/FiBu lite|E-Rechnung lite/.test(llms) && llms.includes("(https://robin.vision/sitemap.xml)") && !/googlemail|0151|Höchststr/.test(llms), "llms.txt für KI-Assistenten: Überblick, jedes Werkzeug verlinkt, keine privaten Daten");
check(WERKZEUGE.every(w => sitemap.includes(`<loc>https://robin.vision/werkzeuge/${w.id}/</loc>`) === !w.umgezogen) && sitemap.includes("<loc>https://robin.vision/werkzeuge/en/</loc>"), "sitemap.xml nennt Werkzeuge auf robin.vision und Übersichten, keine umgezogenen");
check(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/.test(sitemap) && (sitemap.match(/<url>/g) || []).length === (sitemap.match(/<\/url>/g) || []).length, "sitemap.xml wohlgeformt mit lastmod");
check(/Sitemap: https:\/\/robin\.vision\/sitemap\.xml/.test(lesen("robots.txt")), "robots.txt verweist auf die Sitemap");
const sec = lesen(".well-known/security.txt"), expires = (sec.match(/Expires: (\S+)/) || [])[1];
check(/Contact: mailto:robin@robin\.vision/.test(sec) && expires && new Date(expires) > new Date(), "security.txt mit Kontakt und Ablauf in der Zukunft", expires);
check(existsSync(root + "favicon.ico") && readFileSync(root + "favicon.ico").equals(readFileSync(root + "assets/favicon.ico")), "favicon.ico an der Wurzel, gleich assets/favicon.ico");
const nf = lesen("404.html");
check(/<title>Seite nicht gefunden/.test(nf) && /href="\/werkzeuge\/"/.test(nf) && /href="\/blog\/"/.test(nf) && /lang="en"/.test(nf), "404-Seite mit Wegen zu Startseite, Werkzeugen und Impulsen");
check(existsSync(root + ".nojekyll"), ".nojekyll vorhanden, damit .well-known ausgeliefert wird");

console.log("Werkzeugseiten und Impulse: strukturierte Daten");
for (const w of WERKZEUGE.filter(w => !w.umgezogen)) {
  const seite = lesen(`werkzeuge/${w.id}/index.html`);
  const m = seite.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  let d = null; try { d = m && JSON.parse(m[1]); } catch {}
  check(d && d["@type"] === "SoftwareApplication" && d.name === w.titel && d.offers.price === "0" && /^[0-9a-f]{7}$/.test(d.softwareVersion), `${w.id}: SoftwareApplication mit Fassung und Preis 0`);
  const alle = [...seite.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => { try { return JSON.parse(m[1]); } catch { return null; } });
  check(alle.some(x => x && x["@type"] === "FAQPage" && x.mainEntity.length >= 5), `${w.id}: FAQPage mit Fragen und Antworten`);
  const such = w.app === "erechnung"
    ? (w.lang === "en" ? [/<title>[^<]*E-invoice viewer and validator[^<]*XRechnung[^<]*ZUGFeRD/, /<meta name="description" content="[^"]*E-invoice viewer[^"]*XRechnung[^"]*ZUGFeRD/]
      : [/<title>[^<]*E-Rechnung prüfen[^<]*XRechnung öffnen und anzeigen[^<]*ZUGFeRD prüfen/, /<meta name="description" content="[^"]*E-Rechnung prüfen[^"]*XRechnung öffnen und anzeigen[^"]*ZUGFeRD prüfen/])
    : [/<title>[^<]*DATEV[^<]*<\/title>/, /<meta name="description" content="[^"]*(Kontoausz|bank statement)[^"]*DATEV/];
  check(such.every(r => r.test(seite)), `${w.id}: Titel und Beschreibung tragen die Suchbegriffe`);
  check(/<meta property="og:image" content="https:\/\/robin\.vision\/assets\/teilen-[a-z-]+\.jpg">/.test(seite) && seite.includes('<meta property="og:image:width" content="1200">'), `${w.id}: Bild zum Teilen 1200 × 630`);
}
for (const [l, p] of Object.entries({ de: "werkzeuge/index.html", en: "werkzeuge/en/index.html" })) check(/<title>[^<]*(Rechnungswesen|accounting)[^<]*<\/title>/.test(lesen(p)), `${p}: Übersicht der Werkzeuge mit eigenem Suchtitel`);
for (const [l, p] of Object.entries({ de: "werkzeuge/smartformular/index.html", en: "werkzeuge/smartformular/en/index.html" })) check(/<title>[^<]*(Buchhaltung|bookkeeping)[^<]*<\/title>/.test(lesen(p)), `${p}: Produktseite SmartFormular mit eigenem Suchtitel`);
for (const p of published) {
  const seite = lesen(`blog/${p.slug}/index.html`);
  const m = seite.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  let d = null; try { d = m && JSON.parse(m[1]); } catch {}
  check(d && d["@type"] === "BlogPosting" && d.datePublished === p.date && d.inLanguage === p.lang, `blog/${p.slug}/: BlogPosting`);
}

console.log("\nSuchergebnisse und Vorschauen (03.12.2026)");
// Jede Seite der sitemap.xml: <title> höchstens 60 und Beschreibung höchstens 160 Zeichen (sonst kürzen Google und Bing selbst),
// dazu og:image und twitter:image. Ausnahmen für die vorgegebenen Titel der Startseite und des Unternehmensgedächtnisses.
{ const ent = s => s.replace(/&(amp|lt|gt|quot|#39);/g, (m, e) => ({ amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" }[e]));
  const zuLang = [];
  for (const loc of [...lesen("sitemap.xml").matchAll(/<loc>https:\/\/robin\.vision\/([^<]*)<\/loc>/g)].map(m => m[1])) {
    const h = lesen(loc + "index.html"), titel = ent((h.match(/<title>([^<]*)<\/title>/) || [, ""])[1]), beschr = ent((h.match(/<meta name="description" content="([^"]*)"/) || [, ""])[1]);
    const vorgegeben = loc === "unternehmen/" && titel === "Mit KI arbeiten im Unternehmen: Unternehmensgedächtnis – robin.vision";
    if (titel.length > 60 && loc !== "" && !vorgegeben) zuLang.push(`/${loc}: Titel ${titel.length}`);
    if (!beschr || beschr.length > 160) zuLang.push(`/${loc}: Beschreibung ${beschr.length}`);
    if (!/property="og:image" content="https:\/\//.test(h) || !/name="twitter:image" content="https:\/\//.test(h)) zuLang.push(`/${loc}: og:image/twitter:image fehlt`);
  }
  check(!zuLang.length, "Titel ≤ 60 (außer vorgegebenen Titeln), Beschreibung ≤ 160, Bild zum Teilen auf allen Seiten der sitemap.xml", zuLang.join("; ")); }
{ const lang = readFileSync(root + "language.js", "utf8"), d = [...lang.matchAll(/^\s+(description|title): '([^']*)',/gm)].map(m => [m[1], m[2]]);
  check(d.length === 4 && d.every(([k, v]) => k === "description" ? v.length <= 160 : (v.length <= 60 || v === "robin.vision – Werkzeuge und Workshops für Unternehmen und Kanzleien")), "Startseite auf Englisch (language.js): Titel ≤ 60, Beschreibung ≤ 160", d.map(([k, v]) => k + " " + v.length).join(", ")); }

console.log(fails ? `\n${fails} Prüfung(en) fehlgeschlagen.` : "\nAuffindbarkeit, Dateien und Anrede in Ordnung.");
process.exit(fails ? 1 : 0);

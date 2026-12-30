// Prüft den Blog-Renderer (worker/src/blog.js) ohne Worker: Open-Graph-Angaben, Vorschaubild-Regeln.
//   node tests/blog_test.mjs
import * as blog from "../worker/src/blog.js";
let fails = 0;
const check = (ok, label, detail = "") => { console.log((ok ? "  ok   " : "  FEHLT ") + label + (detail ? ` (${detail})` : "")); if (!ok) fails++; };
const site = "https://site.example/";
const base = { slug: "test", title: "Ein <Titel>", date: "2026-09-19", lang: "de", status: "published", summary: "Kurz & gut." };
const tags = html => Object.fromEntries([...html.matchAll(/<meta (?:property|name)="([^"]+)" content="([^"]*)">/g)].map(m => [m[1], m[2]]));

let t = tags(blog.renderPostPage({ ...base, body: "Text." }, blog.DEFAULT_SETTINGS, site, site));
check(t["og:title"] === "Ein &lt;Titel&gt;" && t["og:description"] === "Kurz &amp; gut." && t["og:type"] === "article", "og:title/description/type maskiert");
check(t["og:url"] === site + "blog/test/" && t["og:locale"] === "de_DE" && t["article:published_time"] === "2026-09-19", "og:url, Sprache, Datum");
// Seit 03.12.2026 trägt jede Seite ein Bild zum Teilen: ohne eigenes Bild das allgemeine der Startseite (assets/teilen.jpg, 1200 × 630).
check(t["og:image"] === site + "assets/teilen.jpg" && t["twitter:image"] === site + "assets/teilen.jpg" && t["twitter:card"] === "summary_large_image", "ohne Bild: allgemeines Bild zum Teilen (assets/teilen.jpg)");

t = tags(blog.renderPostPage({ ...base, body: "Text.\n\n![b](bilder/foto.jpg)" }, blog.DEFAULT_SETTINGS, site, site));
check(t["og:image"] === site + "blog/bilder/foto.jpg" && t["twitter:card"] === "summary_large_image", "erstes Bild des Beitrags wird og:image");

t = tags(blog.renderPostPage({ ...base, body: "Text." }, blog.DEFAULT_SETTINGS, site, site, ["karte-test.jpg"]));
check(t["og:image"] === site + "blog/bilder/karte-test.jpg", "ohne Bild, mit Karte: karte-<slug>.jpg wird og:image");

t = tags(blog.renderPostPage({ ...base, body: "![b](bilder/foto.jpg)" }, blog.DEFAULT_SETTINGS, site, site, ["karte-test.jpg"]));
check(t["og:image"] === site + "blog/bilder/foto.jpg", "Bild im Beitrag hat Vorrang vor der Karte");

// Veröffentlichen: Quellordner posts/ und bilder/ werden nie als alte Beitragsseiten gelöscht (GitRPC::BadObjectState, 25.09.2026)
{
  const b = blog.buildBlog({ settings: { ...blog.DEFAULT_SETTINGS, enabled: true }, posts: [{ ...base, body: "Text." }], homepage: (await import("node:fs")).readFileSync(new URL("../index.html", import.meta.url), "utf8"),
    existingDirs: ["posts", "bilder", "en", "test", "alter-beitrag"], existingFiles: [], siteUrl: site });
  const deletes = b.changes.filter(c => c.delete).map(c => c.path);
  check(JSON.stringify(deletes) === JSON.stringify(["blog/alter-beitrag/index.html"]), "nur alte Beitragsseiten werden gelöscht, nicht posts/ oder bilder/", deletes.join(", "));
}

// Vorhandene Beiträge mit langen Dateinamen lassen sich öffnen und löschen (29.09.2026: „Beitrag nicht gefunden“)
{
  const lang = "straight-through-processing-when-a-transaction-may-run-without-human-intervention";
  check(blog.existingSlug(lang) === lang, "langer gültiger Dateiname bleibt unverändert");
  check(blog.existingSlug("E-Rechnung: vom Belegbild") === "e-rechnung-vom-belegbild", "Freitext wird wie bisher umgewandelt");
  check(blog.existingSlug("../index") === "index" && blog.existingSlug("") === "" && blog.existingSlug("a".repeat(130)).length === 60, "nichts außerhalb von blog/posts, überlange Eingaben gekürzt");
}

// Sprachen getrennt (Robin, 25.09.2026): deutsche Beiträge nur auf der deutschen, englische nur auf der englischen Seite
{
  const de = { ...base, slug: "beitrag-de", title: "Deutscher Beitrag", lang: "de", body: "Text." };
  const en = { ...base, slug: "post-en", title: "English post", lang: "en", body: "Text." };
  const settings = { ...blog.DEFAULT_SETTINGS, enabled: true, title: { de: "Impulse", en: "Food for thought" }, intro: { de: "Einleitung", en: "Intro" } };
  const listDe = blog.renderListPage([de, en], settings, site, "de"), listEn = blog.renderListPage([de, en], settings, site, "en");
  check(listDe.includes("Deutscher Beitrag") && !listDe.includes("English post") && listDe.includes('<html lang="de">'), "deutsche Liste nur mit deutschen Beiträgen");
  check(listEn.includes("English post") && !listEn.includes("Deutscher Beitrag") && listEn.includes('<html lang="en">') && listEn.includes('href="../post-en/"') && listEn.includes("Food for thought"), "englische Liste unter blog/en/ nur mit englischen Beiträgen");
  const feedEn = blog.renderFeed([de, en], settings, site, "en");
  check(feedEn.includes("English post") && !feedEn.includes("Deutscher Beitrag") && feedEn.includes("<language>en</language>"), "englischer Feed nur englisch");
  const pageEn = blog.renderPostPage(en, settings, site, undefined);
  check(pageEn.includes('class="marke" href="../../?lang=en"') && pageEn.includes('<a href="../../blog/en/" aria-current="page">Food for Thought</a>') && pageEn.includes('<a href="../../blog/en/">Food for Thought</a>') && pageEn.includes('href="../../blog/en/feed.xml"'), "englischer Beitrag verweist auf englische Startseite, Liste (Menü seit 30.12.2026 und Fußzeile) und Feed (Seitenkopf aus kopf.js)");
  const pageDe = blog.renderPostPage(de, settings, site, undefined);
  check(pageDe.includes('class="marke" href="../../"') && pageDe.includes('<a href="../../blog/">Impulse</a>') && pageDe.includes('href="../../individuelle-loesung/">Individuelle Lösung') && pageDe.includes('href="../../#kontakt">Termin'), "deutscher Beitrag verweist auf deutsche Startseite, Liste und Termin");
  const home = (await import("node:fs")).readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const b = blog.buildBlog({ settings, posts: [de, en], homepage: home, existingDirs: [], existingFiles: [], siteUrl: site });
  const paths = b.changes.map(c => c.path);
  check(["blog/index.html", "blog/feed.xml", "blog/en/index.html", "blog/en/feed.xml"].every(x => paths.includes(x)), "Listen und Feeds je Sprache werden geschrieben");
  const teaser = b.changes.find(c => c.path === "index.html").content;
  check(/<li lang="de"><span/.test(teaser) && /<li lang="en" hidden>/.test(teaser) && teaser.includes('data-href-en="blog/en/"') && teaser.includes('data-langs="de en"'), "Startseite: englische Einträge ohne Skript verborgen, Umschalter kennt blog/en/");
  const pairedDe = { ...de, translation: en.slug }, pairedEn = { ...en, translation: de.slug };
  check(blog.parsePost(blog.composePost(pairedDe), de.slug).translation === en.slug, "Sprachzuordnung bleibt in der gespeicherten Quelle erhalten");
  const publishedPage = posts => blog.buildBlog({ settings, posts, homepage: home, siteUrl: site }).changes.find(c => c.path === "blog/beitrag-de/index.html").content;
  const direct = '<a href="../../blog/post-en/" lang="en" hreflang="en">English version</a>';
  const overview = '<a href="../../blog/en/" lang="en" hreflang="en">Articles in English</a>';
  check(publishedPage([pairedDe, pairedEn]).split(direct).length === 3, "bestätigte Übersetzung direkt im Beitrag und im Menü verlinkt");
  check([en, { ...pairedEn, status: "draft" }, { ...pairedEn, lang: "de" }].every(other => publishedPage([pairedDe, other]).includes(overview)), "fehlende Rückverknüpfung, Entwurf und gleiche Sprache führen zur beschrifteten Übersicht");
  const hidden = blog.buildBlog({ settings: { ...settings, enabled: false }, posts: [de, en], homepage: home, existingDirs: ["en"], existingFiles: ["index.html", "feed.xml"], siteUrl: site });
  check(["blog/en/index.html", "blog/en/feed.xml", "blog/index.html", "blog/feed.xml"].every(x => hidden.changes.some(c => c.delete && c.path === x)), "ausgeschaltet: beide Listen und Feeds werden entfernt");
  const customSection = home.match(/<section\b[^>]*\bid="individuelle-loesung"[^>]*>[\s\S]*?<\/section>/)?.[0];
  const hiddenHome = hidden.changes.find(c => c.path === "index.html")?.content;
  check(customSection && teaser.includes(customSection) && hiddenHome?.includes(customSection), "Veröffentlichen und Ausblenden der Impulse erhalten den Abschnitt „Individuelle Lösung“ vollständig");
  const pictured = { ...de, body: "![Beitrag](bilder/foto-de.jpg)" };
  const older = { ...pictured, slug: "aelter", date: "2026-09-18", body: "![Archiv](bilder/archiv.jpg)" };
  const preview = blog.buildBlog({ settings, posts: [older, en, pictured], homepage: home, siteUrl: site,
    images: ["foto-de.jpg", "archiv.jpg", "karte-post-en.jpg"] }).changes.find(c => c.path === "index.html").content;
  check(preview.includes('href="blog/beitrag-de/"><img class="impuls-vorschaubild" src="blog/bilder/foto-de.jpg" alt="" loading="lazy" decoding="async">Deutscher Beitrag</a>')
    && preview.includes('src="blog/bilder/karte-post-en.jpg"') && !preview.includes("archiv.jpg"), "Nur der neueste Beitrag jeder Sprache zeigt sein lokales Bild oder seine vorhandene Vorschaukarte im Titellink");
  const noImages = blog.updateHomepage(home, settings, [{ ...pictured, body: "![fremd](https://images.example/test.jpg) ![fehlt](bilder/fehlt.jpg)" }], []);
  check(!noImages.includes('class="impuls-vorschaubild"') && noImages.includes('href="blog/beitrag-de/">Deutscher Beitrag</a>'), "Ohne vorhandenes lokales Bild bleibt der Titellink als Text stehen");
  check(blog.validatePost({ title: "Englisch", slug: "en", date: "2026-09-25", body: "Ein paar Sätze Text." }).slug === "en-beitrag", "Adresse „en“ ist reserviert");
}

t = tags(renderList());
function renderList() { return blog.renderListPage([{ ...base, body: "" }], blog.DEFAULT_SETTINGS, site); }
check(t["og:type"] === "website" && t["og:url"] === site + "blog/", "Liste: og:type website");

check(blog.firstImage("![x](https://a.b/c.png)", site) === "https://a.b/c.png" && blog.firstImage("![x](http://a.b/c.png)", site) === "", "fremde Bilder nur per https");
check(blog.shareImage({ slug: "x", body: "" }, "", ["karte-x.jpg"]) === "", "ohne Seitenadresse kein Vorschaubild");

// Suchmaschinen und Vorschauen (03.12.2026): <title> höchstens 60 Zeichen, Sprachfassungen als hreflang, Bilder mit Maßen
check(blog.kurztitel("Regeln im Kopf") === "Regeln im Kopf – robin.vision" && blog.kurztitel("Das Ende des ERP, wie wir es kennen – warum interne Schnittstellen ein Zwischenschritt sind") === "Das Ende des ERP, wie wir es kennen – robin.vision"
  && blog.kurztitel("Plan B für die Tage, an denen der Prozess nicht läuft") === "Plan B für die Tage, an denen der Prozess nicht läuft", "Titel: mit Zusatz, sonst Haupttitel, sonst Überschrift allein");
{ const paar = blog.renderPostPage({ ...base, body: "Text." }, blog.DEFAULT_SETTINGS, site, undefined, [], "test-en");
  const allein = blog.renderPostPage({ ...base, body: "Text." }, blog.DEFAULT_SETTINGS, site, undefined, [], "");
  check(paar.includes(`<link rel="alternate" hreflang="de" href="${site}blog/test/">`) && paar.includes(`<link rel="alternate" hreflang="en" href="${site}blog/test-en/">`) && !allein.includes("hreflang=\"en\" href="), "hreflang nur mit veröffentlichter Sprachfassung, beide Richtungen");
  const liste = blog.renderListPage([], blog.DEFAULT_SETTINGS, site, "en");
  check(liste.includes(`<link rel="alternate" hreflang="de" href="${site}blog/">`) && liste.includes(`<link rel="alternate" hreflang="en" href="${site}blog/en/">`) && tags(liste)["og:image"] === site + "assets/teilen.jpg", "Listen: hreflang de/en und Bild zum Teilen"); }
{ const mit = blog.renderPostPage({ ...base, body: "![b](bilder/foto.jpg)\n\nText.\n\n![c](bilder/zwei.jpg)" }, blog.DEFAULT_SETTINGS, site, undefined, [], "", { "foto.jpg": [1600, 838] });
  // Das Titelbild bleibt träge geladen: sofort geladen verzögerte es das erste Bild (Slow 4G: 0,73 → 0,94 s, 03.12.2026).
  check(mit.includes('<figure><img src="../bilder/foto.jpg" alt="b" width="1600" height="838" loading="lazy"></figure>') && mit.includes('<img src="../bilder/zwei.jpg" alt="c" loading="lazy">'), "Bilder mit bekannten Maßen tragen width/height, Bilder ohne bekannte Maße keine"); }
{ // blog/bilder/masse.json (tools/blog-seiten-bauen.mjs) kennt jedes Bild mit seinen echten Maßen
  const { readFileSync } = await import("node:fs"); const { ordnerMasse } = await import("../tools/bildmasse.mjs");
  const root = new URL("..", import.meta.url).pathname, datei = JSON.parse(readFileSync(root + blog.BILD_MASSE_PATH, "utf8"));
  check(JSON.stringify(datei) === JSON.stringify(ordnerMasse(root + blog.IMAGES_DIR)) && Object.keys(datei).length > 0, "blog/bilder/masse.json stimmt mit den Bildern überein (sonst node tools/blog-seiten-bauen.mjs)"); }

console.log(fails ? `\n${fails} Prüfung(en) fehlgeschlagen.` : "\nBlog-Renderer in Ordnung.");
process.exit(fails ? 1 : 0);

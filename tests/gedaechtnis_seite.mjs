// Gemeinsame Prüfungen beider Gedächtnis-Seiten. Alle Antworten kommen aus lokalen Dateien oder Attrappen.
import { readFileSync } from "node:fs";
import { LOESUNG } from "../worker/src/individuelle_loesung.js";
import { handleContact } from "../worker/src/contact.js";
import { aufbauen } from "../worker/src/seitenwissen.js";

const lesen = pfad => readFileSync(new URL("../" + pfad, import.meta.url), "utf8");
const basis = "https://robin.vision/";
const referenz = /Heimatklang|Kulturverein|cultural\s+association|Pilotverein|zurzeit\s+richte\s+ich|currently\s+setting\s+up/i;
const preis = /€|&(?:euro|#8364|#x20ac);|(?<!\p{L})EUR(?:os?)?(?!\p{L})/iu;
const stufen = { de: ["Fundament", "Gedächtnis", "Alltag"], en: ["Foundation", "Memory", "Everyday work"] };

export async function pruefeSeiten({ id, art, titel, seiten, baue, text, inhalt }) {
  let fails = 0;
  const check = (ok, label) => { console.log((ok ? "  ok   " : "  FEHLT ") + label); if (!ok) fails++; };
  const de = basis + id + "/", en = de + "en/";
  console.log(`Seite „${titel.de}“`);
  check(seiten.map(s => s.lang + ":" + s.adresse).join(" ") === `de:${id}/ en:${id}/en/`, "Adressen DE und EN aus sitemap.js");
  for (const { lang, adresse, pfad } of seiten) {
    const html = lesen(pfad), t = text(lang), deutsch = lang === "de";
    const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1] || "";
    const up = deutsch ? "../" : "../../", suffix = deutsch ? "/" : "/en/";
    check(html === baue(lang), `${pfad}: gebaut wie die Quelle`);
    check(html.includes(`<html lang="${lang}">`) && main.includes(`<h1>${titel[lang]}</h1>`)
      && html.includes(`<link rel="canonical" href="${basis + adresse}">`), `${pfad}: Sprache, Überschrift und Adresse`);

    const anfang = main.split("<h2")[0];
    check((deutsch ? /Sie möchten in Ihrem .* mit KI arbeiten\?.*gemeinsames Gedächtnis.*KI-Assistenten.*Regeln.*Schulung/
      : /work with AI.*shared memory.*AI assistants.*rules.*train/i).test(anfang), `${pfad}: Mit KI arbeiten, gemeinsame Unterlagen, Assistenten, Regeln und Schulung im Aufruf`);
    const ki = main.match(/<h2 id="mit-ki-arbeiten">([\s\S]*?)<\/ul>\s*<h2 id="kennen">/)?.[1] || "";
    const karten = deutsch ? ["Die KI kennt Ihr Wissen", "Die KI bereitet vor", "Menschen entscheiden"]
      : ["AI draws on your knowledge", "AI prepares the work", "People decide"];
    check(main.indexOf('<h2 id="mit-ki-arbeiten">') === anfang.length
      && ki.startsWith(deutsch ? "Was es heißt, mit KI zu arbeiten" : "What it means to work with AI")
      && ki.includes('<ul class="lo-wahl">') && (ki.match(/<li>/g) || []).length === 3
      && karten.every(k => ki.includes(`<strong>${k}</strong>`)) && ki.includes(deutsch ? "Quelle" : "source"),
      `${pfad}: drei Karten zum Arbeiten mit KI vor „Kennen Sie das?“`);
    const liste = main.match(/<h2 id="stufen">[^<]*<\/h2>\s*<p>([^<]*)<\/p>\s*<ol class="schritte">([\s\S]*?)<\/ol>/);
    const namen = [...(liste?.[2] || "").matchAll(/<li><strong>([^<]+)<\/strong>/g)].map(m => m[1]);
    check(liste?.[1].includes(deutsch ? "täglichen Arbeit mit KI" : "working with AI every day")
      && (liste[2].match(/<li>/g) || []).length === 3 && namen.join("|") === stufen[lang].join("|"), `${pfad}: Einstieg und drei Stufen in der richtigen Reihenfolge`);
    check(!preis.test(html), `${pfad}: keine Preise`);
    check(!referenz.test(html) && !referenz.test(JSON.stringify(t)) && !html.includes('id="praxis"')
      && !("praxis" in t) && !("praxisTitel" in t), `${pfad}: keine Referenz, kein Praxisabschnitt`);
    check(html.includes(`<meta name="description" content="${t.beschr}">`) && html.includes(`<meta property="og:description" content="${t.beschr}">`)
      && t.beschr.includes(deutsch ? "KI" : "AI") && !referenz.test([t.seitentitel, t.titel, t.beschr].join(" ")), `${pfad}: Vorschautexte mit KI ohne Referenz`);

    const formular = main.match(/<form\b[^>]*id="loesung-anfrage"[\s\S]*?<\/form>/)?.[0] || "";
    const falle = formular.match(/<div class="falle"[^>]*>[\s\S]*?<\/div>/)?.[0] || "";
    check(["name", "email", "firma", "art", "text"].every(n => formular.includes(`name="${n}"`))
      && !/budget/i.test(formular) && /<input [^>]*name="website"/.test(falle), `${pfad}: Anfrage ohne Budgetfeld, mit Falle`);
    const einstieg = deutsch ? "Wir möchten mit KI arbeiten und wissen noch nicht, wo wir anfangen" : "We want to work with AI but don’t know where to start";
    const auswahl = formular.match(/<select id="l-art"[\s\S]*?<\/select>/)?.[0] || "";
    const werte = [...auswahl.matchAll(/<option>([^<]+)<\/option>/g)].map(m => m[1]);
    check(werte.join("|") === [einstieg, ...stufen[lang]].join("|"), `${pfad}: zuerst Einstieg mit KI, dann die drei Stufen`);
    check(html.includes('"https://goch.robin.vision/contact"') && html.includes(`art: '${art}'`) && html.includes("t: geladen"), `${pfad}: Kontaktweg mit art '${art}' und Ladezeitpunkt`);
    inhalt({ check, lang, pfad, main, html, formular });

    const loesung = LOESUNG.find(s => s.lang === lang);
    const dach = lesen(loesung.pfad);
    check(dach.includes(`<a href="${up}${adresse}">`) && !referenz.test(dach), `Individuelle Lösung (${lang}): Verweis in derselben Sprache ohne Referenz`);
    const ziel = id === "vereine" ? "unternehmen" : "vereine";
    check(main.indexOf(`href="${up}${ziel}${suffix}"`) > main.indexOf("</form>"), `${pfad}: Querverweis nach dem Formular in derselben Sprache`);
    const nav = [...html.matchAll(/<nav\b[^>]*>([\s\S]*?)<\/nav>/g)].map(m => m[1]);
    check(main.includes(`<strong>${lang === "de" ? "Vorbereitende Buchhaltung" : "Bookkeeping preparation"}</strong>`) && /Gebucht wird bei Ihnen oder in der Steuerberatung|You or your tax adviser make the entries/.test(main), `${pfad}: vorbereitende Buchhaltung, gebucht wird woanders`);
    check(main.includes(`${LOESUNG.find(s => s.lang === lang).adresse}#vorbereitende-buchhaltung">`), `${pfad}: Verweis auf das Beispiel Buchhaltung`);
    check(nav.length === 2 && nav.every(n => n.includes(`href="${up}${loesung.adresse}" aria-current="true"`)
      && !n.includes('aria-current="page"')), `${pfad}: „Individuelle Lösung“ in beiden Menüs als Bereich markiert`);
    check((deutsch ? /data-gruss="[^"]*mit KI arbeiten/ : /data-gruss="[^"]*work with AI/).test(html)
      && html.includes(deutsch ? 'data-fragen="Wie fangen wir mit KI an?' : 'data-fragen="How do we get started with AI?'), `${pfad}: Gochs Gruß und Einstiegsfrage`);
  }

  console.log("\nAuffindbarkeit und Goch");
  const sitemap = lesen("sitemap.xml"), llms = lesen("llms.txt"), profil = lesen("worker/profile.md");
  check([de, en].every(url => sitemap.includes(`<loc>${url}</loc>`)), "sitemap.xml kennt beide Fassungen");
  check(llms.includes(`](${de}): Mit KI arbeiten`) && llms.includes(`](${en})`) && !referenz.test(llms), "llms.txt nennt beide Fassungen und den Einstieg mit KI ohne Referenz");
  check(lesen("worker/links.md").split("\n").some(z => z.startsWith(`| ${id} |`) && z.endsWith(`| ${de} ${en} |`)), `links.md führt beide Adressen unter ${id}`);
  check(!referenz.test(profil) && profil.includes("Referenzen gibt es noch keine; fragt jemand danach, sagt Goch das offen und erfindet keine.") && profil.includes(`**${titel.de}.**`), "Gochs Profil kennt das Angebot und erfindet keine Referenzen");
  const lokal = new Map([[basis + "sitemap.xml", sitemap], [de, lesen(id + "/index.html")]]);
  const wissen = await aufbauen(basis, async url => lokal.get(url) ?? null);
  check(wissen.seiten.some(s => s.url === de && s.en === en && s.text.includes(titel.de)
    && stufen.de.every(name => s.text.includes(name))), `Seitenwissen liest ${id}/ mit drei Stufen und englischem Link ein`);

  console.log("\nWorker: Betreff der Anfrage");
  const mails = [], echt = globalThis.fetch;
  try {
    globalThis.fetch = async (url, opt) => { mails.push(JSON.parse(opt.body)); return new Response("{}"); };
    const env = { RESEND_API_KEY: "test", MAIL_TO: "robin@example.org" };
    const anfrage = new Request("https://goch.example/contact", { method: "POST", body: JSON.stringify({
      lang: "de", art, name: "Erika Muster", email: "erika@example.org", message: "Anfrage zum " + titel.de, t: Date.now() - 6000,
    }) });
    const antwort = await handleContact(anfrage, env, { waitUntil() {} }, {});
    check(antwort.ok && mails.length === 1 && mails[0].subject === `Website · ${titel.de}: Nachricht von Erika Muster`, `Betreff für art '${art}'`);
  } finally {
    globalThis.fetch = echt;
  }

  console.log(fails ? `\n${fails} Prüfung(en) fehlgeschlagen.` : `\n${titel.de} in Ordnung.`);
  if (fails) process.exitCode = 1;
}

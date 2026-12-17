// Vereinsgedächtnis in beiden Sprachen, Goch und der Kontaktweg. Ohne Netz.   node tests/vereine_seite_test.mjs
import { readFileSync } from "node:fs";
import { VEREINE, vereineSeite, vereineText } from "../worker/src/vereine.js";
import { LOESUNG, loesungText } from "../worker/src/individuelle_loesung.js";
import { handleContact } from "../worker/src/contact.js";
import { aufbauen } from "../worker/src/seitenwissen.js";

let fails = 0;
const check = (ok, label) => { console.log((ok ? "  ok   " : "  FEHLT ") + label); if (!ok) fails++; };
const lesen = pfad => readFileSync(new URL("../" + pfad, import.meta.url), "utf8");
const basis = "https://robin.vision/";
const de = basis + "vereine/", en = de + "en/";
const referenz = /Heimatklang|Kulturverein|cultural\s+association|Pilotverein|zurzeit\s+richte\s+ich|currently\s+setting\s+up/i;
const preis = /€|&(?:euro|#8364|#x20ac);|(?<!\p{L})EUR(?:os?)?(?!\p{L})/iu;
const stufen = { de: ["Fundament", "Gedächtnis", "Alltag"], en: ["Foundation", "Memory", "Everyday work"] };

console.log("Seite „Vereinsgedächtnis“");
check(VEREINE.map(s => s.lang + ":" + s.adresse).join(" ") === "de:vereine/ en:vereine/en/", "Adressen DE und EN aus sitemap.js");
for (const { lang, adresse, pfad } of VEREINE) {
  const html = lesen(pfad), t = vereineText(lang);
  const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1] || "";
  check(html === vereineSeite(lang), `${pfad}: gebaut wie die Quelle`);
  check(html.includes(`<html lang="${lang}">`) && main.includes(`<h1>${t.titel}</h1>`)
    && html.includes(`<link rel="canonical" href="${basis + adresse}">`), `${pfad}: Sprache, Überschrift und Adresse`);
  const liste = main.match(/<h2 id="stufen">[^<]*<\/h2>\s*<ol class="schritte">([\s\S]*?)<\/ol>/)?.[1] || "";
  const namen = [...liste.matchAll(/<li><strong>([^<]+)<\/strong>/g)].map(m => m[1]);
  check((liste.match(/<li>/g) || []).length === 3 && namen.join("|") === stufen[lang].join("|"), `${pfad}: drei Stufen in der richtigen Reihenfolge`);
  check(!preis.test(html), `${pfad}: keine Preise`);
  check(!referenz.test(html) && !referenz.test(JSON.stringify(t)) && !html.includes('id="praxis"')
    && !("praxis" in t) && !("praxisTitel" in t), `${pfad}: keine Referenz, kein Praxisabschnitt`);
  check(html.includes(`<meta name="description" content="${t.beschr}">`) && html.includes(`<meta property="og:description" content="${t.beschr}">`)
    && !referenz.test([t.seitentitel, t.titel, t.beschr, ...loesungText(lang).verein].join(" ")), `${pfad}: Vorschautexte ohne Referenz`);

  const formular = main.match(/<form\b[^>]*id="loesung-anfrage"[\s\S]*?<\/form>/)?.[0] || "";
  const falle = formular.match(/<div class="falle"[^>]*>[\s\S]*?<\/div>/)?.[0] || "";
  check(["name", "email", "firma", "art", "text"].every(n => formular.includes(`name="${n}"`))
    && !/budget/i.test(formular) && /<input [^>]*name="website"/.test(falle), `${pfad}: Anfrage ohne Budgetfeld, mit Falle`);
  check(stufen[lang].every(s => formular.includes(`<option>${s}</option>`)), `${pfad}: jede Stufe auswählbar`);
  check(html.includes('"https://goch.robin.vision/contact"') && html.includes("art: 'verein'") && html.includes("t: geladen"), `${pfad}: Kontaktweg mit art 'verein' und Ladezeitpunkt`);
  const loesung = lesen(LOESUNG.find(s => s.lang === lang).pfad);
  const up = lang === "en" ? "../../" : "../";
  check(loesung.includes(`<a href="${up}${adresse}">`) && !referenz.test(loesung), `Individuelle Lösung (${lang}): Verweis in derselben Sprache ohne Referenz`);
}

console.log("\nAuffindbarkeit und Goch");
const sitemap = lesen("sitemap.xml"), llms = lesen("llms.txt"), profil = lesen("worker/profile.md");
check([de, en].every(url => sitemap.includes(`<loc>${url}</loc>`)), "sitemap.xml kennt beide Fassungen");
check([de, en].every(url => llms.includes(`](${url})`)) && !referenz.test(llms), "llms.txt kennt beide Fassungen und nennt keine Referenz");
check(lesen("worker/links.md").split("\n").some(z => z.startsWith("| vereine |") && z.endsWith(`| ${de} ${en} |`)), "links.md führt beide Adressen unter vereine");
check(!referenz.test(profil) && profil.includes("Referenzen gibt es noch keine; fragt jemand danach, sagt Goch das offen und erfindet keine."), "Gochs Profil nennt und erfindet keine Referenzen");
const lokal = new Map([[basis + "sitemap.xml", sitemap], [de, lesen("vereine/index.html")]]);
const wissen = await aufbauen(basis, async url => lokal.get(url) ?? null);
check(wissen.seiten.some(s => s.url === de && s.en === en && s.text.includes("Vereinsgedächtnis")
  && stufen.de.every(name => s.text.includes(name))), "Seitenwissen liest vereine/ mit drei Stufen und englischem Link ein");

console.log("\nWorker: Betreff der Anfrage");
const mails = [], echt = globalThis.fetch;
try {
  globalThis.fetch = async (url, opt) => { mails.push(JSON.parse(opt.body)); return new Response("{}"); };
  const env = { RESEND_API_KEY: "test", MAIL_TO: "robin@example.org" };
  const anfrage = new Request("https://goch.example/contact", { method: "POST", body: JSON.stringify({
    lang: "de", art: "verein", name: "Erika Muster", email: "erika@example.org", message: "Anfrage zum Vereinsgedächtnis", t: Date.now() - 6000,
  }) });
  const antwort = await handleContact(anfrage, env, { waitUntil() {} }, {});
  check(antwort.ok && mails.length === 1 && mails[0].subject === "Website · Vereinsgedächtnis: Nachricht von Erika Muster", "Betreff für art 'verein'");
} finally {
  globalThis.fetch = echt;
}

console.log(fails ? `\n${fails} Prüfung(en) fehlgeschlagen.` : "\nVereinsgedächtnis in Ordnung.");
process.exitCode = fails ? 1 : 0;

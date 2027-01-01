// Neues Konzept (Robin, 21.11.2026): Seite „Individuelle Lösung“, Kernzeile, SmartFormular als TaxTech und „Vorgeschlagen · robin.vision“, Satz zur Offenheit
// auf „Werkzeuge“, Absatz „Was robin.vision ist“ auf „Über mich“, Goch kennt alles. Kein Netz.   node tests/individuelle_loesung_test.mjs
import { readFileSync } from "node:fs";
import { LOESUNG, loesungSeite, loesungText } from "../worker/src/individuelle_loesung.js";
import { ANFRAGE_TEXTE } from "../worker/src/anfrage_felder.js";
import { EIGENE } from "../worker/src/partner.js";
import { handleContact } from "../worker/src/contact.js";

let fails = 0;
const check = (ok, label, info) => { console.log((ok ? "  ok   " : "  FEHLT ") + label + (info !== undefined ? " " + JSON.stringify(info) : "")); if (!ok) fails++; };
const root = new URL("..", import.meta.url).pathname;
const lesen = p => readFileSync(root + p, "utf8");
const KERN = { de: "Ich baue und finde KI-Lösungen für Kanzleien und Unternehmen – und zeige, wie man damit arbeitet.",
  en: "I build and find AI solutions for accounting firms and businesses – and show you how to work with them." };

console.log("Seite „Individuelle Lösung“");
check(LOESUNG.map(s => s.adresse).join(" ") === "individuelle-loesung/ individuelle-loesung/en/", "Adressen DE und EN aus sitemap.js");
for (const s of LOESUNG) {
  const html = lesen(s.pfad), gebaut = loesungSeite(s.lang), up = s.lang === "en" ? "../../" : "../";
  const main = html.slice(html.search(/<main\b/), html.indexOf("</main>"));
  check(html === gebaut, `${s.pfad}: gebaut (tools/individuelle-loesung-bauen.mjs)`);
  check(html.includes(`<a href="${up}${s.adresse}" aria-current="page">`), `${s.pfad}: Menüpunkt aktiv`);
  check((main.match(/<ol class="schritte">[\s\S]*?<\/ol>/) || [""])[0].split("<li>").length - 1 === 3, `${s.pfad}: drei Schritte`);
  check(!/€|EUR|Euro|\d\s*(Werktag|working day|Tag|day)/i.test(main.replace(/<select id="l-budget"[\s\S]*?<\/select>/, "")), `${s.pfad}: keine Preise, keine Fristen`);
  check(/Angebot|quote/.test(main) && /Steuer- oder Rechtsberatung|tax or legal advice/.test(main) && /Mit vertraulichen Daten arbeite ich erst, wenn|I only work with confidential data once/.test(main) && !/keine Arbeit mit Mandantendaten|no work with client data/.test(main), `${s.pfad}: Angebot, Grenzen und vertrauliche Daten genannt`);
  const formular = (main.match(/<form class="lo-form" id="loesung-anfrage"[\s\S]*?<\/form>/) || [""])[0];
  check(formular && ["name", "email", "firma", "art", "budget", "text", "website"].every(n => formular.includes(`name="${n}"`)) && formular.includes('class="falle"') && /placeholder="[^"]{40,}"/.test(formular)
    && /Mandanten|client data/.test(formular) && main.includes('href="mailto:robin@robin.vision"') && main.includes(`href="${up}${s.lang === "en" ? "?lang=en" : ""}#kontakt"`), `${s.pfad}: Anfrageformular (Name, E-Mail, Firma, Art, Budget, Aufgabe, Falle), Hinweis zu Daten, Termin und E-Mail darunter`);
  check(html.includes('"https://goch.robin.vision/contact"') && html.includes("art: 'loesung'") && html.includes("t: geladen"), `${s.pfad}: sendet an Gochs /contact mit Art „loesung“ und Ladezeitpunkt`);
  check(html.includes('data-gruss="') && /<div class="goch-kopf"/.test(html), `${s.pfad}: Goch mit Gruß für die Seite`);
  // KI-nativ auf- oder umbauen (Robin, 10.12.2026): Frage und Aufruf, zwei Wege, keine Stufen, keine Beispiele, kein Webhain
  const de = s.lang === "de";
  check(main.includes(de ? "Sie möchten Ihr Unternehmen oder bestimmte Teilbereiche KI-nativ auf- oder umbauen?" : "Would you like to build or rebuild your business, or specific parts of it, as AI-native?")
    && main.includes(de ? "Kontaktieren Sie mich jetzt für ein unverbindliches Angebot oder buchen Sie einen Termin." : "Contact me now for a non-binding quote or book an appointment."), `${s.pfad}: Frage und Aufruf`);
  check(main.includes(`<a class="anfrage-link" href="#anfrage">${de ? "Angebot anfragen" : "Request a quote"}</a>`) && main.includes(`#kontakt">${de ? "Termin buchen" : "Book an appointment"}</a></li></ul>`), `${s.pfad}: zwei Wege, Angebot und Termin`);
  check(!/Zum Beispiel|For example|beispiel|Stufe|marktreif|market-ready|webhain|undefined/i.test(main.replace(ANFRAGE_TEXTE[s.lang].email, "").replace(loesungText(s.lang).buchhaltungTitel, "")), `${s.pfad}: nur das eine Beispiel Buchhaltung (Robin, 01.01.2027), keine Stufen, kein Webhain`);
  const art = [...((main.match(/<select id="l-art"[\s\S]*?<\/select>/) || [""])[0]).matchAll(/<option>([^<]*)<\/option>/g)].map(m => m[1]);
  check(art.length === 4, `${s.pfad}: Feld „Worum geht es?“ mit vier Möglichkeiten`, art);
}
// Vorbereitende Buchhaltung für Unternehmen und Steuerkanzleien (Robin, 01.01.2027): als Beispiel unter den Gedächtniskarten, ohne den Satz zum Buchen
for (const s of LOESUNG) {
  const t = loesungText(s.lang), teil = lesen(s.pfad).match(/<h2 id="vorbereitende-buchhaltung">[\s\S]*?<h2 id="was">/)?.[0] || "";
  check((teil.match(/<li>/g) || []).length === 2 && t.buchhaltung.flat().every(x => teil.includes(`>${x}<`)) && !/Gebucht wird|entries are still made/.test(teil) && !/Ich (?:buche|übernehme das Buchen)|I (?:make|post) the entries/.test(teil)
    && teil.includes(`#kontakt">${t.termin}</a>`), `${s.pfad}: vorbereitende Buchhaltung, zwei Karten, Grenze und Termin`);
}
const sitemap = lesen("sitemap.xml");
check(sitemap.includes("<loc>https://robin.vision/individuelle-loesung/</loc>") && sitemap.includes("<loc>https://robin.vision/individuelle-loesung/en/</loc>"), "sitemap.xml kennt beide Fassungen");
const llms = lesen("llms.txt");
check(llms.includes("https://robin.vision/individuelle-loesung/") && llms.includes(KERN.de) && llms.includes("TaxTech"), "llms.txt: Seite, Kernzeile, TaxTech");

console.log("\nStartseite");
const start = lesen("index.html"), sprache = lesen("language.js");
check(start.includes(`<title>robin.vision – Werkzeuge und Workshops für Unternehmen und Kanzleien</title>`) && start.includes(`<span class="slogan" data-i18n="slogan">Prozesse effizient gestalten</span>`) && start.includes(`<p class="kernzeile" data-i18n="kernzeile">${KERN.de}</p>`)
  && sprache.includes(`kernzeile: '${KERN.de}'`) && sprache.includes(`kernzeile: '${KERN.en}'`) && sprache.includes("slogan: 'Streamlining processes'"), "Titel und Leitsatz wie vorher, Kernzeile kleiner darunter (Robin, 21.11.2026), DE und EN");
check(!/saeule/.test(start + sprache) && !/Kanzlei-Agent|agents for accounting firms/.test(start + sprache + lesen("worker/profile.md") + lesen("llms.txt")), "keine Kacheln, keine Kanzlei-Agenten (Robin, 21.11.2026)");
const abschnitte = [...start.matchAll(/\n  <section class="([^"]+)"(?: id="([^"]*)")?/g)].map(m => m[2] || m[1]);
check(abschnitte[0] === "stage" && abschnitte[1] === "werkzeuge", "nach der Bühne direkt die Leiste der Werkzeuge", abschnitte.slice(0, 3));
// Individuelle Lösung auf der Startseite (Robin, 22.11.2026: „Individuelle lösung ist noch nicht auf der startseite“, „Beides“)
// seit 22.11.2026 (Robin: „Individuelle lösun auf der startseite ganz unten kein knopf auf der startseite“): letzter Abschnitt vor dem Fuß, kein Knopf im Kopf
check(abschnitte.join(" ") === "stage werkzeuge workshops workshop-e-rechnung individuelle-loesung blog newsletter ueber-mich contact nachricht anbieter", "Abschnitte: Individuelle Lösung vor den Impulsen (Robin, 22.11.2026), sonst Reihenfolge wie vorher", abschnitte);
check(start.indexOf('id="individuelle-loesung"') > start.indexOf('id="workshop-e-rechnung"') && start.indexOf('id="individuelle-loesung"') < start.indexOf('id="blog"'), "Abschnitt: zwischen Workshop E-Rechnung und Impulse (Robin, 22.11.2026: „den block auf der startseite vor impulse setzen“)");
const kopfKnoepfe = (start.match(/<p class="cta"><a class="cta-primary" href="werkzeuge\/"[\s\S]*?<\/p>/) || [""])[0];
check((kopfKnoepfe.match(/<a /g) || []).length === 2 && kopfKnoepfe.endsWith('<small data-i18n="ctaWorkshopsZusatz">KI-Kompetenz · E-Rechnung</small></a></p>')
  && !/cta-loesung|ctaLoesung/.test(start + sprache), "Kopf: zwei Knöpfe wie vor dem 22.11.2026, kein Knopf „Ihre eigene Lösung“, DE und EN");
const abschnitt = (start.match(/<section class="blog-teaser loesung-start" id="individuelle-loesung"[\s\S]*?<\/section>/) || [""])[0];
check(!/loesungIdee|loesungBeispiele|webhainSkizze/.test(start + sprache) && !/webhain/i.test(abschnitt), "Abschnitt: keine Beispiele, kein Webhain (Robin, 10.12.2026), DE und EN");
check(abschnitt.includes('data-href-en="individuelle-loesung/en/" data-i18n="loesungTitle">Individuelle Lösung</a></h2>') && sprache.includes("loesungTitle: 'Custom solution'")
  && abschnitt.includes('<a class="cta-primary" href="individuelle-loesung/#anfrage" data-href-de="individuelle-loesung/#anfrage" data-href-en="individuelle-loesung/en/#anfrage" data-i18n="loesungKnopf">Angebot anfragen</a><a class="cta-secondary" href="#kontakt" data-i18n="loesungTermin">Termin buchen</a>')
  && LOESUNG.every(s => lesen(s.pfad).includes('id="anfrage"')) && /KI-nativ auf- oder umbauen\? Kontaktieren Sie mich jetzt für ein unverbindliches Angebot oder buchen Sie einen Termin\./.test(abschnitt) && sprache.includes("as AI-native? Contact me now for a non-binding quote or book an appointment."), "Abschnitt: Überschrift, Angebot vorab, Knöpfe „Angebot anfragen“ (#anfrage) und „Termin buchen“, DE und EN");
for (const lang of ["de", "en"]) { // Robin, 10.12.2026: „noch mehr Infos und die Darstellung der Unterseite einbauen“ – dieselben Texte wie auf der Unterseite
  const t = loesungText(lang), texte = [t.wasTitel, t.was, t.moeglichTitel, ...t.moeglich.flat(), t.ablaufTitel, ...t.ablauf.flat(), t.vertraulichTitel, t.vertraulich].map(x => x.replace(/'/g, "’"));
  check(texte.every(x => sprache.includes(`'${x}'`) && (lang === "en" || abschnitt.replace(/&amp;/g, "&").includes(`>${x}<`))), `Abschnitt: Texte wie auf der Unterseite (${lang})`, texte.filter(x => !sprache.includes(`'${x}'`)));
  const de = lang === "de", seite = lesen(LOESUNG.find(s => s.lang === lang).pfad);
  const block = de ? sprache.slice(0, sprache.indexOf("en: {")) : sprache.slice(sprache.indexOf("en: {"));
  const felder = ["gedaechtnisTitel", "gedaechtnis", "unternehmenZeile", "unternehmenTitel", "unternehmen", "vereineZeile", "vereineTitel", "vereine", "ansehen"];
  check(felder.every(f => {
    const key = "loesung" + f[0].toUpperCase() + f.slice(1);
    return block.includes(`${key}: '${t[f]}'`) && abschnitt.includes(`data-i18n="${key}">${loesungText("de")[f]}<`);
  }), `Startseite (${lang}): Frage, Einstieg und beide Karten wie auf der Unterseite`);
  check(t.gedaechtnisTitel === (de ? "Sie möchten mit KI arbeiten?" : "Would you like to work with AI?")
    && (de ? /Gedächtnis.*KI-Assistenten.*schule Ihr Team/ : /shared memory.*AI assistants.*train your team/).test(t.gedaechtnis)
    && seite.includes(`<h2 id="gedaechtnis">${t.gedaechtnisTitel}</h2>\n<p>${t.gedaechtnis}</p>`), `Individuelle Lösung (${lang}): mit KI arbeiten, Assistenten und Schulung`);
  const karten = seite.match(/<ul class="lo-wege">[\s\S]*?<\/ul>\s*<h2 id="gedaechtnis">[\s\S]*?<ul class="lo-wahl lo-gedaechtnis">([\s\S]*?)<\/ul>\s*<h2 id="vorbereitende-buchhaltung">/)?.[1] || "";
  for (const id of ["unternehmen", "vereine"]) {
    const ziel = id + (de ? "/" : "/en/"), href = (de ? "../" : "../../") + ziel;
    const karte = [...karten.matchAll(/<li><a href="([^"]+)">([\s\S]*?)<\/a><\/li>/g)].find(m => m[1] === href)?.[2] || "";
    check([t[id + "Zeile"], t[id + "Titel"], t[id], de ? "Ansehen" : "Learn more"].every(x => karte.includes(`>${x}<`))
      && seite.split(`href="${href}"`).length === 2, `Individuelle Lösung (${lang}): eine ganze Karte für ${id} nach den Knöpfen und vor KI-nativ`);
  }
}
const kartenStart = abschnitt.match(/data-i18n="loesungLead">[^<]*<\/p>\s*<h3 data-i18n="loesungGedaechtnisTitel">[\s\S]*?<ul class="lo-wahl lo-gedaechtnis">([\s\S]*?)<\/ul>\s*<h3 data-i18n="loesungWasTitel">/)?.[1] || "";
for (const id of ["unternehmen", "vereine"]) {
  const karte = [...kartenStart.matchAll(/<li><a href="([^"]+)"([^>]*)>([\s\S]*?)<\/a><\/li>/g)].find(m => m[1] === id + "/");
  check(karte && karte[2].includes(`data-href-de="${id}/"`) && karte[2].includes(`data-href-en="${id}/en/"`)
    && karte[3].includes(`>${loesungText("de")[id + "Titel"]}<`) && karte[3].includes('data-i18n="loesungAnsehen">Ansehen<'),
    `Startseite: ganze Karte für ${id} nach dem Vorspann und vor KI-nativ, Ziele DE und EN`);
}
check((abschnitt.match(/<li>/g) || []).length === 8 && abschnitt.includes('<ul class="lo-wahl">') && abschnitt.includes('<ol class="lo-schritte">'), "Abschnitt: zwei Angebote, drei Möglichkeiten und drei Schritte");
const loesungEn = ["loesungTitle", "loesungLead", "loesungKnopf", "loesungTermin"].map(k => (sprache.match(new RegExp(`${k}: '([^']*)'`, "g")) || []).join(" ")).join(" ");
check(!/€|EUR|Euro|\d/.test(abschnitt.replace(/<!--[\s\S]*?-->/g, "").replace(/<[^>]*>/g, "") + loesungEn.replace(/loesung\w+/g, "")), "Abschnitt: keine Preise, keine Fristen, DE und EN");

console.log("\nSmartFormular als TaxTech");
const sf = EIGENE.find(p => p.id === "smartformular");
check(sf.bereich.de === "TaxTech" && sf.bereich.en === "TaxTech" && Object.values(sf.werkzeuge).flat().every(w => w.bereich === "TaxTech"), "partner.js: Bereich TaxTech, DE und EN gleich");
for (const p of ["werkzeuge/smartformular/index.html", "werkzeuge/smartformular/en/index.html"]) check(lesen(p).includes('<ul class="an-chips wz-chips"><li>TaxTech</li></ul>'), `${p}: Chip TaxTech`);
const sfSlider = (start.match(/<article class="wzs-karte">(?:(?!<\/article>)[\s\S])*?<h3>SmartFormular<\/h3>[\s\S]*?<\/article>/g) || []);
check(sfSlider.length === 2 && sfSlider.every(k => k.includes('<span class="wzs-bereich">TaxTech</span>')), "Slider der Startseite: SmartFormular mit TaxTech (DE und EN)");
check(!/smartformular[^\n]*Rechnungswesen<\/li>/i.test(lesen("werkzeuge/index.html")), "Werkzeuge: SmartFormular nicht mehr unter „Rechnungswesen“");

const vk = { de: '<p class="wz-kennz">Vorgeschlagen · <span>robin.vision</span></p>', en: '<p class="wz-kennz">Suggested · <span>robin.vision</span></p>' };
check(["de", "en"].every(l => lesen(l === "en" ? "werkzeuge/en/index.html" : "werkzeuge/index.html").includes(vk[l])) && start.includes('<p class="wzs-kennz">Vorgeschlagen · <span>robin.vision</span></p>') && start.includes('<p class="wzs-kennz">Suggested · <span>robin.vision</span></p>'), "SmartFormular „Vorgeschlagen · robin.vision“ auf Werkzeuge und im Slider");
check(lesen("werkzeuge/smartformular/index.html").includes('<p class="kennz">Vorgeschlagen · <span>robin.vision</span></p>') && lesen("werkzeuge/smartformular/index.html").includes("Vorgeschlagen: robin.vision entwickelt diese Lösung selbst.")
  && lesen("werkzeuge/smartformular/en/index.html").includes("Suggested: robin.vision develops this solution itself.") && !/unbezahlt|unpaid|sponsored/.test(lesen("werkzeuge/smartformular/index.html") + lesen("werkzeuge/smartformular/en/index.html")), "Unterseite SmartFormular: Kennzeichen und eigener Hinweis, nicht „unbezahlt“, ohne sponsored");

console.log("\nWebhain bei den Werkzeugen (Robin, 10.12.2026)");
for (const [l, b] of [["de", "KI-Webdesign"], ["en", "AI web design"]]) {
  const uebersicht = lesen(l === "en" ? "werkzeuge/en/index.html" : "werkzeuge/index.html"), seite = lesen(l === "en" ? "werkzeuge/webhain/en/index.html" : "werkzeuge/webhain/index.html");
  check(uebersicht.includes("<h3>Webhain</h3>") && uebersicht.includes(`<li>${b}</li>`) && uebersicht.includes('wz-logo-wh" aria-hidden="true"><img src="' + (l === "en" ? "../../" : "../") + 'assets/partner/webhain-wortmarke.svg" alt=""'), `${l}: Karte auf Werkzeuge mit „${b}“`);
  check(start.includes(`<span class="wzs-bereich">${b}</span>`), `${l}: Karte im Slider der Startseite`);
  check(seite.includes(`href="https://webhain.com/${l === "en" ? "en/" : ""}" rel="noopener"`) && !/€|EUR|sponsored/.test(seite.slice(seite.search(/<main/), seite.indexOf("</main>"))), `${l}: Unterseite führt zu webhain.com, keine Preise`);
}

console.log("\nWerkzeuge, Über mich, Goch");
check(lesen("werkzeuge/index.html").includes("Manche Lösungen entwickle ich selbst, andere empfehle ich. Eigene Lösungen sind als solche gekennzeichnet.")
  && lesen("werkzeuge/en/index.html").includes("Some solutions I develop myself, others I recommend. My own solutions are labelled as such."), "Satz zur Offenheit auf Werkzeuge, DE und EN");
check(/<h2 id="robin-vision">Was robin.vision ist<\/h2>/.test(lesen("ueber-mich/index.html")) && /<h2 id="robin-vision">What robin.vision is<\/h2>/.test(lesen("about/index.html"))
  && lesen("ueber-mich/index.html").includes('href="../individuelle-loesung/"'), "Über mich: Absatz „Was robin.vision ist“ mit Verweis auf die Individuelle Lösung");
check(!/UG|Gesellschaft|GmbH/.test((lesen("ueber-mich/index.html").match(/<h2 id="robin-vision">[\s\S]*?<\/p>/) || [""])[0]), "Über mich: keine Gesellschaft im Absatz");
const profil = lesen("worker/profile.md").replace(/\s+/g, " "), links = lesen("worker/links.md");
check(profil.includes(KERN.de) && /Individuelle Lösung/.test(profil) && /TaxTech/.test(profil) && !/nicht als „eigenes Produkt“/.test(profil), "Gochs Profil: Kernzeile, Individuelle Lösung, TaxTech, offen gemischt");
check(/KI-nativ auf oder um/.test(profil) && !/zwei Stufen|Marktreifes Produkt/.test(profil) && /Preise und Lieferzeiten nennst du nicht/.test(profil) && /KI-Webdesign/.test(profil), "Gochs Profil: KI-nativ, keine Stufen, keine Preise, Webhain als KI-Webdesign");
check(/^\| individuelle-loesung \|[^\n]*https:\/\/robin\.vision\/individuelle-loesung\/ https:\/\/robin\.vision\/individuelle-loesung\/en\/ \|$/m.test(links), "Gochs Linkliste: individuelle-loesung mit beiden Adressen");

console.log("\nWorker: Betreff der Anfrage");
{
  const mails = [], echt = globalThis.fetch;
  globalThis.fetch = async (url, opt) => { mails.push(JSON.parse(opt.body)); return new Response("{}", { status: 200 }); };
  const env = { RESEND_API_KEY: "test", MAIL_TO: "robin@example.org" }, ctx = { waitUntil() {} };
  const senden = (art, ip) => handleContact(new Request("https://goch.example/contact", { method: "POST", headers: { "CF-Connecting-IP": ip },
    body: JSON.stringify({ lang: "de", art, name: "Erika Muster", email: "erika@example.org", message: "Individuelle Lösung: Anfrage über robin.vision", t: Date.now() - 6000 }) }), env, ctx, {});
  await senden("loesung", "10.0.0.1"); await senden("constructor", "10.0.0.2"); await senden(undefined, "10.0.0.3");
  globalThis.fetch = echt;
  check(mails.map(m => m.subject).join(" | ") === "Website · Individuelle Lösung: Nachricht von Erika Muster | Website: Nachricht von Erika Muster | Website: Nachricht von Erika Muster", "Betreff mit „Individuelle Lösung“ nur bei art=loesung");
}

console.log(fails ? `\n${fails} Prüfung(en) fehlgeschlagen.` : "\nNeues Konzept in Ordnung.");
process.exit(fails ? 1 : 0);

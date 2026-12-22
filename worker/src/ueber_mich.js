// Seite „Über mich“ (ueber-mich/index.html, englisch about/index.html; Robin, 16.10.2026): eine eigene Seite im Rahmen der
// Werkzeugseiten (werkzeug.js, rahmen) mit Foto, Werdegang in Stationen, Kenntnissen, Ehrenamt und dem Weg zu LinkedIn, Termin
// und Nachricht. Der Text steht hier fest (keine Redaktion); tools/ueber-mich-bauen.mjs schreibt beide Seiten. Fakten aus Robins
// Lebenslauf (Stand Juli 2026) und Gochs Profil; Arbeitgeber und Vereine ohne Namen, keine privaten Daten (Rotlinie 09.10.2026).
import { rahmen } from "./werkzeug.js";
import { newsletterKasten } from "./kasten.js";
import { SEITEN } from "./sitemap.js";

const SITE = "https://robin.vision/";
export const LINKEDIN = "https://www.linkedin.com/in/robin-james-lewis-688945283/";
export const PORTRAIT = { datei: "assets/robin-james-lewis.jpg", breite: 720, hoehe: 900 };
// Beide Sprachfassungen mit Pfad im Repository (die Adressen stehen in sitemap.js, SEITEN, damit kein Importkreis entsteht)
export const UEBER_MICH = SEITEN.filter(s => s.id === "ueber-mich").map(s => ({ ...s, pfad: s.adresse + "index.html" }));
export const ueberMichPfad = lang => UEBER_MICH.find(s => s.lang === lang).pfad;
export const ueberMichUrl = lang => SITE + UEBER_MICH.find(s => s.lang === lang).adresse;

const TEXT = {
  de: {
    titel: "Über mich",
    beschr: "Robin James Lewis aus Balingen: vom Handel über die Verwaltungsleitung eines Kulturzentrums zum Steuerfachangestellten. Werkzeuge, Workshops, Ehrenamt.",
    meta: "Robin James Lewis · Balingen",
    alt: "Robin James Lewis, Porträt",
    beruf: "Steuerfachangestellter in Ausbildung",
    einleitung: [
      "Ich bin Robin James Lewis aus Balingen am Fuß der Schwäbischen Alb. Nach dreizehn Jahren im Handel und drei Jahren als Verwaltungsleiter eines Kulturzentrums werde ich Steuerfachangestellter, mit festem Mandantenkreis in Finanzbuchhaltung, Lohn und Jahresabschluss in einer Kanzlei in Balingen. Die Abschlussprüfung läuft im Winter 2026/27.",
      "In der operativen Arbeit und bei der Einarbeitung neuer Mitarbeitender in Verwaltung und Rechnungswesen verschiedener Branchen habe ich gelernt, Abläufe schnell zu durchschauen. Ich sehe, wo dieselben Daten mehrfach erfasst werden – darum ging es in einem meiner ersten <a href=\"{medienbruch}\">Impulse</a> – und wo sich Arbeitsschritte durch verknüpfte Datengrundlagen vereinfachen oder ganz automatisieren lassen. Mit Werkzeugen wie Claude Code mache ich daraus Programme, die sich in den Arbeitsalltag der Mitarbeitenden einfügen und dort funktionieren. In der Kanzlei kommen so Belege und Bankumsätze über Importe statt von Hand in die Buchhaltung, und wiederkehrende Auswertungen erstellt ein kleines Programm statt Handarbeit in Excel. Die Arbeit wird leichter und bindet deutlich weniger Zeit.",
      "Unter robin.vision stelle ich <a href=\"{werkzeuge}\">Werkzeuge</a> für Rechnungswesen, Verwaltung und andere Geschäftsprozesse vor – etwa SmartFormular, dessen Buchungsstapel-Generator und E-Rechnung Start bis 28.02.2027 kostenlos zu testen sind. Ab 2027 analysiere ich mit Kanzleien und Unternehmen ihre Abläufe, schule die Teams – auch in <a href=\"{workshops}\">Workshops</a> zur KI-Kompetenz mit Unterweisung nach EU AI Act – und entwickle mit ihnen weiter, was sich bewährt – mit Werkzeugen, die ich empfehle oder selbst entwickle. Einmal im Monat schreibe ich einen <a href=\"{impulse}\">Impuls</a> zu Automatisierung und KI im Rechnungswesen.",
    ],
    // Absatz „Was robin.vision ist“ mit den vier Säulen (Robin, 21.11.2026, neues Konzept)
    robinVisionTitel: "Was robin.vision ist",
    robinVision: "robin.vision ist mein Studio für KI-Lösungen, mit vier Teilen: eigene Lösungen mit eigener Marke wie SmartFormular und Webhain, <a href=\"{werkzeuge}\">empfohlene Lösungen</a> anderer Anbieter, <a href=\"{workshops}\">Workshops</a>, in denen ich zeige, wie man damit arbeitet, und <a href=\"{loesung}\">individuelle Lösungen</a>, mit denen ich Unternehmen oder Teilbereiche KI-nativ auf- oder umbaue.",
    stationenTitel: "Stationen",
    stationen: [
      ["2007–2016", "Einzelhandel: Verkäufer, später stellvertretender Marktleiter in einem Getränkefachmarkt."],
      ["2016–2020", "Assistent der Niederlassungsleitung derselben Kette: Personalbudget und Mietaufwand für bis zu 56 Filialen, Personalverwaltung, Verträge im Bereich Expansion."],
      ["2020–2023", "Verwaltungsleiter eines soziokulturellen Zentrums: Finanz- und Lohnbuchhaltung, Personal, Immobilien und Drittmittel, kaufmännische Begleitung eines Umbaus mit 10 Mio. € Volumen, Einführung einer Software zur Selbstverwaltung von Personaldaten, Krisenmanagement in der Pandemie."],
      ["seit 2024", "Umschulung zum Steuerfachangestellten; seit 2025 Praxis in einer Kanzlei mit eigenem Mandantenkreis. Dort Umstellung der Kreditoren- und Debitorenbuchhaltung auf automatisierte Importe und Aufbau eines Controlling-Systems mit wöchentlichem Kennzahlenbericht (Python, Schnittstellen)."],
      ["Abschlüsse", "Fachhochschulreife (2007), Ausbildereignungsprüfung der IHK (2017), Vorbereitungskurs DATEV Kanzlei-Rechnungswesen mit Abschluss „sehr gut“ (2023)."],
    ],
    kenntnisseTitel: "Womit ich arbeite",
    // Gruppen statt einzelner Marken (Robin, 18.10.2026): Vorsysteme allgemein statt einzelner Anbieter; die Sprachmodelle, die Robin
    // nutzt, alphabetisch und ohne Rangfolge (Giotto.ai aus Lausanne)
    gruppen: [
      ["Rechnungswesen und Lohn", ["DATEV Kanzlei-Rechnungswesen", "DATEV LODAS · Lohn und Gehalt", "DATEV Unternehmen Online", "ADDISON"]],
      ["Vorsysteme", ["Automatische Belegerfassung", "Belegabruf aus Portalen (Autofetching)", "Importe und Schnittstellen"]],
      ["Im Unternehmen", ["SAP ERP", "Lexware Office"]],
      ["Automatisierung und KI", ["Python", "ChatGPT", "Claude", "Copilot", "Gemini", "Giotto.ai"]],
    ],
    kenntnisse: "Python nutze ich für Automatisierung und Schnittstellen, Sprachmodelle je nach Aufgabe und nach einer festen Regel: Sie bereiten vor, ich entscheide. Ich arbeite auf Deutsch und Englisch.",
    ehrenamtTitel: "Ehrenamt",
    ehrenamt: "Ehrenamtlicher Richter am Verwaltungsgericht Sigmaringen. Zwei Kulturvereine habe ich als Gründungsschatzmeister mit aufgebaut; ich unterstütze Vereine bei Satzung, Gemeinnützigkeit, Buchhaltung und Förderanträgen.",
    vogelTitel: "Warum ein Rotkehlchen",
    vogel: "In meinem Geburtsjahr brütete ein Rotkehlchenpaar am Haus meiner Eltern, und die Jungen schlüpften – so kam ich zu meinem Namen. Auf Englisch heißt das Rotkehlchen robin, auf Walisisch robin goch; mein Vater stammt aus Wales. Deshalb sitzt auf der Startseite ein Rotkehlchen, und deshalb heißt mein Assistent dort Goch.",
    kontaktTitel: "Kontakt",
    linkedin: "Profil auf LinkedIn", termin: "Termin vereinbaren", nachricht: "Nachricht schreiben",
    andere: "This page in English",
  },
  en: {
    titel: "About me",
    beschr: "Robin James Lewis from Balingen, Germany: from retail via running a cultural centre's administration to certified tax clerk. Tools, workshops, voluntary work.",
    meta: "Robin James Lewis · Balingen, Germany",
    alt: "Robin James Lewis, portrait",
    beruf: "Trainee tax clerk",
    einleitung: [
      "I am Robin James Lewis from Balingen at the foot of the Swabian Alb in southern Germany. After thirteen years in retail and three years running the administration of a cultural centre, I am becoming a certified tax clerk, with my own set of clients in bookkeeping, payroll and annual accounts at a tax firm in Balingen. The final examinations take place in the winter of 2026/27.",
      "Working hands-on and training new staff in administration and accounting across different industries has taught me to see through processes quickly. I notice where the same data is entered more than once – the subject of one of my first <a href=\"{medienbruch}\">Food for Thought</a> posts – and where steps can be simplified or fully automated by connecting the underlying data. With tools such as Claude Code I turn this into programs that fit into people's working day and work there. At the tax firm, receipts and bank transactions now reach the books through imports rather than by hand, and recurring reports are produced by a small program instead of by hand in Excel. The work becomes easier and takes considerably less time.",
      "Under robin.vision I present <a href=\"{werkzeuge}\">tools</a> for accounting, administration and other business processes – such as SmartFormular, whose Booking Batch Generator and E-Invoice Start are free to try until 28 February 2027. From 2027 I will analyse processes with firms and companies, train their teams – including in <a href=\"{workshops}\">workshops</a> on AI literacy with EU AI Act training – and build with them on what works – using tools I recommend or develop myself. Once a month I write a <a href=\"{impulse}\">Food for Thought</a> post on automation and AI in accounting.",
    ],
    robinVisionTitel: "What robin.vision is",
    robinVision: "robin.vision is my studio for AI solutions, in four parts: my own solutions under their own brand, such as SmartFormular and Webhain; <a href=\"{werkzeuge}\">recommended solutions</a> from other providers; <a href=\"{workshops}\">workshops</a> in which I show how to work with them; and <a href=\"{loesung}\">custom solutions</a> that make businesses, or parts of them, AI-native.",
    stationenTitel: "Career",
    stationen: [
      ["2007–2016", "Retail: sales assistant, later deputy store manager at a beverage store."],
      ["2016–2020", "Assistant to the branch management of the same chain: staff budget and rent for up to 56 stores, HR administration, contracts for expansion."],
      ["2020–2023", "Head of administration of a socio-cultural centre: bookkeeping and payroll, HR, property and third-party funding, commercial management of a €10 million refurbishment, introduction of employee self-service software, crisis management during the pandemic."],
      ["since 2024", "Retraining as a certified tax clerk; since 2025 in practice at a tax firm with my own set of clients. There I moved accounts payable and receivable from manual entry to automated imports and built a controlling system with a weekly KPI report (Python, APIs)."],
      ["Qualifications", "Advanced technical college entrance qualification (2007), IHK trainer aptitude examination (2017), preparatory course DATEV Kanzlei-Rechnungswesen, passed with distinction (2023)."],
    ],
    kenntnisseTitel: "What I work with",
    gruppen: [
      ["Accounting and payroll", ["DATEV Kanzlei-Rechnungswesen", "DATEV LODAS · Lohn und Gehalt", "DATEV Unternehmen Online", "ADDISON"]],
      ["Upstream systems", ["Automated document capture", "Invoice auto-fetching from portals", "Imports and interfaces"]],
      ["In the business", ["SAP ERP", "Lexware Office"]],
      ["Automation and AI", ["Python", "ChatGPT", "Claude", "Copilot", "Gemini", "Giotto.ai"]],
    ],
    kenntnisse: "I use Python for automation and interfaces, and language models as the task requires, under one fixed rule: they prepare, I decide. I work in German and English.",
    ehrenamtTitel: "Voluntary work",
    ehrenamt: "Lay judge at the Administrative Court of Sigmaringen. I helped set up two cultural associations as founding treasurer, and I support associations with statutes, charitable status, bookkeeping and funding applications.",
    vogelTitel: "Why a robin",
    vogel: "In the year I was born, a pair of robins nested at my parents' house and the chicks hatched – that is how I got my name. In Welsh a robin is a robin goch; my father is from Wales. That is why a robin sits on the home page, and why my assistant there is called Goch.",
    kontaktTitel: "Contact",
    linkedin: "Profile on LinkedIn", termin: "Book an appointment", nachricht: "Write a message",
    andere: "Diese Seite auf Deutsch",
  },
};

// Foto links, der Text läuft daneben und darunter weiter (Robin, 16.10.2026); auf schmalen Bildschirmen steht das Foto über dem Text.
// Abschnitte heben sich ab (Robin, 16.10.2026, Vorbild anthropic.com): Stationen als Zeitleiste mit Jahreszahlen in Kupfer,
// Kenntnisse als Marken in vier Gruppen (Robin, 18.10.2026), Ehrenamt und Rotkehlchen als zwei Karten, Kontakt als Knöpfe wie auf der Startseite.
const CSS = `.portrait-row { margin: 0 0 12px; }
.portrait-row::after { content: ""; display: block; clear: both; }
.portrait { float: left; width: min(240px, 42%); height: auto; margin: 6px 36px 16px 0; border-radius: 3px; border: 1px solid var(--line); box-shadow: 0 1px 2px rgba(0,0,0,.06); }
.einleitung p { font-size: 18px; line-height: 1.65; }
.portrait-row p:last-child { margin-bottom: 0; }
.ueber-mich > h2 { clear: both; }
.stationen { margin: 0; }
.stationen > div { display: grid; grid-template-columns: 128px 1fr; gap: 6px 24px; padding: 20px 0; border-top: 1px solid var(--line); }
.stationen > div:last-child { border-bottom: 1px solid var(--line); }
.stationen dt { margin: 0; padding-top: 5px; font: 500 12px/1.6 var(--sans); letter-spacing: .18em; text-transform: uppercase; color: var(--copper); }
.stationen dd { margin: 0; max-width: 60ch; }
.kenntnisse { margin: 0 0 20px; }
.kenntnisse > div { display: grid; grid-template-columns: 160px 1fr; gap: 8px 24px; padding: 16px 0; border-top: 1px solid var(--line); }
.kenntnisse > div:last-child { border-bottom: 1px solid var(--line); }
.kenntnisse dt { margin: 0; padding-top: 9px; font: 500 12px/1.4 var(--sans); letter-spacing: .1em; text-transform: uppercase; color: var(--copper); }
.kenntnisse dd { margin: 0; }
.kenntnisse .marken { margin: 0; }
.marken { list-style: none; margin: 0 0 20px; padding: 0; display: flex; flex-wrap: wrap; gap: 8px; }
.marken li { margin: 0; max-width: none; text-align: left; font: 400 14px/1.2 var(--sans); padding: 8px 12px; border: 1px solid var(--line); border-radius: 3px; background: rgba(255,255,255,.45); color: var(--ink); }
.karten { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; margin: 72px 0 0; }
.karte { position: relative; padding: 26px 24px 22px; border: 1px solid var(--line); border-radius: 3px; background: rgba(255,255,255,.45); }
.karte h2 { margin: 0 0 12px; font: 400 23px/1.25 var(--serif); color: var(--green); }
.karte p { margin: 0; font-size: 15.5px; max-width: none; }
.karte.vogel img { position: absolute; right: 18px; top: 12px; width: 92px; height: auto; }
.karte.vogel h2 { padding-right: 104px; }
.wege { display: flex; flex-wrap: wrap; gap: 10px 14px; align-items: center; margin: 0 0 20px; padding: 0; list-style: none; }
.wege li { margin: 0; max-width: none; }
.wege .knopf { display: inline-block; padding: 11px 18px; border-radius: 3px; text-decoration: none; font-size: 15px; background: var(--green); color: var(--paper); border: 1px solid var(--green); }
.wege .knopf:hover { background: #082d22; color: var(--paper); }
.wege .zweit { background: transparent; color: var(--ink); border-color: var(--copper); }
.wege .zweit:hover { background: rgba(184,114,79,.08); color: var(--ink); }
.wege .mail { font-size: 15px; }
@media (max-width: 720px) { .karten { grid-template-columns: 1fr; } }
@media (max-width: 600px) { .portrait { float: none; display: block; width: auto; max-width: 200px; margin: 0 0 20px; } .stationen > div, .kenntnisse > div { grid-template-columns: 1fr; gap: 4px; } .kenntnisse dt { padding-top: 0; } .karte.vogel img { position: static; display: block; margin: 0 0 10px; width: 80px; } .karte.vogel h2 { padding-right: 0; } }`;

const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function ueberMichSeite(lang) {
  const t = TEXT[lang];
  if (!t) throw new Error("Unbekannte Sprache: " + lang);
  const andere = lang === "en" ? "de" : "en", up = "../", home = up + (lang === "en" ? "?lang=en" : "");
  const canonical = ueberMichUrl(lang);
  const main = `<article class="ueber-mich">
<h1>${t.titel}</h1>
<p class="meta">${t.meta} · <a href="${LINKEDIN}" rel="me noopener" target="_blank">LinkedIn</a></p>
<div class="portrait-row">
<img class="portrait" src="${up}${PORTRAIT.datei}" width="${PORTRAIT.breite}" height="${PORTRAIT.hoehe}" alt="${esc(t.alt)}" decoding="async">
<div class="einleitung">
${t.einleitung.map(p => `<p>${p.replace("{werkzeuge}", up + (lang === "en" ? "werkzeuge/en/" : "werkzeuge/")).replace("{impulse}", up + (lang === "en" ? "blog/en/" : "blog/")).replace("{workshops}", up + (lang === "en" ? "workshops/en/" : "workshops/")).replace("{medienbruch}", up + (lang === "en" ? "blog/seamless-data-flow-where-data-still-changes-media/" : "blog/medienbruchfreiheit-wo-daten-heute-noch-das-medium-wechseln/"))}</p>`).join("\n")}
</div>
</div>
<h2 id="robin-vision">${t.robinVisionTitel}</h2>
<p>${t.robinVision.replace("{werkzeuge}", up + (lang === "en" ? "werkzeuge/en/" : "werkzeuge/")).replace("{workshops}", up + (lang === "en" ? "workshops/en/" : "workshops/")).replace("{loesung}", up + (lang === "en" ? "individuelle-loesung/en/" : "individuelle-loesung/"))}</p>
<h2 id="stationen">${t.stationenTitel}</h2>
<dl class="stationen">
${t.stationen.map(([wann, was]) => `<div><dt>${wann}</dt><dd>${was}</dd></div>`).join("\n")}
</dl>
<h2 id="kenntnisse">${t.kenntnisseTitel}</h2>
<dl class="kenntnisse">
${t.gruppen.map(([gruppe, liste]) => `<div><dt>${esc(gruppe)}</dt><dd><ul class="marken">${liste.map(m => `<li>${esc(m)}</li>`).join("")}</ul></dd></div>`).join("\n")}
</dl>
<p>${t.kenntnisse}</p>
<div class="karten">
<section class="karte"><h2 id="ehrenamt">${t.ehrenamtTitel}</h2><p class="frei">${t.ehrenamt}</p></section>
<section class="karte vogel"><img src="${up}assets/signatur-rotkehlchen.png" alt="" width="240" height="146" decoding="async"><h2 id="rotkehlchen">${t.vogelTitel}</h2><p class="frei">${t.vogel}</p></section>
</div>
<h2 id="kontakt">${t.kontaktTitel}</h2>
<ul class="wege">
<li><a class="knopf" href="${LINKEDIN}" rel="me noopener" target="_blank">${t.linkedin}</a></li>
<li><a class="knopf zweit" href="${home}#kontakt">${t.termin}</a></li>
<li><a class="knopf zweit" href="${home}#nachricht">${t.nachricht}</a></li>
<li><a class="mail" href="mailto:robin@robin.vision">robin@robin.vision</a></li>
</ul>
<p class="meta"><a href="${up}${UEBER_MICH.find(s => s.lang === andere).adresse}" lang="${andere}" hreflang="${andere}">${t.andere}</a></p>
${newsletterKasten(lang, up, "impuls")}
</article>`;
  // Strukturierte Daten: Profilseite der Person, Foto und LinkedIn als weiteres Profil
  const jsonld = JSON.stringify({ "@context": "https://schema.org", "@type": "ProfilePage", url: canonical, inLanguage: lang,
    mainEntity: { "@type": "Person", "@id": SITE + "#person", name: "Robin James Lewis", url: SITE, image: SITE + PORTRAIT.datei, jobTitle: t.beruf,
      address: { "@type": "PostalAddress", addressLocality: "Balingen", addressCountry: "DE" }, email: "mailto:robin@robin.vision",
      knowsLanguage: ["de", "en"], sameAs: [LINKEDIN] } }).replace(/</g, "\\u003c");
  return rahmen({ goch: "robin", lang, up, titel: t.titel, beschr: t.beschr, canonical,
    alternates: [{ lang, href: canonical }, { lang: andere, href: ueberMichUrl(andere) }],
    head: `<meta property="og:image" content="${SITE}${PORTRAIT.datei}">\n<script type="application/ld+json">${jsonld}</script>\n`, css: CSS, main, aktiv: "about" });
}

// Seite „Individuelle Lösung“ (individuelle-loesung/, englisch individuelle-loesung/en/; Robin, 21.11.2026: Menü „Werkzeuge · Individuelle
// Lösung (neu) · Workshops · Über mich“). Seit 10.12.2026 (Robin): Unternehmen oder
// Teilbereiche KI-nativ auf- oder umbauen, Kontakt oder Termin; keine Stufen, keine Beispiele, bis es eigene gibt. Ohne Preise,
// ohne Fristen und ohne Zahlung auf der Seite; „Sie erhalten vorab ein Angebot“. Anfrageformular (Robin, 21.11.2026: „individuelle lösung mit
// passendem formular, das lust auf die dienstleistung macht und nicht nur email anbieten“) nach dem Muster „Software vorschlagen“
// (uebersicht.js): an Gochs /contact wie das Kontaktformular der Startseite (Datenschutz: Abschnitt Kontaktformular), Falle und
// Ladezeitpunkt, art: "loesung" setzt im Worker den Betreff „Website · Individuelle Lösung: …“. Termin und E-Mail klein darunter. Text fest im Code (keine Redaktion); tools/individuelle-loesung-bauen.mjs schreibt beide Seiten.
import { ANFRAGE_CSS, ANFRAGE_FELDER, ANFRAGE_TEXTE } from "./anfrage_felder.js";
import { rahmen } from "./werkzeug.js";
import { newsletterKasten } from "./kasten.js";
import { SEITEN } from "./sitemap.js";
import { KONTAKT_ENDPUNKT } from "./uebersicht.js";

const SITE = "https://robin.vision/";
export const LOESUNG = SEITEN.filter(s => s.id === "individuelle-loesung").map(s => ({ ...s, pfad: s.adresse + "index.html" }));
const url = lang => SITE + LOESUNG.find(s => s.lang === lang).adresse;

const TEXT = {
  de: {
    titel: "Individuelle Lösung", seitentitel: "Individuelle Lösung: KI-nativ arbeiten – robin.vision",
    beschr: "Sie möchten Ihr Unternehmen oder Teilbereiche KI-nativ auf- oder umbauen? Holen Sie ein unverbindliches Angebot ein oder buchen Sie einen Termin.",
    untertitel: "Sie möchten Ihr Unternehmen oder bestimmte Teilbereiche KI-nativ auf- oder umbauen?",
    aufruf: "Kontaktieren Sie mich jetzt für ein unverbindliches Angebot oder buchen Sie einen Termin.",
    direkt: "Angebot anfragen", termin: "Termin buchen",
    // Robin, 01.01.2027: „ein teil davon oder ein konkretes beispiel dafür“, deshalb als Beispiel unter den beiden Gedächtniskarten. Gebucht wird nicht hier (§ 6 Abs. 1 Nr. 1 StBerG).
    buchhaltungTitel: "Ein konkretes Beispiel: Vorbereitende Buchhaltung",
    buchhaltungEinstieg: "Ihr Gedächtnis weiß, welche Belege wann gebraucht werden. Der KI-Assistent sammelt und ordnet sie und meldet, was fehlt.",
    buchhaltung: [
      ["Für Unternehmen und Vereine", "Die Unterlagen für Ihre Steuerberatung kosten Sie zu viel Zeit?", "Belege suchen, Rückfragen klären, Fehlendes nachreichen: Das hält Sie von Ihrer eigentlichen Arbeit ab. Ich vereinfache Ihre vorbereitende Buchhaltung oder übernehme sie ganz. Ihre Steuerberatung bekommt geordnete, vollständige Unterlagen. Gebucht wird weiterhin dort oder bei Ihnen."],
      ["Für Steuerkanzleien", "Ihre Mandanten liefern unregelmäßig, unvollständig oder jedes Mal anders?", "Dann verbringt Ihr Team viel Zeit mit Nachfragen und Sortieren. Ich richte mit Ihnen einen festen Ablauf ein: Ihre Mandanten wissen, was wann gebraucht wird, und Fehlendes fällt früh auf."],
    ],
    buchhaltungSchluss: "Lassen Sie uns darüber sprechen.",
    gedaechtnisTitel: "Sie möchten mit KI arbeiten?",
    gedaechtnis: "Dann braucht die KI Ihr Wissen: Abläufe, Regeln und Entscheidungen an einem Ort, in Ihren eigenen Dateien. Ich richte das Gedächtnis und die passenden KI-Assistenten ein und schule Ihr Team.",
    unternehmenZeile: "Im Unternehmen",
    unternehmenTitel: "Unternehmensgedächtnis",
    unternehmen: "Für Unternehmen und Kanzleien. Wissen bleibt, auch wenn jemand geht.",
    vereineZeile: "Im Verein",
    vereineTitel: "Vereinsgedächtnis",
    vereine: "Für Vereine und gemeinnützige Organisationen. Entlastung für Vorstand und Ehrenamt.",
    ansehen: "Ansehen",
    wasTitel: "Was KI-nativ heißt",
    was: "In einem KI-nativen Unternehmen ist die KI von Anfang an in den Abläufen eingeplant. Sie bereitet die Arbeit vor, die Menschen prüfen und entscheiden. Das geht mit einem neuen Unternehmen genauso wie mit einem einzelnen Bereich eines bestehenden, etwa der Verwaltung.",
    moeglichTitel: "Was ich für Sie tun kann",
    moeglich: [["Neues Unternehmen aufbauen", "Abläufe, Werkzeuge und KI-Assistenten werden von Anfang an zusammen geplant."], ["Bestehendes Unternehmen umbauen", "Wir gehen Ihre Abläufe durch und bauen Schritt für Schritt um, was sich lohnt."], ["Einzelnen Bereich auf- oder umbauen", "Etwa die Verwaltung oder das Rechnungswesen. Alles andere läuft weiter wie bisher."]],
    ablaufTitel: "So läuft es ab",
    ablauf: [
      ["Sie melden sich", "Schreiben Sie mir in ein paar Sätzen, was Sie vorhaben, oder buchen Sie gleich einen Termin."],
      ["Wir sprechen darüber", "Wir sehen uns an, wie Sie heute arbeiten, und klären, wo KI Ihnen Arbeit abnehmen kann."],
      ["Sie erhalten ein Angebot", "Darin steht, was ich für Sie aufbaue oder umbaue. Das Angebot ist unverbindlich."],
    ],
    grenzenTitel: "Was ich nicht mache",
    grenzen: ["keine Steuer- oder Rechtsberatung und nichts, wofür es eine besondere Erlaubnis braucht"],
    // Robin, 10.12.2026: „ich muss mit mandantendatn und gesundheitdaten und anderen sensiblen daten arbeiten dürfen“
    vertraulichTitel: "Vertrauliche Daten",
    vertraulich: "Mit vertraulichen Daten arbeite ich erst, wenn Datenschutz und Verschwiegenheit vertraglich geregelt sind.",
    anfrageTitel: "Unverbindliches Angebot anfragen",
    anfrage: "Schreiben Sie mir kurz, worum es geht. Ich melde mich persönlich bei Ihnen.",
    felder: { name: "Name", email: "E-Mail-Adresse", firma: "Unternehmen oder Kanzlei", art: "Worum geht es?", budget: "Ihr Budget", text: "Was haben Sie vor?", optional: "(freiwillig)", waehlen: "Bitte wählen" },
    artWerte: ["Unternehmen neu aufbauen", "Unternehmen umbauen", "Einzelnen Bereich auf- oder umbauen", "Weiß ich noch nicht"],
    // Budget (Robin, 21.11.2026: „budget noch abfragen“; 10.12.2026: „Ja, höher“): nur der Rahmen des Kunden, keine Angabe, was eine Lösung kostet
    budgetWerte: ["bis 2.500 €", "2.500 bis 10.000 €", "10.000 bis 25.000 €", "mehr als 25.000 €", "Weiß ich noch nicht"],
    platzhalter: "Welcher Bereich soll KI-nativ werden? Wie läuft es dort heute, und was soll anders werden?",
    textHinweis: "Bitte keine Mandanten- oder Gesundheitsdaten und keine echten personenbezogenen Daten mitschicken.",
    senden: "Anfrage senden", sendet: "Wird gesendet …",
    gesendet: "Danke, Ihre Anfrage ist angekommen. Ich melde mich persönlich bei Ihnen.",
    fehler: "Das Senden hat nicht geklappt. Schreiben Sie mir bitte direkt an robin@robin.vision.",
    betreff: "Individuelle Lösung: Anfrage über robin.vision",
    lieber: "Lieber im Gespräch?",
    andere: "This page in English",
  },
  en: {
    titel: "Custom solution", seitentitel: "Custom solution: becoming AI-native – robin.vision",
    beschr: "Would you like to build or rebuild your business, or parts of it, as AI-native? Request a non-binding quote or book an appointment.",
    untertitel: "Would you like to build or rebuild your business, or specific parts of it, as AI-native?",
    aufruf: "Contact me now for a non-binding quote or book an appointment.",
    direkt: "Request a quote", termin: "Book an appointment",
    buchhaltungTitel: "A practical example: bookkeeping preparation",
    buchhaltungEinstieg: "Your shared memory knows which documents are needed and when. The AI assistant collects and sorts them and tells you what is missing.",
    buchhaltung: [
      ["For businesses and non-profits", "Is preparing documents for your tax adviser taking up too much of your time?", "Searching for receipts, answering queries, sending what is missing: it all keeps you from your actual work. I simplify your bookkeeping preparation or take it over entirely. Your tax adviser receives complete, well-organised documents. The bookkeeping entries are still made there or by you."],
      ["For tax firms", "Do your clients send documents irregularly, incompletely or differently every time?", "Then your team spends a lot of time chasing and sorting. Together we set up a fixed process: your clients know what is needed and when, and anything missing is noticed early."],
    ],
    buchhaltungSchluss: "Let's talk about it.",
    gedaechtnisTitel: "Would you like to work with AI?",
    gedaechtnis: "AI needs to know how you work. We bring your workflows, rules and decisions together in your own files. I set up a shared memory and the right AI assistants, then train your team.",
    unternehmenZeile: "In your business",
    unternehmenTitel: "Shared memory for businesses",
    unternehmen: "For businesses and professional firms. When someone leaves, their knowledge stays with the team.",
    vereineZeile: "In your non-profit",
    vereineTitel: "Shared memory for non-profits",
    vereine: "For associations and non-profit organisations. Support for board members and volunteers.",
    ansehen: "Learn more",
    wasTitel: "What AI-native means",
    was: "In an AI-native business, AI is part of the workflows from the start. It prepares the work, people check it and decide. This works for a new business as well as for a single area of an existing one, such as administration.",
    moeglichTitel: "What I can do for you",
    moeglich: [["Build a new business", "Workflows, tools and AI assistants are planned together from the start."], ["Rebuild an existing business", "We go through your workflows and rebuild, step by step, whatever is worth it."], ["Build or rebuild a single area", "Such as administration or accounting. Everything else carries on as before."]],
    ablaufTitel: "How it works",
    ablauf: [
      ["You get in touch", "Tell me in a few sentences what you have in mind, or book an appointment straight away."],
      ["We talk it through", "We look at how you work today and find out where AI can take work off your hands."],
      ["You receive a quote", "It sets out what I will build or rebuild for you. The quote is non-binding."],
    ],
    grenzenTitel: "What I don't do",
    grenzen: ["no tax or legal advice, and nothing that requires a special licence"],
    vertraulichTitel: "Confidential data",
    vertraulich: "I only work with confidential data once data protection and confidentiality have been agreed by contract.",
    anfrageTitel: "Request a non-binding quote",
    anfrage: "Tell me briefly what it is about. I'll get back to you personally.",
    felder: { name: "Name", email: "Email address", firma: "Company or firm", art: "What is it about?", budget: "Your budget", text: "What do you have in mind?", optional: "(optional)", waehlen: "Please choose" },
    artWerte: ["Building a new business", "Rebuilding a business", "Building or rebuilding one area", "Not sure yet"],
    budgetWerte: ["up to €2,500", "€2,500 to €10,000", "€10,000 to €25,000", "more than €25,000", "Not sure yet"],
    platzhalter: "Which area should become AI-native? How does it work today, and what should change?",
    textHinweis: "Please don't send client data, health data or any real personal data.",
    senden: "Send enquiry", sendet: "Sending …",
    gesendet: "Thank you, your enquiry has arrived. I'll get back to you personally.",
    fehler: "Sending did not work. Please email me directly at robin@robin.vision.",
    betreff: "Individuelle Lösung: Anfrage über robin.vision (English)",
    lieber: "Prefer to talk?",
    andere: "Diese Seite auf Deutsch",
  },
};

const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Knöpfe und Formular: Fläche --surface statt grauem Weiß-Schleier (Robin, 22.11.2026)
export const LO_CSS = `.lo-wahl { list-style: none; margin: 0 0 10px; padding: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px; }
.lo-wahl li { margin: 0; max-width: none; padding: 16px 18px; border: 1px solid var(--line); border-left: 2px solid var(--copper); border-radius: 3px; background: var(--surface); text-align: left; }
.lo-wahl strong { display: block; font: 500 19px/1.3 var(--serif); color: var(--ink); }
.lo-wahl span { display: block; margin-top: 4px; color: var(--ink-soft); font-size: 15px; }
.schritte { list-style: none; counter-reset: schritt; margin: 0 0 10px; padding: 0; }
.schritte li { counter-increment: schritt; display: grid; grid-template-columns: 44px 1fr; gap: 4px 14px; padding: 18px 0; border-top: 1px solid var(--line); max-width: none; text-align: left; }
.schritte li:last-child { border-bottom: 1px solid var(--line); }
.schritte li::before { content: counter(schritt); grid-row: span 2; width: 34px; height: 34px; display: grid; place-items: center; border: 1px solid var(--copper); border-radius: 50%; font: 400 18px/1 var(--serif); color: var(--copper); }
.schritte strong { font: 500 19px/1.3 var(--serif); color: var(--ink); }
.schritte span { color: var(--ink-soft); }
.lo-wege { list-style: none; margin: 0 0 8px; padding: 0; display: flex; flex-wrap: wrap; gap: 8px; }
.lo-wege li { margin: 0; max-width: none; }
.lo-wege a { display: inline-flex; align-items: center; min-height: 44px; padding: 8px 12px; border: 1px solid var(--copper); border-radius: 3px; background: var(--surface); color: var(--ink); font: 400 15px/1.2 var(--sans); text-decoration: none; }
.lo-wege a.anfrage-link { background: var(--green); color: var(--paper); border-color: var(--green); }
.lo-wege a:hover, .lo-wege a:focus-visible { text-decoration: underline; text-underline-offset: .2em; }
.grenzen { margin: 0 0 18px; padding-left: 1.2em; }
.grenzen li { margin: 0 0 6px; text-align: left; }
.loesung .hinweis { color: var(--ink-muted); font-size: 13px; }
.lo-form { margin: 22px 0 10px; padding: 22px 24px 18px; border: 1px solid var(--line); border-left: 2px solid var(--copper); border-radius: 3px; background: var(--surface); }
.lo-form .reihe { display: grid; grid-template-columns: 1fr 1fr; gap: 0 18px; }
.lo-form label { display: block; font-size: 14px; color: var(--ink-soft); margin: 12px 0 4px; }
.lo-form label span { color: var(--ink-muted); }
.lo-form input, .lo-form select, .lo-form textarea { width: 100%; font: inherit; font-size: 16px; padding: 9px 11px; border: 1px solid var(--line); border-radius: 3px; background: var(--paper); color: var(--ink); }
.lo-form textarea { min-height: 170px; resize: vertical; }
.lo-form select { min-height: 44px; }
.lo-form input:focus-visible, .lo-form select:focus-visible, .lo-form textarea:focus-visible { outline: 1px solid var(--copper); outline-offset: 1px; border-color: var(--copper); }
.lo-form .feldhinweis { margin: 6px 0 0; font-size: 13px; color: var(--ink-soft); }
.lo-form button { margin-top: 18px; padding: 11px 20px; border: 1px solid var(--green); border-radius: 3px; background: var(--green); color: var(--paper); font: inherit; font-size: 15px; cursor: pointer; }
.lo-form button:hover { text-decoration: underline; }
.lo-form button:disabled { opacity: .6; cursor: default; }
.lo-form .status { min-height: 1.4em; margin: 10px 0 0; font-size: 15px; }
.lo-form .status.ok { color: var(--green); } .lo-form .status.warn { color: var(--ink); }
.lo-form .falle { position: absolute; left: -9999px; width: 1px; height: 1px; overflow: hidden; }
.lo-form .hinweis { margin: 8px 0 0; }
.lo-weitere { font-size: 15px; color: var(--ink-soft); }
@media (max-width: 600px) { .lo-form { padding: 18px 16px 14px; } .lo-form .reihe { grid-template-columns: 1fr; } .lo-form textarea { min-height: 210px; } }`;

const GEDAECHTNIS_CSS = `.lo-gedaechtnis { grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr)); grid-auto-rows: 1fr; margin-top: 16px; }
.lo-gedaechtnis li { display: grid; padding: 0; border: 0; }
.lo-gedaechtnis a { display: flex; flex-direction: column; min-height: 44px; padding: 16px 18px; border: 1px solid var(--line); border-left: 2px solid var(--copper); border-radius: 3px; font: inherit; text-decoration: none; overflow-wrap: anywhere; }
.lo-gedaechtnis a:hover { border-color: var(--copper); text-decoration: none; }
.lo-gedaechtnis a:focus-visible { outline: 2px solid var(--green); outline-offset: 3px; }
.lo-buchhaltung { grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr)); }
.lo-sprechen { margin-top: 14px; }
.lo-sprechen a { display: inline-flex; align-items: center; min-height: 44px; }
.lo-gedaechtnis .lo-bereich, .lo-buchhaltung .lo-bereich { margin: 0 0 4px; font-size: 13px; }
.lo-gedaechtnis .lo-ansehen { margin-top: auto; padding-top: 12px; color: var(--green); text-decoration: underline; text-decoration-color: var(--copper); text-underline-offset: .2em; }`;

// Formular: prüft im Browser, sendet an Gochs /contact (wie das Kontaktformular der Startseite), meldet das Ergebnis im Statusfeld
export const anfrageSkript = (lang, t, art = "loesung") => `<script>
(() => {
  'use strict';
  const form = document.getElementById('loesung-anfrage'); if (!form) return;
  const status = document.getElementById('loesung-status'), knopf = document.getElementById('loesung-senden'), geladen = Date.now();
  const T = ${JSON.stringify({ betreff: t.betreff, firma: t.felder.firma, art: t.felder.art, ...(t.budgetWerte ? { budget: t.felder.budget } : {}), sendet: t.sendet, gesendet: t.gesendet, ungueltig: ANFRAGE_TEXTE[lang].ungueltig, fehler: t.fehler })};
  const say = (text, art) => { status.textContent = text; status.className = 'status' + (art ? ' ' + art : ''); };
${ANFRAGE_FELDER}
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (knopf.disabled || !pruefeFormular()) return;
    const d = Object.fromEntries(new FormData(form));
    const name = (d.name || '').trim(), email = (d.email || '').trim(), text = (d.text || '').trim();
    const message = [T.betreff, '', d.firma && d.firma.trim() ? T.firma + ': ' + d.firma.trim() : null, d.art ? T.art.replace(/\\?$/, '') + ': ' + d.art : null, d.budget ? T.budget + ': ' + d.budget : null, '', text].filter(x => x !== null).join('\\n').replace(/\\n{3,}/g, '\\n\\n').trim();
    knopf.disabled = true; say(T.sendet);
    try {
      const r = await fetch(${JSON.stringify(KONTAKT_ENDPUNKT)}, { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ lang: ${JSON.stringify(lang)}, art: '${art}', name, email, phone: '', message, website: d.website || '', t: geladen }) });
      const out = await r.json().catch(() => ({}));
      if (r.ok && out.ok) { say(T.gesendet, 'ok'); form.reset(); } else say(out.error || T.fehler, 'warn');
    } catch (_) { say(T.fehler, 'warn'); }
    knopf.disabled = false;
  });
  form.hidden = false;
})();
</script>`;

// Anfrageformular, auch für die beiden Gedächtnis-Seiten; ohne budgetWerte entfällt das Feld „Ihr Budget“
export const anfrageFormular = (lang, t, up) => `<form class="lo-form" id="loesung-anfrage" method="post" hidden novalidate>
<div class="reihe">
<div><label for="l-name">${esc(t.felder.name)}</label><input type="text" id="l-name" name="name" maxlength="80" minlength="2" data-fehler="${esc(ANFRAGE_TEXTE[lang].name)}" required autocomplete="name"></div>
<div><label for="l-email">${esc(t.felder.email)}</label><input type="email" id="l-email" name="email" maxlength="120" pattern=".{1,64}@.+[.].{2,}" data-fehler="${esc(ANFRAGE_TEXTE[lang].email)}" required autocomplete="email"></div>
<div><label for="l-firma">${esc(t.felder.firma)} <span>${esc(t.felder.optional)}</span></label><input type="text" id="l-firma" name="firma" maxlength="120" autocomplete="organization"></div>
<div><label for="l-art">${esc(t.felder.art)} <span>${esc(t.felder.optional)}</span></label><select id="l-art" name="art"><option value="">${esc(t.felder.waehlen)}</option>${t.artWerte.map(w => `<option>${esc(w)}</option>`).join("")}</select></div>
${t.budgetWerte ? `<div><label for="l-budget">${esc(t.felder.budget)} <span>${esc(t.felder.optional)}</span></label><select id="l-budget" name="budget"><option value="">${esc(t.felder.waehlen)}</option>${t.budgetWerte.map(w => `<option>${esc(w)}</option>`).join("")}</select></div>
` : ""}</div>
<label for="l-text">${esc(t.felder.text)}</label><textarea id="l-text" name="text" maxlength="2500" minlength="20" data-fehler="${esc(ANFRAGE_TEXTE[lang].text)}" required aria-describedby="l-text-hinweis" placeholder="${esc(t.platzhalter)}"></textarea>
<p class="feldhinweis" id="l-text-hinweis">${esc(t.textHinweis)}</p>
<div class="falle" aria-hidden="true"><label for="l-website">Website</label><input type="text" id="l-website" name="website" tabindex="-1" autocomplete="off"></div>
<button type="submit" id="loesung-senden">${esc(t.senden)}</button>
<p class="status" id="loesung-status" role="status" aria-live="polite"></p>
<p class="meta hinweis">${esc(ANFRAGE_TEXTE[lang].datenschutz)} <a href="${up}${lang === "en" ? "?lang=en" : ""}#privacy">${esc(ANFRAGE_TEXTE[lang].hinweis)}</a></p>
</form>`;

export const loesungText = lang => TEXT[lang];
export function loesungSeite(lang) {
  const t = TEXT[lang];
  if (!t) throw new Error("Unbekannte Sprache: " + lang);
  const andere = lang === "en" ? "de" : "en", up = lang === "en" ? "../../" : "../", home = up + (lang === "en" ? "?lang=en" : "");
  const canonical = url(lang);
  const angebot = (id, zeile, titel, text) => `<li><a href="${up}${SEITEN.find(s => s.id === id && s.lang === lang).adresse}">
<span class="lo-bereich">${esc(zeile)}</span>
<strong>${esc(titel)}</strong>
<span>${esc(text)}</span>
<span class="lo-ansehen">${esc(t.ansehen)}</span>
</a></li>`;
  const main = `<article class="loesung">
<h1>${esc(t.titel)}</h1>
<p class="untertitel">${esc(t.untertitel)}</p>
<p>${esc(t.aufruf)}</p>
<ul class="lo-wege"><li><a class="anfrage-link" href="#anfrage">${esc(t.direkt)}</a></li><li><a href="${home}#kontakt">${esc(t.termin)}</a></li></ul>
<h2 id="gedaechtnis">${esc(t.gedaechtnisTitel)}</h2>
<p>${esc(t.gedaechtnis)}</p>
<ul class="lo-wahl lo-gedaechtnis">
${angebot("unternehmen", t.unternehmenZeile, t.unternehmenTitel, t.unternehmen)}
${angebot("vereine", t.vereineZeile, t.vereineTitel, t.vereine)}
</ul>
<h2 id="vorbereitende-buchhaltung">${esc(t.buchhaltungTitel)}</h2>
<p>${esc(t.buchhaltungEinstieg)}</p>
<ul class="lo-wahl lo-buchhaltung">
${t.buchhaltung.map(([zeile, titel, text]) => `<li><span class="lo-bereich">${esc(zeile)}</span><strong>${esc(titel)}</strong><span>${esc(text)}</span></li>`).join("\n")}
</ul>
<p class="lo-sprechen"><strong>${esc(t.buchhaltungSchluss)}</strong> <a href="${home}#kontakt">${esc(t.termin)}</a></p>
<h2 id="was">${esc(t.wasTitel)}</h2>
<p>${esc(t.was)}</p>
<h2 id="moeglich">${esc(t.moeglichTitel)}</h2>
<ul class="lo-wahl">
${t.moeglich.map(([titel, text]) => `<li><strong>${esc(titel)}</strong><span>${esc(text)}</span></li>`).join("\n")}
</ul>
<h2 id="ablauf">${esc(t.ablaufTitel)}</h2>
<ol class="schritte">
${t.ablauf.map(([titel, text]) => `<li><strong>${esc(titel)}</strong><span>${esc(text)}</span></li>`).join("\n")}
</ol>
<h2 id="vertrauliche-daten">${esc(t.vertraulichTitel)}</h2>
<p>${esc(t.vertraulich)}</p>
<h2 id="grenzen">${esc(t.grenzenTitel)}</h2>
<ul class="grenzen">
${t.grenzen.map(g => `<li>${esc(g)}</li>`).join("\n")}
</ul>
<h2 id="anfrage">${esc(t.anfrageTitel)}</h2>
<p class="frei">${esc(t.anfrage)}</p>
${anfrageFormular(lang, t, up)}
<p class="lo-weitere">${esc(t.lieber)} <a href="${home}#kontakt">${esc(t.termin)}</a> · <a href="mailto:robin@robin.vision">robin@robin.vision</a></p>
<p class="meta"><a href="${up}${LOESUNG.find(s => s.lang === andere).adresse}" lang="${andere}" hreflang="${andere}">${esc(t.andere)}</a></p>
${newsletterKasten(lang, up, "impuls")}
</article>
${anfrageSkript(lang, t)}`;
  return rahmen({ goch: "loesung", lang, up, titel: t.titel, seitentitel: t.seitentitel, beschr: t.beschr, canonical,
    alternates: [{ lang, href: canonical }, { lang: andere, href: url(andere) }], css: LO_CSS + "\n" + GEDAECHTNIS_CSS + "\n" + ANFRAGE_CSS, main, aktiv: "loesung" });
}

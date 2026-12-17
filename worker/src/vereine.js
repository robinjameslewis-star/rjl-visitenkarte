// Seite „Vereinsgedächtnis“ (vereine/, englisch vereine/en/; Robin, 17.12.2026): Angebot für Vereine und gemeinnützige Organisationen in
// drei Stufen. Ohne Preise (Robin: „erstmal noch ohne preis wie bei individueller lösung“), kein Name des Pilotvereins ohne dessen Ja,
// keine Zusagen zu Einsparungen, Vereinstarifen oder Förderung. Formular und Stile aus individuelle_loesung.js, ohne Budgetfrage;
// art: "verein" setzt im Worker den Betreff. Kein Menüpunkt; tools/vereine-bauen.mjs schreibt beide Seiten.
import { ANFRAGE_CSS } from "./anfrage_felder.js";
import { LO_CSS, anfrageFormular, anfrageSkript } from "./individuelle_loesung.js";
import { rahmen } from "./werkzeug.js";
import { newsletterKasten } from "./kasten.js";
import { SEITEN } from "./sitemap.js";

const SITE = "https://robin.vision/";
export const VEREINE = SEITEN.filter(s => s.id === "vereine").map(s => ({ ...s, pfad: s.adresse + "index.html" }));
const url = lang => SITE + VEREINE.find(s => s.lang === lang).adresse;

const TEXT = {
  de: {
    titel: "Vereinsgedächtnis",
    seitentitel: "Vereinsgedächtnis: KI für Vereine – robin.vision",
    beschr: "Ein digitales Gedächtnis und KI-Assistenten für Vereine und gemeinnützige Organisationen. Unverbindliches Angebot anfragen oder Termin buchen.",
    untertitel: "Wissen, das bleibt. Für Vereine und gemeinnützige Organisationen.",
    aufruf: "Ich gebe Ihrer Organisation ein digitales Gedächtnis und Unterstützung im Arbeitsalltag, damit mehr Zeit für das bleibt, wofür Sie gegründet wurden.",
    direkt: "Angebot anfragen",
    termin: "Termin buchen",
    kennenTitel: "Kennen Sie das?",
    kennen: ["Die Satzung liegt in einem Postfach, das Protokoll auf einem Laptop, der Förderbescheid in einem Ordner zu Hause.", "Ein Vorstandsmitglied hört auf, und mit ihm geht, was nie aufgeschrieben wurde.", "Der nächste Förderantrag fragt wieder dieselben Angaben ab, und wieder sucht sie jemand am Abend zusammen."],
    gedaechtnisTitel: "Ein Gedächtnis für Ihre Organisation",
    gedaechtnis: "Satzung, Beschlüsse, Förderunterlagen, Verträge und Abläufe bekommen einen gemeinsamen, geordneten Platz in Ihrer eigenen Cloud. Ein KI-Assistent liest dort nach und beantwortet Fragen mit Verweis auf die Unterlage. Er sieht nur, was Sie freigeben. Sie erreichen alles im Browser, von jedem Gerät.",
    stufenTitel: "Drei Stufen, die aufeinander aufbauen",
    stufen: [["Fundament", "Eigene Domain, E-Mail-Adressen für Vorstand und Kasse, klare Zugänge und Vertretungen. Dazu suche ich passende Vereinstarife und bereite die Anträge vor. Sie prüfen und senden ab."], ["Gedächtnis", "Ihre Unterlagen bekommen eine klare Ordnung und einen KI-Assistenten, der darin nachliest. Sie erhalten Regeln für den Umgang mit KI, Entwürfe für Ihre Datenschutzunterlagen und ein Handbuch."], ["Alltag", "Wir wählen drei Abläufe, die Sie am meisten Zeit kosten, etwa Förderanträge, Vorstandssitzungen oder Veranstaltungen. Dafür richte ich Assistenten ein und schule Ihr Team an eigenen Beispielen."]],
    danach: "Jede Stufe ist für sich fertig. Auf Wunsch bleibe ich danach mit einer monatlichen Sprechstunde dabei.",
    helfenTitel: "Wobei Ihnen die Assistenten helfen",
    helfen: [["Anträge", "Förderprogramme suchen, Angaben aus Ihren Unterlagen zusammentragen, Entwürfe schreiben."], ["Vorstand", "Sitzungen vorbereiten, Protokolle entwerfen, Aufgaben und Fristen im Blick behalten."], ["Öffentlichkeit", "Einladungen, Anschreiben und Beiträge für Ihre Kanäle vorbereiten."], ["Neue im Amt", "Nachfragen, wie etwas bisher gemacht wurde, und nachlesen, warum."]],
    mensch: "Die KI bereitet vor. Beschlüsse, Erklärungen und das Absenden bleiben immer bei den verantwortlichen Menschen.",
    praxisTitel: "Aus der Praxis",
    praxis: "Zurzeit richte ich diese Umgebung bei einem gemeinnützigen Kulturverein ein. Domain und E-Mail-Weiterleitung laufen. Die Anträge auf zwei Vereinstarife habe ich mit KI vorbereitet, geprüft und abgesendet wurden sie von Hand. Die Entscheidungen der Anbieter stehen noch aus. Gedächtnis und Assistenten folgen als Nächstes.",
    ablaufTitel: "So läuft es ab",
    ablauf: [["Wir lernen uns kennen", "Sie erzählen mir, was bei Ihnen gerade am meisten Arbeit macht. Das Gespräch kostet nichts."], ["Sie erhalten ein Angebot", "Darin stehen Umfang, Zeitplan und ein fester Preis. So kann der Vorstand in Ruhe entscheiden."], ["Ich richte ein", "Sie benennen eine Ansprechperson und eine Vertretung und geben die wichtigen Schritte frei."], ["Sie übernehmen", "Wir prüfen alles gemeinsam. Mit dem Handbuch arbeitet Ihr Team auch ohne mich weiter."]],
    datenTitel: "Ihre Daten, Ihre Konten",
    daten: ["Domain, Konten und Dateien laufen auf Ihre Organisation, nicht auf mich oder ein einzelnes Vorstandsmitglied. Wechseln Sie den KI-Anbieter, nehmen Sie Ihr Wissen mit.", "Mitglieder-, Spenden- und Bankdaten kommen nicht in das allgemeine Gedächtnis. Mit vertraulichen Daten arbeite ich erst, wenn Datenschutz und Verschwiegenheit vertraglich geregelt sind. Einige Anbieter verarbeiten Daten in den USA. Was das für Sie heißt, besprechen wir vor der Auswahl."],
    foerderungTitel: "Vereinstarife und Förderung",
    foerderung: "Einige Softwareanbieter, etwa Google und Claude, haben kostenlose oder vergünstigte Tarife für gemeinnützige Organisationen. Ob Sie einen bekommen, entscheidet der Anbieter. Einige Stiftungen fördern Digitalisierung im Ehrenamt. Meist gilt: erst der Bescheid, dann der Auftrag. Sprechen Sie mich deshalb früh darauf an.",
    grenzenTitel: "Was ich nicht mache",
    grenzen: ["keine Steuer- oder Rechtsberatung und keine Zusagen, dass ein Antrag bewilligt wird"],
    anfrageTitel: "Unverbindliches Angebot anfragen",
    anfrage: "Schreiben Sie mir kurz, worum es geht. Ich melde mich persönlich bei Ihnen.",
    felder: {"name": "Name", "email": "E-Mail-Adresse", "firma": "Verein oder Organisation", "art": "Womit möchten Sie beginnen?", "text": "Was macht Ihnen gerade am meisten Arbeit?", "optional": "(freiwillig)", "waehlen": "Bitte wählen"},
    artWerte: ["Fundament", "Gedächtnis", "Alltag", "Weiß ich noch nicht"],
    platzhalter: "Wie viele Menschen arbeiten in der Verwaltung mit? Wo liegen Ihre Unterlagen heute?",
    textHinweis: "Bitte keine Mitglieder- oder Gesundheitsdaten und keine echten personenbezogenen Daten mitschicken.",
    senden: "Anfrage senden",
    sendet: "Wird gesendet …",
    gesendet: "Danke, Ihre Anfrage ist angekommen. Ich melde mich persönlich bei Ihnen.",
    fehler: "Das Senden hat nicht geklappt. Schreiben Sie mir bitte direkt an robin@robin.vision.",
    betreff: "Vereinsgedächtnis: Anfrage über robin.vision",
    lieber: "Lieber im Gespräch?",
    andere: "This page in English",
  },
  en: {
    titel: "Shared memory for non-profits",
    seitentitel: "Shared memory for non-profits – robin.vision",
    beschr: "A digital memory and AI assistants for associations and non-profit organisations. Request a non-binding quote or book an appointment.",
    untertitel: "Knowledge that stays. For associations and non-profit organisations.",
    aufruf: "I give your organisation a digital memory and support in everyday work, so that more time is left for what you were founded to do.",
    direkt: "Request a quote",
    termin: "Book an appointment",
    kennenTitel: "Does this sound familiar?",
    kennen: ["The statutes are in someone’s inbox, the minutes on a laptop, the grant letter in a folder at home.", "A board member steps down, and everything that was never written down goes with them.", "The next grant application asks for the same details again, and once more someone spends the evening gathering them."],
    gedaechtnisTitel: "A memory for your organisation",
    gedaechtnis: "Statutes, resolutions, grant documents, contracts and workflows get one shared, orderly place in your own cloud. An AI assistant looks things up there and answers questions with a reference to the document. It sees only what you release. You reach everything in the browser, from any device.",
    stufenTitel: "Three stages that build on each other",
    stufen: [["Foundation", "Your own domain, email addresses for the board and treasurer, clear access rights and deputies. I also look for suitable non-profit plans and prepare the applications. You check and submit them."], ["Memory", "Your documents get a clear structure and an AI assistant that looks things up in them. You receive rules for using AI, drafts for your data protection documents and a handbook."], ["Everyday work", "We choose three workflows that cost you the most time, such as grant applications, board meetings or events. I set up assistants for them and train your team on examples of your own."]],
    danach: "Each stage is complete in itself. If you like, I stay on afterwards with a monthly consultation hour.",
    helfenTitel: "What the assistants help you with",
    helfen: [["Applications", "Looking for grant programmes, gathering details from your documents, writing drafts."], ["Board", "Preparing meetings, drafting minutes, keeping an eye on tasks and deadlines."], ["Public relations", "Preparing invitations, letters and posts for your channels."], ["New in office", "Asking how something has been done so far, and reading up on why."]],
    mensch: "The AI prepares. Resolutions, declarations and submitting anything always remain with the people responsible.",
    praxisTitel: "In practice",
    praxis: "I am currently setting up this environment for a non-profit cultural association. Its domain and email forwarding are running. I prepared the applications for two non-profit plans with AI; they were checked and submitted by hand. The providers have not decided yet. The memory and assistants come next.",
    ablaufTitel: "How it works",
    ablauf: [["We get to know each other", "You tell me what is causing you the most work at the moment. The conversation is free of charge."], ["You receive a quote", "It sets out the scope, the schedule and a fixed price, so the board can decide in its own time."], ["I set things up", "You name a contact person and a deputy, and approve the important steps."], ["You take over", "We check everything together. With the handbook, your team can carry on without me."]],
    datenTitel: "Your data, your accounts",
    daten: ["Domain, accounts and files are held by your organisation, not by me or an individual board member. If you change AI provider, you take your knowledge with you.", "Member, donation and bank data do not go into the general memory. I only work with confidential data once data protection and confidentiality have been agreed by contract. Some providers process data in the USA. We discuss what that means for you before choosing one."],
    foerderungTitel: "Non-profit plans and funding",
    foerderung: "Some software providers, such as Google and Claude, offer free or discounted plans for non-profit organisations. The provider decides whether you qualify. Some foundations fund digital projects in volunteering. The rule is usually: approval first, then the order. So please raise it with me early on.",
    grenzenTitel: "What I don't do",
    grenzen: ["no tax or legal advice, and no promises that an application will be approved"],
    anfrageTitel: "Request a non-binding quote",
    anfrage: "Tell me briefly what it is about. I'll get back to you personally.",
    felder: {"name": "Name", "email": "Email address", "firma": "Association or organisation", "art": "Where would you like to start?", "text": "What is causing you the most work at the moment?", "optional": "(optional)", "waehlen": "Please choose"},
    artWerte: ["Foundation", "Memory", "Everyday work", "Not sure yet"],
    platzhalter: "How many people help with administration? Where are your documents kept today?",
    textHinweis: "Please don't send member data, health data or any real personal data.",
    senden: "Send enquiry",
    sendet: "Sending …",
    gesendet: "Thank you, your enquiry has arrived. I'll get back to you personally.",
    fehler: "Sending did not work. Please email me directly at robin@robin.vision.",
    betreff: "Vereinsgedächtnis: Anfrage über robin.vision (English)",
    lieber: "Prefer to talk?",
    andere: "Diese Seite auf Deutsch",
  },
};

const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const punkte = liste => liste.map(p => `<li>${esc(p)}</li>`).join("\n");
const paare = liste => liste.map(([titel, text]) => `<li><strong>${esc(titel)}</strong><span>${esc(text)}</span></li>`).join("\n");

export const vereineText = lang => TEXT[lang];
export function vereineSeite(lang) {
  const t = TEXT[lang];
  if (!t) throw new Error("Unbekannte Sprache: " + lang);
  const andere = lang === "en" ? "de" : "en", up = lang === "en" ? "../../" : "../", home = up + (lang === "en" ? "?lang=en" : "");
  const canonical = url(lang);
  const main = `<article class="loesung">
<h1>${esc(t.titel)}</h1>
<p class="untertitel">${esc(t.untertitel)}</p>
<p>${esc(t.aufruf)}</p>
<ul class="lo-wege"><li><a class="anfrage-link" href="#anfrage">${esc(t.direkt)}</a></li><li><a href="${home}#kontakt">${esc(t.termin)}</a></li></ul>
<h2 id="kennen">${esc(t.kennenTitel)}</h2>
<ul class="grenzen">
${punkte(t.kennen)}
</ul>
<h2 id="gedaechtnis">${esc(t.gedaechtnisTitel)}</h2>
<p>${esc(t.gedaechtnis)}</p>
<h2 id="stufen">${esc(t.stufenTitel)}</h2>
<ol class="schritte">
${paare(t.stufen)}
</ol>
<p>${esc(t.danach)}</p>
<h2 id="helfen">${esc(t.helfenTitel)}</h2>
<ul class="lo-wahl ve-vier">
${paare(t.helfen)}
</ul>
<p>${esc(t.mensch)}</p>
<h2 id="praxis">${esc(t.praxisTitel)}</h2>
<p>${esc(t.praxis)}</p>
<h2 id="ablauf">${esc(t.ablaufTitel)}</h2>
<ol class="schritte">
${paare(t.ablauf)}
</ol>
<h2 id="daten">${esc(t.datenTitel)}</h2>
${t.daten.map(p => `<p>${esc(p)}</p>`).join("\n")}
<h2 id="foerderung">${esc(t.foerderungTitel)}</h2>
<p>${esc(t.foerderung)}</p>
<h2 id="grenzen">${esc(t.grenzenTitel)}</h2>
<ul class="grenzen">
${punkte(t.grenzen)}
</ul>
<h2 id="anfrage">${esc(t.anfrageTitel)}</h2>
<p class="frei">${esc(t.anfrage)}</p>
${anfrageFormular(lang, t, up)}
<p class="lo-weitere">${esc(t.lieber)} <a href="${home}#kontakt">${esc(t.termin)}</a> · <a href="mailto:robin@robin.vision">robin@robin.vision</a></p>
<p class="meta"><a href="${up}${VEREINE.find(s => s.lang === andere).adresse}" lang="${andere}" hreflang="${andere}">${esc(t.andere)}</a></p>
${newsletterKasten(lang, up, "impuls")}
</article>
${anfrageSkript(lang, t, "verein")}`;
  return rahmen({ goch: "verein", lang, up, titel: t.titel, seitentitel: t.seitentitel, beschr: t.beschr, canonical,
    alternates: [{ lang, href: canonical }, { lang: andere, href: url(andere) }], css: LO_CSS + "\n.ve-vier { grid-template-columns: repeat(2, 1fr); }\n@media (max-width: 600px) { .ve-vier { grid-template-columns: 1fr; } }\n" + ANFRAGE_CSS, main, aktiv: null });
}

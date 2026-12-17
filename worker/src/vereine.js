// Vereinsgedächtnis für Vereine und gemeinnützige Organisationen. Bau mit tools/vereine-bauen.mjs.
import { gedaechtnisPfade, gedaechtnisSeite, gedaechtnisText } from "./gedaechtnis_seite.js";

export const VEREINE = gedaechtnisPfade("vereine");
const TEXT = {
  de: gedaechtnisText("de", {
    titel: "Vereinsgedächtnis",
    seitentitel: "Mit KI arbeiten im Verein: Vereinsgedächtnis – robin.vision",
    beschr: "Mit KI arbeiten im Verein oder in einer gemeinnützigen Organisation. Ich richte mit Ihnen ein gemeinsames Gedächtnis und KI-Assistenten ein und schule Ihr Team.",
    untertitel: "Mit KI arbeiten. Für Vereine und gemeinnützige Organisationen.",
    aufruf: "Sie möchten in Ihrem Verein mit KI arbeiten? Ich richte alles Nötige mit Ihnen ein: ein gemeinsames Gedächtnis, passende KI-Assistenten, klare Regeln und eine Schulung für Ihr Team.",
    ki: "Eine KI, die Ihren Verein nicht kennt, gibt allgemeine Antworten. Hilfreich wird sie erst, wenn sie Ihre Abläufe, Regeln und Unterlagen kennt. Deshalb beginnt die Arbeit mit KI mit einem gemeinsamen Gedächtnis.",
    kennen: ["Die Satzung liegt in einem Postfach, das Protokoll auf einem Laptop, der Förderbescheid in einem Ordner zu Hause.", "Ein Vorstandsmitglied hört auf, und mit ihm geht, was nie aufgeschrieben wurde.", "Der nächste Förderantrag fragt wieder dieselben Angaben ab, und wieder sucht sie jemand am Abend zusammen."],
    gedaechtnisTitel: "Ein Gedächtnis für Ihre Organisation",
    gedaechtnis: "Satzung, Beschlüsse, Förderunterlagen, Verträge und Abläufe bekommen einen gemeinsamen, geordneten Platz in Ihrer eigenen Cloud. Ein KI-Assistent beantwortet die Fragen Ihres Teams. Er sieht nur, was Sie freigeben. Sie erreichen alles im Browser, von jedem Gerät.",
    stufen: [
      ["Fundament", "Eigene Domain, E-Mail-Adressen für Vorstand und Kasse, klare Zugänge und Vertretungen. Dazu suche ich passende Vereinstarife und bereite die Anträge vor. Sie prüfen und senden ab."],
      ["Gedächtnis", "Ihre Unterlagen bekommen eine klare Ordnung und einen KI-Assistenten, der darin nachliest. Sie erhalten Regeln für den Umgang mit KI, Entwürfe für Ihre Datenschutzunterlagen und ein Handbuch."],
      ["Alltag", "Wir wählen drei Abläufe, die Sie am meisten Zeit kosten, etwa Förderanträge, Vorstandssitzungen oder Veranstaltungen. Dafür richte ich Assistenten ein und schule Ihr Team an eigenen Beispielen."],
    ],
    helfen: [
      ["Anträge", "Förderprogramme suchen, Angaben aus Ihren Unterlagen zusammentragen, Entwürfe schreiben."],
      ["Vorstand", "Sitzungen vorbereiten, Protokolle entwerfen, Aufgaben und Fristen im Blick behalten."],
      ["Öffentlichkeit", "Einladungen, Anschreiben und Beiträge für Ihre Kanäle vorbereiten."],
      ["Vorbereitende Buchhaltung", "Belege sammeln und ordnen, Fehlendes auflisten und alles für die Kasse zusammenstellen. Gebucht wird bei Ihnen oder in der Steuerberatung."],
      ["Neue im Amt", "Nachfragen, wie etwas bisher gemacht wurde, und nachlesen, warum."],
    ],
    mensch: "Beschlüsse, Erklärungen und das Absenden bleiben bei den verantwortlichen Menschen.",
    ablauf: [
      ["Wir lernen uns kennen", "Sie erzählen mir, was bei Ihnen gerade am meisten Arbeit macht. Das Gespräch kostet nichts."],
      ["Sie erhalten ein Angebot", "Darin stehen Umfang, Zeitplan und ein fester Preis. So kann der Vorstand in Ruhe entscheiden."],
      ["Ich richte ein", "Sie benennen eine Ansprechperson und eine Vertretung und geben die wichtigen Schritte frei."],
      ["Sie übernehmen", "Wir prüfen alles gemeinsam. Mit dem Handbuch arbeitet Ihr Team auch ohne mich weiter."],
    ],
    daten: ["Domain, Konten und Dateien laufen auf Ihre Organisation, nicht auf mich oder ein einzelnes Vorstandsmitglied. Wechseln Sie den KI-Anbieter, nehmen Sie Ihr Wissen mit.", "Mitglieder-, Spenden- und Bankdaten kommen nicht in das allgemeine Gedächtnis. Belege für die vorbereitende Buchhaltung liegen in einem eigenen, geschützten Bereich. Mit vertraulichen Daten arbeite ich erst, wenn Datenschutz und Verschwiegenheit vertraglich geregelt sind. Einige Anbieter verarbeiten Daten in den USA. Was das für Sie heißt, besprechen wir vor der Auswahl."],
    foerderungTitel: "Vereinstarife und Förderung",
    foerderung: "Für gemeinnützige Organisationen gibt es kostenlose oder vergünstigte Tarife. Ob Sie einen bekommen, entscheidet der Anbieter. Einige Stiftungen fördern Digitalisierung im Ehrenamt. Meist gilt: erst der Bescheid, dann der Auftrag. Sprechen Sie mich deshalb früh darauf an.",
    grenzen: ["keine Steuer- oder Rechtsberatung und keine Zusagen, dass ein Antrag bewilligt wird"],
    firma: "Verein oder Organisation",
    frage: "Was macht Ihnen gerade am meisten Arbeit?",
    platzhalter: "Wie viele Menschen arbeiten in der Verwaltung mit? Wo liegen Ihre Unterlagen heute?",
    textHinweis: "Bitte keine Mitglieder- oder Gesundheitsdaten und keine echten personenbezogenen Daten mitschicken.",
    betreff: "Vereinsgedächtnis: Anfrage über robin.vision",
    verweis: ["Für Unternehmen und Kanzleien gibt es das", "Unternehmensgedächtnis"],
  }),
  en: gedaechtnisText("en", {
    titel: "Shared memory for non-profits",
    seitentitel: "Using AI: shared memory for non-profits – robin.vision",
    beschr: "Work with AI in your association or non-profit organisation. I’ll help you set up a shared memory and AI assistants, agree on clear rules and train your team.",
    untertitel: "Working with AI. For associations and non-profit organisations.",
    aufruf: "Would you like to work with AI in your association? I’ll help you set up a shared memory and AI assistants that fit your work. We’ll agree on clear rules and I’ll train your team.",
    ki: "AI gives general answers when it knows nothing about your association. It becomes useful when it can draw on your workflows, rules and documents. That’s why working with AI starts with a shared memory.",
    kennen: ["The statutes are in someone’s inbox, the minutes on a laptop, the grant letter in a folder at home.", "A board member steps down, and everything that was never written down goes with them.", "The next grant application asks for the same details again, and once more someone spends the evening gathering them."],
    gedaechtnisTitel: "A memory for your organisation",
    gedaechtnis: "Statutes, resolutions, grant documents, contracts and workflows get one shared, orderly place in your own cloud. An AI assistant answers your team’s questions. It can only see what you choose to share. You can access everything in a browser on any device.",
    stufen: [
      ["Foundation", "Your own domain, email addresses for the board and treasurer, clear access rights and deputies. I also look for suitable non-profit plans and prepare the applications. You check and submit them."],
      ["Memory", "Your documents get a clear structure and an AI assistant that looks things up in them. You receive rules for using AI, drafts for your data protection documents and a handbook."],
      ["Everyday work", "We choose the three workflows that take up the most time, such as grant applications, board meetings or events. I set up assistants for them and train your team on examples of your own."],
    ],
    helfen: [
      ["Applications", "Looking for grant programmes, gathering details from your documents, writing drafts."],
      ["Board", "Preparing meetings, drafting minutes, keeping an eye on tasks and deadlines."],
      ["Public relations", "Preparing invitations, letters and posts for your channels."],
      ["Bookkeeping preparation", "Collecting and sorting receipts and invoices, listing what’s missing and getting everything ready for the treasurer. You or your tax adviser make the entries."],
      ["New in office", "Asking how something has been done so far, and reading up on why."],
    ],
    mensch: "The people responsible always make the decisions, issue declarations and submit documents themselves.",
    ablauf: [
      ["We get to know each other", "You tell me what is causing you the most work at the moment. The conversation is free of charge."],
      ["You receive a quote", "It sets out the scope, the schedule and a fixed price, so the board can decide in its own time."],
      ["I set things up", "You name a contact person and a deputy, and approve the important steps."],
      ["You take over", "We check everything together. With the handbook, your team can carry on without me."],
    ],
    daten: ["Your domain, accounts and files are held by your organisation, not by me or an individual board member. If you change AI provider, you take your knowledge with you.", "Member, donation and bank data do not go into the general memory. Receipts and invoices for bookkeeping preparation are kept in a separate, protected area. I only work with confidential data once data protection and confidentiality have been agreed by contract. Some providers process data in the USA. We discuss what that means for you before choosing one."],
    foerderungTitel: "Non-profit plans and funding",
    foerderung: "Non-profit organisations can apply for free or discounted plans. The provider decides whether you qualify. Some foundations fund digital projects in the voluntary sector. You usually need to wait for the funding decision before commissioning the work. So please raise it with me early on.",
    grenzen: ["no tax or legal advice, and no promises that an application will be approved"],
    firma: "Association or organisation",
    frage: "What is causing you the most work at the moment?",
    platzhalter: "How many people help with administration? Where are your documents kept today?",
    textHinweis: "Please don't send member data, health data or any real personal data.",
    betreff: "Vereinsgedächtnis: Anfrage über robin.vision (English)",
    verweis: ["For businesses and professional firms, see", "Shared memory for businesses"],
  }),
};

export const vereineText = lang => TEXT[lang];
export const vereineSeite = lang => gedaechtnisSeite(lang, TEXT[lang], VEREINE, "verein", "unternehmen");

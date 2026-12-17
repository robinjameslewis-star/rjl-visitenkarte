// Unternehmensgedächtnis für Unternehmen und Kanzleien. Bau mit tools/unternehmen-bauen.mjs.
import { gedaechtnisPfade, gedaechtnisSeite, gedaechtnisText } from "./gedaechtnis_seite.js";

export const UNTERNEHMEN = gedaechtnisPfade("unternehmen");
const TEXT = {
  de: gedaechtnisText("de", {
    titel: "Unternehmensgedächtnis",
    seitentitel: "Mit KI arbeiten im Unternehmen: Unternehmensgedächtnis – robin.vision",
    beschr: "Mit KI arbeiten im Unternehmen oder in der Kanzlei. Ich richte mit Ihnen ein gemeinsames Gedächtnis und KI-Assistenten ein und schule Ihr Team.",
    untertitel: "Mit KI arbeiten. Für Unternehmen und Kanzleien.",
    aufruf: "Sie möchten in Ihrem Unternehmen mit KI arbeiten? Ich richte alles Nötige mit Ihnen ein: ein gemeinsames Gedächtnis, passende KI-Assistenten, klare Regeln und eine Schulung für Ihr Team.",
    ki: "Eine KI, die Ihr Unternehmen nicht kennt, gibt allgemeine Antworten. Hilfreich wird sie erst, wenn sie Ihre Abläufe, Regeln und Unterlagen kennt. Deshalb beginnt die Arbeit mit KI mit einem gemeinsamen Gedächtnis.",
    kennen: [
      "Eine Kollegin geht in Rente, und mit ihr geht, was nie aufgeschrieben wurde.",
      "Neue im Team stellen dieselben Fragen, und immer beantworten sie dieselben Personen.",
      "Die Anleitung liegt im Laufwerk, die Ausnahme in einer E-Mail und der Grund dafür in einem Kopf.",
    ],
    gedaechtnisTitel: "Ein Gedächtnis für Ihr Unternehmen",
    gedaechtnis: "Ein Unternehmensgedächtnis, oft auch Second Brain genannt, ist der gemeinsame Ort für Abläufe, Regeln und Entscheidungen. Sie stehen als einfache, miteinander verknüpfte Notizen in Ihren eigenen Dateien, ähnlich wie in einem Firmen-Wiki. Ein KI-Assistent beantwortet die Fragen Ihres Teams. Er sieht nur, was Sie freigeben.",
    stufen: [
      ["Fundament", "Wir sehen uns an, wo Ihr Wissen heute liegt und wer es braucht. Danach stehen Ordnung, Zugriffsrechte und Regeln für den Umgang mit KI fest."],
      ["Gedächtnis", "Die wichtigsten Abläufe und Entscheidungen eines Bereichs kommen in die neue Ordnung. Ein KI-Assistent liest darin nach. Sie erhalten eine Einweisung und ein Handbuch."],
      ["Alltag", "Wir wählen drei Abläufe, die Ihr Team am meisten Zeit kosten. Dafür richte ich Assistenten ein und schule Ihr Team an eigenen Beispielen."],
    ],
    helfen: [
      ["Einarbeitung", "Neue fragen nach, wie etwas gemacht wird, und lesen nach, warum."],
      ["Vertretung", "Wer einspringt, findet Ablauf, Ansprechpersonen und offene Punkte."],
      ["Übergabe", "Vor einem Wechsel das Wissen gemeinsam festhalten, solange die Person noch da ist."],
      ["Wiederkehrendes", "Entwürfe, Checklisten und Auswertungen nach Ihren Regeln vorbereiten."],
      ["Vorbereitende Buchhaltung", "Belege sammeln und ordnen, Fehlendes auflisten und alles für die Buchhaltung zusammenstellen. Gebucht wird bei Ihnen oder in der Steuerberatung."],
    ],
    ablauf: [
      ["Wir lernen uns kennen", "Sie erzählen mir, wo Sie mit KI arbeiten möchten. Das Gespräch kostet nichts."],
      ["Sie erhalten ein Angebot", "Darin stehen Umfang, Zeitplan und ein fester Preis."],
      ["Ich richte ein", "Sie benennen eine Ansprechperson und eine Vertretung und geben die wichtigen Schritte frei."],
      ["Sie übernehmen", "Wir prüfen alles gemeinsam. Mit dem Handbuch arbeitet Ihr Team auch ohne mich weiter."],
    ],
    daten: [
      "Konten und Dateien gehören Ihrem Unternehmen. Wechseln Sie das KI-Modell oder den Anbieter, behalten Sie Ihr Wissen.",
      "Personal-, Bank- und Gesundheitsdaten kommen nicht in das allgemeine Gedächtnis. Belege für die vorbereitende Buchhaltung liegen in einem eigenen, geschützten Bereich. Mit vertraulichen Daten arbeite ich erst, wenn Datenschutz und Verschwiegenheit vertraglich geregelt sind. Für Kanzleien gehört die berufliche Verschwiegenheit dazu. Einige Anbieter verarbeiten Daten in den USA. Was das für Sie heißt, besprechen wir vor der Auswahl.",
    ],
    frage: "Welches Wissen fehlt bei Ihnen am häufigsten?",
    platzhalter: "Wie viele Menschen arbeiten in dem Bereich? Wo liegen Ihre Unterlagen heute?",
    betreff: "Unternehmensgedächtnis: Anfrage über robin.vision",
    verweis: ["Für Vereine und gemeinnützige Organisationen gibt es das", "Vereinsgedächtnis"],
  }),
  en: gedaechtnisText("en", {
    titel: "Shared memory for businesses",
    seitentitel: "Using AI: shared memory for businesses – robin.vision",
    beschr: "Work with AI in your business or professional firm. I’ll help you set up a shared memory and AI assistants, agree on clear rules and train your team.",
    untertitel: "Working with AI. For businesses and professional firms.",
    aufruf: "Would you like to work with AI in your business? I’ll help you set up a shared memory and AI assistants that fit your work. We’ll agree on clear rules and I’ll train your team.",
    ki: "AI gives general answers when it knows nothing about your business. It becomes useful when it can draw on your workflows, rules and documents. That’s why working with AI starts with a shared memory.",
    kennen: [
      "A colleague retires, taking everything she never wrote down with her.",
      "New starters ask the same questions, and the same people always have to answer them.",
      "The instructions are on a shared drive, the exception is in an email and only one person knows why.",
    ],
    gedaechtnisTitel: "A memory for your business",
    gedaechtnis: "A shared memory for your business, often called a second brain, brings your workflows, rules and decisions together. You keep them as simple, linked notes in your own files, much like a company wiki. An AI assistant answers your team’s questions. It can only see what you choose to share.",
    stufen: [
      ["Foundation", "We look at where you keep your knowledge and who needs it. We agree on how to organise it, who has access and how to use AI."],
      ["Memory", "We organise the key workflows and decisions from one part of your business. An AI assistant can look them up. I show you how it works and give you a handbook."],
      ["Everyday work", "We choose the three workflows that take up most of your team’s time. I set up assistants for them and train your team using your own examples."],
    ],
    helfen: [
      ["Getting started", "New colleagues can ask how to do something and read up on why it’s done that way."],
      ["Covering for colleagues", "Anyone stepping in can see what to do, who to contact and what’s outstanding."],
      ["Handovers", "Work with a colleague to record what they know before they leave."],
      ["Routine tasks", "Prepare drafts, checklists and reports that follow your rules."],
      ["Bookkeeping preparation", "Collect and sort receipts and invoices, list what’s missing and get everything ready for bookkeeping. You or your tax adviser make the entries."],
    ],
    ablauf: [
      ["We get to know each other", "You tell me where you’d like to use AI. The conversation is free of charge."],
      ["You receive a quote", "It sets out the scope, the schedule and a fixed price."],
      ["I set things up", "You name a contact person and a deputy, and approve the important steps."],
      ["You take over", "We check everything together. With the handbook, your team can carry on without me."],
    ],
    daten: [
      "Your business owns the accounts and files. If you change AI model or provider, you keep your knowledge.",
      "We keep staff records, banking details and health data out of the shared memory. Receipts and invoices for bookkeeping preparation are kept in a separate, protected area. I only work with confidential data once we have agreed contract terms covering data protection and confidentiality. For firms, this includes the duty of professional confidentiality. Some providers process data in the USA. We discuss what that means for you before choosing one.",
    ],
    firma: "Business or professional firm",
    frage: "What information does your team most often struggle to find?",
    platzhalter: "How many people work in that part of your business? Where do you keep your documents now?",
    betreff: "Unternehmensgedächtnis: Anfrage über robin.vision (English)",
    verweis: ["For associations and non-profit organisations, see", "Shared memory for non-profits"],
  }),
};

export const unternehmenText = lang => TEXT[lang];
export const unternehmenSeite = lang => gedaechtnisSeite(lang, TEXT[lang], UNTERNEHMEN, "unternehmen", "vereine");

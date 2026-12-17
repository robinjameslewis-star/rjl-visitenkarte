// Ohne Netz.   node tests/unternehmen_seite_test.mjs
import { UNTERNEHMEN, unternehmenSeite, unternehmenText } from "../worker/src/unternehmen.js";
import { pruefeSeiten } from "./gedaechtnis_seite.mjs";

await pruefeSeiten({
  id: "unternehmen", art: "unternehmen", titel: { de: "Unternehmensgedächtnis", en: "Shared memory for businesses" },
  seiten: UNTERNEHMEN, baue: unternehmenSeite, text: unternehmenText,
  inhalt({ check, lang, pfad, main, html, formular }) {
    const de = lang === "de";
    check(de ? html.includes("<title>Mit KI arbeiten im Unternehmen: Unternehmensgedächtnis – robin.vision</title>")
      && main.includes("Mit KI arbeiten. Für Unternehmen und Kanzleien.") : /<title>[^<]*AI[^<]*businesses/.test(html)
      && main.includes("work with AI in your business"), pfad + ": KI im Unternehmen");
    check(/second brain/i.test(main) && !/id="foerderung"|Vereinstarife|Non-profit plans/i.test(main)
      && (de ? /berufliche Verschwiegenheit/ : /professional confidentiality/).test(main), pfad + ": Second Brain, Verschwiegenheit, keine Vereinstarife");
    const felder = de ? ["Unternehmen oder Kanzlei", "Womit möchten Sie beginnen?", "Welches Wissen fehlt bei Ihnen am häufigsten?",
      "Wie viele Menschen arbeiten in dem Bereich? Wo liegen Ihre Unterlagen heute?", "keine Mandanten- oder Gesundheitsdaten", "keine echten personenbezogenen Daten"]
      : ["Where would you like to start?", "client data", "health data", "real personal data"];
    check(felder.every(f => formular.includes(f)), pfad + ": Fragen und Hinweis zu vertraulichen Daten");
  },
});

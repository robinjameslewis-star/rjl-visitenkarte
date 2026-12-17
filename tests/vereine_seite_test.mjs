// Ohne Netz.   node tests/vereine_seite_test.mjs
import { VEREINE, vereineSeite, vereineText } from "../worker/src/vereine.js";
import { pruefeSeiten } from "./gedaechtnis_seite.mjs";

await pruefeSeiten({
  id: "vereine", art: "verein", titel: { de: "Vereinsgedächtnis", en: "Shared memory for non-profits" },
  seiten: VEREINE, baue: vereineSeite, text: vereineText,
  inhalt({ check, lang, pfad, main, html }) {
    const de = lang === "de";
    check(de ? html.includes("<title>Mit KI arbeiten im Verein: Vereinsgedächtnis – robin.vision</title>")
      && main.includes("Mit KI arbeiten. Für Vereine und gemeinnützige Organisationen.") : /<title>[^<]*AI[^<]*non-profits/.test(html)
      && main.includes("work with AI in your association"), pfad + ": KI im Verein");
    check((de ? /Beschlüsse, Erklärungen und das Absenden bleiben .*verantwortlichen Menschen/
      : /people responsible.*decisions.*declarations.*submit/).test(main), pfad + ": Menschen verantworten Beschlüsse, Erklärungen und Versand");
  },
});

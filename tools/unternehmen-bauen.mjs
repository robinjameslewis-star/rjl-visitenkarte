// Unternehmensgedächtnis in beiden Sprachen bauen. Danach die Sitemap mit tools/blog-seiten-bauen.mjs aktualisieren.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname } from "node:path";
import { UNTERNEHMEN, unternehmenSeite } from "../worker/src/unternehmen.js";

for (const { lang, pfad } of UNTERNEHMEN) {
  const html = unternehmenSeite(lang);
  const alt = existsSync(pfad) ? readFileSync(pfad, "utf8") : null;
  mkdirSync(dirname(pfad), { recursive: true });
  writeFileSync(pfad, html);
  console.log(`${alt === null ? "neu      " : alt === html ? "unverändert" : "geändert "} ${pfad}`);
}

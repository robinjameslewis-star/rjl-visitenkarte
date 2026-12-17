// Seite „Vereinsgedächtnis“ in beiden Sprachen neu bauen (worker/src/vereine.js): vereine/index.html
// und vereine/en/index.html.
//   node tools/vereine-bauen.mjs
// Nötig nach jeder Änderung am Text in vereine.js oder am Rahmen (worker/src/werkzeug.js, rahmen; worker/src/kopf.js).
// Danach auch node tools/werkzeug-uebernehmen.mjs, node tools/workshops-bauen.mjs, node tools/ueber-mich-bauen.mjs und
// node tools/blog-seiten-bauen.mjs (gleicher Kopf überall, sitemap.xml); dann die Tests, committen, PR.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname } from "node:path";
import { VEREINE, vereineSeite } from "../worker/src/vereine.js";

for (const s of VEREINE) {
  const html = vereineSeite(s.lang);
  const alt = existsSync(s.pfad) ? readFileSync(s.pfad, "utf8") : null;
  mkdirSync(dirname(s.pfad), { recursive: true });
  writeFileSync(s.pfad, html);
  console.log(`${alt === null ? "neu      " : alt === html ? "unverändert" : "geändert "} ${s.pfad}`);
}

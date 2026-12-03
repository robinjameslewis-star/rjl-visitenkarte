// Seiten des Blogs (Impulse) lokal neu bauen – so, wie die Redaktion sie beim Veröffentlichen baut (worker/src/blog.js, buildBlog).
// Nötig, wenn sich der Rahmen der Seiten ändert (etwa Kopf oder Newsletter-Kasten), ohne dass ein Beitrag veröffentlicht wird.
//   node tools/blog-seiten-bauen.mjs
// Schreibt nur Seiten; Löschungen meldet es, führt sie aber nicht aus. Danach: Tests, committen, PR.
import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseSettings, parsePost, buildBlog, POSTS_DIR, SETTINGS_PATH, IMAGES_DIR, BILD_MASSE_PATH } from "../worker/src/blog.js";
import { ordnerMasse } from "./bildmasse.mjs";
import { WERKZEUGE, werkzeugPfad, werkzeugFelder } from "../worker/src/werkzeug.js";

const SITE_URL = "https://robin.vision/"; // wie SITE_URL in worker/wrangler.toml
const settings = parseSettings(readFileSync(SETTINGS_PATH, "utf8"));
const posts = readdirSync(POSTS_DIR).filter(n => n.endsWith(".md")).map(n => parsePost(readFileSync(join(POSTS_DIR, n), "utf8"), n.slice(0, -3)));
const eintraege = readdirSync("blog");
// Werkzeuge mit Datum ihrer Fassung (für lastmod in sitemap.xml)
// Umgezogene Werkzeuge (smartformular.ai, 20.11.2026): Felder des Archivs aus tools/umzug-felder.json, wie in tests/newsletter_feed_test.mjs.
// Ohne sie fehlen die Meldungen zu alten Fassungen in newsletter/feed.xml, der Feed-Test schlägt fehl (Impuls 27.11.2026), und das
// Datum der Werkzeug-Übersicht in sitemap.xml wäre bei jedem Bau der heutige Tag.
const UMZUG_FELDER = JSON.parse(readFileSync("tools/umzug-felder.json", "utf8")).felder;
const felder = Object.fromEntries(WERKZEUGE.map(w => { if (w.umgezogen && UMZUG_FELDER[w.id]) return [w.id, UMZUG_FELDER[w.id]]; try { return [w.id, werkzeugFelder(readFileSync(werkzeugPfad(w.id), "utf8"))]; } catch { return [w.id, null]; } }));
const werkzeuge = WERKZEUGE.map(w => ({ ...w, datum: (felder[w.id] && felder[w.id].datei || {}).datum }));
// Maße der Bilder (width/height in den Beiträgen, 03.12.2026): aus den Dateien gelesen und für die Redaktion abgelegt
const bildMasse = ordnerMasse(IMAGES_DIR), masseText = JSON.stringify(bildMasse, null, 1) + "\n";
if ((() => { try { return readFileSync(BILD_MASSE_PATH, "utf8"); } catch { return null; } })() !== masseText) { writeFileSync(BILD_MASSE_PATH, masseText); console.log("  geändert    ", BILD_MASSE_PATH); }
const { changes } = buildBlog({ bildMasse,
  settings, posts, homepage: readFileSync("index.html", "utf8"), siteUrl: SITE_URL, images: readdirSync(IMAGES_DIR), werkzeuge, werkzeugFelder: felder,
  existingDirs: eintraege.filter(n => statSync(join("blog", n)).isDirectory()), existingFiles: eintraege.filter(n => statSync(join("blog", n)).isFile()),
});
for (const c of changes) {
  if (c.delete) { console.log("  (nicht gelöscht)", c.path); continue; }
  const alt = (() => { try { return readFileSync(c.path, "utf8"); } catch { return null; } })();
  if (alt === c.content) continue;
  mkdirSync(dirname(c.path), { recursive: true });
  writeFileSync(c.path, c.content);
  console.log(alt === null ? "  neu         " : "  geändert    ", c.path);
}

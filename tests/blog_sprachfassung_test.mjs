// Keine Netzzugriffe. Redaktionelle Zuordnungen und konfliktfreie Übergabe an die Git-Daten-API.
import assert from "node:assert/strict";
import { editPostPair, translationInSource, parsePost, renderPostPage, validatePost, DEFAULT_SETTINGS } from "../worker/src/blog.js";
import { commitFiles } from "../worker/src/github.js";

const make = (slug, lang) => ({ slug, lang, status: "draft", title: slug, date: "2026-11-30", summary: "", body: "Ein Text zum Prüfen des Editors." });
const [de, en, en2, de2] = [make("anfang", "de"), make("beginning", "en"), make("start", "en"), make("start-de", "de")];
let list = [de, en2, de2];
const save = (post, other) => { const result = editPostPair(list, post.slug, post, other); list = result.posts; return result; };
const link = slug => list.find(p => p.slug === slug)?.translation || "";
assert.equal(save(en, de.slug).changedPartners.length, 1);
assert.equal(link(de.slug), en.slug);
assert.equal(link(en.slug), de.slug);
assert.throws(() => save(de2, en.slug), /bereits/);
assert.throws(() => save(de, de2.slug), /anderen Sprache/);
assert.throws(() => save(de, "fehlend"), /vorhandenen/);
assert.equal(save(de, en2.slug).changedPartners.length, 2);
assert.equal(link(en.slug), "");
assert.equal(link(en2.slug), de.slug);
assert.equal(save(de, "").changedPartners.length, 1);
assert.equal(link(en2.slug), "");
save(de, en.slug);
save({ ...en, lang: "de" }, "");
assert.equal(link(de.slug), "");
save(en, de.slug);
const deleted = editPostPair(list, de.slug, null);
assert.equal(deleted.changedPartners[0].slug, en.slug);
assert(!deleted.saved && !deleted.posts.some(p => p.slug === de.slug));

const source = '---\ntitle: "Exakt"\nlang: en\nzusatz: erhalten  \n---\n\nText mit "Anführungszeichen".\n';
const paired = translationInSource(source, de.slug);
assert.equal(parsePost(paired, en.slug).translation, de.slug);
assert.equal(translationInSource(paired, ""), source);
assert.equal(translationInSource(paired, de2.slug), translationInSource(source, de2.slug));
const longSlug = 'bereits-vorhandener-beitrag-mit-einer-etwas-laengeren-adresse-als-sechzig-zeichen';
assert.equal(validatePost({ ...de, slug: longSlug }).slug, longSlug);
const preview = renderPostPage(de, DEFAULT_SETTINGS, "https://robin.vision", "https://robin.vision", [], en.slug);
assert(preview.includes('href="https://robin.vision/blog/beginning/"'));
assert(!preview.includes("robin.visionblog") && !preview.includes("robin.visionassets"));

const originalFetch = globalThis.fetch;
const calls = [];
globalThis.fetch = async (url, opts) => {
  const path = new URL(url).pathname;
  const body = opts.body ? JSON.parse(opts.body) : null;
  calls.push({path, body});
  if (path.endsWith("/git/commits/original")) return Response.json({ tree: { sha: "old-tree" } });
  if (path.endsWith("/git/trees")) return Response.json({ sha: "new-tree" });
  if (path.endsWith("/git/commits")) return Response.json({ sha: "new-commit" });
  if (path.endsWith("/git/refs/heads/main")) return Response.json({message:"not a fast-forward"}, {status:422});
  throw new Error("Unbekannter Testaufruf " + path);
};
try {
  const changes = [de, en].map(p => ({path: "blog/posts/" + p.slug + ".md", content: "Beispiel"}));
  await assert.rejects(commitFiles({GITHUB_REPO:"test/blog"}, changes, "Test", "original"), /neu öffnen/);
  assert.deepEqual(calls[1].body.tree.map(x => x.path), changes.map(x => x.path));
  assert.deepEqual(calls[2].body.parents, ["original"]);
  assert.equal(calls[3].body.force, false);
} finally { globalThis.fetch = originalFetch; }

console.log("Sprachfassungen, Vorschau und Konfliktbehandlung in Ordnung.");

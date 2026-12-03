// Blog der Website – gepflegt in der Redaktion, gespeichert im Repository, gebaut vom Worker.
// Quelle: blog/blog.json (Schalter, Titel) und blog/posts/<slug>.md (Beiträge mit Kopfzeilen).
// Erzeugt: blog/index.html (Liste), blog/<slug>/index.html (Beitrag), blog/feed.xml (RSS) und den
// Verweis auf der Startseite zwischen den Marken <!-- redaktion:blog-link --> … <!-- /redaktion:blog-link -->.
// Der Blog erscheint nur, wenn der Schalter an ist UND mindestens ein Beitrag veröffentlicht ist.
// Markdown ist bewusst eine kleine, sichere Teilmenge: alles wird maskiert, kein HTML aus dem Text.

import { newsletterKasten, NEWSLETTER_ENDPUNKT, NEWSLETTER_SKRIPT, NEWSLETTER_CSS } from "./kasten.js";
import { renderSitemap } from "./sitemap.js";
import { ANBIETER, anbieterSeite, anbieterPfad } from "./anbieter.js";
import { kopf, navigationKopf, KOPF_CSS, gochKopf, gochSkript, GOCH_KOPF_CSS, NACHT_CSS, NACHT_START, nachtKopf } from "./kopf.js";
import { neuigkeiten } from "./neuigkeiten.js";

export const POSTS_DIR = "blog/posts";
export const SETTINGS_PATH = "blog/blog.json";
const LINK_START = "<!-- redaktion:blog-link -->", LINK_END = "<!-- /redaktion:blog-link -->";
const SECTION_START = "<!-- redaktion:blog-section -->", SECTION_END = "<!-- /redaktion:blog-section -->";
export const IMAGES_DIR = "blog/bilder";
// Maße der Bilder in IMAGES_DIR (03.12.2026), gepflegt von tools/blog-seiten-bauen.mjs; die Redaktion liest sie beim Veröffentlichen.
export const BILD_MASSE_PATH = "blog/bilder/masse.json";
export const EN_DIR = "en"; // englische Beitragsliste und englischer Feed: blog/en/
const RESERVED_SLUGS = ["posts", "bilder", EN_DIR];
const TEASER_COUNT = 5;

export const DEFAULT_SETTINGS = { enabled: false, title: { de: "Blog", en: "Blog" }, intro: { de: "", en: "" } };

export function parseSettings(text) {
  try {
    const s = JSON.parse(text);
    return { enabled: s.enabled === true,
      title: { de: str(s.title && s.title.de) || "Blog", en: str(s.title && s.title.en) || "Blog" },
      intro: { de: str(s.intro && s.intro.de), en: str(s.intro && s.intro.en) } };
  } catch { return { ...DEFAULT_SETTINGS }; }
}
export function validateSettings(f) {
  const out = { enabled: f.enabled === true, title: { de: str(f.title && f.title.de).slice(0, 60), en: str(f.title && f.title.en).slice(0, 60) },
    intro: { de: str(f.intro && f.intro.de).slice(0, 300), en: str(f.intro && f.intro.en).slice(0, 300) } };
  if (!out.title.de || !out.title.en) throw new Error("Der Blog braucht einen Titel auf Deutsch und Englisch.");
  return out;
}
export const composeSettings = s => JSON.stringify(s, null, 2) + "\n";
const str = v => typeof v === "string" ? v.trim() : "";

// ---------- Beiträge: Kopfzeilen zwischen --- und ---, dann der Text ----------

export function parsePost(md, slug) {
  const m = String(md).match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  const head = {}, body = m ? m[2] : String(md);
  if (m) for (const line of m[1].split("\n")) { const k = line.match(/^([a-z]+):\s*(.*)$/); if (k) head[k[1]] = k[2].trim().replace(/^"(.*)"$/, "$1"); }
  return { slug, title: head.title || slug, date: /^\d{4}-\d{2}-\d{2}$/.test(head.date || "") ? head.date : "",
    lang: head.lang === "en" ? "en" : "de", status: head.status === "published" ? "published" : "draft",
    ...(head.translation && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(head.translation) ? { translation: head.translation } : {}),
    summary: head.summary || "", body: body.replace(/^\n+/, "").replace(/\s+$/, "") };
}

export function validatePost(f, existingSlugs = []) {
  const title = str(f.title).replace(/\s+/g, " ").slice(0, 120);
  if (title.length < 3) throw new Error("Der Titel braucht mindestens drei Zeichen.");
  const date = str(f.date);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(Date.parse(date))) throw new Error("Datum bitte als Kalenderdatum (JJJJ-MM-TT).");
  const lang = f.lang === "en" ? "en" : "de";
  const status = f.status === "published" ? "published" : "draft";
  const summary = str(f.summary).replace(/\s+/g, " ").slice(0, 300);
  const body = String(f.body || "").replace(/\r\n?/g, "\n").replace(/\s+$/, "");
  if (body.trim().length < 20) throw new Error("Der Text ist zu kurz – mindestens ein paar Sätze.");
  if (body.length > 40000) throw new Error("Der Text ist zu lang (höchstens 40.000 Zeichen).");
  let slug = str(f.slug) ? existingSlug(f.slug) : slugify(title);
  if (!slug) throw new Error("Aus dem Titel lässt sich keine Adresse bilden – bitte lateinische Buchstaben verwenden.");
  if (RESERVED_SLUGS.includes(slug)) slug += "-beitrag"; // Ordner unter blog/, die keine Beiträge sind
  if (!str(f.slug)) { let base = slug, n = 2; while (existingSlugs.includes(slug)) slug = `${base}-${n++}`; }
  return { slug, title, date, lang, status, summary, body };
}
// Kennung eines vorhandenen Beitrags zum Öffnen und Löschen: gültige Dateinamen unverändert übernehmen, auch wenn sie länger als
// 60 Zeichen sind (außerhalb der Redaktion angelegt) – sonst fände die Redaktion sie nach dem Kürzen nicht (29.09.2026).
export function existingSlug(s) {
  const x = String(s || "");
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(x) && x.length <= 120 ? x : slugify(x);
}
export function slugify(s) {
  return String(s).toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
    .normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
}
export function composePost(p) {
  const q = v => '"' + String(v).replace(/"/g, "'") + '"';
  return `---\ntitle: ${q(p.title)}\ndate: ${p.date}\nlang: ${p.lang}${p.translation ? "\ntranslation: " + p.translation : ""}\nstatus: ${p.status}\nsummary: ${q(p.summary)}\n---\n\n${p.body}\n`;
}

// Enge Änderung für die Sprachfassung: Text und weitere Kopfzeilen des Gegenstücks wörtlich erhalten.
export function translationInSource(source, translation) {
  const end = source.indexOf("\n---", 4);
  if (!source.startsWith("---\n") || end < 0) throw new Error("Beitragskopf nicht lesbar.");
  const lines = source.slice(0, end).split("\n");
  const index = lines.findIndex(line => line.startsWith("translation:"));
  if (index >= 0) {
    if (translation) lines[index] = "translation: " + translation;
    else lines.splice(index, 1);
  } else if (translation) {
    lines.push("translation: " + translation);
  }
  return lines.join("\n") + source.slice(end);
}

// Ein Schreibvorgang für Beitrag und Gegenstück. Ein bereits vergebenes Gegenstück muss zuerst gelöst werden.
export function editPostPair(posts, slug, post, translation = "") {
  const partner = posts.find(p => p.slug === translation);
  if (translation && (!post || !partner || partner.slug === slug || partner.lang === post.lang)) {
    throw new Error("Bitte einen vorhandenen Beitrag in der anderen Sprache wählen.");
  }
  if (partner?.translation && partner.translation !== slug) {
    throw new Error("Diese Sprachfassung gehört bereits zu einem anderen Beitrag. Bitte die Zuordnung dort zuerst lösen.");
  }
  const changedPartners = [];
  const updated = posts.filter(p => p.slug !== slug).map(p => {
    const next = p.slug === translation ? slug : p.translation === slug ? "" : p.translation;
    if (next === p.translation) return p;
    const updatedPartner = { ...p, translation: next };
    changedPartners.push(updatedPartner);
    return updatedPartner;
  });
  const saved = post && { ...post, translation };
  if (saved) updated.push(saved);
  return { posts: updated, changedPartners, saved };
}
export const siteRoot = value => value ? value.replace(/\/?$/, "/") : "";

// ---------- Markdown, kleine sichere Teilmenge ----------
// Alles, was ein Beitrag zum Rendern braucht, steckt in einer in sich geschlossenen Fabrik: Sie läuft im
// Worker (Veröffentlichen) und – als Quelltext in die Redaktionsseite eingebettet – im Browser (Live-Vorschau).
// Darum darf sie nichts von außerhalb verwenden.
export function makeRenderer() {
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const safeUrl = u => /^(https?:\/\/|mailto:)/i.test(u) ? u : null;
  // Bildadressen: hochgeladene Bilder heißen im Text „bilder/name.jpg“; imgBase ist der Weg zum Ordner blog/
  // von der jeweiligen Seite aus (Beitrag: ../, Vorschau: absolute Adresse); sonst nur https.
  const imageUrl = (u, imgBase) => /^bilder\/[a-z0-9._-]+$/i.test(u) ? (imgBase || "") + u : safeUrl(u);

  // masse (03.12.2026): Name im Ordner bilder/ → [Breite, Höhe] aus blog/bilder/masse.json. Mit Maßen reserviert der Browser den
  // Platz, bevor das Bild geladen ist; der Text darunter springt nicht mehr (CLS).
  function inline(text, imgBase, masse) {
    let s = esc(text);
    s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (m, alt, url) => { const src = imageUrl(url, imgBase), wh = masse && url.startsWith("bilder/") && masse[url.slice(7)];
      return src ? `<img src="${esc(src)}" alt="${alt}"${wh ? ` width="${+wh[0]}" height="${+wh[1]}"` : ""} loading="lazy">` : alt; });
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, label, url) => safeUrl(url) ? `<a href="${esc(url)}"${/^https?:/i.test(url) ? ' rel="noopener"' : ""}>${label}</a>` : label);
    s = s.replace(/`([^`]+)`/g, "<code>$1</code>");
    s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    s = s.replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,;:!?]|$)/g, "$1<em>$2</em>");
    return s;
  }

  // YouTube-Adresse allein in einem Absatz (optional eine Titelzeile darunter) → Platzhalter; der Player lädt erst beim Klick.
  const YT = /^https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:[^#\s]*&)?v=|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})(?:[?&#][^\s]*)?$/;
  const YT_TEXT = {
    de: { kicker: "Video · YouTube", load: "Video laden", note: "Beim Klick werden Inhalte von YouTube (Google) geladen.", privacy: "Datenschutz" },
    en: { kicker: "Video · YouTube", load: "Load video", note: "Clicking loads content from YouTube (Google).", privacy: "Privacy" },
  };

  function renderMarkdown(md, imgBase, lang = "de", masse = null) {
    const blocks = String(md).replace(/\r\n?/g, "\n").split(/\n{2,}/).map(b => b.replace(/^\n+|\n+$/g, "")).filter(Boolean);
    const out = [];
    for (const block of blocks) {
      const lines = block.split("\n");
      const il = t => inline(t, imgBase, masse);
      const yt = lines[0].trim().match(YT);
      if (yt && lines.length <= 2) {
        const t = YT_TEXT[lang] || YT_TEXT.de, title = lines[1] ? il(lines[1].trim()) : "";
        out.push(`<div class="yt" data-video="${yt[1]}" data-title="${esc(lines[1] ? lines[1].trim() : "YouTube")}"><span class="yt-kicker">${t.kicker}</span>${title ? `<span class="yt-title">${title}</span>` : ""}<button type="button" class="yt-play">${t.load}</button><span class="yt-note">${t.note} <a href="${esc((imgBase || "") + "../#privacy")}">${t.privacy}</a></span></div>`);
        continue;
      }
      if (/^#{2,3}\s/.test(lines[0]) && lines.length === 1) { const level = lines[0].match(/^(#+)/)[1].length; out.push(`<h${level}>${il(lines[0].replace(/^#+\s*/, ""))}</h${level}>`); continue; }
      if (/^(---|\*\*\*)$/.test(block)) { out.push("<hr>"); continue; }
      if (lines.every(l => /^>\s?/.test(l))) {
        const inner = lines.map(l => l.replace(/^>\s?/, ""));
        const card = inner[0].match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/); // Verweis auf eine fremde Seite: Karte statt Zitat
        if (card) {
          let host = ""; try { host = new URL(card[2]).hostname.replace(/^www\./, ""); } catch {}
          const rest = inner.slice(1).join("\n").trim();
          out.push(`<a class="ref" href="${esc(card[2])}" rel="noopener"><span class="ref-host">${esc(host)}</span><span class="ref-title">${inline(card[1], imgBase)}</span>${rest ? `<span class="ref-text">${inline(rest, imgBase).replace(/\n/g, "<br>")}</span>` : ""}</a>`);
          continue;
        }
        out.push(`<blockquote>${renderMarkdown(inner.join("\n"), imgBase, lang, masse)}</blockquote>`); continue;
      }
      if (lines.every(l => /^[-*]\s+/.test(l))) { out.push("<ul>" + lines.map(l => `<li>${il(l.replace(/^[-*]\s+/, ""))}</li>`).join("") + "</ul>"); continue; }
      if (lines.every(l => /^\d+\.\s+/.test(l))) { out.push("<ol>" + lines.map(l => `<li>${il(l.replace(/^\d+\.\s+/, ""))}</li>`).join("") + "</ol>"); continue; }
      // Ein Bild allein in einem Absatz steht frei, ohne <p>-Rand darum
      if (lines.length === 1 && /^!\[[^\]]*\]\([^)\s]+\)$/.test(lines[0])) { const img = il(lines[0]); if (img.startsWith("<img")) { out.push(`<figure>${img}</figure>`); continue; } }
      out.push(`<p>${lines.map(il).join("<br>")}</p>`);
    }
    return out.join("\n");
  }
  const dateText = (iso, lang) => { const [y, m, d] = iso.split("-"); return lang === "en" ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : `${+d}. ${["Januar","Februar","März","April","Mai","Juni","Juli","August","September","Oktober","November","Dezember"][+m - 1]} ${y}`; };
  return { esc, inline, renderMarkdown, YT, dateText };
}
const R = makeRenderer();
const esc = R.esc, YT = R.YT, dateText = R.dateText;
export const inline = R.inline, renderMarkdown = R.renderMarkdown;
export const videosUsed = md => String(md).split(/\n{2,}/).map(b => b.trim().split("\n")[0].trim().match(YT)).filter(Boolean).map(m => m[1]);
// Bilder, die ein Text verwendet (Dateinamen unter blog/bilder/)
export const imagesUsed = md => [...String(md).matchAll(/!\[[^\]]*\]\(bilder\/([a-z0-9._-]+)\)/gi)].map(m => m[1]);
export const plainText = md => String(md).replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
  .replace(/[*`#>]/g, "").replace(/\s+/g, " ").trim();

// ---------- Seiten ----------

const T = {
  de: { back: "Robin James Lewis", posts: "Impulse", all: "Alle Beiträge", tools: "Werkzeuge", about: "Über mich", legal: "Impressum · Datenschutz", feed: "RSS", english: "English", german: "Deutsch", empty: "Noch keine Beiträge.",
    liste: "Jeden Freitag ein kurzer Beitrag zu Automatisierung, KI und E-Rechnung im Rechnungswesen – mit Quellen. Von Robin James Lewis.",
    zeile: "Was Automatisierung und KI im Rechnungswesen ändern – jeden Freitag, mit Quellen." },
  en: { back: "Robin James Lewis", posts: "Food for Thought", all: "All posts", tools: "Tools", about: "About", legal: "Legal notice · Privacy", feed: "RSS", english: "English", german: "German", empty: "No posts yet.",
    liste: "Food for Thought: a short post every Friday on automation, AI and e-invoicing in accounting – with sources. By Robin James Lewis.",
    zeile: "What automation and AI change in accounting – every Friday, with sources." },
};

// Veröffentlichte Sprachfassungen verweisen in beiden Quelldateien mit "translation" aufeinander.
export function sprachwechsel(lang, up, slug = "") {
  const other = lang === "en" ? "de" : "en";
  const list = other === "en" ? "en/" : "";
  const label = slug ? (other === "en" ? "English version" : "Deutsche Fassung")
    : (other === "en" ? "Articles in English" : "Impulse auf Deutsch");
  return { lang: other, href: up + "blog/" + (slug ? encodeURIComponent(slug) + "/" : list), label };
}
const sprachlink = w => `<a href="${esc(w.href)}" lang="${w.lang}" hreflang="${w.lang}">${w.label}</a>`;

// <title> höchstens 60 Zeichen (Suchergebnisse kürzen sonst selbst, 03.12.2026): Überschrift mit „ – robin.vision“; ist das zu
// lang, nur der Haupttitel vor „ – “ mit Zusatz, sonst die Überschrift allein. og:title und <h1> tragen weiter die ganze Überschrift.
export function kurztitel(title) {
  const voll = `${title} – robin.vision`, haupt = String(title).split(" – ")[0];
  if (voll.length <= 60) return voll;
  if (haupt !== title && `${haupt} – robin.vision`.length <= 60) return `${haupt} – robin.vision`;
  return title;
}
function shell({ wechsel, gochArt = "impulse", lang, title, description, depth, main, siteUrl, canonical, base, og = {}, allHref, newsletter = true, jsonld = "", alternates = [] }) {
  const up = base || "../".repeat(depth), t = T[lang];
  // Ohne eigenes Bild das allgemeine Bild zum Teilen der Startseite (1200 × 630, 03.12.2026)
  const teilen = og.image || (siteUrl ? `${siteRoot(siteUrl)}assets/teilen.jpg` : "");
  // Jede Sprache bleibt unter sich: Startseite, Liste und Feed in der Sprache der Seite
  const homeHref = up + (lang === "en" ? "?lang=en" : ""), feedHref = `${up}blog/${lang === "en" ? EN_DIR + "/" : ""}feed.xml`;
  allHref = allHref || (depth > 1 ? "../" : "./");
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(kurztitel(title))}</title>
<meta name="description" content="${esc(description)}">
<link rel="icon" href="${up}assets/favicon.ico" sizes="any">
<link rel="apple-touch-icon" href="${up}assets/apple-touch-icon.png">
<link rel="alternate" type="application/rss+xml" title="robin.vision – ${lang === "en" ? "Food for Thought" : "Impulse"}" href="${feedHref}">
${canonical ? `<link rel="canonical" href="${esc(canonical)}">` : ""}
${alternates.map(a => `<link rel="alternate" hreflang="${a.lang}" href="${esc(a.href)}">\n`).join("")}<meta property="og:site_name" content="robin.vision">
<meta property="og:type" content="${og.type || "website"}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:locale" content="${lang === "en" ? "en_GB" : "de_DE"}">
${canonical ? `<meta property="og:url" content="${esc(canonical)}">` : ""}
${teilen ? `<meta property="og:image" content="${esc(teilen)}">` : ""}
${og.published ? `<meta property="article:published_time" content="${og.published}">` : ""}
<meta name="twitter:card" content="${teilen ? "summary_large_image" : "summary"}">
${teilen ? `<meta name="twitter:image" content="${esc(teilen)}">` : ""}
${jsonld ? `<script type="application/ld+json">${jsonld}</script>\n` : ""}<style>
@font-face { font-family: "EB Garamond"; font-style: normal; font-weight: 400 500; font-display: swap; src: url("${up}assets/fonts/eb-garamond-latin.woff2") format("woff2"); }
:root { --green: #0B3D2E; --copper: #B8724F; --ink: #1F1F1F; --ink-soft: #5C5C5C; --ink-muted: #9A9A9A; --line: #D6D9D6; --paper: #F3EFE5;
  --serif: "EB Garamond", "Cormorant Garamond", Baskerville, Georgia, serif; --sans: "Helvetica Neue", Inter, Arial, sans-serif; }
* { box-sizing: border-box; }
body { margin: 0; min-height: 100vh; color: var(--ink); background: var(--paper) url("${up}assets/papier.jpg") repeat; background-size: 512px 512px; font: 400 17px/1.6 var(--sans); -webkit-font-smoothing: antialiased; }
${NACHT_CSS}
${KOPF_CSS}
${GOCH_KOPF_CSS}
main { max-width: 780px; margin: 0 auto; padding: clamp(40px, 9vh, 96px) min(6vw, 48px) clamp(56px, 10vh, 120px); }
h1 { font: 400 clamp(30px, 4.2vw, 42px)/1.15 var(--serif); color: var(--green); margin: 0 0 8px; letter-spacing: .005em; }
.meta { color: var(--ink-muted); font-size: 13px; margin: 0 0 36px; }
.intro { color: var(--ink-soft); max-width: 52ch; margin: 0 0 36px; }
.intro:has(+ .zeile) { margin-bottom: 6px; }
article h2 { font: 400 clamp(22px, 2.6vw, 27px)/1.25 var(--serif); color: var(--green); margin: 40px 0 10px; }
article h3 { font: 500 19px/1.3 var(--serif); margin: 30px 0 8px; }
article p, article li { max-width: 68ch; }
article p { margin: 0 0 18px; }
@media (min-width: 720px) { article p:not(.meta), article li { text-align: justify; hyphens: auto; } }
article a, .meta a { color: var(--green); text-decoration: underline; text-decoration-color: var(--copper); text-underline-offset: .2em; }
article blockquote { margin: 24px 0; padding: 2px 0 2px 18px; border-left: 2px solid var(--copper); color: var(--ink-soft); }
article blockquote p:last-child { margin-bottom: 0; }
article .yt { aspect-ratio: 16 / 9; margin: 28px 0; border: 1px solid var(--line); border-radius: 3px; background: rgba(255,255,255,.35); display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 20px; gap: 8px; }
article .yt.yt-on { padding: 0; border: 0; background: #000; display: block; }
article .yt iframe { width: 100%; height: 100%; border: 0; display: block; }
article .yt-kicker { font-size: 12px; color: var(--ink-muted); letter-spacing: .03em; }
article .yt-title { font: 500 19px/1.3 var(--serif); color: var(--green); max-width: 40ch; }
article .yt-play { margin-top: 6px; min-height: 44px; border: 1px solid #D97932; border-radius: 3px; padding: 9px 16px; background: transparent; color: var(--ink); font: inherit; font-size: 14px; cursor: pointer; }
article .yt-play:hover { background: rgba(217,121,50,.08); }
article .yt-note { font-size: 12px; color: var(--ink-muted); max-width: 44ch; }
article .yt-note a { color: inherit; }
article .ref { display: block; margin: 26px 0; padding: 14px 18px; border: 1px solid var(--line); border-left: 2px solid var(--copper); border-radius: 3px; text-decoration: none; color: inherit; background: rgba(255,255,255,.35); }
article .ref:hover { border-color: var(--copper); }
article .ref-host { display: block; font-size: 12px; color: var(--ink-muted); letter-spacing: .03em; margin-bottom: 4px; }
article .ref-title { display: block; font: 500 19px/1.3 var(--serif); color: var(--green); }
article .ref-text { display: block; margin-top: 6px; color: var(--ink-soft); font-size: 15px; }
article hr { border: 0; border-top: 1px solid var(--line); margin: 36px 0; }
article img { max-width: 100%; height: auto; display: block; margin: 24px 0; }
article figure { margin: 28px 0; } article figure img { margin: 0; }
article code { font: 15px/1.4 ui-monospace, Menlo, monospace; background: rgba(0,0,0,.04); padding: 1px 5px; border-radius: 3px; }
article ul, article ol { padding-left: 22px; margin: 0 0 18px; }
.list { list-style: none; margin: 0; padding: 0; }
.list li { padding: 22px 0; border-top: 1px solid var(--line); }
.list li:last-child { border-bottom: 1px solid var(--line); }
.list a { color: var(--green); text-decoration: none; font: 400 clamp(21px, 2.4vw, 25px)/1.25 var(--serif); }
.list a:hover { text-decoration: underline; text-decoration-color: var(--copper); text-underline-offset: .2em; }
.list .when { display: block; color: var(--ink-muted); font-size: 13px; margin-bottom: 4px; }
.list .when span { margin-left: 8px; border: 1px solid var(--line); border-radius: 3px; padding: 0 5px; font-size: 11px; }
.list p { margin: 6px 0 0; color: var(--ink-soft); max-width: 60ch; }
${NEWSLETTER_CSS}
.foot { max-width: 780px; margin: 0 auto; padding: 0 min(6vw, 48px) 48px; font-size: 12px; color: var(--ink-muted); display: flex; gap: 14px; flex-wrap: wrap; }
.foot a { color: inherit; text-decoration: none; }
.foot a:hover { color: var(--ink-soft); }
</style>
${navigationKopf(up)}
${nachtKopf(up)}</head>
<body${newsletter ? ` data-newsletter-endpoint="${NEWSLETTER_ENDPUNKT}"` : ""}>
${NACHT_START}${kopf(lang, up, { aktiv: "posts", andere: wechsel.href, andereText: wechsel.label })}
${gochKopf(up, true, gochArt, lang)}
<main id="hauptinhalt" tabindex="-1">
${main}${newsletter ? "\n" + newsletterKasten(lang, up, "impuls") : ""}
</main>
<footer class="foot"><a href="${homeHref}#privacy">${t.legal}</a><a href="${up}blog/${lang === "en" ? EN_DIR + "/" : ""}">${t.posts}</a>${newsletter ? '<a href="#newsletter">Newsletter</a>' : ""}<a href="${feedHref}">${t.feed}</a></footer>
${newsletter ? `<script src="${up}${NEWSLETTER_SKRIPT}" defer></script>\n` : ""}${gochSkript(up)}</body>
</html>
`;
}

// Erstes Bild eines Beitrags, absolut – für die Vorschau beim Teilen (LinkedIn, WhatsApp, Signal).
export function firstImage(md, siteUrl) {
  const m = String(md).match(/!\[[^\]]*\]\(([^)\s]+)\)/);
  if (!m) return "";
  if (/^bilder\/[a-z0-9._-]+$/i.test(m[1])) return siteUrl ? `${siteUrl}blog/${m[1]}` : "";
  return /^https:\/\//i.test(m[1]) ? m[1] : "";
}

// Vorschaubild beim Teilen: das erste Bild des Beitrags, sonst die in der Redaktion erzeugte Karte karte-<slug>.jpg (falls vorhanden).
export const CARD_PREFIX = "karte-";
export function shareImage(post, siteUrl, images = []) {
  return firstImage(post.body, siteUrl) || (siteUrl && images.includes(`${CARD_PREFIX}${post.slug}.jpg`) ? `${siteUrl}blog/bilder/${CARD_PREFIX}${post.slug}.jpg` : "");
}

// Steht der Beitrag mit einem Bild an (Titelbild), ist es im ersten Bild das größte Element (LCP): nicht träge laden.
const titelbildSofort = html => html.startsWith("<figure><img ") ? html.replace(' loading="lazy">', ' fetchpriority="high">') : html;
export function renderPostPage(post, settings, siteUrl, base, images = [], translation = "", masse = null) {
  siteUrl = siteRoot(siteUrl);
  base = siteRoot(base);
  const wechsel = sprachwechsel(post.lang, base || "../../", translation);
  const main = `<article lang="${post.lang}">
<h1>${esc(post.title)}</h1>
<p class="meta"><time datetime="${post.date}">${dateText(post.date, post.lang)}</time> · ${sprachlink(wechsel)}</p>
${titelbildSofort(renderMarkdown(post.body, base ? base + "blog/" : "../", post.lang, masse))}
</article>
<script>
document.querySelectorAll(".yt-play").forEach(function (b) {
  b.addEventListener("click", function () {
    var box = b.closest(".yt"), id = box.dataset.video, f = document.createElement("iframe");
    f.src = "https://www.youtube-nocookie.com/embed/" + id + "?autoplay=1&rel=0"; f.title = box.dataset.title;
    f.allow = "autoplay; encrypted-media; picture-in-picture"; f.allowFullscreen = true; f.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
    box.replaceChildren(f); box.classList.add("yt-on");
  });
});
</script>`;
  const description = post.summary || plainText(post.body).slice(0, 160), image = shareImage(post, siteUrl, images);
  const canonical = siteUrl ? `${siteUrl}blog/${post.slug}/` : "";
  // Strukturierte Daten für Suchmaschinen (Auffindbarkeit, 16.10.2026)
  const jsonld = JSON.stringify({ "@context": "https://schema.org", "@type": "BlogPosting", headline: post.title, description, datePublished: post.date,
    inLanguage: post.lang, ...(canonical ? { mainEntityOfPage: canonical, url: canonical } : {}), ...(image ? { image } : {}),
    author: { "@type": "Person", name: "Robin James Lewis", ...(siteUrl ? { url: siteUrl } : {}) },
    publisher: { "@type": "Person", name: "Robin James Lewis", ...(siteUrl ? { url: siteUrl } : {}) } }).replace(/</g, "\\u003c");
  return shell({ wechsel, gochArt: "impuls", lang: post.lang, title: post.title, description, depth: 2, main,
    siteUrl, canonical, base, allHref: post.lang === "en" ? `../${EN_DIR}/` : "../",
    og: { type: "article", image, published: post.date }, jsonld,
    // Sprachfassungen für Suchmaschinen (hreflang, 03.12.2026): nur wenn beide veröffentlicht sind (translation)
    alternates: canonical && translation ? [{ lang: post.lang, href: canonical }, { lang: post.lang === "en" ? "de" : "en", href: `${siteUrl}blog/${translation}/` }] : [] });
}

// Liste einer Sprache: Deutsch unter blog/, Englisch unter blog/en/ – jeweils nur Beiträge dieser Sprache.
export function renderListPage(posts, settings, siteUrl, lang = "de") {
  const t = T[lang], en = lang === "en", own = posts.filter(p => p.lang === lang);
  const title = settings.title[lang] || settings.title.de, intro = settings.intro[lang] || "";
  const items = own.map(p => `<li lang="${p.lang}"><span class="when"><time datetime="${p.date}">${dateText(p.date, p.lang)}</time></span><a href="${en ? "../" : ""}${p.slug}/">${esc(p.title)}</a>${p.summary ? `<p>${esc(p.summary)}</p>` : ""}</li>`).join("\n");
  const wechsel = sprachwechsel(lang, en ? "../../" : "../");
  const main = `<h1>${esc(title)}</h1>
${intro ? `<p class="intro">${esc(intro)}</p>` : ""}
<p class="intro zeile">${esc(t.zeile)}</p>
<p class="meta">${sprachlink(wechsel)}</p>
${own.length ? `<ul class="list">\n${items}\n</ul>` : `<p class="intro">${t.empty}</p>`}`;
  // Meta-Beschreibung mit Inhalt statt nur dem Leitsatz (Textprüfung, Hebel 10); der Leitsatz bleibt sichtbar
  return shell({ wechsel, lang, title, description: t.liste, depth: en ? 2 : 1, main, allHref: "./",
    siteUrl, canonical: siteUrl ? `${siteUrl}blog/${en ? EN_DIR + "/" : ""}` : "",
    alternates: siteUrl ? [{ lang: "de", href: `${siteUrl}blog/` }, { lang: "en", href: `${siteUrl}blog/${EN_DIR}/` }] : [] });
}

export function renderFeed(posts, settings, siteUrl, lang = "de") {
  const x = s => String(s).replace(/[<>&]/g, c => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }[c]));
  const title = settings.title[lang] || settings.title.de, list = `${siteUrl}blog/${lang === "en" ? EN_DIR + "/" : ""}`;
  const items = posts.filter(p => p.lang === lang).map(p => `  <item>
    <title>${x(p.title)}</title>
    <link>${x(siteUrl)}blog/${p.slug}/</link>
    <guid isPermaLink="true">${x(siteUrl)}blog/${p.slug}/</guid>
    <pubDate>${new Date(p.date + "T09:00:00Z").toUTCString()}</pubDate>
    <description>${x(p.summary || plainText(p.body).slice(0, 300))}</description>
  </item>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
<channel>
  <title>robin.vision – ${x(title)}</title>
  <link>${x(list)}</link>
  <description>${x(settings.intro[lang] || title)}</description>
  <language>${lang}</language>
${items}
</channel>
</rss>
`;
}

// Newsletter-Feed je Sprache (Robin, 16.10.2026) für die RSS-Kampagne bei Brevo: newsletter/feed.xml und newsletter/en/feed.xml.
// Brevo füllt beim Versand nur die seit dem letzten Lauf neuen Einträge ein (beobachtet an der Test-Mail vom 16.10.2026), darum
// trägt jeder Eintrag die ganze Ausgabe als HTML (CDATA): der Impuls mit längerem Auszug und Verweis, darunter „Neu im …“ mit
// der neuesten Fassung des neuesten Werkzeugs (Feld „Was ist neu“ der Werkzeugseite), dann die Angebote (Robin, 17.10.2026):
// „Werkzeuge“ (Übersicht, seit 18.10.2026 ohne einzelne Produkte) und „Workshops“ (Unterweisung nach EU AI Act), je mit Link.
// Jede Fassung ist zusätzlich ein eigener Eintrag, damit auch in einer Woche ohne Impuls eine Ausgabe entsteht.
// werkzeuge: [{ id, lang, titel, datei, neuigkeiten: Text }].
export const NEWSLETTER_DIR = "newsletter";
const NL = {
  de: { titel: "robin.vision – Newsletter", beschr: "Impulse, Werkzeuge und Workshops per E-Mail", ganz: "Den ganzen Impuls lesen", neu: "Neu im", laden: "Herunterladen", oeffnen: "Zum Werkzeug", fassung: "Fassung", vom: "vom",
    sf: "Werkzeuge", sfText: "Software und KI-Lösungen für Rechnungswesen, Verwaltung und andere Geschäftsprozesse – vorgestellt und verglichen auf robin.vision.", sfLink: "Alle Werkzeuge im Überblick und im Vergleich",
    ws: "Workshops", wsText: "KI-Kompetenz für Ihr Team, mit Unterweisung nach EU AI Act: Workshop, Online-Lehrgang, Test mit Zertifikat. Termine für 2027 auf Anfrage.", wsLink: "Mehr zum Workshop" },
  en: { titel: "robin.vision – Newsletter (English)", beschr: "Food for Thought, tools and workshops by email", ganz: "Read the whole post", neu: "New in", laden: "Download", oeffnen: "To the tool", fassung: "Version", vom: "of",
    sf: "Tools", sfText: "Software and AI solutions for accounting, administration and other business processes – presented and compared on robin.vision.", sfLink: "All tools at a glance and compared",
    ws: "Workshops", wsText: "AI literacy for your team, with EU AI Act training: workshop, online course, test with a certificate. Dates for 2027 on request.", wsLink: "More about the workshop" },
};
// Erste Absätze eines Beitrags (ohne Überschriften, Bilder, Zitate, Listen, Tabellen, Videos), etwa 900 Zeichen
export function auszug(md, max = 900) {
  const bloecke = String(md).replace(/\r\n?/g, "\n").split(/\n{2,}/).map(b => b.trim()).filter(b => b && !/^(#|!\[|>|[-*] |\d+\. |\||https?:\/\/(www\.)?youtu)/.test(b));
  const out = []; let n = 0;
  for (const b of bloecke) { if (n && n + b.length > max) break; out.push(b); n += b.length; if (n >= max) break; }
  return out.join("\n\n");
}
export function renderNewsletterFeed({ posts, siteUrl, lang = "de", werkzeuge = [] }) {
  const t = NL[lang === "en" ? "en" : "de"];
  const x = s => String(s).replace(/[<>&]/g, c => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }[c]));
  const cdata = s => `<![CDATA[${String(s).replace(/]]>/g, "]]]]><![CDATA[>")}]]>`;
  const url = w => `${siteUrl}werkzeuge/${w.id}/`;
  // Werkzeuge, die direkt auf der Seite laufen (app), führen zum Werkzeug statt zum Download
  const weg = w => `<a href="${url(w)}">${esc(w.app ? t.oeffnen : t.laden)}: ${esc(w.titel)}</a>`;
  const fassungen = werkzeuge.filter(w => w.lang === lang).flatMap(w => neuigkeiten(w.neuigkeiten).map(e => ({ ...e, werkzeug: w, datum: e.datum || (w.datei && w.datei.datum) || "" })))
    .filter(e => e.datum && e.fassung && e.text).sort((a, b) => a.datum < b.datum ? 1 : a.datum > b.datum ? -1 : 0);
  const neueste = fassungen[0], pfad = lang === "en" ? "en/" : "";
  const angebote = `<h3>${esc(t.sf)}</h3>\n<p>${esc(t.sfText)}</p>\n<p><a href="${siteUrl}werkzeuge/${pfad}">${esc(t.sfLink)}</a></p>\n<h3>${esc(t.ws)}</h3>\n<p>${esc(t.wsText)}</p>\n<p><a href="${siteUrl}workshops/${pfad}">${esc(t.wsLink)}</a></p>`;
  const werkzeugBlock = neueste ? `<h3>${esc(t.neu)} ${esc(neueste.werkzeug.titel)}</h3>\n<p><em>${esc(t.fassung)} ${esc(neueste.fassung)} ${t.vom} ${dateText(neueste.datum, lang)}</em></p>\n${renderMarkdown(neueste.text, "", lang)}\n<p>${weg(neueste.werkzeug)}</p>` : "";
  const impulse = posts.filter(p => p.lang === lang).map(p => ({ datum: p.date, titel: p.title, link: `${siteUrl}blog/${p.slug}/`,
    html: `${p.summary ? `<p><strong>${esc(p.summary)}</strong></p>\n` : ""}${renderMarkdown(auszug(p.body), "", lang)}\n<p><a href="${siteUrl}blog/${p.slug}/">${esc(t.ganz)}</a></p>${werkzeugBlock ? "\n" + werkzeugBlock : ""}\n${angebote}` }));
  const releases = fassungen.map(e => ({ datum: e.datum, titel: `${e.werkzeug.titel}: ${t.fassung} ${e.fassung}`, link: `${url(e.werkzeug)}#fassung-${e.fassung}`,
    html: `${renderMarkdown(e.text, "", lang)}\n<p>${weg(e.werkzeug)}</p>\n${angebote}` }));
  const items = [...impulse, ...releases].sort((a, b) => a.datum < b.datum ? 1 : a.datum > b.datum ? -1 : 0).map(i => `  <item>
    <title>${x(i.titel)}</title>
    <link>${x(i.link)}</link>
    <guid isPermaLink="true">${x(i.link)}</guid>
    <pubDate>${new Date(i.datum + "T09:00:00Z").toUTCString()}</pubDate>
    <description>${cdata(i.html)}</description>
  </item>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
<channel>
  <title>${x(t.titel)}</title>
  <link>${x(siteUrl)}${lang === "en" ? "?lang=en" : ""}#newsletter</link>
  <description>${x(t.beschr)}</description>
  <language>${lang}</language>
${items}
</channel>
</rss>
`;
}

// Startseite: Verweis zwischen den Marken setzen oder leeren. Liefert null, wenn nichts zu ändern ist.
function between(html, start, end, inner, what) {
  const i = html.indexOf(start), j = html.indexOf(end);
  if (i < 0 || j < 0 || j < i) throw new Error("Startseite hat keine Marken für " + what + ".");
  return html.slice(0, i + start.length) + inner + html.slice(j);
}
export function updateHomepage(html, settings, posts, images = []) {
  const visible = !!posts;
  const langs = visible ? [...new Set(posts.map(p => p.lang))].sort().join(" ") : "";
  // Der Verweis führt auf die Liste der Impulse (Robin, 16.10.2026: Menü führt auf Unterseiten); language.js setzt Ziel und Text je Sprache
  const link = visible ? `<a href="blog/" data-href-de="blog/" data-href-en="blog/${EN_DIR}/" data-langs="${langs}"${langs.includes("de") ? "" : " hidden"} data-title-de="${esc(settings.title.de)}" data-title-en="${esc(settings.title.en)}">${esc(settings.title.de)}</a>` : "";
  let next = between(html, LINK_START, LINK_END, link, "den Blog-Verweis");
  next = between(next, SECTION_START, SECTION_END, visible ? teaser(settings, posts, images) : "", "den Blog-Abschnitt");
  return next === html ? null : next;
}
// Abschnitt unter dem Kalender: je Sprache die neuesten Beiträge. Ohne Skript gilt Deutsch; language.js blendet beim
// Umschalten die Einträge der anderen Sprache aus und setzt „Alle Beiträge“ auf blog/ bzw. blog/en/.
function teaser(settings, posts, images) {
  const langs = [...new Set(posts.map(p => p.lang))].sort().join(" ");
  const items = ["de", "en"].flatMap(lang => posts.filter(p => p.lang === lang).slice(0, TEASER_COUNT).map((p, index) => {
    const image = index === 0 && [...imagesUsed(p.body), `${CARD_PREFIX}${p.slug}.jpg`].find(name => images.includes(name));
    const preview = image ? `<img class="impuls-vorschaubild" src="${IMAGES_DIR}/${esc(image)}" alt="" loading="lazy" decoding="async">` : "";
    return `      <li lang="${lang}"${lang === "de" ? "" : " hidden"}${image ? ' class="impuls-mit-bild"' : ""}><span class="when"><time datetime="${p.date}">${dateText(p.date, lang)}</time></span><a href="blog/${p.slug}/">${preview}${esc(p.title)}</a>${p.summary ? `<p>${esc(p.summary)}</p>` : ""}</li>`;
  })).join("\n");
  const intro = settings.intro.de || settings.intro.en ? `\n    <p class="lead" data-title-de="${esc(settings.intro.de || settings.intro.en)}" data-title-en="${esc(settings.intro.en || settings.intro.de)}">${esc(settings.intro.de || settings.intro.en)}</p>` : "";
  // Was die Impulse bringen, sichtbar unter dem Leitsatz (Textprüfung, Hebel 10)
  const zeile = `\n    <p class="lead zeile" data-title-de="${esc(T.de.zeile)}" data-title-en="${esc(T.en.zeile)}">${esc(T.de.zeile)}</p>`;
  return `
  <section class="blog-teaser" id="blog" aria-labelledby="blog-title" data-langs="${langs}"${langs.includes("de") ? "" : " hidden"}>
    <h2 id="blog-title"><a href="blog/" data-href-de="blog/" data-href-en="blog/${EN_DIR}/" data-title-de="${esc(settings.title.de)}" data-title-en="${esc(settings.title.en)}">${esc(settings.title.de)}</a></h2>${intro}${zeile}
    <ul>
${items}
    </ul>
    <p class="all"><a href="blog/" data-href-de="blog/" data-href-en="blog/${EN_DIR}/" data-title-de="Alle Beiträge" data-title-en="All posts">Alle Beiträge</a></p>
  </section>
  `;
}

// Alles zusammen: aus Einstellungen, Beiträgen und Startseite die Dateiänderungen für einen Commit.
// werkzeuge (WERKZEUGE aus werkzeug.js, hier nur durchgereicht): dann entstehen auch sitemap.xml und die Newsletter-Feeds;
// werkzeugFelder: id → Felder der Werkzeugseite (werkzeugFelder aus werkzeug.js) für Datum der Fassung und „Was ist neu“
// bildMasse: Name → [Breite, Höhe] der Bilder in blog/bilder/ (blog/bilder/masse.json, BILD_MASSE_PATH), für width/height der Bilder.
export function buildBlog({ settings, posts, homepage, existingDirs = [], existingFiles = [], siteUrl, images = [], werkzeuge = null, werkzeugFelder = null, bildMasse = null }) {
  const published = posts.filter(p => p.status === "published" && p.date).sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
  const visible = settings.enabled && published.length > 0;
  const changes = [];
  const shown = visible ? published : [];
  if (visible) {
    changes.push({ path: "blog/index.html", content: renderListPage(shown, settings, siteUrl, "de") });
    changes.push({ path: "blog/feed.xml", content: renderFeed(shown, settings, siteUrl, "de") });
    changes.push({ path: `blog/${EN_DIR}/index.html`, content: renderListPage(shown, settings, siteUrl, "en") });
    changes.push({ path: `blog/${EN_DIR}/feed.xml`, content: renderFeed(shown, settings, siteUrl, "en") });
  } else { // verborgen heißt: gar nicht erreichbar, auch nicht als leere Liste
    for (const f of ["index.html", "feed.xml"]) if (existingFiles.includes(f)) changes.push({ path: "blog/" + f, delete: true });
    if (existingDirs.includes(EN_DIR)) for (const f of ["index.html", "feed.xml"]) changes.push({ path: `blog/${EN_DIR}/${f}`, delete: true });
  }
  if (werkzeuge && siteUrl) {
    const mitFeldern = werkzeuge.map(w => { const f = werkzeugFelder && werkzeugFelder[w.id]; return f ? { ...w, datum: w.datum || (f.datei || {}).datum, datei: f.datei, neuigkeiten: f.neuigkeiten || "" } : { ...w, neuigkeiten: "" }; });
    changes.push({ path: "sitemap.xml", content: renderSitemap({ siteUrl, posts: shown, werkzeuge: mitFeldern }) });
    // Unterseiten der Anbieter mit den Impulsen, die sie nennen (anbieter.js; Robin, 19.11.2026: gesamter Content zur Lösung dort)
    for (const a of ANBIETER) for (const lang of ["de", "en"]) changes.push({ path: anbieterPfad(a.id, lang), content: anbieterSeite(a, lang, shown) });
    for (const lang of ["de", "en"]) changes.push({ path: `${NEWSLETTER_DIR}/${lang === "en" ? EN_DIR + "/" : ""}feed.xml`, content: renderNewsletterFeed({ posts: shown, siteUrl, lang, werkzeuge: mitFeldern }) });
  }
  const bySlug = new Map(shown.map(p => [p.slug, p]));
  for (const p of shown) {
    const match = bySlug.get(p.translation);
    const translation = match && match.lang !== p.lang && match.translation === p.slug ? match.slug : "";
    changes.push({ path: `blog/${p.slug}/index.html`, content: renderPostPage(p, settings, siteUrl, undefined, images, translation, bildMasse) });
  }
  // Quellordner (Beiträge, Bilder) sind keine Beitragsseiten – nie deren index.html löschen wollen, die es nicht gibt
  // (GitHub lehnt das Löschen einer fehlenden Datei mit „GitRPC::BadObjectState“ ab).
  const sourceDirs = new Set([...[POSTS_DIR, IMAGES_DIR].map(d => d.split("/").pop()), EN_DIR]);
  for (const dir of existingDirs) if (!sourceDirs.has(dir) && !bySlug.has(dir)) changes.push({ path: `blog/${dir}/index.html`, delete: true });
  const home = updateHomepage(homepage, settings, visible ? published : null, images);
  if (home) changes.push({ path: "index.html", content: home });
  return { changes, visible, publishedCount: published.length };
}

// sitemap.xml der Website (Robin, 16.10.2026, Auffindbarkeit): Startseite in beiden Sprachen, Werkzeuge mit Übersichten,
// Impulse mit Listen, feste Seiten wie „Über mich“. Geschrieben von der Redaktion beim Veröffentlichen (blog.js, buildBlog), lokal von
// tools/blog-seiten-bauen.mjs und tools/werkzeug-uebernehmen.mjs. Keine Abhängigkeiten außer partner.js (importiert selbst nichts), damit kein Importkreis entsteht.
// Feste Seiten je Sprache (ueber_mich.js, individuelle_loesung.js, workshops.js, anbieter.js bauen sie): Adresse unter der Wurzel, Stand des Textes für lastmod
import { ANBIETER_SEITEN } from "./partner.js";

export const SEITEN = [
  { id: "ueber-mich", lang: "de", adresse: "ueber-mich/", stand: "2026-11-21" },
  { id: "ueber-mich", lang: "en", adresse: "about/", stand: "2026-11-21" },
  // Individuelle Lösung (individuelle_loesung.js, seit 21.11.2026; Menüpunkt zwischen Werkzeuge und Workshops)
  { id: "individuelle-loesung", lang: "de", adresse: "individuelle-loesung/", stand: "2026-12-17" },
  { id: "individuelle-loesung", lang: "en", adresse: "individuelle-loesung/en/", stand: "2026-12-17" },
  // Beide Angebote unter „Individuelle Lösung“ (unternehmen.js, vereine.js)
  { id: "unternehmen", lang: "de", adresse: "unternehmen/", stand: "2026-12-17" },
  { id: "unternehmen", lang: "en", adresse: "unternehmen/en/", stand: "2026-12-17" },
  { id: "vereine", lang: "de", adresse: "vereine/", stand: "2026-12-17" },
  { id: "vereine", lang: "en", adresse: "vereine/en/", stand: "2026-12-17" },
  // Übersicht „Workshops“ (seit 10.11.2026: zwei gleichrangige Workshops, Menüpunkt führt hierher; workshops_uebersicht.js)
  { id: "workshops-uebersicht", lang: "de", adresse: "workshops/", stand: "2026-11-10" },
  { id: "workshops-uebersicht", lang: "en", adresse: "workshops/en/", stand: "2026-11-10" },
  // Workshop KI-Kompetenz (workshops.js; bis 10.11.2026 unter workshops/, alte Sprungmarken leitet die Übersicht weiter)
  { id: "workshops", lang: "de", adresse: "workshops/ki-kompetenz/", stand: "2026-11-10" },
  { id: "workshops", lang: "en", adresse: "workshops/en/ki-kompetenz/", stand: "2026-11-10" },
  // Eigene Seite Workshop E-Rechnung (workshop_erechnung.js, seit 10.11.2026; Robin: nicht mit dem KI-Workshop vermischen)
  { id: "workshop-e-rechnung", lang: "de", adresse: "workshops/e-rechnung/", stand: "2026-11-10" },
  { id: "workshop-e-rechnung", lang: "en", adresse: "workshops/en/e-rechnung/", stand: "2026-11-10" },
  // Unterseiten der Anbieter (anbieter.js, seit 19.11.2026; seit 20.11.2026 auch SmartFormular unter werkzeuge/smartformular/)
  ...ANBIETER_SEITEN,
];

const x = s => String(s).replace(/[<>&"]/g, c => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c]));

// posts: veröffentlichte Beiträge {slug, lang, date}; werkzeuge: {id, lang, gegenstueck, datum?} (worker/src/werkzeug.js)
export function renderSitemap({ siteUrl, posts = [], werkzeuge = [], seiten = SEITEN, heute = new Date().toISOString().slice(0, 10) }) {
  const eintraege = [];
  const eintrag = (loc, lastmod, alternates = []) => eintraege.push({ loc, lastmod, alternates });
  const alt = (lang, href) => ({ lang, href });
  eintrag(siteUrl, heute, [alt("de", siteUrl), alt("en", siteUrl + "?lang=en"), alt("x-default", siteUrl)]);
  const uebersicht = { de: siteUrl + "werkzeuge/", en: siteUrl + "werkzeuge/en/" };
  const neuestesWerkzeug = werkzeuge.map(w => w.datum || "").filter(Boolean).sort().at(-1) || heute;
  for (const lang of ["de", "en"]) eintrag(uebersicht[lang], neuestesWerkzeug, [alt("de", uebersicht.de), alt("en", uebersicht.en)]);
  werkzeuge = werkzeuge.filter(w => !w.umgezogen);   // seit 20.11.2026 auf smartformular.ai (werkzeug.js, UMZUG)
  for (const w of werkzeuge) {
    const anderes = werkzeuge.find(v => v.id === w.gegenstueck);
    eintrag(`${siteUrl}werkzeuge/${w.id}/`, w.datum || neuestesWerkzeug,
      [alt(w.lang, `${siteUrl}werkzeuge/${w.id}/`), ...(anderes ? [alt(anderes.lang, `${siteUrl}werkzeuge/${anderes.id}/`)] : [])]);
  }
  for (const s of seiten) eintrag(siteUrl + s.adresse, s.stand || heute, seiten.filter(a => a.id === s.id).map(a => alt(a.lang, siteUrl + a.adresse)));
  const listen = { de: siteUrl + "blog/", en: siteUrl + "blog/en/" };
  for (const lang of ["de", "en"]) {
    const eigene = posts.filter(p => p.lang === lang);
    if (!eigene.length) continue;
    eintrag(listen[lang], eigene.map(p => p.date).sort().at(-1), [alt("de", listen.de), alt("en", listen.en)]);
  }
  // Sprachfassungen eines Beitrags (03.12.2026): nur, wenn beide veröffentlicht sind und aufeinander verweisen (wie buildBlog)
  const bySlug = new Map(posts.map(p => [p.slug, p]));
  for (const p of posts) {
    const g = bySlug.get(p.translation), paar = g && g.lang !== p.lang && g.translation === p.slug;
    eintrag(`${siteUrl}blog/${p.slug}/`, p.date, paar ? [alt(p.lang, `${siteUrl}blog/${p.slug}/`), alt(g.lang, `${siteUrl}blog/${g.slug}/`)] : []);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${eintraege.map(e => `  <url>
    <loc>${x(e.loc)}</loc>
    <lastmod>${x(e.lastmod)}</lastmod>${e.alternates.map(a => `
    <xhtml:link rel="alternate" hreflang="${a.lang}" href="${x(a.href)}"/>`).join("")}
  </url>`).join("\n")}
</urlset>
`;
}

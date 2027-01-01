// Gemeinsamer Aufbau der beiden Angebote unter „Individuelle Lösung“.
import { ANFRAGE_CSS } from "./anfrage_felder.js";
import { LOESUNG, LO_CSS, loesungText, anfrageFormular, anfrageSkript } from "./individuelle_loesung.js";
import { rahmen } from "./werkzeug.js";
import { newsletterKasten } from "./kasten.js";
import { SEITEN } from "./sitemap.js";

const GEMEINSAM = {
  de: {
    kiTitel: "Was es heißt, mit KI zu arbeiten",
    kiKarten: [
      ["Die KI kennt Ihr Wissen", "Sie liest in den Unterlagen nach, die Sie freigeben, und nennt die Quelle."],
      ["Die KI bereitet vor", "Sie entwirft, fasst zusammen und stellt zusammen, was Ihr Team für die Arbeit braucht."],
      ["Menschen entscheiden", "Ihr Team prüft, verbessert und gibt frei. Dafür gibt es klare Regeln."],
    ],
    kennenTitel: "Kennen Sie das?",
    stufenTitel: "Drei Stufen, die aufeinander aufbauen",
    stufenEinstieg: "In drei Stufen von den ersten Unterlagen bis zur täglichen Arbeit mit KI.",
    danach: "Jede Stufe ist für sich fertig. Auf Wunsch bleibe ich danach mit einer monatlichen Sprechstunde dabei.",
    helfenTitel: "Wobei Ihnen die Assistenten helfen",
    datenTitel: "Ihre Daten, Ihre Konten",
    auswahl: "Womit möchten Sie beginnen?",
    einstieg: "Wir möchten mit KI arbeiten und wissen noch nicht, wo wir anfangen",
  },
  en: {
    kiTitel: "What it means to work with AI",
    kiKarten: [
      ["AI draws on your knowledge", "It looks things up in the documents you choose to share and cites the source."],
      ["AI prepares the work", "It writes drafts, summarises documents and gathers the information your team needs."],
      ["People decide", "Your team checks, improves and approves the work, following clear rules."],
    ],
    kennenTitel: "Does this sound familiar?",
    stufenTitel: "Three stages that build on each other",
    stufenEinstieg: "In three stages, you go from organising your first documents to working with AI every day.",
    danach: "Each stage is complete in itself. If you wish, I can offer a monthly consultation afterwards.",
    helfenTitel: "What the assistants help you with",
    datenTitel: "Your data, your accounts",
    auswahl: "Where would you like to start?",
    einstieg: "We want to work with AI but don’t know where to start",
  },
};

// Gleiche Kontaktwege und Feldtexte wie auf der Dachseite, ohne Budget.
export function gedaechtnisText(lang, angebot) {
  const { direkt, termin, ablaufTitel, grenzenTitel, grenzen, anfrageTitel, anfrage, felder, textHinweis,
    senden, sendet, gesendet, fehler, lieber, andere } = loesungText(lang);
  const t = GEMEINSAM[lang];
  return {
    direkt, termin, ablaufTitel, grenzenTitel, grenzen, anfrageTitel, anfrage, textHinweis,
    senden, sendet, gesendet, fehler, lieber, andere, ...t, ...angebot,
    felder: { name: felder.name, email: felder.email, firma: angebot.firma || felder.firma, art: t.auswahl,
      text: angebot.frage, optional: felder.optional, waehlen: felder.waehlen },
    artWerte: [t.einstieg, ...angebot.stufen.map(([name]) => name)],
  };
}

const CSS = LO_CSS + `
.lo-mehr { display: inline-flex; align-items: center; min-height: 44px; font-size: 15px; }
.loesung h1 { hyphens: auto; overflow-wrap: anywhere; }
@media (max-width: 400px) { .loesung h1 { font-size: clamp(27px, 8.4vw, 34px); } }
.lo-form .reihe > div { min-width: 0; }
.lo-form .reihe > div:has(#l-firma, #l-art) { grid-column: 1 / -1; }
.ve-vier { grid-template-columns: repeat(2, 1fr); }
.ve-vier li:last-child:nth-child(odd) { grid-column: 1 / -1; }
@media (max-width: 600px) { .ve-vier { grid-template-columns: 1fr; } }
` + ANFRAGE_CSS;

export const gedaechtnisPfade = id => SEITEN.filter(s => s.id === id).map(s => ({ ...s, pfad: s.adresse + "index.html" }));
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const punkte = liste => liste.map(p => `<li>${esc(p)}</li>`).join("\n");
const paare = liste => liste.map(([titel, text]) => `<li><strong>${esc(titel)}</strong><span>${esc(text)}</span></li>`).join("\n");

export function gedaechtnisSeite(lang, t, seiten, art, querverweis) {
  if (!t) throw new Error("Unbekannte Sprache: " + lang);
  const andere = lang === "en" ? "de" : "en", up = lang === "en" ? "../../" : "../", home = up + (lang === "en" ? "?lang=en" : "");
  const adresse = sprache => seiten.find(s => s.lang === sprache).adresse;
  const url = sprache => "https://robin.vision/" + adresse(sprache);
  const ziel = SEITEN.find(s => s.id === querverweis && s.lang === lang).adresse;
  const canonical = url(lang);
  const main = `<article class="loesung">
<h1>${esc(t.titel)}</h1>
<p class="untertitel">${esc(t.untertitel)}</p>
<p>${esc(t.aufruf)}</p>
<ul class="lo-wege"><li><a class="anfrage-link" href="#anfrage">${esc(t.direkt)}</a></li><li><a href="${home}#kontakt">${esc(t.termin)}</a></li></ul>
<h2 id="mit-ki-arbeiten">${esc(t.kiTitel)}</h2>
<p>${esc(t.ki)}</p>
<ul class="lo-wahl">
${paare(t.kiKarten)}
</ul>
<h2 id="kennen">${esc(t.kennenTitel)}</h2>
<ul class="grenzen">
${punkte(t.kennen)}
</ul>
<h2 id="gedaechtnis">${esc(t.gedaechtnisTitel)}</h2>
<p>${esc(t.gedaechtnis)}</p>
<h2 id="stufen">${esc(t.stufenTitel)}</h2>
<p>${esc(t.stufenEinstieg)}</p>
<ol class="schritte">
${paare(t.stufen)}
</ol>
<p>${esc(t.danach)}</p>
<h2 id="helfen">${esc(t.helfenTitel)}</h2>
<ul class="lo-wahl ve-vier">
${paare(t.helfen).replace(/(<li><strong>(?:Vorbereitende Buchhaltung|Bookkeeping preparation)<\/strong><span>[^<]*<\/span>)/, `$1<a class="lo-mehr" href="${up}${LOESUNG.find(s => s.lang === lang).adresse}#vorbereitende-buchhaltung">${lang === "de" ? "Mehr dazu" : "Learn more"}</a>`)}
</ul>
${t.mensch ? `<p>${esc(t.mensch)}</p>
` : ""}<h2 id="ablauf">${esc(t.ablaufTitel)}</h2>
<ol class="schritte">
${paare(t.ablauf)}
</ol>
<h2 id="daten">${esc(t.datenTitel)}</h2>
${t.daten.map(p => `<p>${esc(p)}</p>`).join("\n")}
${t.foerderung ? `<h2 id="foerderung">${esc(t.foerderungTitel)}</h2>
<p>${esc(t.foerderung)}</p>
` : ""}<h2 id="grenzen">${esc(t.grenzenTitel)}</h2>
<ul class="grenzen">
${punkte(t.grenzen)}
</ul>
<h2 id="anfrage">${esc(t.anfrageTitel)}</h2>
<p class="frei">${esc(t.anfrage)}</p>
${anfrageFormular(lang, t, up)}
<p class="lo-weitere">${esc(t.lieber)} <a href="${home}#kontakt">${esc(t.termin)}</a> · <a href="mailto:robin@robin.vision">robin@robin.vision</a></p>
<p>${esc(t.verweis[0])} <a href="${up}${ziel}">${esc(t.verweis[1])}</a>.</p>
<p class="meta"><a href="${up}${adresse(andere)}" lang="${andere}" hreflang="${andere}">${esc(t.andere)}</a></p>
${newsletterKasten(lang, up, "impuls")}
</article>
${anfrageSkript(lang, t, art)}`;
  return rahmen({ goch: art, lang, up, titel: t.titel, seitentitel: t.seitentitel, beschr: t.beschr, canonical,
    alternates: [{ lang, href: canonical }, { lang: andere, href: url(andere) }], css: CSS, main, aktiv: { bereich: "loesung" } });
}

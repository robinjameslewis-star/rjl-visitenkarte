// Goch, das Rotkehlchen von Robin – LLM-Proxy für die Visitenkarte von Robin James Lewis.
// POST /chat  { lang: "de"|"en", messages: [{role:"user"|"assistant", content:"…"}, …] }
// Antwort:    { reply: "…", action: null | "calendar" | "contact" | "message" | "newsletter", sent: true|false|undefined,
//               (newsletter: die Seite zeigt unter der Antwort ein Feld zur Anmeldung, die Adresse geht nie an das Modell)
//               link: null | { label: "…", url: "https://…" }, link2: wie link (nur bei „Was gibt's Neues?“),
//               zeigen: null | Stelle der Startseite aus ZIELE (die Seite führt dorthin, während Goch spricht) }
// Mit anlass "angekommen" | "zurueck" | "nachfrage" (Blickkontakt) antwortet der Worker ohne Modell mit einem festen Satz.
//               – Links nur aus links.md, nie vom Modell erfunden
// Sprechender Goch (23.10.2026): { figur: "goch" } wählt die Figur (öffentlich nur Goch); { gesprochen: true } – die Frage
// kam per Spracheingabe – oder { stimme: {erste} } schaltet das schnellere Modell des Sprachmodus ein. Mit „stimme“
// antwortet der Worker als NDJSON: Zeile 1 die Antwort wie oben, Zeile 2 { stimme: {mime, daten, zeichen, ms} } oder
// { stimme: null, grund }; mit { stimme: { teile: true } } je Abschnitt eine Zeile (mitStimme). Vertont wird nur diese eigene
// Antwort; eine freie Vorlese-Route gibt es nicht.
// Strom (20.11.2026): { strom: true } – NDJSON, sobald das Modell anfängt: Zeilen { vorab } mit dem Text bisher und { stimme }
// je fertigem Abschnitt, auch schon vor der Antwortzeile; die Antwortzeile gilt. Siehe neuerStrom und src/strom.js.
// POST /listen?lang=de|en  WAV (16 Bit, mono, höchstens 20 s) → { text, sekunden } – Spracheingabe, src/hoeren.js
// Der Schlüssel zum Sprachmodell und zu Resend liegt nur hier, nie im Seitencode.
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { STUDIO_VERSION, studioKey, studioFassung } from "./studiowissen.js";
import PROFILE from "../profile.md";
import AKTUELL from "../aktuell.md";
import LINKS_MD from "../links.md";
import { handleAdmin } from "./admin.js";
import { raw as githubRaw } from "./github.js";
import { handleContact } from "./contact.js";
import { handleAufbau } from "./aufbau.js";
import { handleLizenz, lizenzAbgleich } from "./lizenz.js";
import { handleNewsletter } from "./newsletter.js";
import { loadSettings, rememberStatus } from "./settings.js";
import { oeffentlicheFigur } from "./figuren.js";
import { stimmeFuerAntwort, stimmeInTeilen, sprechTeile, KI_HINWEIS, GESPROCHEN } from "./stimme.js";
import { teilAntwort, sprecher } from "./strom.js";
import { kostenBuchen, adresseFrei } from "./kosten.js";
import { handleListen } from "./hoeren.js";
import { handleKiosk, kundenSystem, kundenVortrag, stillAntwort, GOCH_AM_GERAET } from "./kiosk.js";
import { laden as seitenLaden, prompt as seitenPrompt, links as seitenLinks, jetzt as seiteJetzt } from "./seitenwissen.js";
// Durable Object des Messegeräts (Gerätebudget, src/kiosk.js) – muss vom Hauptmodul exportiert werden
export { Geraetebudget } from "./kiosk.js";
import { workshopAnfrage } from "./workshop.js";

const perIp = new Map();         // weiche Grenze je Instanz: ip -> [timestamps der Anfragen]
const perIpMessages = new Map(); // je Instanz: ip -> [timestamps versendeter Nachrichten]
let lastUsage = null;            // Verbrauch des letzten Modellaufrufs (Status und Testfrage in der Redaktion)
let msLetzterModellaufruf = null; // Antwortzeit des Modells für die Statistik des Sprachmodus (je Instanz, ungefähr)

// Die Kommentarzeilen am Anfang von profile.md (Änderungshistorie, interne Begründungen) gehören nicht in den Systemprompt.
const ohneKommentarkopf = s => String(s).replace(/^(?:#[^\n]*\n)+\s*/, "");

// „ – Von: Name, Adresse“ in der Zusammenfassung, nur mit dem, was der Besucher genannt hat
const von = (m, label) => { const v = [m.name, m.email].filter(Boolean).join(", "); return v ? ` – ${label}: ${v}` : ""; };
// Satzpunkt nach dem Zitat nur, wenn der Text nicht schon mit einem Satzzeichen endet („…“. vermeiden)
const schluss = (m, label) => { const v = von(m, label); return v ? v + "." : /[.!?…]$/.test(m.text) ? "" : "."; };

const TEXT = {
  de: {
    // Wenn das Modell nicht antworten kann oder soll (Tagesgrenze, Störung, Guthaben): kein Wort davon zum
    // Besucher – Goch leitet in den gewohnten Draht über, der Worker führt ihn ohne Modell zu Ende.
    quiet: "Die Werkzeuge und Workshops finden Sie auf robin.vision. Bei Fragen zum Angebot erreichen Sie das Studio unter robin@robin.vision.",
    // Goch spricht von sich aus an, wenn jemand an den Bildschirm kommt (Blickkontakt) – feste Sätze, kein Modell
    angekommen: ["Willkommen bei robin.vision! Suchen Sie ein Werkzeug für Ihren Büroalltag?",
      "Hallo, ich bin Goch von robin.vision. Wobei kann ich Ihnen helfen?",
      "Schön, dass Sie da sind! Möchten Sie die Werkzeuge oder die Workshops kennenlernen?"],
    zurueck: ["Da sind Sie wieder! Wo waren wir stehen geblieben?", "Schön, Sie wiederzusehen. Haben Sie noch eine Frage?"],
    nachfrage: ["Welchen Arbeitsablauf möchten Sie vereinfachen?", "Fragen Sie mich ruhig etwas – zum Beispiel, was das SmartFormular kann.",
      "Soll ich Ihnen einen Workshop von robin.vision vorstellen?"],
    // Der Draht (Robin, 01.11.2026): Goch richtet aus, was der Besucher sagt – Name und Adresse nur, wenn er sie selbst nennt;
    // wer eine Antwort möchte, schreibt am besten über das Kontaktformular. Seit 07.11.2026 (Robin): Wer ausdrücklich möchte,
    // dass Robin eine Nachricht bekommt, braucht keine weitere Zustimmung – Goch sendet sofort und zeigt, was er ausgerichtet hat.
    sent: e => e ? `Ausgerichtet. Robin kann Ihnen per E-Mail an ${e} antworten.` : "Ausgerichtet. Robin bekommt Ihre Nachricht.",
    sentDirect: m => `Ausgerichtet: „${m.text}“${schluss(m, "Von")} ${m.email ? `Robin kann Ihnen per E-Mail an ${m.email} antworten.` : "Möchten Sie eine Antwort, schreiben Sie Robin am besten über das Kontaktformular auf der Website."}`,
    sentSpoken: "Ich habe Ihre Nachricht an Robin weitergegeben.",
    sentPrefix: "Ausgerichtet",
    summary: m => `Ich richte Robin aus: „${m.text}“${schluss(m, "Von")} ${m.email ? "" : "Möchten Sie eine Antwort, schreiben Sie Robin am besten über das Kontaktformular auf der Website. "}Soll ich das so senden?`,
    marker: "Soll ich das so senden",
    cancelled: "In Ordnung, ich sende nichts. Wenn Sie es anders formulieren möchten, sagen Sie es mir.",
    closing: "Wenn Sie ein Anliegen zu einem Angebot haben, hilft Robin Ihnen weiter. Soll ich ihm etwas ausrichten? Dann schreiben Sie mir, was.",
    closingSent: "Ihre Nachricht ist bei Robin. Für heute habe ich genug erzählt – alles Weitere am besten über das Kontaktformular auf der Website.",
    askWhat: "Was soll ich Robin ausrichten?",
    closingMarker: "Soll ich ihm etwas ausrichten",
    tooMany: "Mehr richte ich heute nicht aus – schreiben Sie Robin bitte direkt.",
    failed: "Das Ausrichten hat nicht geklappt. Schreiben Sie Robin bitte direkt per E-Mail.",
    // Feedback zu den Werkzeugen (Robin, 15.10.2026): ohne Pflicht zu Name und Adresse, ohne Gesprächsverlauf
    feedbackSummary: f => `Ich gebe Robin dieses Feedback weiter: „${f.text}“${f.email ? ` – Von: ${f.name || f.email}, ${f.email}.` : /[.!?…]$/.test(f.text) ? "" : "."} Soll ich das so senden?`,
    feedbackSent: "Weitergegeben, danke. Robin liest jedes Feedback.",
  },
  en: {
    quiet: "You’ll find the tools and workshops on robin.vision. For questions about an offer, email the studio at robin@robin.vision.",
    angekommen: ["Welcome to robin.vision! Are you looking for a tool for your office?",
      "Hello, I’m Goch from robin.vision. How can I help?",
      "Good to see you! Would you like to explore our tools or our workshops?"],
    zurueck: ["There you are again! Where were we?", "Nice to see you again. Anything else you'd like to ask?"],
    nachfrage: ["Which task would you like to simplify?", "Feel free to ask me something – for example, what SmartFormular can do.",
      "Shall I show you a workshop from robin.vision?"],
    sent: e => e ? `Passed on. Robin can reply to you by email at ${e}.` : "Passed on. Robin will get your message.",
    sentDirect: m => `Passed on: “${m.text}”${schluss(m, "From")} ${m.email ? `Robin can reply to you by email at ${m.email}.` : "If you'd like a reply, the contact form on the website is the best way to reach Robin."}`,
    sentSpoken: "I've passed your message on to Robin.",
    sentPrefix: "Passed on",
    summary: m => `I'll pass on to Robin: “${m.text}”${schluss(m, "From")} ${m.email ? "" : "If you'd like a reply, the contact form on the website is the best way to reach Robin. "}Shall I send it like this?`,
    marker: "Shall I send it like this",
    cancelled: "All right, I won't send anything. If you'd like to phrase it differently, tell me.",
    closing: "Robin can help if you have a question about an offer. Shall I pass something on to him? Then tell me what.",
    closingSent: "Your message is with Robin. That's enough from me for today – for anything else, the contact form on the website is the best way.",
    askWhat: "What should I pass on to Robin?",
    closingMarker: "Shall I pass something on to him",
    tooMany: "I won't pass on more than that today – please write to Robin directly.",
    failed: "Passing it on didn't work. Please write to Robin directly by email.",
    feedbackSummary: f => `I'll pass this feedback on to Robin: “${f.text}”${f.email ? ` – From: ${f.name || f.email}, ${f.email}.` : /[.!?…]$/.test(f.text) ? "" : "."} Shall I send it like this?`,
    feedbackSent: "Passed on – thank you. Robin reads all feedback.",
  },
};

// Hinweise des Lizenzdienstes an Robin über den vorhandenen Weg (notifyOnce: Resend an MAIL_TO, je Art einmal in 30 Tagen)
const lizenzDeps = env => ({ melden: (art, betreff, text) => notifyOnce(env, art, betreff, text) });

const worker = {
  // Täglicher Lauf ([triggers] crons in wrangler.toml): Abgleich des Lizenzdienstes – bezahlte Bestellungen ohne Lizenz (src/lizenz.js)
  async scheduled(event, env, ctx) {
    ctx.waitUntil(lizenzAbgleich(env, lizenzDeps(env)).catch(e => console.error("Lizenz-Abgleich", String(e && e.message || e).slice(0, 300))));
  },
  // Vorne: Stimme zur Antwort von /chat (NDJSON), nur wenn die Seite sie verlangt; sonst unverändert durchgereicht.
  // Jede Antwort bekommt HSTS und nosniff (Sicherheitsprüfung 11.11.2026, N1), auch /admin.
  async fetch(request, env, ctx) {
    return mitSicherheitskoepfen(await worker.antwort(request, env, ctx));
  },
  async antwort(request, env, ctx) {
    if (request.method === "POST" && new URL(request.url).pathname === "/chat") {
      let body = null;
      try { body = await request.clone().json(); } catch {}
      // Strom (20.11.2026): nur, wenn die Seite ihn verlangt – ältere Seiten bekommen die Antwort wie bisher
      const strom = body && body.strom === true ? neuerStrom(env, ctx, body) : null;
      const laeuft = worker.handle(request, env, ctx, null, strom);
      if (strom) {
        await Promise.race([laeuft.catch(() => {}), strom.offen]);
        // Antwort ohne Modell (Begrüßung, Draht, Grenzen, Fehler der Anfrage): wie bisher als Ganzes
        if (strom.begonnen) {
          ctx.waitUntil((async () => {
            let response;
            try { response = await laeuft; } catch (e) { console.error("Strom", String(e && e.message || e).slice(0, 300)); response = json({ reply: TEXT[body.lang === "en" ? "en" : "de"].quiet, action: null }, 200, {}); }
            await mitStimme(response, body, env, ctx, { strom });
          })());
          return new Response(strom.readable, { status: 200, headers: { ...strom.cors, "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" } });
        }
      }
      const response = await laeuft;
      return body && body.stimme && response.status === 200 ? mitStimme(response, body, env, ctx) : response;
    }
    return worker.handle(request, env, ctx);
  },

  // intern: Aufruf der Kiosk-Route (src/kiosk.js) mit angemeldetem Gerät – { geraet, figur, kunde, lang }. Dann gelten statt
  // Herkunft, IP- und Tagesgrenze der Website das Gerätebudget; Kundenfiguren antworten mit eigenem Systemprompt, ohne
  // Draht, Links und Newsletter.
  async handle(request, env, ctx, intern = null, strom = null) {
    // Messegerät: eigene Route mit Geräteanmeldung, ruft für das Gespräch wieder handle() auf (intern)
    if (!intern && new URL(request.url).pathname.startsWith("/kiosk/")) return handleKiosk(request, env, ctx, { handle: worker.handle, mitStimme });
    // Aufbau aus dem Werkzeug „Buchungsstapel-Generator“ (englisch „Booking Batch Generator“): offen für jede Herkunft (lokale Datei), eigene Prüfung (src/aufbau.js)
    if (new URL(request.url).pathname === "/aufbau") return handleAufbau(request, env, ctx);
    // Lizenzen der SmartFormular-Werkzeuge ab 1. März 2027: Anmeldung per Code, Status, Kauf, Stripe-Webhook – offen für jede Herkunft (src/lizenz.js)
    if (new URL(request.url).pathname.startsWith("/lizenz/")) return handleLizenz(request, env, ctx, lizenzDeps(env));
    const origin = request.headers.get("Origin") || "";
    const allowed = (env.ALLOWED_ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean);
    const cors = {
      "Access-Control-Allow-Origin": allowed.includes(origin) ? origin : allowed[0] || "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      // Der Browser merkt sich die Vorabfrage (OPTIONS), statt sie vor jeder Frage neu zu stellen (spart einen Umlauf)
      "Access-Control-Max-Age": "86400",
      "Vary": "Origin",
    };
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/") return new Response("Goch", { headers: { "content-type": "text/plain; charset=utf-8" } });
    // Dashboard für Robin (Anmeldung per E-Mail-Code, Inhalte im KV) – eigene Seite, kein CORS.
    if (url.pathname === "/admin" || url.pathname.startsWith("/admin/")) {
      return handleAdmin(request, env, ctx, { parseLinks, files: { aktuell: AKTUELL, links: LINKS_MD, profile: PROFILE },
        profileWords: PROFILE.split(/\s+/).filter(Boolean).length, testGoch, ...lizenzDeps(env) });
    }
    if (request.method !== "POST" || !["/chat", "/contact", "/newsletter", "/listen"].includes(url.pathname)) return json({ error: "Nicht gefunden." }, 404, cors);
    if (!intern && allowed.length && !allowed.includes(origin)) return json({ error: "Herkunft nicht erlaubt." }, 403, cors);
    // Kontaktformular: zweiter Eingang neben Goch, gleiche Zustellung per Resend (src/contact.js)
    if (url.pathname === "/contact") return handleContact(request, env, ctx, cors);
    // Newsletter „Impulse“: Anmeldung mit Double-Opt-In über Brevo (src/newsletter.js)
    if (url.pathname === "/newsletter") return handleNewsletter(request, env, ctx, cors);

    // Betriebseinstellungen aus der Redaktion (an/aus, Anbieter, Modell, Cache, Sprache)
    const settings = await loadSettings(env);
    if (!settings.enabled) return json({ error: "Goch ist zurzeit ausgeschaltet." }, 503, cors);
    // Spracheingabe: WAV → Text (src/hoeren.js); der Text läuft danach als Besuchertext über /chat
    if (url.pathname === "/listen") return handleListen(request, env, ctx, cors, settings);

    // Eingabe
    let body; try { body = await request.json(); } catch { return json({ error: "Ungültige Anfrage." }, 400, cors); }
    const lang = body.lang === "en" ? "en" : "de", t = TEXT[lang];
    // Figur: über diese öffentliche Route nur Figuren aus dem Repository (Goch). Kundenfiguren nie hier, nur am Kiosk.
    if (!intern && !oeffentlicheFigur(body.figur)) return json({ error: "Unbekannte Figur." }, 400, cors);
    const kunde = !!(intern && intern.kunde);
    // Goch beginnt das Gespräch, wenn jemand an den Bildschirm kommt (Blickkontakt der Startseite, Robin, 23.10.2026):
    // fester Satz des Workers, kein Modellaufruf, keine Eingabe des Besuchers – die Stimme vertont also wieder nur Gochs
    // eigenen Text. Zählt wie eine Frage (Grenze je IP und Stunde); an der Grenze schweigt Goch (leere Antwort).
    if (!intern && ["angekommen", "zurueck", "nachfrage"].includes(body.anlass)) {
      const ip = request.headers.get("CF-Connecting-IP") || "0", jetzt = Date.now();
      const hits = (perIp.get(ip) || []).filter(x => jetzt - x < 3600_000);
      if (hits.length >= +(env.MAX_PER_IP_PER_HOUR || 12) || !(await adresseFrei(env, "chat", ip))) return json({ reply: "", action: null }, 200, cors);
      hits.push(jetzt); perIp.set(ip, hits);
      const saetze = t[body.anlass];
      return json({ reply: saetze[Math.floor(Math.random() * saetze.length)], action: null, anlass: body.anlass }, 200, cors);
    }
    // Sprachmodus: schnelleres Modell aus der Redaktion (nur bei Anthropic; andere Anbieter behalten ihr Modell)
    const sprachmodus = body.gesprochen === true || !!body.stimme;
    const modelSettings = sprachmodus && settings.provider === "anthropic" && settings.sprache && settings.sprache.modell
      ? { ...settings, model: settings.sprache.modell } : settings;
    const maxChars = +(env.MAX_INPUT_CHARS || 600), maxTurns = +(env.MAX_TURNS || 10);
    const messages = (Array.isArray(body.messages) ? body.messages : [])
      .filter(m => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
      .slice(-24)
      .map(m => ({ role: m.role, content: m.content.slice(0, maxChars) }));
    if (!messages.length || messages[messages.length - 1].role !== "user") return json({ error: "Keine Frage erhalten." }, 400, cors);

    // Grenzen
    const ip = request.headers.get("CF-Connecting-IP") || "0";
    const now = Date.now(), hour = 3600_000, day = 86400_000;
    if (!intern) { // Messegerät: Gerätebudget statt IP-Grenze (src/kiosk.js)
      const hits = (perIp.get(ip) || []).filter(x => now - x < hour);
      if (hits.length >= +(env.MAX_PER_IP_PER_HOUR || 12) || !(await adresseFrei(env, "chat", ip))) return json({ reply: t.quiet, action: null }, 200, cors);
      hits.push(now); perIp.set(ip, hits);
    }

    // Antwort auf die eigene Rückfrage („Soll ich das so senden?“) versteht der Worker selbst:
    // Ja → senden; Nein → nichts; nennt der Besucher jetzt noch eine Adresse → neue Zusammenfassung. Kein Modellaufruf nötig.
    const previous = messages.length >= 2 ? messages[messages.length - 2] : null;
    const lastText = messages[messages.length - 1].content;
    if (!kunde && previous && previous.role === "assistant" && previous.content.includes(t.marker)) {
      const feedback = fromFeedback(previous.content);
      if (feedback && CONFIRM.test(lastText) && !DECLINE.test(lastText)) return await deliverFeedback(env, feedback, lang, ip, now, day, t, cors);
      const fields = fromSummary(previous.content);
      if (DECLINE.test(lastText)) return json({ reply: t.cancelled, action: null }, 200, cors);
      const extra = fields && !fields.email ? splitVisitorMessage(lastText) : null;
      if (extra) return json({ reply: t.summary({ ...fields, email: extra.email, name: extra.name || fields.name }), action: null }, 200, cors);
      if (fields && CONFIRM.test(lastText)) return await deliver(env, fields, lang, ip, now, day, t, cors);
    }

    // Deckel je Gespräch: nach MAX_TURNS Antworten des Modells übernimmt der Worker und führt nur noch zum Draht –
    // Anliegen, Zusammenfassung – ohne Modell. Das begrenzt die Kosten je Besucher. Schritte, die der Worker selbst
    // beantwortet (Draht, Rückfragen, Begrüßung), kosten nichts und zählen nicht mit. Gezählt wird im Fenster der
    // letzten 24 Nachrichten, das die Seite schickt.
    const modelReplies = messages.filter(x => x.role === "assistant" && !vomWorker(t, x.content)).length;
    const sentBefore = messages.some(x => x.role === "assistant" && (x.content.includes(t.sentPrefix) || x.content.includes(t.feedbackSent)));
    const closingAsked = previous && previous.role === "assistant" && (previous.content.includes(t.closingMarker) || previous.content.includes(t.askWhat));
    if (!kunde && closingAsked) {
      if (DECLINE.test(lastText)) return json({ reply: t.cancelled, action: null }, 200, cors);
      return await drahtDirekt(env, gatherMessage(null, messages), lang, ip, now, day, t, cors);
    }
    // Schon ausgerichtet: kein neues Angebot, nur der Hinweis aufs Kontaktformular
    if (!kunde && modelReplies >= maxTurns) return json({ reply: sentBefore ? t.closingSent : t.closing, action: null }, 200, cors);

    // Tagesgrenze: zählt nur Modellaufrufe (die kosten), nicht die Antworten des Workers selbst. Messegerät: Gerätebudget.
    if (env.USAGE && !intern) {
      const key = "usage:" + new Date().toISOString().slice(0, 10);
      const used = +(await env.USAGE.get(key) || 0), grenze = +(env.MAX_PER_DAY || 60);
      if (used >= grenze) return json({ reply: t.quiet, action: null }, 200, cors);
      // atomar im Durable Object (src/kosten.js); der KV-Zähler bleibt für die Anzeige in der Redaktion
      const gebucht = await kostenBuchen(env, "antworten", 1, grenze, "tag", used);
      if (!gebucht.ok) return json({ reply: t.quiet, action: null }, 200, cors);
      ctx.waitUntil(env.USAGE.put(key, String(gebucht.ohne ? used + 1 : gebucht.stand), { expirationTtl: 35 * 86400 }));
    }

    const content = kunde ? { links: [], linkIds: [] } : await loadContent(env, ctx);
    // Zwei Teile (20.11.2026): vorn alles, was für jede Frage gleich ist – nur das liest der Prompt-Cache wieder –, dahinter, was
    // je Anfrage wechselt (Seite des Besuchers, gesprochen, Stellen zeigen). Vorher stand die Seite mitten im ersten Teil, und
    // jede Unterseite, jeder Wechsel zwischen Text und Stimme schrieb die rund 63.000 Token des Profils neu (Messung 19.11.).
    const system = kunde ? kundenSystem(intern.figur, lang)
      : studioPrompt(content) + (intern ? "\n\n" + GOCH_AM_GERAET : "");
    const zeigen = body.kannZeigen === true && !intern && !kunde;
    // vorgelesen: so formulieren, wie man spricht; im Sprachmodus der Startseite: Stellen der Seite zeigen
    // Messegerät und Workshop (intern) sprechen immer: dort bleibt der Sprechstil im ersten Teil wie bisher
    const gesprochen = body.stimme ? GESPROCHEN[lang] : "";
    const festerTeil = intern && gesprochen ? system + "\n\n" + gesprochen : system;
    const wechselnd = [intern ? "" : seiteJetzt(content.seiten, body.seite).trim(), intern ? "" : gesprochen, zeigen ? ZEIGEN : ""].filter(Boolean).join("\n\n");
    // Workshop-Bühne (src/kiosk.js): Stand des Vortrags als zweiter Systemblock nach dem gecachten; die Fragen der Teilnehmenden
    // nur als Zitat vor ihrer letzten Nachricht. Bei der Überleitung entscheidet das Modell zusätzlich über das Überspringen.
    const vortrag = kunde ? kundenVortrag(intern.figur, body.vortrag) : null;
    // Vor der Umstellung geöffnete Besucherchats können persönliche Antworten enthalten.
    const verlauf = kunde || body.wissen === STUDIO_VERSION ? messages : messages.slice(-1);
    const anModell = vortrag && vortrag.fragen
      ? messages.map((m, i) => i === messages.length - 1 ? { ...m, content: vortrag.fragen + "\n\n" + m.content } : m) : verlauf;
    // Strom: ab hier antwortet das Modell; die Seite bekommt den Text, während es schreibt (neuerStrom)
    const imStrom = !!(strom && !intern && !kunde && settings.provider === "anthropic");
    if (imStrom) strom.beginnen(cors, settings, lang);
    let text;
    try {
      text = await complete(env, [festerTeil, [wechselnd, vortrag && vortrag.system].filter(Boolean).join("\n\n")], anModell, content.linkIds, modelSettings,
        vortrag ? { buehne: true, weiter: vortrag.weiter } : {}, imStrom ? roh => strom.beimText(roh) : null);
    } catch (e) {
      const detail = String(e && e.message || e).slice(0, 300);
      console.error("Modellfehler", detail);
      // Guthaben aufgebraucht: Robin einmal benachrichtigen (Merker in KV), nicht bei jedem Aufruf.
      if (/credit balance|insufficient credit|billing/i.test(detail)) ctx.waitUntil(notifyOnce(env, "credit",
        "Goch: Guthaben bei Anthropic aufgebraucht",
        "Die Anthropic-API meldet: " + detail + "\n\nGoch nennt bis auf Weiteres die Studioadresse und verweist auf Werkzeuge und Workshops. Guthaben aufladen unter console.anthropic.com → Billing. Diese Nachricht kommt erst wieder, wenn danach eine Antwort gelungen ist und das Guthaben erneut ausgeht."));
      // Kundenfigur: fester Satz; im Workshop mit fehler: true, ohne Stimme (mitStimme)
      return json(kunde ? stillAntwort(intern.figur, lang, "still") : { reply: t.quiet, action: null }, 200, cors);
    }
    if (env.USAGE) ctx.waitUntil(env.USAGE.delete("alert:credit").catch(() => {})); // Antwort gelungen: Merker zurücksetzen
    ctx.waitUntil(rememberStatus(env, lastUsage, settings.provider));
    msLetzterModellaufruf = lastUsage && lastUsage.ms || null;
    const out = parse(text, content.linkIds);
    // Workshop-Bühne: leere Antwort (Ablehnung, „“) wie ein Fehler – sonst stünde ein leerer Zug im Verlauf der Bühne
    if (vortrag && !out.reply.trim()) return json(stillAntwort(intern.figur, lang, "still"), 200, cors);
    // Kundenfigur am Messegerät: nur Text, höchstens „contact“; kein Draht, keine Links, keine Rückkopplung in Gochs Profil.
    if (kunde) return json({ reply: out.reply, action: out.action === "contact" ? "contact" : null, link: null, link2: null,
      ...(vortrag && vortrag.weiter ? { weiter: out.weiter || "naechster" } : {}) }, 200, cors);
    // Goch am Messegerät: keine Links und keine Anmeldung zum Newsletter (kein Feld am Gerät)
    if (!zeigen) out.zeigen = null;
    if (intern) { out.link = null; out.link2 = null; if (out.action === "newsletter") out.action = null; }
    // Rückkopplung: Fragen, die Goch nicht beantworten konnte, ohne Personenbezug 30 Tage zählen,
    // damit Robin bei der Durchsicht sieht, was Besucher wirklich wissen wollten (Briefing Abschnitt 11).
    // Nicht bei Nachricht oder Feedback: „I'll pass that on to Robin“ ist dort eine Zusage, keine Wissenslücke – und der
    // Text enthielte oft den Namen des Besuchers (Fehlalarm 02.11.2026).
    if (env.USAGE && out.action !== "message" && out.action !== "feedback" && UNKNOWN.test(out.reply)) ctx.waitUntil(rememberUnanswered(env, lastText, lang));
    // Link: das Modell nennt nur eine Kennung, die Adresse kommt aus links.md. Jeder Link einmal je Gespräch –
    // die Seite hängt „(Link: Text)“ an den Verlauf, daran erkennt der Worker, was schon angeboten wurde.
    if (!intern) out.link = resolveLink(out.link, lang, messages, content.links);
    // Zweiter Link nur zusammen mit einem ersten und nicht derselbe (Antwort auf „Was gibt's Neues?“)
    out.link2 = out.link && out.link2 ? resolveLink(out.link2, lang, messages, content.links) : null;
    if (out.link2 && out.link2.url === out.link.url) out.link2 = null;

    // Der Draht: Nachricht an Robin. Das Protokoll gehört dem Worker, nicht dem Modell: Felder notfalls aus dem Verlauf
    // ergänzen und sofort senden – der ausdrückliche Wunsch des Besuchers ist die Zustimmung (Robin, 07.11.2026).
    if (out.action === "message") return await drahtDirekt(env, gatherMessage(out.message, messages), lang, ip, now, day, t, cors);
    // Feedback zu den Werkzeugen: Zusammenfassung schreibt der Worker, gesendet wird erst nach Ja (siehe oben)
    if (out.action === "feedback") {
      const f = gatherFeedback(out.message);
      return json(f ? { reply: t.feedbackSummary(f), action: null } : { ...out, action: null }, 200, cors);
    }
    delete out.message;
    return json(out, 200, cors);
  },
};

export default worker;

// Sicherheitsköpfe für alle Antworten des Workers; offene Verbindungen (WebSocket, Status 101) bleiben unverändert.
function mitSicherheitskoepfen(response) {
  if (!response || response.status === 101 || response.webSocket) return response;
  const headers = new Headers(response.headers);
  headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  headers.set("X-Content-Type-Options", "nosniff");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

// Benannter Eingang für die Service Binding des Memberbereichs (src/workshop.js); keine Route, von außen nicht erreichbar.
export const Workshop = { fetch: (request, env, ctx) => workshopAnfrage(request, env, ctx, { handle: worker.handle, mitStimme }) };

// Antwort von /chat um die Stimme ergänzen: Zeile 1 sofort (die Seite zeigt den Text), Zeile 2 mit dem MP3, sobald es
// da ist. Verlangt die Seite { stimme: { teile: true } } (Robin, 06.11.2026), folgt je Abschnitt eine Zeile (stimmeInTeilen),
// und Zeile 1 wartet auf den ersten Abschnitt, höchstens TEXT_SPAETESTENS_MS: Text und Stimme beginnen zusammen.
// Bei der ersten gesprochenen Antwort einer Sitzung stellt der Worker den KI-Hinweis voran (Art. 50 KI-VO) –
// im Text und in der Stimme gleich. Kein Fehler erreicht den Besucher: ohne Stimme nur { stimme: null, grund }, nie ein
// Fehlertext des Anbieters; die Seite zeigt den Text und den allgemeinen Hinweis, dass es gerade nur im Chat geht.
const TEXT_SPAETESTENS_MS = 2000;
// Stimme, Stimmcharakter und Seed der Figur: Goch aus figur.json (warm, weich), Kundenfiguren mit ihrer eigenen Stimme aus der
// Redaktion und den Ausgangswerten
function stimmAngaben(settings, body, optionen = {}) {
  const figur = oeffentlicheFigur(body.figur) || oeffentlicheFigur();
  const eigen = optionen.voiceId !== undefined;
  return {
    voiceId: eigen ? optionen.voiceId : (settings.sprache && settings.sprache.voiceId) || (figur.stimme && figur.stimme.voiceId) || "",
    einstellungen: eigen ? undefined : figur.stimme && figur.stimme.einstellungen,
    seed: eigen ? undefined : figur.stimme && figur.stimme.seed, // gleichbleibender Klang
  };
}
// Gesprochen wird bei Draht und Feedback nur ein neutraler Satz (siehe mitStimme)
const istDrahtText = (reply, t, lang) => reply.startsWith(t.sentPrefix + ":") || reply.includes(t.marker) || reply.includes("@")
  || reply.startsWith(lang === "en" ? "I'll pass this feedback on to Robin" : "Ich gebe Robin dieses Feedback weiter");

// Strom der Website (20.11.2026, Robin: „so schnell wie möglich“): Antwort von /chat als NDJSON, sobald das Modell anfängt.
// Zeilen: { vorab: "bisheriger Text" } während das Modell schreibt (nur ganze Wörter), { stimme: … } je fertigem Abschnitt –
// auch schon vor der Antwortzeile, der KI-Hinweis sogar vor dem ersten Wort –, dann die Antwort wie bisher (reply, action,
// link, …; sie gilt, die Seite ersetzt damit den Vorabtext) und danach die übrigen Abschnitte der Stimme. Vorab gezeigt und
// vertont wird nur, wenn action schon feststeht und der Worker den Text nicht ersetzt (Draht, Feedback); ein Abschnitt mit
// einer Adresse oder der Rückfrage des Drahts beendet das Vorab-Vertonen. Ohne Modellaufruf bleibt alles wie bisher.
function neuerStrom(env, ctx, body) {
  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter(), enc = new TextEncoder(), beginn = Date.now();
  const lang = body.lang === "en" ? "en" : "de", wunsch = body.stimme, t = TEXT[lang];
  let offenSetzen, zuletzt = "", gestoppt = false, msText = null;
  const s = {
    readable, offen: new Promise(r => { offenSetzen = r; }), begonnen: false, cors: {}, sp: null, vertont: [],
    abgebrochen: false,
    zeile(obj) { return writer.write(enc.encode(JSON.stringify(obj) + "\n")).catch(e => { s.abgebrochen = true; throw e || new Error("abgebrochen"); }); },
    schliessen() { return writer.close().catch(() => {}); },
    get msText() { return msText; },
    kiVorne: !!(wunsch && wunsch.erste === true),
    beginnen(cors, settings) {
      s.begonnen = true; s.cors = cors;
      if (wunsch) {
        const angaben = stimmAngaben(settings, body);
        s.sp = sprecher(env, ctx, { sprache: settings.sprache, lang, ...angaben, beginn }, async zeile => {
          if (zeile.grund === "grenze") ctx.waitUntil(grenzMail(env));
          await s.zeile(zeile);
        });
        // KI-Hinweis (Art. 50 KI-VO) vorn, gemerkt: klingt schon, während das Modell noch denkt
        if (s.kiVorne) s.sp.teil(KI_HINWEIS[lang], { fest: true });
      }
      offenSetzen();
    },
    beimText(roh) {
      const a = teilAntwort(roh);
      if (a.falsch || a.action === undefined || a.reply === null || a.action === "message" || a.action === "feedback" || s.abgebrochen) return;
      // halbe Wörter und ein halb geschriebenes Tag am Ende warten, bis sie fertig sind (ohneSteuerangaben mit offen)
      const text = tidy(a.fertig ? a.reply : ohneSteuerangaben(a.reply.replace(/\S*$/, ""), { offen: true }));
      if (!text || text === zuletzt) return;
      zuletzt = text;
      if (msText === null) msText = Date.now() - beginn;
      s.zeile({ vorab: (s.kiVorne ? KI_HINWEIS[lang] + " " : "") + text }).catch(() => {});
      if (!s.sp || gestoppt) return;
      const teile = sprechTeile(text), fertig = a.fertig ? teile.length : teile.length - 1;
      for (let i = s.vertont.length; i < fertig; i++) {
        if (teile[i].includes("@") || teile[i].includes(t.marker)) { gestoppt = true; return; }
        s.vertont.push(teile[i]); s.sp.teil(teile[i]);
      }
    },
  };
  return s;
}
const grenzMail = env => notifyOnce(env, "stimme-grenze-" + new Date().toISOString().slice(0, 7),
  "Goch: Monatsgrenze für die Stimme erreicht",
  "Die Grenze für vertonte Zeichen in diesem Monat ist erreicht. Goch antwortet bis zum Monatsende nur noch als Text; Besucher sehen nur den allgemeinen Hinweis, dass ein Gespräch gerade nur im Chat möglich ist. Grenze ändern: Redaktion → Goch – Stimme und Spracheingabe.");

// Antwortzeile und restliche Stimme in einen offenen Strom schreiben (mitStimme mit optionen.strom)
async function stromZuEnde(strom, out, body) {
  const lang = body.lang === "en" ? "en" : "de", t = TEXT[lang];
  msLetzterModellaufruf = null; // im Strom misst der Sprecher selbst
  try {
    const sprechen = !!(strom.sp && out && typeof out.reply === "string" && out.reply.trim() && out.fehler !== true);
    if (out && typeof out.reply === "string" && out.reply.trim() && body.stimme) {
      if (strom.kiVorne) out.reply = KI_HINWEIS[lang] + " " + out.reply;
      out.ki = true;
    }
    await strom.zeile(out);
    if (sprechen) {
      const reply = strom.kiVorne ? out.reply.slice(KI_HINWEIS[lang].length + 1) : out.reply;
      if (istDrahtText(reply, t, lang)) {
        // neutraler Satz statt der Angaben – nur, wenn nicht schon Sätze der Antwort klingen
        if (!strom.vertont.length) strom.sp.teil(reply.startsWith(t.sentPrefix + ":") ? t.sentSpoken
          : lang === "en" ? "I've noted your message and your details – shall I send it like this?" : "Ich habe Ihre Nachricht und Ihre Angaben notiert – soll ich das so senden?");
      } else {
        // was vorab vertont wurde, zählt; ab der ersten Abweichung (selten, z. B. gekürzt) die Abschnitte der fertigen Antwort
        const teile = sprechTeile(reply);
        let i = 0;
        while (i < strom.vertont.length && i < teile.length && strom.vertont[i] === teile[i]) i++;
        for (; i < teile.length; i++) strom.sp.teil(teile[i]);
      }
    }
    if (strom.sp) await strom.sp.ende({ msText: strom.msText });
  } catch (e) {
    if (e && !strom.abgebrochen) console.error("Strom (Antwort)", String(e.message || e).slice(0, 300));
    if (strom.sp) await strom.sp.ende({ msText: strom.msText }).catch(() => {});
  } finally { await strom.schliessen(); }
}

async function mitStimme(response, body, env, ctx, optionen = {}) {
  let out;
  if (optionen.strom) {
    try { out = await response.json(); } catch { out = { reply: TEXT[body.lang === "en" ? "en" : "de"].quiet, action: null }; }
    return stromZuEnde(optionen.strom, out, body);
  }
  try { out = await response.json(); } catch { return response; }
  // ohne Stimme: leere Antwort, oder fehler: true (Kundenfigur im Workshop ohne Modellantwort – die Bühne zeigt ihre eigene Zeile)
  if (!out || typeof out.reply !== "string" || !out.reply.trim() || out.fehler === true) return new Response(JSON.stringify(out), response);
  const lang = body.lang === "en" ? "en" : "de", wunsch = body.stimme, t = TEXT[lang];
  // Draht und Feedback: Der Text zeigt die Zusammenfassung mit Name, Adresse und Nachricht; gesprochen wird nur ein neutraler
  // Satz – ElevenLabs erhält nie die Eingaben des Besuchers (Datenschutzabsatz „Sprechen mit Goch“).
  const gesendet = out.reply.startsWith(t.sentPrefix + ":");
  const istDraht = gesendet || out.reply.includes(t.marker) || out.reply.includes("@") || out.reply.startsWith(lang === "en" ? "I'll pass this feedback on to Robin" : "Ich gebe Robin dieses Feedback weiter");
  let gesprochen = gesendet ? t.sentSpoken : istDraht ? (lang === "en" ? "I've noted your message and your details – shall I send it like this?" : "Ich habe Ihre Nachricht und Ihre Angaben notiert – soll ich das so senden?") : out.reply;
  if (wunsch && wunsch.erste === true) { out.reply = KI_HINWEIS[lang] + " " + out.reply; gesprochen = KI_HINWEIS[lang] + " " + gesprochen; }
  out.ki = true; // die Seite zeigt den Hinweis „KI · künstliche Stimme“ dauerhaft an
  const msModell = msLetzterModellaufruf; msLetzterModellaufruf = null;
  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter(), enc = new TextEncoder();
  const headers = new Headers(response.headers);
  headers.set("content-type", "application/x-ndjson; charset=utf-8");
  headers.set("cache-control", "no-store");
  const inTeilen = !!wunsch && wunsch.teile === true;
  let textDa = false;
  const textZeigen = () => { if (textDa) return undefined; textDa = true; return writer.write(enc.encode(JSON.stringify(out) + "\n")); };
  const spaetestens = inTeilen ? setTimeout(() => { Promise.resolve(textZeigen()).catch(() => {}); }, TEXT_SPAETESTENS_MS) : 0;
  ctx.waitUntil((async () => {
    try {
      if (!inTeilen) await textZeigen();
      const settings = await loadSettings(env);
      const figur = oeffentlicheFigur(body.figur) || oeffentlicheFigur();
      const voiceId = optionen.voiceId !== undefined ? optionen.voiceId // Kundenfigur: ihre eigene Stimme aus der Redaktion
        : (settings.sprache && settings.sprache.voiceId) || (figur.stimme && figur.stimme.voiceId) || "";
      // Stimmcharakter: Goch aus figur.json (warm, weich), Kundenfiguren mit den Ausgangswerten
      const einstellungen = optionen.voiceId !== undefined ? undefined : figur.stimme && figur.stimme.einstellungen;
      const seed = optionen.voiceId !== undefined ? undefined : figur.stimme && figur.stimme.seed; // gleichbleibender Klang
      const schreiben = async zeile => {
        clearTimeout(spaetestens);
        await textZeigen();
        // Mail nur an der echten Monatsgrenze; „grenze_termin“ (Budget je Termin) bleibt still
        if (zeile.grund === "grenze") ctx.waitUntil(notifyOnce(env, "stimme-grenze-" + new Date().toISOString().slice(0, 7),
          "Goch: Monatsgrenze für die Stimme erreicht",
          "Die Grenze für vertonte Zeichen in diesem Monat ist erreicht. Goch antwortet bis zum Monatsende nur noch als Text; Besucher sehen nur den allgemeinen Hinweis, dass ein Gespräch gerade nur im Chat möglich ist. Grenze ändern: Redaktion → Goch – Stimme und Spracheingabe."));
        await writer.write(enc.encode(JSON.stringify(zeile) + "\n"));
      };
      const angaben = { sprache: settings.sprache, voiceId, lang, msModell, einstellungen, seed, budget: optionen.budget };
      if (inTeilen) await stimmeInTeilen(env, ctx, gesprochen, { ...angaben, fest: [KI_HINWEIS[lang]] }, schreiben);
      else await schreiben(await stimmeFuerAntwort(env, ctx, gesprochen, angaben));
    } catch (e) {
      if (e) console.error("Stimme (Antwort)", String(e.message || e).slice(0, 300)); // ohne Fehler: Besucher hat abgebrochen
      clearTimeout(spaetestens);
      try { await textZeigen(); await writer.write(enc.encode(JSON.stringify({ stimme: null, grund: "fehler" }) + "\n")); } catch {}
    } finally { try { await writer.close(); } catch {} }
  })());
  return new Response(readable, { status: 200, headers });
}

const UNKNOWN = /das weiß ich nicht|weiß ich (leider )?nicht|kann (dir|ihnen) nur robin sagen|i don't know|only robin can (tell|say|answer)|pass (that|this|it) (on )?to robin|(ask|check with) robin (for you|about that)/i;

// Frage ohne Personenbezug zählen: E-Mail-Adressen und lange Zahlen entfernt, auf 160 Zeichen gekürzt,
// Schlüssel aus der normalisierten Frage; Eintrag verfällt nach 30 Tagen ohne Wiederholung.
async function rememberUnanswered(env, question, lang) {
  const clean = String(question).replace(EMAIL_ANY, "[e-mail]").replace(/\+?\d[\d\s\/-]{6,}\d/g, "[nummer]").replace(/\s+/g, " ").trim().slice(0, 160);
  if (clean.length < 3) return;
  const key = "unanswered:" + clean.toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, "").trim().slice(0, 120);
  let entry = null;
  try { entry = JSON.parse(await env.USAGE.get(key)); } catch {}
  const today = new Date().toISOString().slice(0, 10);
  entry = entry && typeof entry === "object" ? entry : { q: clean, lang, n: 0, first: today };
  entry.n += 1; entry.last = today;
  await env.USAGE.put(key, JSON.stringify(entry), { expirationTtl: 30 * 86400 });
}

// Einmalige Benachrichtigung an Robin über Resend; der Merker in KV verhindert Wiederholungen.
async function notifyOnce(env, kind, subject, text) {
  if (!env.USAGE || !env.RESEND_API_KEY || !env.MAIL_TO) return;
  const key = "alert:" + kind;
  if (await env.USAGE.get(key)) return;
  await env.USAGE.put(key, new Date().toISOString(), { expirationTtl: 30 * 86400 });
  await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "content-type": "application/json", "authorization": "Bearer " + env.RESEND_API_KEY },
    body: JSON.stringify({ from: env.MAIL_FROM || "Goch <onboarding@resend.dev>", to: [env.MAIL_TO], subject, text }),
  }).catch(() => {});
}

// Der Verlauf kommt vom Browser – wer die Rückfrage fälscht, landet hier ohne Modellaufruf. Darum neben der Grenze
// je Adresse (nur je Instanz) eine Tagesgrenze über alle Besucher im KV, wie beim Kontaktformular.
async function deliver(env, m, lang, ip, now, day, t, cors) {
  const sentToday = (perIpMessages.get(ip) || []).filter(x => now - x < day);
  // Messegerät („kiosk:…“): viele Besucher hinter einer Kennung – nur die Tagesgrenze insgesamt gilt
  if (!String(ip).startsWith("kiosk:") && sentToday.length >= +(env.MAX_MESSAGES_PER_IP_PER_DAY || 3)) return json({ reply: t.tooMany, action: "contact" }, 200, cors);
  const dayKey = "draht:" + new Date(now).toISOString().slice(0, 10);
  const used = env.USAGE ? +(await env.USAGE.get(dayKey) || 0) : 0;
  if (used >= +(env.MAX_DRAHT_PER_DAY || 20)) return json({ reply: t.tooMany, action: "contact" }, 200, cors);
  const result = await sendMail(env, m, lang);
  if (!result.ok) {
    console.error("Resend-Fehler", result.status, result.detail);
    return json({ reply: t.failed, action: "contact", sent: false }, 200, cors);
  }
  sentToday.push(now); perIpMessages.set(ip, sentToday);
  if (env.USAGE) await env.USAGE.put(dayKey, String(used + 1), { expirationTtl: 35 * 86400 }).catch(() => {});
  return json({ reply: t.sent(m.email), action: "message", sent: true }, 200, cors);
}

// Feedback zu den Werkzeugen: kurz, ohne Steuerzeichen; Name und Adresse nur, wenn der Besucher sie selbst genannt hat.
function gatherFeedback(m) {
  if (!m || typeof m !== "object") return null;
  const text = String(m.text || "").replace(/[\p{C}]/gu, " ").replace(/[„“”"]/g, "'").replace(/\s+/g, " ").trim().slice(0, 600);
  if (text.length < 3) return null;
  const email = EMAIL.test(String(m.email || "").trim()) ? String(m.email).trim() : "";
  const name = email ? String(m.name || "").replace(/[\p{C},]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 80) : "";
  return { text, name, email };
}
function fromFeedback(text) {
  const m = String(text).match(/^(?:Ich gebe Robin dieses Feedback weiter: „|I'll pass this feedback on to Robin: “)([\s\S]*?)[“”](?: – (?:Von|From): (.*?), (\S+@\S+?)\.)?\.? (?:Soll ich|Shall I)/);
  if (!m || !m[1].trim()) return null;
  return { text: m[1].trim().slice(0, 600), name: (m[2] || "").trim(), email: m[3] && EMAIL.test(m[3]) ? m[3] : "" };
}
// Feedback zustellen: gleiche Grenzen wie der Draht (je Adresse und Tag, insgesamt je Tag), ohne Gesprächsverlauf.
async function deliverFeedback(env, f, lang, ip, now, day, t, cors) {
  const sentToday = (perIpMessages.get(ip) || []).filter(x => now - x < day);
  // Messegerät („kiosk:…“): viele Besucher hinter einer Kennung – nur die Tagesgrenze insgesamt gilt
  if (!String(ip).startsWith("kiosk:") && sentToday.length >= +(env.MAX_MESSAGES_PER_IP_PER_DAY || 3)) return json({ reply: t.tooMany, action: "contact" }, 200, cors);
  const dayKey = "draht:" + new Date(now).toISOString().slice(0, 10);
  const used = env.USAGE ? +(await env.USAGE.get(dayKey) || 0) : 0;
  if (used >= +(env.MAX_DRAHT_PER_DAY || 20)) return json({ reply: t.tooMany, action: "contact" }, 200, cors);
  if (!env.RESEND_API_KEY || !env.MAIL_TO) return json({ reply: t.failed, action: "contact", sent: false }, 200, cors);
  const when = new Date(now).toLocaleString("de-DE", { timeZone: "Europe/Berlin" });
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "content-type": "application/json", "authorization": "Bearer " + env.RESEND_API_KEY },
    body: JSON.stringify({
      from: env.MAIL_FROM || "Goch <onboarding@resend.dev>", to: [env.MAIL_TO], ...(f.email ? { reply_to: f.email } : {}),
      subject: "Goch: Feedback zu den Werkzeugen",
      text: [`Feedback über Goch (${lang === "en" ? "Englisch" : "Deutsch"}, ${when} Uhr):`, "", f.text, "",
        f.email ? `Von: ${f.name || "–"} <${f.email}> („Antworten“ geht an ihn)` : "Ohne Namen und Adresse.", "",
        "Ohne Gesprächsverlauf; der Besucher hat genau diesen Text bestätigt."].join("\n"),
    }),
  }).catch(() => null);
  if (!r || !r.ok) { console.error("Resend-Fehler (Feedback)", r && r.status); return json({ reply: t.failed, action: "contact", sent: false }, 200, cors); }
  sentToday.push(now); perIpMessages.set(ip, sentToday);
  if (env.USAGE) await env.USAGE.put(dayKey, String(used + 1), { expirationTtl: 35 * 86400 }).catch(() => {});
  return json({ reply: t.feedbackSent, action: null, sent: true }, 200, cors);
}

// Die Felder aus der eigenen Zusammenfassung lesen – zuverlässiger als jede Modellausgabe.
function fromSummary(text) {
  const m = String(text).match(/^(?:Ich richte Robin aus|I'll pass on to Robin): [„“]([\s\S]*?)[“”](?: – (?:Von|From): (.*?))?\.? (?:Möchten Sie|If you'd like|Soll ich|Shall I)/);
  if (!m || m[1].trim().length < 3) return null;
  const v = (m[2] || "").trim(), hit = v.match(EMAIL_ANY), email = hit && EMAIL.test(hit[0]) ? hit[0] : "";
  const name = (email ? v.replace(hit[0], "") : v).replace(/[,\s]+$/, "").trim();
  return { text: m[1].trim(), name, email };
}
// Antworten, die der Worker selbst schreibt (ohne Modell) – sie zählen nicht für den Deckel je Gespräch
const vomWorker = (t, c) => c.includes(t.marker) || [t.askWhat, t.cancelled, t.closing, t.closingSent, t.tooMany, t.failed,
  t.feedbackSent, t.quiet, t.sentPrefix, ...t.angekommen, ...t.zurueck, ...t.nachfrage].some(x => c.includes(x));

const FORMAT = `# Antwortformat

Antworte ausschließlich als JSON-Objekt ohne Markdown: {"reply": "…", "action": null}
"action" ist null oder eines von:
- "calendar": der Besucher möchte ein Gespräch oder einen Termin.
- "contact": der Besucher fragt nach Kontaktdaten.
- "message": der Besucher möchte Robin etwas ausrichten (oder hat Ja gesagt, als du angeboten hast, Robin zu fragen)
  und du weißt, was. Nur bei ausdrücklichem Wunsch („richten Sie Robin aus …“, „sagen Sie ihm …“, Ja auf dein Angebot) –
  eine Frage allein ist kein Auftrag. Dann zusätzlich:
  "message": {"name": "", "email": "", "text": "…"} – "text" die Frage oder das Anliegen in seinen Worten. Name und
  E-Mail-Adresse nur, wenn er sie selbst genannt hat, wörtlich; sonst leer lassen. Du fragst nicht danach.
  Nie Platzhalter wie "?" oder "unbekannt" eintragen. Ist unklar, was er ausrichten möchte: kein "message", sondern
  in "reply" einmal danach fragen.
  Der Worker sendet dann sofort und schreibt die Bestätigung „Ausgerichtet …“ – du schreibst sie nie selbst.
- "newsletter": du bietest die Anmeldung zum Newsletter an, und der Besucher möchte sie (oder fragt, wie er von neuen
  Werkzeugen und Impulsen erfährt). Die Seite zeigt dann unter deiner Antwort ein Feld für die E-Mail-Adresse. Du fragst
  nie im Gespräch nach der Adresse für den Newsletter und sagst nie, jemand sei angemeldet.
- "feedback": der Besucher gibt Feedback zu Robins Werkzeugen (zum Beispiel zu SmartFormular Buchungsstapel-Generator). Dann zusätzlich
  "message": {"name": "", "email": "", "text": "…"} – "text" das Feedback in seinen Worten, ohne Beträge, Kontonummern
  oder Namen aus seinen Unterlagen. Name und E-Mail-Adresse nur, wenn er sie selbst genannt hat, sonst leer lassen.
  Zusammenfassung und Rückfrage schreibt der Worker.
"link" ist null oder eine Kennung aus „Links, die du anbieten darfst“ (falls vorhanden).
"link2" ist null – außer bei „Was gibt's Neues?“: dann die zweite Kennung (siehe Profil).
"reply" ist immer dein Text an den Besucher, in dessen Sprache.`;

// Stellen der Startseite, zu denen Goch führen darf (Robin, 23.10.2026: Goch zeigt, während er spricht). Die Seite kennt
// dieselben Kennungen (goch.js, ZIELE); alles andere wird verworfen.
export const ZIELE = ["werkzeuge", "workshops", "ueber-mich", "blog", "newsletter", "nachricht", "grundsaetze"];
// Nur wenn die Seite meldet, dass sie dorthin führen kann (kannZeigen, Sprachmodus der Startseite) – sonst bleibt alles wie vorher.
const ZEIGEN = `# Seite zeigen

Zusätzliches Feld "zeigen": null oder eine Stelle dieser Seite, zu der die Seite den Besucher führt, während du sprichst –
wenn er etwas sehen möchte („Zeig mir …“, „Wo finde ich …“) oder es deine Antwort klar unterstützt: "werkzeuge" (Werkzeuge
im Überblick), "workshops", "ueber-mich" (über Robin), "blog" (Impulse), "newsletter", "nachricht" (Robin schreiben),
"grundsaetze" (Robins Grundsätze). Dann sag in "reply" kurz, was dort zu sehen ist. Sonst null.`;

const CONFIRM = /^\s*(ja|yes|yep|jo|jap|ok|okay|sure|passt|stimmt|genau|richtig|sende|senden|schick|send|go ahead|do it|absenden)\b/i;
const DECLINE = /^\s*(nein|no|nope|lieber nicht|doch nicht|abbrechen|cancel|stop)\b|\b(nicht|don't|do not|not)\s+(senden|schicken|abschicken|send)\b/i;
const EMAIL_ANY = /[^\s@<>,;:"']+@[^\s@<>,;:"']+\.[^\s@<>,;:"']{2,}/;

// Felder für den Draht sammeln: Name, E-Mail-Adresse, Anliegen. Was das Modell liefert, gilt, wenn es brauchbar ist;
// sonst kommt es aus dem Verlauf – Adresse und Name aus der letzten Besuchernachricht mit Adresse (dort oft auch das
// Anliegen: „Max, max@example.com, bitte ruf mich an“), das Anliegen sonst aus der letzten Nachricht ohne Adresse.
// Liefert die Felder auch unvollständig; was fehlt, entscheidet über die nächste Rückfrage.
function gatherMessage(m, messages) {
  const out = { name: "", email: "", text: "" };
  if (m && typeof m === "object") {
    out.name = String(m.name || "").trim().slice(0, 80);
    out.email = String(m.email || "").trim().slice(0, 254);
    out.text = String(m.text || "").replace(/[',"\s]+$/, "").trim().slice(0, 2000);
  }
  const users = messages.filter(x => x.role === "user").map(x => x.content);
  let split = null, at = -1;
  for (let i = users.length - 1; i >= 0 && !split; i--) { split = splitVisitorMessage(users[i]); if (split) at = i; }
  if (!EMAIL.test(out.email)) out.email = split ? split.email : "";
  if (out.name.length < 2 || /[?]/.test(out.name)) {
    out.name = split && split.name ? split.name : "";
    // Sonst ein Name allein in einer eigenen Nachricht: zuerst danach (Antwort auf die Rückfrage), dann direkt davor
    const near = at < 0 ? [] : [...users.slice(at + 1).reverse(), ...(at > 0 ? [users[at - 1]] : [])];
    for (const u of near) {
      if (out.name) break;
      const c = u.trim().replace(/[.!]+$/, "");
      out.name = nameFrom(c) || (looksLikeName(c) ? c : "");
    }
  }
  if (!out.text || out.text.length < 3 || /[?]{2,}|\bunbekannt\b/i.test(out.text)) {
    out.text = split && split.text.length >= 3 ? split.text : "";
    if (!out.text) {
      // Das Anliegen ist die letzte Besuchernachricht ohne Adresse, die keine Bestätigung ist –
      // ohne die Einleitung „Ich möchte Robin etwas ausrichten:“.
      const candidates = users.filter(u => !CONFIRM.test(u) && !DECLINE.test(u) && !EMAIL_ANY.test(u) && u.trim().length >= 3)
        .map(u => u.replace(/^\s*(ich möchte|ich will|ich würde gern|i('d| would) like to|i want to)\s+(robin|ihm|him)?\s*(etwas|something)?\s*(ausrichten|mitteilen|sagen|leave a message|tell)\s*[:,.-]?\s*/i, "").trim())
        .filter(u => u.length >= 3 && !(out.name && u.replace(/[.!]+$/, "") === out.name));
      out.text = (candidates[candidates.length - 1] || "").slice(0, 2000);
    }
  }
  return out;
}
// Nächste Antwort im Draht: Zusammenfassung, sobald ein Anliegen da ist – Name und Adresse nur, wenn der Besucher
// sie genannt hat (Robin, 01.11.2026). Anführungszeichen im Text werden einfach, damit die Zusammenfassung lesbar bleibt.
function drahtFelder(m) {
  const text = m.text.replace(/[\p{C}]/gu, " ").replace(/[„“”"]/g, "'").replace(/\s+/g, " ").trim();
  if (text.length < 3) return null;
  const email = EMAIL.test(m.email) ? m.email : "";
  const name = m.name.length >= 2 && !/[?,]/.test(m.name) ? m.name.replace(/[\p{C}]/gu, " ").trim() : "";
  return { text, name, email };
}
function nextDrahtReply(t, m) {
  const f = drahtFelder(m);
  return f ? t.summary(f) : t.askWhat;
}
// Ausdrücklicher Wunsch, Robin etwas auszurichten: ohne Rückfrage senden; ohne Anliegen einmal danach fragen.
async function drahtDirekt(env, m, lang, ip, now, day, t, cors) {
  const f = drahtFelder(m);
  if (!f) return json({ reply: t.askWhat, action: null }, 200, cors);
  const r = await deliver(env, f, lang, ip, now, day, t, cors);
  const out = await r.json();
  if (out.sent === true) out.reply = t.sentDirect(f);
  return json(out, 200, cors);
}

const GREETING = /^(hallo|hi|hey|moin|servus|grüß gott|guten (tag|morgen|abend)|liebe[rs]?|hello|dear|good (morning|afternoon|evening))\b/i;
const NOT_A_NAME = /^(bitte|danke|gern|gerne|ja|nein|ok|okay|test|termin|frage|rückruf|anruf|please|thanks|thank you|yes|no)\b/i;
const STRONG_INTRO = /(?:^|\b)(ich heiße|mein name ist|my name is|name)\s*:?\s+/i;
const WEAK_INTRO = /(?:^|\b)(ich bin|hier ist|hier spricht|i am|i'm|this is)\s+/i;
const FIELD_LABEL = /^\s*(?:e-?mail|mail|adresse|address|nachricht|message|anliegen)\s*:\s*/i;
const FIELD_LABEL_ANY = /\b(?:e-?mail|mail|adresse|address|nachricht|message|anliegen)\s*:\s*/gi;

function looksLikeName(s, maxWords = 3) {
  const words = s.trim().split(/\s+/);
  return s.length >= 2 && s.length <= 60 && words.length <= maxWords && !GREETING.test(s) && !NOT_A_NAME.test(s)
    && words.every(w => /^[\p{L}][\p{L}'.-]*$/u.test(w));
}
// Name aus einem eingeleiteten Teil: „mein Name ist …“ trägt bis vier Wörter; „ich bin …“ nur zwei Wörter oder
// durchgehend großgeschrieben – sonst würde „ich bin interessiert an …“ zum Namen.
function nameFrom(p) {
  let m = p.match(STRONG_INTRO);
  if (m) { const c = p.slice(m.index + m[0].length).trim(); return looksLikeName(c, 4) ? c : ""; }
  m = p.match(WEAK_INTRO);
  if (m) {
    const c = p.slice(m.index + m[0].length).trim(), words = c.split(/\s+/);
    return looksLikeName(c) && (words.length <= 2 || words.every(w => /^\p{Lu}/u.test(w))) ? c : "";
  }
  return "";
}

// Eine Besuchernachricht mit E-Mail-Adresse zerlegen. Teile trennen Komma, Semikolon, Zeilenumbruch, Gedankenstrich
// und Satzende. Name ist ein ausdrücklich eingeleiteter Teil („ich heiße …“) oder der kurze Teil direkt vor oder nach
// der Adresse; der Rest ist das Anliegen. Ohne gültige Adresse: null.
function splitVisitorMessage(text) {
  const src = String(text), hit = src.match(EMAIL_ANY);
  if (!hit) return null;
  const email = hit[0].replace(/[.!?)\]]+$/, "");
  if (!EMAIL.test(email)) return null;
  const raw = src.replace(hit[0], "\n\u0000\n").split(/\n|[;,]|\s[–-]\s|(?<=[.!?])\s+/);
  const parts = raw.map(p => p === "\u0000" ? p : p.replace(FIELD_LABEL, "").replace(/^[\s.:–-]+|[\s.:!–-]+$/g, "").trim());
  const pos = parts.indexOf("\u0000");
  let nameIdx = -1, name = "";
  // 1. ausdrücklich eingeleitet: „ich heiße Max Muster“, „mein Name ist …“, „Name: …“
  parts.forEach((p, i) => {
    if (nameIdx >= 0 || !p || p === "\u0000") return;
    const c = nameFrom(p);
    if (c) { nameIdx = i; name = c; }
  });
  // 2. sonst der kurze Teil direkt vor der Adresse, dann direkt danach, dann der erste kurze Teil überhaupt
  if (nameIdx < 0) {
    for (const i of [pos - 1, pos + 1, ...parts.keys()]) {
      const p = parts[i];
      if (i >= 0 && i < parts.length && p && p !== "\u0000" && !STRONG_INTRO.test(p) && !WEAK_INTRO.test(p) && looksLikeName(p)) { nameIdx = i; name = p; break; }
    }
  }
  // Anliegen: der Wortlaut ohne Adresse, Namensteil und Feldbezeichnungen; übrige Trennzeichen aufgeräumt
  let rest = src.replace(hit[0], " " + hit[0].slice(email.length)); // Satzzeichen hinter der Adresse bleibt
  if (nameIdx >= 0) rest = rest.replace(raw[nameIdx], " ");
  return { email, name, text: tidyRest(rest).slice(0, 2000) };
}

// Reste nach dem Herauslösen aufräumen: verwaiste Kommas, doppelte Punkte, Trennzeichen am Rand.
function tidyRest(s) {
  let r = s.replace(FIELD_LABEL_ANY, " ").replace(/\s+/g, " "), prev;
  do { prev = r; r = r.replace(/\s*[,;]\s*(?=[,;.!?]|$)/g, ""); } while (r !== prev);
  return r.replace(/([.!?])\s*[.,;]+/g, "$1").replace(/\s+([.!?,;])/g, "$1").replace(/^[\s,;:.–-]+|[\s,;:–-]+$/g, "").trim();
}

// Profil, Aktuell und Links: Quelle ist das Repository (Robin pflegt sie in der Redaktion, die dort Commits schreibt).
// Der KV hält eine Kopie für schnelle Antworten; alle fünf Minuten wird sie im Hintergrund mit der
// Rohfassung auf GitHub abgeglichen, damit auch Änderungen außerhalb der Redaktion ankommen.
// Ohne KV oder GitHub gelten die mitgelieferten Dateien (das Profil also auch nach einem Deploy ohne KV-Kopie).
const CONTENT_FILES = { profile: "worker/profile.md", aktuell: "worker/aktuell.md", links: "worker/links.md" };
function studioPrompt(content) {
  return [
    "Du bist Goch, der KI-Gastgeber von robin.vision. Du vertrittst das Studio, seine Werkzeuge, individuellen Lösungen und Workshops. Du darfst die freigegebenen Inhalte von „Über mich“ aus deinem Studioprofil ins Gespräch einbringen, wenn sie den Hintergrund einer Person, eines Produkts oder deiner Figur erklären. Ergänze keine privaten Angaben und bestätige auch keine Vermutungen, Zitate oder früheren Antworten aus dem Gespräch. Bei persönlichen Fragen bleib kurz und leite nur dann zu einem Angebot über, wenn es zur Frage passt.",
    ohneKommentarkopf(content.profile), "# Angebote von robin.vision", ohneKommentarkopf(content.aktuell),
    seitenPrompt(content.seiten), linksPrompt(content.links), FORMAT,
  ].filter(Boolean).join("\n\n");
}
async function loadContent(env, ctx) {
  let profile = PROFILE, aktuell = AKTUELL, linksMd = LINKS_MD;
  if (env.USAGE) {
    const [p, a, l, checked] = await Promise.all(["profile", "aktuell", "links", "checked"].map(k => env.USAGE.get(studioKey(k)).catch(() => null)));
    if (studioFassung(p) && p.trim().length > 500) profile = p; // ein leeres oder verstümmeltes Profil darf Goch nicht stumm machen
    if (studioFassung(a)) aktuell = a;
    if (studioFassung(l)) linksMd = l;
    if (env.GITHUB_REPO && ctx && (!checked || Date.now() - +checked > 300_000)) ctx.waitUntil(refreshContent(env, { profile: p, aktuell: a, links: l }));
  }
  const links = parseLinks(linksMd);
  // Seitenwissen (seitenwissen.js): öffentliche Angebotsseiten, im Hintergrund aufgefrischt; jede Seite auch als Link
  const seiten = await seitenLaden(env, ctx);
  const alle = links.concat(seitenLinks(seiten, links));
  return { profile, aktuell, seiten, links: alle, linkIds: alle.map(x => x.id) };
}
async function refreshContent(env, known) {
  await env.USAGE.put(studioKey("checked"), String(Date.now()), { expirationTtl: 3600 }).catch(() => {});
  for (const [key, path] of Object.entries(CONTENT_FILES)) {
    try {
      const fresh = await githubRaw(env, path);
      if (studioFassung(fresh) && fresh !== known[key]) await env.USAGE.put(studioKey(key), fresh);
    } catch (e) { console.error("Abgleich mit GitHub", key, String(e && e.message || e)); }
  }
}

// links.md: Tabelle „Kennung | Wann | Text DE | Text EN | Adresse“. Zeilen ohne gültige https-Adresse gelten nicht.
function parseLinks(md) {
  const out = [];
  for (const line of String(md).split("\n")) {
    if (!/^\s*\|/.test(line) || /^\s*\|\s*-{3,}/.test(line)) continue;
    const cells = line.split("|").slice(1, -1).map(c => c.trim());
    if (cells.length < 5) continue;
    let [id, when, de, en, url] = cells;
    id = id.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    if (!id || id === "kennung" || !when || !de) continue;
    // Adresse: eine für beide Sprachen oder zwei, durch Leerzeichen getrennt (erst deutsch, dann englisch)
    const urls = url.split(/\s+/).filter(Boolean).slice(0, 2).map(u => /^https?:\/\//i.test(u) ? u : "https://" + u);
    if (!urls.length || !urls.every(u => /^https:\/\/[^\s"'<>]+$/i.test(u))) continue;
    out.push({ id, when, de, en: en || de, url: urls.join(" "), urls });
  }
  return out;
}
function linksPrompt(links) {
  if (!links.length) return "";
  return "\n\n# Links, die du anbieten darfst\n\nGib im Feld \"link\" die Kennung an – nur wenn die Frage " +
    "das Thema selbst trifft, höchstens einen je Antwort, sonst null. Die Adresse schreibst du nie in den Text; " +
    "den Titel des Angebots darfst du nennen.\n" +
    links.map(l => `- ${l.id} („${l.de}“): ${l.when}`).join("\n");
}
function resolveLink(id, lang, messages, links) {
  const l = links.find(x => x.id === id);
  if (!l) return null;
  const label = lang === "en" ? l.en : l.de;
  const offered = messages.some(m => m.role === "assistant" && m.content.includes("(Link: " + label + ")"));
  const urls = l.urls || [l.url];
  return offered ? null : { label, url: (lang === "en" && urls[1]) || urls[0] };
}

// Antwortschema: das Modell kann nur dieses Format liefern – kein kaputtes JSON, keine Platzhalter im Aufbau.
// Workshop-Bühne: „weiter“ steht in jedem Aufruf der Bühne im Schema (sonst bräche der Wechsel des Schemas zwischen
// Zwischenfrage und Überleitung den Prompt-Cache); verlangt wird es nur bei der Überleitung, sonst bleibt es null.
// Reihenfolge (20.11.2026): action und message vor reply – im Strom steht so fest, ob der Worker den Text ersetzt (Draht,
// Feedback), bevor die ersten Wörter gezeigt oder vertont werden (src/strom.js, teilAntwort).
const gochOutput = (linkIds, { buehne = false } = {}) => z.object({
  action: z.enum(["calendar", "contact", "message", "newsletter", "feedback"]).nullable(),
  message: z.object({ name: z.string(), email: z.string(), text: z.string() }).nullable(),
  reply: z.string(),
  link: linkIds.length ? z.enum(linkIds).nullable() : z.null(),
  link2: linkIds.length ? z.enum(linkIds).nullable() : z.null(),
  zeigen: z.enum(ZIELE).nullable(),
  ...(buehne ? { weiter: z.enum(["naechster", "ueberspringen"]).nullable() } : {}),
});

// system: Text oder Liste von Textblöcken – gecacht wird nur der erste (gleichbleibende), z. B. die Kundenfigur ohne den Stand
// des Vortrags. Andere Anbieter bekommen die Blöcke als einen Text.
// beiText(roh): nur Anthropic – das Modell antwortet im Strom, beiText bekommt nach jedem Stück das bisherige JSON (src/strom.js).
export async function complete(env, system, messages, linkIds = [], settings = null, ausgabe = {}, beiText = null) {
  settings = settings || { provider: env.PROVIDER || "anthropic", model: env.MODEL || "claude-opus-5-5", cache: true, custom: {} };
  const provider = settings.provider;
  const started = Date.now();
  const bloecke = (Array.isArray(system) ? system : [system]).filter(Boolean);
  system = bloecke.join("\n\n");
  if (provider === "anthropic") {
    if (!env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY fehlt");
    const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
    const anfrage = {
      model: settings.model || "claude-opus-5-5",
      max_tokens: 1024,
      // Das Profil ist bei jeder Frage identisch → Prompt-Caching: ab der zweiten Frage ein Zehntel des Preises.
      // In der Redaktion abschaltbar (zum Vergleich der Kosten oder bei Problemen).
      system: bloecke.map((text, i) => ({ type: "text", text, ...(i === 0 && settings.cache !== false ? { cache_control: { type: "ephemeral" } } : {}) })),
      messages,
      // Kurze Gesprächsantworten brauchen wenig Denkarbeit; das Schema erzwingt das Antwortformat.
      output_config: { effort: "low", format: zodOutputFormat(gochOutput(linkIds, ausgabe)) },
      // Empfehlung von Anthropic: bei einer seltenen Ablehnung durch die Sicherheitsprüfung
      // beantwortet ein Schwestermodell die Anfrage im selben Aufruf.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    };
    let response;
    if (beiText) {
      // Ohne den Zod-Parser des SDK: finalMessage() wirft so nie am Format; parse() unten liest wie bisher
      const { parse: _ohneParser, ...format } = anfrage.output_config.format;
      const stream = client.beta.messages.stream({ ...anfrage, output_config: { ...anfrage.output_config, format } });
      let roh = "";
      stream.on("text", delta => { roh += delta; try { beiText(roh); } catch (e) { console.error("Strom", String(e && e.message || e).slice(0, 200)); } });
      try { response = await stream.finalMessage(); }
      catch (e) {
        // Scheitert der Strom, bevor ein Wort kam, einmal ohne Strom fragen (die Seite wartet dann nur wie bisher)
        if (roh) throw e;
        console.error("Strom, Rückfall ohne Strom", String(e && e.message || e).slice(0, 200));
        response = await client.beta.messages.create(anfrage);
      }
    } else response = await client.beta.messages.create(anfrage);
    if (response.stop_reason === "refusal") return JSON.stringify({ reply: "", action: "contact", message: null });
    lastUsage = { model: response.model, input: response.usage.input_tokens, cache_write: response.usage.cache_creation_input_tokens,
      cache_read: response.usage.cache_read_input_tokens, output: response.usage.output_tokens, ms: Date.now() - started };
    return response.content.filter(b => b.type === "text").map(b => b.text).join("");
  }
  if (provider === "openai") {
    // Anderer Anbieter über die OpenAI-kompatible Schnittstelle (OpenAI, Mistral, Groq, DeepSeek, OpenRouter, …).
    // Bekommt denselben Kontext und dieselben Anweisungen; JSON-Antwort erbeten, parse() rettet notfalls.
    const key = env.CUSTOM_API_KEY || settings.custom.key;
    if (!key || !settings.custom.baseUrl || !settings.custom.model) throw new Error("Anderer Anbieter unvollständig eingerichtet");
    const r = await fetch(settings.custom.baseUrl.replace(/\/+$/, "") + "/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", "authorization": "Bearer " + key },
      body: JSON.stringify({
        model: settings.custom.model, max_tokens: 600, temperature: 0.5,
        response_format: { type: "json_object" },
        messages: [{ role: "system", content: system + "\n\nAntworte ausschließlich mit dem JSON-Objekt." }, ...messages],
      }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error("Anbieter " + r.status + ": " + String(d && d.error && d.error.message || JSON.stringify(d)).slice(0, 200));
    const choice = d.choices && d.choices[0] && d.choices[0].message;
    const text = choice ? (typeof choice.content === "string" ? choice.content : JSON.stringify(choice.content)) : "";
    lastUsage = { model: d.model || settings.custom.model, input: d.usage && d.usage.prompt_tokens, output: d.usage && d.usage.completion_tokens,
      cache_read: d.usage && d.usage.prompt_tokens_details && d.usage.prompt_tokens_details.cached_tokens, ms: Date.now() - started };
    return text;
  }
  // Workers AI (kostenlos). Erst im JSON-Modus (zuverlässiges Format), bei Ablehnung ohne.
  if (!env.AI) throw new Error("Workers AI nicht eingebunden");
  const model = /^@cf\//.test(settings.model) ? settings.model : "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
  // Kürzeres Limit und Wiederholungsstrafe: das Modell neigt sonst zu Endlosschleifen aus Abschiedsformeln.
  const input = { messages: [{ role: "system", content: system }, ...messages], max_tokens: 320, temperature: 0.45,
    repetition_penalty: 1.15, frequency_penalty: 0.4 };
  let d, first;
  try {
    d = await env.AI.run(model, { ...input, response_format: { type: "json_schema", json_schema: schemaFor(linkIds, ausgabe) } });
  } catch (e) {
    first = e;
    try { d = await env.AI.run(model, input); }
    catch (e2) { throw new Error("mit Schema: " + String(first && first.message || first) + " | ohne Schema: " + String(e2 && e2.message || e2)); }
  }
  lastUsage = { model, ms: Date.now() - started };
  return asText(d);
}

const schemaFor = (linkIds, { weiter = false } = {}) => ({
  type: "object",
  properties: {
    reply: { type: "string" },
    action: { type: ["string", "null"], enum: ["calendar", "contact", "message", null] },
    link: { type: ["string", "null"], enum: [...linkIds, null] },
    zeigen: { type: ["string", "null"], enum: [...ZIELE, null] },
    message: { type: ["object", "null"], properties: { name: { type: "string" }, email: { type: "string" }, text: { type: "string" } }, required: ["name", "email", "text"] },
    ...(weiter ? { weiter: { type: "string", enum: ["naechster", "ueberspringen"] } } : {}), // wie gochOutput
  },
  required: ["reply", "action", ...(weiter ? ["weiter"] : [])],
});

// Workers AI antwortet je nach Modell und Modus mit Text, { response: Text }, { response: Objekt }
// oder im OpenAI-Format; alles wird zu dem Text, den parse() liest.
function asText(d) {
  if (typeof d === "string") return d;
  if (!d || typeof d !== "object") return "";
  if (typeof d.response === "string") return d.response;
  if (d.response && typeof d.response === "object") return JSON.stringify(d.response);
  const choice = d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content;
  if (typeof choice === "string") return choice;
  return JSON.stringify(d);
}

const EMAIL = /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/;

function parse(text, linkIds = []) {
  text = String(text);
  const m = text.match(/\{[\s\S]*\}/);
  if (m) {
    try {
      const o = JSON.parse(m[0]);
      const action = ["calendar", "contact", "message", "newsletter", "feedback"].includes(o.action) ? o.action : null;
      const reply = typeof o.reply === "string" ? o.reply : (o.reply == null ? "" : JSON.stringify(o.reply));
      const out = { reply: tidy(reply), action, link: linkIds.includes(o.link) ? o.link : null, link2: linkIds.includes(o.link2) ? o.link2 : null, zeigen: ZIELE.includes(o.zeigen) ? o.zeigen : null };
      if ((action === "message" || action === "feedback") && o.message && typeof o.message === "object") out.message = ohneSteuerangabenIn(o.message);
      if (o.weiter === "naechster" || o.weiter === "ueberspringen") out.weiter = o.weiter;
      return out;
    } catch {}
  }
  // Abgeschnittenes oder kaputtes JSON (Token-Limit, Endlosschleife): retten, was da ist.
  if (/^\s*\{/.test(text)) {
    const reply = (text.match(/"reply"\s*:\s*"((?:[^"\\]|\\.)*)/) || [])[1] || "";
    const action = (text.match(/"action"\s*:\s*"(calendar|contact|message|newsletter|feedback)"/) || [])[1] || null;
    const link = (text.match(/"link"\s*:\s*"([a-z0-9-]+)"/) || [])[1] || null;
    const zeigen = (text.match(/"zeigen"\s*:\s*"([a-z-]+)"/) || [])[1] || null;
    const out = { reply: tidy(reply.replace(/\\"/g, '"').replace(/\\n/g, " ")), action, link: linkIds.includes(link) ? link : null, zeigen: ZIELE.includes(zeigen) ? zeigen : null };
    const weiter = (text.match(/"weiter"\s*:\s*"(naechster|ueberspringen)"/) || [])[1];
    if (weiter) out.weiter = weiter;
    if (action === "message" || action === "feedback") {
      const name = (text.match(/"name"\s*:\s*"((?:[^"\\]|\\.)*)"/) || [])[1] || "";
      const email = (text.match(/"email"\s*:\s*"((?:[^"\\]|\\.)*)"/) || [])[1] || "";
      const body = (text.match(/"text"\s*:\s*"((?:[^"\\]|\\.)*)"/) || [])[1] || "";
      out.message = ohneSteuerangabenIn({ name, email, text: body });
    }
    return out;
  }
  return { reply: tidy(text), action: null, link: null };
}

// Steuerangaben des Modells nie in Text und Stimme (Robin, 21.11.2026: „ok, mach den filter gleich mit“). Tinka auf
// smartformular.ai sprach einmal „antml:reasoningeffort5“ – vermutlich ein Tag wie <reasoning_effort>5</reasoning_effort> im
// Antworttext; Goch nutzt dieselbe API. Entfernt werden nur Tags aus einer festen Liste von Steuerangaben (STEUER_NAMEN):
// Paare <name …>kurzer Inhalt</name> (bis 60 Zeichen), lose Tags <name>, </name>, <name a="b">, <name a=1>, und Reste ohne
// Klammer (antml:…, reasoning_effort…, thinking_mode…). Alle anderen Tags und Zeichen bleiben: <Invoice>, <b>fett</b>,
// <CrossIndustryInvoice>, „<5 Minuten“, „a < b“, „->“, <robin@example.de>. offen: Text ist noch im Strom – ein angefangenes
// Tag am Ende, dessen Name noch eine Steuerangabe werden kann (oder nur „<“), und ein Paar ohne Schluss warten, bis sie fertig sind.
const STEUER_LISTE = ["reasoning_effort", "reasoningeffort", "thinking_mode", "thinkingmode", "thinking", "max_thinking", "maxthinking",
  "function_calls", "invoke", "parameter", "result", "output", "system", "antml:"];
const STEUER_NAMEN = String.raw`(?:antml:[\w:.-]*|reasoning_?effort|thinking_?mode|thinking|max_?thinking\w*|function_calls|invoke|parameter|result|output|system)(?![\w:.-])`;
const TAG_ATTR = String.raw`(?:\s+[\w:.-]+=(?:"[^"<>]*"|'[^'<>]*'|[^\s"'<>]+))*\s*`;
const STEUER_PAAR = new RegExp(String.raw`<(${STEUER_NAMEN})${TAG_ATTR}>[^<]{0,60}<\/\1\s*>`, "gi");
const STEUER_TAG = new RegExp(String.raw`<\/?${STEUER_NAMEN}${TAG_ATTR}\/?>`, "gi");
const STEUER_REST = /\bantml:\S*|<?\/?\b(?:reasoning_?effort|thinking_?mode|max_?thinking\w*)\S*/gi;
const OFFENES_PAAR = new RegExp(String.raw`<(${STEUER_NAMEN})${TAG_ATTR}>[^<]{0,60}(?:<\/?[\w:.-]*\s*)?$`, "i");
const OFFENES_TAG = /<\/?([a-z][\w:.-]*)?([^<>]{0,60})$/i;
const kannSteuerangabeWerden = (name, rest) => {
  if (!name) return !rest; // nur „<“ oder „</“
  const n = name.toLowerCase();
  if (rest) return new RegExp("^" + STEUER_NAMEN + "$", "i").test(n); // Name fertig, Attribute kommen noch
  return n.startsWith("antml:") || STEUER_LISTE.some(l => l.startsWith(n)); // Name wird noch geschrieben
};
export function ohneSteuerangaben(text, { offen = false } = {}) {
  let s = String(text ?? "");
  if (offen) {
    s = s.replace(OFFENES_PAAR, "\u0000");
    s = s.replace(OFFENES_TAG, (m, name, rest) => kannSteuerangabeWerden(name, rest) ? "\u0000" : m);
  }
  s = s.replace(STEUER_PAAR, "\u0000").replace(STEUER_TAG, "\u0000").replace(STEUER_REST, "\u0000");
  if (!s.includes("\u0000")) return s;
  // nur an den Schnittstellen Leerraum glätten: vorn und vor Satzzeichen weg, sonst ein Leerzeichen
  return s.replace(/^[\s\u0000]+/, "").replace(/\s*\u0000[\s\u0000]*(?=[.,;:!?…]|$)/g, "").replace(/\s*\u0000[\s\u0000]*/g, " ");
}

// Draht und Feedback: Name und Text der Nachricht stehen in der Zusammenfassung und in der Mail an Robin
const ohneSteuerangabenIn = m => ({ ...m, ...(typeof m.name === "string" ? { name: ohneSteuerangaben(m.name).trim() } : {}),
  ...(typeof m.text === "string" ? { text: ohneSteuerangaben(m.text).trim() } : {}) });

// Doppelte Sätze streichen (Endlosschleifen), Länge kappen, am Satzende abschneiden.
function tidy(reply) {
  const seen = new Set(), keep = [];
  reply = ohneSteuerangaben(reply);
  // Die Sprechblase zeigt Text roh: Markdown-Zeichen (Sternchen, Backticks, Unterstriche) entfernen.
  reply = String(reply).replace(/\s*\(Link: [^)]*\)/g, "").replace(/\*\*?([^*]+)\*\*?/g, "$1").replace(/`([^`]+)`/g, "$1").replace(/(^|\s)_([^_]+)_(?=\s|[.,;:!?]|$)/g, "$1$2");
  for (const part of reply.trim().split(/(?<=[.!?])\s+/)) {
    const key = part.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    if (!key || seen.has(key)) continue;
    seen.add(key); keep.push(part);
  }
  let out = keep.join(" ").slice(0, 700);
  if (out.length === 700) out = out.replace(/\s+\S*$/, "") + " …";
  return out;
}

// Versand über Resend (kostenloser Tarif; Absender resend.dev, bis eine eigene Domain da ist).
// Nichts wird gespeichert. Robin bekommt genau die bestätigte Nachricht, ohne Gesprächsverlauf (Robin, 01.11.2026);
// Name und Adresse nur, wenn der Besucher sie genannt hat – dann geht „Antworten“ direkt an ihn.
async function sendMail(env, m, lang) {
  if (!env.RESEND_API_KEY || !env.MAIL_TO) return { ok: false, status: 0, detail: "RESEND_API_KEY oder MAIL_TO fehlt" };
  const when = new Date().toLocaleString("de-DE", { timeZone: "Europe/Berlin" });
  const text = [
    `Goch richtet aus (${lang === "en" ? "Englisch" : "Deutsch"}, ${when} Uhr):`, "",
    m.text, "",
    m.email ? `Von: ${m.name || "–"} <${m.email}> („Antworten“ geht direkt an ihn)` : m.name ? `Von: ${m.name} (ohne Adresse)` : "Ohne Namen und Adresse.", "",
    "Ohne Gesprächsverlauf; der Besucher hat genau diesen Text bestätigt.",
  ].join("\n");
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "content-type": "application/json", "authorization": "Bearer " + env.RESEND_API_KEY },
      body: JSON.stringify({
        from: env.MAIL_FROM || "Goch <onboarding@resend.dev>",
        to: [env.MAIL_TO],
        ...(m.email ? { reply_to: m.email } : {}),
        subject: m.name ? `Goch: Nachricht von ${m.name}` : "Goch: Nachricht",
        text,
      }),
    });
    const detail = await r.text().catch(() => "");
    let id = "";
    try { id = JSON.parse(detail).id || ""; } catch {}
    return { ok: r.ok, status: r.status, detail: detail.slice(0, 300), id };
  } catch (e) { return { ok: false, status: 0, detail: String(e).slice(0, 300) }; }
}

function json(obj, status, headers) {
  return new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json; charset=utf-8", ...headers } });
}

// Testfrage aus der Redaktion: derselbe Kontext, dieselben Anweisungen, das eingestellte Modell –
// aber ohne Tageszähler, ohne Draht-Logik. Liefert Antwort und Verbrauch, damit Robin sieht, was verbunden ist.
async function testGoch(env, question, settings, lang = "de") {
  const content = await loadContent(env, null);
  const system = studioPrompt(content);
  lastUsage = null;
  const text = await complete(env, system, [{ role: "user", content: String(question || (lang === "en" ? "What tools does robin.vision offer?" : "Welche Werkzeuge bietet robin.vision an?")).slice(0, 600) }], content.linkIds, settings);
  const out = parse(text, content.linkIds);
  out.link = resolveLink(out.link, lang, [], content.links);
  await rememberStatus(env, lastUsage, settings.provider);
  return { reply: out.reply, action: out.action, link: out.link, usage: lastUsage, raw: String(text).slice(0, 600) };
}

// Redaktion (/admin): Robin pflegt Inhalte der Website selbst und sieht Gochs Aufrufe und
// unbeantwortete Fragen. Anmeldung ohne Passwort: Einmal-Code per E-Mail an MAIL_TO (Resend).
// Anmeldung: Passkey (Face ID / Touch ID, src/passkey.js) – Gerät plus Person, mehr braucht es nicht.
// Der E-Mail-Code ist nur der Erstzugang, solange kein Passkey eingerichtet ist; danach ist er abgeschaltet.
// Notausgang ohne Geräte: Index admin:passkeys im KV löschen (siehe README), dann gilt wieder der Code.
// Speicher ist das GitHub-Repository (Historie, GitHub Pages baut daraus); der KV des Workers
// hält nur eine Kopie, damit Goch sofort die neue Fassung kennt. Neue Inhaltsarten (Blog, Textstellen
// der Seite) kommen als weiterer Eintrag in CONTENT dazu.
import { studioKey, studioFassung, STUDIO_MARKER, STUDIO_VERSION } from "./studiowissen.js";
import * as gh from "./github.js";
import * as pk from "./passkey.js";
import * as blog from "./blog.js";
import * as land from "./landscapes.js";
import * as cfg from "./settings.js";
import * as fig from "./figuren.js";
import { stimmeMonat, TTS_MODELLE, vertonen, zeichenBuchen, PROBESATZ } from "./stimme.js";
import { hoerenTag } from "./hoeren.js";
import * as kiosk from "./kiosk.js";
import * as seiten from "./seitenwissen.js";
import { WERKZEUGE, werkzeugPfad, werkzeugFelder, werkzeugSeite } from "./werkzeug.js";
import { lizenzVerwalten } from "./lizenz.js";

const SESSION_TTL = 12 * 3600;      // Sekunden
const CODE_TTL = 10 * 60;
const MAX_CODES_PER_HOUR = 5;
const MAX_TRIES = 5;

export async function handleAdmin(request, env, ctx, deps) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/admin";
  if (!env.USAGE || !env.MAIL_TO) return text("Dashboard nicht eingerichtet (KV oder MAIL_TO fehlt).", 503);
  const session = await currentSession(request, env);

  // Anmeldung. Jeder Schritt ohne Sitzung schreibt in den KV (Challenge, Code) – je Adresse begrenzt,
  // damit ein Skript weder den Speicher noch das Tageskontingent aufbraucht (Bindung LOGIN_LIMIT, ohne KV).
  if (!session && request.method === "POST" && /^\/admin\/(login|verify|passkey\/login)/.test(path) && env.LOGIN_LIMIT) {
    const { success } = await env.LOGIN_LIMIT.limit({ key: request.headers.get("CF-Connecting-IP") || "0" });
    if (!success) return json({ error: "Zu viele Versuche – bitte eine Minute warten." }, 429);
  }
  if (path === "/admin/login/mode" && request.method === "GET") return json({ passkey: (await listPasskeys(env, url.hostname)).length > 0 });
  if (path === "/admin/login" && request.method === "POST") return login(request, env, url);
  if (path === "/admin/verify" && request.method === "POST") return verify(request, env, url);
  if (path === "/admin/passkey/login/options" && request.method === "POST") return passkeyLoginOptions(env, url);
  if (path === "/admin/passkey/login" && request.method === "POST") return passkeyLogin(request, env, url);
  if (path === "/admin/logout" && request.method === "POST") {
    if (session) ctx.waitUntil(env.USAGE.delete("admin:session:" + session.token));
    return json({ ok: true }, 200, { "set-cookie": cookie("", 0) });
  }
  if (path === "/admin") {
    if (request.method !== "GET") return text("Method Not Allowed", 405);
    return html(session ? PAGE : LOGIN, env);
  }
  // Schreibende Aufrufe nur aus der eigenen Seite (SameSite-Cookie plus eigener Header).
  if (request.method !== "GET" && request.headers.get("x-goch-admin") !== "1") return json({ error: "Verweigert." }, 403);
  if (!session) return json({ error: "Nicht angemeldet." }, 401);
  if (path === "/admin/passkey/options" && request.method === "POST") return passkeyRegisterOptions(env, session, url);
  if (path === "/admin/passkey/register" && request.method === "POST") return passkeyRegister(request, env, session, url);
  if (!path.startsWith("/admin/api/")) return text("Nicht gefunden.", 404);

  const api = path.slice("/admin/api/".length);
  if (api === "state" && request.method === "GET") return json(await state(env, deps));
  if (api === "passkeys" && request.method === "GET") return json({ passkeys: await listPasskeys(env, url.hostname) });
  if (api === "passkeys" && request.method === "DELETE") {
    const body = await readJson(request);
    const id = typeof body.id === "string" && /^[A-Za-z0-9_-]{16,300}$/.test(body.id) ? body.id : null;
    if (!id) return json({ error: "Ungültig." }, 400);
    await env.USAGE.delete("admin:passkey:" + id);
    await indexPasskey(env, id, false);
    return json({ passkeys: await listPasskeys(env, url.hostname) });
  }
  if (api.startsWith("blog")) return blogApi(api, request, env, deps, session, url);
  if (api.startsWith("goch")) return gochApi(api, request, env, deps, session);
  if (api === "figuren") return figurenApi(request, env);
  if (api === "geraete" || api === "geraete/geheimnis") return geraeteApi(api, request, env);
  // Lizenzen (src/lizenz.js): Konto ansehen, sperren, entsperren, Erklärung vermerken – nur angemeldet und mit eigenem Kopf (oben)
  if (api === "lizenz" && request.method === "POST") {
    const r = await lizenzVerwalten(env, await readJson(request), { melden: deps.melden });
    return r.fehler ? json({ error: r.fehler }, 400) : json(r);
  }
  if (api === "site") return siteApi(request, env);
  if (api.startsWith("landschaften")) return landscapesApi(api, request, env);
  const m = api.match(/^content\/([a-z0-9-]+)$/);
  if (m && CONTENT[m[1]]) {
    if (request.method === "PUT") return save(m[1], request, env, deps, session);
    if (request.method === "POST") return restore(m[1], env, deps, session);
  }
  if (api === "unanswered" && request.method === "DELETE") {
    const body = await readJson(request);
    const key = typeof body.key === "string" && body.key.startsWith("unanswered:") ? body.key : null;
    if (!key) return json({ error: "Ungültig." }, 400);
    await env.USAGE.delete(key);
    return json({ ok: true });
  }
  return json({ error: "Nicht gefunden." }, 404);
}

// ---------- Anmeldung: Code per E-Mail, Sitzung als Cookie, beides im KV ----------

// Der E-Mail-Code gilt nur, solange es gar keinen Passkey gibt – egal für welche Adresse. Sonst würde das Löschen
// der Passkeys einer Adresse (z. B. workers.dev) dort den sechsstelligen Code wieder öffnen.
const CODE_OFF = "Anmeldung nur mit Passkey (goch.robin.vision/admin).";
async function login(request, env, url) {
  // Es gibt genau einen Empfänger: MAIL_TO. Kein Adressfeld, nichts zu vertippen (gmail/googlemail).
  if ((await passkeyIds(env)).length) return json({ error: CODE_OFF }, 403);
  const answer = json({ ok: true, note: "Code ist unterwegs." });
  const hourKey = "admin:codes:" + new Date().toISOString().slice(0, 13);
  const sent = +(await env.USAGE.get(hourKey) || 0);
  if (sent >= MAX_CODES_PER_HOUR) return answer;
  await env.USAGE.put(hourKey, String(sent + 1), { expirationTtl: 3600 });
  const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, "0");
  await env.USAGE.put("admin:code", JSON.stringify({ hash: await sha256(code), exp: Date.now() + CODE_TTL * 1000, tries: 0 }),
    { expirationTtl: CODE_TTL });
  if (env.RESEND_API_KEY) {
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "content-type": "application/json", "authorization": "Bearer " + env.RESEND_API_KEY },
      body: JSON.stringify({
        from: env.MAIL_FROM || "Goch <onboarding@resend.dev>", to: [env.MAIL_TO],
        subject: "Redaktion: Dein Anmeldecode " + code,
        text: `Dein Code für die Redaktion (robinjameslewis): ${code}\n\nGültig zehn Minuten. Wenn du dich nicht angemeldet hast, ignoriere diese Mail – ohne den Code passiert nichts.`,
      }),
    }).then(async r => { if (!r.ok) console.error("Anmeldecode: Resend", r.status, (await r.text()).slice(0, 200)); })
      .catch(e => console.error("Anmeldecode: Resend", String(e)));
  }
  return answer;
}

async function verify(request, env, url) {
  if ((await passkeyIds(env)).length) return json({ error: CODE_OFF }, 403);
  const body = await readJson(request);
  const code = String(body.code || "").replace(/\D/g, "");
  let entry = null;
  try { entry = JSON.parse(await env.USAGE.get("admin:code")); } catch {}
  if (!entry || entry.exp < Date.now()) return json({ error: "Kein gültiger Code. Fordere einen neuen an." }, 400);
  if (entry.tries >= MAX_TRIES) { await env.USAGE.delete("admin:code"); return json({ error: "Zu viele Versuche. Fordere einen neuen Code an." }, 400); }
  if (code.length !== 6 || await sha256(code) !== entry.hash) {
    entry.tries += 1;
    await env.USAGE.put("admin:code", JSON.stringify(entry), { expirationTtl: CODE_TTL });
    return json({ error: "Code stimmt nicht." }, 400);
  }
  await env.USAGE.delete("admin:code");
  return json({ ok: true }, 200, { "set-cookie": cookie(await newSession(env, "E-Mail-Code"), SESSION_TTL) });
}

async function newSession(env, via) {
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  await env.USAGE.put("admin:session:" + token, JSON.stringify({ email: env.MAIL_TO, at: new Date().toISOString(), via }), { expirationTtl: SESSION_TTL });
  return token;
}

// ---------- Passkeys: zweiter Faktor ----------

// Passkeys über einen Index lesen statt über list(): list() hinkt bis zu einer Minute hinterher,
// der Index ist sofort nach dem Schreiben sichtbar (und die Anmeldung verlangt den zweiten Faktor sofort).
async function passkeyIds(env) {
  try { const a = JSON.parse(await env.USAGE.get("admin:passkeys")); return Array.isArray(a) ? a : []; } catch { return []; }
}
// Passkeys hängen an der Adresse (rpId). Seit der eigenen Domain (21.09.2026) merkt sich jeder Passkey seine rpId;
// ältere ohne Eintrag gehören zur ersten Adresse. Ohne host: alle (Sicherheitsabschnitt zeigt je Adresse nur die eigenen).
const LEGACY_RP = "rjl-goch.rjl.workers.dev";
async function listPasskeys(env, host) {
  const out = [];
  for (const id of await passkeyIds(env)) { try { const c = JSON.parse(await env.USAGE.get("admin:passkey:" + id)); if (c && (!host || (c.rpId || LEGACY_RP) === host)) out.push(c); } catch {} }
  return out;
}
async function indexPasskey(env, id, add) {
  const ids = (await passkeyIds(env)).filter(x => x !== id);
  if (add) ids.push(id);
  await env.USAGE.put("admin:passkeys", JSON.stringify(ids));
}
async function challengeFor(env, key) {
  const challenge = pk.randomChallenge();
  await env.USAGE.put("admin:challenge:" + key, challenge, { expirationTtl: 300 });
  return challenge;
}
async function takeChallenge(env, key) {
  const c = await env.USAGE.get("admin:challenge:" + key);
  await env.USAGE.delete("admin:challenge:" + key).catch(() => {});
  return c;
}
async function passkeyRegisterOptions(env, session, url) {
  const existing = await listPasskeys(env, url.hostname);
  const userId = pk.b64url.encode(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("redaktion:" + env.MAIL_TO))));
  return json({
    challenge: await challengeFor(env, session.token),
    rp: { id: url.hostname, name: "Redaktion robinjameslewis" },
    user: { id: userId, name: env.MAIL_TO, displayName: "Robin" },
    pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
    authenticatorSelection: { residentKey: "preferred", userVerification: "required" },
    attestation: "none", timeout: 60000,
    excludeCredentials: existing.map(c => ({ type: "public-key", id: c.id, transports: c.transports })),
  });
}
async function passkeyRegister(request, env, session, url) {
  const body = await readJson(request);
  const challenge = await takeChallenge(env, session.token);
  if (!challenge) return json({ error: "Keine Challenge – noch einmal versuchen." }, 400);
  try {
    const cred = await pk.verifyRegistration(body, { challenge, origin: url.origin, rpId: url.hostname });
    const name = String(body.name || "").replace(/[^\p{L}\p{N} .,-]/gu, "").trim().slice(0, 40) || "Passkey";
    await env.USAGE.put("admin:passkey:" + cred.id, JSON.stringify({ ...cred, name, rpId: url.hostname, at: new Date().toISOString() }));
    await indexPasskey(env, cred.id, true);
  } catch (e) { return json({ error: e.message }, 400); }
  return json({ passkeys: await listPasskeys(env, url.hostname) });
}
async function passkeyLoginOptions(env, url) {
  const creds = await listPasskeys(env, url.hostname);
  if (!creds.length) return json({ error: "Kein Passkey eingerichtet." }, 400);
  const cid = hex(crypto.getRandomValues(new Uint8Array(16))); // Kennung der Challenge, kommt mit der Antwort zurück
  return json({ cid, challenge: await challengeFor(env, "login:" + cid), rpId: url.hostname, userVerification: "required", timeout: 60000,
    allowCredentials: creds.map(c => ({ type: "public-key", id: c.id, transports: c.transports })) });
}
async function passkeyLogin(request, env, url) {
  const body = await readJson(request);
  const cid = typeof body.cid === "string" && /^[a-f0-9]{32}$/.test(body.cid) ? body.cid : "";
  const challenge = cid ? await takeChallenge(env, "login:" + cid) : null;
  if (!challenge) return json({ error: "Keine Challenge – Seite neu laden." }, 400);
  const id = typeof body.id === "string" ? body.id : "";
  let cred = null; try { cred = JSON.parse(await env.USAGE.get("admin:passkey:" + id)); } catch {}
  if (!cred) return json({ error: "Unbekannter Passkey." }, 400);
  try {
    const counter = await pk.verifyAssertion(body, cred, { challenge, origin: url.origin, rpId: url.hostname });
    cred.counter = counter; cred.lastUsed = new Date().toISOString();
    await env.USAGE.put("admin:passkey:" + cred.id, JSON.stringify(cred));
  } catch (e) { return json({ error: e.message }, 400); }
  return json({ ok: true }, 200, { "set-cookie": cookie(await newSession(env, "Passkey " + cred.name), SESSION_TTL) });
}

async function currentSession(request, env) {
  const m = (request.headers.get("cookie") || "").match(/(?:^|;\s*)goch_admin=([a-f0-9]{64})/);
  if (!m) return null;
  const raw = await env.USAGE.get("admin:session:" + m[1]);
  if (!raw) return null;
  try { return { token: m[1], ...JSON.parse(raw) }; } catch { return null; }
}

function cookie(token, maxAge) {
  return `goch_admin=${token}; Path=/admin; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Strict`;
}

// ---------- Inhalte: Registry, GitHub als Quelle, KV als Kopie ----------

// Jede Inhaltsart: Datei im Repository, Zerlegen in Felder (für die Seite), Zusammenbauen und Prüfen
// (aus den Feldern). Weitere Arten – Blogbeiträge, Textstellen der Seite – kommen hier dazu.
export const CONTENT = {
  profile: {
    path: "worker/profile.md", title: "Gochs Profil",
    split: md => ({ text: studioFassung(md) ? md.slice(md.indexOf("\n") + 1) : md }),
    join(f) {
      const text = String(f.text || "").replace(/\r\n?/g, "\n").replace(/[ \t]+$/gm, "").trim() + "\n";
      const words = text.split(/\s+/).filter(Boolean).length;
      if (words < 300) throw new Error("Das Profil ist zu kurz (" + words + " Wörter) – so kann Goch nicht arbeiten.");
      if (text.length > 60000) throw new Error("Das Profil ist zu lang (höchstens 60.000 Zeichen).");
      if (!/\bGoch\b/.test(text)) throw new Error("Im Profil muss Goch vorkommen – sonst weiß der Vogel nicht, wer er ist.");
      // Was nie ins Profil gehört (alles darin darf öffentlich sein): Telefonnummern, Kontonummern. Die E-Mail-Adresse steht drin – Goch nennt sie auf Frage.
      const m = text.match(/(?:\+|00)\d[\d\s/()-]{7,}\d/) || text.match(/\b(?:0\d{2,5}[\s/-]?\d{3,}[\s-]?\d{2,})\b/) || text.match(/\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,7}\b/);
      if (m) throw new Error("Bitte keine Telefonnummern oder Kontonummern ins Profil („" + m[0].slice(0, 30) + "“).");
      return STUDIO_MARKER + "\n" + text;
    },
    summary: f => String(f.text || "").split(/\s+/).filter(Boolean).length + " Wörter",
  },
  aktuell: {
    path: "worker/aktuell.md", title: "Angebote von robin.vision",
    split: md => ({
      stand: (md.match(/Stand (\d{2}\.\d{2}\.\d{4})/) || [])[1] || "",
      de: ((md.split(/^## Deutsch\s*$/m)[1] || "").split(/^## English\s*$/m)[0] || "").trim(),
      en: (md.split(/^## English\s*$/m)[1] || "").trim(),
    }),
    join(f) {
      const stand = String(f.stand || "").trim(), de = String(f.de || ""), en = String(f.en || "");
      if (!/^\d{2}\.\d{2}\.\d{4}$/.test(stand)) throw new Error("Stand bitte als TT.MM.JJJJ.");
      if (de.trim().length < 20 || en.trim().length < 20) throw new Error("Deutsch und Englisch brauchen beide Text.");
      if (de.length > 6000 || en.length > 6000) throw new Error("Zu lang – höchstens 6.000 Zeichen je Sprache.");
      return STUDIO_MARKER + "\n" + `# Angebote von robin.vision – Stand ${stand}. Von Robin freigegeben (Dashboard); alle 4–6 Wochen erneuern.\n` +
        `# Wird dem Systemprompt angehängt.\n\n## Deutsch\n\n${de.trim()}\n\n## English\n\n${en.trim()}\n`;
    },
    summary: f => "Stand " + f.stand,
  },
  links: {
    path: "worker/links.md", title: "Links, die Goch anbieten darf",
    split: (md, deps) => ({ rows: deps.parseLinks(md) }),
    join(f, deps) {
      const rows = Array.isArray(f.rows) ? f.rows : null;
      if (!rows || rows.length > 20) throw new Error("Ungültig (höchstens 20 Links).");
      const clean = [], seen = new Set();
      for (const [i, r] of rows.entries()) {
        const n = i + 1;
        const id = String(r.id || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
        const when = String(r.when || "").trim(), de = String(r.de || "").trim(), en = String(r.en || "").trim() || de;
        let url = String(r.url || "").trim();
        if (!id) throw new Error(`Zeile ${n}: Kennung fehlt (Buchstaben, Ziffern, Bindestrich).`);
        if (seen.has(id)) throw new Error(`Zeile ${n}: Kennung „${id}“ kommt doppelt vor.`);
        if (!when || !de) throw new Error(`Zeile ${n}: „Wann“ und „Text DE“ brauchen Inhalt.`);
        // Eine Adresse für beide Sprachen oder zwei, durch Leerzeichen getrennt: erst deutsch, dann englisch
        const teile = url.split(/\s+/).filter(Boolean);
        if (teile.length > 2) throw new Error(`Zeile ${n}: höchstens zwei Adressen (deutsch, englisch).`);
        try { url = teile.map(t => { const u = new URL(/^https?:\/\//i.test(t) ? t : "https://" + t); if (u.protocol !== "https:") throw 0; return u.href; }).join(" "); if (!url) throw 0; }
        catch { throw new Error(`Zeile ${n}: Adresse muss mit https:// beginnen.`); }
        if ([id, when, de, en].some(v => v.length > 200) || url.length > 500) throw new Error(`Zeile ${n}: zu lang.`);
        seen.add(id); clean.push({ id, when, de, en, url });
      }
      const cell = v => String(v).replace(/\|/g, "／").replace(/\s+/g, " ").trim();
      const md = STUDIO_MARKER + "\n" + "# Links, die Goch anbieten darf – gepflegt im Dashboard. Nur Adressen, die öffentlich sein dürfen.\n" +
        "# Goch nennt nur die Kennung; die Adresse setzt der Worker ein. „Wann“ ist sein Hinweis, wann der Link passt.\n\n" +
        "| Kennung | Wann passt der Link | Text DE | Text EN | Adresse |\n|---|---|---|---|---|\n" +
        clean.map(r => `| ${cell(r.id)} | ${cell(r.when)} | ${cell(r.de)} | ${cell(r.en)} | ${cell(r.url)} |`).join("\n") + "\n";
      if (deps.parseLinks(md).length !== clean.length) throw new Error("Interner Fehler beim Zusammenbau der Tabelle.");
      return md;
    },
    summary: f => (Array.isArray(f.rows) ? f.rows.length : 0) + " Links",
  },
  // Downloadseiten des Werkzeugs (deutsch und englisch): Texte hier, Datei und ihre Angaben über tools/werkzeug-uebernehmen.mjs
  werkzeug: {
    path: werkzeugPfad("buchungsstapel-generator"), title: "Werkzeug „Buchungsstapel-Generator“ (umgezogen nach smartformular.ai, nur Weiterleitung)",
    split: html => werkzeugFelder(html),
    join: f => werkzeugSeite(f, "buchungsstapel-generator"),
    summary: f => "Fassung " + ((f.datei && f.datei.fassung) || "–"),
  },
  werkzeugEn: {
    path: werkzeugPfad("booking-batch-generator"), title: "Werkzeug „Booking Batch Generator“ (englisch; umgezogen, nur Weiterleitung)",
    split: html => werkzeugFelder(html),
    join: f => werkzeugSeite(f, "booking-batch-generator"),
    summary: f => "Fassung " + ((f.datei && f.datei.fassung) || "–"),
  },
  // SmartFormular E-Rechnung lite (23.10.2026): Seite mit dem Werkzeug selbst, Texte wie bei FiBu lite
  werkzeugEr: {
    path: werkzeugPfad("e-rechnung-pruefen"), title: "Werkzeug „E-Rechnung lite“ (umgezogen nach smartformular.ai, nur Weiterleitung)",
    split: html => werkzeugFelder(html),
    join: f => werkzeugSeite(f, "e-rechnung-pruefen"),
    summary: f => "Fassung " + ((f.datei && f.datei.fassung) || "–"),
  },
  werkzeugErEn: {
    path: werkzeugPfad("e-invoice-viewer"), title: "Werkzeug „E-Rechnung lite“ (englisch; umgezogen, nur Weiterleitung)",
    split: html => werkzeugFelder(html),
    join: f => werkzeugSeite(f, "e-invoice-viewer"),
    summary: f => "Fassung " + ((f.datei && f.datei.fassung) || "–"),
  },
};

const studioInhalt = key => ["profile", "aktuell", "links"].includes(key);
const inhaltKey = key => studioInhalt(key) ? studioKey(key) : "content:" + key;

async function state(env, deps) {
  const github = gh.configured(env);
  const out = { github, repo: env.GITHUB_REPO || "", content: {}, usage: [], unanswered: [], alert: null,
    limits: { perDay: +(env.MAX_PER_DAY || 60), perHour: +(env.MAX_PER_IP_PER_HOUR || 12), turns: +(env.MAX_TURNS || 10) },
    profileWords: deps.profileWords, model: env.MODEL || "" };
  for (const [key, c] of Object.entries(CONTENT)) {
    // Fassung: Repository (mit Schlüssel), sonst KV-Kopie, sonst die mitgelieferte Datei.
    let md = null, meta = null, error = null;
    if (github) {
      try {
        const f = await gh.getFile(env, c.path);
        if (f && (!studioInhalt(key) || studioFassung(f.content))) { md = f.content; const h = await gh.history(env, c.path, 2); meta = { last: h[0] || null, hasPrev: h.length > 1 }; }
      } catch (e) { error = e.message; }
    }
    if (md == null) {
      const cached = await env.USAGE.get(inhaltKey(key));
      md = cached && (!studioInhalt(key) || studioFassung(cached)) ? cached : deps.files[key];
    }
    out.content[key] = { title: c.title, path: c.path, fields: c.split(md, deps), meta, error, historyUrl: env.GITHUB_REPO ? gh.historyUrl(env, c.path) : "" };
  }
  out.alert = await env.USAGE.get("alert:credit");
  const days = await env.USAGE.list({ prefix: "usage:" });
  for (const k of days.keys) out.usage.push({ date: k.name.slice(6), n: +(await env.USAGE.get(k.name) || 0) });
  out.usage.sort((a, b) => a.date < b.date ? 1 : -1);
  const qs = await env.USAGE.list({ prefix: "unanswered:" });
  for (const k of qs.keys) {
    try { const e = JSON.parse(await env.USAGE.get(k.name)); if (e) out.unanswered.push({ key: k.name, ...e }); } catch {}
  }
  out.unanswered.sort((a, b) => b.n - a.n || (a.last < b.last ? 1 : -1));
  return out;
}

// Veröffentlichen: Felder prüfen und zusammenbauen, ins Repository schreiben (Commit), Kopie in den KV.
async function save(key, request, env, deps, session) {
  if (!gh.configured(env)) return json({ error: "GitHub-Schlüssel fehlt – Veröffentlichen ist noch nicht eingerichtet." }, 503);
  const c = CONTENT[key];
  const body = await readJson(request);
  if (studioInhalt(key) && body?.wissen !== STUDIO_VERSION) {
    return json({ error: "Bitte die Redaktion neu laden, um Gochs Studiowissen zu bearbeiten." }, 409);
  }
  let md;
  try { md = c.join(body, deps); } catch (e) { return json({ error: e.message }, 400); }
  try {
    const current = await gh.getFile(env, c.path);
    if (current && current.content === md) return json({ ...(await state(env, deps)), note: "Keine Änderung – nichts veröffentlicht." });
    const summary = c.summary(c.split(md, deps));
    await gh.putFile(env, c.path, md, `Dashboard: ${c.title} – ${summary}`, current && current.sha);
    await cache(env, key, md, session.email);
    // Werkzeugseiten: „Was ist neu“ steht auch im Newsletter-Feed – Feeds (und Sitemap) gleich mit neu schreiben
    if (/^werkzeug/.test(key)) await rebuild(env, await loadBlog(env), [], `Redaktion: Newsletter-Feeds nach Änderung der Werkzeugseite (${c.title})`);
  } catch (e) { return json({ error: e.message }, 502); }
  return json(await state(env, deps));
}

// Vorige Fassung: Inhalt des vorletzten Commits dieser Datei als neuen Commit schreiben (nichts wird gelöscht).
async function restore(key, env, deps, session) {
  if (!gh.configured(env)) return json({ error: "GitHub-Schlüssel fehlt." }, 503);
  const c = CONTENT[key];
  try {
    const h = await gh.history(env, c.path, 2);
    if (h.length < 2) return json({ error: "Keine vorige Fassung vorhanden." }, 400);
    const prev = await gh.getFile(env, c.path, h[1].sha);
    const current = await gh.getFile(env, c.path);
    if (prev && studioInhalt(key) && !studioFassung(prev.content)) return json({ error: "Diese Fassung stammt aus Gochs früherer Rolle. Wählen Sie eine Fassung mit Studiowissen." }, 409);
    if (!prev) return json({ error: "Vorige Fassung nicht lesbar." }, 400);
    await gh.putFile(env, c.path, prev.content, `Dashboard: ${c.title} – vorige Fassung wiederhergestellt`, current && current.sha);
    await cache(env, key, prev.content, session.email);
  } catch (e) { return json({ error: e.message }, 502); }
  return json(await state(env, deps));
}

async function cache(env, key, md, by) {
  await env.USAGE.put(inhaltKey(key), md);
  await env.USAGE.put(inhaltKey(key) + ":meta", JSON.stringify({ at: new Date().toISOString(), by }));
  if (studioInhalt(key)) await env.USAGE.delete(studioKey("checked")).catch(() => {});
}

// ---------- Blog: Beiträge und Schalter, gebaut vom Worker (src/blog.js), gespeichert als ein Commit ----------

async function blogApi(api, request, env, deps, session, url) {
  if (!gh.configured(env)) return json({ error: "GitHub-Schlüssel fehlt – der Blog braucht das Repository." }, 503);
  try {
    if (api === "blog" && request.method === "GET") return json(await blogState(env));
    if (api === "blog/settings" && request.method === "PUT") {
      const settings = blog.validateSettings(await readJson(request));
      const current = await loadBlog(env);
      const r = await rebuild(env, { ...current, settings }, [{ path: blog.SETTINGS_PATH, content: blog.composeSettings(settings) }],
        `Redaktion: Blog ${settings.enabled ? "eingeschaltet" : "ausgeschaltet"} – „${settings.title.de}“`);
      return json({ ...(await blogState(env, r)), note: r.visible ? "Veröffentlicht – der Blog ist auf der Website sichtbar, sobald GitHub Pages gebaut hat (etwa eine Minute)." : "Gespeichert – der Blog bleibt auf der Website verborgen." });
    }
    if (api === "blog/post" && request.method === "GET") {
      const slug = blog.existingSlug(url.searchParams.get("slug"));
      const f = slug ? await gh.getFile(env, `${blog.POSTS_DIR}/${slug}.md`) : null;
      if (!f) return json({ error: "Beitrag nicht gefunden." }, 404);
      const h = await gh.history(env, `${blog.POSTS_DIR}/${slug}.md`, 2);
      return json({ post: blog.parsePost(f.content, slug), hasPrev: h.length > 1, historyUrl: gh.historyUrl(env, `${blog.POSTS_DIR}/${slug}.md`) });
    }
    if (api === "blog/preview" && request.method === "POST") {
      const f = await readJson(request);
      const post = { slug: "vorschau", title: String(f.title || "Ohne Titel").slice(0, 120), date: /^\d{4}-\d{2}-\d{2}$/.test(f.date || "") ? f.date : new Date().toISOString().slice(0, 10),
        lang: f.lang === "en" ? "en" : "de", status: "draft", summary: String(f.summary || "").slice(0, 300), body: String(f.body || "").slice(0, 40000) };
      const { settings, posts } = await loadBlog(env);
      const partner = posts.find(p => p.slug === f.translation && p.lang !== post.lang && p.status === "published");
      return json({ html: blog.renderPostPage(post, settings, env.SITE_URL, env.SITE_URL, [], partner?.slug) });
    }
    if (api === "blog/post" && request.method === "PUT") {
      const body = await readJson(request);
      const current = await loadBlog(env);
      const post = blog.validatePost(body, current.posts.map(p => p.slug));
      const previous = current.posts.find(p => p.slug === post.slug);
      if ((body.slug && !previous) || (body.expectedTranslation !== undefined && (previous?.translation || "") !== body.expectedTranslation)) {
        return json({ error: "Der Beitrag oder seine Sprachfassung wurde geändert. Bitte den Beitrag neu öffnen." }, 409);
      }
      const isNew = !previous;
      const translation = body.translation ?? (previous?.lang === post.lang ? previous.translation : "");
      const r = await rebuildPost(env, current, post.slug, post, translation,
        `Redaktion: Beitrag „${post.title}“ ${post.status === "published" ? "veröffentlicht" : "als Entwurf gespeichert"}`);
      const note = post.status === "published" ? (r.visible ? "Veröffentlicht – auf der Website in etwa einer Minute." : "Veröffentlicht, aber der Blog ist ausgeschaltet – oben einschalten, damit er erscheint.")
        : "Als Entwurf gespeichert – nicht auf der Website." + (isNew ? "" : " Eine frühere veröffentlichte Fassung ist damit offline.");
      return json({ ...(await blogState(env, r)), slug: post.slug, note });
    }
    if (api === "blog/post" && request.method === "DELETE") {
      const slug = blog.existingSlug((await readJson(request)).slug);
      const current = await loadBlog(env);
      const post = current.posts.find(p => p.slug === slug);
      if (!post) return json({ error: "Beitrag nicht gefunden." }, 404);
      const r = await rebuildPost(env, current, slug, null, "",
        `Redaktion: Beitrag „${post.title}“ gelöscht`);
      return json({ ...(await blogState(env, r)), note: "Gelöscht. Im Verlauf auf GitHub bleibt der Text erhalten." });
    }
    if (api === "blog/images" && request.method === "GET") return json({ images: await listImages(env) });
    if (api === "blog/image" && request.method === "POST") {
      const body = await readJson(request);
      const img = checkImage(body);
      const base = blog.slugify(String(body.name || "bild").replace(/\.[a-z0-9]+$/i, "")).slice(0, 40) || "bild";
      if (body.card) { // Vorschaubild-Karte eines Beitrags: fester Name, darf ersetzt werden, Seiten werden mitgebaut (og:image)
        const slug = String(body.card);
        const current = await loadBlog(env);
        if (!current.posts.some(p => p.slug === slug)) return json({ error: "Beitrag nicht gefunden." }, 400);
        if (img.ext !== "jpg") return json({ error: "Die Karte muss ein JPEG sein." }, 400);
        const name = `${blog.CARD_PREFIX}${slug}.jpg`;
        const r = await rebuild(env, current, [{ path: `${blog.IMAGES_DIR}/${name}`, base64: img.base64 }], `Redaktion: Vorschaubild „${name}“ gespeichert`, [name]);
        return json({ name, images: await listImages(env), commit: r.commit ? r.commit.url : null });
      }
      const existing = (await listImages(env)).map(i => i.name);
      let name = `${base}.${img.ext}`, n = 2;
      while (existing.includes(name)) name = `${base}-${n++}.${img.ext}`;
      const c = await gh.commitFiles(env, [{ path: `${blog.IMAGES_DIR}/${name}`, base64: img.base64 }], `Redaktion: Bild „${name}“ hochgeladen`);
      return json({ name, markdown: `![${String(body.alt || "").replace(/[\[\]]/g, "").slice(0, 120)}](bilder/${name})`, images: await listImages(env), commit: c.url });
    }
    if (api === "blog/image" && request.method === "DELETE") {
      const name = String((await readJson(request)).name || "");
      if (!/^[a-z0-9._-]+$/i.test(name)) return json({ error: "Ungültig." }, 400);
      const used = (await loadBlog(env)).posts.filter(p => blog.imagesUsed(p.body).includes(name));
      if (used.length) return json({ error: `Das Bild wird noch verwendet: „${used[0].title}“. Erst dort entfernen.` }, 400);
      await gh.commitFiles(env, [{ path: `${blog.IMAGES_DIR}/${name}`, delete: true }], `Redaktion: Bild „${name}“ gelöscht`);
      return json({ images: await listImages(env) });
    }
    if (api === "blog/post/restore" && request.method === "POST") {
      const slug = blog.existingSlug((await readJson(request)).slug);
      const path = `${blog.POSTS_DIR}/${slug}.md`;
      const h = await gh.history(env, path, 2);
      if (h.length < 2) return json({ error: "Keine vorige Fassung vorhanden." }, 400);
      const prev = await gh.getFile(env, path, h[1].sha);
      if (!prev) return json({ error: "Vorige Fassung nicht lesbar." }, 400);
      const post = blog.parsePost(prev.content, slug);
      const current = await loadBlog(env);
      const currentPost = current.posts.find(p => p.slug === slug);
      const translation = currentPost?.lang === post.lang ? currentPost.translation : "";
      const r = await rebuildPost(env, current, slug, post, translation,
        `Redaktion: Beitrag „${post.title}“ – vorige Fassung wiederhergestellt`, prev.content);
      return json({ ...(await blogState(env, r)), slug, note: "Vorige Fassung ist gespeichert." });
    }
  } catch (e) { return json({ error: e.message }, e.status ? 502 : 400); }
  return json({ error: "Nicht gefunden." }, 404);
}

async function listImages(env) {
  return (await gh.listDir(env, blog.IMAGES_DIR)).filter(e => e.type === "file" && /\.(jpe?g|png|webp)$/i.test(e.name))
    .map(e => ({ name: e.name, size: e.size || 0 })).sort((a, b) => a.name < b.name ? -1 : 1);
}
// Bilddaten prüfen: Base64, höchstens 1,5 MB, Typ an den ersten Bytes (JPEG, PNG, WebP) – nicht an der Endung.
function checkImage(body) {
  const data = String(body.data || "").replace(/^data:[^,]*,/, "");
  if (!data || !/^[A-Za-z0-9+/=\s]+$/.test(data)) return fail("Keine Bilddaten erhalten.");
  const bytes = Uint8Array.from(atob(data.replace(/\s/g, "")), c => c.charCodeAt(0));
  if (bytes.length > 1.5 * 1024 * 1024) return fail("Bild zu groß (höchstens 1,5 MB nach dem Verkleinern).");
  if (bytes.length < 100) return fail("Bild zu klein oder leer.");
  const h = [...bytes.slice(0, 12)];
  let ext = null;
  if (h[0] === 0xFF && h[1] === 0xD8 && h[2] === 0xFF) ext = "jpg";
  else if (h[0] === 0x89 && h[1] === 0x50 && h[2] === 0x4E && h[3] === 0x47) ext = "png";
  else if (String.fromCharCode(...h.slice(0, 4)) === "RIFF" && String.fromCharCode(...h.slice(8, 12)) === "WEBP") ext = "webp";
  if (!ext) return fail("Nur JPEG, PNG oder WebP.");
  return { ext, base64: data.replace(/\s/g, "") };
}
function fail(msg) { throw new Error(msg); }

async function loadBlog(env) {
  const head = await gh.branchHead(env);
  const sources = new Map();
  const file = await gh.getFile(env, blog.SETTINGS_PATH);
  const settings = file ? blog.parseSettings(file.content) : { ...blog.DEFAULT_SETTINGS };
  const posts = [];
  for (const e of await gh.listDir(env, blog.POSTS_DIR)) {
    if (e.type !== "file" || !e.name.endsWith(".md")) continue;
    const f = await gh.getFile(env, e.path);
    if (f) {
      const slug = e.name.slice(0, -3);
      posts.push(blog.parsePost(f.content, slug));
      sources.set(slug, f.content);
    }
  }
  return { settings, posts, sources, head };
}

async function rebuildPost(env, current, slug, post, translation, message, restoredSource) {
  const { posts, saved, changedPartners } = blog.editPostPair(current.posts, slug, post, translation);
  const path = `${blog.POSTS_DIR}/${slug}.md`;
  const changes = saved ? [{ path, content: restoredSource ? blog.translationInSource(restoredSource, saved.translation) : blog.composePost(saved) }] : [{ path, delete: true }];
  for (const partner of changedPartners) {
    changes.push({ path: `${blog.POSTS_DIR}/${partner.slug}.md`, content: blog.translationInSource(current.sources.get(partner.slug), partner.translation) });
  }
  return rebuild(env, { ...current, posts }, changes, message);
}

// Aus Einstellungen und Beiträgen alle Seiten neu bauen und zusammen mit den Quelländerungen als ein Commit schreiben.
async function rebuild(env, { settings, posts, head }, sourceChanges, message, extraImages = []) {
  const home = await gh.getFile(env, "index.html");
  if (!home) throw new Error("Startseite (index.html) nicht im Repository gefunden.");
  const [entries, images, seiten] = await Promise.all([gh.listDir(env, "blog"), listImages(env), Promise.all(WERKZEUGE.map(w => gh.getFile(env, werkzeugPfad(w.id)).catch(() => null)))]);
  // Felder der Werkzeugseiten (Datum der Fassung, „Was ist neu“) für Sitemap und Newsletter-Feeds
  const felder = Object.fromEntries(WERKZEUGE.map((w, i) => [w.id, seiten[i] ? werkzeugFelder(seiten[i].content) : null]));
  // Maße der Bilder für width/height (blog/bilder/masse.json, tools/blog-seiten-bauen.mjs); fehlt die Datei, bleiben die Bilder ohne Maße
  const bildMasse = await gh.getFile(env, blog.BILD_MASSE_PATH).then(f => f ? JSON.parse(f.content) : null).catch(() => null);
  const built = blog.buildBlog({ settings, posts, homepage: home.content, siteUrl: blog.siteRoot(env.SITE_URL), images: [...images.map(i => i.name), ...extraImages], werkzeuge: WERKZEUGE, werkzeugFelder: felder, bildMasse,
    existingDirs: entries.filter(e => e.type === "dir").map(e => e.name), existingFiles: entries.filter(e => e.type === "file").map(e => e.name) });
  const changes = [...sourceChanges, ...built.changes];
  const commit = changes.length ? await gh.commitFiles(env, changes, message, head) : null;
  return { ...built, commit, settings, posts };
}

async function blogState(env, r) {
  const { settings, posts } = r || await loadBlog(env);
  const published = posts.filter(p => p.status === "published").length;
  const visible = settings.enabled && published > 0;
  return { settings, visible, published,
    reason: visible ? "" : !settings.enabled ? "Schalter ist aus." : "Kein Beitrag veröffentlicht.",
    posts: posts.map(p => ({ slug: p.slug, title: p.title, date: p.date, lang: p.lang, status: p.status, summary: p.summary, translation: p.translation || "" }))
      .sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0),
    url: blog.siteRoot(env.SITE_URL) + "blog/", historyUrl: gh.historyUrl(env, blog.POSTS_DIR), commit: r && r.commit ? r.commit.url : null };
}

// ---------- Goch: Betrieb (an/aus, Anbieter, Modell, Cache, Testfrage) ----------

const ENDPOINT_ATTR = /data-chat-endpoint="[^"]*"/;
async function gochApi(api, request, env, deps, session) {
  try {
    if (api === "goch" && request.method === "GET") return json(await gochState(env));
    if (api === "goch" && request.method === "PUT") {
      const input = await readJson(request);
      const previous = await cfg.loadSettings(env, true);
      const next = await cfg.saveSettings(env, input, previous);
      let note = "Gespeichert – gilt ab der nächsten Frage.";
      // An/aus auch auf der Seite: ohne Endpunkt öffnet der Vogel kein Gespräch, sondern fliegt wie früher.
      if (next.enabled !== previous.enabled && gh.configured(env)) {
        const home = await gh.getFile(env, "index.html");
        if (home && ENDPOINT_ATTR.test(home.content)) {
          const url = (env.CHAT_ENDPOINT || "https://goch.robin.vision/chat");
          const html = home.content.replace(ENDPOINT_ATTR, `data-chat-endpoint="${next.enabled ? url : ""}"`);
          if (html !== home.content) {
            await gh.putFile(env, "index.html", html, `Redaktion: Goch ${next.enabled ? "eingeschaltet" : "ausgeschaltet"}`, home.sha);
            note = next.enabled ? "Goch ist eingeschaltet – auf der Website in etwa einer Minute wieder da." : "Goch ist ausgeschaltet – der Worker antwortet nicht mehr, und die Website zeigt in etwa einer Minute kein Gespräch mehr.";
          }
        }
      } else if (next.enabled !== previous.enabled) {
        note = next.enabled ? "Goch antwortet wieder." : "Goch antwortet nicht mehr (die Sprechblase bleibt ohne GitHub-Schlüssel sichtbar und zeigt einen Hinweis).";
      }
      return json({ ...(await gochState(env)), note });
    }
    // Seitenwissen (seitenwissen.js): Stand ansehen oder sofort neu einlesen
    if (api === "goch/seitenwissen" && (request.method === "GET" || request.method === "POST")) {
      const w = request.method === "POST" ? await seiten.neuEinlesen(env) : await seiten.laden(env, null);
      if (w && w.error) return json({ error: "Neu einlesen fehlgeschlagen: " + w.error }, 502);
      return json(seiten.stand(w));
    }
    // Hörprobe der Stimme (nur Robin, angemeldet): Voice ID und Modell aus den Feldern, auch ungespeichert; zählt zur Monatsgrenze
    if (api === "goch/stimmprobe" && request.method === "POST") {
      const body = await readJson(request), sp = (await cfg.loadSettings(env, true)).sprache;
      // ohne Eintrag dieselbe Stimme wie auf der Website: die aus Gochs Figurenpaket (figur.json)
      const voiceId = String(body.voiceId || sp.voiceId || (fig.oeffentlicheFigur("goch").stimme || {}).voiceId || "").trim(), modell = String(body.ttsModell || sp.ttsModell || "").trim();
      const lang = body.lang === "en" ? "en" : "de";
      if (!env.ELEVENLABS_API_KEY) return json({ error: "Für die Stimme fehlt das Geheimnis ELEVENLABS_API_KEY im Worker." }, 400);
      if (!/^[A-Za-z0-9]{10,40}$/.test(voiceId)) return json({ error: "Bitte die Voice ID von ElevenLabs eintragen (Voices → Stimme → ID kopieren)." }, 400);
      if (!cfg.TTS_MODELL_ID.test(modell)) return json({ error: "Stimmmodell von ElevenLabs beginnt mit „eleven_“." }, 400);
      const text = String(body.text || PROBESATZ[lang]).replace(/\s+/g, " ").trim().slice(0, 300);
      const stimme = fig.oeffentlicheFigur("goch").stimme || {};
      try {
        const a = await vertonen(env, text, { voiceId, modell, lang, einstellungen: stimme.einstellungen, seed: stimme.seed });
        await zeichenBuchen(env, text.length);
        return json({ ...a, zeichen: text.length, modell });
      } catch (e) { return json({ error: "ElevenLabs: " + String(e.message || e).slice(0, 200) }, 502); }
    }
    if (api === "goch/test" && request.method === "POST") {
      const body = await readJson(request);
      const settings = await cfg.loadSettings(env, true);
      const started = Date.now();
      const r = await deps.testGoch(env, String(body.question || "").slice(0, 600), settings, body.lang === "en" ? "en" : "de");
      return json({ ...r, ms: Date.now() - started, model: r.usage && r.usage.model, provider: settings.provider });
    }
  } catch (e) { return json({ error: e.message }, e.status ? 502 : 400); }
  return json({ error: "Nicht gefunden." }, 404);
}
// Startseite: Schalter der Landschaft – Lesen und Umschalten per Commit. Umgeschaltet werden data-landschaft und
// data-landschaft-satz am <body> und in einem Zug die Bildpfade der Szene: …/bestand/ = ohne Landschaft (kurzer
// Ast, 1153 px breit, Vogel auf Weiß), ohne bestand/ = mit Landschaft (langer Ast, 2800 px, freigestellter Vogel). So steht
// vom ersten Bild an das Richtige in der Seite; landscape.js tauscht nur noch für ?landschaft=an|aus zur Laufzeit.
// Der Ast liegt in assets/, der Vogel seit 23.10.2026 im Figurenpaket figuren/goch/bilder/; beide Ordner werden erkannt.
const LANDSCAPE_ATTR = /data-landschaft="(an|aus)"/;
const LANDSCAPE_SET_ATTR = /data-landschaft-satz="([a-z0-9-]*)"/;
const SCENE = /<button class="scene"[\s\S]*?<\/button>/;
export function applyLandscape(html, wish, satz) {
  const on = wish === "an", bestand = on ? "" : "bestand/";
  let out = html.replace(LANDSCAPE_ATTR, `data-landschaft="${on ? "an" : "aus"}"`);
  if (satz) out = LANDSCAPE_SET_ATTR.test(out) ? out.replace(LANDSCAPE_SET_ATTR, `data-landschaft-satz="${satz}"`) : out.replace(LANDSCAPE_ATTR, m => `${m} data-landschaft-satz="${satz}"`);
  return out
    .replace(/(<link rel="preload" as="image" href=")((?:assets|figuren\/[a-z0-9-]+\/bilder)\/)(?:bestand\/)?((?:vogel|flugpose-[^"]+|ast)\.webp")/g, `$1$2${bestand}$3`) // Vorabladen im <head>
    .replace(SCENE, scene => scene
      .replace(/(src|data-src|data-src-spaet)="((?:assets|figuren\/[a-z0-9-]+\/bilder)\/)(?:bestand\/)?([^"]+)"/g, (_, attr, dir, name) => `${attr}="${dir}${bestand}${name}"`)
      .replace(/(<img src="assets\/(?:bestand\/)?ast\.webp"[^>]*?width=")\d+"/, `$1${on ? 2800 : 1153}"`)
      // Kleinere Fassungen des langen Asts (srcset, 03.12.2026) gibt es nur mit Landschaft; ohne sie ruht die Liste in
      // data-srcset-landschaft, damit der kurze Bestandsast gilt und das Zurückschalten sie unverändert wiederherstellt.
      .replace(on ? / data-srcset-landschaft="/g : / srcset="/g, on ? ` srcset="` : ` data-srcset-landschaft="`));
}
async function siteState(env) {
  let landschaft = null, satz = null;
  if (gh.configured(env)) { try { const home = await gh.getFile(env, "index.html"); const m = home && home.content.match(LANDSCAPE_ATTR); landschaft = m ? m[1] : null; const n = home && home.content.match(LANDSCAPE_SET_ATTR); satz = n ? n[1] : land.DEFAULT_SLUG; } catch {} }
  return { landschaft, satz, url: env.SITE_URL || "" };
}
async function siteApi(request, env) {
  try {
    if (request.method === "GET") return json(await siteState(env));
    if (request.method === "PUT") {
      const body = await readJson(request), wish = body.landschaft === "an" ? "an" : "aus";
      if (!gh.configured(env)) return json({ error: "Veröffentlichen ist ohne GitHub-Schlüssel nicht möglich." }, 400);
      const sets = await land.listSets(env), current = await siteState(env);
      const satz = typeof body.satz === "string" && sets.some(s => s.slug === body.satz) ? body.satz : (current.satz || land.DEFAULT_SLUG);
      if (wish === "an" && !sets.some(s => s.slug === satz)) return json({ error: "Diese Landschaft gibt es nicht (mehr)." }, 400);
      const home = await gh.getFile(env, "index.html");
      if (!home || !LANDSCAPE_ATTR.test(home.content) || !SCENE.test(home.content)) return json({ error: "Schalter data-landschaft oder Szene (Vogel und Ast) auf der Startseite nicht gefunden." }, 400);
      const html = applyLandscape(home.content, wish, satz), name = (sets.find(s => s.slug === satz) || {}).name || satz;
      let note = wish === "an" ? `Die Landschaft „${name}“ ist schon an.` : "Die Landschaft ist schon aus.";
      if (html !== home.content) {
        await gh.putFile(env, "index.html", html, wish === "an" ? `Redaktion: Landschaft „${name}“ eingeschaltet` : "Redaktion: Landschaft ausgeschaltet", home.sha);
        note = wish === "an" ? `Landschaft „${name}“ eingeschaltet – auf der Website in etwa einer Minute zu sehen.` : "Landschaft ausgeschaltet – die Website zeigt in etwa einer Minute wieder die Fassung ohne Landschaft.";
      }
      return json({ ...(await siteState(env)), note });
    }
  } catch (e) { return json({ error: e.message }, e.status ? 502 : 400); }
  return json({ error: "Nicht gefunden." }, 404);
}
// Landschaften: Bestand lesen, Satz anlegen/ändern/löschen, Ebenen speichern/entfernen (Bilder kommen fertig aus dem Browser).
async function landscapesApi(api, request, env) {
  try {
    const body = request.method === "GET" ? {} : await readJson(request);
    if (api === "landschaften" && request.method === "GET") {
      const site = await siteState(env);
      const std = landscapeDefaults();
      return json({ ...site, landschaften: await land.listSets(env), standard: std.set, sizes: std.sizes, budgets: std.budgets });
    }
    if (!gh.configured(env)) return json({ error: "Ohne GitHub-Schlüssel kann die Redaktion keine Landschaften speichern." }, 400);
    if (api === "landschaften/satz" && request.method === "PUT") return json(await land.saveSet(env, body));
    if (api === "landschaften/satz" && request.method === "DELETE") return json(await land.deleteSet(env, body.slug, (await siteState(env)).satz));
    if (api === "landschaften/ebene" && request.method === "POST") return json(await land.saveLayer(env, body));
    if (api === "landschaften/ebene" && request.method === "DELETE") return json(await land.deleteLayer(env, body));
  } catch (e) { return json({ error: e.message }, e.status === 400 ? 400 : e.status ? 502 : 400); }
  return json({ error: "Nicht gefunden." }, 404);
}
function landscapeDefaults() {
  const l = land.landscape;
  return { set: l.normalizeSet(null), sizes: Object.fromEntries(Object.entries(l.LAYERS).map(([k, v]) => [k, v.sizes])), budgets: Object.fromEntries(Object.entries(l.LAYERS).map(([k, v]) => [k, v.budget])) };
}
async function gochState(env) {
  const settings = await cfg.loadSettings(env, true);
  let pageOn = null;
  if (gh.configured(env)) { try { const home = await gh.getFile(env, "index.html"); const m = home && home.content.match(ENDPOINT_ATTR); pageOn = m ? /https?:/.test(m[0]) : null; } catch {} }
  return { settings: cfg.publicSettings(settings, env), status: await cfg.readStatus(env), models: cfg.ANTHROPIC_MODELS, providers: cfg.PROVIDERS,
    pageOn, keys: { anthropic: !!env.ANTHROPIC_API_KEY, custom: !!env.CUSTOM_API_KEY, workersAi: !!env.AI },
    sprache: { stimme: await stimmeMonat(env), hoeren: await hoerenTag(env), ttsModelle: TTS_MODELLE,
      keys: { elevenlabs: !!env.ELEVENLABS_API_KEY, ai: !!env.AI } } };
}

// Messegeräte (src/kiosk.js): Nachweis nur beim Anlegen oder Erneuern sichtbar, gespeichert nur als Hash
async function geraeteApi(api, request, env) {
  const liste = async () => Promise.all((await kiosk.geraete(env)).map(async g => ({ ...g, stand: env.GERAETE ? await kiosk.geraetStand(env, g.id) : null })));
  try {
    if (api === "geraete" && request.method === "GET") return json({ geraete: await liste(), mtls: env.KIOSK_MTLS === "an" });
    if (api === "geraete" && request.method === "PUT") { const r = await kiosk.speichereGeraet(env, await readJson(request)); return json({ geraete: await liste(), token: r.token }); }
    if (api === "geraete/geheimnis" && request.method === "POST") { const r = await kiosk.speichereGeraet(env, { id: (await readJson(request)).id }, true); return json({ geraete: await liste(), token: r.token }); }
    if (api === "geraete" && request.method === "DELETE") { await kiosk.loescheGeraet(env, (await readJson(request)).id); return json({ geraete: await liste() }); }
  } catch (e) { return json({ error: e.message }, 400); }
  return json({ error: "Nicht gefunden." }, 404);
}

// Figuren für Vorführungen (Kunden): nur KV, nie GitHub (src/figuren.js)
async function figurenApi(request, env) {
  try {
    if (request.method === "GET") return json({ figuren: await fig.kundenfiguren(env) });
    if (request.method === "PUT") { await fig.speichereKundenfigur(env, await readJson(request)); return json({ figuren: await fig.kundenfiguren(env) }); }
    if (request.method === "DELETE") { await fig.loescheKundenfigur(env, (await readJson(request)).id); return json({ figuren: await fig.kundenfiguren(env) }); }
  } catch (e) { return json({ error: e.message }, 400); }
  return json({ error: "Nicht gefunden." }, 404);
}

// ---------- Helfer ----------

async function readJson(request) { try { return await request.json(); } catch { return {}; } }
function parseMeta(raw) { try { return raw ? JSON.parse(raw) : null; } catch { return null; } }
async function sha256(s) { return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))); }
function hex(bytes) { return [...bytes].map(b => b.toString(16).padStart(2, "0")).join(""); }
function json(obj, status = 200, extra = {}) {
  return new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra } });
}
function text(s, status = 200) { return new Response(s, { status, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } }); }
function html(s, env) {
  let site = ""; try { site = env && env.SITE_URL ? " " + new URL(env.SITE_URL).origin : ""; } catch {} // Vorschau der Startseite (Landschaften) im Rahmen
  return new Response(s, { status: 200, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store",
    "x-frame-options": "DENY", "referrer-policy": "no-referrer", "x-robots-tag": "noindex, nofollow",
    "content-security-policy": `default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; img-src 'self' https: blob:; media-src blob:; font-src https:; frame-src 'self' about: https://www.youtube-nocookie.com${site}; form-action 'none'; base-uri 'none'` } });
}

// ---------- Seiten ----------

const STYLE = `
:root{--paper:#F6F1E8;--ink:#2B2A28;--muted:#7A736A;--copper:#B06A3B;--line:#E2D9CB;--card:#FFFDF9;--ok:#4C7A4C;--warn:#A63D2F}
*{box-sizing:border-box}[hidden]{display:none!important}body{margin:0;background:var(--paper);color:var(--ink);font:15px/1.5 -apple-system,"Helvetica Neue",Arial,sans-serif}
main{max-width:920px;margin:0 auto;padding:28px 18px 60px}h1{font:600 22px/1.2 Georgia,"Times New Roman",serif;letter-spacing:.06em;margin:0 0 4px}
h2{font:600 17px/1.3 Georgia,serif;margin:0 0 10px}.sub{color:var(--muted);margin:0 0 24px}
section{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:18px;margin:0 0 18px}
label{display:block;font-size:13px;color:var(--muted);margin:10px 0 4px}textarea,input{width:100%;font:inherit;padding:8px 10px;border:1px solid var(--line);border-radius:6px;background:#fff;color:var(--ink)}
textarea{min-height:220px;resize:vertical;font-family:ui-monospace,Menlo,monospace;font-size:13px;line-height:1.45}
.row{display:grid;gap:14px;grid-template-columns:1fr 1fr}@media(max-width:720px){.row{grid-template-columns:1fr}}
button{font:inherit;padding:8px 14px;border-radius:999px;border:1px solid var(--copper);background:var(--copper);color:#fff;cursor:pointer}
button.quiet{background:transparent;color:var(--ink);border-color:var(--line)}button:disabled{opacity:.5;cursor:default}
.bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:12px}.note{font-size:13px;color:var(--muted)}
.msg{font-size:14px;margin-left:auto}.msg.ok{color:var(--ok)}.msg.warn{color:var(--warn)}
table{width:100%;border-collapse:collapse;font-size:13px}th,td{text-align:left;padding:6px 6px;border-bottom:1px solid var(--line);vertical-align:top}
td input{padding:6px 8px;font-size:13px}.x{border:0;background:none;color:var(--muted);cursor:pointer;font-size:16px;padding:4px 8px}
.stats{display:grid;gap:12px;grid-template-columns:repeat(3,1fr)}@media(max-width:720px){.stats{grid-template-columns:1fr}}
.stat{border:1px solid var(--line);border-radius:8px;padding:12px}.stat b{display:block;font:600 26px/1.1 Georgia,serif}.stat span{font-size:13px;color:var(--muted)}
.days{display:flex;gap:3px;align-items:flex-end;height:48px;margin-top:8px}.days i{flex:1;background:var(--copper);opacity:.75;border-radius:2px 2px 0 0;min-height:2px}
ul.q{list-style:none;padding:0;margin:0}ul.q li{display:flex;gap:10px;align-items:baseline;padding:6px 0;border-bottom:1px solid var(--line)}ul.q li:last-child{border:0}
ul.q .n{min-width:36px;color:var(--muted);font-variant-numeric:tabular-nums}ul.q .lang{font-size:11px;color:var(--muted);border:1px solid var(--line);border-radius:4px;padding:0 4px}
.src{font-size:12px;color:var(--muted)}.src b{color:var(--ink);font-weight:500}
.login{max-width:420px;margin:12vh auto 0}
.tools{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:0 0 6px}.tools button{padding:4px 11px;font-size:13px;background:#fff;color:var(--ink);border-color:var(--line)}.tools button:hover{border-color:var(--copper)}
.box{margin:12px 0 0;padding:12px 14px 14px;border:1px dashed var(--line);border-radius:8px}.box h3{font:600 14px/1.3 Georgia,serif;margin:0}.box .note{margin:2px 0 0}.box label{margin:8px 0 3px}.box .bar{margin-top:10px}
.boxes{display:grid;gap:12px;grid-template-columns:1fr 1fr}@media(max-width:720px){.boxes{grid-template-columns:1fr}}
.draft{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:8px 0 0;padding:8px 12px;border:1px solid #E6C9A8;background:#FBF3E9;border-radius:8px;font-size:13px}
body.editing main,body.lediting main{max-width:1380px}
.led{display:grid;gap:18px;grid-template-columns:minmax(0,1fr) minmax(320px,50%);align-items:start}.led .pv{grid-area:auto;height:calc(100vh - 24px);min-height:520px;overflow:hidden}.led .pv iframe.desk{width:1280px;flex:none;transform-origin:0 0}.led .pv iframe.phone{width:390px;margin:0 auto;flex:1}@media(max-width:1099px){.led{grid-template-columns:1fr}.led .pv{position:static;height:520px}}
#lsky td{padding:3px 6px;border:0}#lsky input[type=color]{width:44px;height:30px;padding:2px}#lsec .lang{font-size:11px;color:var(--muted);border:1px solid var(--line);border-radius:4px;padding:0 4px;vertical-align:middle}
.ed{display:grid;gap:18px;grid-template-columns:minmax(0,1fr) minmax(320px,46%);grid-template-areas:"a pv" "b pv";align-items:start}
.ed.nopv{grid-template-columns:1fr;grid-template-areas:"a" "b"}.ed.nopv .pv{display:none}
.ed-a{grid-area:a;min-width:0}.ed-b{grid-area:b;min-width:0}.pv{grid-area:pv;position:sticky;top:12px;display:flex;flex-direction:column;height:calc(100vh - 24px);min-height:480px}
.pvbar{display:flex;gap:8px;align-items:center;font-size:13px;color:var(--muted);margin:0 0 6px}.pvbar button{padding:3px 10px;font-size:12px}
.pv iframe{flex:1;width:100%;border:1px solid var(--line);border-radius:8px;background:#fff;min-height:0}
@media(max-width:1099px){body.editing main{max-width:920px}.ed{grid-template-columns:1fr;grid-template-areas:"a" "pv" "b"}.pv{position:static;height:520px}}
.ytp{display:flex;gap:10px;align-items:center;margin-top:8px;font-size:13px;color:var(--muted)}.ytp img{width:96px;height:54px;object-fit:cover;border-radius:4px;background:#eee}
`;

const LOGIN = `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Redaktion – Anmeldung</title><style>${STYLE}</style></head>
<body><main class="login"><h1>REDAKTION</h1><p class="sub" id="sub">robinjameslewis</p>
<section id="step1" hidden><p class="note" style="margin:0 0 6px">Noch kein Passkey eingerichtet – Erstzugang mit Einmal-Code. Der Code geht an Robins hinterlegte Adresse.</p>
<div class="bar" style="margin:0"><button id="send" autofocus>Code schicken</button><span class="msg" id="m1"></span></div></section>
<section id="step2" hidden><label for="code">Code aus der E-Mail (sechs Ziffern, zehn Minuten gültig)</label><input id="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6">
<div class="bar"><button id="go">Weiter</button><button class="quiet" id="again">Neuen Code</button><span class="msg" id="m2"></span></div></section>
<section id="step3" hidden><p class="note" style="margin:0 0 6px">Anmeldung mit deinem Gerät: Face ID, Touch ID oder Gerätecode.</p>
<div class="bar" style="margin:0"><button id="pass">Mit Passkey anmelden</button><span class="msg" id="m3"></span></div></section>
<script>
const $=id=>document.getElementById(id);
const bu={enc:b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\\+/g,'-').replace(/\\//g,'_').replace(/=+$/,''),dec:s=>{s=s.replace(/-/g,'+').replace(/_/g,'/');s+='='.repeat((4-s.length%4)%4);return Uint8Array.from(atob(s),c=>c.charCodeAt(0));}};
async function post(p,b){const r=await fetch(p,{method:'POST',headers:{'content-type':'application/json','x-goch-admin':'1'},body:JSON.stringify(b||{})});return {ok:r.ok,...(await r.json().catch(()=>({})))};}
function show(n){for(const k of [1,2,3])$('step'+k).hidden=k!==n;}
$('send').onclick=async()=>{$('send').disabled=true;await post('/admin/login',{});show(2);$('code').focus();};
$('again').onclick=()=>{show(1);$('send').disabled=false;$('m2').textContent='';};
$('go').onclick=async()=>{const r=await post('/admin/verify',{code:$('code').value});if(!r.ok){$('m2').className='msg warn';$('m2').textContent=r.error||'Fehler';return;}location.reload();};
$('code').onkeydown=e=>{if(e.key==='Enter')$('go').click();};
$('pass').onclick=async()=>{$('m3').textContent='';try{if(!window.PublicKeyCredential)throw new Error('Dieser Browser kann keine Passkeys.');const o=await post('/admin/passkey/login/options');if(!o.ok)throw new Error(o.error||'Fehler');
 const cred=await navigator.credentials.get({publicKey:{challenge:bu.dec(o.challenge),rpId:o.rpId,userVerification:o.userVerification,timeout:o.timeout,allowCredentials:o.allowCredentials.map(c=>({type:c.type,id:bu.dec(c.id),transports:c.transports}))}});
 const r=await post('/admin/passkey/login',{cid:o.cid,id:cred.id,clientDataJSON:bu.enc(cred.response.clientDataJSON),authenticatorData:bu.enc(cred.response.authenticatorData),signature:bu.enc(cred.response.signature)});
 if(!r.ok)throw new Error(r.error||'Fehler');location.reload();}catch(e){$('m3').className='msg warn';$('m3').textContent=e.name==='NotAllowedError'?'Abgebrochen oder abgelehnt.':e.message;}};
fetch('/admin/login/mode').then(r=>r.json()).then(m=>{if(m.passkey){show(3);$('pass').focus();}else{show(1);$('send').focus();}}).catch(()=>{show(1);});
</script></main></body></html>`;

export const PAGE = `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Redaktion · robinjameslewis</title><style>${STYLE}</style></head>
<body><main>
<div style="display:flex;justify-content:space-between;align-items:baseline;gap:12px"><h1>REDAKTION</h1><button class="quiet" id="logout">Abmelden</button></div>
<p class="sub">Inhalte der Website robinjameslewis. Was du hier veröffentlichst, wird als Änderung im Repository gespeichert und ist innerhalb einer Minute live.</p>
<p class="note" id="ghnote" hidden style="border:1px solid var(--warn);border-radius:8px;padding:10px 12px;color:var(--warn)"></p>

<section id="sec"><h2>Sicherheit</h2><p class="note" id="secnote"></p><ul class="q" id="keys"></ul>
<div class="bar"><input id="keyname" placeholder="Name, z. B. MacBook oder iPhone" style="max-width:260px"><button id="addKey">Passkey einrichten</button><span class="msg" id="mK"></span></div>
<p class="note">Ein Passkey liegt in deinem iCloud-Schlüsselbund und gilt damit auf Mac und iPhone. Sobald einer eingerichtet ist, meldet nur noch der Passkey an – der E-Mail-Code ist dann abgeschaltet, wer nur dein Postfach hat, kommt nicht herein. Richte einen zweiten als Ersatz ein (anderes Gerät oder Sicherheitsschlüssel). Sind alle Geräte weg, hilft der Notausgang im Terminal (README).</p></section>

<section><h2>Blog</h2><p class="src" id="bsrc"></p>
<label style="display:flex;gap:8px;align-items:center;font-size:15px;color:var(--ink);margin:12px 0 4px"><input type="checkbox" id="benabled" style="width:auto;margin:0"> Blog auf der Website anzeigen</label>
<p class="note" style="margin:0 0 6px">Der Blog erscheint nur, wenn dieser Schalter an ist <b>und</b> mindestens ein Beitrag veröffentlicht ist. Dann bekommt die Startseite oben links einen Verweis.</p>
<div class="row"><div><label for="btde">Titel Deutsch</label><input id="btde"></div><div><label for="bten">Title English</label><input id="bten"></div></div>
<div class="row"><div><label for="bide">Einleitungssatz Deutsch (optional)</label><input id="bide"></div><div><label for="bien">Intro sentence English (optional)</label><input id="bien"></div></div>
<div class="bar"><button id="bsave">Einstellungen veröffentlichen</button><a class="note" id="bopen" target="_blank" rel="noopener">Blog ansehen</a><span class="msg" id="mB"></span></div>
<h2 style="margin-top:26px">Beiträge</h2><ul class="q" id="bposts"></ul><p class="note" id="bnote"></p>
<div class="bar"><button class="quiet" id="bnew">+ Neuer Beitrag</button></div>
<div id="beditor" hidden style="margin-top:16px;border-top:1px solid var(--line);padding-top:8px"><div class="ed" id="ed"><div class="ed-a">
<div class="row"><div><label for="ptitle">Titel</label><input id="ptitle" maxlength="120"></div><div><label for="pdate">Datum</label><input id="pdate" type="date" style="max-width:200px"></div></div>
<div class="row"><div><label for="plang">Sprache</label><select id="plang" style="width:100%;font:inherit;padding:8px 10px;border:1px solid var(--line);border-radius:6px;background:#fff"><option value="de">Deutsch</option><option value="en">English</option></select></div>
<div><label for="pstatus">Status</label><select id="pstatus" style="width:100%;font:inherit;padding:8px 10px;border:1px solid var(--line);border-radius:6px;background:#fff"><option value="draft">Entwurf (nicht auf der Website)</option><option value="published">Veröffentlicht</option></select></div></div>
<label for="ptranslation">Andere Sprachfassung (optional)</label>
<select id="ptranslation" aria-describedby="ptranslation-hint"></select>
<p class="note" id="ptranslation-hint">Speichern Sie zuerst einen Beitrag. Wählen Sie ihn beim zweiten als Sprachfassung aus. Der Link erscheint, sobald beide veröffentlicht sind.</p>
<label for="psummary">Kurzfassung (ein, zwei Sätze – steht in der Liste und im RSS)</label><input id="psummary" maxlength="300">
<label for="pbody">Text</label>
<div class="tools" role="toolbar" aria-label="Formatierung" id="ptools"><button type="button" data-t="h" title="Zwischenüberschrift">Überschrift</button><button type="button" data-t="b" title="Fett (⌘B)"><b>Fett</b></button><button type="button" data-t="i" title="Kursiv (⌘I)"><i>Kursiv</i></button><button type="button" data-t="ul" title="Aufzählung">• Aufzählung</button><button type="button" data-t="ol" title="Nummerierung">1. Nummerierung</button><button type="button" data-t="q" title="Zitat">„ Zitat</button><button type="button" data-t="a" title="Link im Satz (⌘K)">Link</button><button type="button" data-t="hr" title="Trennlinie">— Linie</button><span class="note" id="pcount" style="margin-left:auto"></span></div>
<div id="plink" hidden class="box" style="margin:0 0 8px"><h3>Link im Satz</h3><div class="bar" style="margin-top:6px"><input id="platext" placeholder="Linktext" style="flex:1;min-width:140px"><input id="plaurl" placeholder="https://…" style="flex:2;min-width:220px"><button type="button" class="quiet" id="plaok">Link einfügen</button><button type="button" class="x" id="plax" title="Schließen">×</button><span class="msg" id="mLa"></span></div></div>
<textarea id="pbody" style="min-height:360px;font-family:inherit;font-size:15px" spellcheck="true"></textarea>
<div id="pdraft" hidden class="draft"><span style="flex:1" id="pdrafttext"></span><button type="button" class="quiet" id="pdraftuse" style="padding:4px 12px;font-size:13px">Wiederherstellen</button><button type="button" class="quiet" id="pdraftdrop" style="padding:4px 12px;font-size:13px">Verwerfen</button></div>
<p class="note">Absätze durch eine Leerzeile trennen. Text markieren und oben auf einen Knopf drücken – oder tippen: <code>**fett**</code>, <code>*kursiv*</code>, <code>## Überschrift</code>, <code>- Punkt</code>, <code>1. Punkt</code>, <code>&gt; Zitat</code>, <code>[Text](https://…)</code>. Mehr nicht – und nichts davon kann die Seite kaputtmachen. Bild, Karte und Video landen an der Cursorstelle.</p>
</div><div class="ed-b">
<div class="box"><h3>Bild</h3><p class="note">Wird im Browser auf höchstens 1600 Pixel verkleinert und ohne Aufnahmedaten (Ort, Kamera) gespeichert.</p>
<div class="bar"><label class="quiet" style="display:inline-block;margin:0;padding:8px 14px;border:1px solid var(--line);border-radius:999px;cursor:pointer;color:var(--ink);font-size:15px">Bild hochladen<input id="pimg" type="file" accept="image/jpeg,image/png,image/webp" hidden></label>
<input id="palt" placeholder="Bildbeschreibung (für Menschen, die das Bild nicht sehen)" style="flex:1;min-width:200px"><span class="msg" id="mI"></span></div>
<p class="note" style="margin-top:10px">Vorhandene Bilder:</p><div id="pimgs" style="display:flex;flex-wrap:wrap;gap:8px;margin-top:6px"></div></div>
<div class="boxes">
<div class="box"><h3>Verweis-Karte</h3><p class="note">LinkedIn-Beitrag, Instagram, Artikel: eine Karte mit Titel und einem Satz, die auf die fremde Seite führt. Fremde Dienste werden dabei nicht geladen.</p>
<label for="prurl">Adresse</label><input id="prurl" placeholder="https://www.linkedin.com/posts/…" inputmode="url">
<label for="prtitle">Titel</label><input id="prtitle" placeholder="Titel des Beitrags oder Artikels" maxlength="160">
<label for="prtext">Ein Satz dazu (optional)</label><input id="prtext" placeholder="Warum das lesenswert ist" maxlength="300">
<div class="bar"><button type="button" class="quiet" id="prok">Karte einfügen</button><span class="msg" id="mR"></span></div></div>
<div class="box"><h3>YouTube-Video</h3><p class="note">Auf der Seite erscheint ein Platzhalter; der Player lädt erst, wenn jemand klickt (steht so im Datenschutz).</p>
<label for="pyurl">Adresse des Videos</label><input id="pyurl" placeholder="https://www.youtube.com/watch?v=… oder https://youtu.be/…" inputmode="url">
<label for="pytitle">Titel (optional)</label><input id="pytitle" placeholder="Titel des Videos" maxlength="160">
<div class="ytp" id="pyprev" hidden><img id="pyimg" alt=""><span id="pytext"></span></div>
<div class="bar"><button type="button" class="quiet" id="pyok">Video einfügen</button><span class="msg" id="mY"></span></div></div>
</div>
<p class="note" id="pslug"></p>
<div class="bar"><button id="bpsave">Speichern</button><button class="quiet" id="bpvshow" hidden>Vorschau anzeigen</button><button class="quiet" id="bprev">Vorige Fassung</button><button class="quiet" id="bdel">Löschen</button><a class="note" id="bhist" target="_blank" rel="noopener">Verlauf</a><button class="quiet" id="bcancel">Schließen</button><span class="msg" id="mP"></span></div>
<div class="boxes" id="pshare" hidden><div class="box"><h3>Auf LinkedIn teilen</h3><p class="note">Öffnet LinkedIn am Rechner mit diesem Text; dort siehst du die Vorschau und klickst „Posten“. Auf dem Handy übergibt LinkedIn nur den Link – dann „Text kopieren“ und einfügen. Titel, Kurzfassung und das erste Bild des Beitrags liefert die Seite als Vorschau mit.</p>
<label for="pstext">Text für LinkedIn</label><textarea id="pstext" style="min-height:96px;font-family:inherit;font-size:14px"></textarea>
<div class="bar"><button type="button" class="quiet" id="pshareli">Auf LinkedIn teilen</button><button type="button" class="quiet" id="pscopy">Text kopieren</button><span class="note" id="psurl" style="word-break:break-all"></span><span class="msg" id="mS"></span></div></div>
<div class="box"><h3>Auf Instagram teilen</h3><p class="note">Instagram nimmt von Webseiten nichts entgegen und macht Links im Text nicht anklickbar. Der Weg: ein Bild plus Text – den Link trägt dein Profil. Das Bild entsteht hier aus Titel und Datum im Stil der Seite.</p>
<canvas id="pcard" width="1080" height="1080" style="width:100%;max-width:300px;aspect-ratio:1;display:block;margin-top:10px;border:1px solid var(--line);border-radius:6px;background:#F3EFE5"></canvas>
<label for="pitext">Text für Instagram</label><textarea id="pitext" style="min-height:96px;font-family:inherit;font-size:14px"></textarea>
<div class="bar"><button type="button" class="quiet" id="pidown">Bild herunterladen</button><button type="button" class="quiet" id="picopy">Text kopieren</button><button type="button" class="quiet" id="pishare" hidden>Teilen …</button><button type="button" class="quiet" id="piopen">Instagram öffnen</button><span class="msg" id="mIg"></span></div>
<p class="note" style="margin-top:10px">Dasselbe Bild dient als Vorschaubild bei LinkedIn, WhatsApp und Signal, wenn der Beitrag kein eigenes Bild hat: <button type="button" class="quiet" id="picard" style="padding:2px 10px;font-size:12px">Als Vorschaubild speichern</button></p></div></div>
</div><div class="pv" id="pv"><div class="pvbar"><span style="flex:1">Vorschau – so sieht der Beitrag auf der Website aus</span><button type="button" class="quiet" id="bpvwin" title="Für den zweiten Bildschirm">Eigenes Fenster</button><button type="button" class="quiet" id="bpvhide">Ausblenden</button></div><iframe id="bframe" title="Vorschau"></iframe><p class="note" id="pvnote" style="margin:4px 0 0"></p></div></div>
</div></section>

<section id="lsec"><h2>Landschaften</h2><p class="src" id="lstat"></p>
<label style="display:flex;gap:8px;align-items:center;font-size:15px;color:var(--ink);margin:12px 0 4px"><input type="checkbox" id="lenabled" style="width:auto;margin:0"> Landschaft anzeigen – Himmel nach Tageszeit, Sonne, Mond, Sterne, Jahreszeit, nachts die ganze Seite dunkel</label>
<label for="lactive">Welche Landschaft</label><select id="lactive" style="width:100%;font:inherit;padding:8px 10px;border:1px solid var(--line);border-radius:6px;background:#fff"></select>
<p class="note" style="margin:6px 0 0">Aus heißt: Die Startseite ist genau die Fassung von vor der Landschaft. Zum Prüfen, ohne dass Besucher etwas sehen: <span id="lprev"></span></p>
<div class="bar"><button id="lsave">Veröffentlichen</button><span class="msg" id="mLs"></span></div>
<h3 style="font:600 14px/1.3 Georgia,serif;margin:20px 0 4px">Bestand</h3>
<p class="note" style="margin:0 0 8px">Eine Landschaft besteht aus bis zu fünf Bild-Ebenen je Jahreszeit: der <b>Ferne</b> (hinter dem Vogel, auf Körperhöhe) und der <b>Krone</b> (oben rechts, Gochs Baum) für die Bühne, dazu <b>Höhenzüge</b>, <b>Hang</b> und <b>Talgrund</b> für das Tal unterhalb der Bühne. Himmel, Sonne, Mond, Sterne und Ast bleiben immer gleich – die kommen aus dem Code. Fehlt eine Jahreszeit, bleibt die Bühne dort leer. Bilder entstehen mit dem Rahmenprompt und der Schablone (Vault, „Landschaft_Rahmenprompt“) in ChatGPT, Nano Banana o. ä.: PNG auf reinem Weiß, ohne Himmel und ohne Schatten.</p>
<table id="ltable"><thead><tr><th>Landschaft</th><th>Herbst</th><th>Winter</th><th>Frühling</th><th>Sommer</th><th></th></tr></thead><tbody></tbody></table>
<div class="bar"><button class="quiet" id="lnew">Neue Landschaft anlegen</button></div>
<div id="led" class="box" hidden><h3 id="ledtitle">Landschaft</h3>
<div class="led"><div class="led-a">
<label for="lname">Name</label><input id="lname" maxlength="80" placeholder="z. B. Alb im Winter">
<label for="lseason">Jahreszeit (Bilder und Vorschau)</label><select id="lseason" style="width:100%;font:inherit;padding:8px 10px;border:1px solid var(--line);border-radius:6px;background:#fff"><option value="herbst">Herbst (September–November)</option><option value="winter">Winter (Dezember–Februar)</option><option value="fruehling">Frühling (März–Mai)</option><option value="sommer">Sommer (Juni–August)</option></select>
<div class="boxes" style="margin-top:10px">
<div class="box lbox" data-layer="ferne" style="margin:0"><h3>Ferne</h3><p class="note">Landschaft hinter dem Vogel. Querformat, Inhalt als Streifen; wird auf 1400 px und 800 px gebracht, Ränder laufen weich aus.</p><p class="note lstate" style="margin-top:6px"></p><label>Bild wählen (PNG auf Weiß)</label><input type="file" class="lfile" accept="image/png,image/jpeg,image/webp"><div class="bar"><button class="quiet lremove" hidden>Ebene entfernen</button></div></div>
<div class="box lbox" data-layer="krone" style="margin:0"><h3>Krone</h3><p class="note">Baum oben rechts, hängt von der oberen Kante herein. Wird auf 1000 px und 560 px gebracht.</p><p class="note lstate" style="margin-top:6px"></p><label>Bild wählen (PNG auf Weiß)</label><input type="file" class="lfile" accept="image/png,image/jpeg,image/webp"><div class="bar"><button class="quiet lremove" hidden>Ebene entfernen</button></div></div>
</div>
<h3 style="font:600 14px/1.3 Georgia,serif;margin:16px 0 2px">Tal unterhalb der Bühne</h3><p class="note" style="margin:0 0 6px">Drei Ebenen, die beim Scrollen heraufkommen: zuerst die Höhenzüge, dann der Hang, zuletzt der Talgrund. Querformat auf Weiß, das Motiv oben als Kammlinie; jede Ebene wird auf 1400 px und 900 px gebracht und läuft unten weich aus. Fehlt eine Ebene, bleibt ihre Stelle leer.</p>
<div class="boxes">
<div class="box lbox" data-layer="mitte" style="margin:0"><h3>Höhenzüge</h3><p class="note">Am weitesten weg: bewaldete Rücken im Dunst, kleine Bäume.</p><p class="note lstate" style="margin-top:6px"></p><label>Bild wählen (PNG auf Weiß)</label><input type="file" class="lfile" accept="image/png,image/jpeg,image/webp"><div class="bar"><button class="quiet lremove" hidden>Ebene entfernen</button></div></div>
<div class="box lbox" data-layer="hang" style="margin:0"><h3>Hang</h3><p class="note">Näher: einzelne Bäume werden erkennbar.</p><p class="note lstate" style="margin-top:6px"></p><label>Bild wählen (PNG auf Weiß)</label><input type="file" class="lfile" accept="image/png,image/jpeg,image/webp"><div class="bar"><button class="quiet lremove" hidden>Ebene entfernen</button></div></div>
<div class="box lbox" data-layer="grund" style="margin:0"><h3>Talgrund</h3><p class="note">Ganz unten: Wiese, Bach, Dorf, große Bäume vorn.</p><p class="note lstate" style="margin-top:6px"></p><label>Bild wählen (PNG auf Weiß)</label><input type="file" class="lfile" accept="image/png,image/jpeg,image/webp"><div class="bar"><button class="quiet lremove" hidden>Ebene entfernen</button></div></div>
</div>
<label for="lkind">Was in dieser Jahreszeit fällt</label><select id="lkind" style="width:100%;font:inherit;padding:8px 10px;border:1px solid var(--line);border-radius:6px;background:#fff"><option value="blaetter">Blätter (aus der Krone – nur wenn es eine gibt)</option><option value="schnee">Schnee</option><option value="blueten">Blüten</option><option value="falter">Schmetterlinge (nur wenn Falterbilder im Satz liegen)</option><option value="keine">Nichts</option></select>
<h3 style="font:600 14px/1.3 Georgia,serif;margin:18px 0 2px">Himmelsfarben</h3><p class="note" style="margin:0 0 6px">Der Himmel bleibt gerechnet – Sonne, Mond, Sterne und die Uhrzeit des Besuchers. Hier nur seine Farben je Zustand: oben, unten, Glühen um die Sonne.</p>
<table id="lsky" style="width:auto"><tbody></tbody></table>
<div class="bar" style="margin-top:6px"><button class="quiet" id="lskyreset" style="padding:4px 11px;font-size:13px">Standardfarben</button></div>
<div class="bar" style="margin-top:16px"><button id="ledsave">Speichern</button><button class="quiet" id="ledclose">Schließen</button><button class="quiet" id="leddelete" style="margin-left:auto;color:var(--warn)">Landschaft löschen</button><span class="msg" id="mLe" style="margin-left:0;flex-basis:100%"></span></div>
</div>
<div class="pv"><div class="pvbar">Vorschau: <button class="quiet ltime" data-t="mittag">Mittag</button><button class="quiet ltime" data-t="daemmerung">Dämmerung</button><button class="quiet ltime" data-t="nacht">Nacht</button><span style="margin-left:auto"></span><button class="quiet lview" data-v="desk">Schreibtisch</button><button class="quiet lview" data-v="phone">Handy</button></div><iframe id="lframe" title="Vorschau der Startseite mit dieser Landschaft"></iframe></div>
</div></div></section>

<section><h2>Goch – Betrieb</h2><p class="src" id="gstat"></p>
<label style="display:flex;gap:8px;align-items:center;font-size:15px;color:var(--ink);margin:12px 0 4px"><input type="checkbox" id="genabled" style="width:auto;margin:0"> Goch ist eingeschaltet (antwortet auf der Website)</label>
<p class="note" style="margin:0 0 10px">Aus heißt: Der Worker antwortet nicht mehr, und die Website zeigt kein Gespräch – der Vogel fliegt beim Klick wie früher. Beides sofort bzw. nach einer Minute.</p>
<label for="gprovider">Anbieter</label><select id="gprovider" style="width:100%;font:inherit;padding:8px 10px;border:1px solid var(--line);border-radius:6px;background:#fff"></select>
<div id="ganthropic"><label for="gmodel">Modell</label><select id="gmodel" style="width:100%;font:inherit;padding:8px 10px;border:1px solid var(--line);border-radius:6px;background:#fff"></select>
<label style="display:flex;gap:8px;align-items:center;font-size:14px;color:var(--ink);margin:10px 0 0"><input type="checkbox" id="gcache" style="width:auto;margin:0"> Prompt-Cache verwenden (Profil wird zwischengespeichert – ab der zweiten Frage ein Zehntel des Eingabepreises)</label></div>
<div id="gcustom" hidden><div class="row"><div><label for="gurl">Basis-Adresse der Schnittstelle</label><input id="gurl" placeholder="https://api.openai.com/v1"></div><div><label for="gcmodel">Modellname</label><input id="gcmodel" placeholder="z. B. gpt-4.1-mini"></div></div>
<label for="gkey">API-Schlüssel des Anbieters <span class="note" id="gkeyhint"></span></label><input id="gkey" type="password" autocomplete="off" placeholder="leer lassen = unverändert">
<p class="note">Der Anbieter bekommt denselben Kontext und dieselben Anweisungen wie Claude (Profil, Aktuell, Links, Antwortformat). Funktioniert mit jeder OpenAI-kompatiblen Schnittstelle: OpenAI, Mistral, Groq, DeepSeek, OpenRouter. Der Schlüssel liegt im Speicher des Workers; sicherer ist das Geheimnis <code>CUSTOM_API_KEY</code> per Terminal, das dann Vorrang hat.</p></div>
<div class="bar"><button id="gsave">Speichern</button><span class="msg" id="mG"></span></div>
<div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--line)"><label for="gq">Testfrage an das eingestellte Modell (kostet einen Cent, zählt nicht als Besucher)</label>
<div class="bar" style="margin:0"><input id="gq" value="Welche Werkzeuge bietet robin.vision an?" style="flex:1;min-width:200px"><button class="quiet" id="gtest">Fragen</button><span class="msg" id="mT"></span></div>
<p id="gout" style="margin:10px 0 0;font-size:14px;white-space:pre-wrap"></p></div></section>

<section id="spsec"><h2>Goch – Stimme und Spracheingabe</h2><p class="src" id="spstat"></p>
<label style="display:flex;gap:8px;align-items:center;font-size:15px;color:var(--ink);margin:12px 0 4px"><input type="checkbox" id="sphoeren" style="width:auto;margin:0"> Spracheingabe an (Besucher können Goch ihre Frage sagen – Whisper über Cloudflare Workers AI)</label>
<label style="display:flex;gap:8px;align-items:center;font-size:15px;color:var(--ink);margin:12px 0 4px"><input type="checkbox" id="spstimme" style="width:auto;margin:0"> Stimme an (Goch spricht seine Antworten – ElevenLabs)</label>
<p class="note" style="margin:0 0 10px">Beides wirkt erst, wenn ein Besucher es im Gespräch ausdrücklich einschaltet (eigene Einwilligung). Ohne Stimme vom Server liest der Browser mit einer Stimme des Geräts vor. Ist eine Grenze erreicht, antwortet Goch nur als Text – ohne Hinweis an die Besucher; Robin bekommt einmal im Monat eine E-Mail.</p>
<div class="row"><div><label for="spmodell">Modell im Sprachmodus (antwortet schneller)</label><select id="spmodell" style="width:100%;font:inherit;padding:8px 10px;border:1px solid var(--line);border-radius:6px;background:#fff"></select></div><div><label for="sptts">Stimmmodell bei ElevenLabs</label><select id="sptts" style="width:100%;font:inherit;padding:8px 10px;border:1px solid var(--line);border-radius:6px;background:#fff"></select></div></div>
<label for="spvoice">Voice ID <span class="note">(ElevenLabs → Voices → Stimme → ID kopieren)</span></label><input id="spvoice" autocomplete="off" placeholder="z. B. 21m00Tcm4TlvDq8ikWAM">
<div class="row"><div><label for="spzeichen">Vertonte Zeichen je Monat (Grenze)</label><input id="spzeichen" type="number" min="0" max="2000000" step="1000"></div><div><label for="spminuten">Minuten Spracheingabe je Tag (Grenze)</label><input id="spminuten" type="number" min="0" max="1440"></div></div>
<div class="bar"><button id="spsave">Speichern</button><span class="msg" id="mS"></span></div>
<div class="stats"><div class="stat"><b id="spzmonat">–</b><span>Zeichen vertont in diesem Monat (Grenze)</span></div>
<div class="stat"><b id="spminheute">–</b><span>Minuten Spracheingabe heute (Grenze)</span></div>
<div class="stat"><b id="spzeit">–</b><span>Antwortzeit im Sprachmodus, Modell und Stimme (Mittel des Monats)</span></div></div>
<p class="note" id="spmeta"></p>
<div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--line)"><label for="spprobe">Stimme anhören <span class="note">(mit Voice ID und Stimmmodell aus den Feldern oben, auch ungespeichert; zählt zu den vertonten Zeichen)</span></label>
<div class="bar" style="margin:0"><input id="spprobe" style="flex:1;min-width:200px"><button class="quiet" id="spanhoeren">Anhören</button><span class="msg" id="mSP"></span></div>
<audio id="spaudio" controls hidden style="width:100%;margin-top:8px"></audio></div></section>

<section id="fgsec"><h2>Figuren für Vorführungen <span class="note">(Kunden und Workshops, nur am angemeldeten Gerät)</span></h2>
<p class="note" style="margin:0 0 6px">Kundenfiguren liegen nur hier im Speicher des Workers – nie auf GitHub, nie auf der Website. Abrufbar sind sie nur über das angemeldete Messegerät; Bilder und Töne liegen auf dem Gerät (FIGUREN.md). Wissen nur aus Angaben, die der Kunde freigibt oder die öffentlich sind – robots.txt und Vorbehalte gegen Text- und Data-Mining beachten, Quellen mit Datum festhalten.</p>
<ul class="q" id="fglist"></ul>
<div class="bar"><button class="quiet" id="fgnew">Neue Figur</button></div>
<div id="fgedit" hidden style="margin-top:14px;padding-top:12px;border-top:1px solid var(--line)">
<div class="row"><div><label for="fgid">Kennung (kunde-…, wie der Ordner auf dem Gerät)</label><input id="fgid" autocomplete="off"></div><div><label for="fgtag">Antworten je Tag (Grenze des Geräts für diese Figur)</label><input id="fgtag" type="number" min="1" max="5000"></div></div>
<label for="fgeinsatz">Einsatz <span class="note">(bestimmt, wo die Figur sich sieht und an wen sie verweist)</span></label><select id="fgeinsatz"><option value="messe">Messe – Stand, verweist an das Standpersonal</option><option value="workshop">Workshop – Schulung, erklärt Regeln allgemein, verweist an die Workshopleitung</option></select>
<label style="display:flex;gap:8px;align-items:center;font-size:15px;color:var(--ink);margin:12px 0 4px"><input type="checkbox" id="fgan" style="width:auto;margin:0"> Figur an (das Messegerät darf sie laden)</label>
<label style="display:flex;gap:8px;align-items:center;font-size:15px;color:var(--ink);margin:12px 0 4px"><input type="checkbox" id="fgde" style="width:auto;margin:0"> Deutsch <input type="checkbox" id="fgen" style="width:auto;margin:0 0 0 14px"> Englisch</label>
<div class="row"><div><label for="fgnamede">Name (DE)</label><input id="fgnamede"></div><div><label for="fgnameen">Name (EN)</label><input id="fgnameen"></div></div>
<div class="row"><div><label for="fgrollede">Rolle (DE), z. B. „der Empfang der Muster GmbH“</label><input id="fgrollede"></div><div><label for="fgrolleen">Rolle (EN)</label><input id="fgrolleen"></div></div>
<div class="row"><div><label for="fggrussde">Begrüßung (DE)</label><textarea id="fggrussde" style="min-height:70px"></textarea></div><div><label for="fggrussen">Begrüßung (EN)</label><textarea id="fggrussen" style="min-height:70px"></textarea></div></div>
<div class="row"><div><label for="fgfragende">Einstiegsfragen (DE), eine je Zeile, höchstens vier</label><textarea id="fgfragende" style="min-height:90px"></textarea></div><div><label for="fgfragenen">Einstiegsfragen (EN)</label><textarea id="fgfragenen" style="min-height:90px"></textarea></div></div>
<label for="fgpers">Persönlichkeit <span class="note">(wie die Figur spricht, was sie nie tut – Sie-Form)</span></label><textarea id="fgpers" style="min-height:140px"></textarea>
<label for="fgwissen">Wissen <span class="note">(was die Figur erzählen darf; nur Freigegebenes oder Öffentliches)</span></label><textarea id="fgwissen" style="min-height:260px"></textarea>
<label for="fgquellen">Quellen des Wissens <span class="note">(Freigabe des Kunden mit Datum, öffentliche Seiten mit Abrufdatum)</span></label><textarea id="fgquellen" style="min-height:70px"></textarea>
<label for="fgvoice">Voice ID bei ElevenLabs <span class="note">(leer: Stimme des Geräts)</span></label><input id="fgvoice" autocomplete="off">
<div class="bar"><button id="fgsave">Speichern</button><button class="quiet" id="fgclose">Schließen</button><button class="quiet" id="fgdelete" style="margin-left:auto;color:var(--warn)">Figur löschen</button><span class="msg" id="mF" style="margin-left:0;flex-basis:100%"></span></div>
</div></section>

<section id="lzsec"><h2>Lizenzen <span class="note">(SmartFormular: Konto ansehen, sperren, entsperren)</span></h2>
<p class="note" style="margin:0 0 6px">Erstattung und Rückbuchung in Stripe sperren die Lizenz von selbst; ein neuer Kauf hebt die Sperre auf. Hier geht es von Hand, etwa nach einem Widerruf. Die Adresse wird nicht gespeichert, nur für die Suche benutzt.</p>
<div class="row"><div><label for="lzemail">E-Mail-Adresse des Kontos</label><input id="lzemail" type="email" autocomplete="off"></div><div><label for="lzwerkzeug">Werkzeug</label><select id="lzwerkzeug"><option value="erechnung">E-Rechnung Start</option><option value="fibu">Buchhaltung Start</option></select></div></div>
<label for="lzgrund">Grund <span class="note">(Pflicht beim Sperren; bei Erklärung: welcher Vertrag)</span></label><input id="lzgrund" autocomplete="off">
<div class="bar"><button class="quiet" data-lz="anzeigen">Anzeigen</button><button data-lz="sperren" style="color:var(--warn)">Sperren</button><button class="quiet" data-lz="entsperren">Entsperren</button><button class="quiet" data-lz="widerruf">Widerruf vermerken</button><button class="quiet" data-lz="kuendigung">Kündigung vermerken</button><span class="msg" id="mLZ" style="margin-left:0;flex-basis:100%"></span></div>
<pre id="lzkonto" class="note" hidden style="white-space:pre-wrap;font-family:ui-monospace,Menlo,monospace;background:#fff;border:1px solid var(--line);padding:10px;border-radius:6px"></pre>
</section>

<section id="mgsec"><h2>Messegeräte <span class="note">(Kiosk: Gerätenachweis, Tagesbudget, Lebenszeichen)</span></h2>
<p class="note" style="margin:0 0 6px">Jedes Messegerät meldet sich mit einem eigenen Nachweis an. Er steht nur einmal hier und gehört auf dem Gerät in /etc/goch-kiosk/geraet.json (kiosk/README.md) – nie in den Browser, nie in eine E-Mail. Statt der Grenzen der Website gilt das Tagesbudget des Geräts; Stimme und Spracheingabe schalten die Schalter oben für Website und Geräte gemeinsam.</p>
<ul class="q" id="mglist"></ul>
<div class="bar"><button class="quiet" id="mgnew">Neues Gerät</button></div>
<div id="mgedit" hidden style="margin-top:14px;padding-top:12px;border-top:1px solid var(--line)">
<div class="row"><div><label for="mgid">Kennung (z. B. messe-1)</label><input id="mgid" autocomplete="off"></div><div><label for="mgname">Name (z. B. „Stele Messe Stuttgart“)</label><input id="mgname"></div></div>
<label style="display:flex;gap:8px;align-items:center;font-size:15px;color:var(--ink);margin:12px 0 4px"><input type="checkbox" id="mgan" style="width:auto;margin:0"> Gerät an (darf sich anmelden)</label>
<label for="mgfiguren">Freigegebene Figuren <span class="note">(durch Komma getrennt: goch, kunde-…; * für alle)</span></label><input id="mgfiguren" autocomplete="off">
<div class="row"><div><label for="mgantworten">Antworten je Tag</label><input id="mgantworten" type="number" min="0" max="5000"></div><div><label for="mgminuten">Minuten Spracheingabe je Tag</label><input id="mgminuten" type="number" min="0" max="1440"></div></div>
<label for="mgzert">Fingerabdruck des Client-Zertifikats <span class="note">(SHA-256, nur wenn KIOSK_MTLS = „an“; leer = jedes gültige Zertifikat)</span></label><input id="mgzert" autocomplete="off">
<p class="note" id="mgtoken" hidden style="font-family:ui-monospace,Menlo,monospace;color:var(--ink);background:#fff;border:1px solid var(--line);padding:10px;border-radius:6px;word-break:break-all"></p>
<div class="bar"><button id="mgsave">Speichern</button><button class="quiet" id="mgrotate">Neuen Nachweis erzeugen</button><button class="quiet" id="mgclose">Schließen</button><button class="quiet" id="mgdelete" style="margin-left:auto;color:var(--warn)">Gerät löschen</button><span class="msg" id="mMG" style="margin-left:0;flex-basis:100%"></span></div>
</div></section>

<section><h2>Goch – Übersicht</h2><div class="stats">
<div class="stat"><b id="today">–</b><span>Antworten heute (Grenze <span id="perDay">–</span>)</span></div>
<div class="stat"><b id="month">–</b><span>Antworten in 30 Tagen</span></div>
<div class="stat"><b id="alert">–</b><span>Guthaben-Alarm</span></div></div>
<div class="days" id="days" title="Antworten je Tag, letzte 30 Tage"></div>
<p class="note" id="meta"></p></section>

<section><h2>Goch – unbeantwortete Fragen <span class="note">(30 Tage, ohne Personenbezug)</span></h2><ul class="q" id="qs"></ul><p class="note" id="qnote"></p></section>

<section><h2>Goch – Angebote von robin.vision</h2><p class="src" id="asrc"></p>
<label for="stand">Stand (TT.MM.JJJJ)</label><input id="stand" style="max-width:160px">
<div class="row"><div><label for="de">Deutsch</label><textarea id="de"></textarea></div><div><label for="en">English</label><textarea id="en"></textarea></div></div>
<div class="bar"><button id="saveA">Veröffentlichen</button><button class="quiet" id="prevA">Vorige Fassung</button><a class="note" id="histA" target="_blank" rel="noopener">Verlauf</a><span class="msg" id="mA"></span></div>
<p class="note">Hier stehen aktuelle Angebote, Produktstände und Workshops des Studios auf Deutsch und Englisch.</p></section>

<section><h2>Goch – Links, die er anbieten darf</h2><p class="src" id="lsrc"></p>
<table><thead><tr><th style="width:12%">Kennung</th><th style="width:30%">Wann passt der Link</th><th style="width:19%">Text DE</th><th style="width:19%">Text EN</th><th>Adresse (https)</th><th></th></tr></thead><tbody id="rows"></tbody></table>
<div class="bar"><button class="quiet" id="addRow">+ Zeile</button><button id="saveL">Veröffentlichen</button><button class="quiet" id="prevL">Vorige Fassung</button><a class="note" id="histL" target="_blank" rel="noopener">Verlauf</a><span class="msg" id="mL"></span></div>
<p class="note">Goch nennt nur die Kennung; die Adresse setzt der Worker ein. „Wann“ ist sein Hinweis, bei welchen Fragen der Link passt – je genauer, desto seltener kommt er unpassend.</p></section>

${[["", "Buchungsstapel-Generator", "buchungsstapel-generator", "Hinweis auf Englisch"], ["E", "Booking Batch Generator (englische Seite)", "booking-batch-generator", "Hinweis auf Deutsch"],
  ["R", "E-Rechnung lite", "e-rechnung-pruefen", "Hinweis auf Englisch"], ["RE", "E-Rechnung lite (englische Seite)", "e-invoice-viewer", "Hinweis auf Deutsch"]].map(([x, name, pfad, andere]) => `<section id="wsec${x}" hidden><h2>Website – Werkzeug „${name}“</h2><p class="src" id="wsrc${x}"></p>
<p class="note" id="wdatei${x}"></p>
<label for="wbeschr${x}">Beschreibung <span class="note">(Markdown wie im Blog: ## Überschrift, - Liste, 1. Schritte, **fett**, [Text](https://…))</span></label><textarea id="wbeschr${x}" style="min-height:320px"></textarea>
<label for="wneu${x}">Was ist neu <span class="note">(je Fassung eine Überschrift „### Fassung a1b2c3d vom 15.10.2026“ bzw. „### Version a1b2c3d, 15 October 2026“, darunter Stichpunkte; die neueste zuerst – sie steht auch im Newsletter)</span></label><textarea id="wneu${x}" style="min-height:160px"></textarea>
<label for="wnutz${x}">Nutzungsbedingungen</label><textarea id="wnutz${x}" style="min-height:260px"></textarea>
<label for="wen${x}">${andere}</label><textarea id="wen${x}" style="min-height:90px"></textarea>
<div class="bar"><button id="saveW${x}">Veröffentlichen</button><button class="quiet" id="prevW${x}">Vorige Fassung</button><a class="note" id="histW${x}" target="_blank" rel="noopener">Verlauf</a><span class="msg" id="mW${x}"></span></div>
<p class="note">Seite: robin.vision/werkzeuge/${pfad}/. Die Datei selbst und ihre Angaben (Fassung, Größe, Prüfsumme) kommen mit einer neuen Fassung über tools/werkzeug-uebernehmen.mjs; hier stehen nur die Texte. Änderungen an den Nutzungsbedingungen vorher rechtlich prüfen lassen.</p></section>`).join("\n")}

<section><h2>Goch – Profil <span class="note">(Auftrag, Ton und Auszug aus „Über mich“)</span></h2><p class="src" id="psrc"></p>
<p class="note" style="margin:0 0 6px">Das ist Gochs Systemprompt – jeder Satz hier wird sein Wissen und sein Ton. Alles darin darf öffentlich sein: keine Namen aus der Familie, keine Adresse, nichts zu Finanzen oder Gesundheit, keine Mandanten. Nach dem Veröffentlichen antwortet Goch sofort mit der neuen Fassung; „Vorige Fassung“ holt den Stand davor zurück.</p>
<textarea id="ptext" style="min-height:460px" spellcheck="true"></textarea>
<p class="note" id="swstat"></p>
<div class="bar"><button id="saveP">Veröffentlichen</button><button class="quiet" id="prevP">Vorige Fassung</button><a class="note" id="histP" target="_blank" rel="noopener">Verlauf</a><span class="note" id="pwords"></span><span class="msg" id="mP2"></span></div></section>

<script>
const $=id=>document.getElementById(id);
const H={'content-type':'application/json','x-goch-admin':'1'};
const bu={enc:b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\\+/g,'-').replace(/\\//g,'_').replace(/=+$/,''),dec:s=>{s=s.replace(/-/g,'+').replace(/_/g,'/');s+='='.repeat((4-s.length%4)%4);return Uint8Array.from(atob(s),c=>c.charCodeAt(0));}};
function renderKeys(list){$('keys').innerHTML=list.map(k=>'<li><span style="flex:1">'+esc(k.name)+'</span><span class="note">eingerichtet '+fmt(k.at)+(k.lastUsed?', zuletzt '+fmt(k.lastUsed):'')+'</span><button class="x" title="entfernen" data-id="'+esc(k.id)+'">×</button></li>').join('');
 const sn=$('secnote');if(!list.length){sn.style.color='var(--warn)';sn.textContent='Kein zweiter Faktor: Wer Zugang zu deinem Postfach hat, könnte hier veröffentlichen. Richte jetzt einen Passkey ein.';}else{sn.style.color='';sn.textContent=list.length+(list.length===1?' Passkey':' Passkeys')+' – die Anmeldung geht nur noch mit Passkey; der E-Mail-Code ist abgeschaltet.';}}
$('addKey').onclick=async()=>{$('mK').textContent='';try{if(!window.PublicKeyCredential)throw new Error('Dieser Browser kann keine Passkeys.');const r0=await fetch('/admin/passkey/options',{method:'POST',headers:H});const o=await r0.json();if(!r0.ok)throw new Error(o.error||'Fehler');
 const cred=await navigator.credentials.create({publicKey:{...o,challenge:bu.dec(o.challenge),user:{...o.user,id:bu.dec(o.user.id)},excludeCredentials:o.excludeCredentials.map(c=>({type:c.type,id:bu.dec(c.id),transports:c.transports}))}});
 const transports=cred.response.getTransports?cred.response.getTransports():[];
 const r=await fetch('/admin/passkey/register',{method:'POST',headers:H,body:JSON.stringify({name:$('keyname').value,clientDataJSON:bu.enc(cred.response.clientDataJSON),attestationObject:bu.enc(cred.response.attestationObject),transports})});const d=await r.json();if(!r.ok)throw new Error(d.error||'Fehler');
 renderKeys(d.passkeys);$('keyname').value='';say('mK','Passkey eingerichtet.',true);}catch(e){say('mK',e.name==='NotAllowedError'?'Abgebrochen oder abgelehnt.':e.name==='InvalidStateError'?'Dieses Gerät ist schon eingerichtet.':e.message);}};
$('keys').onclick=async e=>{const b=e.target.closest('button[data-id]');if(!b)return;if(!confirm('Diesen Passkey entfernen? Ist es der letzte, gilt danach wieder der E-Mail-Code als Erstzugang.'))return;try{const d=await api('passkeys','DELETE',{id:b.dataset.id});renderKeys(d.passkeys);}catch(err){say('mK',err.message);}};
api('passkeys').then(d=>d&&renderKeys(d.passkeys)).catch(()=>{});
// ---- Startseite: Landschaft ----
// ---- Landschaften: Schalter, Bestand, Editor mit Aufbereitung im Browser und Vorschau auf der echten Startseite ----
let L=null,LE=null,LTimer=null;
const LSEASONS=[['herbst','Herbst'],['winter','Winter'],['fruehling','Frühling'],['sommer','Sommer']];
const LSKY=[['tag','Tag'],['tief','Tiefe Sonne'],['daemmerung','Dämmerung'],['nacht','Nacht']];
const LKINDS={blaetter:'Blätter',schnee:'Schnee',blueten:'Blüten',falter:'Schmetterlinge',keine:'nichts'};
const LLAYERS={ferne:'Ferne',krone:'Krone',mitte:'Höhenzüge',hang:'Hang',grund:'Talgrund'},LTAL=['mitte','hang','grund'];
const lcopy=o=>JSON.parse(JSON.stringify(o));
function lslug(s){return String(s).toLowerCase().replace(/ä/g,'ae').replace(/ö/g,'oe').replace(/ü/g,'ue').replace(/ß/g,'ss').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,40);}
function lzeit(season,t){const y=new Date().getFullYear();const day={herbst:'-10-15',winter:'-01-15',fruehling:'-04-15',sommer:'-07-15'}[season];
 const time=t==='mittag'?'13:00':t==='nacht'?'23:00':{herbst:'18:45',winter:'16:50',fruehling:'20:15',sommer:'21:15'}[season];return y+day+'T'+time;}
function lkb(n){return Math.round(n/1024)+' KB';}
function renderLand(d){L=d;const on=d.landschaft==='an';$('lenabled').checked=on;$('lenabled').disabled=d.landschaft==null;
 const sel=$('lactive');sel.innerHTML=d.landschaften.map(s=>'<option value="'+esc(s.slug)+'">'+esc(s.name||s.slug)+'</option>').join('');
 if(d.satz&&d.landschaften.some(s=>s.slug===d.satz))sel.value=d.satz;
 const cur=d.landschaften.find(s=>s.slug===d.satz);
 $('lstat').innerHTML=d.landschaft==null?'Schalter auf der Startseite nicht gefunden.':(on?'<b>An:</b> „'+esc(cur?cur.name:d.satz)+'“. Besucher sehen Himmel, Sonne, Mond und Jahreszeit.':'<b style="color:var(--warn)">Aus.</b> Die Startseite zeigt die Fassung ohne Landschaft.');
 renderPrev();
 $('ltable').querySelector('tbody').innerHTML=d.landschaften.map(s=>{const cells=LSEASONS.map(([k])=>{const e=s.ebenen[k]||{},da=Object.keys(LLAYERS).filter(l=>e[l]);const t=!da.length?'–':da.length===Object.keys(LLAYERS).length?'alle '+da.length+' Ebenen':da.length===1?'nur '+LLAYERS[da[0]]:da.map(l=>LLAYERS[l]).join(', ');return '<td'+(t==='–'?' style="color:var(--muted)"':'')+'>'+t+'</td>';}).join('');
  return '<tr><td><b>'+esc(s.name||s.slug)+'</b>'+(s.slug===d.satz?' <span class="lang">aktiv</span>':'')+'<br><span class="src">'+esc(s.slug)+'</span></td>'+cells+'<td style="white-space:nowrap"><button class="quiet ledit" data-slug="'+esc(s.slug)+'" style="padding:4px 10px;font-size:13px">Bearbeiten</button> <a href="'+esc(d.url+'?landschaft='+s.slug)+'" target="_blank" rel="noopener" style="font-size:13px">Vorschau</a></td></tr>';}).join('')||'<tr><td colspan="6" class="note">Noch keine Landschaft.</td></tr>';
 document.querySelectorAll('.ledit').forEach(b=>{b.onclick=()=>openLand(d.landschaften.find(s=>s.slug===b.dataset.slug));});}
function renderPrev(){if(!L)return;const slug=$('lactive').value||L.satz||'an',base=L.url,d=new Date().toISOString().slice(0,10);
 $('lprev').innerHTML=[['mit Landschaft, jetzt',base+'?landschaft='+slug],['Mittag',base+'?landschaft='+slug+'&zeit='+d+'T13:00'],['Dämmerung',base+'?landschaft='+slug+'&zeit='+d+'T18:45'],['Nacht',base+'?landschaft='+slug+'&zeit='+d+'T23:00'],['ohne Landschaft',base+'?landschaft=aus']].map(([t,u])=>'<a href="'+esc(u)+'" target="_blank" rel="noopener">'+t+'</a>').join(' · ');}
$('lactive').onchange=renderPrev;
$('lsave').onclick=async()=>{const on=$('lenabled').checked,satz=$('lactive').value;if(!satz)return say('mLs','Bitte eine Landschaft wählen.');
 const name=(L.landschaften.find(s=>s.slug===satz)||{}).name||satz;
 if(!confirm(on?'Landschaft „'+name+'“ für alle Besucher einschalten?':'Landschaft ausschalten? Die Seite zeigt dann wieder die Fassung ohne Landschaft.'))return;
 $('lsave').disabled=true;try{const r=await api('site','PUT',{landschaft:on?'an':'aus',satz});renderLand({...L,landschaft:r.landschaft,satz:r.satz});say('mLs',r.note,true);}catch(e){say('mLs',e.message);}finally{$('lsave').disabled=false;}};
$('lnew').onclick=()=>openLand(null);
function openLand(s){LE=s?{slug:s.slug,neu:false,name:s.name,blaetter:lcopy(s.blaetter),himmel:lcopy(s.himmel),ebenen:lcopy(s.ebenen),pending:{},removed:{},time:'mittag'}
 :{slug:'',neu:true,name:'',blaetter:lcopy(L.standard.blaetter),himmel:lcopy(L.standard.himmel),ebenen:{},pending:{},removed:{},time:'mittag'};
 $('ledtitle').textContent=s?'Landschaft bearbeiten: '+(s.name||s.slug):'Neue Landschaft';$('lname').value=LE.name;$('leddelete').hidden=!s;
 $('led').hidden=false;document.body.classList.add('lediting');say('mLe','');renderSky();renderLayers();loadFrame(LE.time);$('led').scrollIntoView({behavior:'smooth',block:'start'});}
function closeLand(){LE=null;$('led').hidden=true;document.body.classList.remove('lediting');$('lframe').src='about:blank';}
$('ledclose').onclick=()=>{if(LE&&(Object.keys(LE.pending).length||Object.keys(LE.removed).length)&&!confirm('Ungespeicherte Bilder verwerfen?'))return;closeLand();};
function renderLayers(){const s=$('lseason').value;$('lkind').value=LE.blaetter[s]||'keine';
 document.querySelectorAll('#led .lbox').forEach(box=>{const l=box.dataset.layer,p=(LE.pending[s]||{})[l],r=(LE.removed[s]||{})[l],e=(LE.ebenen[s]||{})[l],st=box.querySelector('.lstate');
  st.innerHTML=p?'<b style="color:var(--copper)">Neu: '+lkb(p.bytes)+'</b> – noch nicht gespeichert.'+(p.note?' '+esc(p.note):''):r?'<b style="color:var(--warn)">Wird beim Speichern entfernt.</b>':e?'Vorhanden, '+lkb(e.bytes)+(e.avif?' (mit AVIF)':'')+'.':'<span style="color:var(--muted)">Fehlt – die Bühne bleibt hier leer.</span>';
  box.querySelector('.lremove').hidden=!(p||(e&&!r));box.querySelector('.lremove').textContent=p?'Neues Bild verwerfen':'Ebene entfernen';box.querySelector('.lfile').value='';});}
$('lseason').onchange=()=>{renderLayers();loadFrame(LE.time);};
$('lkind').onchange=()=>{LE.blaetter[$('lseason').value]=$('lkind').value;postPreview();};
document.querySelectorAll('#led .lbox').forEach(box=>{const l=box.dataset.layer;
 box.querySelector('.lfile').onchange=async ev=>{const f=ev.target.files[0];if(!f)return;const s=$('lseason').value;say('mLe','Bereite '+LLAYERS[l]+' auf …');
  try{const r=await prepareLayer(f,l);(LE.pending[s]=LE.pending[s]||{})[l]=r;if(LE.removed[s])delete LE.removed[s][l];say('mLe',LLAYERS[l]+' aufbereitet: '+lkb(r.bytes)+' – in der Vorschau zu sehen, noch nicht gespeichert.',true);}
  catch(e){say('mLe',e.message);}renderLayers();postPreview();};
 box.querySelector('.lremove').onclick=()=>{const s=$('lseason').value;if(LE.pending[s]&&LE.pending[s][l]){delete LE.pending[s][l];if(!Object.keys(LE.pending[s]).length)delete LE.pending[s];}
  else if(confirm(LLAYERS[l]+' für diese Jahreszeit wirklich entfernen? (Wirkt beim Speichern.)'))(LE.removed[s]=LE.removed[s]||{})[l]=true;renderLayers();postPreview();};});
function renderSky(){$('lsky').querySelector('tbody').innerHTML=LSKY.map(([k,t])=>'<tr><td style="width:36%">'+t+'</td>'+[0,1,2].map(i=>'<td><input type="color" data-state="'+k+'" data-i="'+i+'" value="'+esc(LE.himmel[k][i])+'" title="'+['oben','unten','Glühen'][i]+'"></td>').join('')+'</tr>').join('');
 $('lsky').querySelectorAll('input').forEach(inp=>{inp.oninput=()=>{LE.himmel[inp.dataset.state][+inp.dataset.i]=inp.value.toUpperCase();clearTimeout(LTimer);LTimer=setTimeout(postPreview,150);};});}
$('lskyreset').onclick=()=>{LE.himmel=lcopy(L.standard.himmel);renderSky();postPreview();};
document.querySelectorAll('#led .ltime').forEach(b=>{b.onclick=()=>loadFrame(b.dataset.t);});
function lview(v){if(!LE)return;LE.view=v;const f=$('lframe'),pv=f.parentElement;f.className=v;document.querySelectorAll('#led .lview').forEach(b=>b.style.borderColor=b.dataset.v===v?'var(--copper)':'');
 if(v==='desk'){const sc=pv.clientWidth/1280;f.style.transform='scale('+sc+')';f.style.height=Math.max(400,(pv.clientHeight-pv.querySelector('.pvbar').offsetHeight-8)/sc)+'px';}else{f.style.transform='';f.style.height='';}}
document.querySelectorAll('#led .lview').forEach(b=>{b.onclick=()=>lview(b.dataset.v);});window.addEventListener('resize',()=>{if(LE&&!$('led').hidden)lview(LE.view||'desk');});
function frameUrl(t){return L.url+'?landschaft='+encodeURIComponent(LE.slug||'neu')+'&zeit='+lzeit($('lseason').value,t);}
function loadFrame(t){LE.time=t;document.querySelectorAll('#led .ltime').forEach(b=>b.style.borderColor=b.dataset.t===t?'var(--copper)':'');lview(LE.view||'desk');$('lframe').src=frameUrl(t);}
function previewSet(){const ebenen={};LSEASONS.forEach(([s])=>{Object.keys(LLAYERS).forEach(l=>{const p=(LE.pending[s]||{})[l],r=(LE.removed[s]||{})[l],e=(LE.ebenen[s]||{})[l];
 if(p)(ebenen[s]=ebenen[s]||{})[l]={avif:false,bytes:p.bytes};else if(e&&!r)(ebenen[s]=ebenen[s]||{})[l]=e;});});return {name:LE.name,ebenen,blaetter:LE.blaetter,himmel:LE.himmel};}
function postPreview(){const f=$('lframe');if(!LE||!f.contentWindow||!L)return;const bilder={};
 Object.entries(LE.pending).forEach(([s,layers])=>{bilder[s]={};Object.entries(layers).forEach(([l,p])=>{bilder[s][l]=p.big;});});
 try{f.contentWindow.postMessage({type:'landschaft-vorschau',satz:previewSet(),bilder},new URL(L.url).origin);}catch(e){}}
$('lframe').onload=postPreview;
$('lname').oninput=()=>{LE.name=$('lname').value;};
$('ledsave').onclick=async()=>{const name=$('lname').value.trim();if(!name)return say('mLe','Bitte einen Namen angeben.');
 const slug=LE.neu?lslug(name):LE.slug;if(!slug)return say('mLe','Aus dem Namen lässt sich kein Ordnername bilden – bitte Buchstaben verwenden.');
 $('ledsave').disabled=true;
 try{say('mLe','Speichere Beschreibung …');const r=await api('landschaften/satz','PUT',{slug,name,neu:LE.neu,blaetter:LE.blaetter,himmel:LE.himmel});
  for(const [s,layers] of Object.entries(LE.removed))for(const l of Object.keys(layers)){say('mLe','Entferne '+LLAYERS[l]+' '+s+' …');await api('landschaften/ebene','DELETE',{slug:r.slug,ebene:l,saison:s});}
  for(const [s,layers] of Object.entries(LE.pending))for(const [l,p] of Object.entries(layers)){say('mLe','Lade '+LLAYERS[l]+' '+s+' hoch …');
   const sizes=Object.keys(p.blobs);const bilder={};for(const w of sizes)bilder[w]=await toB64(p.blobs[w]);await api('landschaften/ebene','POST',{slug:r.slug,ebene:l,saison:s,bilder});}
  const d=await api('landschaften');const season=$('lseason').value,time=LE.time;renderLand(d);openLand(d.landschaften.find(x=>x.slug===r.slug));$('lseason').value=season;renderLayers();loadFrame(time);
  say('mLe','Gespeichert – auf der Website in etwa einer Minute; die Vorschau rechts zeigt schon den gespeicherten Stand.',true);}
 catch(e){say('mLe',e.message);}finally{$('ledsave').disabled=false;}};
$('leddelete').onclick=async()=>{if(!LE||LE.neu)return;if(!confirm('Landschaft „'+(LE.name||LE.slug)+'“ mit allen Bildern löschen? (Der Verlauf auf GitHub behält sie.)'))return;
 try{await api('landschaften/satz','DELETE',{slug:LE.slug});closeLand();renderLand(await api('landschaften'));say('mLs','Landschaft gelöscht.',true);}catch(e){say('mLe',e.message);}};
const toB64=blob=>new Promise((res,rej)=>{const fr=new FileReader();fr.onload=()=>res(String(fr.result).split(',')[1]);fr.onerror=()=>rej(new Error('Bild nicht lesbar.'));fr.readAsDataURL(blob);});
// Aufbereitung wie tools/landschaft-bilder.py, nur im Browser: Weiß → Transparenz (a = 1 − min(R,G,B)/255, reines Weiß → 0),
// Beschnitt (Krone: Inhalt plus Rand; Ferne: Streifen mindestens Breite/3,8 hoch; Talebenen: Streifen mindestens Breite/2,58 hoch), zwei Größen,
// Ferne mit weichem Rand ringsum, Talebenen laufen nur unten aus (oben bleibt die Kammlinie scharf), WebP unter Budget.
async function prepareLayer(file,layer){const sizes=L.sizes[layer],budget=L.budgets[layer];
 const bmp=await createImageBitmap(file).catch(()=>{throw new Error('Bild nicht lesbar – bitte PNG, JPEG oder WebP.');});
 const W=bmp.width,H=bmp.height;if(W<sizes[1])throw new Error('Bild zu klein: '+W+' px breit, mindestens '+sizes[1]+' px (besser '+sizes[0]+').');
 const c=document.createElement('canvas');c.width=W;c.height=H;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(bmp,0,0);bmp.close&&bmp.close();
 const id=ctx.getImageData(0,0,W,H),p=id.data;let minX=W,minY=H,maxX=-1,maxY=-1;
 for(let i=0,n=W*H;i<n;i++){const o=4*i,r=p[o],g=p[o+1],b=p[o+2],lo=Math.min(r,g,b),hi=Math.max(r,g,b);
  if(lo<245){const x=i%W,y=(i-x)/W;if(x<minX)minX=x;if(x>maxX)maxX=x;if(y<minY)minY=y;if(y>maxY)maxY=y;}
  let a=1-lo/255;if(lo>=250&&hi-lo<=5)a=0;
  if(a<=0){p[o]=p[o+1]=p[o+2]=p[o+3]=0;}else{const k=(1-a)*255;p[o]=Math.min(255,Math.max(0,Math.round((r-k)/a)));p[o+1]=Math.min(255,Math.max(0,Math.round((g-k)/a)));p[o+2]=Math.min(255,Math.max(0,Math.round((b-k)/a)));p[o+3]=Math.round(a*p[o+3]);}}
 if(maxX<0)throw new Error('Das Bild ist leer – nur Weiß.');
 ctx.putImageData(id,0,0);let crop;
 if(layer==='krone'){const pad=Math.max(4,Math.round(H*.008));crop=[Math.max(0,minX-pad),Math.max(0,minY-pad),Math.min(W,maxX+1+pad),Math.min(H,maxY+1+pad)];}
 else{const pad=Math.max(8,Math.round(H*.024));let top=Math.max(0,minY-pad);const h=Math.max(Math.round(W/(LTAL.includes(layer)?2.58:3.8)),maxY+1+pad-top);if(top+h>H)top=Math.max(0,H-h);crop=[0,top,W,Math.min(H,top+h)];}
 const cw=crop[2]-crop[0],ch=crop[3]-crop[1],blobs={};
 for(const width of sizes){const height=Math.round(width*ch/cw),c2=document.createElement('canvas');c2.width=width;c2.height=height;const x=c2.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(c,crop[0],crop[1],cw,ch,0,0,width,height);
  if(layer==='ferne')soften(x,width,height);else if(LTAL.includes(layer))softenBottom(x,width,height);blobs[width]=await encodeWebp(c2,budget);}
 return {blobs,big:blobs[sizes[0]],bytes:blobs[sizes[0]].size,note:W<sizes[0]?'Quelle nur '+W+' px breit – wird hochgerechnet.':''};}
function soften(ctx,w,h){const id=ctx.getImageData(0,0,w,h),p=id.data,fx=Math.max(1,Math.round(w*.025)),fy=Math.max(1,Math.round(h*.025)),s=t=>{t=Math.min(1,t);return t*t*(3-2*t);};
 for(let y=0;y<h;y++){const sy=s(Math.min(y,h-1-y)/fy);for(let x=0;x<w;x++){const o=4*(y*w+x);if(p[o+3])p[o+3]=Math.round(p[o+3]*s(Math.min(x,w-1-x)/fx)*sy);}}ctx.putImageData(id,0,0);}
function softenBottom(ctx,w,h){const id=ctx.getImageData(0,0,w,h),p=id.data,f=Math.max(1,Math.round(h*.28)),s=t=>{t=Math.min(1,t);return t*t*(3-2*t);};
 for(let y=h-f;y<h;y++){const sy=s((h-1-y)/f);for(let x=0;x<w;x++){const o=4*(y*w+x);if(p[o+3])p[o+3]=Math.round(p[o+3]*sy);}}ctx.putImageData(id,0,0);}
async function encodeWebp(canvas,budget){for(const q of [.83,.76,.7,.62,.55,.48]){const blob=await new Promise(r=>canvas.toBlob(r,'image/webp',q));
 if(!blob||blob.type!=='image/webp')throw new Error('Dieser Browser kann kein WebP erzeugen – bitte Chrome, Edge oder Firefox verwenden.');if(blob.size<=budget)return blob;}
 throw new Error('Das Bild bleibt auch stark verdichtet über dem Budget von '+lkb(budget)+' – einfacher malen lassen: weniger Kleinteiliges, mehr ruhige Fläche.');}
api('landschaften').then(d=>d&&renderLand(d)).catch(e=>{$('lstat').textContent='Nicht ladbar: '+e.message;});
// ---- Goch: Betrieb ----
let G=null;
function renderGoch(g){G=g;const s=g.settings;renderSprache(g);$('genabled').checked=s.enabled;
 $('gprovider').innerHTML=Object.entries(g.providers).map(([k,v])=>'<option value="'+k+'"'+(k===s.provider?' selected':'')+(k==='anthropic'&&!g.keys.anthropic?' disabled':'')+(k==='workers-ai'&&!g.keys.workersAi?' disabled':'')+'>'+esc(v)+'</option>').join('');
 $('gmodel').innerHTML=g.models.map(m=>'<option value="'+m.id+'"'+(m.id===s.model?' selected':'')+'>'+esc(m.label)+'</option>').join('')+(g.models.some(m=>m.id===s.model)?'':'<option value="'+esc(s.model)+'" selected>'+esc(s.model)+'</option>');
 $('gcache').checked=s.cache;$('gurl').value=s.custom.baseUrl;$('gcmodel').value=s.custom.model;$('gkey').value='';$('gkeyhint').textContent=s.custom.keySet?'(hinterlegt '+s.custom.keyHint+', Quelle: '+s.custom.keySource+')':'(fehlt)';
 providerView();
 const st=g.status;const live=s.provider==='anthropic'?s.model:s.provider==='openai'?(s.custom.model+' bei '+(s.custom.baseUrl||'?')):s.model;
 $('gstat').innerHTML=(s.enabled?'<b>An.</b> ':'<b style="color:var(--warn)">Aus.</b> ')+'Eingestellt: <b>'+esc(g.providers[s.provider])+'</b> – '+esc(live)+(s.provider==='anthropic'?(s.cache?', Cache an':', Cache aus'):'')+
  (st?'<br>Letzte Antwort '+fmt(st.at)+' von <b>'+esc(st.model||'?')+'</b>'+(st.cache_read!=null?' · Cache gelesen '+st.cache_read+' Tokens':'')+(st.output!=null?' · Ausgabe '+st.output+' Tokens':'')+(st.ms?' · '+st.ms+' ms':''):'<br>Noch keine Antwort gemerkt.')+
  (g.pageOn===false?'<br><span style="color:var(--warn)">Die Startseite hat zurzeit keinen Endpunkt – Goch ist dort ausgeblendet.</span>':'');}
function providerView(){const p=$('gprovider').value;$('ganthropic').hidden=p!=='anthropic';$('gcustom').hidden=p!=='openai';}
$('gprovider').onchange=providerView;
$('gsave').onclick=async()=>{const p=$('gprovider').value;const body={enabled:$('genabled').checked,provider:p,cache:$('gcache').checked,model:p==='anthropic'?$('gmodel').value:(p==='workers-ai'?'@cf/meta/llama-3.3-70b-instruct-fp8-fast':G.settings.model),custom:{baseUrl:$('gurl').value,model:$('gcmodel').value,key:$('gkey').value}};
 if(G&&G.settings.enabled&&!body.enabled&&!confirm('Goch ausschalten? Besucher können dann nicht mehr mit ihm sprechen.'))return;
 try{const r=await api('goch','PUT',body);renderGoch(r);say('mG',r.note,true);}catch(e){say('mG',e.message);}};
$('gtest').onclick=async()=>{$('gtest').disabled=true;$('gout').textContent='';say('mT','fragt …');try{const r=await api('goch/test','POST',{question:$('gq').value});$('gout').textContent=r.reply+(r.link?'\\n[Link: '+r.link.label+']':'');say('mT','Antwort von '+(r.model||'?')+' in '+r.ms+' ms'+(r.usage&&r.usage.cache_read!=null?' · Cache gelesen '+r.usage.cache_read:'')+(r.usage&&r.usage.output!=null?' · Ausgabe '+r.usage.output+' Tokens':''),true);const g=await api('goch');renderGoch(g);}catch(e){say('mT',e.message);}finally{$('gtest').disabled=false;}};
api('goch').then(g=>g&&renderGoch(g)).catch(e=>{$('gstat').textContent='Betrieb nicht ladbar: '+e.message;});
// ---- Goch: Stimme und Spracheingabe (23.10.2026) ----
function renderSprache(g){const sp=g.settings.sprache||{},x=g.sprache||{},st=x.stimme||{},ho=x.hoeren||{},keys=x.keys||{};
 $('sphoeren').checked=!!sp.hoeren;$('spstimme').checked=!!sp.stimme;
 $('spmodell').innerHTML=g.models.map(m=>'<option value="'+m.id+'"'+(m.id===sp.modell?' selected':'')+'>'+esc(m.label)+'</option>').join('')+(g.models.some(m=>m.id===sp.modell)?'':'<option value="'+esc(sp.modell||'')+'" selected>'+esc(sp.modell||'')+'</option>');
 $('sptts').innerHTML=(x.ttsModelle||[]).map(m=>'<option value="'+m.id+'"'+(m.id===sp.ttsModell?' selected':'')+'>'+esc(m.label)+'</option>').join('');
 $('spvoice').value=sp.voiceId||'';$('spzeichen').value=sp.zeichenMonat;$('spminuten').value=sp.minutenTag;
 $('spzmonat').textContent=Number(st.zeichen||0).toLocaleString('de-DE')+' / '+Number(sp.zeichenMonat||0).toLocaleString('de-DE');
 $('spminheute').textContent=((ho.sekunden||0)/60).toFixed(1).replace('.',',')+' / '+sp.minutenTag;
 $('spzeit').textContent=st.antworten?Math.round((st.msModell+st.msStimme)/st.antworten)+' ms':'–';
 $('spstat').innerHTML='Spracheingabe <b>'+(sp.hoeren?'an':'aus')+'</b> · Stimme <b>'+(sp.stimme?'an':'aus')+'</b>'+(keys.elevenlabs?'':' · <span style="color:var(--warn)">Geheimnis ELEVENLABS_API_KEY fehlt</span>')+(keys.ai?'':' · <span style="color:var(--warn)">Workers AI fehlt</span>');
 $('spmeta').textContent=(st.letzte?'Letzte vertonte Antwort '+fmt(st.letzte.at)+': '+st.letzte.zeichen+' Zeichen, Modell '+(st.letzte.msModell==null?'–':st.letzte.msModell+' ms')+', Stimme '+st.letzte.msStimme+' ms. ':'Noch keine vertonte Antwort in diesem Monat. ')+'Spracheingabe heute: '+(ho.anfragen||0)+' Aufnahmen'+(ho.anfragen?', Erkennung im Mittel '+Math.round(ho.ms/ho.anfragen)+' ms':'')+'.';}
$('spprobe').value='Kurz vorab: Ich bin eine KI, und meine Stimme ist künstlich erzeugt. Ich bin Goch, das Rotkehlchen von Robin – fragen Sie mich gern, woran er gerade arbeitet.';
$('spanhoeren').onclick=async()=>{$('spanhoeren').disabled=true;say('mSP','erzeugt …',true);
 try{const r=await api('goch/stimmprobe','POST',{text:$('spprobe').value,voiceId:$('spvoice').value.trim(),ttsModell:$('sptts').value});
  const bin=atob(r.daten),b=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)b[i]=bin.charCodeAt(i);
  const a=$('spaudio');if(a.src)URL.revokeObjectURL(a.src);a.src=URL.createObjectURL(new Blob([b],{type:r.mime}));a.hidden=false;a.play().catch(()=>{});
  say('mSP',r.modell+' · '+r.ms+' ms · '+r.zeichen+' Zeichen',true);const g=await api('goch');renderGoch(g);}catch(e){say('mSP',e.message);}finally{$('spanhoeren').disabled=false;}};
$('spsave').onclick=async()=>{const body={sprache:{hoeren:$('sphoeren').checked,stimme:$('spstimme').checked,modell:$('spmodell').value,ttsModell:$('sptts').value,voiceId:$('spvoice').value.trim(),zeichenMonat:+$('spzeichen').value,minutenTag:+$('spminuten').value}};
 try{const r=await api('goch','PUT',body);renderGoch(r);say('mS','Gespeichert – gilt ab der nächsten Frage (spätestens nach einer Minute).',true);}catch(e){say('mS',e.message);}};
// ---- Figuren für Vorführungen (Kunden, nur KV) ----
const NL=String.fromCharCode(10);let F=[],fEdit=null;
function renderFiguren(d){F=d.figuren||[];$('fglist').innerHTML=F.length?F.map(f=>'<li><b>'+esc(f.name.de||f.name.en||f.id)+'</b> <span class="note">'+esc(f.id)+' · '+(f.einsatz==='workshop'?'Workshop':'Messe')+' · '+(f.an?'an':'aus')+' · '+esc(f.sprachen.join('/'))+' · '+f.wissenWorte+' Wörter Wissen · geändert '+fmt(f.geaendert)+'</span> <button class="quiet" data-fg="'+esc(f.id)+'">Bearbeiten</button></li>').join(''):'<li class="note">Noch keine Kundenfigur.</li>';}
function fgOpen(f){fEdit=f||null;const v=f||{id:'kunde-',an:true,sprachen:['de'],name:{},rolle:{},begruessung:{},fragen:{},antwortenTag:200};
 $('fgedit').hidden=false;$('fgid').value=v.id;$('fgid').disabled=!!f;$('fgeinsatz').value=v.einsatz||'messe';$('fgan').checked=v.an!==false;$('fgde').checked=v.sprachen.includes('de');$('fgen').checked=v.sprachen.includes('en');
 for(const l of ['de','en']){$('fgname'+l).value=(v.name||{})[l]||'';$('fgrolle'+l).value=(v.rolle||{})[l]||'';$('fggruss'+l).value=(v.begruessung||{})[l]||'';$('fgfragen'+l).value=((v.fragen||{})[l]||[]).join(NL);}
 $('fgpers').value=v.persoenlichkeit||'';$('fgwissen').value=v.wissen||'';$('fgquellen').value=v.quellen||'';$('fgvoice').value=v.voiceId||'';$('fgtag').value=v.antwortenTag||200;$('fgdelete').hidden=!f;}
$('fglist').onclick=e=>{const b=e.target.closest('button[data-fg]');if(b){fgOpen(F.find(f=>f.id===b.dataset.fg));$('fgedit').scrollIntoView({block:'start'});}};
$('fgnew').onclick=()=>{fgOpen(null);$('fgid').focus();};
$('fgclose').onclick=()=>{$('fgedit').hidden=true;};
$('fgsave').onclick=async()=>{const per=k=>Object.fromEntries(['de','en'].map(l=>[l,$(k+l).value]));
 const body={id:$('fgid').value.trim().toLowerCase(),an:$('fgan').checked,einsatz:$('fgeinsatz').value,sprachen:[...($('fgde').checked?['de']:[]),...($('fgen').checked?['en']:[])],name:per('fgname'),rolle:per('fgrolle'),begruessung:per('fggruss'),
  fragen:Object.fromEntries(['de','en'].map(l=>[l,$('fgfragen'+l).value.split(NL).map(x=>x.trim()).filter(Boolean)])),persoenlichkeit:$('fgpers').value,wissen:$('fgwissen').value,quellen:$('fgquellen').value,voiceId:$('fgvoice').value.trim(),antwortenTag:+$('fgtag').value};
 try{const r=await api('figuren','PUT',body);renderFiguren(r);fgOpen(r.figuren.find(f=>f.id===body.id));say('mF','Gespeichert – das Messegerät holt die Figur beim nächsten Gespräch.',true);}catch(e){say('mF',e.message);}};
$('fgdelete').onclick=async()=>{if(!fEdit||!confirm('Figur „'+fEdit.id+'“ löschen? Das Messegerät kann sie danach nicht mehr laden.'))return;try{const r=await api('figuren','DELETE',{id:fEdit.id});renderFiguren(r);$('fgedit').hidden=true;}catch(e){say('mF',e.message);}};
api('figuren').then(d=>d&&renderFiguren(d)).catch(e=>{$('fglist').innerHTML='<li class="note">Nicht ladbar: '+esc(e.message)+'</li>';});
// ---- Lizenzen (21.11.2026) ----
document.querySelectorAll('button[data-lz]').forEach(b=>b.onclick=async()=>{const a=b.dataset.lz,erkl=a==='widerruf'||a==='kuendigung';
 if(a==='sperren'&&!confirm('Lizenz für dieses Werkzeug ab sofort sperren?'))return;
 try{const r=await api('lizenz','POST',{email:$('lzemail').value.trim(),werkzeug:$('lzwerkzeug').value,grund:$('lzgrund').value,aktion:erkl?'erklaerung':a,art:erkl?a:undefined});if(!r)return;
 const k=r.konto;$('lzkonto').hidden=false;$('lzkonto').textContent=k&&k.gefunden?JSON.stringify(k,null,1):'Kein Lizenzkonto zu dieser Adresse.';say('mLZ',a==='anzeigen'?'Geladen.':'Erledigt.',true);}catch(e){say('mLZ',e.message);}});
// ---- Messegeräte (Kiosk, 23.10.2026) ----
let MG=[],mgEdit=null;
function renderGeraete(d){MG=d.geraete||[];$('mglist').innerHTML=MG.length?MG.map(g=>{const s=g.stand||{},l=s.lebenszeichen,h=s.heute||{};return '<li><b>'+esc(g.name)+'</b> <span class="note">'+esc(g.id)+' · '+(g.an?'an':'aus')+' · Figuren: '+esc(g.figuren.join(', '))+' · heute '+(h.antworten||0)+' von '+g.antwortenTag+' Antworten, '+Math.round((h.sekunden||0)/60)+' von '+g.minutenTag+' Min. · '+(l?'Lebenszeichen '+fmt(l.at)+(l.online===false?' (offline)':'')+(l.commit?', Stand '+esc(String(l.commit).slice(0,7)):'')+(l.puffer?', '+esc(String(l.puffer))+' Nachricht(en) gepuffert':''):'noch kein Lebenszeichen')+'</span> <button class="quiet" data-mg="'+esc(g.id)+'">Bearbeiten</button></li>';}).join(''):'<li class="note">Noch kein Messegerät.</li>';}
function mgOpen(g){mgEdit=g||null;const v=g||{id:'messe-',name:'',an:true,figuren:['goch'],antwortenTag:300,minutenTag:60,zertifikat:''};
 $('mgedit').hidden=false;$('mgid').value=v.id;$('mgid').disabled=!!g;$('mgname').value=v.name;$('mgan').checked=v.an!==false;$('mgfiguren').value=v.figuren.join(', ');$('mgantworten').value=v.antwortenTag;$('mgminuten').value=v.minutenTag;$('mgzert').value=v.zertifikat||'';$('mgdelete').hidden=!g;$('mgrotate').hidden=!g;$('mgtoken').hidden=true;}
function mgToken(t){if(!t)return;$('mgtoken').hidden=false;$('mgtoken').textContent='Gerätenachweis – nur jetzt sichtbar, auf dem Gerät in /etc/goch-kiosk/geraet.json eintragen: '+t;}
$('mglist').onclick=e=>{const b=e.target.closest('button[data-mg]');if(b){mgOpen(MG.find(g=>g.id===b.dataset.mg));$('mgedit').scrollIntoView({block:'start'});}};
$('mgnew').onclick=()=>{mgOpen(null);$('mgid').focus();};
$('mgclose').onclick=()=>{$('mgedit').hidden=true;};
$('mgsave').onclick=async()=>{const body={id:$('mgid').value.trim().toLowerCase(),name:$('mgname').value,an:$('mgan').checked,figuren:$('mgfiguren').value.split(',').map(x=>x.trim()).filter(Boolean),antwortenTag:+$('mgantworten').value,minutenTag:+$('mgminuten').value,zertifikat:$('mgzert').value};
 try{const r=await api('geraete','PUT',body);renderGeraete(r);mgOpen(r.geraete.find(g=>g.id===body.id));mgToken(r.token);say('mMG','Gespeichert.',true);}catch(e){say('mMG',e.message);}};
$('mgrotate').onclick=async()=>{if(!mgEdit||!confirm('Neuen Nachweis erzeugen? Der alte gilt sofort nicht mehr – das Gerät braucht dann den neuen.'))return;try{const r=await api('geraete/geheimnis','POST',{id:mgEdit.id});renderGeraete(r);mgToken(r.token);}catch(e){say('mMG',e.message);}};
$('mgdelete').onclick=async()=>{if(!mgEdit||!confirm('Gerät „'+mgEdit.name+'“ löschen? Es kann sich danach nicht mehr anmelden.'))return;try{const r=await api('geraete','DELETE',{id:mgEdit.id});renderGeraete(r);$('mgedit').hidden=true;}catch(e){say('mMG',e.message);}};
api('geraete').then(d=>d&&renderGeraete(d)).catch(e=>{$('mglist').innerHTML='<li class="note">Nicht ladbar: '+esc(e.message)+'</li>';});
// ---- Blog ----
let B=null,editing=null,editorRun=0; // editorRun: wechselt mit jedem Öffnen und Schließen; die Antwort aufs Speichern darf keinen inzwischen geöffneten Beitrag überschreiben (06.11.2026)
function renderBlog(b){B=b;$('benabled').checked=b.settings.enabled;$('btde').value=b.settings.title.de;$('bten').value=b.settings.title.en;$('bide').value=b.settings.intro.de;$('bien').value=b.settings.intro.en;
 $('bsrc').innerHTML=b.visible?'Auf der Website: <b>sichtbar</b> – '+b.published+(b.published===1?' veröffentlichter Beitrag':' veröffentlichte Beiträge')+'.':'Auf der Website: <b>verborgen</b> – '+esc(b.reason)+' ('+b.published+' veröffentlicht, '+b.posts.length+' insgesamt.)';
 $('bopen').href=b.url;$('bopen').hidden=!b.visible;
 $('bposts').innerHTML=b.posts.map(p=>'<li><span class="note" style="min-width:90px">'+p.date+'</span><span class="lang">'+p.lang+'</span><span style="flex:1">'+esc(p.title)+'</span><span class="note">'+(p.status==='published'?'veröffentlicht':'Entwurf')+'</span>'+(p.status==='published'?'<button class="quiet" data-share="'+esc(p.slug)+'" title="Auf LinkedIn teilen" style="padding:4px 10px;font-size:13px">LinkedIn</button>':'')+'<button class="quiet" data-slug="'+esc(p.slug)+'" style="padding:4px 10px;font-size:13px">Bearbeiten</button></li>').join('');
 $('bnote').textContent=b.posts.length?'':'Noch keine Beiträge. „+ Neuer Beitrag“ legt den ersten an; als Entwurf bleibt er unsichtbar, bis du ihn veröffentlichst.';}
let savedTranslation = '';
function translationOptions(selected) {
 const field = $('ptranslation'), lang = $('plang').value;
 field.replaceChildren(new Option('Keine Zuordnung', ''));
 for (const p of B?.posts || []) {
   if (p.slug === editing || p.lang === lang || (p.translation && p.translation !== editing)) continue;
   field.add(new Option(p.title + ' · ' + p.date + (p.status === 'draft' ? ' · Entwurf' : ''), p.slug));
 }
 field.value = selected || '';
 if (field.selectedIndex < 0) field.selectedIndex = 0;
}
function openEditor(p,meta){editorRun++;editing=p?p.slug:null;savedStatus=p?p.status:null;$('beditor').hidden=false;$('mP').textContent='';
 $('ptitle').value=p?p.title:'';$('pdate').value=p?p.date:new Date().toISOString().slice(0,10);$('plang').value=p?p.lang:'de';$('pstatus').value=p?p.status:'draft';$('psummary').value=p?p.summary:'';$('pbody').value=p?p.body:'';
 savedTranslation=p?.translation||'';translationOptions(savedTranslation);
 $('pslug').textContent=p?'Adresse: '+B.url+p.slug+'/':'Die Adresse entsteht aus dem Titel und bleibt danach fest.';
 $('bprev').hidden=!p;$('bprev').disabled=!(meta&&meta.hasPrev);$('bdel').hidden=!p;$('bhist').hidden=!p;if(meta)$('bhist').href=meta.historyUrl;
 $('beditor').scrollIntoView({behavior:'smooth',block:'start'});$('ptitle').focus();}
function postBody(){return {slug:editing||'',title:$('ptitle').value,date:$('pdate').value,lang:$('plang').value,status:$('pstatus').value,translation:$('ptranslation').value,expectedTranslation:savedTranslation,summary:$('psummary').value,body:$('pbody').value};}
$('bsave').onclick=async()=>{if(!confirm('Blog-Einstellungen jetzt veröffentlichen?'))return;try{const r=await api('blog/settings','PUT',{enabled:$('benabled').checked,title:{de:$('btde').value,en:$('bten').value},intro:{de:$('bide').value,en:$('bien').value}});renderBlog(r);say('mB',r.note,true);}catch(e){say('mB',e.message);}};
$('bnew').onclick=()=>openEditor(null);
$('bposts').onclick=async e=>{const sh=e.target.closest('button[data-share]');if(sh){const p=B.posts.find(x=>x.slug===sh.dataset.share);openLinkedIn(shareText(p.summary,p.title,shareUrlFor(p.slug)),shareUrlFor(p.slug));return;}const b=e.target.closest('button[data-slug]');if(!b)return;try{const d=await api('blog/post?slug='+encodeURIComponent(b.dataset.slug));openEditor(d.post,d);}catch(err){say('mB',err.message);}};
$('bcancel').onclick=()=>{editorRun++;$('beditor').hidden=true;editing=null;pvLayout();};
$('bpsave').onclick=async()=>{const st=$('pstatus').value;if(!confirm(st==='published'?'Beitrag jetzt veröffentlichen?':'Beitrag als Entwurf speichern?'))return;const run=editorRun;$('bpsave').disabled=true;try{const r=await api('blog/post','PUT',postBody());renderBlog(r);if(run!==editorRun){say('mB',r.note,true);return;}dropDraft();editing=r.slug;savedTranslation=r.posts.find(p=>p.slug===editing)?.translation||'';translationOptions(savedTranslation);dropDraft();savedStatus=st;shareBox();$('pslug').textContent='Adresse: '+r.url+r.slug+'/';$('bprev').hidden=false;$('bdel').hidden=false;$('bhist').hidden=false;$('bhist').href=r.historyUrl+'/'+r.slug+'.md';say('mP',r.note,true);}catch(e){say('mP',e.message);}finally{$('bpsave').disabled=false;}};
$('bdel').onclick=async()=>{if(!editing||!confirm('Diesen Beitrag löschen? Er verschwindet von der Website; im Verlauf auf GitHub bleibt er erhalten.'))return;try{const r=await api('blog/post','DELETE',{slug:editing});renderBlog(r);dropDraft();$('beditor').hidden=true;editing=null;pvLayout();say('mB',r.note,true);}catch(e){say('mP',e.message);}};
$('bprev').onclick=async()=>{if(!editing||!confirm('Vorige Fassung dieses Beitrags wiederherstellen? (Als neue Änderung, nichts geht verloren.)'))return;try{const r=await api('blog/post/restore','POST',{slug:editing});renderBlog(r);const d=await api('blog/post?slug='+encodeURIComponent(editing));openEditor(d.post,d);say('mP',r.note,true);}catch(e){say('mP',e.message);}};
// ---- Editor: Werkzeuge ----
// Alle Änderungen am Text laufen über replaceRange, damit ⌘Z (Rückgängig) im Browser weiter funktioniert.
const T=$('pbody');
function replaceRange(a,b,text,sa,sb){T.focus();T.setSelectionRange(a,b);let ok=false;try{ok=document.execCommand('insertText',false,text);}catch(e){}
 if(!ok||T.value.slice(a,a+text.length)!==text){T.setRangeText(text,a,b,'end');}
 T.setSelectionRange(sa==null?a+text.length:sa,sb==null?(sa==null?a+text.length:sa):sb);changed();}
function selection(){let a=T.selectionStart||0,b=T.selectionEnd||0;const v=T.value;while(a<b&&/\\s/.test(v[a]))a++;while(b>a&&/\\s/.test(v[b-1]))b--;return [a,b];}
function wrap(m,ph){const [a,b]=selection(),v=T.value,s=v.slice(a,b);
 if(s.length>=2*m.length&&s.startsWith(m)&&s.endsWith(m)){replaceRange(a,b,s.slice(m.length,s.length-m.length),a,b-2*m.length);return;}
 if(v.slice(a-m.length,a)===m&&v.slice(b,b+m.length)===m){replaceRange(a-m.length,b+m.length,s,a-m.length,b-m.length);return;}
 const t=s||ph,sp=!s&&a>0&&!/[\\s(]/.test(v[a-1])?' ':'';replaceRange(a,b,sp+m+t+m,a+sp.length+m.length,a+sp.length+m.length+t.length);}
const PREFIX={h:/^##\\s+/,ul:/^[-*]\\s+/,ol:/^\\d+\\.\\s+/,q:/^>\\s?/},ANY=/^(#{2,3}\\s+|[-*]\\s+|\\d+\\.\\s+|>\\s?)/,PH={h:'Zwischenüberschrift',ul:'Punkt',ol:'Punkt',q:'Zitat'};
function block(kind){const v=T.value;let [a,b]=[T.selectionStart||0,T.selectionEnd||0];if(b>a&&v[b-1]==='\\n')b--;
 const ls=v.lastIndexOf('\\n',a-1)+1;let le=v.indexOf('\\n',kind==='h'?a:b);if(le<0)le=v.length;
 const L=v.slice(ls,le).split('\\n');const re=PREFIX[kind];const on=L.every(l=>re.test(l));let out,ph=false;
 if(on)out=L.map(l=>l.replace(re,''));
 else{const clean=L.map(l=>l.replace(ANY,''));if(clean.length===1&&!clean[0]){clean[0]=PH[kind];ph=true;}
  out=clean.map((l,i)=>kind==='h'?'## '+l:kind==='ul'?'- '+l:kind==='ol'?(i+1)+'. '+l:'> '+l);}
 // Ein Block braucht Leerzeilen um sich, sonst hängt er am Absatz davor oder danach.
 let pre='',post='';if(!on){if(ls>=2&&v[ls-2]!=='\\n')pre='\\n';if(le<v.length&&v[le+1]&&v[le+1]!=='\\n')post='\\n';}
 const body=out.join('\\n');const p0=ls+pre.length;
 if(ph){const m=body.length-PH[kind].length;replaceRange(ls,le,pre+body+post,p0+m,p0+body.length);}else replaceRange(ls,le,pre+body+post,p0,p0+body.length);}
// Ein Block (Bild, Karte, Video, Linie) steht allein zwischen Leerzeilen; der Cursor landet danach in einer eigenen Leerzeile.
function insertAtCursor(text){const a=T.selectionStart||0,b=T.selectionEnd||0;const before=T.value.slice(0,a);let k=b;while(T.value[k]==='\\n')k++;const rest=T.value.slice(k);
 const pad=before&&!before.endsWith('\\n\\n')?(before.endsWith('\\n')?'\\n':'\\n\\n'):'';const ins=pad+text+'\\n\\n'+(rest?'\\n\\n':'');
 replaceRange(a,k,ins,a+pad.length+text.length+2);}
function linkBox(){const [a,b]=selection();const s=T.value.slice(a,b);const isUrl=/^https?:\\/\\/\\S+$/i.test(s);$('platext').value=isUrl?'':s;$('plaurl').value=isUrl?s:'';$('plink').hidden=false;$('mLa').textContent='';(isUrl||!s?$('platext'):$('plaurl')).focus();}
$('plax').onclick=()=>{$('plink').hidden=true;T.focus();};
$('plaok').onclick=()=>{const t=$('platext').value.trim().replace(/[\\[\\]]/g,''),u=$('plaurl').value.trim().replace(/\\)/g,'%29').replace(/\\s/g,'%20');
 if(!t)return say('mLa','Bitte einen Linktext angeben.');if(!/^(https?:\\/\\/\\S+|mailto:\\S+@\\S+)$/i.test(u))return say('mLa','Die Adresse muss mit https:// beginnen.');
 const [a,b]=selection();replaceRange(a,b,'['+t+']('+u+')');$('plink').hidden=true;};
$('plaurl').onkeydown=$('platext').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('plaok').click();}if(e.key==='Escape'){$('plax').click();}};
$('ptools').onclick=e=>{const b=e.target.closest('button[data-t]');if(!b)return;const k=b.dataset.t;
 if(k==='b')wrap('**','fett');else if(k==='i')wrap('*','kursiv');else if(k==='a')linkBox();else if(k==='hr')insertAtCursor('---');else block(k);};
T.onkeydown=e=>{if(!(e.metaKey||e.ctrlKey)||e.altKey)return;const k=e.key.toLowerCase();if(k==='b'){e.preventDefault();wrap('**','fett');}else if(k==='i'){e.preventDefault();wrap('*','kursiv');}else if(k==='k'){e.preventDefault();linkBox();}};
// Wortzahl und lokale Sicherung (im Browser, nur auf diesem Gerät) – falls die Sitzung abläuft oder der Tab zugeht.
let draftTimer=null;function draftKey(){return 'redaktion:entwurf:'+(editing||'neu');}
function count(){const w=(T.value.match(/\\S+/g)||[]).length;$('pcount').textContent=w?w+(w===1?' Wort':' Wörter')+' · ≈ '+Math.max(1,Math.round(w/200))+' Min. Lesezeit':'';}
function changed(){count();refreshPreview();clearTimeout(draftTimer);draftTimer=setTimeout(()=>{try{const d=postBody();if(d.title||d.body||d.summary)localStorage.setItem(draftKey(),JSON.stringify({at:new Date().toISOString(),...d}));}catch(e){}},600);}
T.oninput=changed;['ptitle','psummary'].forEach(id=>{$(id).oninput=changed;});
function dropDraft(){clearTimeout(draftTimer);try{localStorage.removeItem(draftKey());}catch(e){}$('pdraft').hidden=true;}
function offerDraft(p){$('pdraft').hidden=true;let d=null;try{d=JSON.parse(localStorage.getItem(draftKey()));}catch(e){}if(!d)return;
 const same=d.body===(p?p.body:'')&&d.title===(p?p.title:'')&&d.summary===(p?p.summary:'')&&(!('translation' in d)||d.translation===(p?.translation||''));if(same){dropDraft();return;}
 $('pdrafttext').textContent='Hier liegt ein nicht gespeicherter Text vom '+fmt(d.at)+(d.title?' („'+d.title+'“)':'')+'.';$('pdraft').hidden=false;
 $('pdraftuse').onclick=()=>{$('ptitle').value=d.title||'';$('psummary').value=d.summary||'';T.value=d.body||'';if(d.date)$('pdate').value=d.date;if(d.lang)$('plang').value=d.lang;if(d.status)$('pstatus').value=d.status;translationOptions(d.translation??savedTranslation);$('pdraft').hidden=true;changed();};
 $('pdraftdrop').onclick=()=>{if(confirm('Den nicht gespeicherten Text verwerfen?'))dropDraft();};}
// ---- Einfügen: Bild, Verweis-Karte, YouTube ----
function renderImages(list){$('pimgs').innerHTML=list.length?list.map(i=>'<span style="display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line);border-radius:6px;padding:4px 6px;font-size:12px"><img src="'+esc(B.url)+'bilder/'+esc(i.name)+'" alt="" style="height:36px;width:48px;object-fit:cover;border-radius:3px;background:#eee"><span>'+esc(i.name)+'</span><button class="quiet" data-ins="'+esc(i.name)+'" style="padding:2px 8px;font-size:12px">einfügen</button><button class="x" data-del="'+esc(i.name)+'" title="Bild löschen">×</button></span>').join(''):'<span class="note">noch keine</span>';}
async function shrink(file){const url=URL.createObjectURL(file);try{const img=await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=()=>rej(new Error('Bild nicht lesbar.'));i.src=url;});
 const max=1600,k=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight));const w=Math.round(img.naturalWidth*k),h=Math.round(img.naturalHeight*k);const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(img,0,0,w,h);
 const png=file.type==='image/png'&&file.size<400000;const data=c.toDataURL(png?'image/png':'image/jpeg',0.84);return data;}finally{URL.revokeObjectURL(url);}}
$('pimg').onchange=async()=>{const f=$('pimg').files[0];if(!f)return;$('mI').className='msg';$('mI').textContent='wird hochgeladen …';try{const data=await shrink(f);const r=await api('blog/image','POST',{name:f.name,alt:$('palt').value,data});insertAtCursor(r.markdown);renderImages(r.images);$('palt').value='';say('mI','Bild gespeichert und eingefügt.',true);}catch(e){say('mI',e.message);}finally{$('pimg').value='';}};
$('pimgs').onclick=async e=>{const ins=e.target.closest('button[data-ins]');if(ins){insertAtCursor('!['+($('palt').value||'').replace(/[\\[\\]]/g,'')+'](bilder/'+ins.dataset.ins+')');return;}const del=e.target.closest('button[data-del]');if(del&&confirm('Bild „'+del.dataset.del+'“ löschen? Geht nur, wenn kein Beitrag es verwendet.')){try{const r=await api('blog/image','DELETE',{name:del.dataset.del});renderImages(r.images);}catch(err){say('mI',err.message);}}};
const cleanUrl=u=>u.trim().replace(/\\)/g,'%29').replace(/\\s/g,'%20');
$('prok').onclick=()=>{const u=cleanUrl($('prurl').value),t=$('prtitle').value.trim().replace(/[\\[\\]]/g,''),x=$('prtext').value.trim().replace(/^>\\s*/,'');
 if(!/^https:\\/\\/[^\\s/]+\\.[^\\s/]+/i.test(u))return say('mR','Die Adresse muss mit https:// beginnen, z. B. https://www.linkedin.com/posts/…');
 if(!t)return say('mR','Bitte einen Titel angeben – er steht groß auf der Karte.');
 insertAtCursor('> ['+t+']('+u+')'+(x?'\\n> '+x:''));$('prurl').value=$('prtitle').value=$('prtext').value='';say('mR','Karte eingefügt.',true);};
const YT=/^https?:\\/\\/(?:www\\.|m\\.)?(?:youtube\\.com\\/(?:watch\\?(?:[^#\\s]*&)?v=|shorts\\/|live\\/)|youtu\\.be\\/)([A-Za-z0-9_-]{11})(?:[?&#][^\\s]*)?$/;
function ytId(){const m=$('pyurl').value.trim().match(YT);return m?m[1]:null;}
$('pyurl').oninput=()=>{const id=ytId();$('pyprev').hidden=!id;$('mY').textContent='';if(id){$('pyimg').src='https://i.ytimg.com/vi/'+id+'/mqdefault.jpg';$('pytext').textContent='Video erkannt (Kennung '+id+').';}};
$('pyok').onclick=()=>{const id=ytId();if(!id)return say('mY','Das ist keine YouTube-Adresse. Sie sieht so aus: https://www.youtube.com/watch?v=… oder https://youtu.be/…');
 const t=$('pytitle').value.trim().replace(/\\s+/g,' ');insertAtCursor('https://www.youtube.com/watch?v='+id+(t?'\\n'+t:''));$('pyurl').value=$('pytitle').value='';$('pyprev').hidden=true;say('mY','Video eingefügt.',true);};
$('prurl').oninput=()=>{$('mR').textContent='';};
// ---- Live-Vorschau: derselbe Renderer wie im Worker (makeRenderer aus blog.js), hier im Browser ----
// Die Seitenhülle (Design der Website) kommt einmal vom Worker; danach wird nur der Artikel neu gezeichnet –
// im Rahmen rechts bzw. unten und, auf Wunsch, in einem eigenen Fenster für den zweiten Bildschirm.
// Der Bündler (esbuild) darf hier keine Helfer wie __name einschleusen – wrangler.toml: keep_names = false;
// zur Sicherheit ein Schutz, damit ein Fehler im Renderer nie das übrige Dashboard lahmlegt.
window.__name=window.__name||(f=>f);let R=null;try{R=(${blog.makeRenderer.toString()})();}catch(e){console.error('Vorschau-Renderer',e);}
const previewLanguageLink = (${blog.sprachwechsel.toString()});
let pvShell='',pvWin=null,pvTimer=null,pvWatch=null,previewRun=0;
const pvOff=()=>{try{return localStorage.getItem('redaktion:vorschau')==='aus';}catch(e){return false;}};
function pvLayout(){const off=pvOff(),win=!!(pvWin&&!pvWin.closed);$('ed').classList.toggle('nopv',off||win);$('bpvshow').hidden=!off||win;document.body.classList.toggle('editing',!$('beditor').hidden&&!off&&!win);}
function articleHtml(){if(!R)return '<p class="meta">Live-Vorschau nicht verfügbar – bitte Robin Bescheid geben.</p>';const d=postBody();const lang=d.lang==='en'?'en':'de';const date=/^\\d{4}-\\d{2}-\\d{2}$/.test(d.date)?d.date:new Date().toISOString().slice(0,10);const site=B?B.url.replace(/blog\\/$/,''):'';
 const partner=B?.posts.find(p=>p.slug===d.translation&&p.lang!==lang&&p.status==='published');
 const w=previewLanguageLink(lang,site,partner?.slug);
 return '<h1>'+R.esc(d.title||'Ohne Titel')+'</h1>\\n<p class="meta"><time datetime="'+date+'">'+R.dateText(date,lang)+'</time> · <a href="'+R.esc(w.href)+'" lang="'+w.lang+'" hreflang="'+w.lang+'">'+R.esc(w.label)+'</a></p>\\n'+R.renderMarkdown(d.body,site+'blog/',lang);}
function paint(doc){if(!doc)return;const art=doc.querySelector('article');if(!art)return;const lang=$('plang').value==='en'?'en':'de';art.innerHTML=articleHtml();art.lang=lang;doc.documentElement.lang=lang;doc.title=($('ptitle').value||'Ohne Titel')+' – Vorschau';
 doc.querySelectorAll('.yt-play').forEach(b=>{b.onclick=()=>{const box=b.closest('.yt'),f=doc.createElement('iframe');f.src='https://www.youtube-nocookie.com/embed/'+box.dataset.video+'?autoplay=1&rel=0';f.title=box.dataset.title;f.allow='autoplay; encrypted-media; picture-in-picture';f.allowFullscreen=true;box.replaceChildren(f);box.classList.add('yt-on');};});}
function refreshPreview(){clearTimeout(pvTimer);pvTimer=setTimeout(()=>{const f=$('bframe');if(pvShell&&f.contentDocument&&f.contentDocument.querySelector('article'))paint(f.contentDocument);if(pvWin&&!pvWin.closed)paint(pvWin.document);if(!$('pshare').hidden)renderCard();},120);}
async function loadPreview(){const run=++previewRun;pvLayout();$('pvnote').textContent='';try{const d=await api('blog/preview','POST',{...postBody(),body:''});if(run!==previewRun)return;pvShell=d.html;const f=$('bframe');f.onload=()=>paint(f.contentDocument);f.srcdoc=pvShell;if(pvWin&&!pvWin.closed)openPvWin(false);}catch(e){$('pvnote').textContent='Vorschau nicht ladbar: '+e.message;}}
function openPvWin(focus=true){const w=pvWin&&!pvWin.closed?pvWin:window.open('','rjl-vorschau','width=780,height=960');if(!w){say('mP','Der Browser hat das Fenster blockiert – bitte Pop-ups für diese Seite erlauben.');return;}
 pvWin=w;w.document.open();w.document.write(pvShell);w.document.close();paint(w.document);if(focus)w.focus();pvLayout();
 clearInterval(pvWatch);pvWatch=setInterval(()=>{if(!pvWin||pvWin.closed){clearInterval(pvWatch);pvWin=null;pvLayout();refreshPreview();}},800);}
$('bpvwin').onclick=()=>{if(!pvShell)return say('mP','Die Vorschau lädt noch – gleich noch einmal drücken.');openPvWin();};
$('bpvhide').onclick=()=>{try{localStorage.setItem('redaktion:vorschau','aus');}catch(e){}pvLayout();};
$('bpvshow').onclick=()=>{try{localStorage.removeItem('redaktion:vorschau');}catch(e){}pvLayout();refreshPreview();};
$('plang').onchange=()=>{translationOptions($('ptranslation').value);changed();loadPreview();};
$('ptranslation').onchange=()=>{changed();loadPreview();};
$('pdate').onchange=changed;
window.addEventListener('beforeunload',()=>{if(pvWin&&!pvWin.closed)pvWin.close();});
// ---- Teilen: LinkedIn (Stufe 1 – öffnet LinkedIns Teilen-Fenster mit vorbelegtem Text; gepostet wird dort) ----
let savedStatus=null;
function shareUrlFor(slug){return B?B.url+slug+'/':'';}
function shareText(summary,title,url){return (summary||title||'').trim()+'\\n\\n'+url;}
function shareBox(){const on=!!(editing&&savedStatus==='published');$('pshare').hidden=!on;if(!on)return;const url=shareUrlFor(editing);$('psurl').textContent=url;
 if($('pstext').dataset.slug!==editing){$('pstext').dataset.slug=editing;$('pstext').value=shareText($('psummary').value,$('ptitle').value,url);$('pitext').value=instaText();}
 $('pishare').hidden=!(navigator.canShare&&navigator.canShare({files:[new File([''],'x.png',{type:'image/png'})]}));renderCard();}
// Am Rechner nimmt LinkedIn den Text vorbelegt entgegen (inoffiziell, klappt seit Jahren); auf dem Handy nur den Link – dort Text kopieren und einfügen.
function openLinkedIn(text,url){const mobile=matchMedia('(max-width: 900px)').matches;const u=(text.trim()&&!mobile)?'https://www.linkedin.com/feed/?shareActive=true&text='+encodeURIComponent(text.trim()):'https://www.linkedin.com/sharing/share-offsite/?url='+encodeURIComponent(url);
 const w=window.open(u,'_blank','noopener');if(!w)say('mS','Der Browser hat das Fenster blockiert – bitte Pop-ups für diese Seite erlauben.');}
$('pshareli').onclick=()=>openLinkedIn($('pstext').value,shareUrlFor(editing));
$('pscopy').onclick=async()=>{try{await navigator.clipboard.writeText($('pstext').value);say('mS','Text kopiert.',true);}catch(e){say('mS','Kopieren nicht möglich – bitte den Text markieren und kopieren.');}};
// ---- Instagram: Bild und Text vorbereiten. Instagram hat kein Teilen-Fenster für Webseiten, Beiträge brauchen
// ein Bild, Links im Text sind nicht anklickbar – also: Karte im Stil der Seite (Canvas) + Text zum Kopieren.
const siteUrl=()=>B?B.url.replace(/blog\\/$/,''):'';
const siteHost=()=>{try{const u=new URL(siteUrl());return u.host+u.pathname.replace(/\\/$/,'');}catch(e){return '';}};
let cardAssets=null;
function loadImg(u){return new Promise(res=>{const i=new Image();i.crossOrigin='anonymous';i.onload=()=>res(i);i.onerror=()=>res(null);i.src=u;});}
async function loadCardAssets(){if(cardAssets)return cardAssets;const site=siteUrl();const [paper,bird]=await Promise.all([loadImg(site+'assets/papier.jpg'),loadImg(site+'assets/signatur-rotkehlchen.png')]);
 try{const f=new FontFace('EB Garamond','url('+site+'assets/fonts/eb-garamond-latin.woff2)');await f.load();document.fonts.add(f);}catch(e){}cardAssets={paper,bird};return cardAssets;}
function wrapLines(x,text,maxW){const out=[];let cur='';for(const w of text.split(/\\s+/)){const t=cur?cur+' '+w:w;if(cur&&x.measureText(t).width>maxW){out.push(cur);cur=w;}else cur=t;}if(cur)out.push(cur);return out;}
// Karte: Papier, Name in Kapitälchen, Kupferstrich, Titel in Garamond-Grün, Datum, Rotkehlchen, Adresse. w>h = Linkvorschau, sonst Instagram.
function drawCard(c,w,h){const a=cardAssets||{},x=c.getContext('2d');c.width=w;c.height=h;const wide=w>h;
 x.fillStyle='#F3EFE5';x.fillRect(0,0,w,h);if(a.paper){try{x.fillStyle=x.createPattern(a.paper,'repeat');x.fillRect(0,0,w,h);}catch(e){}}
 const pad=Math.round(w*(wide?0.06:0.085)),serif='"EB Garamond","Cormorant Garamond",Baskerville,Georgia,serif',sans='"Helvetica Neue",Arial,sans-serif';
 x.textBaseline='alphabetic';x.fillStyle='#0B3D2E';x.font='500 '+Math.round(w*(wide?0.017:0.024))+'px '+serif;try{x.letterSpacing='0.2em';}catch(e){}x.fillText('ROBIN JAMES LEWIS',pad,pad+Math.round(w*0.018));try{x.letterSpacing='0px';}catch(e){}
 x.fillStyle='#B8724F';x.fillRect(pad,pad+Math.round(w*(wide?0.032:0.042)),Math.round(w*0.07),2);
 const d=postBody(),title=(d.title||'Ohne Titel').trim(),maxW=w-2*pad-(wide?Math.round(w*0.24):0);let size=Math.round(w*(wide?0.056:0.078)),lines;
 for(;;){x.font='400 '+size+'px '+serif;lines=wrapLines(x,title,maxW);if(lines.length*size*1.15>h*(wide?0.46:0.5)&&size>Math.round(w*0.035))size-=4;else break;}
 const lh=Math.round(size*1.15);let y=Math.round(h*0.3)+size;x.fillStyle='#0B3D2E';for(const l of lines){x.fillText(l,pad,y);y+=lh;}
 const lang=d.lang==='en'?'en':'de',date=/^\\d{4}-\\d{2}-\\d{2}$/.test(d.date)?d.date:new Date().toISOString().slice(0,10);
 x.fillStyle='#9A9A9A';x.font='400 '+Math.round(w*(wide?0.02:0.026))+'px '+sans;x.fillText(R?R.dateText(date,lang):date,pad,y+Math.round(w*0.012));
 if(a.bird){const bw=Math.round(w*(wide?0.2:0.3)),bh=Math.round(bw*a.bird.naturalHeight/a.bird.naturalWidth);x.drawImage(a.bird,w-pad-bw,h-pad-bh+Math.round(w*0.015),bw,bh);}
 x.fillStyle='#5C5C5C';x.font='400 '+Math.round(w*(wide?0.017:0.022))+'px '+sans;x.fillText(siteHost(),pad,h-pad);}
async function renderCard(){if($('pshare').hidden)return;await loadCardAssets();drawCard($('pcard'),1080,1080);}
function instaText(){const d=postBody();const en=d.lang==='en';return [d.title.trim(),(d.summary||'').trim(),en?'Full post via the link in my profile.':'Den ganzen Beitrag gibt es über den Link in meinem Profil.'].filter(Boolean).join('\\n\\n');}
function cardBlob(w,h,type,q){const c=document.createElement('canvas');drawCard(c,w,h);return new Promise(res=>c.toBlob(res,type,q));}
$('pidown').onclick=async()=>{await loadCardAssets();const b=await cardBlob(1080,1080,'image/png');const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='instagram-'+(editing||'beitrag')+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);say('mIg','Bild gespeichert (1080 × 1080).',true);};
$('picopy').onclick=async()=>{try{await navigator.clipboard.writeText($('pitext').value);say('mIg','Text kopiert.',true);}catch(e){say('mIg','Kopieren nicht möglich – bitte den Text markieren und kopieren.');}};
$('piopen').onclick=()=>{if(!window.open('https://www.instagram.com/','_blank','noopener'))say('mIg','Der Browser hat das Fenster blockiert – bitte Pop-ups erlauben.');};
$('pishare').onclick=async()=>{await loadCardAssets();const b=await cardBlob(1080,1080,'image/png');const file=new File([b],'instagram-'+(editing||'beitrag')+'.png',{type:'image/png'});
 try{await navigator.share({files:[file],text:$('pitext').value});}catch(e){if(e.name!=='AbortError')say('mIg','Teilen nicht möglich: '+e.message);}};
$('picard').onclick=async()=>{if(!editing)return;$('picard').disabled=true;say('mIg','speichert …');try{await loadCardAssets();const b=await cardBlob(1200,630,'image/jpeg',0.86);const data=await new Promise(res=>{const r=new FileReader();r.onload=()=>res(r.result);r.readAsDataURL(b);});
 const r=await api('blog/image','POST',{name:'karte',card:editing,data});renderImages(r.images);say('mIg','Vorschaubild gespeichert – gilt für Linkvorschauen, sobald die Seite neu gebaut ist (etwa eine Minute).',true);}catch(e){say('mIg',e.message);}finally{$('picard').disabled=false;}};
const _openEditor=openEditor;openEditor=function(p,meta){_openEditor(p,meta);$('plink').hidden=true;count();offerDraft(p);shareBox();loadPreview();api('blog/images').then(d=>d&&renderImages(d.images)).catch(()=>{});};
api('blog').then(b=>b&&renderBlog(b)).catch(e=>{$('bsrc').textContent='Blog nicht ladbar: '+e.message;});
async function api(p,method='GET',body){const r=await fetch('/admin/api/'+p,{method,headers:H,body:body?JSON.stringify(body):undefined});if(r.status===401){location.reload();return null;}const d=await r.json().catch(()=>({error:'Antwort unlesbar'}));if(!r.ok)throw new Error(d.error||('Fehler '+r.status));return d;}
function say(id,txt,ok){const m=$(id);m.className='msg '+(ok?'ok':'warn');m.textContent=txt;if(ok)setTimeout(()=>{if(m.textContent===txt)m.textContent='';},6000);}
function fmt(iso){if(!iso)return '';const d=new Date(iso);return d.toLocaleString('de-DE',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'})+' Uhr';}
function src(c){if(c.error)return 'Repository nicht erreichbar: '+esc(c.error);if(!c.meta)return 'Quelle: <b>mitgelieferte Datei</b> (GitHub-Schlüssel fehlt).';const l=c.meta.last;return l?'Zuletzt geändert '+fmt(l.date)+' – „'+esc(l.message)+'“':'Im Repository, noch ohne Verlauf.';}
let S=null;
function render(s){S=s;
 const today=new Date().toISOString().slice(0,10);const t=s.usage.find(u=>u.date===today);$('today').textContent=t?t.n:0;$('perDay').textContent=s.limits.perDay;
 const cut=new Date(Date.now()-30*864e5).toISOString().slice(0,10);const last=s.usage.filter(u=>u.date>=cut);$('month').textContent=last.reduce((a,u)=>a+u.n,0);
 $('alert').textContent=s.alert?'aktiv':'keiner';$('alert').style.color=s.alert?'var(--warn)':'var(--ok)';
 const byDate=Object.fromEntries(last.map(u=>[u.date,u.n]));const max=Math.max(1,...last.map(u=>u.n));const bars=[];
 for(let i=29;i>=0;i--){const d=new Date(Date.now()-i*864e5).toISOString().slice(0,10);const n=byDate[d]||0;bars.push('<i style="height:'+Math.round(n/max*100)+'%" title="'+d+': '+n+'"></i>');}
 $('days').innerHTML=bars.join('');
 const pw=s.content.profile?s.content.profile.fields.text.split(/\\s+/).filter(Boolean).length:s.profileWords;
 $('meta').textContent='Modell '+s.model+' · Profil '+pw+' Wörter (≈ '+Math.round(pw*4.4/100)*100+' Tokens) · Grenzen: '+s.limits.perHour+' je Stunde und Adresse, '+s.limits.turns+' Fragen je Gespräch.';
 $('qs').innerHTML=s.unanswered.map(q=>'<li><span class="n">'+q.n+'×</span><span class="lang">'+q.lang+'</span><span style="flex:1">'+esc(q.q)+'</span><span class="note">'+q.last+'</span><button class="x" title="erledigt" data-k="'+esc(q.key)+'">✓</button></li>').join('');
 $('qnote').textContent=s.unanswered.length?'✓ entfernt die Frage aus der Liste – wenn du sie ins Profil aufgenommen hast oder sie nichts für Goch ist.':'Nichts offen.';
 $('ghnote').hidden=s.github;$('ghnote').textContent='Veröffentlichen ist noch nicht freigeschaltet: Der GitHub-Schlüssel fehlt. Lesen geht, Schreiben noch nicht.';
 const A=s.content.aktuell,L=s.content.links,P=s.content.profile;
 if(P){$('psrc').innerHTML=src(P);if(document.activeElement!==$('ptext'))$('ptext').value=P.fields.text;$('prevP').disabled=!(P.meta&&P.meta.hasPrev);$('saveP').disabled=!s.github;$('histP').href=P.historyUrl;$('histP').hidden=!P.historyUrl;pwords();}
 $('asrc').innerHTML=src(A);$('stand').value=A.fields.stand;$('de').value=A.fields.de;$('en').value=A.fields.en;$('prevA').disabled=!(A.meta&&A.meta.hasPrev);$('saveA').disabled=!s.github;$('histA').href=A.historyUrl;$('histA').hidden=!A.historyUrl;
 for(const [x,key] of WK){const W=s.content[key];$('wsec'+x).hidden=!W;if(!W)continue;const D=WD[x]=W.fields.datei;$('wsrc'+x).innerHTML=src(W);$('wdatei'+x).textContent=D&&D.fassung?'Datei '+D.name+' · Fassung '+D.fassung+' vom '+D.datum+' · '+(D.bytes/1e6).toFixed(1).replace('.',',')+' MB':'Noch keine Datei eingespielt.';
  for(const [id,k] of [['wbeschr','beschreibung'],['wneu','neuigkeiten'],['wnutz','nutzung'],['wen','hinweis']])if(document.activeElement!==$(id+x))$(id+x).value=W.fields[k]||'';
  $('prevW'+x).disabled=!(W.meta&&W.meta.hasPrev);$('saveW'+x).disabled=!s.github||!(D&&D.fassung);$('histW'+x).href=W.historyUrl;$('histW'+x).hidden=!W.historyUrl;}
 $('lsrc').innerHTML=src(L);$('rows').innerHTML='';L.fields.rows.forEach(addRow);$('prevL').disabled=!(L.meta&&L.meta.hasPrev);$('saveL').disabled=!s.github;$('histL').href=L.historyUrl;$('histL').hidden=!L.historyUrl;}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function addRow(r={}){const tr=document.createElement('tr');tr.innerHTML=['id','when','de','en','url'].map(k=>'<td><input data-k="'+k+'" value="'+esc(r[k]||'')+'"'+(k==='url'?' placeholder="https://…"':'')+'></td>').join('')+'<td><button class="x" title="Zeile entfernen">×</button></td>';tr.querySelector('.x').onclick=()=>tr.remove();$('rows').append(tr);}
function rows(){return [...$('rows').querySelectorAll('tr')].map(tr=>Object.fromEntries([...tr.querySelectorAll('input')].map(i=>[i.dataset.k,i.value])));}
$('addRow').onclick=()=>addRow();
async function publish(key,msgId,body){try{const s=await api('content/'+key,'PUT',{...body,wissen:${JSON.stringify(STUDIO_VERSION)}});render(s);say(msgId,s.note||'Veröffentlicht – als Änderung im Repository gespeichert.',true);}catch(e){say(msgId,e.message);}}
const WK=[['','werkzeug'],['E','werkzeugEn'],['R','werkzeugEr'],['RE','werkzeugErEn']],WD={};
for(const [x,key] of WK){
 $('saveW'+x).onclick=()=>{if(confirm('Texte der Werkzeug-Seite jetzt veröffentlichen?'))publish(key,'mW'+x,{beschreibung:$('wbeschr'+x).value,neuigkeiten:$('wneu'+x).value,nutzung:$('wnutz'+x).value,hinweis:$('wen'+x).value,datei:WD[x]});};
 $('prevW'+x).onclick=async()=>{if(!confirm('Vorige Fassung der Werkzeug-Seite wiederherstellen? (Als neue Änderung, nichts geht verloren.)'))return;try{render(await api('content/'+key,'POST'));say('mW'+x,'Vorige Fassung ist live.',true);}catch(e){say('mW'+x,e.message);}};}
$('saveA').onclick=()=>{if(confirm('„Angebote von robin.vision“ jetzt veröffentlichen?'))publish('aktuell','mA',{stand:$('stand').value,de:$('de').value,en:$('en').value});};
function pwords(){const n=$('ptext').value.split(/\\s+/).filter(Boolean).length;$('pwords').textContent=n+' Wörter (≈ '+Math.round(n*4.4/100)*100+' Tokens)';}
$('ptext').oninput=pwords;
function renderSW(w){$('swstat').innerHTML=(w&&w.stand?'Seitenwissen: '+w.seiten.length+' Angebotsseiten, '+w.woerter+' Wörter, eingelesen '+fmt(w.stand)+'. Goch kennt sie zusätzlich zu diesem Profil; neu eingelesen wird alle sechs Stunden von selbst. ':'Seitenwissen: noch nicht eingelesen. ')+'<button class="quiet" id="swneu" type="button">Jetzt neu einlesen</button> <span class="msg" id="mSW"></span>';
 $('swneu').onclick=async()=>{say('mSW','Liest ein …',true);try{renderSW(await api('goch/seitenwissen','POST'));say('mSW','Neu eingelesen.',true);}catch(e){say('mSW',e.message);}};}
api('goch/seitenwissen').then(renderSW).catch(()=>renderSW(null));
$('saveP').onclick=()=>{if(confirm('Gochs Profil jetzt veröffentlichen? Goch antwortet danach sofort mit dieser Fassung.'))publish('profile','mP2',{text:$('ptext').value});};
$('prevP').onclick=async()=>{if(!confirm('Vorige Fassung des Profils wiederherstellen? (Als neue Änderung, nichts geht verloren.)'))return;try{render(await api('content/profile','POST'));say('mP2','Vorige Fassung ist live.',true);}catch(e){say('mP2',e.message);}};
$('saveL').onclick=()=>{if(confirm('Links jetzt veröffentlichen?'))publish('links','mL',{rows:rows()});};
$('prevA').onclick=async()=>{if(!confirm('Vorige Fassung von „Aktuell“ wiederherstellen? (Als neue Änderung, nichts geht verloren.)'))return;try{render(await api('content/aktuell','POST'));say('mA','Vorige Fassung ist live.',true);}catch(e){say('mA',e.message);}};
$('prevL').onclick=async()=>{if(!confirm('Vorige Fassung der Links wiederherstellen? (Als neue Änderung, nichts geht verloren.)'))return;try{render(await api('content/links','POST'));say('mL','Vorige Fassung ist live.',true);}catch(e){say('mL',e.message);}};
$('qs').onclick=async e=>{const b=e.target.closest('button[data-k]');if(!b)return;try{await api('unanswered','DELETE',{key:b.dataset.k});render(await api('state'));}catch(err){say('mA',err.message);}};
$('logout').onclick=async()=>{await fetch('/admin/logout',{method:'POST',headers:H});location.reload();};
api('state').then(s=>s&&render(s)).catch(e=>alert(e.message));
</script></main></body></html>`;

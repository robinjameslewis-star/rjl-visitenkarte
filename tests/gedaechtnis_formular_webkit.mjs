// Beide Anfrageformulare in WebKit. Alle Anfragen an /contact gehen an die lokale Attrappe.
import { createRequire } from "node:module";
import { stumm } from "./stumm.mjs";

export async function pruefeFormular({ id, art, titel, organisation }) {
  const [seite = "http://127.0.0.1:8788/", attrappe = "http://127.0.0.1:8787"] = process.argv.slice(2);
  let webkit;
  try { ({ webkit } = createRequire((process.env.PLAYWRIGHT || process.cwd()) + "/")("playwright-core")); }
  catch (_) { console.log("playwright-core nicht gefunden (PLAYWRIGHT=/pfad setzen). Test übersprungen."); process.exit(0); }
  let fails = 0;
  const check = (ok, label, info) => { console.log((ok ? "  ok   " : "  FAIL ") + label + (info !== undefined ? " (" + JSON.stringify(info) + ")" : "")); if (!ok) fails++; };
  const kontakte = async () => (await fetch(attrappe + "/_contact")).json();
  const b = await stumm(await webkit.launch());
  try {
    for (const [lang, stufe] of [["de", "Gedächtnis"], ["en", "Memory"]]) {
      const pfad = id + (lang === "en" ? "/en/" : "/");
      console.log(`${lang}, 390 px`);
      const vorher = (await kontakte()).length;
      const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
      const p = await ctx.newPage(), anfragen = [], fremd = [];
      await p.route("**/*", async r => {
        const u = r.request().url();
        if (u === "https://goch.robin.vision/contact") {
          if (r.request().method() === "POST") anfragen.push(r.request().postDataJSON());
          const a = await r.fetch({ url: attrappe + "/contact" });
          return r.fulfill({ response: a, headers: { ...a.headers(), "access-control-allow-origin": "*" } });
        }
        if (new URL(u).origin === new URL(seite).origin) return r.continue();
        fremd.push(new URL(u).host);
        return r.abort();
      });
      await p.goto(seite + pfad + "?zeit=2026-12-17T12:00", { waitUntil: "load" });
      await p.waitForSelector("#loesung-anfrage");
      check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "kein Querscrollen");
      check(await p.evaluate(() => !document.querySelector("#l-budget, #loesung-anfrage [name=budget]") &&
        !!document.querySelector("#loesung-anfrage .falle input[name=website]")), "kein Budgetfeld, Falle vorhanden");

      await p.click("#loesung-senden");
      check(!anfragen.length && /warn/.test(await p.getAttribute("#loesung-status", "class")), "leer bleibt die Anfrage im Browser");
      check(await p.evaluate(() => document.activeElement.id === "l-name" && document.querySelectorAll("#loesung-anfrage [aria-invalid=true]").length === 3
        && !document.getElementById("l-name-fehler").hidden), "Fokus auf dem ersten Fehler und Hinweise an allen Pflichtfeldern");
      const aufgabe = lang === "de" ? "Wir möchten mit KI arbeiten und unsere Abläufe festhalten." : "We want to work with AI and document our workflows.";
      await p.fill("#l-name", "Erika Muster");
      await p.fill("#l-email", "keine-adresse");
      await p.fill("#l-text", aufgabe);
      await p.click("#loesung-senden");
      check(!anfragen.length && await p.evaluate(() => document.activeElement.id === "l-email" && !document.getElementById("l-email-fehler").hidden
        && document.getElementById("l-name-fehler").hidden && document.getElementById("l-text-fehler").hidden),
        "ungültige E-Mail blockiert den Versand, nur ihr Hinweis bleibt sichtbar");

      await p.fill("#l-email", "erika@example.org");
      await p.fill("#l-firma", organisation);
      await p.selectOption("#l-art", { label: stufe });
      await p.waitForTimeout(4200); // Der Worker nimmt Anfragen erst nach vier Sekunden an.
      await p.click("#loesung-senden");
      await p.waitForSelector("#loesung-status.ok, #loesung-status.warn", { timeout: 8000 });
      const neu = (await kontakte()).slice(vorher);
      check(anfragen.length === 1 && neu.length === 1 && await p.evaluate(() => document.querySelector("#loesung-status.ok")?.textContent.trim()
        && [...document.querySelectorAll("#loesung-anfrage input, #l-text, #l-art")].every(feld => !feld.value)),
        "genau eine Anfrage, Bestätigung und leeres Formular", { gesendet: anfragen.length, empfangen: neu.length });
      const m = neu[0] || {};
      const daten = anfragen[0] || {};
      check(m.art === art && m.lang === lang && m.name === "Erika Muster" && m.email === "erika@example.org"
        && m.message.startsWith(titel + ": Anfrage über robin.vision") && m.message.includes(organisation)
        && m.message.includes(stufe) && m.message.includes(aufgabe) && !/budget/i.test(m.message) && !("budget" in daten)
        && daten.website === "" && Number.isFinite(daten.t),
        "Anfrage mit Organisation, Stufe und Aufgabe, ohne Budget", m);
      check(!fremd.length, "keine weiteren Anfragen nach außen", fremd);
      await ctx.close();
    }
  } finally {
    await b.close();
  }
  console.log(fails ? `\n${fails} FEHLER` : `\nAnfrageformular „${titel}“ in Ordnung.`);
  if (fails) process.exitCode = 1;
}

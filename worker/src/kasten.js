// Newsletter-Anmeldung unter jedem Impuls, den Impuls-Listen und allen Werkzeugseiten (blog.js, werkzeug.js; Robin, 15.10.2026).
// Der Kasten ist zunächst verborgen; newsletter.js zeigt ihn, sobald am <body> data-newsletter-endpoint steht, und meldet mit der
// Sprache der Seite an (deutsche bzw. englische Liste in Brevo). Sie-Form wie in den Impulsen.

// Wie data-newsletter-endpoint auf der Startseite (index.html)
export const NEWSLETTER_ENDPUNKT = "https://goch.robin.vision/newsletter";
export const NEWSLETTER_SKRIPT = "newsletter.js?v=20261130-form";

const TEXT = {
  de: {
    impuls: ["Impulse, Werkzeuge und Workshops per E-Mail", "Einmal im Monat ein neuer Impuls, dazu Neues zu den Werkzeugen und Workshops. Jederzeit abbestellbar."],
    // Werkzeugseiten (Textprüfung, Hebel 9): Versprechen für Werkzeugnutzer, der Impuls als Zusatz
    werkzeug: ["Neue Fassungen und neue kostenlose Werkzeuge per E-Mail", "Der Newsletter meldet neue Fassungen und neue kostenlose Werkzeuge, dazu einmal im Monat den neuen Impuls und Neues zu den Workshops. Für den Download ist keine Anmeldung nötig.", "Abonnieren"],
    email: "E-Mail-Adresse", senden: "Anmelden",
    hinweis: privacy => `Nach dem Absenden kommt eine E-Mail mit einem Bestätigungslink; erst danach sind Sie angemeldet. Versand über Brevo, abbestellen jederzeit über den Link in jeder Ausgabe. Einzelheiten unter <a href="${privacy}">Datenschutz</a>.`,
  },
  en: {
    impuls: ["Food for Thought, tools and workshops by email", "A new post once a month, plus news of the tools and workshops. Unsubscribe at any time."],
    werkzeug: ["New versions and new free tools by email", "The newsletter announces new versions and new free tools, plus the new post once a month and news of the workshops. No sign-up is needed for the download.", "Subscribe"],
    email: "Email address", senden: "Subscribe",
    hinweis: privacy => `After sending you will receive an email with a confirmation link; you are subscribed only once you have confirmed. Sent via Brevo; unsubscribe at any time via the link in every issue. Details under <a href="${privacy}">Privacy</a>.`,
  },
};

// up: Weg zur Startseite („../../“); art: "impuls" oder "werkzeug"
export function newsletterKasten(lang, up, art = "impuls") {
  const t = TEXT[lang === "en" ? "en" : "de"], [titel, text, knopf = t.senden] = t[art] || t.impuls;
  const privacy = up + (lang === "en" ? "?lang=en" : "") + "#privacy";
  return `<section class="newsletter" id="newsletter" aria-labelledby="newsletter-title" hidden>
<h2 id="newsletter-title">${titel}</h2>
<p>${text}</p>
<form id="newsletter-form" method="post" novalidate>
<div class="field"><label for="nl-email">${t.email}</label><input id="nl-email" name="email" type="email" required maxlength="120" autocomplete="email" inputmode="email" placeholder="${t.email}"></div>
<div class="field hp" aria-hidden="true"><label for="nl-website">Website</label><input id="nl-website" name="website" type="text" tabindex="-1" autocomplete="off"></div>
<button type="submit" id="nl-send">${knopf}</button><span class="msg-status" id="nl-status" role="status" aria-live="polite"></span>
<p class="hint">${t.hinweis(privacy)}</p>
</form>
</section>`;
}

export const NEWSLETTER_CSS = `.newsletter { margin: 40px 0 8px; padding: 18px 22px; border: 1px solid var(--line); border-left: 2px solid var(--green); border-radius: 3px; background: var(--surface, var(--paper)); }
.newsletter h2 { font: 400 22px/1.25 var(--serif); color: var(--green); margin: 0 0 6px; }
.newsletter p { margin: 0 0 12px; max-width: 68ch; }
.newsletter form { display: flex; flex-wrap: wrap; gap: 8px 10px; align-items: center; }
.newsletter label { position: absolute; left: -9999px; }
.newsletter .field:not(.hp) { flex: 1 1 260px; min-width: 0; }
.newsletter input[type=email] { width: 100%; padding: 10px 12px; border: 1px solid var(--line); border-radius: 3px; font: inherit; font-size: 16px; background: var(--paper); color: var(--ink); }
.newsletter button { padding: 10px 18px; border: 1px solid var(--green); border-radius: 3px; color: var(--green); background: transparent; font: inherit; font-size: 15px; cursor: pointer; }
.newsletter input[aria-invalid="true"] { border: 2px solid var(--copper); }
.newsletter button:hover { background: var(--green); color: var(--paper); }
.newsletter .hp { position: absolute; left: -9999px; }
.newsletter .msg-status { flex-basis: 100%; font-size: 14px; color: var(--ink-soft); }
.newsletter .msg-status:empty { display: none; }
.newsletter .msg-status.ok { color: var(--green); }
.newsletter .msg-status.warn { color: var(--ink); font-weight: 500; }
.newsletter .hint { flex-basis: 100%; margin: 0; font-size: 13px; color: var(--ink-soft); }
.newsletter .hint a { color: inherit; }`;

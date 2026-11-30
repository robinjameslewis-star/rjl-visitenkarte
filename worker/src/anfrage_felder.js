// Die beiden öffentlichen Anfrageformulare validieren vor dem POST. Die Hinweise stehen
// direkt am jeweiligen Feld und bleiben auch bei einem Wechsel des Tastaturfokus sichtbar.
export const ANFRAGE_FELDER = `
  const pflicht = Array.from(form.querySelectorAll('[required]'));
  function pruefeFeld(feld) {
    const gueltig = feld.validity.valid && feld.value.trim().length >= feld.minLength;
    const hinweis = document.getElementById(feld.id + '-fehler');
    hinweis.hidden = gueltig;
    if (gueltig) feld.removeAttribute('aria-invalid');
    else feld.setAttribute('aria-invalid', 'true');
    return gueltig;
  }
  for (const feld of pflicht) {
    const hinweis = document.createElement('span');
    hinweis.className = 'feldfehler';
    hinweis.id = feld.id + '-fehler';
    hinweis.textContent = feld.dataset.fehler;
    hinweis.hidden = true;
    feld.after(hinweis);
    feld.setAttribute('aria-errormessage', hinweis.id);
    feld.addEventListener('input', () => {
      if (feld.hasAttribute('aria-invalid') && pruefeFeld(feld) && !form.querySelector('[aria-invalid]')) say('');
    });
  }
  function pruefeFormular() {
    const fehler = pflicht.filter(feld => !pruefeFeld(feld));
    if (!fehler.length) return true;
    say(T.ungueltig, 'warn');
    fehler[0].focus();
    return false;
  }`;

export const ANFRAGE_CSS = `.lo-form[hidden], .wz-form[hidden] { display: none; }
.feldfehler:not([hidden]) { display: block; margin-top: 4px; color: var(--ink); font: 500 14px/1.4 var(--sans); }
:is(.lo-form, .wz-form) [aria-invalid="true"] { border: 2px solid var(--copper); }`;

export const ANFRAGE_TEXTE = {
  de: {
    name: "Bitte geben Sie einen Namen mit mindestens zwei Zeichen ein.",
    email: "Bitte geben Sie eine vollständige E-Mail-Adresse ein, etwa name@beispiel.de.",
    firma: "Bitte geben Sie Ihr Unternehmen mit mindestens zwei Zeichen an.",
    text: "Bitte beschreiben Sie Ihre Aufgabe mit mindestens 20 Zeichen.",
    datenschutz: "Ihre Angaben gehen per E-Mail an mich. Ich verwende sie nur, um Ihnen zu antworten.",
    hinweis: "Datenschutz",
    ungueltig: "Bitte prüfen Sie die markierten Felder.",
  },
  en: {
    name: "Please enter a name of at least two characters.",
    email: "Please enter a full email address, such as name@example.org.",
    firma: "Please enter a company name of at least two characters.",
    text: "Please describe your task in at least 20 characters.",
    datenschutz: "Your details are emailed to me. I only use them to reply to your enquiry.",
    hinweis: "Privacy",
    ungueltig: "Please check the highlighted fields.",
  },
};

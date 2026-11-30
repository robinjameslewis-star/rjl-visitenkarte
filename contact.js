// Nachricht schreiben: das Kontaktformular ganz unten – der zweite Eingang neben Goch.
// Sendet an den Worker (data-contact-endpoint), der die Nachricht per E-Mail zustellt. Keine Cookies, kein Speicher.
(() => {
  'use strict';
  const form = document.getElementById('message-form');
  if (!form) return;
  const language = window.SiteLanguage;
  if (!language) return;
  const t = key => language.t(key);
  const status = document.getElementById('msg-status');
  const button = document.getElementById('msg-send');
  const loadedAt = Date.now(); // Menschen brauchen ein paar Sekunden; der Worker prüft das mit

  // Endpunkt: Attribut am <body>; beim lokalen Test (?goch=…/chat, siehe goch.js) derselbe Testserver
  function endpoint() {
    try {
      if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
        const kept = sessionStorage.getItem('rjl-goch-test');
        if (kept && /^https?:\/\//.test(kept)) return kept.replace(/\/chat\/?$/, '') + '/contact';
      }
    } catch (_) {}
    return document.body.dataset.contactEndpoint || '';
  }

  function say(text, kind) { status.textContent = text; status.className = 'msg-status' + (kind ? ' ' + kind : ''); }

  const fields = form.elements;
  const checks = [
    [fields.name, 'messageNameInvalid', value => value.length >= 2],
    [fields.email, 'messageEmailInvalid', value => /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/.test(value)],
    [fields.phone, 'messagePhoneInvalid', value => !value || /^[+\d][\d\s()/.-]{4,}$/.test(value)],
    [fields.message, 'messageTextInvalid', value => value.length >= 10],
  ];
  let invalid = null;

  function clearInvalid() {
    if (invalid) {
      invalid[0].removeAttribute('aria-invalid');
      invalid[0].removeAttribute('aria-describedby');
      invalid = null;
      say('');
    }
  }
  form.addEventListener('input', event => {
    if (invalid && event.target === invalid[0] && invalid[2](event.target.value.trim())) clearInvalid();
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (button.disabled) return;
    clearInvalid();
    invalid = checks.find(([field, , valid]) => !valid(field.value.trim()));
    if (invalid) {
      const [field, key] = invalid;
      field.setAttribute('aria-invalid', 'true');
      field.setAttribute('aria-describedby', status.id);
      say(t(key), 'warn');
      field.focus();
      return;
    }
    const url = endpoint();
    if (!url) { say(t('messageError'), 'warn'); return; }
    const data = {
      lang: language.current,
      name: fields.name.value.trim(), email: fields.email.value.trim(), phone: fields.phone.value.trim(),
      message: fields.message.value.trim(), website: fields.website.value, t: loadedAt,
    };
    button.disabled = true;
    say(t('sending'));
    try {
      const response = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
      const out = await response.json().catch(() => ({}));
      if (response.ok && out.ok) {
        say(t('messageSent'), 'ok');
        form.reset();
      } else {
        say(out.error || t('messageError'), 'warn');
      }
    } catch (_) {
      say(t('messageError'), 'warn');
    } finally {
      button.disabled = false;
    }
  });
  if (endpoint()) {
    form.hidden = false;
    document.getElementById('message-fallback').hidden = true;
  }
  window.addEventListener('site-languagechange', () => {
    if (invalid) say(t(invalid[1]), 'warn');
    else if (status.classList.contains('ok')) say(t('messageSent'), 'ok');
  });
})();

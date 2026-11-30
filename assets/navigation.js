(() => {
  const menu = document.querySelector('.kopf .menue');
  if (!menu) return;
  const summary = menu.querySelector('summary');

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.open && !event.defaultPrevented) {
      menu.open = false;
      summary.focus();
      event.preventDefault();
    }
  });
  function openLinkedDetails(hash) {
    const target = document.getElementById(hash.slice(1));
    if (target instanceof HTMLDetailsElement) target.open = true;
  }
  openLinkedDetails(location.hash);
  window.addEventListener('hashchange', () => openLinkedDetails(location.hash));

  document.addEventListener('click', event => {
    const link = event.target.closest('a[href]');
    if (link?.getAttribute('href') === location.hash && location.hash) openLinkedDetails(location.hash);
    if (menu.open && (!menu.contains(event.target) || link)) menu.open = false;
  });
  document.addEventListener('focusin', event => {
    if (menu.open && !menu.contains(event.target)) menu.open = false;
  });
  matchMedia('(max-width: 720px)').addEventListener('change', () => { menu.open = false; });
})();

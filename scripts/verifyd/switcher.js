// The strip at the top of the dashboard and the extra pages, for going between them. The hub sets `places` when it serves
// this. It keeps to its own shadow root, so it looks the same whatever the page's styles are.
(() => {
  const places = /* places */[];
  if (places.length < 2 || document.getElementById('hub-switcher')) return;
  const host = document.createElement('div'), root = host.attachShadow({ mode: 'open' }), nav = document.createElement('nav'), style = document.createElement('style');
  host.id = 'hub-switcher';
  style.textContent = `
    :host { display: block; background: #18213a; }
    nav { display: flex; gap: 4px; overflow-x: auto; padding: 0 max(12px, env(safe-area-inset-right)) 0 max(12px, env(safe-area-inset-left)); }
    a { flex: none; display: flex; align-items: center; min-height: 44px; padding: 0 12px; color: #b0bcd6; font: 700 15px/1 system-ui, sans-serif; text-decoration: none; box-shadow: inset 0 0 0 transparent; }
    a:hover { color: #fff; }
    a[aria-current] { color: #fff; box-shadow: inset 0 -3px #f2c155; }
    a:focus-visible { outline: 3px solid #f2c155; outline-offset: -4px; border-radius: 8px; }`;
  nav.setAttribute('aria-label', 'Pages');
  const here = places.findLast(({ href }) => location.pathname.startsWith(href));
  for (const place of places) {
    const link = document.createElement('a');
    link.href = place.href; link.textContent = place.title;
    if (place === here) link.setAttribute('aria-current', 'page');
    nav.append(link);
  }
  root.append(style, nav);
  document.body.prepend(host);
})();

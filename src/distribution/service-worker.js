/* Generated version and scope keep independent app installations isolated. */
const VERSION = '__BUILD_VERSION__';
const PREFIX = `__APP_ID__:${self.registration.scope}:`;
const CACHE = PREFIX + VERSION;
const INTEGRITY = __RESOURCE_INTEGRITY__;
const NETWORK_TIMEOUT_MS = 4000;
const requestFor = (url, mode = 'reload') => new Request(url, { cache: mode, integrity: INTEGRITY[new URL(url).href.slice(self.registration.scope.length)] });
async function addVerified(cache, url) {
  // Always download pages: Chromium holds back a check of a stored page while a visit to that page is still arriving.
  if (new URL(url).pathname.endsWith('.html')) return cache.add(requestFor(url));
  // Reuse the copy the page just loaded if the host confirms it, then fall back to a full download.
  try { await cache.add(requestFor(url, 'no-cache')); } catch { await cache.add(requestFor(url, 'reload')); }
}
// The text fonts are one file that every app on this origin shares. Its name changes with its
// content, so whichever worker comes first stores it and the rest reuse it. No worker removes
// it: another app, or another version of this one, may still depend on it offline.
const FONTS = new URL('__FONTS_PATH__', self.registration.scope).href;
const FONTS_INTEGRITY = '__FONTS_INTEGRITY__';
const FONTS_CACHE = 'shared-fonts';
const RESOURCES = Object.keys(INTEGRITY).map((path) => new URL(path, self.registration.scope).href);

async function savedFonts() {
  return (await caches.open(FONTS_CACHE)).match(FONTS);
}

async function saveFonts() {
  if (await savedFonts()) return;
  const cache = await caches.open(FONTS_CACHE);
  const request = mode => new Request(FONTS, { cache: mode, integrity: FONTS_INTEGRITY });
  // Reuse the copy the page just loaded if the host confirms it, then fall back to a full download.
  try { await cache.add(request('no-cache')); } catch { await cache.add(request('reload')); }
}

function cleanCachedResponse(cached, request) {
  // Hosts can redirect index.html to the scope root during precaching.
  // Navigation requests use redirect: 'manual' and reject a followed redirect.
  // Rebuild the verified cached response to remove its redirect history.
  if (cached.redirected && request.redirect !== 'follow') {
    return new Response(cached.body, {
      status: cached.status,
      statusText: cached.statusText,
      headers: cached.headers,
    });
  }
  return cached;
}

function fetchWithTimeout(request, timeoutMs) {
  let timer;
  const network = fetch(request).then(
    (response) => { clearTimeout(timer); return response; },
    (error) => { clearTimeout(timer); throw error; },
  );
  // Suppress late rejections when the timeout wins first.
  network.catch(() => {});
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('Network timeout')), timeoutMs);
  });
  return Promise.race([network, timeout]);
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    try {
      await Promise.all(RESOURCES.map((url) => addVerified(cache, url)));
      await saveFonts();
    } catch (error) {
      await caches.delete(CACHE);
      throw error;
    }
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  const scope = new URL(self.registration.scope);
  if (url.origin !== scope.origin) return;
  if (__EXCLUDED_PATHS__.some(path => url.pathname.startsWith(scope.pathname + path))) return;
  if (url.href === FONTS) {
    // This content can never change, so a slow network must not delay it.
    event.respondWith(savedFonts().then(saved => saved ?? fetch(event.request)));
    return;
  }
  const key = url.origin + url.pathname + (url.pathname.endsWith('/') ? 'index.html' : '');
  if (!RESOURCES.includes(key)) return;
  if (url.pathname.includes('/chunks/')) {
    // Content-hashed chunks never change at a given URL; serve cache-first.
    event.respondWith(caches.open(CACHE).then(cache => cache.match(key)).then(hit => hit ?? fetch(event.request)));
    return;
  }
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(key);
    try {
      const response = cached
        ? await fetchWithTimeout(event.request, NETWORK_TIMEOUT_MS)
        : await fetch(event.request);
      if (response.type === 'opaqueredirect' || response.ok || response.status < 500 || !cached) {
        return response;
      }
    } catch { /* Offline or network timeout: fall back to the verified precache. */ }
    if (cached) return cleanCachedResponse(cached, event.request);
    return fetch(event.request);
  })());
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    event.waitUntil(self.skipWaiting());
    return;
  }
  // A page that was loading during activation missed the claim there.
  if (event.data?.type === 'CLAIM') {
    event.waitUntil(self.clients.claim());
    return;
  }
  // Backward compatibility for existing production tabs clicking the old
  // "Update and reload" button during transition to network-first updates.
  if (event.data?.type === 'ACTIVATE_UPDATE' && event.ports[0]) {
    event.ports[0].postMessage({ status: 'activating' });
    event.waitUntil(self.skipWaiting());
    return;
  }
  if (event.data?.type !== 'CHECK_OFFLINE' || !event.ports[0]) return;
  event.waitUntil((async () => {
    try {
      const cache = await caches.open(CACHE);
      let entries = await Promise.all(RESOURCES.map((url) => cache.match(url)));
      const missing = RESOURCES.filter((_, index) => !entries[index]);
      if (missing.length) {
        try { await Promise.all(missing.map((url) => addVerified(cache, url))); } catch { /* Offline or different deployment: keep readiness false. */ }
        entries = await Promise.all(RESOURCES.map((url) => cache.match(url)));
      }
      try { await saveFonts(); } catch { /* Offline: keep readiness false. */ }
      event.ports[0].postMessage({ ready: entries.every(Boolean) && Boolean(await savedFonts()), version: VERSION, appId: '__APP_ID__' });
    } catch {
      event.ports[0].postMessage({ ready: false, version: VERSION, appId: '__APP_ID__' });
    }
  })());
});

// Offline support: network first (asks the server for a new version), cache as fallback.
// Raise CACHE on every release (browsers cache ES modules hard). Content audio is cached on first play.
const CACHE = 'seoulhaeng-v15';
const THREE = 'https://cdn.jsdelivr.net/npm/three@0.170.0/'; // 3D Major; cached on first use so he works offline
const SHELL = ["./", "index.html", "app.css", "flagge.css", "manifest.webmanifest", "icon-192.png", "content/index.json", "content/grammatik.json", "js/audio.js", "js/cards.js", "js/content.js", "js/grammatik.js", "js/gramrunde.js", "js/home.js", "js/main.js", "js/pip.js", "js/prompt.js", "js/recall.js", "js/recorder.js", "js/reise.js", "js/scheduler.js", "js/sprechen.js", "js/store.js", "js/sync.js", "js/testdata.js", "js/ui.js", "js/werkstatt.js"];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('seoulhaeng-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  if (e.request.url.startsWith(THREE)) {
    // fixed version → cache first
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
      return res;
    })));
    return;
  }
  if (new URL(e.request.url).origin !== location.origin) return;
  if (!new URL(e.request.url).pathname.includes('/seoulhaeng/') && location.hostname !== 'localhost') return; // never touch „Lernen“ on the same origin
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' })
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});

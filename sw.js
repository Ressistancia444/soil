// Офлайн-режим: приложение открывается без интернета.
const CACHE = "soile-v29";
const FILES = ["./", "index.html", "data.js", "config.js", "manifest.webmanifest", "icon-192.png", "icon-512.png", "apple-touch-icon.png", "bg-portrait.webp", "bg-landscape.webp", "earth.js", "stories.js", "dialogs.js", "trainers.js", "duels.js", "english.js", "en.js", "en-math.js", "en-prog.js"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
// Сначала сеть (чтобы обновления доходили), без сети — из кэша.
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith(
    // всегда сверяемся с сервером (no-cache), чтобы не взять старый файл из кэша браузера
    fetch(e.request.url, { cache: "no-cache" })
      .then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return r; })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match("index.html")))
  );
});

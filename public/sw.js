// Paths are relative to this script, so the app works at / (local) and /Shufflefy/ (GitHub Pages).
const CACHE_NAME = 'shufflefy-v3';
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './manifest.json',
  './logo.svg',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS_TO_CACHE))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
    )
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  // Leave Spotify API calls, token requests and non-GET requests to the network.
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  // Pages (index.html): network first, so a new deploy is picked up immediately; cache only offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy));
          return response;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Static assets (hashed by Vite, icons): cache first.
  event.respondWith(
    caches.match(request).then((response) => response || fetch(request))
  );
});

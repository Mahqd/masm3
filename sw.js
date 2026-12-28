/* Masm3 | مِسمَع — Service Worker for Offline Caching (Relative ./ paths for GitHub Pages) */

const APP_CACHE = 'masm3-shell-v3';
const MEDIA_CACHE = 'masm3-media-v3';

const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icons/favicon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './css/tokens.css',
  './css/base.css',
  './css/layout.css',
  './css/components.css',
  './css/views.css',
  './js/app.js',
  './js/dataLoader.js',
  './js/audioPlayer.js',
  './js/store.js',
  './js/icons.js',
  './js/utils/shuffle.js',
  './js/utils/arabicSearch.js',
  './js/utils/grading.js',
  './js/utils/distractors.js',
  './js/components/modal.js',
  './js/components/voicePicker.js',
  './js/components/chapterSelector.js',
  './js/components/progressHeader.js',
  './js/components/quizSummary.js',
  './js/components/diagramViewer.js',
  './js/views/home.js',
  './js/views/library.js',
  './js/views/studyDiagrams.js',
  './js/views/listeningTest.js',
  './js/views/imageMcqTest.js',
  './js/views/writingTest.js',
  './js/views/labelingTest.js',
  './js/views/abbreviationsTest.js',
  './js/views/mistakes.js',
  './js/views/stats.js',
  './js/views/settings.js',
  './data/manifest.json',
  './data/terms.json',
  './data/abbreviations.json',
  './data/diagrams.json',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(APP_CACHE).then((cache) => cache.addAll(SHELL_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== APP_CACHE && k !== MEDIA_CACHE)
          .map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Cache-First for audio MP3s & anatomical diagram WebPs
  if (url.pathname.includes('/audio/') || url.pathname.includes('/images/diagrams/')) {
    event.respondWith(
      caches.open(MEDIA_CACHE).then(async (cache) => {
        const cached = await cache.match(req);
        if (cached) return cached;
        const resp = await fetch(req);
        if (resp && resp.ok && resp.status === 200) {
          cache.put(req, resp.clone());
        }
        return resp;
      })
    );
    return;
  }

  // Network-First fallback to cache for app shell & JSON datasets
  event.respondWith(
    fetch(req)
      .then((resp) => {
        if (resp && resp.ok) {
          const clone = resp.clone();
          caches.open(APP_CACHE).then((c) => c.put(req, clone));
        }
        return resp;
      })
      .catch(() => caches.match(req).then((r) => r || caches.match('./index.html')))
  );
});

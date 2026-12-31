const CACHE_NAME = 'kisan-dost-v1.4';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/01_splash.html',
  '/02_login.html',
  '/03_dashboard.html',
  '/04_crops.html',
  '/05_crop_doctor.html',
  '/06_weather.html',
  '/07_mandi.html',
  '/08_transport.html',
  '/09_report.html',
  '/10_profile.html',
  '/admin.html',
  '/i18n.js',
  '/app.js',
  '/mobile.css',
  '/crop_doctor.css',
  '/dashboard.css',
  '/mandi.css',
  '/profile.css',
  '/report.css',
  '/splash.css',
  '/transport.css',
  '/weather.css',
  '/manifest.json',
  '/icon.svg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  // Always hit network directly for API calls and external services
  if (url.pathname.startsWith('/api/') || url.origin !== self.location.origin || event.request.method !== 'GET') {
    return;
  }
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE_NAME).then((c) => c.put(event.request, copy)).catch(() => {});
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});

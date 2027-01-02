// Service Worker بسيط لتفعيل خاصية «تثبيت كتطبيق». لا يخزّن بيانات الزبون، فقط ملفات الصفحة نفسها.
const CACHE = 'rz-club-v22';
const SHELL = ['./', './index.html', './manifest.json', './logo.jpg', './qrcode.js'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  // لا نخزّن مؤقتاً أي طلبات بيانات (Firebase)، فقط ملفات الصفحة نفسها
  if (url.origin !== self.location.origin) return;
  e.respondWith(
    caches.match(e.request).then((cached) => cached || fetch(e.request))
  );
});

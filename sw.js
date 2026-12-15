const CACHE_NAME = 'sehatcek-ai-cache-v2.1';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];

// 1. Install: Simpan aset utama aplikasi ke cache
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      // Gunakan addAll dengan fallback aman jika ikon/qris belum diunggah
      return Promise.allSettled(
        APP_SHELL.map((url) =>
          cache.add(url).catch((err) => {
            console.warn('[SW] Gagal pre-cache aset:', url, err);
          })
        )
      );
    })
  );
  self.skipWaiting();
});

// 2. Activate: Bersihkan cache versi lama saat aplikasi diperbarui
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) =>
      Promise.all(
        cacheNames.map((name) => {
          if (name !== CACHE_NAME) {
            return caches.delete(name);
          }
        })
      )
    )
  );
  self.clients.claim();
});

// 3. Fetch: Atur lalu lintas jaringan & cache
self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Abaikan request non-GET dan panggilan ke Google Gemini API (wajib langsung ke internet)
  if (
    request.method !== 'GET' ||
    request.url.includes('generativelanguage.googleapis.com')
  ) {
    return;
  }

  // Untuk navigasi halaman (index.html), gunakan Network-First agar pembaruan kode cepat masuk
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((networkResponse) => {
          const cloned = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, cloned));
          return networkResponse;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Untuk aset statis (CSS, font, gambar), gunakan Cache-First dengan fallback jaringan
  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      if (cachedResponse) {
        return cachedResponse;
      }
      return fetch(request)
        .then((networkResponse) => {
          if (
            networkResponse &&
            networkResponse.status === 200 &&
            (request.url.startsWith(self.location.origin) ||
              request.url.includes('fonts.googleapis.com') ||
              request.url.includes('fonts.gstatic.com') ||
              request.url.includes('cdn.tailwindcss.com'))
          ) {
            const cloned = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, cloned));
          }
          return networkResponse;
        })
        .catch(() => {
          // Kembalikan respons kosong aman jika offline dan aset tidak ada di cache
          return new Response('', { status: 408, statusText: 'Offline' });
        });
    })
  );
});

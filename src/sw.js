// Chỉ lưu file của trang. Không bao giờ lưu lời gọi tới GitHub.
const CACHE = 'qcenglish-__VERSION__';
const FILES = __FILES__;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('qcenglish-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;
  if (e.request.mode === 'navigate') {
    // Có mạng thì lấy bản mới nhất, mất mạng thì mở bản đã lưu.
    e.respondWith(fetch(e.request).catch(async () => (await caches.match('./', { cacheName: CACHE, ignoreVary: true })) ?? Response.error()));
    return;
  }
  e.respondWith(
    caches.match(e.request, { cacheName: CACHE, ignoreVary: true }).then(async (hit) => {
      if (hit) return hit;
      const res = await fetch(e.request);
      if (res.ok) await (await caches.open(CACHE)).put(e.request, res.clone());
      return res;
    }),
  );
});

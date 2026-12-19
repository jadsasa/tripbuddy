// TripBuddy service worker: network-first สำหรับไฟล์แอป (ได้เวอร์ชันล่าสุดเสมอ) + cache สำรองเมื่อออฟไลน์
// ไม่แคช API ของ Supabase / ข้อมูลผู้ใช้ / รูปที่ signed URL
const CACHE = 'tripbuddy-shell-v14';
const SHELL = ['./', './app.js', './app-1.js', './app-2.js', './app-3.js', './app-4.js', './app-5.js', './app-6.js', './app-7.js', './app-8.js', './app-9.js', './app-10.js', './app-11.js', './app-12.js', './icons.js', './styles.css', './manifest.webmanifest', './icon-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()).catch(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  const isLib = url.hostname === 'cdn.jsdelivr.net';
  if (!sameOrigin && !isLib) return; // Supabase, API อัตราแลกเปลี่ยน ฯลฯ ไปเครือข่ายตรง
  e.respondWith(
    fetch(req).then(res => {
      if (res && res.ok && (sameOrigin || res.type === 'cors')) {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
      }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(hit => hit || (req.mode === 'navigate' ? caches.match('./') : Response.error())))
  );
});

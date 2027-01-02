// TripBuddy service worker: network-first สำหรับไฟล์แอป (ได้เวอร์ชันล่าสุดเสมอ) + cache สำรองเมื่อออฟไลน์
// ไม่แคช API ของ Supabase / ข้อมูลผู้ใช้ / รูปที่ signed URL
const CACHE = 'tripbuddy-shell-v53';
const SHELL = ['./', './app.js', './tb-util.js', './tb-core.js', './tb-render.js', './tb-forms.js', './tb-api.js', './tb-account.js', './tb-overview.js', './tb-itinerary.js', './tb-extras.js', './tb-stays.js', './tb-theme.js', './tb-summary.js', './tb-theme-boot.js', './icons.js', './styles.css', './manifest.webmanifest', './icon-any-192.png', './icon-any-512.png', './icon-maskable-512.png'];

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

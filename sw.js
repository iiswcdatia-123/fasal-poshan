// =============================================================
// फसल पोषण — Service Worker (ऑफलाइन सुविधा)
// • ऐप (index.html, आइकन) पहली बार खुलते ही फोन में सहेजा जाता है।
// • बाद में इंटरनेट न हो तब भी: खाद की सलाह, खाद गणक, फसल/मिट्टी जानकारी, पिछले मौसम आँकड़े चलते हैं।
// • इंटरनेट हो तो पेज हर बार नया लिया जाता है (3 सेकंड में न मिले तो सहेजी प्रति)।
// • किसानों का डेटा/लॉग (Google Sheet) इसे छुए बिना सीधे जाता है; ऑफलाइन में ऐप उसे कतार में रखता है।
// =============================================================
const VERSION = '9a0f3df0b5';
const APP = 'fp-app-' + VERSION;
const FONTS = 'fp-fonts-v1';
const PRECACHE = ['./', 'index.html', 'manifest.json', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(APP).then((c) => c.addAll(PRECACHE.map((u) => new Request(u, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== APP && k !== FONTS) await caches.delete(k);
    await self.clients.claim();
  })());
});

// ऐप से "अपडेट करें" दबाने पर नया संस्करण तुरंत लागू
self.addEventListener('message', (e) => { if (e.data === 'SKIP_WAITING') self.skipWaiting(); });

const timeout = (ms) => new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // हिंदी फ़ॉन्ट (Google Fonts): पहले सहेजी प्रति, पीछे से ताज़ा
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(FONTS).then(async (c) => {
      const hit = await c.match(req);
      const net = fetch(req).then((r) => { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }
  if (url.origin !== location.origin) return; // Google Sheet आदि — सीधे नेटवर्क

  // पेज: पहले नेटवर्क (3 सेकंड), न मिले तो सहेजा हुआ
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      const c = await caches.open(APP);
      try {
        const r = await Promise.race([fetch(req), timeout(3000)]);
        if (r && r.ok) c.put('index.html', r.clone());
        return r;
      } catch (err) {
        return (await c.match('index.html')) || (await c.match('./')) || Response.error();
      }
    })());
    return;
  }

  // बाकी फ़ाइलें (आइकन, manifest): पहले सहेजी प्रति
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((r) => {
    if (r.ok) caches.open(APP).then((c) => c.put(req, r.clone()));
    return r;
  })));
});

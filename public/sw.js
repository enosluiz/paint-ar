// Guarda o app no aparelho. Nenhuma imagem da câmera passa por aqui.
const CACHE = 'paint-ar-v1'
const BASE = ['./', './manifest.webmanifest', './modelos/pose_landmarker_lite.task', './modelos/efficientdet_lite0.tflite',
  './mediapipe/vision_wasm_module_internal.js', './mediapipe/vision_wasm_module_internal.wasm']
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(BASE)).then(() => self.skipWaiting()))
})
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()))
})
self.addEventListener('message', e => {
  if (e.data?.urls) e.waitUntil(caches.open(CACHE).then(async c => {
    for (const u of e.data.urls) if (!(await c.match(u, { ignoreVary: true }))) await c.add(u).catch(() => {})
  }))
})
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url)
  if (e.request.method !== 'GET' || u.origin !== location.origin) return
  const guardar = r => {
    if (r.ok) { const copia = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copia)) }
    return r
  }
  if (e.request.mode === 'navigate')
    e.respondWith(fetch(e.request).then(guardar).catch(() => caches.match('./', { ignoreVary: true })))
  else
    e.respondWith(caches.match(e.request, { ignoreVary: true }).then(r => r || fetch(e.request).then(guardar)))
})

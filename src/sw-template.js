/* Service worker de DrawingTogether (généré à la construction à partir de src/sw-template.js). */
const CACHE = 'drawingtogether-__VERSION__';
const ASSETS = __ASSETS__;

// Nouvelle version : elle attend que la personne touche « Recharger » (bandeau dans le site) au lieu de
// remplacer l'ancienne en plein dessin. La toute première installation, elle, s'active tout de suite.
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)));
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'dt-skip-waiting') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('drawingtogether-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Clic sur une notification de message : on revient dans l'onglet ouvert (ou on en ouvre un) sur la discussion
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const hash = event.notification.data?.hash ?? '#/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const tab = list.find((c) => c.url.startsWith(self.registration.scope));
      if (tab) {
        tab.postMessage({ type: 'dt-open', hash });
        return tab.focus();
      }
      return self.clients.openWindow(self.registration.scope + hash);
    }),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  // Seulement nos propres fichiers ; le temps réel et le stockage passent directement au réseau
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    // Page : réseau d'abord (pour avoir la dernière version), sinon la copie
    event.respondWith(fetch(req).catch(() => caches.match('index.html', { ignoreVary: true })));
    return;
  }
  event.respondWith(
    // ignoreVary : certains serveurs répondent « Vary: Origin », ce qui empêcherait de retrouver le fichier
    caches.match(req, { ignoreVary: true }).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
      }
      return res;
    })),
  );
});

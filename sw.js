/* =========================================================================
   SERVICE WORKER — GESTION FINANCE ÉCOLE SÉNÉGAL
   Objectif : application 100 % fonctionnelle hors ligne + mise à jour
   maîtrisée (la nouvelle version attend l'accord de l'utilisateur).
   La version du cache est synchronisée avec APP.version par
   `npm run sync-version` (scripts/sync-version.js).
   ========================================================================= */
const VERSION_APP = '1.7.3';
// Révision du cache : à incrémenter à chaque correctif livré sous la même
// version, pour que les navigateurs déjà équipés récupèrent les fichiers neufs.
const REVISION = 'r14';
const CACHE = `gfe-sn-v${VERSION_APP}-${REVISION}`;

const FICHIERS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './js/config.js',
  './js/utils.js',
  './js/compute.js',
  './js/db.js',
  './js/ui.js',
  './js/sauvegarde-auto.js',
  './js/entete.js',
  './js/livraison.js',
  './js/export.js',
  './js/auth.js',
  './js/animations.js',
  './js/controles.js',
  './js/documents.js',
  './js/import-eleves.js',
  './js/import-depenses.js',
  './js/synchronisation.js',
  './js/synchro-en-ligne.js',
  './js/modules/dashboard.js',
  './js/modules/etablissement.js',
  './js/modules/classes.js',
  './js/modules/inscriptions.js',
  './js/modules/recettes.js',
  './js/modules/depenses.js',
  './js/modules/journal.js',
  './js/modules/rapports.js',
  './js/modules/sauvegarde.js',
  './js/modules/parametres.js',
  './js/modules/apropos.js',
  './js/app.js',
  './vendor/jspdf.umd.min.js',
  './vendor/jspdf.plugin.autotable.min.js',
  './vendor/xlsx.full.min.js',
  './img/drapeau-senegal.png',
  './img/logo-ministere.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Chaque fichier est mis en cache indépendamment : un échec ne bloque pas l'installation.
    await Promise.all(FICHIERS.map(async (url) => {
      try { await cache.add(new Request(url, { cache: 'reload' })); }
      catch (e) { console.warn('[SW] Non mis en cache :', url, e.message); }
    }));
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const cles = await caches.keys();
    await Promise.all(cles.filter(k => k.startsWith('gfe-sn-') && k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // aucune dépendance distante

  // Navigation : on sert l'application depuis le cache (fonctionne hors ligne)
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const index = await cache.match('./index.html');
      if (index) {
        // Mise à jour silencieuse en arrière-plan (sans bloquer l'utilisateur)
        fetch(req).then(r => { if (r && r.ok) cache.put('./index.html', r.clone()); }).catch(() => {});
        return index;
      }
      try { return await fetch(req); }
      catch (e) {
        return new Response('<h1>Application indisponible</h1><p>Ouvrez l’application une première fois avec Internet pour la mettre en cache.</p>',
          { headers: { 'Content-Type': 'text/html; charset=utf-8' }, status: 503 });
      }
    })());
    return;
  }

  // Ressources : cache d'abord, puis réseau, puis cache de secours
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const enCache = await cache.match(req);
    if (enCache) {
      fetch(req).then(r => { if (r && r.ok) cache.put(req, r.clone()); }).catch(() => { });
      return enCache;
    }
    try {
      const rep = await fetch(req);
      if (rep && rep.ok) cache.put(req, rep.clone());
      return rep;
    } catch (e) {
      return new Response('', { status: 504, statusText: 'Hors ligne' });
    }
  })());
});

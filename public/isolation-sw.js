/*
 * Codex_ : isolation cross-origin par service worker.
 *
 * Python (input()) et le C (scanf()) utilisent SharedArrayBuffer, qui exige les en-têtes
 * Cross-Origin-Opener-Policy et Cross-Origin-Embedder-Policy. Certains hébergeurs gratuits
 * (GitHub Pages) ne permettent pas de les définir : ce service worker les ajoute lui-même
 * aux réponses. Sur un hébergeur qui envoie déjà ces en-têtes (Cloudflare Pages, Netlify,
 * serveur de développement), il n'est jamais installé.
 */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (evenement) => evenement.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (evenement) => {
  const requete = evenement.request;
  if (requete.cache === 'only-if-cached' && requete.mode !== 'same-origin') return;
  evenement.respondWith(
    fetch(requete).then((reponse) => {
      // Réponse opaque (ressource externe sans CORS) : impossible de la modifier.
      if (reponse.status === 0) return reponse;
      const entetes = new Headers(reponse.headers);
      entetes.set('Cross-Origin-Opener-Policy', 'same-origin');
      entetes.set('Cross-Origin-Embedder-Policy', 'require-corp');
      if (!entetes.has('Cross-Origin-Resource-Policy')) entetes.set('Cross-Origin-Resource-Policy', 'cross-origin');
      return new Response(reponse.body, { status: reponse.status, statusText: reponse.statusText, headers: entetes });
    }),
  );
});

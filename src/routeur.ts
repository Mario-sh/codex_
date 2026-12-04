import { useEffect, useSyncExternalStore } from 'react';
import type { IdLigne, LangageLibre } from './content/parcours';

/** Routage par fragment d'URL (#/...) : fonctionne sur n'importe quel hébergement statique. */
export type Route =
  | { page: 'accueil' }
  | { page: 'ligne'; id: string }
  | { page: 'cours'; ligne: string; id: string }
  | { page: 'editeur'; langage: string }
  | { page: 'progression' }
  | { page: 'introuvable' };

export const liens = {
  accueil: '#/',
  ligne: (id: IdLigne) => `#/ligne/${id}`,
  cours: (ligne: IdLigne, page: string) => `#/cours/${ligne}/${page}`,
  editeur: (langage: LangageLibre) => `#/editeur/${langage}`,
  progression: '#/progression',
};

export function lireRoute(fragment: string): Route {
  const morceaux = fragment.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (morceaux.length === 0) return { page: 'accueil' };
  if (morceaux[0] === 'progression') return { page: 'progression' };
  if (morceaux[0] === 'ligne' && morceaux[1]) return { page: 'ligne', id: morceaux[1] };
  if (morceaux[0] === 'cours' && morceaux[1] && morceaux[2]) return { page: 'cours', ligne: morceaux[1], id: morceaux[2] };
  // « bac-a-sable » : ancienne adresse, gardée pour les liens déjà partagés.
  if ((morceaux[0] === 'editeur' || morceaux[0] === 'bac-a-sable') && morceaux[1]) return { page: 'editeur', langage: morceaux[1] };
  return { page: 'introuvable' };
}

function sAbonner(rappel: () => void) {
  window.addEventListener('hashchange', rappel);
  return () => window.removeEventListener('hashchange', rappel);
}

export function useRoute(): Route {
  const fragment = useSyncExternalStore(sAbonner, () => window.location.hash);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [fragment]);
  return lireRoute(fragment);
}

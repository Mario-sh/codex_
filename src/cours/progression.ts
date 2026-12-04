import { useSyncExternalStore } from 'react';
import { ecrire, lire } from '../stockage';

/**
 * Progression de l'élève, gardée dans le navigateur (localStorage), comme sur futurecoder.
 * Clé de page : « python/variables », « c/ft-putchar »…
 */
export interface EtatPage {
  /** Nombre d'étapes réussies sur cette page. */
  etapes: number;
  terminee: boolean;
}

export type Progression = Record<string, EtatPage>;

const CLE = 'progression';
let cache: Progression = lire<Progression>(CLE, {});
const abonnes = new Set<() => void>();

function publier(nouvelle: Progression) {
  cache = nouvelle;
  ecrire(CLE, nouvelle);
  abonnes.forEach((f) => f());
}

// Un autre onglet a avancé : on se met à jour.
window.addEventListener('storage', (e) => {
  if (e.key?.endsWith(CLE)) {
    cache = lire<Progression>(CLE, {});
    abonnes.forEach((f) => f());
  }
});

function sAbonner(rappel: () => void) {
  abonnes.add(rappel);
  return () => abonnes.delete(rappel);
}

export function cleDePage(ligne: string, page: string) {
  return `${ligne}/${page}`;
}

export function useProgression(): Progression {
  return useSyncExternalStore(sAbonner, () => cache);
}

export function etatDePage(progression: Progression, ligne: string, page: string): EtatPage {
  return progression[cleDePage(ligne, page)] ?? { etapes: 0, terminee: false };
}

export function validerEtape(ligne: string, page: string, nombreEtapes: number) {
  const cle = cleDePage(ligne, page);
  const actuel = cache[cle] ?? { etapes: 0, terminee: false };
  const etapes = Math.min(actuel.etapes + 1, nombreEtapes);
  publier({ ...cache, [cle]: { etapes, terminee: etapes >= nombreEtapes } });
}

export function recommencerPage(ligne: string, page: string) {
  const suivante = { ...cache };
  delete suivante[cleDePage(ligne, page)];
  publier(suivante);
}

/** Dernière page ouverte dans chaque parcours, pour le bouton « Continuer ». */
export function memoriserDernierePage(ligne: string, page: string) {
  ecrire(`derniere-page/${ligne}`, page);
}

export function dernierePage(ligne: string): string | null {
  return lire<string | null>(`derniere-page/${ligne}`, null);
}

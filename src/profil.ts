import { useSyncExternalStore } from 'react';
import { ecrire, lire } from './stockage';

/**
 * Nom d'utilisateur choisi à la première visite. Pas de compte ni de mot de passe :
 * il reste dans ce navigateur (et dans les fichiers de sauvegarde que l'élève exporte).
 */
export interface Profil {
  nom: string;
  /** Date (ISO) de la première visite. */
  depuis: string;
}

const CLE = 'profil';
export const LONGUEUR_MIN = 2;
export const LONGUEUR_MAX = 30;

let cache: Profil | null = lireValide();
const abonnes = new Set<() => void>();

function lireValide(): Profil | null {
  const p = lire<Partial<Profil> | null>(CLE, null);
  return p && typeof p.nom === 'string' && p.nom.trim() ? { nom: p.nom.trim(), depuis: p.depuis ?? new Date().toISOString() } : null;
}

window.addEventListener('storage', (e) => {
  if (e.key === null || e.key.endsWith(CLE)) {
    cache = lireValide();
    abonnes.forEach((f) => f());
  }
});

function sAbonner(rappel: () => void) {
  abonnes.add(rappel);
  return () => abonnes.delete(rappel);
}

export function useProfil(): Profil | null {
  return useSyncExternalStore(sAbonner, () => cache);
}

export function lireProfil(): Profil | null {
  return cache;
}

/** Message d'erreur si le nom ne convient pas, sinon null. */
export function verifierNom(brut: string): string | null {
  const nom = brut.trim();
  if (nom.length < LONGUEUR_MIN) return `Choisissez un nom d'au moins ${LONGUEUR_MIN} caractères.`;
  if (nom.length > LONGUEUR_MAX) return `Choisissez un nom de ${LONGUEUR_MAX} caractères au plus.`;
  if (!/^[\p{L}\p{N} ._'-]+$/u.test(nom)) {
    return 'Utilisez des lettres, des chiffres, des espaces, des tirets, des points ou des apostrophes.';
  }
  return null;
}

export function enregistrerNom(brut: string) {
  const nom = brut.trim().replace(/\s+/g, ' ');
  cache = { nom, depuis: cache?.depuis ?? new Date().toISOString() };
  ecrire(CLE, cache);
  abonnes.forEach((f) => f());
}

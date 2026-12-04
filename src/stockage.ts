import { useCallback, useState } from 'react';

/**
 * Petites préférences et brouillons gardés dans le navigateur (localStorage).
 * Toute erreur (navigation privée, stockage plein…) est ignorée : la page marche sans.
 */
const PREFIXE = 'ligne-de-code:';

export function lire<T>(cle: string, defaut: T): T {
  try {
    const brut = window.localStorage.getItem(PREFIXE + cle);
    return brut === null ? defaut : (JSON.parse(brut) as T);
  } catch {
    return defaut;
  }
}

export function ecrire(cle: string, valeur: unknown): void {
  try {
    window.localStorage.setItem(PREFIXE + cle, JSON.stringify(valeur));
  } catch {
    // Stockage indisponible : on continue sans sauvegarde.
  }
}

/** Comme useState, mais la valeur survit au rechargement de la page. */
export function useEtatMemorise<T>(cle: string, defaut: T): [T, (valeur: T | ((precedent: T) => T)) => void] {
  const [valeur, setValeur] = useState<T>(() => lire(cle, defaut));
  const modifier = useCallback(
    (suivante: T | ((precedent: T) => T)) => {
      setValeur((precedent) => {
        const nouvelle = typeof suivante === 'function' ? (suivante as (p: T) => T)(precedent) : suivante;
        ecrire(cle, nouvelle);
        return nouvelle;
      });
    },
    [cle],
  );
  return [valeur, modifier];
}

import { useCallback, useState } from 'react';

/**
 * Petites préférences et brouillons gardés dans le navigateur (localStorage).
 * Toute erreur (navigation privée, stockage plein…) est ignorée : la page marche sans.
 */
const PREFIXE = 'codex:';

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

/** Fichier de sauvegarde : tout ce que le site garde dans ce navigateur (progression, code des pages…). */
export interface Sauvegarde {
  application: 'Codex_';
  format: 1;
  date: string;
  donnees: Record<string, unknown>;
}

function clesDuSite(): string[] {
  const cles: string[] = [];
  for (let i = 0; i < window.localStorage.length; i++) {
    const cle = window.localStorage.key(i);
    if (cle?.startsWith(PREFIXE)) cles.push(cle);
  }
  return cles;
}

/** Efface les données du site dont la clé commence par `debut` (toutes si `debut` est vide). */
export function effacerCles(debut: string): void {
  try {
    for (const cle of clesDuSite()) if (cle.startsWith(PREFIXE + debut)) window.localStorage.removeItem(cle);
  } catch {
    // Stockage indisponible : rien à effacer.
  }
}

export function exporterDonnees(): Sauvegarde {
  const donnees: Record<string, unknown> = {};
  try {
    for (const cle of clesDuSite()) {
      try {
        donnees[cle.slice(PREFIXE.length)] = JSON.parse(window.localStorage.getItem(cle) ?? 'null');
      } catch {
        // Valeur illisible : on la laisse de côté.
      }
    }
  } catch {
    // Stockage indisponible : sauvegarde vide.
  }
  return { application: 'Codex_', format: 1, date: new Date().toISOString(), donnees };
}

/** Lit un fichier de sauvegarde ; renvoie null s'il ne vient pas de ce site. */
export function lireSauvegarde(texte: string): Sauvegarde | null {
  try {
    const objet = JSON.parse(texte) as Partial<Sauvegarde> | null;
    if (
      objet?.application === 'Codex_' &&
      objet.format === 1 &&
      typeof objet.date === 'string' &&
      typeof objet.donnees === 'object' &&
      objet.donnees !== null &&
      !Array.isArray(objet.donnees)
    ) {
      return objet as Sauvegarde;
    }
  } catch {
    // Pas du JSON.
  }
  return null;
}

/** Remplace les données du site par celles de la sauvegarde. En cas d'échec, les anciennes sont remises. */
export function restaurerDonnees(sauvegarde: Sauvegarde): boolean {
  let anciennes: [string, string][] = [];
  try {
    anciennes = clesDuSite().map((cle) => [cle, window.localStorage.getItem(cle) ?? 'null']);
    for (const [cle] of anciennes) window.localStorage.removeItem(cle);
    for (const [cle, valeur] of Object.entries(sauvegarde.donnees)) {
      window.localStorage.setItem(PREFIXE + cle, JSON.stringify(valeur));
    }
    return true;
  } catch {
    try {
      for (const cle of clesDuSite()) window.localStorage.removeItem(cle);
      for (const [cle, valeur] of anciennes) window.localStorage.setItem(cle, valeur);
    } catch {
      // Rien de plus à faire.
    }
    return false;
  }
}

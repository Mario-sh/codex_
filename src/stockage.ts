import { get, set } from 'idb-keyval';
import { useCallback, useState } from 'react';
import { CLE_BASES } from './runtimes/php/cles';
import type { Bases } from './runtimes/php/php.worker';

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

/** Fichier de sauvegarde : tout ce que le site garde dans ce navigateur (progression, code des pages, bases PHP). */
export interface Sauvegarde {
  application: 'Codex_';
  format: 1;
  date: string;
  /** Les clés `codex:` du localStorage, sans le préfixe. */
  donnees: Record<string, unknown>;
  /**
   * Les bases MySQL simulées (IndexedDB) : nom du fichier (`boutique.sqlite`) → contenu en base64.
   * Absent des anciennes sauvegardes : leur import ne touche pas aux bases.
   */
  bases?: Record<string, string>;
}

/** Nom d'un fichier de base, comme le crée mysql-simule.php. */
const NOM_BASE = /^[A-Za-z0-9_]{1,64}\.sqlite$/;
const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;

function versBase64(octets: Uint8Array): string {
  let binaire = '';
  // Par morceaux : String.fromCharCode n'accepte pas des millions d'arguments.
  for (let i = 0; i < octets.length; i += 0x8000) binaire += String.fromCharCode(...octets.subarray(i, i + 0x8000));
  return btoa(binaire);
}

function depuisBase64(texte: string): Uint8Array {
  const binaire = atob(texte);
  const octets = new Uint8Array(binaire.length);
  for (let i = 0; i < binaire.length; i++) octets[i] = binaire.charCodeAt(i);
  return octets;
}

/** Les bases PHP de ce navigateur, en base64 ; null si IndexedDB est illisible. */
async function lireBases(): Promise<Record<string, string> | null> {
  try {
    const bases = ((await get(CLE_BASES)) as Bases | undefined) ?? {};
    const resultat: Record<string, string> = {};
    for (const [nom, octets] of Object.entries(bases)) {
      if (NOM_BASE.test(nom) && octets instanceof Uint8Array) resultat[nom] = versBase64(octets);
    }
    return resultat;
  } catch {
    return null;
  }
}

function basesValides(bases: unknown): bases is Record<string, string> {
  return (
    typeof bases === 'object' &&
    bases !== null &&
    !Array.isArray(bases) &&
    Object.entries(bases).every(([nom, contenu]) => NOM_BASE.test(nom) && typeof contenu === 'string' && BASE64.test(contenu))
  );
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

/** Sauvegarde complète : les données du localStorage et les bases PHP (IndexedDB). */
export async function exporterSauvegarde(): Promise<Sauvegarde> {
  const sauvegarde = exporterDonnees();
  const bases = await lireBases();
  return bases ? { ...sauvegarde, bases } : sauvegarde;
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
      !Array.isArray(objet.donnees) &&
      (objet.bases === undefined || basesValides(objet.bases))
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

/**
 * Restaure une sauvegarde complète : localStorage, puis bases PHP si le fichier en contient
 * (une ancienne sauvegarde, sans bases, laisse celles du navigateur intactes).
 * En cas d'échec, rien n'est changé.
 */
export async function restaurerSauvegarde(sauvegarde: Sauvegarde): Promise<boolean> {
  if (!sauvegarde.bases) return restaurerDonnees(sauvegarde);
  let anciennes: unknown;
  try {
    anciennes = await get(CLE_BASES);
    const bases: Bases = {};
    for (const [nom, contenu] of Object.entries(sauvegarde.bases)) bases[nom] = depuisBase64(contenu);
    await set(CLE_BASES, bases);
  } catch {
    return false;
  }
  if (restaurerDonnees(sauvegarde)) return true;
  // Le localStorage a refusé : les bases reprennent leur état précédent.
  await set(CLE_BASES, anciennes ?? {}).catch(() => {});
  return false;
}

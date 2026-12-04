/**
 * Canal d'entrée standard entre la page et un worker.
 *
 * Le code de l'élève tourne dans un Web Worker et appelle input() / scanf() de façon
 * *synchrone*. Le worker se bloque avec Atomics.wait() sur une mémoire partagée
 * jusqu'à ce que la page y écrive la ligne tapée par l'élève.
 *
 * Disposition de la mémoire : [état:int32][longueur:int32][octets UTF-8...]
 */
const ENTETE = 8;
export const CAPACITE_STDIN = 64 * 1024;

const EN_ATTENTE = 0;
const PRET = 1;
const FERME = 2;

export function creerTamponStdin(): SharedArrayBuffer {
  return new SharedArrayBuffer(ENTETE + CAPACITE_STDIN);
}

/** Côté page : transmet une ligne (ou null pour signaler la fin de l'entrée). */
export function ecrireStdin(tampon: SharedArrayBuffer, texte: string | null): void {
  const entete = new Int32Array(tampon, 0, 2);
  if (texte === null) {
    Atomics.store(entete, 0, FERME);
  } else {
    const octets = new TextEncoder().encode(texte).subarray(0, CAPACITE_STDIN);
    new Uint8Array(tampon, ENTETE).set(octets);
    Atomics.store(entete, 1, octets.length);
    Atomics.store(entete, 0, PRET);
  }
  Atomics.notify(entete, 0);
}

/**
 * Côté worker : demande une ligne à la page et bloque jusqu'à la réponse.
 * Renvoie null si l'entrée a été fermée.
 */
export function lireStdinBloquant(tampon: SharedArrayBuffer, demander: () => void): string | null {
  const entete = new Int32Array(tampon, 0, 2);
  Atomics.store(entete, 0, EN_ATTENTE);
  demander();
  Atomics.wait(entete, 0, EN_ATTENTE);
  if (Atomics.load(entete, 0) === FERME) return null;
  const longueur = Atomics.load(entete, 1);
  // Copie hors de la mémoire partagée : TextDecoder refuse les vues partagées.
  const octets = new Uint8Array(tampon, ENTETE, longueur).slice();
  Atomics.store(entete, 0, EN_ATTENTE);
  return new TextDecoder().decode(octets);
}

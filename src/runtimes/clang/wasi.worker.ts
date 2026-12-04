import { ConsoleStdout, Fd, PreopenDirectory, WASI, WASIProcExit, wasi as defs } from '@bjorn3/browser_wasi_shim';
import { lireStdinBloquant } from '../stdin-channel';
import type { MessageWorker } from '../types';
import { porteeWorker } from '../worker-scope';

/** Exécute un programme C/C++ compilé en WebAssembly (WASI). Un worker par exécution. */

type MessageEntrant = { type: 'executer'; wasm: Uint8Array; stdin: SharedArrayBuffer };
export type MessageExecutionC =
  | MessageWorker
  /** Le programme démarre : la page compte le délai maximal à partir d'ici. */
  | { type: 'debut' }
  | { type: 'fin'; code: number; plantage?: string };

const portee = porteeWorker<MessageEntrant, MessageExecutionC>();
const envoyer = (m: MessageExecutionC) => portee.postMessage(m);

/** Entrée standard bloquante : chaque lecture vide demande une ligne à la page. */
class EntreeStandard extends Fd {
  private reste = new Uint8Array(0);
  private ferme = false;
  private readonly tampon: SharedArrayBuffer;

  constructor(tampon: SharedArrayBuffer) {
    super();
    this.tampon = tampon;
  }

  fd_fdstat_get() {
    return { ret: 0, fdstat: new defs.Fdstat(defs.FILETYPE_CHARACTER_DEVICE, 0) };
  }

  fd_read(taille: number) {
    if (this.reste.length === 0 && !this.ferme) {
      const ligne = lireStdinBloquant(this.tampon, () => envoyer({ type: 'demande-saisie' }));
      if (ligne === null) this.ferme = true;
      else this.reste = new TextEncoder().encode(ligne);
    }
    const morceau = this.reste.slice(0, taille);
    this.reste = this.reste.slice(morceau.length);
    return { ret: 0, data: morceau };
  }
}

function sortieTexte(type: 'sortie' | 'erreur') {
  const decodeur = new TextDecoder();
  return new ConsoleStdout((octets) => {
    const texte = decodeur.decode(octets, { stream: true });
    if (texte) envoyer({ type, texte });
  });
}

/** Traduit les erreurs du moteur WebAssembly en messages compréhensibles. */
function expliquerPlantage(e: unknown): string {
  const brut = e instanceof Error ? e.message : String(e);
  if (/memory access out of bounds/i.test(brut))
    return 'Erreur de segmentation : le programme a accédé à une zone mémoire interdite (pointeur invalide, dépassement de tableau ou récursion infinie).';
  if (/unreachable/i.test(brut))
    return 'Le programme s\'est arrêté brutalement (abort(), assert() qui échoue, ou erreur fatale).';
  if (/divide by zero/i.test(brut)) return 'Division entière par zéro.';
  if (/integer overflow/i.test(brut)) return 'Dépassement de capacité lors d\'une opération sur des entiers.';
  if (/call stack|too much recursion/i.test(brut))
    return 'La pile d\'appels est pleine : une fonction s\'appelle probablement elle-même sans fin (récursion infinie).';
  return `Le programme s'est arrêté sur une erreur : ${brut}`;
}

portee.onmessage = async (event) => {
  const { wasm, stdin } = event.data;
  const wasi = new WASI(['programme'], [], [
    new EntreeStandard(stdin),
    sortieTexte('sortie'),
    sortieTexte('erreur'),
    new PreopenDirectory('.', new Map()),
  ]);
  try {
    const module = await WebAssembly.compile(wasm as Uint8Array<ArrayBuffer>);
    const instance = await WebAssembly.instantiate(module, { wasi_snapshot_preview1: wasi.wasiImport });
    envoyer({ type: 'debut' });
    const code = wasi.start(instance as unknown as Parameters<WASI['start']>[0]);
    envoyer({ type: 'fin', code });
  } catch (e) {
    if (e instanceof WASIProcExit) envoyer({ type: 'fin', code: e.code });
    else envoyer({ type: 'fin', code: 139, plantage: expliquerPlantage(e) });
  }
};

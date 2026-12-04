import { MoteurC } from './clang/moteur-c';
import { MoteurPhp } from './php/moteur-php';
import { MoteurPython } from './python/moteur-python';
import type { LangageConsole, MoteurConsole } from './types';

/** Un seul moteur par langage pour toute la visite : on ne recharge pas Python à chaque page. */
const moteurs: Partial<Record<LangageConsole, MoteurConsole>> = {};
let php: MoteurPhp | null = null;

export function moteurConsole(langage: LangageConsole): MoteurConsole {
  return (moteurs[langage] ??= langage === 'python' ? new MoteurPython() : new MoteurC(langage));
}

/** Le moteur Python avec sa console interactive (>>>). */
export function moteurPython(): MoteurPython {
  return moteurConsole('python') as MoteurPython;
}

export function moteurPhp(): MoteurPhp {
  return (php ??= new MoteurPhp());
}

/** SharedArrayBuffer n'existe que si le site est servi avec les bons en-têtes (voir public/_headers). */
export function isolationActive(): boolean {
  return typeof SharedArrayBuffer !== 'undefined' && window.crossOriginIsolated === true;
}

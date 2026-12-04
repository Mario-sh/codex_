import type { PyodideAPI } from 'pyodide';
import { lireStdinBloquant } from '../stdin-channel';
import type { MessageWorker } from '../types';
import { porteeWorker } from '../worker-scope';
import scriptExecution from './executer.py?raw';

/** Pyodide est servi gratuitement par le CDN jsDelivr : rien à héberger chez nous. */
const PYODIDE_VERSION = '314.0.8';
const PYODIDE_URL = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;

type MessageEntrant =
  | { type: 'init'; stdin: SharedArrayBuffer; interruption: SharedArrayBuffer }
  | { type: 'executer'; code: string }
  | { type: 'console'; code: string }
  | { type: 'console-vider' };

export type MessagePython = MessageWorker | { type: 'fin'; code: number };

const portee = porteeWorker<MessageEntrant, MessagePython>();
const envoyer = (m: MessagePython) => portee.postMessage(m);

let pyodide: PyodideAPI | null = null;

function flux(type: 'sortie' | 'erreur') {
  const decodeur = new TextDecoder();
  return {
    isatty: true,
    write(octets: Uint8Array) {
      const texte = decodeur.decode(octets, { stream: true });
      if (texte) envoyer({ type, texte });
      return octets.length;
    },
  };
}

async function initialiser(stdin: SharedArrayBuffer, interruption: SharedArrayBuffer) {
  envoyer({ type: 'progression', etape: 'Téléchargement de Python…', progression: null });
  const module = (await import(/* @vite-ignore */ `${PYODIDE_URL}pyodide.mjs`)) as {
    loadPyodide: (options: { indexURL: string }) => Promise<PyodideAPI>;
  };
  const py = await module.loadPyodide({ indexURL: PYODIDE_URL });
  envoyer({ type: 'progression', etape: 'Démarrage de Python…', progression: null });

  const drapeau = new Uint8Array(interruption);
  py.setInterruptBuffer(drapeau);
  py.setStdout(flux('sortie'));
  py.setStderr(flux('erreur'));
  py.setStdin({
    stdin: () => {
      const ligne = lireStdinBloquant(stdin, () => envoyer({ type: 'demande-saisie' }));
      // Si l'élève a cliqué sur « Arrêter » pendant la saisie, on lève KeyboardInterrupt.
      if (drapeau[0] === 2) py.checkInterrupt();
      return ligne;
    },
  });
  py.runPython(scriptExecution);
  pyodide = py;
  envoyer({ type: 'pret' });
}

portee.onmessage = async (event) => {
  const message = event.data;
  if (message.type === 'init') {
    try {
      await initialiser(message.stdin, message.interruption);
    } catch (e) {
      envoyer({ type: 'echec-chargement', message: String(e) });
    }
    return;
  }
  if (!pyodide) return;
  if (message.type === 'console-vider') {
    (pyodide.globals.get('_ldc_console_vider') as () => void)();
    return;
  }
  if (message.type === 'executer' || message.type === 'console') {
    const fonction = pyodide.globals.get(message.type === 'executer' ? '_ldc_executer' : '_ldc_console') as (code: string) => number;
    let code: number;
    try {
      code = fonction(message.code);
    } catch (e) {
      envoyer({ type: 'erreur', texte: `${e}
` });
      code = 1;
    }
    envoyer({ type: 'fin', code });
  }
};

import type { MessageWorker } from '../types';
import { porteeWorker } from '../worker-scope';

/**
 * Compilateur Clang/LLVM compilé en WebAssembly (projet YoWASP).
 * Servi par jsDelivr (~20 Mo compressés, mis en cache par le navigateur après la 1re fois).
 */
const CLANG_VERSION = '22.0.0-git20695-13';
const CLANG_DOSSIER = `https://cdn.jsdelivr.net/npm/@yowasp/clang@${CLANG_VERSION}/gen/`;
const CLANG_URL = `${CLANG_DOSSIER}bundle.js`;

export type LangageC = 'c' | 'cpp';

type MessageEntrant = { type: 'init' } | { type: 'compiler'; id: number; langage: LangageC; code: string };

export type MessageClang =
  | MessageWorker
  | { type: 'compile'; id: number; ok: boolean; diagnostics: string; wasm: Uint8Array | null };

type Arbre = { [nom: string]: Arbre | string | Uint8Array };
type ProgressionYowasp = (e: { totalLength: number; doneLength: number }) => void;
interface ModuleClang {
  runClang: (
    args: string[],
    fichiers: Arbre,
    options?: {
      stdout?: ((o: Uint8Array | null) => void) | null;
      stderr?: ((o: Uint8Array | null) => void) | null;
    },
  ) => Promise<Arbre>;
  /** Avec `args` à null : télécharge seulement les fichiers du compilateur, en suivant la progression. */
  runLLVM: (args: null, fichiers: Arbre, options: { fetchProgress: ProgressionYowasp }) => Promise<unknown>;
  Exit: new (...args: never[]) => Error & { code: number };
}

const portee = porteeWorker<MessageEntrant, MessageClang>();
const envoyer = (m: MessageClang, transfert?: Transferable[]) => portee.postMessage(m, transfert);

/**
 * Ajouté à chaque programme : désactive le tampon de stdout pour que
 * printf("Ton âge ? ") s'affiche AVANT que scanf() n'attende la saisie.
 */
const RUNTIME_LDC = `#include <stdio.h>
__attribute__((constructor)) static void ldc_sans_tampon(void) { setvbuf(stdout, NULL, _IONBF, 0); }
`;

const OPTIONS: Record<LangageC, { pilote: string; source: string; runtime: string; standard: string }> = {
  c: { pilote: 'clang', source: 'main.c', runtime: 'ldc_runtime.c', standard: '-std=c17' },
  cpp: { pilote: 'clang++', source: 'main.cpp', runtime: 'ldc_runtime.cpp', standard: '-std=c++17' },
};

let clang: ModuleClang | null = null;

/**
 * Taille téléchargée de chaque fichier du compilateur (compressé : environ 20 Mo en tout), lue dans
 * l'en-tête Content-Length. YoWASP ne compte que les octets décompressés (environ 100 Mo) : on s'en sert
 * pour la proportion, et de ces tailles pour afficher les Mo réellement téléchargés.
 * Le remplacement de fetch doit précéder l'import de YoWASP, qui garde la fonction à son chargement.
 */
const taillesTelechargees = new Map<string, number>();
const fetchNatif = globalThis.fetch.bind(globalThis);
globalThis.fetch = async (entree: RequestInfo | URL, init?: RequestInit) => {
  const reponse = await fetchNatif(entree, init);
  const url = typeof entree === 'string' ? entree : entree instanceof URL ? entree.href : entree.url;
  const taille = Number(reponse.headers.get('content-length'));
  if (url.startsWith(CLANG_DOSSIER) && taille > 0) taillesTelechargees.set(url, taille);
  return reponse;
};

const enMo = (octets: number) => Math.round(octets / 1e6);

/**
 * « Téléchargement du compilateur C/C++ : 8 / 20 Mo (une seule fois) », ou sans les Mo si la taille est inconnue.
 * Court : l'indicateur tient dans la barre d'outils, à côté du bouton Exécuter.
 * « Une seule fois » : le navigateur garde ensuite les fichiers dans son cache.
 */
function etapeTelechargement(proportion: number | null): string {
  const total = [...taillesTelechargees.values()].reduce((a, b) => a + b, 0);
  if (proportion === null || total === 0) return 'Téléchargement du compilateur C/C++…';
  return `Téléchargement du compilateur C/C++ : ${enMo(proportion * total)} / ${enMo(total)} Mo (une seule fois)`;
}

async function compiler(langage: LangageC, code: string) {
  const o = OPTIONS[langage];
  const decodeur = new TextDecoder();
  let diagnostics = '';
  const args = [
    o.pilote,
    o.standard,
    // La bibliothèque C++ fournie ne gère pas les exceptions : un throw affiche son message puis arrête le programme.
    ...(langage === 'cpp' ? ['-fno-exceptions'] : []),
    '-Wall',
    '-Wextra',
    // C : sans optimisation, comme à la piscine. Avec -O1, Clang « répare » certains
    // comportements indéfinis (ex. -(-2147483648)) et la moulinette ne verrait pas le bug.
    langage === 'c' ? '-O0' : '-O1',
    // La pile en début de mémoire : une récursion infinie provoque une erreur au lieu
    // d'écraser silencieusement les variables globales.
    '-Wl,--stack-first',
    '-Wl,-z,stack-size=1048576',
    o.source,
    o.runtime,
    '-o',
    'programme.wasm',
  ];
  try {
    const fichiers = await clang!.runClang(
      args,
      { [o.source]: code, [o.runtime]: RUNTIME_LDC },
      {
        stdout: (octets) => {
          if (octets) diagnostics += decodeur.decode(octets, { stream: true });
        },
        stderr: (octets) => {
          if (octets) diagnostics += decodeur.decode(octets, { stream: true });
        },
      },
    );
    const wasm = fichiers['programme.wasm'];
    return { ok: wasm instanceof Uint8Array, diagnostics, wasm: wasm instanceof Uint8Array ? wasm : null };
  } catch (e) {
    if (clang && e instanceof clang.Exit) return { ok: false, diagnostics, wasm: null };
    throw e;
  }
}

portee.onmessage = async (event) => {
  const message = event.data;
  if (message.type === 'init') {
    try {
      envoyer({ type: 'progression', etape: etapeTelechargement(null), progression: null });
      clang = (await import(/* @vite-ignore */ CLANG_URL)) as ModuleClang;
      // Téléchargement d'abord, à part : runClang ne transmet pas la progression à YoWASP.
      let dernierCentieme = -1;
      await clang.runLLVM(null, {}, {
        fetchProgress: ({ doneLength, totalLength }) => {
          const progression = totalLength > 0 ? Math.min(doneLength / totalLength, 1) : null;
          // Un message par centième au plus : la page n'a pas à se redessiner à chaque morceau reçu.
          const centieme = progression === null ? -1 : Math.floor(progression * 100);
          if (centieme === dernierCentieme) return;
          dernierCentieme = centieme;
          envoyer({ type: 'progression', etape: etapeTelechargement(progression), progression });
        },
      });
      // Compilation « à blanc » : prépare le compilateur une fois pour toutes.
      envoyer({ type: 'progression', etape: 'Préparation du compilateur…', progression: null });
      await compiler('c', 'int main(void) { return 0; }\n');
      envoyer({ type: 'pret' });
    } catch (e) {
      envoyer({ type: 'echec-chargement', message: String(e) });
    }
    return;
  }
  if (message.type === 'compiler') {
    try {
      const r = await compiler(message.langage, message.code);
      envoyer({ type: 'compile', id: message.id, ...r }, r.wasm ? [r.wasm.buffer] : []);
    } catch (e) {
      envoyer({ type: 'compile', id: message.id, ok: false, diagnostics: `Erreur interne du compilateur : ${e}\n`, wasm: null });
    }
  }
};

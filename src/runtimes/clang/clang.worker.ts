import type { MessageWorker } from '../types';
import { porteeWorker } from '../worker-scope';

/**
 * Compilateur Clang/LLVM compilé en WebAssembly (projet YoWASP).
 * Servi par jsDelivr (~20 Mo compressés, mis en cache par le navigateur après la 1re fois).
 */
const CLANG_VERSION = '22.0.0-git20695-13';
const CLANG_URL = `https://cdn.jsdelivr.net/npm/@yowasp/clang@${CLANG_VERSION}/gen/bundle.js`;

export type LangageC = 'c' | 'cpp';

type MessageEntrant = { type: 'init' } | { type: 'compiler'; id: number; langage: LangageC; code: string };

export type MessageClang =
  | MessageWorker
  | { type: 'compile'; id: number; ok: boolean; diagnostics: string; wasm: Uint8Array | null };

type Arbre = { [nom: string]: Arbre | string | Uint8Array };
interface ModuleClang {
  runClang: (
    args: string[],
    fichiers: Arbre,
    options?: {
      stdout?: ((o: Uint8Array | null) => void) | null;
      stderr?: ((o: Uint8Array | null) => void) | null;
      fetchProgress?: (e: { totalLength: number; doneLength: number }) => void;
    },
  ) => Promise<Arbre>;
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

async function compiler(langage: LangageC, code: string, surProgression?: (fait: number, total: number) => void) {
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
        fetchProgress: surProgression ? (e) => surProgression(e.doneLength, e.totalLength) : undefined,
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
      envoyer({ type: 'progression', etape: 'Téléchargement du compilateur C/C++…', progression: null });
      clang = (await import(/* @vite-ignore */ CLANG_URL)) as ModuleClang;
      // Compilation « à blanc » : télécharge et prépare le compilateur une fois pour toutes.
      await compiler('c', 'int main(void) { return 0; }\n', (fait, total) => {
        const progression = total > 0 ? fait / total : null;
        const etape = progression !== null && progression >= 1 ? 'Préparation du compilateur…' : 'Téléchargement du compilateur C/C++…';
        envoyer({ type: 'progression', etape, progression });
      });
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

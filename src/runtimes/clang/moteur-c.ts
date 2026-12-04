import { creerTamponStdin, ecrireStdin } from '../stdin-channel';
import { demarrageImpossible, type Chargement, type EvenementsExecution, type IssueExecution, type MoteurConsole } from '../types';
import type { LangageC, MessageClang } from './clang.worker';
import ClangWorker from './clang.worker?worker';
import type { MessageExecutionC } from './wasi.worker';
import WasiWorker from './wasi.worker?worker';

interface Compilation {
  ok: boolean;
  diagnostics: string;
  wasm: Uint8Array | null;
}

/** Le compilateur est partagé entre les moteurs C et C++ et chargé une seule fois. */
class ServiceClang {
  private worker: Worker | null = null;
  private chargement: Promise<void> | null = null;
  private abonnes = new Set<(c: Chargement) => void>();
  private enAttente = new Map<number, (c: Compilation) => void>();
  private prochainId = 1;

  charger(surProgression?: (c: Chargement) => void): Promise<void> {
    if (surProgression) this.abonnes.add(surProgression);
    this.chargement ??= new Promise((resoudre, rejeter) => {
      const worker = new ClangWorker();
      this.worker = worker;
      let pret = false;
      worker.onmessage = (event: MessageEvent<MessageClang>) => {
        const m = event.data;
        if (m.type === 'progression') this.abonnes.forEach((f) => f({ etape: m.etape, progression: m.progression }));
        else if (m.type === 'pret') {
          pret = true;
          resoudre();
        } else if (m.type === 'echec-chargement') {
          this.chargement = null;
          rejeter(new Error(m.message));
        } else if (m.type === 'compile') {
          this.enAttente.get(m.id)?.(m);
          this.enAttente.delete(m.id);
        }
      };
      worker.onerror = (e) => {
        this.chargement = null;
        rejeter(new Error(e.message || (pret ? 'Le compilateur ne répond plus.' : demarrageImpossible('Le compilateur C/C++'))));
      };
      worker.postMessage({ type: 'init' });
    });
    return this.chargement;
  }

  async compiler(langage: LangageC, code: string): Promise<Compilation> {
    await this.charger();
    const id = this.prochainId++;
    return new Promise((resoudre) => {
      this.enAttente.set(id, resoudre);
      this.worker!.postMessage({ type: 'compiler', id, langage, code });
    });
  }
}

const serviceClang = new ServiceClang();

export class MoteurC implements MoteurConsole {
  private readonly langage: LangageC;
  private readonly stdin = creerTamponStdin();
  private executeur: Worker | null = null;
  private terminerExecution: ((issue: IssueExecution) => void) | null = null;
  /** Pendant la compilation : « Arrêter » rend la main sans attendre le compilateur. */
  private abandonnerCompilation: (() => void) | null = null;
  private arretDemande = false;

  constructor(langage: LangageC) {
    this.langage = langage;
  }

  charger(surProgression?: (c: Chargement) => void): Promise<void> {
    return serviceClang.charger(surProgression);
  }

  async executer(code: string, evenements: EvenementsExecution): Promise<IssueExecution> {
    this.arretDemande = false;
    // Si l'exécution est arrêtée pendant la compilation, son résultat sera ignoré.
    const abandon = new Promise<null>((resoudre) => {
      this.abandonnerCompilation = () => resoudre(null);
    });
    const compilation = await Promise.race([serviceClang.compiler(this.langage, code), abandon]);
    this.abandonnerCompilation = null;
    if (compilation === null || this.arretDemande) return { statut: 'arrete' };
    if (compilation.diagnostics) evenements.erreur(compilation.diagnostics);
    if (!compilation.ok || !compilation.wasm) return { statut: 'erreur-compilation' };

    return new Promise((resoudre) => {
      const executeur = new WasiWorker();
      this.executeur = executeur;
      let demarre = false;
      const terminer = (issue: IssueExecution) => {
        executeur.terminate();
        if (this.executeur === executeur) this.executeur = null;
        this.terminerExecution = null;
        resoudre(issue);
      };
      this.terminerExecution = terminer;
      executeur.onmessage = (event: MessageEvent<MessageExecutionC>) => {
        const m = event.data;
        if (m.type === 'debut') {
          demarre = true;
          evenements.debutExecution?.();
        } else if (m.type === 'sortie') evenements.sortie(m.texte);
        else if (m.type === 'erreur') evenements.erreur(m.texte);
        else if (m.type === 'demande-saisie') evenements.demandeSaisie();
        else if (m.type === 'fin') {
          terminer(m.plantage ? { statut: 'erreur', message: m.plantage } : { statut: 'termine', codeSortie: m.code });
        }
      };
      // Sans message avant le démarrage : le fichier du worker n'a pas pu être chargé.
      executeur.onerror = (e) =>
        terminer({ statut: 'erreur', message: e.message || (demarre ? undefined : demarrageImpossible('Le programme')) });
      executeur.postMessage({ type: 'executer', wasm: compilation.wasm, stdin: this.stdin }, [compilation.wasm!.buffer]);
    });
  }

  envoyerSaisie(ligne: string): void {
    ecrireStdin(this.stdin, `${ligne}\n`);
  }

  arreter(): void {
    this.arretDemande = true;
    this.abandonnerCompilation?.();
    this.terminerExecution?.({ statut: 'arrete' });
  }
}

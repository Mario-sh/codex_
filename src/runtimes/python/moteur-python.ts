import { creerTamponStdin, ecrireStdin } from '../stdin-channel';
import { demarrageImpossible, type Chargement, type EvenementsExecution, type IssueExecution, type MoteurConsole } from '../types';
import type { MessagePython } from './python.worker';
import PythonWorker from './python.worker?worker';

/** Console interactive : l'instruction tapée n'est pas finie (ex. « for i in range(3): »). */
export type IssueConsole = IssueExecution | { statut: 'incomplet' };

interface Execution {
  evenements: EvenementsExecution;
  resoudre: (issue: IssueConsole) => void;
}

/** Délai laissé à Python pour s'arrêter proprement avant de couper le worker. */
const DELAI_ARRET_MS = 1500;

export class MoteurPython implements MoteurConsole {
  private worker: Worker | null = null;
  private chargement: Promise<void> | null = null;
  private surProgression?: (c: Chargement) => void;
  private readonly stdin = creerTamponStdin();
  private readonly interruption = new SharedArrayBuffer(1);
  private execution: Execution | null = null;

  charger(surProgression?: (c: Chargement) => void): Promise<void> {
    if (surProgression) this.surProgression = surProgression;
    this.chargement ??= this.demarrer();
    return this.chargement;
  }

  private demarrer(): Promise<void> {
    return new Promise((resoudre, rejeter) => {
      const worker = new PythonWorker();
      this.worker = worker;
      let pret = false;
      worker.onmessage = (event: MessageEvent<MessagePython>) => {
        const m = event.data;
        switch (m.type) {
          case 'progression':
            this.surProgression?.({ etape: m.etape, progression: m.progression });
            break;
          case 'pret':
            pret = true;
            resoudre();
            break;
          case 'echec-chargement':
            this.chargement = null;
            rejeter(new Error(m.message));
            break;
          case 'sortie':
            this.execution?.evenements.sortie(m.texte);
            break;
          case 'erreur':
            this.execution?.evenements.erreur(m.texte);
            break;
          case 'demande-saisie':
            this.execution?.evenements.demandeSaisie();
            break;
          case 'fin':
            this.terminer(
              m.code === -3
                ? { statut: 'incomplet' }
                : m.code === -2
                  ? { statut: 'arrete' }
                  : m.code === -1
                    ? { statut: 'erreur' }
                    : { statut: 'termine', codeSortie: m.code },
            );
            break;
        }
      };
      worker.onerror = (e) => {
        this.chargement = null;
        rejeter(new Error(e.message || (pret ? 'Le moteur Python ne répond plus.' : demarrageImpossible('Le moteur Python'))));
      };
      worker.postMessage({ type: 'init', stdin: this.stdin, interruption: this.interruption });
    });
  }

  executer(code: string, evenements: EvenementsExecution): Promise<IssueExecution> {
    return this.lancer('executer', code, evenements) as Promise<IssueExecution>;
  }

  /** Exécute une ligne de la console interactive ; les variables sont gardées d'une ligne à l'autre. */
  executerConsole(code: string, evenements: EvenementsExecution): Promise<IssueConsole> {
    return this.lancer('console', code, evenements);
  }

  /** Oublie les variables de la console interactive. */
  async viderConsole(): Promise<void> {
    await this.charger();
    this.worker?.postMessage({ type: 'console-vider' });
  }

  private async lancer(type: 'executer' | 'console', code: string, evenements: EvenementsExecution): Promise<IssueConsole> {
    await this.charger();
    if (this.execution) throw new Error('Un programme est déjà en cours.');
    new Uint8Array(this.interruption)[0] = 0;
    return new Promise((resoudre) => {
      this.execution = { evenements, resoudre };
      this.worker!.postMessage({ type, code });
      evenements.debutExecution?.();
    });
  }

  envoyerSaisie(ligne: string): void {
    ecrireStdin(this.stdin, `${ligne}\n`);
  }

  arreter(): void {
    const execution = this.execution;
    if (!execution) return;
    // 2 = SIGINT : Python lève KeyboardInterrupt à la prochaine instruction.
    new Uint8Array(this.interruption)[0] = 2;
    ecrireStdin(this.stdin, null);
    setTimeout(() => {
      if (this.execution !== execution) return;
      // Python ne répond pas (boucle dans du code natif…) : on recrée le worker.
      this.worker?.terminate();
      this.worker = null;
      this.chargement = null;
      this.terminer({ statut: 'arrete' });
    }, DELAI_ARRET_MS);
  }

  private terminer(issue: IssueConsole) {
    const execution = this.execution;
    this.execution = null;
    execution?.resoudre(issue);
  }
}

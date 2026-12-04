export type LangageConsole = 'python' | 'c' | 'cpp';

/** Ce que la console affiche pendant une exécution. */
export interface EvenementsExecution {
  sortie(texte: string): void;
  erreur(texte: string): void;
  /** Le programme attend une saisie (input(), scanf(), std::cin...). */
  demandeSaisie(): void;
}

export type IssueExecution =
  | { statut: 'termine'; codeSortie: number }
  | { statut: 'erreur'; message?: string }
  | { statut: 'erreur-compilation' }
  | { statut: 'arrete' };

export interface Chargement {
  etape: string;
  /** Entre 0 et 1, ou null si la progression est inconnue. */
  progression: number | null;
}

/** Interface commune aux moteurs Python et C/C++. */
export interface MoteurConsole {
  charger(surProgression?: (c: Chargement) => void): Promise<void>;
  executer(code: string, evenements: EvenementsExecution): Promise<IssueExecution>;
  envoyerSaisie(ligne: string): void;
  arreter(): void;
}

/** Messages worker → page communs. */
export type MessageWorker =
  | { type: 'progression'; etape: string; progression: number | null }
  | { type: 'pret' }
  | { type: 'sortie'; texte: string }
  | { type: 'erreur'; texte: string }
  | { type: 'demande-saisie' }
  | { type: 'echec-chargement'; message: string };

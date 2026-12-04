export type LangageConsole = 'python' | 'c' | 'cpp';

/**
 * Durée maximale d'une exécution cachée (vérifications) et d'une page PHP.
 * Au-delà, le programme tourne sans doute en rond (boucle infinie) : il est arrêté.
 */
export const DELAI_EXECUTION_MS = 6000;

/**
 * Message quand un worker échoue avant d'être prêt sans rien dire (`onerror` au message vide) :
 * son fichier n'a sans doute pas pu être chargé, par exemple parce que l'onglet est resté ouvert
 * pendant une nouvelle publication du site (les fichiers ont changé de nom).
 */
export function demarrageImpossible(moteur: string): string {
  return `${moteur} n'a pas pu démarrer. Rechargez la page : le site a peut-être été mis à jour depuis votre arrivée.`;
}

/** Ce que la console affiche pendant une exécution. */
export interface EvenementsExecution {
  sortie(texte: string): void;
  erreur(texte: string): void;
  /** Le programme attend une saisie (input(), scanf(), std::cin...). */
  demandeSaisie(): void;
  /** Le programme commence à s'exécuter (en C et C++ : après la compilation). */
  debutExecution?(): void;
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

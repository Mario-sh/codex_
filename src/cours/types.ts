import type { IdLigne } from '../content/parcours';
import type { Fichiers, ReponseHttp, ResultatScript } from '../runtimes/php/moteur-php';
import type { IssueExecution } from '../runtimes/types';

/**
 * Ce qui est affiché à droite pendant une étape :
 * - console : la console interactive Python (>>>) seule ;
 * - editeur : un éditeur + la console où s'affiche le programme ;
 * - web : les fichiers PHP + le navigateur simulé + la base de données.
 */
export type Outil = 'console' | 'editeur' | 'web';

export type LangageCours = 'python' | 'c' | 'cpp' | 'php';

/** Résultat d'une exécution cachée (lancée par la vérification, invisible pour l'élève). */
export interface ResultatCapture {
  sortie: string;
  erreur: string;
  issue: IssueExecution;
  /** Le programme a dépassé le temps imparti (boucle infinie probable). */
  tropLong: boolean;
  /** Le programme a demandé plus de saisies que prévu par le test. */
  saisiesEpuisees: boolean;
}

export interface ContexteVerification {
  langage: LangageCours;
  /** Le code de l'éditeur, ou la ligne tapée dans la console interactive. */
  code: string;
  /** PHP : tous les fichiers du projet. */
  fichiers: Fichiers;
  /** Ce que le programme a affiché (pour PHP : le HTML renvoyé par la page). */
  sortie: string;
  erreur: string;
  issue: IssueExecution | null;
  /** Lignes tapées par l'élève pendant l'exécution (input(), scanf()…). */
  entrees: string[];
  /** PHP : adresse de la page affichée. */
  url: string;
  /** Python / C : relance un programme sans l'afficher, avec des saisies prédéfinies. */
  executer(code: string, entrees?: string[]): Promise<ResultatCapture>;
  /** PHP : envoie une requête au serveur simulé. */
  requete(methode: 'GET' | 'POST', url: string, corps?: string): Promise<ReponseHttp>;
  /** PHP : exécute du SQL sur la base simulée. */
  sql(base: string | null, sql: string): Promise<ResultatScript>;
}

export type Verdict = { ok: true } | { ok: false; message?: string };

export type Verificateur = (ctx: ContexteVerification) => Verdict | Promise<Verdict>;

export interface Qcm {
  question: string;
  choix: string[];
  /** Index de la bonne réponse dans `choix`. */
  bonne: number;
  /** Affiché une fois la bonne réponse trouvée. */
  explication?: string;
}

export interface Etape {
  /** Texte de l'étape, au format décrit dans composants/Texte.tsx (Markdown simplifié). */
  texte: string;
  /** Ce qu'on attend de l'élève, en une ou deux phrases (volet « Ce qu'on attend »). */
  exigences?: string;
  /** Absent (et pas de QCM) : étape de lecture, validée par « Continuer ». */
  verifier?: Verificateur;
  qcm?: Qcm;
  indices?: string[];
  /**
   * Solution complète. Elle n'est jamais montrée telle quelle : l'élève reçoit, après les indices,
   * les lignes qu'il lui reste à écrire, dans le désordre (puzzle). Sert aussi au banc d'essai.
   */
  solution?: string;
  /** Ancien réglage, sans effet : le puzzle ne propose de toute façon que les lignes à écrire. */
  puzzle?: boolean;
  /** Contenu de l'éditeur au début de l'étape. */
  codeDepart?: string;
  /** PHP : fichiers du projet au début de l'étape. */
  fichiersDepart?: Fichiers;
  /** PHP : le fichier dont `solution` est le contenu attendu (par défaut, celui qui lui ressemble le plus). */
  fichier?: string;
  /** Remplace l'outil de la page pour cette étape. */
  outil?: Outil;
}

export interface PageCours {
  id: string;
  titre: string;
  outil: Outil;
  /** C/C++ : langage de la page (par défaut celui du cours). */
  langage?: LangageCours;
  etapes: Etape[];
}

export interface Chapitre {
  titre: string;
  pages: PageCours[];
  /**
   * Titre du module facultatif auquel appartient ce chapitre (voir `Cours.modules`).
   * Un module forme sa propre suite de pages : il s'ouvre sans avoir terminé le parcours principal.
   */
  module?: string;
}

export interface ModuleFacultatif {
  titre: string;
  description: string;
}

export interface Cours {
  ligne: IdLigne;
  langage: LangageCours;
  /** Présentation affichée en tête de la table des matières. */
  introduction: string;
  chapitres: Chapitre[];
  /** Modules facultatifs, présentés à part dans la table des matières. */
  modules?: ModuleFacultatif[];
}

/**
 * Le plan d'un cours : sa structure, sans le texte des étapes ni les vérificateurs (voir cours/plan.ts).
 * L'accueil, la table des matières et le tableau de bord n'ont besoin que de lui.
 */
export interface PlanPage {
  id: string;
  titre: string;
  outil: Outil;
  langage?: LangageCours;
  nombreEtapes: number;
}

export interface PlanChapitre {
  titre: string;
  module?: string;
  pages: PlanPage[];
}

export interface PlanCours {
  ligne: IdLigne;
  langage: LangageCours;
  introduction: string;
  chapitres: PlanChapitre[];
  modules?: ModuleFacultatif[];
}

/** Un essai caché du programme de l'élève (voir scenarios() dans verifs.ts). */
export interface Scenario {
  /** Saisies tapées une à une quand le programme les demande. */
  entrees?: string[];
  /** Sortie exacte attendue (saisies recopiées comme dans la console). */
  attendu?: string;
  /** Morceaux qui doivent apparaître dans la sortie. */
  contient?: (string | RegExp)[];
  /** Morceaux qui ne doivent pas apparaître. */
  evite?: (string | RegExp)[];
  /** Remplace le message d'échec automatique de contient / evite. */
  message?: string;
}

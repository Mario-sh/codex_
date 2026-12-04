import type { Fichiers } from '../../runtimes/php/moteur-php';
import type { IssueExecution } from '../../runtimes/types';

/** Ce qu'un outil transmet à la page après chaque exécution, pour la vérification. */
export interface DonneesExecution {
  code: string;
  fichiers?: Fichiers;
  sortie: string;
  erreur: string;
  issue: IssueExecution | null;
  entrees: string[];
  url?: string;
}

export function messageFin(issue: IssueExecution): string {
  switch (issue.statut) {
    case 'termine':
      return issue.codeSortie === 0 ? '' : `Programme terminé avec le code de sortie ${issue.codeSortie}.`;
    case 'erreur':
      return issue.message ? `\n${issue.message}` : '';
    case 'erreur-compilation':
      return 'La compilation a échoué : corrigez la première erreur, puis relancez.';
    case 'arrete':
      return 'Programme arrêté.';
  }
}

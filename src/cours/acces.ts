import { toutesLesPages, type CoursParcourable, type PageDe } from '.';
import { etatDePage, type Progression } from './progression';

/**
 * Les pages s'ouvrent dans l'ordre : une page devient accessible quand la précédente est terminée.
 * Un module facultatif (« Entraînement piscine »…) forme sa propre suite, ouverte dès le départ.
 * Une page terminée reste ouverte, pour être relue.
 * Ces fonctions acceptent le plan d'un cours (cours/index.ts) comme son contenu complet.
 */
export function pageOuverte(cours: CoursParcourable, progression: Progression, id: string): boolean {
  const pages = toutesLesPages(cours);
  const i = pages.findIndex((p) => p.page.id === id);
  if (i === -1) return false;
  const etat = etatDePage(progression, cours.ligne, id);
  if (etat.terminee) return true;
  const module = pages[i].chapitre.module;
  for (let j = i - 1; j >= 0; j--) {
    if (pages[j].chapitre.module === module) return etatDePage(progression, cours.ligne, pages[j].page.id).terminee;
  }
  return true;
}

/** La première page non terminée d'une suite (le parcours principal si `module` est absent). */
export function pageAFaire<C extends CoursParcourable>(cours: C, progression: Progression, module?: string): PageDe<C> | null {
  const trouvee = toutesLesPages(cours).find(
    (p) => p.chapitre.module === module && !etatDePage(progression, cours.ligne, p.page.id).terminee,
  );
  return trouvee?.page ?? null;
}

/** La page proposée par le bouton « Continuer » : la dernière ouverte si elle est accessible, sinon la suivante à faire. */
export function pageDeReprise<C extends CoursParcourable>(cours: C, progression: Progression, derniere: string | null): PageDe<C> {
  const pages = toutesLesPages(cours).map((p) => p.page);
  const memorisee = derniere ? pages.find((p) => p.id === derniere) : undefined;
  if (memorisee && pageOuverte(cours, progression, memorisee.id)) return memorisee;
  return pageAFaire(cours, progression) ?? pages[0];
}

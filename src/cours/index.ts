import type { IdLigne } from '../content/parcours';
import { coursC } from './c';
import { coursPhp } from './php';
import { coursPython } from './python';
import type { Chapitre, Cours, PageCours } from './types';

export const COURS: Record<IdLigne, Cours> = {
  python: coursPython,
  c: coursC,
  php: coursPhp,
};

export function toutesLesPages(cours: Cours): { page: PageCours; chapitre: Chapitre }[] {
  return cours.chapitres.flatMap((chapitre) => chapitre.pages.map((page) => ({ page, chapitre })));
}

export interface PageLocalisee {
  cours: Cours;
  chapitre: Chapitre;
  page: PageCours;
  precedente: PageCours | null;
  suivante: PageCours | null;
  numero: number;
  total: number;
}

export function localiserPage(ligne: string, id: string): PageLocalisee | null {
  const cours = COURS[ligne as IdLigne];
  if (!cours) return null;
  const pages = toutesLesPages(cours);
  const i = pages.findIndex((p) => p.page.id === id);
  if (i === -1) return null;
  // La numérotation et les pages voisines restent dans la suite de la page : le parcours principal,
  // ou un module facultatif. Après la dernière page du parcours, on ne bascule pas dans un module.
  const suite = pages.filter((p) => p.chapitre.module === pages[i].chapitre.module);
  const j = suite.findIndex((p) => p.page.id === id);
  return {
    cours,
    chapitre: pages[i].chapitre,
    page: pages[i].page,
    precedente: suite[j - 1]?.page ?? null,
    suivante: suite[j + 1]?.page ?? null,
    numero: j + 1,
    total: suite.length,
  };
}

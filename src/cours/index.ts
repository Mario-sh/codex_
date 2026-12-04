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
  return {
    cours,
    chapitre: pages[i].chapitre,
    page: pages[i].page,
    precedente: pages[i - 1]?.page ?? null,
    suivante: pages[i + 1]?.page ?? null,
    numero: i + 1,
    total: pages.length,
  };
}

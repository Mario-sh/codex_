import plans from 'virtual:plans-des-cours';
import type { IdLigne } from '../content/parcours';
import type { Cours, PlanCours } from './types';

/**
 * Le plan de chaque parcours : chapitres, titres et nombre d'étapes des pages, sans le texte ni les vérificateurs.
 * Il est tiré du contenu à la construction (plugin `plansDesCours` de vite.config.ts) : l'accueil, la table
 * des matières et le tableau de bord l'ont tout de suite, sans télécharger les leçons.
 */
export const PLANS: Record<IdLigne, PlanCours> = plans;

/** Le plan d'un parcours désigné dans l'adresse, s'il existe. */
export function planDe(ligne: string): PlanCours | null {
  return Object.hasOwn(PLANS, ligne) ? PLANS[ligne as IdLigne] : null;
}

// Un fichier par parcours : ouvrir une page de Python ne télécharge ni le C ni le PHP.
const CHARGEURS: Record<IdLigne, () => Promise<Cours>> = {
  python: () => import('./python').then((m) => m.coursPython),
  c: () => import('./c').then((m) => m.coursC),
  php: () => import('./php').then((m) => m.coursPhp),
};

const charges = new Map<IdLigne, Promise<Cours>>();

/**
 * Le contenu complet d'un parcours (texte, solutions, vérificateurs), téléchargé une seule fois.
 * Toujours la même promesse pour un parcours, comme l'attend `use()` de React. Un échec (connexion coupée…)
 * reste en mémoire : la page le signale, et « Réessayer » recharge le site (composants/Chargement.tsx).
 */
export function chargerCours(ligne: IdLigne): Promise<Cours> {
  let promesse = charges.get(ligne);
  if (!promesse) {
    promesse = CHARGEURS[ligne]();
    charges.set(ligne, promesse);
  }
  return promesse;
}

/** Ce que les fonctions ci-dessous et cours/acces.ts lisent d'un cours : son plan ou son contenu complet. */
export interface CoursParcourable {
  ligne: IdLigne;
  chapitres: { titre: string; module?: string; pages: { id: string; titre: string }[] }[];
}

export type ChapitreDe<C extends CoursParcourable> = C['chapitres'][number];
export type PageDe<C extends CoursParcourable> = ChapitreDe<C>['pages'][number];

export function toutesLesPages<C extends CoursParcourable>(cours: C): { page: PageDe<C>; chapitre: ChapitreDe<C> }[] {
  return cours.chapitres.flatMap((chapitre) => chapitre.pages.map((page) => ({ page, chapitre })));
}

export interface PageLocalisee<C extends CoursParcourable = Cours> {
  cours: C;
  chapitre: ChapitreDe<C>;
  page: PageDe<C>;
  precedente: PageDe<C> | null;
  suivante: PageDe<C> | null;
  numero: number;
  total: number;
}

export function localiserPage<C extends CoursParcourable>(cours: C, id: string): PageLocalisee<C> | null {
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

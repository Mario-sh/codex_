import type { IdLigne } from '../content/parcours';
import { coursC } from './c';
import { coursPhp } from './php';
import { coursPython } from './python';
import { planDuCours } from './plan';
import type { Cours, PlanCours } from './types';

/**
 * Tout le contenu des cours d'un bloc : texte, solutions, vérificateurs.
 * Le site ne l'importe jamais : il charge un parcours à la fois (`chargerCours` dans cours/index.ts).
 * S'en servent le banc d'essai et le plugin `plansDesCours` de vite.config.ts, qui en tire les plans.
 */
export const COURS: Record<IdLigne, Cours> = {
  python: coursPython,
  c: coursC,
  php: coursPhp,
};

export const PLANS: Record<IdLigne, PlanCours> = {
  python: planDuCours(coursPython),
  c: planDuCours(coursC),
  php: planDuCours(coursPhp),
};

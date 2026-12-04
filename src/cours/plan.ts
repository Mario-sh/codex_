import type { Cours, PlanCours } from './types';

/**
 * Le plan d'un cours : chapitres, modules, titre, outil et nombre d'étapes de chaque page.
 * Il est tiré du contenu au moment de la construction (plugin `plansDesCours` de vite.config.ts),
 * pour que l'accueil et la table des matières s'affichent sans télécharger le texte des leçons.
 */
export function planDuCours(cours: Cours): PlanCours {
  return {
    ligne: cours.ligne,
    langage: cours.langage,
    introduction: cours.introduction,
    ...(cours.modules ? { modules: cours.modules } : {}),
    chapitres: cours.chapitres.map((chapitre) => ({
      titre: chapitre.titre,
      ...(chapitre.module !== undefined ? { module: chapitre.module } : {}),
      pages: chapitre.pages.map((page) => ({
        id: page.id,
        titre: page.titre,
        outil: page.outil,
        ...(page.langage ? { langage: page.langage } : {}),
        nombreEtapes: page.etapes.length,
      })),
    })),
  };
}

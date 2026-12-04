import type { Cours } from '../types';
import { chapitreChaines, chapitreConsole, chapitreProgrammes, chapitreVariables } from './bases';
import { chapitreBoucles, chapitreConditions, chapitreFonctions } from './logique';
import { chapitresDonnees } from './donnees';
import { chapitresApprofondir } from './approfondir';

export const coursPython: Cours = {
  ligne: 'python',
  langage: 'python',
  introduction:
    "Ce parcours part de zéro. Chaque page vous fait écrire du vrai code, vérifié automatiquement. Suivez les pages dans l'ordre : votre progression est enregistrée dans ce navigateur.",
  chapitres: [chapitreConsole, chapitreChaines, chapitreVariables, chapitreProgrammes, chapitreConditions, chapitreBoucles, chapitreFonctions,
    ...chapitresDonnees, ...chapitresApprofondir],
};

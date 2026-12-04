import { useEffect, useState } from 'react';
import type { EtatMoteur } from '../composants/Commun';
import { isolationActive } from '../runtimes/moteurs';
import { DELAI_EXECUTION_MS, type Chargement, type MoteurConsole } from '../runtimes/types';
import type { ResultatCapture } from './types';

/**
 * Au-delà, on considère que le programme testé tourne en rond.
 * Le délai part du début de l'exécution : la compilation C n'est pas comptée.
 */
const DELAI_TEST_MS = DELAI_EXECUTION_MS;

/** Borne de la compilation (C, C++) : au-delà, elle est abandonnée. */
const DELAI_COMPILATION_MS = 30000;

/**
 * Lance un programme sans l'afficher. Les saisies prévues sont envoyées une à une
 * et recopiées dans la sortie, comme dans la console.
 */
export async function executerEnCoulisse(moteur: MoteurConsole, code: string, entrees: string[] = []): Promise<ResultatCapture> {
  let sortie = '';
  let erreur = '';
  let tropLong = false;
  let saisiesEpuisees = false;
  let compilationTropLongue = false;
  const file = entrees.slice();
  // Le chargement du moteur n'entre dans aucun délai.
  await moteur.charger();
  let minuterie = setTimeout(() => {
    compilationTropLongue = true;
    moteur.arreter();
  }, DELAI_COMPILATION_MS);
  try {
    const issue = await moteur.executer(code, {
      sortie: (t) => {
        sortie += t;
      },
      erreur: (t) => {
        erreur += t;
      },
      demandeSaisie: () => {
        const ligne = file.shift();
        if (ligne === undefined) {
          saisiesEpuisees = true;
          moteur.arreter();
          return;
        }
        sortie += `${ligne}\n`;
        moteur.envoyerSaisie(ligne);
      },
      debutExecution: () => {
        // Le programme a démarré : le chronomètre de la boucle infinie part de maintenant.
        compilationTropLongue = false;
        clearTimeout(minuterie);
        minuterie = setTimeout(() => {
          tropLong = true;
          moteur.arreter();
        }, DELAI_TEST_MS);
      },
    });
    if (compilationTropLongue) {
      return {
        sortie,
        erreur: `${erreur}erreur : la compilation a duré plus de ${DELAI_COMPILATION_MS / 1000} secondes. Elle a été abandonnée.\n`,
        issue: { statut: 'erreur-compilation' },
        tropLong: false,
        saisiesEpuisees: false,
      };
    }
    return { sortie, erreur, issue, tropLong, saisiesEpuisees };
  } finally {
    clearTimeout(minuterie);
  }
}

/** Charge un moteur d'exécution et suit sa progression. */
export function useChargement(charger: (surProgression: (c: Chargement) => void) => Promise<void>, cle: string): EtatMoteur {
  const [etat, setEtat] = useState<EtatMoteur>({ type: 'chargement', chargement: { etape: 'Préparation…', progression: null } });
  useEffect(() => {
    let actif = true;
    if (!isolationActive()) {
      setEtat({ type: 'erreur', message: "Votre navigateur bloque une fonction nécessaire à l'exécution du code. Rechargez la page ; si le problème persiste, ouvrez le site dans une fenêtre normale (pas en navigation privée) avec un navigateur récent." });
      return;
    }
    charger((chargement) => actif && setEtat({ type: 'chargement', chargement }))
      .then(() => actif && setEtat({ type: 'pret' }))
      .catch((e: Error) => actif && setEtat({ type: 'erreur', message: `Chargement impossible : ${e.message}` }));
    return () => {
      actif = false;
    };
    // `charger` change à chaque rendu ; seul le moteur (cle) compte.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cle]);
  return etat;
}

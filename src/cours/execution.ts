import { useEffect, useState } from 'react';
import type { EtatMoteur } from '../composants/Commun';
import { isolationActive } from '../runtimes/moteurs';
import type { Chargement, MoteurConsole } from '../runtimes/types';
import type { ResultatCapture } from './types';

/** Au-delà, on considère que le programme testé tourne en rond. */
const DELAI_TEST_MS = 6000;

/**
 * Lance un programme sans l'afficher. Les saisies prévues sont envoyées une à une
 * et recopiées dans la sortie, comme dans la console.
 */
export async function executerEnCoulisse(moteur: MoteurConsole, code: string, entrees: string[] = []): Promise<ResultatCapture> {
  let sortie = '';
  let erreur = '';
  let tropLong = false;
  let saisiesEpuisees = false;
  const file = entrees.slice();
  const minuterie = setTimeout(() => {
    tropLong = true;
    moteur.arreter();
  }, DELAI_TEST_MS);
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
    });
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

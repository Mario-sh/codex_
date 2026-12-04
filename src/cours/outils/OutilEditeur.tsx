import { useRef, useState } from 'react';
import { IndicateurMoteur, type EtatMoteur } from '../../composants/Commun';
import { Console, useConsole } from '../../composants/Console';
import { BoutonsHistorique, EditeurCode, useHistorique } from '../../composants/EditeurCode';
import { moteurConsole } from '../../runtimes/moteurs';
import type { LangageConsole } from '../../runtimes/types';
import { messageFin, type DonneesExecution } from './commun';

const FICHIER: Record<LangageConsole, string> = { python: 'main.py', c: 'main.c', cpp: 'main.cpp' };
const MOTEUR: Record<LangageConsole, string> = { python: 'Python', c: 'Compilateur C', cpp: 'Compilateur C++' };

interface Props {
  langage: LangageConsole;
  etat: EtatMoteur;
  code: string;
  surChangement: (code: string) => void;
  verrou: boolean;
  surExecution: (d: DonneesExecution) => Promise<void>;
}

/** Éditeur en haut, console en bas : on écrit un programme entier puis on l'exécute. */
export function OutilEditeur({ langage, etat, code, surChangement, verrou, surExecution }: Props) {
  const moteur = moteurConsole(langage);
  const { segments, ajouter, effacer } = useConsole();
  const [enCours, setEnCours] = useState(false);
  const [attente, setAttente] = useState(false);
  const execution = useRef<{ sortie: string; entrees: string[] }>({ sortie: '', entrees: [] });
  const historique = useHistorique();

  async function executer() {
    if (enCours || verrou || etat.type !== 'pret') return;
    effacer();
    setEnCours(true);
    execution.current = { sortie: '', entrees: [] };
    let erreur = '';
    if (langage !== 'python') ajouter('systeme', 'Compilation…\n');
    const issue = await moteur
      .executer(code, {
        sortie: (t) => {
          execution.current.sortie += t;
          ajouter('sortie', t);
        },
        erreur: (t) => {
          erreur += t;
          ajouter('erreur', t);
        },
        demandeSaisie: () => setAttente(true),
      })
      // Le moteur n'a pas pu (re)démarrer : son message dit quoi faire.
      .catch((e: unknown) => (e instanceof Error ? e : new Error(String(e))));
    setEnCours(false);
    setAttente(false);
    if (issue instanceof Error) {
      ajouter('erreur', `${issue.message}\n`);
      return;
    }
    const fin = messageFin(issue);
    if (fin) ajouter(issue.statut === 'erreur' ? 'erreur' : 'systeme', `${fin}\n`);
    await surExecution({ code, sortie: execution.current.sortie, erreur, issue, entrees: execution.current.entrees });
  }

  function envoyerSaisie(ligne: string) {
    execution.current.sortie += `${ligne}\n`;
    execution.current.entrees.push(ligne);
    ajouter('saisie', `${ligne}\n`);
    setAttente(false);
    moteur.envoyerSaisie(ligne);
  }

  return (
    <div className="outil outil--editeur">
      <div className="outil__barre">
        <button type="button" className="bouton bouton--executer" onClick={executer} disabled={enCours || verrou || etat.type !== 'pret'}>
          <svg viewBox="0 0 12 12" aria-hidden="true">
            <path d="M3 1.5v9l7-4.5z" fill="currentColor" />
          </svg>
          Exécuter
        </button>
        {enCours && (
          <button type="button" className="bouton bouton--petit bouton--danger" onClick={() => moteur.arreter()}>
            Arrêter
          </button>
        )}
        <BoutonsHistorique historique={historique} />
        <span className="outil__fichier">{FICHIER[langage]}</span>
        <div className="outil__droite">
          <IndicateurMoteur etat={etat} nom={MOTEUR[langage]} />
        </div>
      </div>
      <div className="outil__editeur">
        <EditeurCode valeur={code} langage={langage} etiquette={`Fichier ${FICHIER[langage]}`} surChangement={surChangement} surExecuter={executer} collageInterdit historique={historique} />
      </div>
      <Console segments={segments} attenteSaisie={attente} surSaisie={envoyerSaisie} vide="Ce que votre programme affiche apparaîtra ici." />
    </div>
  );
}

import { useState } from 'react';
import { IndicateurMoteur, type EtatMoteur } from '../../composants/Commun';
import { Console, useConsole } from '../../composants/Console';
import { moteurPython } from '../../runtimes/moteurs';
import type { DonneesExecution } from './commun';

interface Props {
  etat: EtatMoteur;
  verrou: boolean;
  surExecution: (d: DonneesExecution) => Promise<void>;
}

/** La console interactive Python (>>>) : chaque ligne tapée est exécutée aussitôt. */
export function OutilConsole({ etat, verrou, surExecution }: Props) {
  const moteur = moteurPython();
  const { segments, ajouter, effacer } = useConsole();
  const [bloc, setBloc] = useState<string[]>([]);
  const [enCours, setEnCours] = useState(false);
  const [attente, setAttente] = useState(false);

  async function soumettre(ligne: string) {
    if (attente) {
      ajouter('saisie', `${ligne}\n`);
      setAttente(false);
      moteur.envoyerSaisie(ligne);
      return;
    }
    if (enCours || verrou || etat.type !== 'pret') return;
    ajouter('saisie', `${bloc.length ? '... ' : '>>> '}${ligne}\n`);
    const source = [...bloc, ligne].join('\n');
    if (bloc.length === 0 && ligne.trim() === '') return;
    let sortie = '';
    let erreur = '';
    setEnCours(true);
    const issue = await moteur
      .executerConsole(source, {
        sortie: (t) => {
          sortie += t;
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
    if (issue.statut === 'incomplet') {
      setBloc((b) => [...b, ligne]);
      return;
    }
    setBloc([]);
    if (issue.statut === 'arrete') ajouter('erreur', 'KeyboardInterrupt\n');
    await surExecution({ code: source, sortie, erreur, issue, entrees: [] });
  }

  const invite = attente ? '' : enCours || etat.type !== 'pret' ? null : bloc.length ? '... ' : '>>> ';

  return (
    <div className="outil">
      <div className="outil__barre">
        <span className="outil__titre">Console Python</span>
        <div className="outil__droite">
          <IndicateurMoteur etat={etat} nom="Python" />
          {enCours ? (
            <button type="button" className="bouton bouton--petit bouton--danger" onClick={() => moteur.arreter()}>
              Arrêter
            </button>
          ) : (
            <button
              type="button"
              className="bouton bouton--petit bouton--fantome"
              onClick={() => {
                effacer();
                setBloc([]);
              }}
            >
              Effacer
            </button>
          )}
        </div>
      </div>
      <Console segments={segments} attenteSaisie={attente} surSaisie={soumettre} invite={invite} collageInterdit />
    </div>
  );
}

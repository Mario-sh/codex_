import { useCallback, useEffect, useState } from 'react';
import { BoutonConfirme, couleurDe, IndicateurMoteur, Pastille, type EtatMoteur } from '../composants/Commun';
import { Console, useConsole } from '../composants/Console';
import { BoutonsHistorique, EditeurCode, useHistorique } from '../composants/EditeurCode';
import { EXEMPLE_C, EXEMPLE_CPP, EXEMPLE_PYTHON } from '../content/exemples';
import { ligneDuLangage } from '../content/parcours';
import { liens } from '../routeur';
import { isolationActive, moteurConsole } from '../runtimes/moteurs';
import type { IssueExecution, LangageConsole } from '../runtimes/types';
import { useEtatMemorise } from '../stockage';

const INFOS: Record<LangageConsole, { nom: string; fichier: string; exemple: string; moteur: string }> = {
  python: { nom: 'Python', fichier: 'main.py', exemple: EXEMPLE_PYTHON, moteur: 'Python' },
  c: { nom: 'C', fichier: 'main.c', exemple: EXEMPLE_C, moteur: 'Compilateur C' },
  cpp: { nom: 'C++', fichier: 'main.cpp', exemple: EXEMPLE_CPP, moteur: 'Compilateur C++' },
};

function messageFin(issue: IssueExecution): string {
  switch (issue.statut) {
    case 'termine':
      return issue.codeSortie === 0 ? 'Programme terminé.' : `Programme terminé avec le code de sortie ${issue.codeSortie}.`;
    case 'erreur':
      return "Le programme s'est arrêté sur une erreur.";
    case 'erreur-compilation':
      return 'La compilation a échoué : corrigez les erreurs ci-dessus, puis relancez.';
    case 'arrete':
      return 'Programme arrêté.';
  }
}

export function EditeurLibreConsole({ langage }: { langage: LangageConsole }) {
  const infos = INFOS[langage];
  const historique = useHistorique();
  const ligne = ligneDuLangage(langage);
  const moteur = moteurConsole(langage);
  const [code, setCode] = useEtatMemorise(`bac-a-sable/${langage}`, infos.exemple);
  const [etat, setEtat] = useState<EtatMoteur>({ type: 'chargement', chargement: { etape: 'Préparation…', progression: null } });
  const [enCours, setEnCours] = useState(false);
  const [attenteSaisie, setAttenteSaisie] = useState(false);
  const { segments, ajouter, effacer } = useConsole();

  useEffect(() => {
    let actif = true;
    if (!isolationActive()) {
      setEtat({
        type: 'erreur',
        message: "Votre navigateur bloque une fonction nécessaire à l'exécution du code. Rechargez la page ; si le problème persiste, ouvrez le site dans une fenêtre normale (pas en navigation privée) avec un navigateur récent.",
      });
      return;
    }
    setEtat({ type: 'chargement', chargement: { etape: 'Préparation…', progression: null } });
    moteur
      .charger((chargement) => actif && setEtat({ type: 'chargement', chargement }))
      .then(() => actif && setEtat({ type: 'pret' }))
      .catch((e: Error) => actif && setEtat({ type: 'erreur', message: `Chargement impossible : ${e.message}` }));
    return () => {
      actif = false;
    };
  }, [moteur]);

  const executer = useCallback(async () => {
    if (enCours || etat.type !== 'pret') return;
    effacer();
    setEnCours(true);
    if (langage !== 'python') ajouter('systeme', 'Compilation…\n');
    try {
      const issue = await moteur.executer(code, {
        sortie: (texte) => ajouter('sortie', texte),
        erreur: (texte) => ajouter('erreur', texte),
        demandeSaisie: () => setAttenteSaisie(true),
      });
      if (issue.statut === 'erreur' && issue.message) ajouter('erreur', `\n${issue.message}\n`);
      ajouter('systeme', messageFin(issue));
    } catch (e) {
      ajouter('erreur', `${e instanceof Error ? e.message : e}\n`);
    } finally {
      setEnCours(false);
      setAttenteSaisie(false);
    }
  }, [enCours, etat.type, effacer, langage, ajouter, moteur, code]);

  function envoyerSaisie(ligneSaisie: string) {
    ajouter('saisie', `${ligneSaisie}\n`);
    setAttenteSaisie(false);
    moteur.envoyerSaisie(ligneSaisie);
  }

  return (
    <main className="atelier" style={couleurDe(ligne)}>
      <div className="barre">
        <Pastille ligne={ligne} />
        <h1>Éditeur libre</h1>
        {ligne.editeursLibres.length > 1 && (
          <nav className="bascule" aria-label="Langage">
            {ligne.editeursLibres.map((b) => (
              <a key={b.langage} href={liens.editeur(b.langage)} aria-current={b.langage === langage ? 'page' : undefined}>
                {b.libelle}
              </a>
            ))}
          </nav>
        )}
        <div className="barre__droite">
          <IndicateurMoteur etat={etat} nom={infos.moteur} />
          {enCours ? (
            <button type="button" className="bouton bouton--secondaire" onClick={() => moteur.arreter()}>
              Arrêter
            </button>
          ) : (
            <BoutonConfirme
              libelle="Rétablir l'exemple"
              confirmation="Effacer mon code ?"
              surConfirmer={() => setCode(infos.exemple)}
            />
          )}
          <button
            type="button"
            className="bouton bouton--ligne"
            onClick={executer}
            disabled={enCours || etat.type !== 'pret'}
          >
            Exécuter <kbd>Ctrl+Entrée</kbd>
          </button>
        </div>
      </div>

      <div className="atelier__corps">
        <section className="panneau" aria-label="Éditeur">
          <div className="panneau__titre">
            {infos.fichier}
            <BoutonsHistorique historique={historique} />
          </div>
          <EditeurCode
            valeur={code}
            langage={langage}
            etiquette={`Code ${infos.nom}`}
            surChangement={setCode}
            surExecuter={executer}
            historique={historique}
          />
        </section>
        <section className="panneau" aria-label="Console">
          <div className="panneau__titre">
            Console
            <button type="button" className="bouton bouton--discret" onClick={effacer} disabled={enCours}>
              Effacer
            </button>
          </div>
          <Console
            segments={segments}
            attenteSaisie={attenteSaisie}
            surSaisie={envoyerSaisie}
            vide="Ce que votre programme affiche apparaîtra ici. Quand il vous pose une question, répondez directement dans la console."
          />
        </section>
      </div>
    </main>
  );
}

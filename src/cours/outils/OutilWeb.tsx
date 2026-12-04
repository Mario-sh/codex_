import { useEffect, useRef, useState } from 'react';
import { IndicateurMoteur, type EtatMoteur } from '../../composants/Commun';
import { BoutonsHistorique, EditeurCode, useHistorique, type LangageEditeur } from '../../composants/EditeurCode';
import { NavigateurPhp } from '../../composants/NavigateurPhp';
import { PanneauBases } from '../../composants/PanneauBases';
import { moteurPhp } from '../../runtimes/moteurs';
import type { Fichiers, ReponseHttp } from '../../runtimes/php/moteur-php';
import type { DonneesExecution } from './commun';

function langageDuFichier(nom: string): LangageEditeur {
  if (/\.(php|html?)$/i.test(nom)) return 'php';
  if (/\.css$/i.test(nom)) return 'css';
  if (/\.(js|json)$/i.test(nom)) return 'javascript';
  return 'texte';
}

export function trierFichiers(fichiers: Fichiers): string[] {
  return Object.keys(fichiers).sort((a, b) => (a === 'index.php' ? -1 : b === 'index.php' ? 1 : a.localeCompare(b)));
}

interface Props {
  etat: EtatMoteur;
  fichiers: Fichiers;
  surChangement: (fichiers: Fichiers) => void;
  verrou: boolean;
  surExecution: (d: DonneesExecution) => Promise<void>;
}

/** Les fichiers du site en haut, le navigateur simulé (ou la base de données) en bas. */
export function OutilWeb({ etat, fichiers, surChangement, verrou, surExecution }: Props) {
  const annulation = useHistorique();
  const moteur = moteurPhp();
  const noms = trierFichiers(fichiers);
  const [choisi, setChoisi] = useState(noms[0] ?? 'index.php');
  const actif = fichiers[choisi] !== undefined ? choisi : (noms[0] ?? 'index.php');
  const [vue, setVue] = useState<'navigateur' | 'bdd'>('navigateur');
  const [url, setUrl] = useState('/index.php');
  const [historique, setHistorique] = useState<string[]>([]);
  const [reponse, setReponse] = useState<ReponseHttp | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [versionBases, setVersionBases] = useState(0);
  const courant = useRef({ fichiers, url });
  courant.current = { fichiers, url };

  useEffect(() => {
    moteur.surChangementBases = () => setVersionBases((v) => v + 1);
    return () => {
      moteur.surChangementBases = undefined;
    };
  }, [moteur]);

  async function naviguer(methode: 'GET' | 'POST', cible: string, corps?: string, garderHistorique = true) {
    if (enCours || etat.type !== 'pret') return;
    setEnCours(true);
    setVue('navigateur');
    const precedente = courant.current.url;
    const f = courant.current.fichiers;
    try {
      const r = await moteur.requete(f, methode, cible, corps, { visible: true });
      if (r.statut === 0) return;
      if (garderHistorique && r.url !== precedente) setHistorique((h) => [...h, precedente]);
      setUrl(r.url);
      setReponse(r);
      await surExecution({
        code: f['index.php'] ?? f[trierFichiers(f)[0]] ?? '',
        fichiers: f,
        sortie: r.corps,
        erreur: r.erreurs,
        // Script coupé après le délai maximal : comme un programme arrêté (voir sansErreurPhp).
        issue: r.tropLong ? { statut: 'arrete' } : { statut: 'termine', codeSortie: 0 },
        entrees: [],
        url: r.url,
      });
    } catch (e) {
      // PHP n'a pas pu (re)démarrer : le message s'affiche sous la page.
      setReponse({ statut: 500, typeContenu: 'text/html', corps: '', erreurs: e instanceof Error ? e.message : String(e), url: cible });
    } finally {
      setEnCours(false);
    }
  }

  function executer() {
    const chemin = url.split('?')[0].replace(/^\/+/, '');
    naviguer('GET', fichiers[chemin] !== undefined ? url : '/index.php', undefined, false);
  }

  function reculer() {
    const precedente = historique[historique.length - 1];
    if (!precedente) return;
    setHistorique((h) => h.slice(0, -1));
    naviguer('GET', precedente, undefined, false);
  }

  return (
    <div className="outil outil--web">
      <div className="outil__barre">
        <button type="button" className="bouton bouton--executer" onClick={executer} disabled={enCours || verrou || etat.type !== 'pret'}>
          <svg viewBox="0 0 12 12" aria-hidden="true">
            <path d="M3 1.5v9l7-4.5z" fill="currentColor" />
          </svg>
          Exécuter
        </button>
        {enCours && (
          <button
            type="button"
            className="bouton bouton--petit bouton--danger"
            onClick={() => {
              moteur.redemarrer();
              void moteur.charger();
            }}
          >
            Arrêter
          </button>
        )}
        <BoutonsHistorique historique={annulation} />
        <div className="outil__onglets" role="tablist" aria-label="Fichiers">
          {noms.map((nom) => (
            <button key={nom} type="button" role="tab" aria-selected={nom === actif} onClick={() => setChoisi(nom)}>
              {nom}
            </button>
          ))}
        </div>
        <div className="outil__droite">
          <IndicateurMoteur etat={etat} nom="PHP 8.4" />
        </div>
      </div>
      <div className="outil__editeur">
        <EditeurCode
          key={actif}
          valeur={fichiers[actif] ?? ''}
          langage={langageDuFichier(actif)}
          etiquette={`Fichier ${actif}`}
          surChangement={(contenu) => surChangement({ ...courant.current.fichiers, [actif]: contenu })}
          surExecuter={executer}
          collageInterdit
          historique={annulation}
        />
      </div>
      <div className="outil__bas">
        <div className="outil__vues" role="tablist" aria-label="Affichage">
          <button type="button" role="tab" aria-selected={vue === 'navigateur'} onClick={() => setVue('navigateur')}>
            Navigateur
          </button>
          <button type="button" role="tab" aria-selected={vue === 'bdd'} onClick={() => setVue('bdd')}>
            Base de données
          </button>
        </div>
        {vue === 'navigateur' ? (
          <NavigateurPhp
            reponse={reponse}
            url={url}
            chargement={enCours || etat.type === 'chargement'}
            fichiers={fichiers}
            peutReculer={historique.length > 0}
            surNaviguer={(methode, cible, corps) => naviguer(methode, cible, corps)}
            surReculer={reculer}
            surRecharger={() => naviguer('GET', url, undefined, false)}
          />
        ) : (
          <PanneauBases moteur={moteur} version={versionBases} pret={etat.type === 'pret'} />
        )}
      </div>
    </div>
  );
}

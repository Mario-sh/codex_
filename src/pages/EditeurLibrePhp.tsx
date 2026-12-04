import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { BoutonConfirme, couleurDe, IndicateurMoteur, Pastille, type EtatMoteur } from '../composants/Commun';
import { BoutonsHistorique, EditeurCode, useHistorique, type LangageEditeur } from '../composants/EditeurCode';
import { NavigateurPhp } from '../composants/NavigateurPhp';
import { PanneauBases } from '../composants/PanneauBases';
import { EXEMPLE_PHP } from '../content/exemples';
import { trouverLigne } from '../content/parcours';
import { moteurPhp } from '../runtimes/moteurs';
import type { Fichiers, ReponseHttp } from '../runtimes/php/moteur-php';
import { useEtatMemorise } from '../stockage';

const NOM_VALIDE = /^[A-Za-z0-9_-]+(\/[A-Za-z0-9_-]+)*\.(php|html|css|js|json|txt)$/;

function langageDuFichier(nom: string): LangageEditeur {
  if (/\.(php|html?)$/i.test(nom)) return 'php';
  if (/\.css$/i.test(nom)) return 'css';
  if (/\.(js|json)$/i.test(nom)) return 'javascript';
  return 'texte';
}

function trierFichiers(fichiers: Fichiers): string[] {
  return Object.keys(fichiers).sort((a, b) => (a === 'index.php' ? -1 : b === 'index.php' ? 1 : a.localeCompare(b)));
}

export function EditeurLibrePhp() {
  const ligne = trouverLigne('php')!;
  const annulation = useHistorique();
  const moteur = moteurPhp();
  const [fichiers, setFichiers] = useEtatMemorise<Fichiers>('bac-a-sable/php/fichiers', EXEMPLE_PHP);
  const [actif, setActif] = useState(() => trierFichiers(fichiers)[0] ?? 'index.php');
  const [etat, setEtat] = useState<EtatMoteur>({ type: 'chargement', chargement: { etape: 'Préparation…', progression: null } });
  const [onglet, setOnglet] = useState<'navigateur' | 'bdd'>('navigateur');
  const [url, setUrl] = useState('/index.php');
  const [historique, setHistorique] = useState<string[]>([]);
  const [reponse, setReponse] = useState<ReponseHttp | null>(null);
  const [requeteEnCours, setRequeteEnCours] = useState(false);
  const [versionBases, setVersionBases] = useState(0);
  const [nouveauFichier, setNouveauFichier] = useState<string | null>(null);
  const [erreurNom, setErreurNom] = useState<string | null>(null);
  const [aSupprimer, setASupprimer] = useState<string | null>(null);

  const etatCourant = useRef({ fichiers, url });
  etatCourant.current = { fichiers, url };

  const chargerMoteur = useCallback(() => {
    let actifEffet = true;
    setEtat({ type: 'chargement', chargement: { etape: 'Démarrage de PHP…', progression: null } });
    moteur
      .charger((chargement) => actifEffet && setEtat({ type: 'chargement', chargement }))
      .then(() => actifEffet && setEtat({ type: 'pret' }))
      .catch((e: Error) => actifEffet && setEtat({ type: 'erreur', message: `Chargement impossible : ${e.message}` }));
    return () => {
      actifEffet = false;
    };
  }, [moteur]);

  useEffect(() => {
    moteur.surChangementBases = () => setVersionBases((v) => v + 1);
    const annuler = chargerMoteur();
    return () => {
      annuler();
      moteur.surChangementBases = undefined;
    };
  }, [moteur, chargerMoteur]);

  const naviguer = useCallback(
    async (methode: 'GET' | 'POST', cible: string, corps?: string, garderHistorique = true) => {
      setRequeteEnCours(true);
      setOnglet('navigateur');
      const precedente = etatCourant.current.url;
      try {
        // Un script trop long (boucle infinie) est coupé : la réponse 500 l'explique dans « Messages de PHP ».
        const r = await moteur.requete(etatCourant.current.fichiers, methode, cible, corps, { visible: true });
        if (r.statut === 0) return; // script arrêté par l'élève
        if (garderHistorique && r.url !== precedente) setHistorique((h) => [...h, precedente]);
        setUrl(r.url);
        setReponse(r);
      } catch (e) {
        // PHP n'a pas pu (re)démarrer : le message s'affiche sous la page.
        setReponse({ statut: 500, typeContenu: 'text/html', corps: '', erreurs: e instanceof Error ? e.message : String(e), url: cible });
      } finally {
        setRequeteEnCours(false);
      }
    },
    [moteur],
  );

  const executer = useCallback(() => {
    if (etat.type !== 'pret' || requeteEnCours) return;
    const { fichiers: f, url: u } = etatCourant.current;
    const chemin = u.split('?')[0].replace(/^\/+/, '');
    naviguer('GET', f[chemin] !== undefined ? u : '/index.php', undefined, false);
  }, [etat.type, requeteEnCours, naviguer]);

  // Première exécution automatique : l'aperçu n'est jamais vide.
  const premiereFois = useRef(true);
  useEffect(() => {
    if (etat.type === 'pret' && premiereFois.current) {
      premiereFois.current = false;
      executer();
    }
  }, [etat.type, executer]);

  function arreter() {
    moteur.redemarrer();
    chargerMoteur();
  }

  function reculer() {
    const precedente = historique[historique.length - 1];
    if (!precedente) return;
    setHistorique((h) => h.slice(0, -1));
    naviguer('GET', precedente, undefined, false);
  }

  function modifierFichier(contenu: string) {
    setFichiers((f) => ({ ...f, [actif]: contenu }));
  }

  function creerFichier(e: FormEvent) {
    e.preventDefault();
    const nom = (nouveauFichier ?? '').trim();
    if (!NOM_VALIDE.test(nom)) {
      setErreurNom('Exemple : contact.php, style.css');
      return;
    }
    if (fichiers[nom] !== undefined) {
      setErreurNom('Ce fichier existe déjà');
      return;
    }
    setFichiers((f) => ({ ...f, [nom]: nom.endsWith('.php') ? '<?php\n\n' : '' }));
    setActif(nom);
    setNouveauFichier(null);
    setErreurNom(null);
  }

  function supprimerFichier(nom: string) {
    const restants = { ...fichiers };
    delete restants[nom];
    setFichiers(restants);
    setASupprimer(null);
    if (actif === nom) setActif(trierFichiers(restants)[0] ?? 'index.php');
  }

  const noms = trierFichiers(fichiers);
  const contenuActif = fichiers[actif] ?? '';

  return (
    <main className="atelier" style={couleurDe(ligne)}>
      <div className="barre">
        <Pastille ligne={ligne} />
        <h1>Éditeur libre</h1>
        <div className="barre__droite">
          <IndicateurMoteur etat={etat} nom="PHP 8.4" />
          {requeteEnCours ? (
            <button type="button" className="bouton bouton--secondaire" onClick={arreter}>
              Arrêter
            </button>
          ) : (
            <BoutonConfirme
              libelle="Rétablir l'exemple"
              confirmation="Effacer mes fichiers ?"
              surConfirmer={() => {
                setFichiers(EXEMPLE_PHP);
                setActif('index.php');
              }}
            />
          )}
          <button type="button" className="bouton bouton--ligne" onClick={executer} disabled={etat.type !== 'pret' || requeteEnCours}>
            Exécuter <kbd>Ctrl+Entrée</kbd>
          </button>
        </div>
      </div>

      <div className="atelier__corps">
        <section className="panneau" aria-label="Fichiers du projet">
          <div className="onglets" role="tablist" aria-label="Fichiers">
            {noms.map((nom) => (
              <div key={nom} className="onglet" data-actif={nom === actif}>
                {aSupprimer === nom ? (
                  <span className="onglet__confirmer">
                    Supprimer {nom} ?
                    <button type="button" onClick={() => supprimerFichier(nom)}>
                      Supprimer
                    </button>
                    <button type="button" onClick={() => setASupprimer(null)}>
                      Garder
                    </button>
                  </span>
                ) : (
                  <>
                    <button type="button" role="tab" aria-selected={nom === actif} onClick={() => setActif(nom)}>
                      {nom}
                    </button>
                    {nom !== 'index.php' && (
                      <button
                        type="button"
                        className="onglet__fermer"
                        aria-label={`Supprimer ${nom}`}
                        onClick={() => (fichiers[nom].trim() ? setASupprimer(nom) : supprimerFichier(nom))}
                      >
                        ×
                      </button>
                    )}
                  </>
                )}
              </div>
            ))}
            {nouveauFichier === null ? (
              <button type="button" className="bouton bouton--discret" onClick={() => setNouveauFichier('')}>
                Nouveau fichier
              </button>
            ) : (
              <form className="nouveau-fichier" onSubmit={creerFichier}>
                <input
                  autoFocus
                  value={nouveauFichier}
                  onChange={(e) => {
                    setNouveauFichier(e.target.value);
                    setErreurNom(null);
                  }}
                  onKeyDown={(e) => e.key === 'Escape' && setNouveauFichier(null)}
                  placeholder="contact.php"
                  aria-label="Nom du nouveau fichier"
                  aria-invalid={erreurNom !== null}
                />
                <button type="submit" className="bouton bouton--discret">
                  Créer
                </button>
                {erreurNom && <span className="erreur-champ">{erreurNom}</span>}
              </form>
            )}
            <BoutonsHistorique historique={annulation} />
          </div>
          <EditeurCode
            key={actif}
            valeur={contenuActif}
            langage={langageDuFichier(actif)}
            etiquette={`Fichier ${actif}`}
            surChangement={modifierFichier}
            surExecuter={executer}
            historique={annulation}
          />
        </section>

        <section className="panneau" aria-label="Résultat">
          <div className="onglets" role="tablist" aria-label="Vue">
            <div className="onglet" data-actif={onglet === 'navigateur'}>
              <button type="button" role="tab" aria-selected={onglet === 'navigateur'} onClick={() => setOnglet('navigateur')}>
                Navigateur
              </button>
            </div>
            <div className="onglet" data-actif={onglet === 'bdd'}>
              <button type="button" role="tab" aria-selected={onglet === 'bdd'} onClick={() => setOnglet('bdd')}>
                Base de données
              </button>
            </div>
          </div>
          {onglet === 'navigateur' ? (
            <NavigateurPhp
              reponse={reponse}
              url={url}
              chargement={requeteEnCours || etat.type === 'chargement'}
              fichiers={fichiers}
              peutReculer={historique.length > 0}
              surNaviguer={(methode, cible, corps) => naviguer(methode, cible, corps)}
              surReculer={reculer}
              surRecharger={() => naviguer('GET', url, undefined, false)}
            />
          ) : (
            <PanneauBases moteur={moteur} version={versionBases} pret={etat.type === 'pret'} />
          )}
        </section>
      </div>
    </main>
  );
}

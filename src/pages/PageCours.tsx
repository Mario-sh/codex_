import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { BoutonConfirme, Logo } from '../composants/Commun';
import { Puzzle } from '../composants/Puzzle';
import { CodeColore, Texte } from '../composants/Texte';
import { executerEnCoulisse, useChargement } from '../cours/execution';
import type { PageLocalisee } from '../cours/index';
import { OutilConsole } from '../cours/outils/OutilConsole';
import { OutilEditeur } from '../cours/outils/OutilEditeur';
import { OutilWeb } from '../cours/outils/OutilWeb';
import type { DonneesExecution } from '../cours/outils/commun';
import { etatDePage, memoriserDernierePage, recommencerPage, useProgression, validerEtape } from '../cours/progression';
import type { ContexteVerification, Etape, PageCours as Page, Qcm } from '../cours/types';
import { liens } from '../routeur';
import { moteurConsole, moteurPhp } from '../runtimes/moteurs';
import type { Fichiers } from '../runtimes/php/moteur-php';
import { useEtatMemorise } from '../stockage';

function codeInitial(page: Page, faites: number): string {
  for (let i = Math.min(faites, page.etapes.length - 1); i >= 0; i--) {
    const depart = page.etapes[i].codeDepart;
    if (depart !== undefined) return depart;
  }
  return '';
}

function fichiersInitiaux(page: Page, faites: number): Fichiers {
  for (let i = Math.min(faites, page.etapes.length - 1); i >= 0; i--) {
    const depart = page.etapes[i].fichiersDepart;
    if (depart) return depart;
  }
  return { 'index.php': '<?php\n\n' };
}

function QuestionQcm({ qcm, resolue, surReussite }: { qcm: Qcm; resolue: boolean; surReussite: () => void }) {
  const [choix, setChoix] = useState<number | null>(null);
  const [fausses, setFausses] = useState<number[]>([]);

  function valider(e: FormEvent) {
    e.preventDefault();
    if (choix === null) return;
    if (choix === qcm.bonne) surReussite();
    else setFausses((f) => (f.includes(choix) ? f : [...f, choix]));
  }

  return (
    <form className="qcm" onSubmit={valider}>
      <fieldset disabled={resolue}>
        <legend>
          <Texte source={qcm.question} />
        </legend>
        {qcm.choix.map((c, i) => (
          <label key={i} className="qcm__choix" data-faux={fausses.includes(i)} data-bon={resolue && i === qcm.bonne}>
            <input
              type="radio"
              name="qcm"
              checked={resolue ? i === qcm.bonne : choix === i}
              onChange={() => setChoix(i)}
            />
            <Texte source={c} />
          </label>
        ))}
        {!resolue && (
          <div className="qcm__actions">
            <button type="submit" className="bouton" disabled={choix === null}>
              Valider ma réponse
            </button>
            {fausses.length > 0 && choix !== null && fausses.includes(choix) && (
              <span className="qcm__faux" role="status">
                Ce n'est pas la bonne réponse. Relisez le texte ci-dessus, puis réessayez.
              </span>
            )}
          </div>
        )}
      </fieldset>
      {resolue && qcm.explication && (
        <div className="qcm__explication">
          <Texte source={qcm.explication} />
        </div>
      )}
    </form>
  );
}

function AideEtape({ etape, langage }: { etape: Etape; langage: string }) {
  const indices = etape.indices ?? [];
  const [vus, setVus] = useState(0);
  const [solution, setSolution] = useState<'cachee' | 'puzzle' | 'complete'>('cachee');
  if (indices.length === 0 && !etape.solution) return null;
  const avecPuzzle = etape.puzzle !== false && (etape.solution?.split('\n').filter((l) => l.trim()).length ?? 0) >= 3;

  return (
    <details className="volet">
      <summary>Indices et solution</summary>
      <div className="volet__contenu">
        {indices.length === 0 && <p>Il n'y a pas d'indice pour cette étape. Relisez attentivement la consigne.</p>}
        {indices.slice(0, vus).map((indice, i) => (
          <div key={i} className="indice">
            <span className="indice__numero">Indice {i + 1}</span>
            <Texte source={indice} />
          </div>
        ))}
        {vus < indices.length ? (
          <button type="button" className="bouton bouton--secondaire" onClick={() => setVus((v) => v + 1)}>
            {vus === 0 ? 'Afficher un indice' : `Afficher un autre indice (${indices.length - vus} restant${indices.length - vus > 1 ? 's' : ''})`}
          </button>
        ) : (
          etape.solution &&
          (solution === 'cachee' ? (
            <button type="button" className="bouton bouton--secondaire" onClick={() => setSolution(avecPuzzle ? 'puzzle' : 'complete')}>
              Afficher la solution
            </button>
          ) : solution === 'puzzle' ? (
            <Puzzle solution={etape.solution} langage={langage} surAbandon={() => setSolution('complete')} />
          ) : (
            <pre className="bloc-code">
              <CodeColore code={etape.solution} langage={langage} />
            </pre>
          ))
        )}
      </div>
    </details>
  );
}

export function PageCours({ cours, page, chapitre, precedente, suivante, numero, total }: PageLocalisee) {
  const langage = page.langage ?? cours.langage;
  const progression = useProgression();
  const etatPage = etatDePage(progression, cours.ligne, page.id);
  const n = page.etapes.length;
  const faites = Math.min(etatPage.etapes, n);
  const terminee = faites >= n;
  const etapeCourante: Etape | null = terminee ? null : page.etapes[faites];
  const outil = page.etapes[Math.min(faites, n - 1)].outil ?? page.outil;

  const [code, setCode] = useEtatMemorise(`cours/${cours.ligne}/${page.id}/code`, codeInitial(page, faites));
  const [fichiers, setFichiers] = useEtatMemorise<Fichiers>(`cours/${cours.ligne}/${page.id}/fichiers`, fichiersInitiaux(page, faites));
  const [message, setMessage] = useState<{ texte: string; essai: number } | null>(null);
  const [verification, setVerification] = useState(false);
  const etapesDom = useRef<(HTMLElement | null)[]>([]);
  const premierRendu = useRef(true);

  const etat = useChargement(
    (p) => (langage === 'php' ? moteurPhp().charger(p) : moteurConsole(langage).charger(p)),
    langage,
  );

  useEffect(() => memoriserDernierePage(cours.ligne, page.id), [cours.ligne, page.id]);

  // La nouvelle étape glisse sous les yeux de l'élève.
  useEffect(() => {
    const cible = terminee ? document.getElementById('fin-de-page') : etapesDom.current[faites];
    if (!cible) return;
    const reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (premierRendu.current) {
      premierRendu.current = false;
      if (faites > 0) cible.scrollIntoView({ block: 'start' });
      return;
    }
    cible.scrollIntoView({ behavior: reduit ? 'auto' : 'smooth', block: 'start' });
  }, [faites, terminee]);

  const avancer = useCallback(() => {
    validerEtape(cours.ligne, page.id, n);
    setMessage(null);
    const prochaine = page.etapes[faites + 1];
    if (prochaine?.codeDepart !== undefined) setCode(prochaine.codeDepart);
    if (prochaine?.fichiersDepart) setFichiers(prochaine.fichiersDepart);
  }, [cours.ligne, page, n, faites, setCode, setFichiers]);

  const surExecution = useCallback(
    async (d: DonneesExecution) => {
      const verifier = etapeCourante?.verifier;
      if (!verifier) return;
      setVerification(true);
      const ctx: ContexteVerification = {
        langage,
        code: d.code,
        fichiers: d.fichiers ?? {},
        sortie: d.sortie,
        erreur: d.erreur,
        issue: d.issue,
        entrees: d.entrees,
        url: d.url ?? '',
        executer: (c, entrees) =>
          langage === 'php'
            ? Promise.reject(new Error('executer() est réservé à Python et au C.'))
            : executerEnCoulisse(moteurConsole(langage), c, entrees),
        requete: (methode, url, corps) => moteurPhp().requete(d.fichiers ?? {}, methode, url, corps),
        sql: (base, sql) => moteurPhp().executerSql(base, sql),
      };
      try {
        const verdict = await verifier(ctx);
        if (verdict.ok) avancer();
        else setMessage(verdict.message ? (m) => ({ texte: verdict.message!, essai: (m?.essai ?? 0) + 1 }) : null);
      } catch (e) {
        setMessage({ texte: `La vérification a rencontré un problème : ${e instanceof Error ? e.message : String(e)}`, essai: Date.now() });
      } finally {
        setVerification(false);
      }
    },
    [etapeCourante, langage, avancer],
  );

  function recommencer() {
    recommencerPage(cours.ligne, page.id);
    setCode(codeInitial(page, 0));
    setFichiers(fichiersInitiaux(page, 0));
    setMessage(null);
    document.querySelector('.lecon')?.scrollTo({ top: 0 });
    window.scrollTo({ top: 0 }); // petits écrans : c'est la page entière qui défile
  }

  const visibles = page.etapes.slice(0, Math.min(faites + 1, n));
  const langageCode = langage === 'cpp' ? 'cpp' : langage;

  return (
    <div className="cours" data-outil={outil}>
      <section className="lecon" aria-label="Leçon">
        <header className="lecon__barre">
          <a className="lecon__logo" href={liens.accueil} aria-label="Accueil">
            <Logo />
          </a>
          <a className="lecon__toc" href={liens.ligne(cours.ligne)}>
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M1 3h2M1 8h2M1 13h2M5 3h10M5 8h10M5 13h10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
            Table des matières
          </a>
          <span className="lecon__position">
            Page {numero} sur {total}
          </span>
        </header>

        <article className="lecon__contenu">
          <p className="lecon__chapitre">{chapitre.titre}</p>
          <h1>{page.titre}</h1>

          {visibles.map((etape, i) => {
            const courante = i === faites;
            return (
              <section
                key={i}
                ref={(el) => {
                  etapesDom.current[i] = el;
                }}
                className="etape"
                data-etat={courante ? 'courante' : 'faite'}
              >
                <Texte source={etape.texte} />
                {etape.qcm && <QuestionQcm qcm={etape.qcm} resolue={!courante} surReussite={avancer} />}
                {courante && !etape.verifier && !etape.qcm && (
                  <button type="button" className="bouton" onClick={avancer}>
                    Continuer
                  </button>
                )}
              </section>
            );
          })}

          {etapeCourante && (
            <div className="lecon__retour" aria-live="polite">
              {verification ? (
                <p className="verification">Vérification de votre code…</p>
              ) : (
                message && (
                  <div key={message.essai} className="bulle" role="status">
                    <Texte source={message.texte} />
                  </div>
                )
              )}
            </div>
          )}

          {etapeCourante ? (
            <div className="volets" key={faites}>
              {etapeCourante.exigences && (
                <details className="volet">
                  <summary>Ce qui est attendu</summary>
                  <div className="volet__contenu">
                    <Texte source={etapeCourante.exigences} />
                  </div>
                </details>
              )}
              <AideEtape etape={etapeCourante} langage={langageCode} />
            </div>
          ) : (
            <div className="fin-de-page" id="fin-de-page">
              <p className="fin-de-page__titre">Bravo, vous avez terminé cette page !</p>
              {suivante ? (
                <a className="bouton bouton--succes" href={liens.cours(cours.ligne, suivante.id)}>
                  Page suivante : {suivante.titre}
                </a>
              ) : (
                <a className="bouton bouton--succes" href={liens.ligne(cours.ligne)}>
                  Revenir à la table des matières
                </a>
              )}
            </div>
          )}

          <nav className="lecon__nav" aria-label="Pages">
            {precedente ? (
              <a className="bouton bouton--secondaire" href={liens.cours(cours.ligne, precedente.id)}>
                Précédent
              </a>
            ) : (
              <span />
            )}
            {faites > 0 && (
              <BoutonConfirme
                libelle="Recommencer la page"
                confirmation="Effacer ma progression sur cette page ?"
                surConfirmer={recommencer}
              />
            )}
            {suivante && !terminee && (
              <a className="bouton bouton--secondaire" href={liens.cours(cours.ligne, suivante.id)}>
                Suivant
              </a>
            )}
          </nav>
        </article>
      </section>

      <section className="outils" aria-label="Espace de code">
        {outil === 'console' ? (
          <OutilConsole etat={etat} verrou={verification} surExecution={surExecution} />
        ) : outil === 'web' ? (
          <OutilWeb etat={etat} fichiers={fichiers} surChangement={setFichiers} verrou={verification} surExecution={surExecution} />
        ) : (
          <OutilEditeur
            langage={langage === 'php' ? 'python' : langage}
            etat={etat}
            code={code}
            surChangement={setCode}
            verrou={verification}
            surExecution={surExecution}
          />
        )}
      </section>
    </div>
  );
}

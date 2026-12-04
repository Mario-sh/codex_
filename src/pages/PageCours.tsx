import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { BoutonConfirme, Logo } from '../composants/Commun';
import { Puzzle } from '../composants/Puzzle';
import { Texte } from '../composants/Texte';
import { executerEnCoulisse, useChargement } from '../cours/execution';
import type { PageLocalisee } from '../cours/index';
import { OutilConsole } from '../cours/outils/OutilConsole';
import { OutilEditeur } from '../cours/outils/OutilEditeur';
import { OutilWeb } from '../cours/outils/OutilWeb';
import type { DonneesExecution } from '../cours/outils/commun';
import { etatDePage, memoriserDernierePage, recommencerPage, useProgression, validerEtape } from '../cours/progression';
import type { ContexteVerification, Etape, PageCours as Page, Qcm } from '../cours/types';
import { liens } from '../routeur';
import { moteurConsole, moteurPhp, moteurPython } from '../runtimes/moteurs';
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

/** Lignes de `solution` absentes de `reference`, dans l'ordre (plus longue sous-suite commune, lignes comparées sans les espaces). */
function lignesNouvelles(solution: string[], reference: string[]): string[] {
  const a = solution.map((l) => l.trim());
  const b = reference.map((l) => l.trim());
  const t: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      t[i][j] = a[i] === b[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
    }
  }
  const nouvelles: string[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length) {
    if (j < b.length && a[i] === b[j]) {
      i++;
      j++;
    } else if (j < b.length && t[i][j + 1] >= t[i + 1][j]) {
      j++;
    } else {
      nouvelles.push(solution[i]);
      i++;
    }
  }
  return nouvelles;
}

/**
 * Ce que le puzzle propose : les lignes que l'élève doit encore écrire, comparées au code qu'il a déjà
 * (code de départ de l'étape, fichiers du projet, ou solution de l'étape précédente).
 * Jamais la solution complète en clair : en dessous de trois lignes, il n'y a que des indices.
 */
export function lignesDuPuzzle(page: Page, index: number): { lignes: string[]; partielle: boolean } {
  const etape = page.etapes[index];
  const solution = (etape.solution ?? '').split('\n').filter((l) => l.trim() !== '');
  const references: string[] = [];
  for (let i = index; i >= 0; i--) {
    const e = page.etapes[i];
    if (i < index && e.solution) references.push(e.solution);
    if (e.codeDepart !== undefined) references.push(e.codeDepart);
    if (e.fichiersDepart) references.push(...Object.values(e.fichiersDepart));
    if (e.codeDepart !== undefined || e.fichiersDepart) break;
  }
  let lignes = solution;
  for (const reference of references) {
    const reste = lignesNouvelles(solution, reference.split('\n'));
    if (reste.length < lignes.length) lignes = reste;
  }
  return { lignes: lignes.length >= 3 ? lignes : [], partielle: lignes.length < solution.length };
}

function AideEtape({ page, index, langage }: { page: Page; index: number; langage: string }) {
  const etape = page.etapes[index];
  const indices = etape.indices ?? [];
  const [vus, setVus] = useState(0);
  const [puzzleVisible, setPuzzleVisible] = useState(false);
  const puzzle = useMemo(() => lignesDuPuzzle(page, index), [page, index]);
  const avecPuzzle = puzzle.lignes.length > 0;
  if (indices.length === 0 && !avecPuzzle) return null;

  return (
    <details className="volet">
      <summary>{avecPuzzle ? 'Indices et solution en désordre' : 'Indices'}</summary>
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
        ) : avecPuzzle ? (
          puzzleVisible ? (
            <Puzzle solution={puzzle.lignes.join('\n')} partielle={puzzle.partielle} langage={langage} />
          ) : (
            <button type="button" className="bouton bouton--secondaire" onClick={() => setPuzzleVisible(true)}>
              Afficher la solution en désordre
            </button>
          )
        ) : (
          indices.length > 0 && <p className="volet__fin">Vous avez vu tous les indices de cette étape.</p>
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

  // Chaque page repart à neuf : la console Python oublie ses variables, le navigateur PHP ses cookies
  // et sa session (les bases MySQL, elles, sont conservées). Comme dans le banc d'essai.
  useEffect(() => {
    if (langage === 'python') void moteurPython().viderConsole();
    if (langage === 'php') moteurPhp().nouvelleSession();
  }, [cours.ligne, page.id, langage]);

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
              <AideEtape key={faites} page={page} index={faites} langage={langageCode} />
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
            {/* Pas de bouton « Suivant » avant la fin de la page : on avance en réussissant les exercices. */}
            {suivante && terminee && (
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

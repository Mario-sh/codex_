import { couleurDe, Pastille } from '../composants/Commun';
import type { Ligne } from '../content/parcours';
import { COURS, toutesLesPages } from '../cours';
import { pageDeReprise, pageOuverte } from '../cours/acces';
import { dernierePage, etatDePage, useProgression } from '../cours/progression';
import { liens } from '../routeur';

/** Table des matières d'un parcours, avec la progression de l'élève. */
export function PageLigne({ ligne }: { ligne: Ligne }) {
  const cours = COURS[ligne.id];
  const progression = useProgression();
  // Le module facultatif (piscine…) ne compte pas dans l'avancement du parcours.
  const pages = toutesLesPages(cours).filter((p) => !p.chapitre.module).map((p) => p.page);
  const finies = pages.filter((p) => etatDePage(progression, ligne.id, p.id).terminee).length;
  const derniere = dernierePage(ligne.id);
  const reprise = pageDeReprise(cours, progression, derniere);
  let numero = 0;

  return (
    <main className="toc" style={couleurDe(ligne)}>
      <header className="toc__entete">
        <div className="toc__largeur">
          <Pastille ligne={ligne} />
          <h1>{ligne.nom}</h1>
          <p className="toc__intro">{cours.introduction}</p>
          <p className="toc__public">{ligne.public}</p>
          <div className="toc__actions">
            <a className="bouton bouton--succes bouton--grand" href={liens.cours(ligne.id, reprise.id)}>
              {finies > 0 || derniere ? `Continuer : ${reprise.titre}` : 'Débuter le cours'}
            </a>
            {ligne.editeursLibres.map((b) => (
              <a key={b.langage} className="bouton bouton--grand" href={liens.editeur(b.langage)}>
                Éditeur libre {b.libelle}
              </a>
            ))}
          </div>
        </div>
      </header>

      <div className="toc__largeur toc__corps">
        {ligne.regles && (
          <section className="toc__regles" aria-labelledby="regles">
            <h2 id="regles">Règles du parcours</h2>
            <dl>
              {ligne.regles.map((r) => (
                <div key={r.titre}>
                  <dt>{r.titre}</dt>
                  <dd>{r.texte}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}

        <h2>Table des matières</h2>
        <p className="toc__compte">
          {finies} page{finies > 1 ? 's' : ''} terminée{finies > 1 ? 's' : ''} sur {pages.length}
          {cours.modules?.length ? ' (hors module facultatif)' : ''}
        </p>
        <p className="toc__aide">Les pages s'ouvrent dans l'ordre : terminez une page pour ouvrir la suivante.</p>
        {cours.chapitres.map((chapitre, c) => {
          const module = chapitre.module ? cours.modules?.find((m) => m.titre === chapitre.module) : undefined;
          const debutModule = chapitre.module !== undefined && cours.chapitres[c - 1]?.module !== chapitre.module;
          return (
            <section key={chapitre.titre} className="toc__chapitre">
              {debutModule && (
                <div className="toc__module">
                  <h2>{chapitre.module}</h2>
                  {module && <p>{module.description}</p>}
                </div>
              )}
              <h3>{chapitre.titre}</h3>
              <ol start={numero + 1}>
                {chapitre.pages.map((page) => {
                  numero++;
                  const etat = etatDePage(progression, ligne.id, page.id);
                  if (!pageOuverte(cours, progression, page.id)) {
                    return (
                      <li key={page.id} data-etat="verrouillee">
                        <span className="toc__verrou">
                          <svg viewBox="0 0 16 16" aria-hidden="true">
                            <path d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2M3 7h10v7H3z" />
                          </svg>
                          {page.titre}
                          <span className="invisible"> (verrouillée)</span>
                        </span>
                      </li>
                    );
                  }
                  return (
                    <li key={page.id} data-etat={etat.terminee ? 'terminee' : etat.etapes > 0 ? 'commencee' : 'nouvelle'}>
                      <a href={liens.cours(ligne.id, page.id)} aria-current={page.id === derniere ? 'page' : undefined}>
                        {page.titre}
                      </a>
                      {etat.terminee && <span className="toc__fait">terminée</span>}
                      {!etat.terminee && etat.etapes > 0 && (
                        <span className="toc__encours">
                          {etat.etapes} / {page.etapes.length} étapes
                        </span>
                      )}
                      {page.id === derniere && <span className="toc__ici">(vous êtes ici)</span>}
                    </li>
                  );
                })}
              </ol>
            </section>
          );
        })}

        {(ligne.stations.length > 0 || ligne.branches) && (
        <section className="toc__programme">
          <h2>La suite du parcours</h2>
          {ligne.stations.length > 0 && (
            <>
              <p>Ces chapitres arriveront dans une prochaine version :</p>
              <ul>
                {ligne.stations.map((s) => (
                  <li key={s.id}>
                    {s.repere && <span className="toc__repere">{s.repere}</span>}
                    <strong>{s.titre}</strong> : {s.resume}
                  </li>
                ))}
              </ul>
            </>
          )}
          {ligne.branches && (
            <>
              <h3>Ensuite, choisissez votre spécialité</h3>
              <p>Les spécialités arriveront dans une prochaine version.</p>
              <ul className="toc__branches">
                {ligne.branches.map((b) => (
                  <li key={b.id} style={couleurDe(b)}>
                    <strong>{b.nom}</strong>
                    <span>{b.resume}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
        )}

        <div className="bandeau-progression">
          <p>
            Votre progression reste dans ce navigateur. Le tableau de bord permet de la sauvegarder ou de la remettre à zéro.
          </p>
          <a className="bouton bouton--clair" href={liens.progression}>
            Voir votre progression
          </a>
        </div>
      </div>
    </main>
  );
}

import { useState } from 'react';
import { FormulaireNom } from '../composants/Bienvenue';
import { BoutonConfirme, couleurDe } from '../composants/Commun';
import { SauvegardeProgression } from '../composants/SauvegardeProgression';
import { LIGNES, type Ligne } from '../content/parcours';
import { PLANS, toutesLesPages } from '../cours';
import { pageDeReprise } from '../cours/acces';
import { dernierePage, effacerProgression, etatDePage, useProgression, type Progression } from '../cours/progression';
import type { PlanChapitre, PlanCours } from '../cours/types';
import { useProfil } from '../profil';
import { liens } from '../routeur';

function Barre({ fait, total, libelle }: { fait: number; total: number; libelle: string }) {
  const pourcentage = total > 0 ? Math.round((fait / total) * 100) : 0;
  return (
    <div className="jauge" role="progressbar" aria-label={libelle} aria-valuemin={0} aria-valuemax={total} aria-valuenow={fait}>
      <span style={{ width: `${pourcentage}%` }} />
    </div>
  );
}

function compter(cours: PlanCours, progression: Progression, chapitres: PlanChapitre[]) {
  let pages = 0;
  let finies = 0;
  let etapes = 0;
  let reussies = 0;
  for (const chapitre of chapitres) {
    for (const page of chapitre.pages) {
      const etat = etatDePage(progression, cours.ligne, page.id);
      pages++;
      if (etat.terminee) finies++;
      etapes += page.nombreEtapes;
      reussies += Math.min(etat.etapes, page.nombreEtapes);
    }
  }
  return { pages, finies, etapes, reussies };
}

function ListeChapitres({ cours, chapitres, progression }: { cours: PlanCours; chapitres: PlanChapitre[]; progression: Progression }) {
  return (
    <ol className="bilan__chapitres">
      {chapitres.map((chapitre) => {
        const c = compter(cours, progression, [chapitre]);
        return (
          <li key={chapitre.titre} data-fini={c.finies === c.pages}>
            <span className="bilan__chapitre">{chapitre.titre}</span>
            <Barre fait={c.finies} total={c.pages} libelle={`${chapitre.titre} : ${c.finies} pages terminées sur ${c.pages}`} />
            <span className="bilan__nombre">
              {c.finies} / {c.pages}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function BilanParcours({ ligne, progression }: { ligne: Ligne; progression: Progression }) {
  const cours = PLANS[ligne.id];
  const principaux = cours.chapitres.filter((c) => !c.module);
  const modules = [...new Set(cours.chapitres.filter((c) => c.module).map((c) => c.module!))];
  const total = compter(cours, progression, principaux);
  const reprise = pageDeReprise(cours, progression, dernierePage(ligne.id));
  const commence = cours.chapitres.some((c) => c.pages.some((p) => etatDePage(progression, ligne.id, p.id).etapes > 0));

  return (
    <section className="bilan" style={couleurDe(ligne)} aria-labelledby={`bilan-${ligne.id}`}>
      <div className="bilan__tete">
        <h2 id={`bilan-${ligne.id}`}>
          <span className="point" aria-hidden="true" />
          {ligne.nom}
        </h2>
        <a className="bouton bouton--succes" href={liens.cours(ligne.id, reprise.id)}>
          {commence ? `Continuer : ${reprise.titre}` : 'Débuter le cours'}
        </a>
      </div>
      <Barre fait={total.finies} total={total.pages} libelle={`${ligne.nom} : ${total.finies} pages terminées sur ${total.pages}`} />
      <p className="bilan__chiffres">
        <strong>
          {total.finies} / {total.pages}
        </strong>{' '}
        pages terminées · {total.reussies} / {total.etapes} étapes réussies
      </p>
      <ListeChapitres cours={cours} chapitres={principaux} progression={progression} />
      {modules.map((module) => {
        const chapitres = cours.chapitres.filter((c) => c.module === module);
        const m = compter(cours, progression, chapitres);
        return (
          <div key={module} className="bilan__module">
            <h3>
              {module}
              <span className="bilan__nombre">
                {m.finies} / {m.pages} pages
              </span>
            </h3>
            <ListeChapitres cours={cours} chapitres={chapitres} progression={progression} />
          </div>
        );
      })}
    </section>
  );
}

function DernieresPages({ progression }: { progression: Progression }) {
  const terminees = LIGNES.flatMap((ligne) =>
    toutesLesPages(PLANS[ligne.id]).flatMap(({ page }) => {
      const fin = etatDePage(progression, ligne.id, page.id).fin;
      return fin ? [{ ligne, page, fin }] : [];
    }),
  )
    .sort((a, b) => b.fin.localeCompare(a.fin))
    .slice(0, 5);

  return (
    <section aria-labelledby="dernieres">
      <h2 id="dernieres">Dernières pages terminées</h2>
      {terminees.length === 0 ? (
        <p className="tableau__vide">Les pages que vous terminerez apparaîtront ici.</p>
      ) : (
        <ul className="tableau__dernieres">
          {terminees.map(({ ligne, page, fin }) => (
            <li key={`${ligne.id}/${page.id}`} style={couleurDe(ligne)}>
              <span className="point" aria-hidden="true" />
              <a href={liens.cours(ligne.id, page.id)}>{page.titre}</a>
              <span className="tableau__date">
                {ligne.nom}, le {new Date(fin).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Tableau de bord : avancement de chaque parcours, sauvegarde et remise à zéro. */
export function PageProgression() {
  const progression = useProgression();
  const profil = useProfil();
  const [modifierNom, setModifierNom] = useState(false);
  const totaux = LIGNES.map((ligne) => {
    const cours = PLANS[ligne.id];
    return compter(cours, progression, cours.chapitres.filter((c) => !c.module));
  });
  const finies = totaux.reduce((t, c) => t + c.finies, 0);
  const pages = totaux.reduce((t, c) => t + c.pages, 0);

  async function effacer(ligne?: string) {
    await effacerProgression(ligne);
    // Repart d'un état propre (moteurs, éditeurs déjà ouverts…).
    window.location.reload();
  }

  return (
    <main className="toc tableau">
      <header className="toc__entete">
        <div className="toc__largeur">
          <h1>Votre progression</h1>
          {profil &&
            (modifierNom ? (
              <FormulaireNom initial={profil.nom} libelleBouton="Enregistrer" autoFocus surFin={() => setModifierNom(false)} />
            ) : (
              <p className="tableau__profil">
                <strong>{profil.nom}</strong>, sur Codex_ depuis le{' '}
                {new Date(profil.depuis).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}.{' '}
                <button type="button" className="lien-bouton" onClick={() => setModifierNom(true)}>
                  Modifier le nom
                </button>
              </p>
            ))}
          <p className="toc__intro">
            {finies === 0
              ? "Vous n'avez pas encore terminé de page. Choisissez un parcours pour commencer."
              : `${finies} page${finies > 1 ? 's' : ''} terminée${finies > 1 ? 's' : ''} sur ${pages}, tous parcours confondus.`}
          </p>
          <p className="toc__public">Elle est enregistrée dans ce navigateur, sans compte.</p>
        </div>
      </header>

      <div className="toc__largeur toc__corps">
        {LIGNES.map((ligne) => (
          <BilanParcours key={ligne.id} ligne={ligne} progression={progression} />
        ))}

        <DernieresPages progression={progression} />

        <section aria-labelledby="sauvegarder">
          <h2 id="sauvegarder">Sauvegarder</h2>
          <p className="tableau__texte">
            Exportez votre progression pour la retrouver sur un autre appareil, ou téléchargez vos solutions pour les publier sur
            GitHub.
          </p>
          <SauvegardeProgression />
        </section>

        <section aria-labelledby="zero">
          <h2 id="zero">Recommencer à zéro</h2>
          <p className="tableau__texte">
            Efface la progression et le code enregistrés dans ce navigateur (« Tout effacer » efface aussi votre nom
            d'utilisateur). Exportez d'abord votre progression si vous voulez pouvoir la retrouver. Cliquez une seconde fois
            pour confirmer.
          </p>
          <div className="tableau__effacer">
            {LIGNES.map((ligne) => (
              <BoutonConfirme
                key={ligne.id}
                classe="bouton bouton--clair"
                libelle={`Effacer le parcours ${ligne.nom}`}
                confirmation={`Confirmer : effacer ${ligne.nom}`}
                surConfirmer={() => void effacer(ligne.id)}
              />
            ))}
            <BoutonConfirme
              classe="bouton bouton--clair"
              libelle="Tout effacer"
              confirmation="Confirmer : tout effacer"
              surConfirmer={() => void effacer()}
            />
          </div>
        </section>
      </div>
    </main>
  );
}

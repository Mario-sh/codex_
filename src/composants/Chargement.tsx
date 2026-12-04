import { Component, type ReactNode } from 'react';
import type { Ligne } from '../content/parcours';
import type { PageLocalisee } from '../cours';
import type { PlanCours } from '../cours/types';
import { liens } from '../routeur';
import { couleurDe, Logo, Pastille } from './Commun';

/**
 * Ce qui s'affiche pendant qu'une page se télécharge (leçon, éditeur libre, tableau de bord).
 * Chaque écran reprend la mise en page qui va suivre, pour que rien ne saute à l'arrivée.
 * Le message n'apparaît qu'après un court délai (CSS) : sur une bonne connexion, on ne le voit pas.
 */
function Message({ texte }: { texte: string }) {
  return (
    <p className="chargement" role="status">
      {texte}
    </p>
  );
}

/** La leçon en cours de chargement : la barre, le chapitre et le titre sont déjà connus grâce au plan. */
export function LeconEnChargement({ cours, chapitre, page, numero, total }: PageLocalisee<PlanCours>) {
  return (
    <div className="cours" data-outil={page.outil} aria-busy="true">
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
          <Message texte="Chargement de la leçon…" />
        </article>
      </section>
      <section className="outils" aria-label="Espace de code">
        <div className="chargement__outil" />
      </section>
    </div>
  );
}

/** Un éditeur libre en cours de chargement : la barre et les deux panneaux vides. */
export function AtelierEnChargement({ ligne }: { ligne: Ligne }) {
  return (
    <main className="atelier" style={couleurDe(ligne)} aria-busy="true">
      <div className="barre">
        <Pastille ligne={ligne} />
        <h1>Éditeur libre</h1>
        <Message texte="Chargement de l'éditeur…" />
      </div>
      <div className="atelier__corps">
        <div className="panneau" />
        <div className="panneau" />
      </div>
    </main>
  );
}

/** Le tableau de bord en cours de chargement. */
export function TableauEnChargement() {
  return (
    <main className="toc tableau" aria-busy="true">
      <header className="toc__entete">
        <div className="toc__largeur">
          <h1>Votre progression</h1>
          <Message texte="Chargement…" />
        </div>
      </header>
    </main>
  );
}

/**
 * Si le téléchargement d'une page échoue (connexion coupée, nouvelle version du site publiée entre-temps),
 * on le dit plutôt que de laisser une page blanche. Changer de page efface l'erreur.
 */
export class LimiteDeChargement extends Component<{ cle: string; children: ReactNode }, { erreur: boolean }> {
  state = { erreur: false };

  static getDerivedStateFromError() {
    return { erreur: true };
  }

  componentDidUpdate(precedentes: { cle: string }) {
    if (this.state.erreur && precedentes.cle !== this.props.cle) this.setState({ erreur: false });
  }

  render() {
    if (!this.state.erreur) return this.props.children;
    return (
      <main className="page introuvable">
        <h1>Cette page n'a pas pu être chargée.</h1>
        <p>Vérifiez votre connexion à Internet, puis réessayez.</p>
        <p className="introuvable__actions">
          <button type="button" className="bouton bouton--succes" onClick={() => window.location.reload()}>
            Réessayer
          </button>
          <a className="bouton" href={liens.accueil}>
            Revenir à l'accueil
          </a>
        </p>
      </main>
    );
  }
}

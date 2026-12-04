import { useEffect, useState, type CSSProperties } from 'react';
import { LIGNES, type Ligne } from '../content/parcours';
import type { Route } from '../routeur';
import { liens } from '../routeur';
import type { Chargement } from '../runtimes/types';

export const NOM_SITE = 'Codex_';
export const SLOGAN = 'Learn to code by doing.';

export function couleurDe(ligne: Pick<Ligne, 'couleur'>): CSSProperties {
  return { '--couleur': ligne.couleur } as CSSProperties;
}

export function Pastille({ ligne }: { ligne: Ligne }) {
  return (
    <span className="pastille" style={couleurDe(ligne)}>
      {ligne.pastille}
    </span>
  );
}

export function Logo() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <rect className="logo__fond" width="32" height="32" rx="8" fill="#17212B" />
      <path className="logo__trait" d="M8 10l6 6-6 6M17 22h8" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function EnteteSite({ route }: { route: Route }) {
  const ligneActive =
    route.page === 'ligne' ? route.id : route.page === 'editeur' ? (route.langage === 'cpp' ? 'c' : route.langage) : null;
  return (
    <header className="site-entete">
      <a className="logo" href={liens.accueil}>
        <Logo />
        {NOM_SITE}
      </a>
      <nav className="site-nav" aria-label="Parcours">
        {LIGNES.map((ligne) => (
          <a
            key={ligne.id}
            href={liens.ligne(ligne.id)}
            style={couleurDe(ligne)}
            aria-current={ligneActive === ligne.id ? 'page' : undefined}
          >
            <span className="point" aria-hidden="true" />
            {ligne.pastille}
          </a>
        ))}
        <a className="site-nav__progression" href={liens.progression} aria-current={route.page === 'progression' ? 'page' : undefined}>
          Progression
        </a>
      </nav>
    </header>
  );
}

export type EtatMoteur = { type: 'chargement'; chargement: Chargement } | { type: 'pret' } | { type: 'erreur'; message: string };

export function IndicateurMoteur({ etat, nom }: { etat: EtatMoteur; nom: string }) {
  if (etat.type === 'pret') {
    return (
      <span className="etat-moteur" data-etat="pret">
        <span className="etat-moteur__voyant" aria-hidden="true" />
        {nom} prêt
      </span>
    );
  }
  if (etat.type === 'erreur') {
    return (
      <span className="etat-moteur" data-etat="erreur" role="alert">
        <span className="etat-moteur__voyant" aria-hidden="true" />
        {etat.message}
      </span>
    );
  }
  const { etape, progression } = etat.chargement;
  return (
    <span className="etat-moteur" data-etat="chargement" role="status">
      <span className="etat-moteur__voyant" aria-hidden="true" />
      {etape}
      {progression !== null && progression < 1 && (
        <progress max={1} value={progression} aria-label={`${Math.round(progression * 100)} %`} />
      )}
    </span>
  );
}

/** Bouton en deux temps : le premier clic demande confirmation (pas de boîte de dialogue). */
export function BoutonConfirme({
  libelle,
  confirmation,
  surConfirmer,
  classe = 'bouton bouton--discret',
  desactive,
}: {
  libelle: string;
  confirmation: string;
  surConfirmer: () => void;
  classe?: string;
  desactive?: boolean;
}) {
  const [arme, setArme] = useState(false);
  useEffect(() => {
    if (!arme) return;
    const minuteur = setTimeout(() => setArme(false), 4000);
    return () => clearTimeout(minuteur);
  }, [arme]);
  return (
    <button
      type="button"
      className={arme ? 'bouton bouton--danger' : classe}
      disabled={desactive}
      onClick={() => {
        if (arme) {
          setArme(false);
          surConfirmer();
        } else setArme(true);
      }}
    >
      {arme ? confirmation : libelle}
    </button>
  );
}

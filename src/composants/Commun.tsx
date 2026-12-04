import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { LIGNES, type Ligne } from '../content/parcours';
import { useProfil } from '../profil';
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

export const DEPOT_GITHUB = 'https://github.com/Mario-sh/codex_';

export function IconeGithub() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className="icone-github">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}

export function EnteteSite({ route }: { route: Route }) {
  const profil = useProfil();
  const [menuOuvert, setMenuOuvert] = useState(false);
  const entete = useRef<HTMLElement>(null);
  const ligneActive = route.page === 'ligne' ? route.id : route.page === 'cours' ? route.ligne : null;

  // Le menu (téléphone) se referme à chaque changement de page, avec Échap ou par un clic ailleurs.
  useEffect(() => setMenuOuvert(false), [route]);
  useEffect(() => {
    if (!menuOuvert) return;
    const touche = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOuvert(false);
    const clic = (e: PointerEvent) => {
      if (!entete.current?.contains(e.target as Node)) setMenuOuvert(false);
    };
    document.addEventListener('keydown', touche);
    document.addEventListener('pointerdown', clic);
    return () => {
      document.removeEventListener('keydown', touche);
      document.removeEventListener('pointerdown', clic);
    };
  }, [menuOuvert]);

  return (
    <header ref={entete} className="site-entete" data-menu={menuOuvert ? 'ouvert' : undefined}>
      <a className="logo" href={liens.accueil} aria-label={`${NOM_SITE}, accueil`}>
        <Logo />
        <span aria-hidden="true">
          Codex<span className="curseur">_</span>
        </span>
      </a>
      <button
        type="button"
        className="site-menu"
        aria-expanded={menuOuvert}
        aria-controls="site-nav"
        onClick={() => setMenuOuvert((o) => !o)}
      >
        <svg viewBox="0 0 20 20" aria-hidden="true">
          {menuOuvert ? <path d="M5 5l10 10M15 5L5 15" /> : <path d="M3 6h14M3 10h14M3 14h14" />}
        </svg>
        Menu
      </button>
      <nav id="site-nav" className="site-nav" aria-label="Navigation principale">
        <div className="site-nav__parcours">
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
        </div>
        <a className="site-nav__lien" href={liens.editeur('python')} aria-current={route.page === 'editeur' ? 'page' : undefined}>
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M7 6l-4 4 4 4M13 6l4 4-4 4" />
          </svg>
          Éditeur libre
        </a>
        <a className="site-nav__lien site-nav__progression" href={liens.progression} aria-current={route.page === 'progression' ? 'page' : undefined}>
          <span className="avatar" aria-hidden="true">
            {(profil?.nom ?? '?').charAt(0).toUpperCase()}
          </span>
          Progression
        </a>
        <a className="site-nav__lien site-nav__github" href={DEPOT_GITHUB} target="_blank" rel="noopener noreferrer" aria-label="Code source sur GitHub">
          <IconeGithub />
          <span className="site-nav__libelle-menu" aria-hidden="true">
            Code source sur GitHub
          </span>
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

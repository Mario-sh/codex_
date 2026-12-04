import { couleurDe, NOM_SITE, SLOGAN } from '../composants/Commun';
import { LIGNES, type Ligne } from '../content/parcours';
import { COURS, toutesLesPages } from '../cours';
import { pageDeReprise } from '../cours/acces';
import { dernierePage, etatDePage, useProgression } from '../cours/progression';
import { useProfil } from '../profil';
import { liens } from '../routeur';

function CarteParcours({ ligne }: { ligne: Ligne }) {
  const progression = useProgression();
  const cours = COURS[ligne.id];
  // Le module facultatif (piscine…) ne compte pas dans l'avancement du parcours.
  const pages = toutesLesPages(cours).filter((p) => !p.chapitre.module).map((p) => p.page);
  const finies = pages.filter((p) => etatDePage(progression, ligne.id, p.id).terminee).length;
  const derniere = dernierePage(ligne.id);
  const reprise = pageDeReprise(cours, progression, derniere);
  const commence = finies > 0 || derniere !== null;

  return (
    <article className="carte-parcours" style={couleurDe(ligne)}>
      <h3>{ligne.nom}</h3>
      <p className="carte-parcours__accroche">{ligne.accroche}</p>
      <ul>
        {ligne.objectifs.slice(0, 3).map((o) => (
          <li key={o}>{o}</li>
        ))}
      </ul>
      <div className="carte-parcours__progres" aria-label={`${finies} pages terminées sur ${pages.length}`}>
        <span style={{ width: `${(finies / pages.length) * 100}%` }} />
      </div>
      <p className="carte-parcours__compte">
        {finies} / {pages.length} pages terminées
      </p>
      <div className="carte-parcours__actions">
        <a className="bouton bouton--succes" href={liens.cours(ligne.id, reprise.id)}>
          {commence ? 'Continuer' : 'Débuter le cours'}
        </a>
        <a className="bouton bouton--clair" href={liens.ligne(ligne.id)}>
          Table des matières
        </a>
      </div>
    </article>
  );
}

const ATOUTS = [
  'Des cours interactifs : vous écrivez du code dès la première page',
  'Votre code est vérifié automatiquement, avec des indices en cas de difficulté',
  'Python, C/C++ et PHP + MySQL, directement dans le navigateur : rien à installer',
];

export function Accueil() {
  const profil = useProfil();
  return (
    <main className="accueil">
      <section className="accueil__hero">
        <div className="accueil__texte">
          <h1>
            Codex<span className="curseur">_</span>
          </h1>
          <p className="accueil__slogan">
            <span lang="en">{SLOGAN}</span>
          </p>
          <ul className="accueil__atouts">
            {ATOUTS.map((a, i) => (
              <li key={a}>
                <svg viewBox="0 0 20 20" aria-hidden="true">
                  {i === 0 && <path d="M3 5l5 5-5 5M10 15h7" />}
                  {i === 1 && <path d="M3 10.5l4.5 4.5L17 5.5" />}
                  {i === 2 && <path d="M2 4h16v12H2zM2 8h16" />}
                </svg>
                {a}
              </li>
            ))}
          </ul>
          <div className="accueil__actions">
            <button
              type="button"
              className="bouton bouton--succes bouton--grand"
              onClick={() => document.getElementById('parcours')?.scrollIntoView({ behavior: 'smooth' })}
            >
              Choisir un cours
            </button>
            <span>ou</span>
            <a className="bouton bouton--grand" href={liens.editeur('python')}>
              Utiliser l'éditeur libre
            </a>
          </div>
        </div>
        <svg className="accueil__terminal" viewBox="0 0 160 120" aria-hidden="true">
          <rect x="6" y="6" width="148" height="108" rx="12" />
          <path d="M6 30h148" />
          <circle cx="118" cy="18" r="5" />
          <circle cx="134" cy="18" r="5" />
          <path d="M28 56l16 14-16 14M54 88h30" className="accueil__invite" />
        </svg>
      </section>

      <section id="parcours" className="accueil__parcours">
        <h2>{profil ? `${profil.nom}, choisissez votre parcours` : 'Choisissez votre parcours'}</h2>
        <p className="accueil__intro">
          Chaque parcours est indépendant. Votre progression est enregistrée dans ce navigateur : vous pouvez fermer la page et
          reprendre plus tard.
        </p>
        <div className="grille-parcours">
          {LIGNES.map((ligne) => (
            <CarteParcours key={ligne.id} ligne={ligne} />
          ))}
        </div>
        <div className="bandeau-progression">
          <p>
            Pas besoin de compte : votre progression reste dans ce navigateur. Le tableau de bord permet aussi de la sauvegarder
            ou de la remettre à zéro.
          </p>
          <a className="bouton bouton--clair" href={liens.progression}>
            Voir votre progression
          </a>
        </div>
      </section>

      <footer className="pied">
        <p>{NOM_SITE} : un site gratuit et open source pour apprendre la programmation et la résolution de problèmes.</p>
        <p>Tout le code s'exécute dans votre navigateur, grâce à Pyodide, Clang (YoWASP) et PHP-wasm.</p>
      </footer>
    </main>
  );
}

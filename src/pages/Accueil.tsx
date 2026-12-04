import { useState } from 'react';
import { couleurDe, DEPOT_GITHUB, IconeGithub, NOM_SITE, SLOGAN } from '../composants/Commun';
import { Constellations } from '../composants/Constellations';
import { TerminalAnime } from '../composants/TerminalAnime';
import { LIGNES, type Ligne } from '../content/parcours';
import { COURS, toutesLesPages } from '../cours';
import { pageDeReprise } from '../cours/acces';
import { dernierePage, etatDePage, useProgression } from '../cours/progression';
import { useProfil } from '../profil';
import { liens } from '../routeur';

const DEPOT = DEPOT_GITHUB;
const FUTURECODER = 'https://futurecoder.io';
const AUTEUR = 'https://mariolokossou.com';
const EMAIL = 'dylanlokossou@gmail.com';
const DISCORD = 'mvrio_h4ck';

/** Pseudo Discord : il n'existe pas de lien public vers un profil, on propose donc de le copier. */
function PseudoDiscord() {
  const [copie, setCopie] = useState(false);
  return (
    <span className="discord">
      <span className="discord__pseudo">{DISCORD}</span>
      <button
        type="button"
        className="discord__copier"
        onClick={() => {
          void navigator.clipboard?.writeText(DISCORD).then(() => {
            setCopie(true);
            setTimeout(() => setCopie(false), 2000);
          });
        }}
      >
        {copie ? 'Copié' : 'Copier'}
      </button>
      <span className="invisible" aria-live="polite">
        {copie ? 'Pseudo Discord copié' : ''}
      </span>
    </span>
  );
}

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

/** Les fonctions du site, chacune avec une vraie capture d'écran. */
const FONCTIONS = [
  {
    titre: 'Du code dès la première page',
    texte:
      "Quelques lignes d'explication, puis c'est à vous : vous écrivez votre programme dans l'éditeur, à côté de la leçon, et vous l'exécutez. Chaque étape est vérifiée automatiquement, et la suite s'ouvre quand votre code fait ce qui est demandé.",
    image: '1-lecon',
    alt: 'Une leçon de C : le texte à gauche, le programme et sa console à droite, et la page terminée.',
  },
  {
    titre: 'Des indices, jamais la solution toute faite',
    texte:
      "Bloqué ? Les indices arrivent un par un. S'ils ne suffisent pas, seules les lignes qui vous restent à écrire s'affichent, dans le désordre : à vous de les remettre en ordre.",
    image: '2-indices',
    alt: "Trois indices, puis les lignes restantes d'une fonction Python, mélangées, à remettre dans l'ordre.",
  },
  {
    titre: "Des erreurs qui s'expliquent",
    texte:
      "Le vrai message de Python ou du compilateur reste affiché, et les erreurs les plus fréquentes sont expliquées en une phrase : ce qui ne va pas, et où regarder.",
    image: '3-erreur',
    alt: "Une IndentationError dans la console, et son explication en français sous l'exercice.",
  },
  {
    titre: 'PHP et MySQL, sans serveur à installer',
    texte:
      "Votre site s'affiche dans un navigateur intégré, et une base MySQL simulée garde vos tables d'une exécution à l'autre. L'éditeur libre permet aussi d'essayer vos propres programmes en Python, en C, en C++ ou en PHP.",
    image: '4-php',
    alt: "L'éditeur libre PHP : le code d'un livre d'or à gauche, la page produite à droite.",
  },
  {
    titre: 'Votre progression, sans compte',
    texte:
      'Le tableau de bord montre où vous en êtes dans chaque parcours. Exportez votre progression pour la retrouver sur un autre appareil, ou téléchargez vos solutions pour les publier sur GitHub.',
    image: '5-progression',
    alt: 'Le tableau de bord : avancement du parcours Python, chapitre par chapitre.',
  },
];

const QUESTIONS = [
  {
    question: 'Faut-il créer un compte ?',
    reponse:
      "Non. À la première visite, Codex_ vous demande seulement un nom d'utilisateur. Ce nom et votre progression restent dans ce navigateur : rien n'est envoyé à un serveur.",
  },
  {
    question: 'Comment retrouver ma progression sur un autre appareil ?',
    reponse:
      "Depuis le tableau de bord, exportez votre progression dans un fichier, puis importez-le sur l'autre appareil. Pensez-y aussi avant d'effacer les données de votre navigateur.",
  },
  {
    question: 'Par quel parcours commencer ?',
    reponse:
      "Si vous n'avez jamais programmé, commencez par Python : le parcours part de zéro. Le C convient si vous voulez comprendre la mémoire et la machine ; PHP et MySQL, si vous voulez construire des sites. Les parcours sont indépendants.",
  },
  {
    question: 'Ai-je quelque chose à installer ?',
    reponse:
      "Non. Python, le compilateur C et PHP fonctionnent dans le navigateur, grâce à WebAssembly. Un navigateur récent suffit : Chrome, Edge, Firefox ou Safari. Un ordinateur reste plus confortable qu'un téléphone pour écrire du code.",
  },
  {
    question: 'Est-ce vraiment gratuit ?',
    reponse: 'Oui, entièrement et sans publicité. Le code du site est open source, sous licence MIT, et publié sur GitHub.',
  },
];

export function Accueil() {
  const profil = useProfil();
  return (
    <main className="accueil">
      <Constellations />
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
        <TerminalAnime />
      </section>

      <section id="parcours" className="accueil__parcours accueil__section">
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

      <section className="accueil__section" aria-labelledby="fonctions">
        <h2 id="fonctions">Apprendre en écrivant du code</h2>
        <p className="accueil__intro">Chaque page alterne de courtes explications et des exercices. Voici ce qui vous attend.</p>
        <div className="fonctions">
          {FONCTIONS.map((f) => (
            <article key={f.image} className="fonction">
              <div className="fonction__texte">
                <h3>{f.titre}</h3>
                <p>{f.texte}</p>
              </div>
              <figure className="fonction__capture">
                <img src={`${import.meta.env.BASE_URL}accueil/${f.image}.webp`} alt={f.alt} width={1440} height={900} loading="lazy" decoding="async" />
              </figure>
            </article>
          ))}
        </div>
      </section>

      <section className="accueil__section accueil__pourquoi" aria-labelledby="pourquoi">
        <h2 id="pourquoi">Pourquoi Codex_</h2>
        <div className="accueil__colonnes">
          <p>
            On apprend à programmer en programmant. Lire un cours ou regarder une vidéo ne suffit pas : il faut écrire du code,
            se tromper, comprendre pourquoi, puis recommencer.
          </p>
          <p>
            <a href={FUTURECODER} target="_blank" rel="noopener noreferrer">
              futurecoder
            </a>{' '}
            applique cette méthode à Python. Codex_ l'étend à trois langages, en français, avec un objectif : apprendre la
            programmation, la logique et la résolution de problèmes.
          </p>
          <p>
            Le site est gratuit, sans publicité et open source. Tout s'exécute dans votre navigateur : rien à installer, aucun
            compte à créer.
          </p>
        </div>
      </section>

      <section className="accueil__section" aria-labelledby="questions">
        <h2 id="questions">Questions fréquentes</h2>
        <div className="questions">
          {QUESTIONS.map((q) => (
            <details key={q.question} className="question">
              <summary>
                {q.question}
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M4 6l4 4 4-4" />
                </svg>
              </summary>
              <p>{q.reponse}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="accueil__section" aria-labelledby="contribuer">
        <div className="contribuer">
          <div>
            <h2 id="contribuer">Contribuer</h2>
            <p>
              Codex_ est open source. Une erreur dans une leçon, une explication à améliorer, un exercice à proposer ? Ouvrez
              un ticket ou proposez une modification sur GitHub.
            </p>
            <p>
              Pour signaler un bug, vous pouvez aussi écrire à <a href={`mailto:${EMAIL}?subject=Codex_%20%3A%20bug`}>{EMAIL}</a>.
              Pour discuter du projet : Discord <PseudoDiscord />
            </p>
          </div>
          <a className="bouton bouton--clair bouton--grand" href={DEPOT} target="_blank" rel="noopener noreferrer">
            <IconeGithub />
            Voir le dépôt sur GitHub
          </a>
        </div>
      </section>

      <footer className="pied">
        <div className="pied__haut">
          <p className="pied__marque">
            {NOM_SITE} : un site gratuit et open source pour apprendre la programmation et la résolution de problèmes.
          </p>
          <ul className="pied__liens">
            <li>
              <a href={DEPOT} target="_blank" rel="noopener noreferrer">
                <IconeGithub />
                Code source sur GitHub
              </a>
            </li>
            <li>
              <a href={FUTURECODER} target="_blank" rel="noopener noreferrer">
                Inspiré de futurecoder
              </a>
            </li>
            <li>
              <a href={liens.progression}>Votre progression</a>
            </li>
          </ul>
        </div>
        <p className="pied__contact">
          Un bug, une question ? <a href={`mailto:${EMAIL}?subject=Codex_%20%3A%20bug`}>{EMAIL}</a>
          <span aria-hidden="true"> · </span>
          Discord <PseudoDiscord />
        </p>
        <div className="pied__bas">
          <a className="pied__auteur" href={AUTEUR} target="_blank" rel="noopener noreferrer">
            Réalisé par Mario Dylane LOKOSSOU
          </a>
          <p>Le code s'exécute dans votre navigateur grâce à Pyodide, Clang (YoWASP) et PHP-wasm.</p>
        </div>
      </footer>
    </main>
  );
}

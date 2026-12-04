import { useEffect } from 'react';
import { Bienvenue } from './composants/Bienvenue';
import { EnteteSite, NOM_SITE } from './composants/Commun';
import { trouverLigne } from './content/parcours';
import { localiserPage, type PageLocalisee } from './cours';
import { pageAFaire, pageOuverte } from './cours/acces';
import { useProgression } from './cours/progression';
import { Accueil } from './pages/Accueil';
import { EditeurLibreConsole } from './pages/EditeurLibreConsole';
import { EditeurLibrePhp } from './pages/EditeurLibrePhp';
import { PageCours } from './pages/PageCours';
import { PageLigne } from './pages/PageLigne';
import { PageProgression } from './pages/PageProgression';
import { useProfil } from './profil';
import { liens, useRoute, type Route } from './routeur';

function Introuvable() {
  return (
    <main className="page introuvable">
      <h1>Cette page n'existe pas.</h1>
      <p>Le lien est peut-être incomplet. Revenez à l'accueil pour choisir un parcours.</p>
      <a className="bouton" href={liens.accueil}>
        Revenir à l'accueil
      </a>
    </main>
  );
}

/** Page de cours, ou un mot d'explication si elle n'est pas encore ouverte. */
function CoursOuVerrou({ localisee, route }: { localisee: PageLocalisee; route: Route }) {
  const progression = useProgression();
  const { cours, chapitre, page } = localisee;
  if (pageOuverte(cours, progression, page.id)) return <PageCours {...localisee} />;
  const aFaire = pageAFaire(cours, progression, chapitre.module);
  return (
    <>
      <EnteteSite route={route} />
      <main className="page introuvable">
        <h1>Cette page n'est pas encore ouverte.</h1>
        <p>
          Les pages s'ouvrent dans l'ordre : « {page.titre} » sera accessible une fois les pages précédentes terminées.
        </p>
        <p className="introuvable__actions">
          {aFaire && (
            <a className="bouton bouton--succes" href={liens.cours(cours.ligne, aFaire.id)}>
              Continuer : {aFaire.titre}
            </a>
          )}
          <a className="bouton" href={liens.ligne(cours.ligne)}>
            Table des matières
          </a>
        </p>
      </main>
    </>
  );
}

function titreDe(route: Route): string {
  if (route.page === 'ligne') {
    const ligne = trouverLigne(route.id);
    return ligne ? `Parcours ${ligne.nom} | ${NOM_SITE}` : NOM_SITE;
  }
  if (route.page === 'editeur') return `Éditeur libre | ${NOM_SITE}`;
  if (route.page === 'progression') return `Votre progression | ${NOM_SITE}`;
  if (route.page === 'cours') {
    const l = localiserPage(route.ligne, route.id);
    return l ? `${l.page.titre} | ${NOM_SITE}` : NOM_SITE;
  }
  return NOM_SITE;
}

function Contenu({ route }: { route: Route }) {
  switch (route.page) {
    case 'accueil':
      return <Accueil />;
    case 'ligne': {
      const ligne = trouverLigne(route.id);
      return ligne ? <PageLigne ligne={ligne} /> : <Introuvable />;
    }
    case 'cours': {
      const l = localiserPage(route.ligne, route.id);
      return l ? <CoursOuVerrou key={`${route.ligne}/${route.id}`} localisee={l} route={route} /> : <Introuvable />;
    }
    case 'progression':
      return <PageProgression />;
    case 'editeur':
      if (route.langage === 'python' || route.langage === 'c' || route.langage === 'cpp') {
        return <EditeurLibreConsole key={route.langage} langage={route.langage} />;
      }
      if (route.langage === 'php') return <EditeurLibrePhp />;
      return <Introuvable />;
    default:
      return <Introuvable />;
  }
}

export function App() {
  const route = useRoute();
  const profil = useProfil();
  useEffect(() => {
    document.title = titreDe(route);
  }, [route]);
  return (
    <>
      {route.page !== 'cours' && <EnteteSite route={route} />}
      <Contenu route={route} />
      {!profil && <Bienvenue />}
    </>
  );
}

import { useEffect } from 'react';
import { EnteteSite, NOM_SITE } from './composants/Commun';
import { trouverLigne } from './content/parcours';
import { localiserPage } from './cours';
import { Accueil } from './pages/Accueil';
import { EditeurLibreConsole } from './pages/EditeurLibreConsole';
import { EditeurLibrePhp } from './pages/EditeurLibrePhp';
import { PageCours } from './pages/PageCours';
import { PageLigne } from './pages/PageLigne';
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

function titreDe(route: Route): string {
  if (route.page === 'ligne') {
    const ligne = trouverLigne(route.id);
    return ligne ? `Parcours ${ligne.nom} | ${NOM_SITE}` : NOM_SITE;
  }
  if (route.page === 'editeur') return `Éditeur libre | ${NOM_SITE}`;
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
      return l ? <PageCours key={`${route.ligne}/${route.id}`} {...l} /> : <Introuvable />;
    }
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
  useEffect(() => {
    document.title = titreDe(route);
  }, [route]);
  return (
    <>
      {route.page !== 'cours' && <EnteteSite route={route} />}
      <Contenu route={route} />
    </>
  );
}

import { lazy, Suspense, use, useEffect } from 'react';
import { Bienvenue } from './composants/Bienvenue';
import { AtelierEnChargement, LeconEnChargement, LimiteDeChargement, TableauEnChargement } from './composants/Chargement';
import { EnteteSite, NOM_SITE } from './composants/Commun';
import { ligneDuLangage, trouverLigne, type IdLigne } from './content/parcours';
import { chargerCours, localiserPage, planDe, type PageLocalisee } from './cours';
import { pageAFaire, pageOuverte } from './cours/acces';
import { useProgression } from './cours/progression';
import type { PlanCours } from './cours/types';
import { Accueil } from './pages/Accueil';
import { PageLigne } from './pages/PageLigne';
import { useProfil } from './profil';
import { liens, useRoute, type Route } from './routeur';

// Pages téléchargées à la demande : l'accueil n'embarque ni CodeMirror, ni les moteurs, ni le texte des leçons.
const importerPageCours = () => import('./pages/PageCours');
const PageCours = lazy(() => importerPageCours().then((m) => ({ default: m.PageCours })));
const EditeurLibreConsole = lazy(() => import('./pages/EditeurLibreConsole').then((m) => ({ default: m.EditeurLibreConsole })));
const EditeurLibrePhp = lazy(() => import('./pages/EditeurLibrePhp').then((m) => ({ default: m.EditeurLibrePhp })));
const PageProgression = lazy(() => import('./pages/PageProgression').then((m) => ({ default: m.PageProgression })));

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

/** La leçon, une fois téléchargés le code de la page et le contenu de son parcours. */
function LeconChargee({ ligne, id }: { ligne: IdLigne; id: string }) {
  // Le code de la page se télécharge en même temps que le contenu, pas après. Un échec éventuel est signalé
  // par le composant PageCours lui-même (React.lazy), d'où le catch vide.
  importerPageCours().catch(() => {});
  const localisee = localiserPage(use(chargerCours(ligne)), id);
  return localisee ? <PageCours {...localisee} /> : <Introuvable />;
}

/** Page de cours, ou un mot d'explication si elle n'est pas encore ouverte. */
function CoursOuVerrou({ plan, route }: { plan: PageLocalisee<PlanCours>; route: Route }) {
  const progression = useProgression();
  const { cours, chapitre, page } = plan;
  if (pageOuverte(cours, progression, page.id)) {
    return (
      <Suspense fallback={<LeconEnChargement {...plan} />}>
        <LeconChargee ligne={cours.ligne} id={page.id} />
      </Suspense>
    );
  }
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

/** Une page de cours d'après l'adresse, localisée dans le plan (sans télécharger la leçon). */
function localiserDansLePlan(ligne: string, id: string): PageLocalisee<PlanCours> | null {
  const plan = planDe(ligne);
  return plan ? localiserPage(plan, id) : null;
}

function titreDe(route: Route): string {
  if (route.page === 'ligne') {
    const ligne = trouverLigne(route.id);
    return ligne ? `Parcours ${ligne.nom} | ${NOM_SITE}` : NOM_SITE;
  }
  if (route.page === 'editeur') return `Éditeur libre | ${NOM_SITE}`;
  if (route.page === 'progression') return `Votre progression | ${NOM_SITE}`;
  if (route.page === 'cours') {
    const l = localiserDansLePlan(route.ligne, route.id);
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
      const l = localiserDansLePlan(route.ligne, route.id);
      return l ? <CoursOuVerrou key={`${route.ligne}/${route.id}`} plan={l} route={route} /> : <Introuvable />;
    }
    case 'progression':
      return (
        <Suspense fallback={<TableauEnChargement />}>
          <PageProgression />
        </Suspense>
      );
    case 'editeur':
      if (route.langage === 'python' || route.langage === 'c' || route.langage === 'cpp' || route.langage === 'php') {
        return (
          <Suspense fallback={<AtelierEnChargement ligne={ligneDuLangage(route.langage)} />}>
            {route.langage === 'php' ? (
              <EditeurLibrePhp />
            ) : (
              <EditeurLibreConsole key={route.langage} langage={route.langage} />
            )}
          </Suspense>
        );
      }
      return <Introuvable />;
    default:
      return <Introuvable />;
  }
}

/** Identifie la page affichée : une erreur de chargement s'efface quand on en change. */
function cleDe(route: Route): string {
  return Object.values(route).join('/');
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
      <LimiteDeChargement cle={cleDe(route)}>
        <Contenu route={route} />
      </LimiteDeChargement>
      {!profil && <Bienvenue />}
    </>
  );
}

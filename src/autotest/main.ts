/**
 * Banc d'essai des leçons (page de développement : /autotest.html, absente de la version publiée).
 * Pour chaque étape qui a un vérificateur et une solution :
 * - la solution doit être acceptée ;
 * - le code de départ, lui, devrait être refusé (sinon l'étape se valide sans rien faire).
 */
import { COURS } from '../cours/contenu';
import { executerEnCoulisse } from '../cours/execution';
import type { ContexteVerification, Cours, Etape, LangageCours, PageCours, Verdict } from '../cours/types';
import { moteurConsole, moteurPhp, moteurPython } from '../runtimes/moteurs';
import type { Fichiers } from '../runtimes/php/moteur-php';

/** Saisies données au lancement « visible » d'un programme qui pose des questions. */
// Les zéros de la fin quittent les menus (« 0 : quitter »).
const SAISIES_PAR_DEFAUT = ['4', '7', '2', '1', '0', '3', '5', '0', '0', '0', '0'];

interface Resultat {
  ligne: string;
  page: string;
  etape: number;
  solution: 'ok' | 'ko' | 'absente';
  message?: string;
  depart: 'refuse' | 'accepte' | 'non-teste';
  /** Ce que l'élève lit s'il exécute le code de départ sans le modifier. */
  messageDepart?: string;
  duree: number;
}

const resultats: Resultat[] = [];
(window as unknown as { __autotest: Resultat[] }).__autotest = resultats;

const parametres = new URLSearchParams(location.search);
const filtreLigne = parametres.get('ligne');
const filtrePage = parametres.get('page');

/** Fichier PHP que la solution remplace : celui qui lui ressemble le plus. */
function fichierCible(fichiers: Fichiers, solution: string): string {
  // Le fichier qui ressemble le plus à la solution (lignes communes rapportées à la taille des deux).
  const lignes = (texte: string) => texte.split('\n').map((l) => l.trim()).filter(Boolean);
  const sol = lignes(solution);
  let meilleur = 'index.php';
  let score = -1;
  for (const [nom, contenu] of Object.entries(fichiers)) {
    const restantes = lignes(contenu);
    let communes = 0;
    for (const l of sol) {
      const k = restantes.indexOf(l);
      if (k !== -1) {
        communes++;
        restantes.splice(k, 1);
      }
    }
    const s = (2 * communes) / (sol.length + lignes(contenu).length || 1);
    if (s > score) [meilleur, score] = [nom, s];
  }
  return meilleur;
}

function contexte(langage: LangageCours, d: Partial<ContexteVerification> & { code: string }): ContexteVerification {
  const fichiers = d.fichiers ?? {};
  return {
    langage,
    code: d.code,
    fichiers,
    sortie: d.sortie ?? '',
    erreur: d.erreur ?? '',
    issue: d.issue ?? null,
    entrees: d.entrees ?? [],
    url: d.url ?? '',
    executer: (c, entrees) => executerEnCoulisse(moteurConsole(langage === 'php' ? 'python' : langage), c, entrees),
    requete: (methode, url, corps) => moteurPhp().requete(fichiers, methode, url, corps),
    sql: (base, sql) => moteurPhp().executerSql(base, sql),
  };
}

async function verifier(etape: Etape, ctx: ContexteVerification): Promise<Verdict> {
  try {
    return await etape.verifier!(ctx);
  } catch (e) {
    return { ok: false, message: `Exception dans le vérificateur : ${e instanceof Error ? e.message : String(e)}` };
  }
}

/** Console Python : chaque ligne est tapée l'une après l'autre ; l'étape passe dès qu'une ligne est acceptée. */
async function essaiConsole(etape: Etape, code: string): Promise<Verdict> {
  const moteur = moteurPython();
  let dernierVerdict: Verdict = { ok: false, message: 'Aucune ligne exécutée.' };
  let bloc: string[] = [];
  for (const ligne of code.split('\n')) {
    const source = [...bloc, ligne].join('\n');
    let sortie = '';
    let erreur = '';
    const issue = await moteur.executerConsole(source, {
      sortie: (t) => (sortie += t),
      erreur: (t) => (erreur += t),
      demandeSaisie: () => moteur.envoyerSaisie(SAISIES_PAR_DEFAUT[0]),
    });
    if (issue.statut === 'incomplet') {
      bloc.push(ligne);
      continue;
    }
    bloc = [];
    dernierVerdict = await verifier(etape, contexte('python', { code: source, sortie, erreur, issue }));
    if (dernierVerdict.ok) return dernierVerdict;
  }
  if (bloc.length) {
    // Bloc resté ouvert (if, for…) : une ligne vide le termine, comme dans la vraie console.
    let sortie = '';
    let erreur = '';
    const source = bloc.join('\n') + '\n';
    const issue = await moteur.executerConsole(source, { sortie: (t) => (sortie += t), erreur: (t) => (erreur += t), demandeSaisie: () => {} });
    if (issue.statut !== 'incomplet') dernierVerdict = await verifier(etape, contexte('python', { code: source, sortie, erreur, issue }));
  }
  return dernierVerdict;
}

/** Fin du bloc { … } qui commence à `debut` (position de l'accolade ouvrante). */
function finDeBloc(code: string, debut: number): number {
  let profondeur = 0;
  for (let i = debut; i < code.length; i++) {
    if (code[i] === '{') profondeur++;
    else if (code[i] === '}' && --profondeur === 0) return i + 1;
  }
  return code.length;
}

/**
 * En C, la solution ne contient souvent que la fonction demandée : l'élève la place dans
 * le code de départ (qui fournit ft_putchar, main…). On fait de même.
 */
/** En-tête d'une définition de fonction C : type, nom, paramètres, accolade ouvrante. */
const DEFINITION = String.raw`^[A-Za-z_][\w \t*]*?\b(\w+)\s*\([^)]*\)\s*\{`;

/** Une déclaration de fonction seule sur sa ligne : `double moyenne(double a, double b);`. */
const PROTOTYPE = /^[A-Za-z_][\w \t*]*\b\w+\s*\([^)]*\)\s*;\s*$/;

function completerSolutionC(solution: string, depart: string): string {
  if (!depart.trim()) return solution;
  let code = depart;
  let reste = solution;
  const nouvelles: string[] = [];
  for (const def of solution.matchAll(new RegExp(DEFINITION, 'gm'))) {
    const debutSol = def.index;
    const blocSol = solution.slice(debutSol, finDeBloc(solution, debutSol + def[0].length - 1));
    reste = reste.replace(blocSol, '');
    const enTete = new RegExp(DEFINITION.replace(String.raw`(\w+)`, def[1]), 'm').exec(code);
    if (enTete) {
      const fin = finDeBloc(code, enTete.index + enTete[0].length - 1);
      // Les fonctions auxiliaires de la solution se placent juste avant la fonction qu'elles servent,
      // comme l'élève le ferait : après ce que le code de départ définit plus haut.
      code = code.slice(0, enTete.index) + [...nouvelles, blocSol].join('\n\n') + code.slice(fin);
      nouvelles.length = 0;
    } else {
      nouvelles.push(blocSol);
    }
  }
  if (nouvelles.length) {
    // Fonctions qui n'existent pas dans le départ et ne précèdent aucune fonction connue : avant main.
    const principal = /^int\s+main\s*\(/m.exec(code);
    const position = principal ? principal.index : code.length;
    code = `${code.slice(0, position)}${nouvelles.join('\n\n')}\n\n${code.slice(position)}`;
  }
  // Les #include et les prototypes de la solution passent en tête.
  const lignesReste = reste.split('\n');
  const includes = lignesReste.filter((l) => l.trim().startsWith('#')).join('\n');
  const prototypes = lignesReste.filter((l) => PROTOTYPE.test(l)).join('\n');
  if (prototypes) {
    // Après les #include du code : un prototype peut utiliser leurs types.
    const derniereInclusion = [...code.matchAll(/^#.*$/gm)].pop();
    const position = derniereInclusion ? derniereInclusion.index + derniereInclusion[0].length : 0;
    code = `${code.slice(0, position)}\n${prototypes}\n${code.slice(position)}`;
  }
  return includes ? `${includes}\n${code}` : code;
}

async function essaiEditeur(etape: Etape, langage: LangageCours, code: string): Promise<Verdict> {
  const r = await executerEnCoulisse(moteurConsole(langage as 'python' | 'c' | 'cpp'), code, SAISIES_PAR_DEFAUT);
  return verifier(etape, contexte(langage, { code, sortie: r.sortie, erreur: r.erreur, issue: r.issue }));
}

async function essaiWeb(etape: Etape, fichiers: Fichiers, chemin = '/index.php'): Promise<Verdict> {
  // Comme l'exécution visible de OutilWeb.
  const r = await moteurPhp().requete(fichiers, 'GET', chemin, undefined, { visible: true });
  return verifier(
    etape,
    contexte('php', {
      code: fichiers['index.php'] ?? '',
      fichiers,
      sortie: r.corps,
      erreur: r.erreurs,
      issue: r.tropLong ? { statut: 'arrete' } : { statut: 'termine', codeSortie: 0 },
      url: r.url,
    }),
  );
}

function afficher(r: Resultat) {
  const tr = document.createElement('tr');
  const cellules = [
    `${r.ligne} / ${r.page}`,
    String(r.etape + 1),
    r.solution === 'ok' ? '<span class="ok">acceptée</span>' : r.solution === 'absente' ? '<span class="info">pas de solution</span>' : `<span class="ko">REFUSÉE</span><pre></pre>`,
    r.depart === 'accepte' ? '<span class="info">acceptée (à vérifier)</span>' : r.depart === 'refuse' ? '<span class="ok">refusée</span>' : '–',
    `${(r.duree / 1000).toFixed(1)} s`,
  ];
  tr.innerHTML = cellules.map((c) => `<td>${c}</td>`).join('');
  if (r.message) tr.querySelector('pre')!.textContent = r.message;
  document.getElementById('resultats')!.append(tr);
}

async function testerPage(cours: Cours, page: PageCours) {
  const langage = page.langage ?? cours.langage;
  if (langage === 'python') await moteurPython().viderConsole();
  if (langage === 'php') moteurPhp().nouvelleSession();
  // Comme dans la page : les fichiers d'une étape à l'autre gardent le travail de l'élève,
  // sauf quand l'étape fournit ses propres fichiers de départ.
  let fichiersCourants: Fichiers = { 'index.php': '<?php\n\n' };
  // Pareil pour le code de l'éditeur : une étape sans code de départ continue le code de l'étape précédente.
  let codeCourant = '';
  for (let i = 0; i < page.etapes.length; i++) {
    const etape = page.etapes[i];
    if (etape.fichiersDepart) fichiersCourants = etape.fichiersDepart;
    if (etape.codeDepart !== undefined) codeCourant = etape.codeDepart;
    if (!etape.verifier) continue;
    const debut = performance.now();
    const outil = etape.outil ?? page.outil;
    const resultat: Resultat = { ligne: cours.ligne, page: page.id, etape: i, solution: 'absente', depart: 'non-teste', duree: 0 };
    const codeDepart = codeCourant;
    const fichiersDepart = fichiersCourants;

    // Le code de départ ne doit pas suffire (sauf en console, où rien n'est tapé).
    if (outil === 'editeur') {
      const v = await essaiEditeur(etape, langage, codeDepart);
      resultat.depart = v.ok ? 'accepte' : 'refuse';
      if (!v.ok) resultat.messageDepart = v.message;
    } else if (outil === 'web') {
      const v = await essaiWeb(etape, fichiersDepart);
      resultat.depart = v.ok ? 'accepte' : 'refuse';
      if (!v.ok) resultat.messageDepart = v.message;
    }

    if (etape.solution !== undefined) {
      let v: Verdict;
      if (outil === 'console') v = await essaiConsole(etape, etape.solution);
      else if (outil === 'editeur') {
        const code = langage === 'c' || langage === 'cpp' ? completerSolutionC(etape.solution, codeDepart) : etape.solution;
        codeCourant = code;
        v = await essaiEditeur(etape, langage, code);
      }
      else if (!etape.solution.includes('\n') && !etape.solution.includes('<')) {
        // Une valeur à taper dans le formulaire GET de la page (recherche…), pas un fichier.
        const champ = /<form[^>]*method="get"[\s\S]*?<input[^>]*name="([^"]+)"/i.exec(fichiersDepart['index.php'] ?? '')?.[1] ?? 'q';
        v = await essaiWeb(etape, fichiersDepart, `/index.php?${champ}=${encodeURIComponent(etape.solution)}`);
      } else {
        const cible = etape.fichier ?? fichierCible(fichiersDepart, etape.solution);
        fichiersCourants = { ...fichiersDepart, [cible]: etape.solution };
        v = await essaiWeb(etape, fichiersCourants);
      }
      resultat.solution = v.ok ? 'ok' : 'ko';
      if (!v.ok) resultat.message = v.message ?? '(refus sans message)';
    }
    resultat.duree = performance.now() - debut;
    resultats.push(resultat);
    afficher(resultat);
  }
}

async function principal() {
  const etat = document.getElementById('etat')!;
  const cours = Object.values(COURS).filter((c) => !filtreLigne || c.ligne === filtreLigne);
  const langages = new Set(cours.flatMap((c) => c.chapitres.flatMap((ch) => ch.pages.map((p) => p.langage ?? c.langage))));
  etat.textContent = 'Chargement des moteurs…';
  await Promise.all(
    [...langages].map((l) => (l === 'php' ? moteurPhp().viderBases().then(() => moteurPhp().charger()) : moteurConsole(l).charger())),
  );
  for (const c of cours) {
    for (const chapitre of c.chapitres) {
      for (const page of chapitre.pages) {
        // ?page=listes-,dict- : préfixes séparés par des virgules.
        if (filtrePage && !filtrePage.split(',').some((f) => page.id.startsWith(f))) continue;
        etat.textContent = `Test de ${c.ligne} / ${page.id}…`;
        await testerPage(c, page);
      }
    }
  }
  const ko = resultats.filter((r) => r.solution === 'ko').length;
  const absentes = resultats.filter((r) => r.solution === 'absente').length;
  const departs = resultats.filter((r) => r.depart === 'accepte').length;
  etat.textContent = `Terminé : ${resultats.length} étapes vérifiées, ${ko} solution(s) refusée(s), ${absentes} sans solution, ${departs} code(s) de départ accepté(s).`;
  document.title = `FINI ${ko} KO`;
}

// Une leçon modifiée pendant un essai ne doit pas recharger la page ni relancer les tests.
import.meta.hot?.accept(() => {});
const fenetre = window as unknown as { __autotestLance?: boolean };
if (!fenetre.__autotestLance) {
  fenetre.__autotestLance = true;
  // Lisible depuis la console du navigateur (relecture des messages affichés aux élèves).
  (window as unknown as { __resultats: Resultat[] }).__resultats = resultats;
  lancer();
}

function lancer() {
  principal().catch((e) => {
    document.getElementById('etat')!.textContent = `Erreur : ${e instanceof Error ? e.message : String(e)}`;
    document.title = 'ERREUR';
  });
}

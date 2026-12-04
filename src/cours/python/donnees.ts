import type { Chapitre, ContexteVerification, Verificateur } from '../types';
import {
  codeEvite,
  codeUtilise,
  derniereLigne,
  echec,
  expliquerErreurPython,
  normaliser,
  regle,
  reussi,
  sansErreur,
  scenarios,
  sortieEgale,
  testsFonction,
  toutes,
} from '../verifs';

/** Chapitres 8 à 10 : les listes, le travail sur le texte, les dictionnaires. */

// ——— Outils de vérification propres à ces chapitres ———

/**
 * Relance un petit programme sans l'afficher et renvoie repr(__ldc_valeur),
 * ou null si le programme s'arrête sur une erreur.
 */
async function rejouer(ctx: ContexteVerification, programme: string): Promise<string | null> {
  const r = await ctx.executer(`${programme}\nprint('@@LDC@@' + repr(__ldc_valeur))`, []);
  const repere = r.sortie.lastIndexOf('@@LDC@@');
  if (r.issue.statut !== 'termine' || repere === -1) return null;
  return r.sortie.slice(repere + 7).trim();
}

/** La ligne tapée range une valeur dans la variable `nom` (« nom = … », pas « nom[…] = … » ni « nom == … »). */
function affecte(code: string, nom: string): boolean {
  return new RegExp(`^\\s*${nom}\\s*=(?!=)`).test(code);
}

/**
 * Ce qu'on attend d'une ligne tapée dans la console.
 * La ligne est rejouée dans un programme caché où les variables ont les valeurs prévues par la leçon :
 * le verdict ne dépend donc pas de ce que l'élève a pu taper avant.
 */
interface AttenteConsole {
  /** Variables utilisées à cette étape, avec la ligne qui leur donne leur valeur au début de l'étape. */
  variables?: Record<string, string>;
  /** Motifs que la ligne doit contenir, avec le message à afficher s'ils manquent. */
  requis?: [RegExp, string][];
  /** Motifs refusés, avec leur message. */
  interdits?: [RegExp, string][];
  /** Messages pour des erreurs Python prévisibles (motif cherché dans le message d'erreur). */
  exceptions?: [RegExp, string][];
  /** repr() du résultat attendu. */
  attendu: string;
  /** Messages pour des résultats faux prévisibles, indexés par leur repr(). */
  connus?: Record<string, string>;
}

/** Contrôles communs, avant de rejouer la ligne. null : rien à signaler. */
async function controlerLigne(ctx: ContexteVerification, a: AttenteConsole): Promise<string | false | null> {
  const variables = a.variables ?? {};
  for (const [motif, message] of a.interdits ?? []) if (motif.test(ctx.code)) return message;

  // L'élève (re)crée une variable de la leçon : on attend la suite sans rien dire, si la valeur est la bonne.
  for (const [nom, definition] of Object.entries(variables)) {
    if (!affecte(ctx.code, nom)) continue;
    if (ctx.issue?.statut === 'erreur') {
      return `Python signale une erreur : « ${derniereLigne(ctx.erreur)} ». Vérifiez les crochets, les accolades, les guillemets et les virgules.`;
    }
    const identique = await rejouer(ctx, `${ctx.code}\n__ldc_eleve = ${nom}\n${definition}\n__ldc_valeur = __ldc_eleve == ${nom}`);
    return identique === 'True' ? false : `\`${nom}\` ne contient pas les valeurs prévues. Pour repartir sur de bonnes bases, tapez exactement : \`${definition}\``;
  }

  if (ctx.issue?.statut === 'erreur') {
    for (const [nom, definition] of Object.entries(variables)) {
      if (ctx.erreur.includes(`name '${nom}' is not defined`)) {
        return `La variable \`${nom}\` n'existe pas dans la console (les variables sont effacées quand la page est rechargée). Recréez-la en tapant \`${definition}\`, puis recommencez.`;
      }
    }
    for (const [motif, message] of a.exceptions ?? []) if (motif.test(ctx.erreur)) return message;
    return `Python signale une erreur : « ${derniereLigne(ctx.erreur)} ». Lisez ce message, corrigez votre ligne, puis tapez-la de nouveau.`;
  }
  for (const [motif, message] of a.requis ?? []) if (!motif.test(ctx.code)) return message;
  return null;
}

function comparer(ctx: ContexteVerification, valeur: string | null, a: AttenteConsole, siIllisible: string): string | false | null {
  if (valeur === a.attendu) return null;
  // L'élève tape le nom d'une variable pour revoir son contenu : ce n'est pas une réponse, rien à signaler.
  if (/^\s*[A-Za-z_]\w*\s*$/.test(ctx.code) && ctx.issue?.statut !== 'erreur') return false;
  if (valeur !== null && a.connus?.[valeur]) return a.connus[valeur];
  if (/^\s*print\s*\(/.test(ctx.code)) {
    return "Dans la console, `print()` est inutile : tapez directement l'expression, et Python affiche sa valeur.";
  }
  if (valeur === null) return siIllisible;
  return `On attend \`${a.attendu}\`, mais votre ligne donne \`${valeur}\`.`;
}

/** Console : la ligne tapée est une expression, dont la valeur doit être `attendu`. */
function expression(a: AttenteConsole): Verificateur {
  return regle(async (ctx) => {
    const avant = await controlerLigne(ctx, a);
    if (avant !== null) return avant;
    const noms = Object.keys(a.variables ?? {});
    const prelude = Object.values(a.variables ?? {}).join('\n');
    const valeur = await rejouer(ctx, `${prelude}\n__ldc_valeur = (\n${ctx.code}\n)`);
    const seulement = noms.length ? `, qui n'utilise que ${noms.map((n) => `\`${n}\``).join(' et ')}` : '';
    return comparer(ctx, valeur, a, `Écrivez une seule expression, sans \`=\`${seulement} : Python affichera directement sa valeur.`);
  });
}

/** Console : la ligne tapée modifie une variable ; après elle, `controle` doit valoir `attendu`. */
function instruction(a: AttenteConsole & { controle: string }): Verificateur {
  return regle(async (ctx) => {
    const avant = await controlerLigne(ctx, a);
    if (avant !== null) return avant;
    const prelude = Object.values(a.variables ?? {}).join('\n');
    const valeur = await rejouer(ctx, `${prelude}\n${ctx.code}\n__ldc_valeur = ${a.controle}`);
    return comparer(ctx, valeur, a, 'Écrivez toute la modification sur une seule ligne.');
  });
}

/**
 * Comme testsFonction, mais compare les valeurs avec == au lieu de leur repr() :
 * deux dictionnaires égaux dont les clés ont été ajoutées dans un ordre différent sont acceptés.
 */
function testsEgalite(nom: string, cas: { appel: string; attendu: string }[]): Verificateur {
  return async (ctx) => {
    const harnais = `${ctx.code}

import json as __ldc_json
__ldc_resultats = []
for __ldc_appel, __ldc_attendu in ${JSON.stringify(cas.map((c) => [c.appel, c.attendu]))}:
    try:
        __ldc_v = eval(__ldc_appel)
        __ldc_a = eval(__ldc_attendu)
        __ldc_resultats.append(["ok", repr(__ldc_v), type(__ldc_v) is type(__ldc_a) and __ldc_v == __ldc_a])
    except Exception as __ldc_e:
        __ldc_resultats.append([type(__ldc_e).__name__, str(__ldc_e), False])
print("\\n@@LDC@@" + __ldc_json.dumps(__ldc_resultats))
`;
    const r = await ctx.executer(harnais, []);
    if (r.tropLong) return echec("Votre programme ne s'arrête pas. Y aurait-il une boucle infinie ?");
    const repere = r.sortie.lastIndexOf('@@LDC@@');
    if (repere === -1) {
      return echec(`Votre programme s'arrête sur une erreur avant que \`${nom}()\` puisse être testée : « ${derniereLigne(r.erreur)} ».${expliquerErreurPython(derniereLigne(r.erreur))}`);
    }
    const resultats = JSON.parse(r.sortie.slice(repere + 7).trim()) as [string, string, boolean][];
    for (let i = 0; i < cas.length; i++) {
      const [statut, valeur, egal] = resultats[i];
      const { appel, attendu } = cas[i];
      if (statut === 'NameError' && valeur.includes(`'${nom}'`)) {
        return echec(`Aucune fonction \`${nom}\` n'a été trouvée. Vérifiez son nom (majuscules comprises) après \`def\`.`);
      }
      if (statut !== 'ok') return echec(`\`${appel}\` provoque une erreur : \`${statut}: ${valeur}\`.${expliquerErreurPython(`${statut}: ${valeur}`)}`);
      if (!egal) {
        const oubliReturn = valeur === 'None' ? ' Avez-vous oublié `return` ?' : '';
        return echec(`\`${appel}\` devrait renvoyer \`${attendu}\`, mais votre fonction renvoie \`${valeur}\`.${oubliReturn}`);
      }
    }
    return reussi;
  };
}

// Valeurs des variables de la console, au fil des étapes.
const COURSES = "courses = ['pain', 'lait', 'beurre']";
const TEMPERATURES = 'temperatures = [18, 21, 19, 25]';
const TEMPERATURES_CORRIGEES = 'temperatures = [18, 22, 19, 25]';
const TEMPERATURES_COMPLETES = 'temperatures = [18, 22, 19, 25, 23]';
const JOURS = "jours = ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim']";
const SCORES = 'scores = [42, 17, 88, 63, 25]';
const STOCK = "stock = {'pommes': 12, 'poires': 5, 'kiwis': 0}";
const STOCK_VENTE = "stock = {'pommes': 10, 'poires': 5, 'kiwis': 0}";
const STOCK_LIVRAISON = "stock = {'pommes': 10, 'poires': 5, 'kiwis': 0, 'bananes': 6}";

// Carnets de notes utilisés par les tests de la dernière page.
const CARNET_A = "[{'nom': 'Lina', 'notes': [14, 16, 12]}, {'nom': 'Hugo', 'notes': [9, 11]}]";
const CARNET_B = "[{'nom': 'Lina', 'notes': [20, 2]}, {'nom': 'Hugo', 'notes': [13, 12]}, {'nom': 'Sami', 'notes': [8]}]";
const CARNET_EGALITE = "[{'nom': 'Zoé', 'notes': [12]}, {'nom': 'Noé', 'notes': [10, 14]}]";

const chapitreListes: Chapitre = {
  titre: 'Les listes',
  pages: [
    {
      id: 'listes-creer',
      titre: 'Ranger plusieurs valeurs',
      outil: 'console',
      etapes: [
        {
          texte: `Jusqu'ici, chaque variable contenait une seule valeur. Pour en regrouper plusieurs, Python propose les **listes** : des valeurs écrites entre crochets \`[ ]\` et séparées par des virgules.

\`\`\`python
notes = [12, 8, 15]
\`\`\`

Une liste peut contenir des nombres, des chaînes, ou les deux à la fois. Elle peut aussi être vide : \`[]\`.

Dans la console, créez une variable \`courses\` qui contient, dans cet ordre, les trois chaînes \`'pain'\`, \`'lait'\` et \`'beurre'\`.`,
          exigences: "Taper `courses = [ … ]` avec les trois chaînes, dans l'ordre.",
          verifier: instruction({
            requis: [[/^\s*courses\s*=(?!=)/, 'Commencez la ligne par `courses = `, puis écrivez la liste entre crochets.']],
            exceptions: [[/SyntaxError/, 'Python ne comprend pas cette ligne. Vérifiez que chaque mot est entre guillemets, que les éléments sont séparés par des virgules et que la liste est entourée de crochets.']],
            controle: "courses == ['pain', 'lait', 'beurre']",
            attendu: 'True',
            connus: {
              False: "Votre liste ne contient pas exactement `'pain'`, `'lait'` et `'beurre'`, dans cet ordre. Tapez `courses` pour voir ce qu'elle contient, puis recommencez.",
            },
          }),
          indices: [
            "Chaque mot est une chaîne : il lui faut ses guillemets, comme `'pain'`.",
            "Les éléments sont séparés par des virgules, et l'ensemble est entouré de crochets : `courses = ['pain', …]`.",
          ],
          solution: COURSES,
          puzzle: false,
        },
        {
          texte: `Python a rangé la liste. Pour la revoir, il suffit de taper \`courses\`.

Chaque élément occupe une position numérotée, appelée **indice**. Pour lire un élément, on écrit son indice entre crochets après le nom de la liste. Attention : le premier élément a l'indice **0**, pas 1.

\`\`\`python
notes = [12, 8, 15]
notes[0]    # donne 12
notes[1]    # donne 8
notes[2]    # donne 15
\`\`\`

Le signe \`#\` commence un **commentaire** : Python ignore tout ce qui le suit sur la ligne. Ici, les commentaires indiquent le résultat de chaque instruction.

Obtenez le dernier élément de \`courses\`, \`'beurre'\`, en écrivant son indice entre crochets.`,
          exigences: "Une expression `courses[…]` qui donne `'beurre'`.",
          verifier: expression({
            variables: { courses: COURSES },
            requis: [[/\bcourses\s*\[/, "Écrivez `courses`, suivi de l'indice entre crochets."]],
            exceptions: [[/IndexError/, "Cet indice n'existe pas. La liste contient trois éléments : leurs indices sont 0, 1 et 2."]],
            attendu: "'beurre'",
            connus: {
              "'lait'": "Vous obtenez `'lait'`, le deuxième élément. Les indices commencent à 0 : le troisième élément a donc l'indice 2.",
              "'pain'": "Vous obtenez `'pain'`, le premier élément. Le troisième a l'indice 2.",
            },
          }),
          indices: ["Comptez à partir de 0 : `'pain'` a l'indice 0, `'lait'` l'indice 1.", "`'beurre'` vient juste après `'lait'` : écrivez son indice entre les crochets, après `courses`."],
          solution: 'courses[2]',
          puzzle: false,
        },
        {
          texte: "Vous savez lire un élément à partir de son indice. Mais que se passe-t-il si l'indice dépasse la fin de la liste ?",
          qcm: {
            question: 'Avec `notes = [12, 8, 15]`, que donne `notes[3]` ?',
            choix: ['`15`, le dernier élément', '`12` : Python repart au début de la liste', 'Une erreur `IndexError`'],
            bonne: 2,
            explication:
              "La liste contient trois éléments, d'indices 0, 1 et 2 : l'indice 3 n'existe pas. Python s'arrête avec `IndexError: list index out of range`, c'est-à-dire « indice de liste hors limites ». Le dernier indice d'une liste vaut toujours sa longueur moins 1.",
          },
        },
        {
          texte: `Python accepte aussi des indices **négatifs**, qui comptent à partir de la fin : \`-1\` désigne le dernier élément, \`-2\` l'avant-dernier, et ainsi de suite.

\`\`\`python
notes = [12, 8, 15]
notes[-1]    # donne 15
notes[-3]    # donne 12
\`\`\`

C'est pratique quand on ne connaît pas la longueur de la liste.

Avec un indice négatif, obtenez l'avant-dernier élément de \`courses\`.`,
          exigences: "Une expression `courses[-…]` qui donne `'lait'`.",
          verifier: expression({
            variables: { courses: COURSES },
            requis: [[/\bcourses\s*\[\s*-/, "Utilisez un indice négatif : `courses[-…]`."]],
            exceptions: [[/IndexError/, "Cet indice n'existe pas. Avec trois éléments, les indices négatifs vont de -1 à -3."]],
            attendu: "'lait'",
            connus: {
              "'beurre'": "Vous obtenez le dernier élément, d'indice -1. L'avant-dernier est juste avant lui.",
              "'pain'": "Vous obtenez le premier élément. L'avant-dernier est juste avant le dernier, qui a l'indice -1.",
            },
          }),
          indices: ['`courses[-1]` donne le dernier élément.', "L'avant-dernier est juste avant le dernier : son indice négatif vaut un de moins que `-1`."],
          solution: 'courses[-2]',
          puzzle: false,
        },
        {
          texte: `La fonction \`len()\` (de l'anglais *length*, longueur) donne le nombre d'éléments d'une liste :

\`\`\`python
notes = [12, 8, 15]
len(notes)    # donne 3
len([])       # donne 0
\`\`\`

Puisque les indices commencent à 0, le dernier élément d'une liste a toujours l'indice \`len(liste) - 1\`.

Écrivez une expression qui donne le dernier élément de \`courses\` en calculant son indice avec \`len()\`, sans écrire \`2\` ni \`-1\` comme indice.`,
          exigences: "Une expression qui utilise `len(courses)` dans l'indice et donne `'beurre'`.",
          verifier: expression({
            variables: { courses: COURSES },
            interdits: [[/courses\s*\[\s*(2|-\s*1)\s*\]/, "Le but est de calculer l'indice avec `len(courses)`, au lieu d'écrire `2` ou `-1`."]],
            requis: [[/len\s*\(\s*courses\s*\)/, "Calculez l'indice à partir de `len(courses)`."]],
            exceptions: [[/IndexError/, "`len(courses)` vaut 3, et l'indice 3 n'existe pas. Le dernier indice vaut `len(courses) - 1`."]],
            attendu: "'beurre'",
          }),
          indices: ["`len(courses)` vaut 3, mais l'indice 3 n'existe pas.", "L'indice du dernier élément est `len(courses) - 1`.", 'Écrivez ce calcul entre les crochets, à la place d’un nombre : `courses[…]`.'],
          solution: 'courses[len(courses) - 1]',
          puzzle: false,
        },
      ],
    },
    {
      id: 'listes-modifier',
      titre: 'Modifier une liste',
      outil: 'console',
      etapes: [
        {
          texte: `Une liste n'est pas figée. Pour remplacer un élément, on range une nouvelle valeur à sa position, comme on le ferait pour une variable :

\`\`\`python
notes = [12, 8, 15]
notes[1] = 10
notes    # donne [12, 10, 15]
\`\`\`

Créez la liste \`temperatures = [18, 21, 19, 25]\`. Le thermomètre s'est trompé pour la deuxième mesure : remplacez-la par \`22\`.`,
          exigences: 'Créer la liste, puis remplacer la deuxième mesure par `22` avec `temperatures[…] = 22`.',
          verifier: instruction({
            variables: { temperatures: TEMPERATURES },
            requis: [[/temperatures\s*\[[^\]]*\]\s*=(?!=)/, 'Remplacez un élément en écrivant `temperatures[indice] = 22`.']],
            exceptions: [[/IndexError/, "Cet indice n'existe pas : la liste contient quatre mesures, d'indices 0 à 3."]],
            controle: 'temperatures',
            attendu: '[18, 22, 19, 25]',
            connus: {
              '[22, 21, 19, 25]': "Vous avez remplacé la première mesure, qui a l'indice 0. La deuxième a l'indice 1.",
              '[18, 21, 22, 25]': "Vous avez remplacé la troisième mesure, qui a l'indice 2. La deuxième a l'indice 1.",
            },
          }),
          indices: ["La deuxième mesure a l'indice 1.", 'Écrivez cet indice entre les crochets, puis `= 22` : `temperatures[…] = 22`.'],
          solution: `${TEMPERATURES}\ntemperatures[1] = 22`,
          puzzle: false,
        },
        {
          texte: `La liste vaut maintenant \`[18, 22, 19, 25]\` : tapez \`temperatures\` pour le vérifier.

Pour ajouter un élément **à la fin** d'une liste, on utilise \`append()\` :

\`\`\`python
notes = [12, 8]
notes.append(15)
notes    # donne [12, 8, 15]
\`\`\`

\`append\` s'écrit après le nom de la liste et un point. C'est une **méthode** : une fonction attachée à une valeur, qui agit sur elle. \`notes.append(15)\` n'affiche rien : la méthode modifie la liste elle-même, sans renvoyer de valeur.

Une nouvelle mesure vient d'arriver : ajoutez \`23\` à la fin de \`temperatures\`.`,
          exigences: 'Utiliser `temperatures.append(…)` pour ajouter `23`.',
          verifier: instruction({
            variables: { temperatures: TEMPERATURES_CORRIGEES },
            interdits: [
              [
                /^\s*temperatures\s*=\s*temperatures\s*\.\s*append/,
                "`append()` modifie la liste directement et renvoie `None`, une valeur spéciale qui signifie « rien ». En écrivant `temperatures = …`, vous avez remplacé votre liste par `None`. Recréez-la avec `temperatures = [18, 22, 19, 25]`, puis tapez seulement `temperatures.append(23)`.",
              ],
            ],
            requis: [[/temperatures\s*\.\s*append\s*\(/, 'Utilisez la méthode `append()` : `temperatures.append(…)`.']],
            controle: 'temperatures',
            attendu: '[18, 22, 19, 25, 23]',
          }),
          indices: ['La méthode s’écrit après la liste et un point : `temperatures.append(…)`.', 'Entre les parenthèses, mettez la valeur à ajouter.'],
          solution: 'temperatures.append(23)',
          puzzle: false,
        },
        {
          texte: `Vous avez utilisé \`in\` avec les chaînes, dans la fonction \`compter_voyelles\`. Il fonctionne aussi avec les listes, et répond par \`True\` (vrai) ou \`False\` (faux) :

\`\`\`python
8 in [12, 8, 15]    # donne True
9 in [12, 8, 15]    # donne False
\`\`\`

\`True\` et \`False\` sont les deux valeurs que peut prendre une condition. C'est cette valeur que \`if\` examine pour décider.

Demandez à Python si la valeur \`19\` fait partie de \`temperatures\`.`,
          exigences: 'Une expression avec `in` et `temperatures`, qui donne `True`.',
          verifier: expression({
            variables: { temperatures: TEMPERATURES_COMPLETES },
            requis: [[/\bin\s+temperatures\b/, 'Écrivez la valeur cherchée, puis `in`, puis `temperatures`.']],
            interdits: [[/['"]19['"]/, 'Les mesures sont des nombres : écrivez `19` sans guillemets.']],
            attendu: 'True',
            connus: { False: 'Python répond `False` : cette valeur ne fait pas partie de la liste. Vérifiez que vous cherchez bien le nombre `19`.' },
          }),
          indices: ['La valeur cherchée vient avant `in`, la liste après.', 'La valeur cherchée est le nombre `19`, écrit sans guillemets.'],
          solution: '19 in temperatures',
          puzzle: false,
        },
        {
          texte: `Pour les listes de nombres, Python fournit trois fonctions très utiles :

- \`sum(liste)\` : la somme des éléments
- \`min(liste)\` : le plus petit élément
- \`max(liste)\` : le plus grand élément

\`\`\`python
notes = [12, 8, 15]
sum(notes)    # donne 35
max(notes)    # donne 15
\`\`\`

Calculez la moyenne des températures : leur somme divisée par leur nombre. Utilisez \`sum()\` et \`len()\` plutôt que d'écrire les valeurs vous-même.`,
          exigences: 'Une expression qui utilise `sum(temperatures)` et `len(temperatures)`, et donne `21.4`.',
          verifier: expression({
            variables: { temperatures: TEMPERATURES_COMPLETES },
            requis: [
              [/sum\s*\(\s*temperatures\s*\)/, 'Calculez la somme avec `sum(temperatures)`.'],
              [/len\s*\(\s*temperatures\s*\)/, 'Obtenez le nombre de mesures avec `len(temperatures)`.'],
            ],
            attendu: '21.4',
            connus: { '21': 'Vous avez utilisé la division entière `//`, qui supprime la partie décimale. Pour une moyenne, utilisez `/`.' },
          }),
          indices: ['La somme : `sum(temperatures)`. Le nombre de mesures : `len(temperatures)`.', 'Divisez la somme par le nombre de mesures avec `/`.'],
          solution: 'sum(temperatures) / len(temperatures)',
          puzzle: false,
        },
        {
          texte: `L'écart entre la température la plus haute et la plus basse s'appelle l'**amplitude**.

Calculez l'amplitude de \`temperatures\` avec \`max()\` et \`min()\`.`,
          exigences: 'Une expression avec `max()` et `min()` qui donne `7`.',
          verifier: expression({
            variables: { temperatures: TEMPERATURES_COMPLETES },
            requis: [
              [/max\s*\(\s*temperatures\s*\)/, 'Utilisez `max(temperatures)` pour la température la plus haute.'],
              [/min\s*\(\s*temperatures\s*\)/, 'Utilisez `min(temperatures)` pour la température la plus basse.'],
            ],
            attendu: '7',
            connus: { '-7': 'Le résultat est négatif : écrivez la plus haute température en premier, puis retirez la plus basse.' },
          }),
          indices: ['Il faut retirer la plus petite valeur de la plus grande.', '`max(temperatures)` donne la température la plus haute, `min(temperatures)` la plus basse.'],
          solution: 'max(temperatures) - min(temperatures)',
          puzzle: false,
        },
      ],
    },
    {
      id: 'listes-parcourir',
      titre: 'Parcourir une liste',
      outil: 'editeur',
      etapes: [
        {
          texte: `La boucle \`for\` ne sert pas seulement avec \`range()\` : elle peut parcourir directement une liste, élément par élément, du premier au dernier.

\`\`\`python
prenoms = ['Lina', 'Hugo', 'Sami']
for prenom in prenoms:
    print('Bonjour', prenom)
\`\`\`

À chaque tour, la variable \`prenom\` prend la valeur de l'élément suivant. Son nom est libre ; on choisit souvent le singulier du nom de la liste.

Complétez le programme pour qu'il affiche chaque article de \`courses\` précédé d'un tiret, un par ligne :

\`\`\`texte
- pain
- lait
- beurre
\`\`\``,
          exigences: 'Afficher chaque élément de `courses` sous la forme `- article`, avec une boucle `for`.',
          codeDepart: `${COURSES}\n`,
          verifier: toutes(
            sansErreur(),
            codeUtilise(/\bfor\s+\w+\s+in\s+courses\b/, 'Parcourez la liste avec une boucle `for … in courses:`.'),
            sortieEgale('- pain\n- lait\n- beurre'),
            regle(async (ctx) => {
              // Avec une autre liste, l'affichage doit suivre : des print() écrits à la main ne suffisent pas.
              const ligne = /^courses\s*=.*$/m;
              if (!ligne.test(ctx.code)) return null;
              const r = await ctx.executer(ctx.code.replace(ligne, "courses = ['riz', 'thé', 'sel']"), []);
              if (r.issue.statut !== 'termine') return null;
              return normaliser(r.sortie) === '- riz\n- thé\n- sel'
                ? null
                : "Votre programme doit fonctionner avec n'importe quelle liste : affichez la variable de la boucle dans le `print()`, au lieu d'écrire les articles vous-même.";
            }),
          ),
          indices: ['La boucle commence par `for article in courses:`.', "Dans la boucle, indentée de 4 espaces : `print('-', article)`."],
          solution: `${COURSES}\nfor article in courses:\n    print('-', article)`,
        },
        {
          texte: `Comme avec \`range()\`, on peut accumuler un résultat au fil de la boucle. Voici le principe de \`sum()\`, écrit à la main :

\`\`\`python
somme = 0
for nombre in [4, 10, 6]:
    somme = somme + nombre
print(somme)    # affiche 20
\`\`\`

Écrivez une fonction \`total(nombres)\` qui renvoie la somme des nombres de la liste reçue, **sans** utiliser \`sum()\`.`,
          exigences: '`total([4, 10, 6])` renvoie `20` et `total([])` renvoie `0`, sans utiliser `sum()`.',
          codeDepart: 'def total(nombres):\n    \n\nprint(total([4, 10, 6]))\n',
          verifier: toutes(
            codeEvite(/\bsum\s*\(/, "N'utilisez pas `sum()` ici : le but est d'écrire la boucle vous-même."),
            testsFonction('total', [
              { appel: 'total([4, 10, 6])', attendu: '20' },
              { appel: 'total([])', attendu: '0' },
              { appel: 'total([-3, 3, 7])', attendu: '7' },
              { appel: 'total([5])', attendu: '5' },
            ]),
          ),
          indices: [
            'Créez une variable `somme = 0` au début de la fonction.',
            'Dans une boucle `for nombre in nombres:`, ajoutez chaque nombre à `somme`.',
            "Le `return somme` vient après la boucle, aligné avec le `for` : placé dans la boucle, il arrêterait la fonction dès le premier tour.",
          ],
          solution: 'def total(nombres):\n    somme = 0\n    for nombre in nombres:\n        somme = somme + nombre\n    return somme\n\nprint(total([4, 10, 6]))',
        },
        {
          texte: `Même principe pour trouver le plus grand élément : une variable garde le plus grand nombre rencontré jusqu'ici, et chaque élément lui est comparé.

Réfléchissez bien à la valeur de départ de cette variable. Que se passerait-il si elle valait 0 et que la liste ne contenait que des nombres négatifs ?

Écrivez une fonction \`plus_grand(nombres)\` qui renvoie le plus grand nombre d'une liste non vide, sans utiliser \`max()\`.`,
          exigences: '`plus_grand([3, 9, 2])` renvoie `9` et `plus_grand([-5, -2, -8])` renvoie `-2`, sans `max()` ni tri.',
          codeDepart: 'def plus_grand(nombres):\n    \n\nprint(plus_grand([3, 9, 2]))\n',
          verifier: toutes(
            codeEvite(/\bmax\s*\(|\bsorted\s*\(|\.sort\s*\(/, "Pas de `max()` ni de tri ici : parcourez la liste avec une boucle et comparez."),
            testsFonction('plus_grand', [
              { appel: 'plus_grand([3, 9, 2])', attendu: '9' },
              { appel: 'plus_grand([-5, -2, -8])', attendu: '-2' },
              { appel: 'plus_grand([7])', attendu: '7' },
              { appel: 'plus_grand([1, 2, 3])', attendu: '3' },
              { appel: 'plus_grand([4, 4, 1])', attendu: '4' },
            ]),
          ),
          indices: [
            "Gardez dans une variable `maxi` le plus grand nombre vu jusqu'ici.",
            'Ne partez pas de 0 : partez du premier élément, `nombres[0]`, qui fait forcément partie de la liste.',
            'Dans la boucle, si `nombre > maxi`, alors `maxi` prend la valeur `nombre`.',
          ],
          solution:
            'def plus_grand(nombres):\n    maxi = nombres[0]\n    for nombre in nombres:\n        if nombre > maxi:\n            maxi = nombre\n    return maxi\n\nprint(plus_grand([3, 9, 2]))',
        },
        {
          texte: `Autre modèle de boucle à connaître : **compter** les éléments qui remplissent une condition. Vous l'avez déjà fait avec \`compter_voyelles\` : un compteur part de 0, et on lui ajoute 1 seulement quand la condition du \`if\` est vraie.

Écrivez une fonction \`nombre_admis(notes)\` qui renvoie combien de notes de la liste sont supérieures ou égales à 10.`,
          exigences: '`nombre_admis([12, 8, 10, 15])` renvoie `3` : la note 10 compte.',
          codeDepart: 'def nombre_admis(notes):\n    \n\nprint(nombre_admis([12, 8, 10, 15]))\n',
          verifier: testsFonction('nombre_admis', [
            { appel: 'nombre_admis([12, 8, 10, 15])', attendu: '3' },
            { appel: 'nombre_admis([])', attendu: '0' },
            { appel: 'nombre_admis([9, 9.5, 2])', attendu: '0' },
            { appel: 'nombre_admis([10])', attendu: '1' },
            { appel: 'nombre_admis([20, 19])', attendu: '2' },
          ]),
          indices: [
            'Créez un compteur `admis = 0` avant la boucle.',
            'Dans la boucle : `if note >= 10:`, puis ajoutez 1 au compteur.',
            'Renvoyez le compteur après la boucle.',
          ],
          solution:
            'def nombre_admis(notes):\n    admis = 0\n    for note in notes:\n        if note >= 10:\n            admis = admis + 1\n    return admis\n\nprint(nombre_admis([12, 8, 10, 15]))',
        },
      ],
    },
    {
      id: 'listes-tranches',
      titre: 'Tranches et tri',
      outil: 'console',
      etapes: [
        {
          texte: `Une **tranche** extrait un morceau d'une liste. On écrit deux indices séparés par un deux-points : \`liste[debut:fin]\`. Comme avec \`range()\`, l'élément d'indice \`fin\` est **exclu**.

\`\`\`python
lettres = ['a', 'b', 'c', 'd', 'e']
lettres[1:3]    # donne ['b', 'c']
lettres[0:4]    # donne ['a', 'b', 'c', 'd']
\`\`\`

Une tranche est une nouvelle liste : la liste d'origine n'est pas modifiée.

Créez la liste des jours de la semaine (vous pouvez copier cette ligne) :

\`\`\`python
${JOURS}
\`\`\`

Puis, avec une tranche, obtenez la liste des jours du mardi au jeudi inclus.`,
          exigences: "Une tranche de `jours` qui donne `['mar', 'mer', 'jeu']`.",
          verifier: expression({
            variables: { jours: JOURS },
            requis: [[/jours\s*\[[^\]]*:/, 'Utilisez une tranche : `jours[debut:fin]`.']],
            attendu: "['mar', 'mer', 'jeu']",
            connus: {
              "['mar', 'mer']": "Il manque le jeudi : l'élément d'indice `fin` est exclu. Prenez l'indice suivant.",
              "['lun', 'mar', 'mer']": "Vous commencez au lundi, d'indice 0. Le mardi a l'indice 1.",
              "['lun', 'mar', 'mer', 'jeu']": "Vous commencez au lundi, d'indice 0. Le mardi a l'indice 1.",
              "['mar', 'mer', 'jeu', 'ven']": "Vous allez jusqu'au vendredi. L'élément d'indice `fin` est exclu : le jeudi a l'indice 3, il faut donc s'arrêter à 4.",
            },
          }),
          indices: ["Le mardi a l'indice 1, le jeudi l'indice 3.", 'La fin est exclue : l’indice de fin doit donc être celui du jour qui suit le jeudi.'],
          solution: `${JOURS}\njours[1:4]`,
          puzzle: false,
        },
        {
          texte: `On peut omettre l'un des deux indices :

- sans début, la tranche part du premier élément : \`jours[:2]\` donne \`['lun', 'mar']\`
- sans fin, elle va jusqu'au dernier : \`jours[4:]\` donne \`['ven', 'sam', 'dim']\`

Les indices négatifs fonctionnent aussi dans les tranches.

Obtenez la liste des jours du week-end, \`['sam', 'dim']\`, avec un indice de début négatif et sans indice de fin.`,
          exigences: "Une tranche de la forme `jours[-…:]` qui donne `['sam', 'dim']`.",
          verifier: expression({
            variables: { jours: JOURS },
            requis: [[/jours\s*\[\s*-\s*\d+\s*:\s*\]/, 'Utilisez un indice de début négatif, sans indice de fin : `jours[-…:]`.']],
            attendu: "['sam', 'dim']",
            connus: {
              "['dim']": 'Vous obtenez seulement le dernier jour. Partez un jour plus tôt.',
              "['ven', 'sam', 'dim']": 'Vous obtenez trois jours. Partez un jour plus tard.',
            },
          }),
          indices: ["Le samedi est l'avant-dernier jour : son indice négatif est -2.", 'Écrivez cet indice avant le deux-points, et rien après.'],
          solution: 'jours[-2:]',
          puzzle: false,
        },
        {
          texte: 'Comparez bien un indice seul et une tranche.',
          qcm: {
            question: 'Avec `nombres = [10, 20, 30, 40]`, que donne `nombres[1:2]` ?',
            choix: ['`20`', '`[20]`', '`[20, 30]`'],
            bonne: 1,
            explication:
              "La tranche va de l'indice 1 inclus à l'indice 2 exclu : elle contient un seul élément, `20`. Mais une tranche est toujours une liste, d'où les crochets : `[20]`. À l'inverse, `nombres[1]` donne l'élément lui-même : `20`.",
          },
        },
        {
          texte: `Pour trier une liste, Python offre deux possibilités :

- \`sorted(liste)\` renvoie une **nouvelle** liste triée, sans toucher à l'originale
- \`liste.sort()\` trie la liste elle-même, et ne renvoie rien

\`\`\`python
notes = [12, 8, 15]
sorted(notes)    # donne [8, 12, 15]
notes            # toujours [12, 8, 15]
notes.sort()
notes            # maintenant [8, 12, 15]
\`\`\`

Les deux trient du plus petit au plus grand. Pour l'ordre inverse, ajoutez \`reverse=True\` dans les parenthèses : \`sorted(notes, reverse=True)\`.

Créez la liste \`${SCORES}\`. Puis, sans modifier \`scores\`, obtenez ses valeurs triées de la plus grande à la plus petite.`,
          exigences: 'Utiliser `sorted()` avec `reverse=True` pour obtenir `[88, 63, 42, 25, 17]`.',
          verifier: expression({
            variables: { scores: SCORES },
            interdits: [[/\.\s*sort\s*\(/, '`scores.sort()` modifie la liste. Ici, `scores` doit rester intacte : utilisez `sorted()`, qui renvoie une nouvelle liste.']],
            requis: [[/\bsorted\s*\(/, 'Utilisez `sorted()`.']],
            attendu: '[88, 63, 42, 25, 17]',
            connus: { '[17, 25, 42, 63, 88]': 'La liste est triée du plus petit au plus grand. Ajoutez `reverse=True` dans les parenthèses de `sorted()`.' },
          }),
          indices: ['`sorted(scores)` trie du plus petit au plus grand.', 'Pour l’ordre inverse, ajoutez `reverse=True` dans les parenthèses, après `scores` et une virgule.'],
          solution: `${SCORES}\nsorted(scores, reverse=True)`,
          puzzle: false,
        },
        {
          texte: `\`sorted(scores, reverse=True)\` produit une liste : vous pouvez donc en prendre directement une tranche, en ajoutant les crochets juste après la parenthèse fermante.

Obtenez les trois meilleurs scores, du meilleur au moins bon, en une seule expression.`,
          exigences: 'Combiner `sorted()` et une tranche pour obtenir `[88, 63, 42]`.',
          verifier: expression({
            variables: { scores: SCORES },
            requis: [
              [/\bsorted\s*\(/, 'Triez la liste avec `sorted()`.'],
              [/\[\s*-?\d*\s*:\s*-?\d*\s*\]/, 'Prenez une tranche de la liste triée, avec des crochets juste après `sorted(…)`.'],
            ],
            attendu: '[88, 63, 42]',
            connus: {
              '[42, 63, 88]': 'Ce sont les bons scores, mais dans le mauvais ordre : on les veut du meilleur au moins bon.',
              '[17, 25, 42]': "Ce sont les trois plus faibles scores. Triez du plus grand au plus petit avant d'extraire la tranche.",
              '[88, 63]': 'Il manque un score : la fin de la tranche est exclue.',
            },
          }),
          indices: [
            'Partez de `sorted(scores, reverse=True)`.',
            'Les trois premiers éléments forment une tranche sans indice de début, qui s’arrête avant l’indice 3.',
            'Les crochets de la tranche se placent juste après la parenthèse fermante de `sorted(…)`.',
          ],
          solution: 'sorted(scores, reverse=True)[:3]',
          puzzle: false,
        },
      ],
    },
    {
      id: 'listes-construire',
      titre: 'Construire une nouvelle liste',
      outil: 'editeur',
      etapes: [
        {
          texte: `Une liste peut aussi se construire au fur et à mesure : on part d'une liste vide, puis on ajoute un élément à chaque tour de boucle avec \`append()\`.

\`\`\`python
carres = []
for i in range(1, 6):
    carres.append(i * i)
print(carres)    # affiche [1, 4, 9, 16, 25]
\`\`\`

On retrouve le modèle de la somme : une valeur de départ avant la boucle (ici, une liste vide), une mise à jour dans la boucle, et le résultat après.

Écrivez une fonction \`doubler(nombres)\` qui renvoie une **nouvelle** liste contenant le double de chaque nombre, dans le même ordre.`,
          exigences: '`doubler([1, 2, 3])` renvoie `[2, 4, 6]` et `doubler([])` renvoie `[]`.',
          codeDepart: 'def doubler(nombres):\n    \n\nprint(doubler([1, 2, 3]))\n',
          verifier: testsFonction('doubler', [
            { appel: 'doubler([1, 2, 3])', attendu: '[2, 4, 6]' },
            { appel: 'doubler([])', attendu: '[]' },
            { appel: 'doubler([-4, 0, 5])', attendu: '[-8, 0, 10]' },
            { appel: 'doubler([7, 7])', attendu: '[14, 14]' },
          ]),
          indices: [
            'Commencez par `resultat = []`.',
            'Dans une boucle `for nombre in nombres:`, ajoutez `nombre * 2` avec `resultat.append(…)`.',
            'Renvoyez `resultat` après la boucle.',
          ],
          solution: 'def doubler(nombres):\n    resultat = []\n    for nombre in nombres:\n        resultat.append(nombre * 2)\n    return resultat\n\nprint(doubler([1, 2, 3]))',
        },
        {
          texte: `En plaçant le \`append()\` sous un \`if\`, on ne garde que certains éléments. On dit qu'on **filtre** la liste :

\`\`\`python
notes = [12, 8, 15, 6]
basses = []
for note in notes:
    if note < 10:
        basses.append(note)
print(basses)    # affiche [8, 6]
\`\`\`

Écrivez une fonction \`positifs(nombres)\` qui renvoie la liste des nombres strictement positifs (plus grands que 0), dans leur ordre d'origine.`,
          exigences: '`positifs([3, -1, 0, 7, -5])` renvoie `[3, 7]` : 0 n\'est pas strictement positif.',
          codeDepart: 'def positifs(nombres):\n    \n\nprint(positifs([3, -1, 0, 7, -5]))\n',
          verifier: testsFonction('positifs', [
            { appel: 'positifs([3, -1, 0, 7, -5])', attendu: '[3, 7]' },
            { appel: 'positifs([-2, -8])', attendu: '[]' },
            { appel: 'positifs([])', attendu: '[]' },
            { appel: 'positifs([1, 2])', attendu: '[1, 2]' },
            { appel: 'positifs([0])', attendu: '[]' },
          ]),
          indices: [
            'Même structure que `doubler`, avec un `if` dans la boucle.',
            'La condition est `nombre > 0` : avec `>=`, le 0 serait gardé.',
            'Sous le `if`, ajoutez `nombre` tel quel à la nouvelle liste.',
          ],
          solution:
            'def positifs(nombres):\n    resultat = []\n    for nombre in nombres:\n        if nombre > 0:\n            resultat.append(nombre)\n    return resultat\n\nprint(positifs([3, -1, 0, 7, -5]))',
        },
        {
          texte: `Les listes permettent aussi de garder tout ce qu'un utilisateur a saisi, quand on ne sait pas à l'avance combien de valeurs il va donner.

Écrivez un programme qui demande des notes une par une, jusqu'à ce que l'utilisateur valide une ligne vide (il appuie sur Entrée sans rien taper). Le programme affiche ensuite la moyenne des notes saisies :

\`\`\`texte
Note : 12
Note : 8
Note : 16
Note :
Moyenne : 12.0
\`\`\`

Vous pouvez supposer qu'au moins une note est saisie.`,
          exigences: 'Ranger les notes dans une liste jusqu’à une ligne vide, puis afficher leur moyenne.',
          codeDepart: 'notes = []\n',
          verifier: toutes(
            codeUtilise(/\.append\s*\(/, 'Rangez chaque note dans la liste `notes` avec `append()`.'),
            scenarios([
              {
                entrees: ['12', '8', '16', ''],
                contient: [/\b12(\.0)?\s*$/],
                message: 'Avec les notes 12, 8 et 16, la dernière ligne affichée doit se terminer par la moyenne, 12.0.',
              },
              { entrees: ['15', ''], contient: [/\b15(\.0)?\s*$/], message: 'Avec une seule note, 15, la dernière ligne affichée doit se terminer par 15.0.' },
              {
                entrees: ['9', '10', ''],
                contient: [/\b9\.5\s*$/],
                message: 'Avec les notes 9 et 10, la moyenne vaut 9.5. Utilisez bien la division `/` et non `//`.',
              },
            ]),
          ),
          indices: [
            "Avant la boucle, rangez une première réponse de `input()` dans une variable `saisie`, puis répétez avec `while saisie != '':`.",
            'Dans la boucle : ajoutez `int(saisie)` à la liste, puis demandez la saisie suivante.',
            'Après la boucle, affichez `sum(notes) / len(notes)`.',
          ],
          solution:
            "notes = []\nsaisie = input('Note : ')\nwhile saisie != '':\n    notes.append(int(saisie))\n    saisie = input('Note : ')\nprint('Moyenne :', sum(notes) / len(notes))",
        },
      ],
    },
    {
      id: 'listes-imbriquees',
      titre: 'Boucles imbriquées',
      outil: 'editeur',
      etapes: [
        {
          texte: `Une boucle peut en contenir une autre. Pour **chaque** tour de la boucle extérieure, la boucle intérieure fait **tous** ses tours :

\`\`\`python
couleurs = ['rouge', 'bleu']
tailles = ['S', 'M', 'L']
for couleur in couleurs:
    for taille in tailles:
        print(couleur, taille)
\`\`\`

Ce programme affiche six lignes : \`rouge S\`, \`rouge M\`, \`rouge L\`, puis \`bleu S\`, \`bleu M\` et \`bleu L\`. Le second \`for\` est indenté sous le premier, et le \`print\` sous le second.

Écrivez une fonction \`menus(entrees, plats)\` qui renvoie la liste de tous les menus possibles, chacun sous la forme \`'entrée + plat'\`, dans cet ordre :

\`\`\`python
menus(['soupe', 'salade'], ['poisson', 'pâtes'])
# ['soupe + poisson', 'soupe + pâtes', 'salade + poisson', 'salade + pâtes']
\`\`\``,
          exigences: "Pour chaque entrée, dans l'ordre, tous les plats : `'soupe + poisson'`, `'soupe + pâtes'`, puis `'salade + poisson'`…",
          codeDepart: "def menus(entrees, plats):\n    \n\nprint(menus(['soupe', 'salade'], ['poisson', 'pâtes']))\n",
          verifier: testsFonction('menus', [
            {
              appel: "menus(['soupe', 'salade'], ['poisson', 'pâtes'])",
              attendu: "['soupe + poisson', 'soupe + pâtes', 'salade + poisson', 'salade + pâtes']",
            },
            { appel: "menus(['oeuf'], ['steak', 'tofu', 'curry'])", attendu: "['oeuf + steak', 'oeuf + tofu', 'oeuf + curry']" },
            { appel: "menus([], ['steak'])", attendu: '[]' },
            { appel: "menus(['melon', 'radis'], ['gratin'])", attendu: "['melon + gratin', 'radis + gratin']" },
          ]),
          indices: [
            "Partez d'une liste vide `resultat = []`.",
            'La boucle extérieure parcourt `entrees`, la boucle intérieure parcourt `plats`.',
            "Dans la boucle intérieure : `resultat.append(entree + ' + ' + plat)`.",
          ],
          solution:
            "def menus(entrees, plats):\n    resultat = []\n    for entree in entrees:\n        for plat in plats:\n            resultat.append(entree + ' + ' + plat)\n    return resultat\n\nprint(menus(['soupe', 'salade'], ['poisson', 'pâtes']))",
        },
        {
          texte: `Une liste peut contenir d'autres listes. C'est une façon simple de représenter un tableau, ligne par ligne. Entre crochets, Python permet d'aller à la ligne, ce qui rend le tableau plus lisible :

\`\`\`python
plateau = [
    ['X', 'O', 'X'],
    [' ', 'X', 'O'],
    ['O', ' ', 'X'],
]
plateau[1]       # la deuxième ligne : [' ', 'X', 'O']
plateau[1][2]    # dans cette ligne, l'élément d'indice 2 : 'O'
\`\`\`

Pour passer en revue toutes les cases, on utilise deux boucles : la première parcourt les lignes, la seconde les cases de chaque ligne.

Écrivez une fonction \`compter(plateau, symbole)\` qui renvoie le nombre de cases du plateau qui contiennent \`symbole\`. Les lignes n'ont pas forcément toutes la même longueur.`,
          exigences: "Avec le plateau du programme, `compter(grille, 'X')` renvoie `4` et `compter(grille, 'O')` renvoie `3`.",
          codeDepart:
            "def compter(plateau, symbole):\n    \n\ngrille = [\n    ['X', 'O', 'X'],\n    [' ', 'X', 'O'],\n    ['O', ' ', 'X'],\n]\nprint(compter(grille, 'X'))\n",
          verifier: testsFonction('compter', [
            { appel: "compter([['X', 'O', 'X'], [' ', 'X', 'O'], ['O', ' ', 'X']], 'X')", attendu: '4' },
            { appel: "compter([['X', 'O', 'X'], [' ', 'X', 'O'], ['O', ' ', 'X']], 'O')", attendu: '3' },
            { appel: "compter([['O', 'O'], ['O', 'O']], 'X')", attendu: '0' },
            { appel: "compter([['X'], ['X', 'X', 'X'], []], 'X')", attendu: '4' },
            { appel: "compter([], 'X')", attendu: '0' },
          ]),
          indices: [
            'Un compteur à 0, puis une boucle `for ligne in plateau:`.',
            'Dans cette boucle, une seconde boucle : `for case in ligne:`.',
            'Si `case == symbole`, ajoutez 1 au compteur. Renvoyez-le après les deux boucles.',
          ],
          solution:
            'def compter(plateau, symbole):\n    nombre = 0\n    for ligne in plateau:\n        for case in ligne:\n            if case == symbole:\n                nombre = nombre + 1\n    return nombre',
        },
        {
          texte: `Parfois, on a besoin des indices plutôt que des éléments. \`range(len(liste))\` produit justement tous les indices d'une liste :

\`\`\`python
fruits = ['kiwi', 'poire', 'melon']
for i in range(len(fruits)):
    print(i, fruits[i])    # 0 kiwi, puis 1 poire, puis 2 melon
\`\`\`

Avec les indices, on peut comparer chaque élément à tous ceux **qui le suivent** : la boucle intérieure commence juste après l'élément en cours, à \`i + 1\`.

\`\`\`python
for i in range(len(fruits)):
    for j in range(i + 1, len(fruits)):
        print(fruits[i], 'et', fruits[j])
\`\`\`

Ce programme affiche \`kiwi et poire\`, \`kiwi et melon\`, puis \`poire et melon\`. Chaque paire n'est examinée qu'une fois, et aucun élément n'est comparé à lui-même.

Écrivez une fonction \`a_des_doublons(liste)\` qui renvoie \`True\` si au moins une valeur apparaît plusieurs fois dans la liste, et \`False\` sinon.`,
          exigences: '`a_des_doublons([3, 1, 4, 1, 5])` renvoie `True`, `a_des_doublons([3, 1, 4])` renvoie `False`.',
          codeDepart: 'def a_des_doublons(liste):\n    \n\nprint(a_des_doublons([3, 1, 4, 1, 5]))\n',
          verifier: testsFonction('a_des_doublons', [
            { appel: 'a_des_doublons([3, 1, 4, 1, 5])', attendu: 'True' },
            { appel: 'a_des_doublons([3, 1, 4])', attendu: 'False' },
            { appel: 'a_des_doublons([])', attendu: 'False' },
            { appel: 'a_des_doublons([7])', attendu: 'False' },
            { appel: "a_des_doublons(['a', 'b', 'b'])", attendu: 'True' },
            { appel: 'a_des_doublons([1, 2, 3, 4, 1])', attendu: 'True' },
          ]),
          indices: [
            'Deux boucles sur les indices : `for i in range(len(liste)):`, puis `for j in range(i + 1, len(liste)):`.',
            'Si `liste[i] == liste[j]`, vous avez trouvé un doublon : renvoyez `True` immédiatement.',
            "Si les deux boucles se terminent sans rien trouver, il n'y a pas de doublon : `return False`, après les boucles.",
          ],
          solution:
            'def a_des_doublons(liste):\n    for i in range(len(liste)):\n        for j in range(i + 1, len(liste)):\n            if liste[i] == liste[j]:\n                return True\n    return False',
        },
      ],
    },
  ],
};

const chapitreTexte: Chapitre = {
  titre: 'Travailler avec le texte',
  pages: [
    {
      id: 'texte-caracteres',
      titre: "Les caractères d'un texte",
      outil: 'editeur',
      etapes: [
        {
          texte: `Une chaîne de caractères se manipule en grande partie comme une liste de caractères. Les indices, \`len()\` et les tranches fonctionnent de la même façon :

\`\`\`python
mot = 'Python'
mot[0]      # 'P'
mot[-1]     # 'n'
len(mot)    # 6
mot[1:4]    # 'yth'
\`\`\`

Une tranche de chaîne donne une chaîne, pas une liste. Les espaces et la ponctuation comptent comme des caractères : \`len('à toi !')\` vaut \`7\`.

Écrivez une fonction \`initiales(prenom, nom)\` qui renvoie la première lettre du prénom et la première lettre du nom, chacune suivie d'un point. Par exemple, \`initiales('Ada', 'Lovelace')\` renvoie \`'A.L.'\`.`,
          exigences: "`initiales('Ada', 'Lovelace')` renvoie `'A.L.'`.",
          codeDepart: "def initiales(prenom, nom):\n    \n\nprint(initiales('Ada', 'Lovelace'))\n",
          verifier: testsFonction('initiales', [
            { appel: "initiales('Ada', 'Lovelace')", attendu: "'A.L.'" },
            { appel: "initiales('Alan', 'Turing')", attendu: "'A.T.'" },
            { appel: "initiales('Grace', 'Hopper')", attendu: "'G.H.'" },
            { appel: "initiales('jean', 'moulin')", attendu: "'j.m.'" },
          ]),
          indices: ['La première lettre de `prenom` est `prenom[0]`.', "Collez les morceaux avec `+` : la lettre du prénom, `'.'`, la lettre du nom, puis encore `'.'`."],
          solution: "def initiales(prenom, nom):\n    return prenom[0] + '.' + nom[0] + '.'\n\nprint(initiales('Ada', 'Lovelace'))",
        },
        {
          texte: 'Il existe pourtant une différence importante entre une chaîne et une liste.',
          qcm: {
            question: `Que se passe-t-il quand on exécute ces deux lignes ?

\`\`\`python
mot = 'gare'
mot[0] = 'p'
\`\`\``,
            choix: ["`mot` vaut maintenant `'pare'`", "`mot` vaut maintenant `'pgare'`", 'Python affiche une erreur'],
            bonne: 2,
            explication:
              "Python répond `TypeError: 'str' object does not support item assignment` : on ne peut pas modifier un caractère d'une chaîne. Une chaîne, une fois créée, ne change plus. Pour obtenir un texte différent, on en **construit un nouveau**, par exemple `'p' + mot[1:]`, qui donne `'pare'`.",
          },
        },
        {
          texte: `Construire une nouvelle chaîne caractère par caractère suit le même modèle qu'une liste : on part de la chaîne vide \`''\`, et on lui ajoute un morceau à chaque tour de boucle.

\`\`\`python
resultat = ''
for lettre in 'abc':
    resultat = resultat + lettre + lettre
print(resultat)    # affiche aabbcc
\`\`\`

L'ordre des morceaux dans l'addition compte : \`resultat + lettre\` ajoute la lettre à la fin, tandis que \`lettre + resultat\` l'ajoute au début.

Écrivez une fonction \`inverser(texte)\` qui renvoie le texte écrit à l'envers : \`inverser('Bonjour')\` renvoie \`'ruojnoB'\`.`,
          exigences: "`inverser('Bonjour')` renvoie `'ruojnoB'` et `inverser('')` renvoie `''`.",
          codeDepart: "def inverser(texte):\n    \n\nprint(inverser('Bonjour'))\n",
          verifier: testsFonction('inverser', [
            { appel: "inverser('Bonjour')", attendu: "'ruojnoB'" },
            { appel: "inverser('ab')", attendu: "'ba'" },
            { appel: "inverser('')", attendu: "''" },
            { appel: "inverser('a')", attendu: "'a'" },
            { appel: "inverser('été 2024')", attendu: "'4202 été'" },
          ]),
          indices: [
            "Partez de `resultat = ''`.",
            'Pour chaque lettre, ajoutez-la **au début** de `resultat` : `resultat = lettre + resultat`.',
            'Renvoyez `resultat` après la boucle.',
          ],
          solution: "def inverser(texte):\n    resultat = ''\n    for lettre in texte:\n        resultat = lettre + resultat\n    return resultat\n\nprint(inverser('Bonjour'))",
        },
        {
          texte: `Un exercice tiré du jeu du pendu. Le joueur doit deviner un mot en proposant des lettres ; on lui montre le mot en remplaçant par \`_\` chaque lettre qu'il n'a pas encore trouvée.

Écrivez une fonction \`masquer(mot, trouvees)\`. Le paramètre \`trouvees\` est une chaîne qui contient les lettres déjà proposées. La fonction renvoie le mot dans lequel chaque lettre absente de \`trouvees\` est remplacée par \`_\` :

\`\`\`python
masquer('python', 'pon')    # 'p___on'
masquer('banane', 'a')      # '_a_a__'
masquer('banane', '')       # '______'
\`\`\``,
          exigences: "`masquer('python', 'pon')` renvoie `'p___on'`.",
          codeDepart: "def masquer(mot, trouvees):\n    \n\nprint(masquer('python', 'pon'))\n",
          verifier: testsFonction('masquer', [
            { appel: "masquer('python', 'pon')", attendu: "'p___on'" },
            { appel: "masquer('banane', 'a')", attendu: "'_a_a__'" },
            { appel: "masquer('banane', '')", attendu: "'______'" },
            { appel: "masquer('banane', 'nabe')", attendu: "'banane'" },
            { appel: "masquer('kiwi', 'xyz')", attendu: "'____'" },
          ]),
          indices: [
            'Construisez le résultat dans une chaîne qui commence vide.',
            "Pour chaque `lettre` du mot : si `lettre in trouvees`, ajoutez la lettre, sinon ajoutez `'_'`.",
            'Il faut un `if … else` dans la boucle, et le `return` après la boucle.',
          ],
          solution:
            "def masquer(mot, trouvees):\n    resultat = ''\n    for lettre in mot:\n        if lettre in trouvees:\n            resultat = resultat + lettre\n        else:\n            resultat = resultat + '_'\n    return resultat",
        },
      ],
    },
    {
      id: 'texte-methodes',
      titre: 'Les méthodes des chaînes',
      outil: 'console',
      etapes: [
        {
          texte: `Comme les listes, les chaînes ont des **méthodes**. Deux des plus simples changent la casse, c'est-à-dire les majuscules et les minuscules :

\`\`\`python
'Bonjour'.upper()    # 'BONJOUR'
'Bonjour'.lower()    # 'bonjour'
\`\`\`

Une chaîne ne pouvant pas être modifiée, ces méthodes ne changent jamais le texte d'origine : elles **renvoient une nouvelle chaîne**. Pour garder le résultat, il faut le ranger dans une variable :

\`\`\`python
nom = 'Lovelace'
nom.upper()          # 'LOVELACE', mais nom vaut toujours 'Lovelace'
nom = nom.upper()    # maintenant, nom vaut 'LOVELACE'
\`\`\`

Dans la console, écrivez une expression qui donne \`'ATTENTION !'\` à partir de la chaîne \`'attention'\`, avec \`upper()\` et \`+\`.`,
          exigences: "Une expression qui utilise `upper()` et donne `'ATTENTION !'`.",
          verifier: expression({
            requis: [[/\.\s*upper\s*\(/, 'Utilisez la méthode `upper()` : `\'attention\'.upper()`.']],
            attendu: "'ATTENTION !'",
            connus: {
              "'ATTENTION!'": "Il manque l'espace avant le point d'exclamation.",
              "'ATTENTION'": "Il manque la fin : ajoutez `' !'` avec `+`.",
            },
          }),
          indices: ["`'attention'.upper()` donne `'ATTENTION'`.", "Il reste à coller la fin, un espace suivi du point d'exclamation, avec `+`."],
          solution: "'attention'.upper() + ' !'",
          puzzle: false,
        },
        {
          texte: `\`strip()\` retire les espaces au début et à la fin d'une chaîne, mais pas ceux du milieu :

\`\`\`python
'   Lina Martin  '.strip()    # 'Lina Martin'
\`\`\`

C'est très utile pour nettoyer ce qu'un utilisateur a saisi : un espace en trop passe facilement inaperçu.

On peut aussi appeler plusieurs méthodes à la suite. Chacune s'applique au résultat de la précédente :

\`\`\`python
'  Bonjour '.strip().upper()    # 'BONJOUR'
\`\`\`

Un utilisateur a saisi son adresse e-mail ainsi : \`'  Lina.Martin@Exemple.FR '\`. Écrivez une expression qui nettoie cette chaîne : sans espaces autour, et entièrement en minuscules.`,
          exigences: "Enchaîner `strip()` et `lower()` pour obtenir `'lina.martin@exemple.fr'`.",
          verifier: expression({
            requis: [
              [/\.\s*strip\s*\(/, 'Retirez les espaces autour avec `strip()`.'],
              [/\.\s*lower\s*\(/, 'Passez le texte en minuscules avec `lower()`.'],
            ],
            attendu: "'lina.martin@exemple.fr'",
          }),
          indices: ["Partez de la chaîne `'  Lina.Martin@Exemple.FR '`, puis ajoutez `.strip()`.", 'Appelez ensuite `lower()` sur le résultat, juste après `.strip()`.'],
          solution: "'  Lina.Martin@Exemple.FR '.strip().lower()",
          puzzle: false,
        },
        {
          texte: `\`replace(ancien, nouveau)\` remplace **toutes** les apparitions d'un morceau de texte par un autre :

\`\`\`python
'le chat et le chien'.replace('le', 'un')    # 'un chat et un chien'
\`\`\`

Les dates s'écrivent tantôt avec des tirets, tantôt avec des barres obliques. Transformez \`'17-05-2024'\` en \`'17/05/2024'\` avec \`replace()\`.`,
          exigences: "Utiliser `replace()` pour obtenir `'17/05/2024'`.",
          verifier: expression({
            requis: [[/\.\s*replace\s*\(/, 'Utilisez la méthode `replace()`.']],
            attendu: "'17/05/2024'",
            connus: { "'17-05-2024'": "Rien n'a été remplacé : entre les parenthèses de `replace()`, le morceau à chercher, `'-'`, vient en premier." },
          }),
          indices: ["Le morceau à remplacer est `'-'`, le nouveau est `'/'`.", "Appelez `replace()` sur la chaîne `'17-05-2024'`, avec ces deux morceaux dans l'ordre, séparés par une virgule."],
          solution: "'17-05-2024'.replace('-', '/')",
          puzzle: false,
        },
        {
          texte: `\`count(morceau)\` compte combien de fois un morceau de texte apparaît dans une chaîne :

\`\`\`python
'banane'.count('a')     # 3
'banane'.count('an')    # 2
\`\`\`

Faites des essais dans la console si vous le souhaitez, puis répondez à la question.`,
          qcm: {
            question: "Que donne `'Mississippi'.count('ss')` ?",
            choix: ['`1`', '`2`', '`4`'],
            bonne: 1,
            explication:
              "Le morceau `'ss'` apparaît deux fois : Mi**ss**i**ss**ippi. `count()` cherche le morceau entier, pas chacune de ses lettres. Pour compter les `s` un par un, on écrirait `'Mississippi'.count('s')`, qui donne `4`.",
          },
        },
        {
          texte: `\`split()\` découpe une chaîne en une **liste** de morceaux. Avec des parenthèses vides, elle coupe aux espaces ; si on lui donne un séparateur entre les parenthèses, elle coupe à chaque apparition de celui-ci :

\`\`\`python
'pain lait beurre'.split()    # ['pain', 'lait', 'beurre']
'12;8;15'.split(';')          # ['12', '8', '15']
\`\`\`

Les morceaux sont toujours des chaînes, même quand ils ressemblent à des nombres.

Les tableurs exportent souvent leurs données en séparant les colonnes par des virgules, comme dans \`'Lina,Martin,lina@exemple.fr'\`. Découpez cette chaîne en une liste de trois chaînes.`,
          exigences: "Utiliser `split()` pour obtenir `['Lina', 'Martin', 'lina@exemple.fr']`.",
          verifier: expression({
            requis: [[/\.\s*split\s*\(/, 'Utilisez la méthode `split()`.']],
            attendu: "['Lina', 'Martin', 'lina@exemple.fr']",
            connus: {
              "['Lina,Martin,lina@exemple.fr']":
                "Avec des parenthèses vides, `split()` coupe aux espaces, et cette chaîne n'en contient pas. Indiquez le séparateur entre les parenthèses.",
            },
          }),
          indices: ['Le séparateur est la virgule.', "Donnez ce séparateur à `split()` sous la forme d'une chaîne : `','`."],
          solution: "'Lina,Martin,lina@exemple.fr'.split(',')",
          puzzle: false,
        },
        {
          texte: `\`join()\` fait l'inverse de \`split()\` : elle recolle les chaînes d'une liste. Sa forme surprend un peu, car on l'appelle sur le **séparateur**, et on lui donne la liste :

\`\`\`python
' '.join(['pain', 'lait', 'beurre'])    # 'pain lait beurre'
', '.join(['Lina', 'Hugo'])             # 'Lina, Hugo'
\`\`\`

Avec \`join()\`, recollez la liste \`['2024', '05', '17']\` pour obtenir \`'2024-05-17'\`.`,
          exigences: "Utiliser `join()` pour obtenir `'2024-05-17'`.",
          verifier: expression({
            requis: [[/\.\s*join\s*\(/, 'Utilisez la méthode `join()`.']],
            exceptions: [[/'list' object has no attribute 'join'/, "`join()` s'appelle sur le séparateur, pas sur la liste : `'-'.join(…)`."]],
            attendu: "'2024-05-17'",
            connus: { "'20240517'": "Les morceaux sont collés sans séparateur. Appelez `join()` sur `'-'`." },
          }),
          indices: ["Le séparateur est `'-'` : c'est sur lui qu'on appelle `join()`.", 'La liste à recoller se place entre les parenthèses de `join()`.'],
          solution: "'-'.join(['2024', '05', '17'])",
          puzzle: false,
        },
      ],
    },
    {
      id: 'texte-fstrings',
      titre: 'Mettre en forme du texte',
      outil: 'editeur',
      etapes: [
        {
          texte: `Assembler un texte avec \`+\` devient vite fastidieux, surtout avec des nombres qu'il faut convertir avec \`str()\`. Python offre une écriture plus lisible : la **f-string**. On place un \`f\` juste avant les guillemets, puis on écrit des expressions entre accolades \`{ }\` à l'intérieur du texte :

\`\`\`python
prenom = 'Lina'
age = 16
print(f'{prenom} a {age} ans.')            # Lina a 16 ans.
print(f'Dans 10 ans : {age + 10} ans.')    # Dans 10 ans : 26 ans.
\`\`\`

Python remplace chaque paire d'accolades par la valeur de l'expression qu'elle contient, convertie en texte automatiquement.

Écrivez une fonction \`ligne_facture(article, quantite, prix)\` qui renvoie une ligne de facture, avec le prix total calculé :

\`\`\`python
ligne_facture('stylo', 3, 2)    # 'stylo x 3 : 6 euros'
\`\`\``,
          exigences: "Avec une f-string, `ligne_facture('stylo', 3, 2)` renvoie `'stylo x 3 : 6 euros'`.",
          codeDepart: "def ligne_facture(article, quantite, prix):\n    \n\nprint(ligne_facture('stylo', 3, 2))\n",
          verifier: toutes(
            codeUtilise(/\b[fF]['"]/, 'Utilisez une f-string : un `f` juste avant les guillemets.'),
            testsFonction('ligne_facture', [
              { appel: "ligne_facture('stylo', 3, 2)", attendu: "'stylo x 3 : 6 euros'" },
              { appel: "ligne_facture('cahier', 1, 4)", attendu: "'cahier x 1 : 4 euros'" },
              { appel: "ligne_facture('gomme', 10, 1)", attendu: "'gomme x 10 : 10 euros'" },
              { appel: "ligne_facture('classeur', 2, 5)", attendu: "'classeur x 2 : 10 euros'" },
            ]),
          ),
          indices: [
            "La f-string commence par `f'{article} x {quantite} : `.",
            'Le total se calcule directement entre accolades : `{quantite * prix}`.',
            'La f-string se termine par le mot `euros`. La fonction la renvoie avec `return`, sans `print()`.',
          ],
          solution: "def ligne_facture(article, quantite, prix):\n    return f'{article} x {quantite} : {quantite * prix} euros'\n\nprint(ligne_facture('stylo', 3, 2))",
        },
        {
          texte: `Passons à un petit problème qui combine plusieurs outils de ce chapitre : \`split()\`, les indices, les tranches, \`upper()\`, \`lower()\` et \`join()\`.

Écrivez une fonction \`titre(phrase)\` qui renvoie la phrase avec la première lettre de chaque mot en majuscule et toutes les autres lettres en minuscules. Les mots sont séparés par un seul espace.

\`\`\`python
titre('le petit PRINCE')    # 'Le Petit Prince'
\`\`\``,
          exigences: "`titre('le petit PRINCE')` renvoie `'Le Petit Prince'`, et `titre('')` renvoie `''`.",
          codeDepart: "def titre(phrase):\n    \n\nprint(titre('le petit PRINCE'))\n",
          verifier: testsFonction('titre', [
            { appel: "titre('le petit PRINCE')", attendu: "'Le Petit Prince'" },
            { appel: "titre('python')", attendu: "'Python'" },
            { appel: "titre('vingt mille LIEUES sous les mers')", attendu: "'Vingt Mille Lieues Sous Les Mers'" },
            { appel: "titre('a b')", attendu: "'A B'" },
            { appel: "titre('')", attendu: "''" },
          ]),
          indices: [
            'Découpez la phrase en mots avec `split()`, et préparez une liste vide pour les mots transformés.',
            'Pour chaque mot : `mot[0].upper() + mot[1:].lower()`.',
            "Recollez les mots transformés avec `' '.join(…)`.",
          ],
          solution:
            "def titre(phrase):\n    mots = []\n    for mot in phrase.split():\n        mots.append(mot[0].upper() + mot[1:].lower())\n    return ' '.join(mots)\n\nprint(titre('le petit PRINCE'))",
        },
        {
          texte: `Un **palindrome** est un texte qui se lit de la même façon dans les deux sens, comme « radar » ou « Esope reste ici et se repose ». On ne tient compte ni des espaces, ni des majuscules.

Deux chaînes se comparent avec \`==\`, comme les nombres. Une comparaison donne directement \`True\` ou \`False\`, et une fonction peut renvoyer ce résultat tel quel :

\`\`\`python
def est_vide(texte):
    return texte == ''
\`\`\`

Le programme contient déjà la fonction \`inverser\` que vous avez écrite plus tôt. Écrivez la fonction \`est_palindrome(phrase)\`, qui renvoie \`True\` si la phrase est un palindrome et \`False\` sinon.`,
          exigences: "`est_palindrome('Esope reste ici et se repose')` renvoie `True`, `est_palindrome('Python')` renvoie `False`.",
          codeDepart:
            "def inverser(texte):\n    resultat = ''\n    for lettre in texte:\n        resultat = lettre + resultat\n    return resultat\n\n\ndef est_palindrome(phrase):\n    \n\nprint(est_palindrome('Esope reste ici et se repose'))\n",
          verifier: testsFonction('est_palindrome', [
            { appel: "est_palindrome('radar')", attendu: 'True' },
            { appel: "est_palindrome('Python')", attendu: 'False' },
            { appel: "est_palindrome('Kayak')", attendu: 'True' },
            { appel: "est_palindrome('Esope reste ici et se repose')", attendu: 'True' },
            { appel: "est_palindrome('Engage le jeu que je le gagne')", attendu: 'True' },
            { appel: "est_palindrome('ab')", attendu: 'False' },
            { appel: "est_palindrome('bonjour')", attendu: 'False' },
          ]),
          indices: [
            "Commencez par nettoyer la phrase : retirez les espaces avec `replace(' ', '')`, puis passez-la en minuscules avec `lower()`.",
            'Un palindrome est égal à son inverse : comparez le texte nettoyé avec `inverser()` appliquée à ce même texte.',
            "`return texte == inverser(texte)`, où `texte` est la phrase nettoyée.",
          ],
          solution:
            "def inverser(texte):\n    resultat = ''\n    for lettre in texte:\n        resultat = lettre + resultat\n    return resultat\n\n\ndef est_palindrome(phrase):\n    texte = phrase.replace(' ', '').lower()\n    return texte == inverser(texte)",
        },
      ],
    },
  ],
};

const chapitreDictionnaires: Chapitre = {
  titre: 'Les dictionnaires',
  pages: [
    {
      id: 'dict-creer',
      titre: 'Associer des clés et des valeurs',
      outil: 'console',
      etapes: [
        {
          texte: `Une liste range ses valeurs par position : 0, 1, 2… Souvent, il est plus naturel de les retrouver par un **nom**. C'est le rôle du **dictionnaire** : il associe des **clés** à des **valeurs**, comme un dictionnaire papier associe chaque mot à sa définition.

\`\`\`python
capitales = {'France': 'Paris', 'Italie': 'Rome', 'Japon': 'Tokyo'}
\`\`\`

Un dictionnaire s'écrit entre accolades \`{ }\`. Chaque entrée est une paire \`clé: valeur\`, et les entrées sont séparées par des virgules.

Dans la console, créez un dictionnaire \`stock\` qui associe \`'pommes'\` à \`12\`, \`'poires'\` à \`5\` et \`'kiwis'\` à \`0\`.`,
          exigences: 'Taper `stock = { … }` avec les trois paires clé-valeur.',
          verifier: instruction({
            requis: [[/^\s*stock\s*=(?!=)/, 'Commencez la ligne par `stock = `, puis écrivez le dictionnaire entre accolades.']],
            exceptions: [
              [
                /SyntaxError/,
                "Python ne comprend pas cette ligne. Vérifiez les accolades, les deux-points entre chaque clé et sa valeur, et les virgules entre les paires.",
              ],
            ],
            controle: "stock == {'pommes': 12, 'poires': 5, 'kiwis': 0}",
            attendu: 'True',
            connus: {
              False:
                "Votre dictionnaire ne contient pas exactement les paires demandées. Les clés sont `'pommes'`, `'poires'` et `'kiwis'` ; les valeurs sont les nombres 12, 5 et 0, sans guillemets. Tapez `stock` pour voir ce qu'il contient.",
            },
          }),
          indices: [
            'Les clés sont des chaînes, avec leurs guillemets ; les valeurs sont des nombres, sans guillemets.',
            "Chaque paire s'écrit `clé: valeur`, par exemple `'pommes': 12`. Les paires sont séparées par des virgules, et l'ensemble est entouré d'accolades.",
          ],
          solution: STOCK,
          puzzle: false,
        },
        {
          texte: `Pour lire une valeur, on écrit sa clé entre crochets, à la manière d'un indice de liste :

\`\`\`python
capitales['Italie']    # 'Rome'
\`\`\`

Obtenez le nombre de poires en stock.`,
          exigences: 'Une expression `stock[…]` qui donne `5`.',
          verifier: expression({
            variables: { stock: STOCK },
            requis: [[/\bstock\s*\[/, 'Écrivez `stock`, suivi de la clé entre crochets.']],
            exceptions: [
              [/KeyError: -?\d/, "Un dictionnaire ne se lit pas par position : écrivez la clé entre crochets, `'poires'`."],
              [/KeyError/, "Cette clé n'existe pas dans `stock`. Écrivez-la exactement comme à la création, avec ses guillemets : `'poires'`."],
            ],
            attendu: '5',
          }),
          indices: ["La clé est la chaîne `'poires'`.", 'Écrivez cette clé entre crochets, juste après `stock`.'],
          solution: "stock['poires']",
          puzzle: false,
        },
        {
          texte: "Dans un dictionnaire, les clés et les valeurs n'ont pas le même rôle.",
          qcm: {
            question: "Avec `capitales = {'France': 'Paris', 'Italie': 'Rome'}`, que donne `capitales['Paris']` ?",
            choix: ["`'France'`", 'Une erreur `KeyError`', '`True`'],
            bonne: 1,
            explication:
              "On ne peut chercher que par **clé**. `'Paris'` est une valeur du dictionnaire, pas une clé : Python répond `KeyError: 'Paris'`. Un dictionnaire se consulte dans un seul sens, de la clé vers la valeur.",
          },
        },
        {
          texte: `Pour modifier une valeur, on range une nouvelle valeur sous sa clé :

\`\`\`python
capitales['Italie'] = 'Roma'
\`\`\`

Comme pour une variable, la nouvelle valeur peut être calculée à partir de l'ancienne.

Vous venez de vendre 2 pommes. Mettez à jour \`stock\` en retirant 2 à la valeur actuelle de \`'pommes'\`, sans écrire le résultat vous-même.`,
          exigences: "Écrire `stock['pommes'] = …` en partant de `stock['pommes']`.",
          verifier: instruction({
            variables: { stock: STOCK },
            requis: [
              [/stock\s*\[\s*(['"])pommes\1\s*\]\s*(=(?!=)|-=)/, "Modifiez la valeur en écrivant `stock['pommes'] = …`."],
              [/(=(?!=)[^=]*stock\s*\[|-=)/, "Partez de la valeur actuelle : la partie droite doit contenir `stock['pommes']`."],
            ],
            interdits: [[/\b10\b/, "Calculez la nouvelle valeur à partir de `stock['pommes']`, plutôt que d'écrire 10 vous-même."]],
            exceptions: [[/KeyError/, "Cette clé n'existe pas dans `stock`. Vérifiez l'orthographe de `'pommes'`."]],
            controle: "stock['pommes']",
            attendu: '10',
            connus: { '14': 'Vous avez ajouté 2 pommes au lieu de les retirer.' },
          }),
          indices: ["La partie droite part de la valeur actuelle : `stock['pommes'] - 2`.", "À gauche du `=`, écrivez l'emplacement à mettre à jour : la clé `'pommes'` de `stock`."],
          solution: "stock['pommes'] = stock['pommes'] - 2",
          puzzle: false,
        },
        {
          texte: `Si la clé n'existe pas encore, la même écriture **ajoute** une nouvelle entrée au dictionnaire :

\`\`\`python
capitales['Espagne'] = 'Madrid'
\`\`\`

Une livraison de bananes arrive : ajoutez à \`stock\` la clé \`'bananes'\`, avec la valeur \`6\`.`,
          exigences: "Ajouter à `stock` la clé `'bananes'` avec la valeur `6`, sans recréer le dictionnaire.",
          verifier: instruction({
            variables: { stock: STOCK_VENTE },
            interdits: [[/^\s*stock\s*=.*bananes/, "Inutile de recréer tout le dictionnaire : ajoutez seulement la nouvelle entrée, avec `stock['bananes'] = …`."]],
            requis: [[/stock\s*\[\s*(['"])bananes\1\s*\]\s*=(?!=)/, "Ajoutez l'entrée en écrivant `stock['bananes'] = …`."]],
            controle: 'stock',
            attendu: "{'pommes': 10, 'poires': 5, 'kiwis': 0, 'bananes': 6}",
            connus: { "{'pommes': 10, 'poires': 5, 'kiwis': 0, 'bananes': '6'}": 'La quantité est un nombre : écrivez `6` sans guillemets.' },
          }),
          indices: ['Même écriture que pour modifier : la clé entre crochets, puis `=` et la valeur.', 'La quantité est un nombre : écrivez `6` sans guillemets.'],
          solution: "stock['bananes'] = 6",
          puzzle: false,
        },
        {
          texte: `Tapez \`stock\` pour voir le dictionnaire complet : la nouvelle entrée se trouve à la fin, car Python garde les clés dans leur ordre d'ajout.

Pour éviter une \`KeyError\`, on vérifie souvent qu'une clé existe avant de la lire. C'est le travail de \`in\`, qui cherche parmi les **clés** du dictionnaire :

\`\`\`python
'France' in capitales    # True
'Paris' in capitales     # False : 'Paris' est une valeur, pas une clé
\`\`\`

Demandez à Python si \`stock\` contient la clé \`'cerises'\`.`,
          exigences: "Une expression avec `in` qui cherche `'cerises'` dans `stock`, et donne `False`.",
          verifier: expression({
            variables: { stock: STOCK_LIVRAISON },
            requis: [
              [/\bin\s+stock\b/, 'Écrivez la clé cherchée, puis `in`, puis `stock`.'],
              [/cerises/, "Cherchez la clé `'cerises'`."],
            ],
            attendu: 'False',
          }),
          indices: ['La clé cherchée vient avant `in`, le dictionnaire après.', "La clé `'cerises'` est une chaîne : n'oubliez pas ses guillemets."],
          solution: "'cerises' in stock",
          puzzle: false,
        },
      ],
    },
    {
      id: 'dict-parcourir',
      titre: 'Parcourir et compter',
      outil: 'editeur',
      etapes: [
        {
          texte: `Une boucle \`for\` sur un dictionnaire parcourt ses **clés**, dans leur ordre d'ajout. Pour obtenir à chaque tour la clé **et** la valeur, on utilise la méthode \`items()\`, avec deux variables de boucle séparées par une virgule :

\`\`\`python
stock = {'pommes': 12, 'poires': 0, 'kiwis': 7}
for fruit, quantite in stock.items():
    print(fruit, ':', quantite)
\`\`\`

Ce programme affiche \`pommes : 12\`, puis \`poires : 0\`, puis \`kiwis : 7\`.

Écrivez une fonction \`en_rupture(stock)\` qui renvoie la liste des articles dont la quantité vaut 0, dans l'ordre du dictionnaire.`,
          exigences: "`en_rupture({'pommes': 12, 'poires': 0, 'kiwis': 0})` renvoie `['poires', 'kiwis']`.",
          codeDepart: "def en_rupture(stock):\n    \n\nprint(en_rupture({'pommes': 12, 'poires': 0, 'kiwis': 0}))\n",
          verifier: testsFonction('en_rupture', [
            { appel: "en_rupture({'pommes': 12, 'poires': 0, 'kiwis': 0})", attendu: "['poires', 'kiwis']" },
            { appel: "en_rupture({'pain': 3})", attendu: '[]' },
            { appel: 'en_rupture({})', attendu: '[]' },
            { appel: "en_rupture({'lait': 0, 'oeufs': 6, 'sucre': 0})", attendu: "['lait', 'sucre']" },
          ]),
          indices: [
            "Partez d'une liste vide, puis parcourez `stock.items()`.",
            "Si la quantité vaut 0, ajoutez le **nom** de l'article à la liste.",
            'Renvoyez la liste après la boucle.',
          ],
          solution:
            'def en_rupture(stock):\n    articles = []\n    for article, quantite in stock.items():\n        if quantite == 0:\n            articles.append(article)\n    return articles',
        },
        {
          texte: `Deux dictionnaires peuvent travailler ensemble. Ici, l'un donne le prix de chaque article, l'autre le contenu d'un panier :

\`\`\`python
prix = {'pain': 2, 'lait': 1, 'fromage': 5}
panier = {'pain': 2, 'fromage': 1}
\`\`\`

Écrivez une fonction \`total_panier(panier, prix)\` qui renvoie le prix total du panier : pour chaque article du panier, sa quantité multipliée par son prix unitaire. Avec l'exemple ci-dessus, le total vaut \`2 * 2 + 1 * 5\`, soit \`9\`.`,
          exigences: '`total_panier(panier, prix)` renvoie `9` avec les dictionnaires de l’exemple, et `0` pour un panier vide.',
          codeDepart:
            "def total_panier(panier, prix):\n    \n\nprix = {'pain': 2, 'lait': 1, 'fromage': 5}\npanier = {'pain': 2, 'fromage': 1}\nprint(total_panier(panier, prix))\n",
          verifier: testsFonction('total_panier', [
            { appel: "total_panier({'pain': 2, 'fromage': 1}, {'pain': 2, 'lait': 1, 'fromage': 5})", attendu: '9' },
            { appel: "total_panier({}, {'pain': 2})", attendu: '0' },
            { appel: "total_panier({'lait': 6}, {'pain': 2, 'lait': 1, 'fromage': 5})", attendu: '6' },
            { appel: "total_panier({'pain': 1, 'lait': 3, 'fromage': 2}, {'pain': 2, 'lait': 1, 'fromage': 5})", attendu: '15' },
          ]),
          indices: [
            'Un total qui commence à 0, et une boucle sur `panier.items()`.',
            "Le prix unitaire d'un article se lit dans l'autre dictionnaire : `prix[article]`.",
            'À chaque tour : `somme = somme + quantite * prix[article]`.',
          ],
          solution:
            'def total_panier(panier, prix):\n    somme = 0\n    for article, quantite in panier.items():\n        somme = somme + quantite * prix[article]\n    return somme',
        },
        {
          texte: `Les dictionnaires servent très souvent à **compter**. Chaque élément rencontré devient une clé, et sa valeur indique combien de fois on l'a vu. Si l'élément n'est pas encore dans le dictionnaire, on l'ajoute avec la valeur 1 ; sinon, on augmente son compteur :

\`\`\`python
compteur = {}
for lettre in 'banane':
    if lettre in compteur:
        compteur[lettre] = compteur[lettre] + 1
    else:
        compteur[lettre] = 1
print(compteur)    # affiche {'b': 1, 'a': 3, 'n': 2, 'e': 1}
\`\`\`

Écrivez une fonction \`compter_mots(phrase)\` qui renvoie un dictionnaire associant chaque mot de la phrase à son nombre d'apparitions. Les mots sont séparés par des espaces.`,
          exigences: "`compter_mots('le chat voit le chien')` renvoie `{'le': 2, 'chat': 1, 'voit': 1, 'chien': 1}`.",
          codeDepart: "def compter_mots(phrase):\n    \n\nprint(compter_mots('le chat voit le chien'))\n",
          verifier: testsEgalite('compter_mots', [
            { appel: "compter_mots('le chat voit le chien')", attendu: "{'le': 2, 'chat': 1, 'voit': 1, 'chien': 1}" },
            { appel: "compter_mots('oui oui oui')", attendu: "{'oui': 3}" },
            { appel: "compter_mots('')", attendu: '{}' },
            { appel: "compter_mots('a b a b a')", attendu: "{'a': 3, 'b': 2}" },
          ]),
          indices: [
            'Découpez la phrase en mots avec `split()`.',
            "Partez d'un dictionnaire vide `{}` et reprenez le modèle de l'exemple, avec des mots à la place des lettres.",
            'Renvoyez le dictionnaire après la boucle.',
          ],
          solution:
            'def compter_mots(phrase):\n    compteur = {}\n    for mot in phrase.split():\n        if mot in compteur:\n            compteur[mot] = compteur[mot] + 1\n        else:\n            compteur[mot] = 1\n    return compteur',
        },
        {
          texte: `Servons-nous de ce comptage pour répondre à une question courante : quel est l'élément le plus fréquent ?

Écrivez une fonction \`plus_frequent(mots)\` qui reçoit une liste non vide de mots et renvoie celui qui apparaît le plus souvent. En cas d'égalité, elle renvoie celui des mots à égalité qui apparaît en premier dans la liste.

Vous pouvez d'abord compter les mots dans un dictionnaire, puis y chercher la plus grande valeur, comme dans la fonction \`plus_grand\`.`,
          exigences: "`plus_frequent(['bleu', 'vert', 'bleu', 'rouge'])` renvoie `'bleu'`.",
          codeDepart: "def plus_frequent(mots):\n    \n\nprint(plus_frequent(['bleu', 'vert', 'bleu', 'rouge']))\n",
          verifier: testsFonction('plus_frequent', [
            { appel: "plus_frequent(['bleu', 'vert', 'bleu', 'rouge'])", attendu: "'bleu'" },
            { appel: "plus_frequent(['seul'])", attendu: "'seul'" },
            { appel: "plus_frequent(['x', 'y', 'y', 'x', 'y'])", attendu: "'y'" },
            { appel: "plus_frequent(['un', 'deux', 'trois', 'trois'])", attendu: "'trois'" },
            { appel: "plus_frequent(['chat', 'chien', 'chien', 'chat'])", attendu: "'chat'" },
          ]),
          indices: [
            "Commencez par compter chaque mot dans un dictionnaire, comme à l'étape précédente.",
            "Gardez ensuite dans `meilleur` le mot le plus fréquent vu jusqu'ici, en partant de `mots[0]`.",
            'Parcourez `compteur.items()` : si `nombre > compteur[meilleur]`, alors `meilleur = mot`. Le `>` strict garde le premier mot en cas d’égalité.',
          ],
          solution:
            'def plus_frequent(mots):\n    compteur = {}\n    for mot in mots:\n        if mot in compteur:\n            compteur[mot] = compteur[mot] + 1\n        else:\n            compteur[mot] = 1\n    meilleur = mots[0]\n    for mot, nombre in compteur.items():\n        if nombre > compteur[meilleur]:\n            meilleur = mot\n    return meilleur',
        },
      ],
    },
    {
      id: 'dict-carnet',
      titre: 'Un carnet de notes',
      outil: 'editeur',
      etapes: [
        {
          texte: `Pour décrire plusieurs choses qui ont les mêmes caractéristiques, on combine les deux structures : une **liste de dictionnaires**. Ici, chaque dictionnaire décrit un élève, et la liste les regroupe tous :

\`\`\`python
carnet = [
    {'nom': 'Lina', 'notes': [14, 16, 12]},
    {'nom': 'Hugo', 'notes': [9, 11]},
    {'nom': 'Sami', 'notes': [15, 17, 13, 17]},
]
carnet[0]             # le dictionnaire de Lina
carnet[0]['nom']      # 'Lina'
carnet[2]['notes']    # [15, 17, 13, 17]
\`\`\`

Une expression comme \`carnet[0]['nom']\` se lit de gauche à droite : d'abord l'élément d'indice 0 de la liste, puis la clé \`'nom'\` dans ce dictionnaire.

Écrivez une fonction \`noms(carnet)\` qui renvoie la liste des noms des élèves, dans l'ordre du carnet.`,
          exigences: "Avec le carnet du programme, `noms(carnet)` renvoie `['Lina', 'Hugo', 'Sami']`.",
          codeDepart:
            "carnet = [\n    {'nom': 'Lina', 'notes': [14, 16, 12]},\n    {'nom': 'Hugo', 'notes': [9, 11]},\n    {'nom': 'Sami', 'notes': [15, 17, 13, 17]},\n]\n\n\ndef noms(carnet):\n    \n\nprint(noms(carnet))\n",
          verifier: testsFonction('noms', [
            { appel: `noms(${CARNET_A})`, attendu: "['Lina', 'Hugo']" },
            { appel: `noms(${CARNET_B})`, attendu: "['Lina', 'Hugo', 'Sami']" },
            { appel: 'noms([])', attendu: '[]' },
          ]),
          indices: [
            "Partez d'une liste vide, puis parcourez le carnet : `for eleve in carnet:`.",
            "À chaque tour, `eleve` est un dictionnaire : son nom est `eleve['nom']`.",
            "Ajoutez `eleve['nom']` à la liste avec `append()`, puis renvoyez la liste après la boucle.",
          ],
          solution: "def noms(carnet):\n    resultat = []\n    for eleve in carnet:\n        resultat.append(eleve['nom'])\n    return resultat",
        },
        {
          texte: `Chaque élève a une liste de notes, dont la moyenne se calcule avec \`sum()\` et \`len()\`. On suppose que chaque élève a au moins une note.

Écrivez une fonction \`moyennes(carnet)\` qui renvoie un **dictionnaire** associant le nom de chaque élève à sa moyenne. Avec le carnet du programme :

\`\`\`python
moyennes(carnet)    # {'Lina': 14.0, 'Hugo': 10.0, 'Sami': 15.5}
\`\`\`

Gardez la fonction \`noms\` et ajoutez la nouvelle fonction à la suite de votre programme.`,
          exigences: "`moyennes(carnet)` renvoie `{'Lina': 14.0, 'Hugo': 10.0, 'Sami': 15.5}`.",
          verifier: testsEgalite('moyennes', [
            { appel: `moyennes(${CARNET_A})`, attendu: "{'Lina': 14.0, 'Hugo': 10.0}" },
            { appel: "moyennes([{'nom': 'Sami', 'notes': [15, 17, 13, 17]}])", attendu: "{'Sami': 15.5}" },
            { appel: 'moyennes([])', attendu: '{}' },
          ]),
          indices: [
            "Partez d'un dictionnaire vide : `resultat = {}`.",
            "Pour chaque `eleve` du carnet, calculez `sum(eleve['notes']) / len(eleve['notes'])`.",
            "Rangez ce résultat sous la clé du nom de l'élève : `resultat[eleve['nom']] = …`.",
          ],
          solution:
            "def moyennes(carnet):\n    resultat = {}\n    for eleve in carnet:\n        notes = eleve['notes']\n        resultat[eleve['nom']] = sum(notes) / len(notes)\n    return resultat",
        },
        {
          texte: `Dernière question pour ce carnet : qui a la meilleure moyenne ?

Écrivez une fonction \`meilleur_eleve(carnet)\` qui renvoie le nom de l'élève qui a la meilleure moyenne, pour un carnet qui contient au moins un élève. En cas d'égalité, elle renvoie le premier de ces élèves dans le carnet.

Une fonction peut en appeler une autre : servez-vous de \`moyennes()\`, que vous venez d'écrire.`,
          exigences: "Avec le carnet du programme, `meilleur_eleve(carnet)` renvoie `'Sami'`. C'est la moyenne qui compte, pas la meilleure note.",
          verifier: testsFonction('meilleur_eleve', [
            { appel: `meilleur_eleve(${CARNET_A})`, attendu: "'Lina'" },
            { appel: `meilleur_eleve(${CARNET_B})`, attendu: "'Hugo'" },
            { appel: "meilleur_eleve([{'nom': 'Sami', 'notes': [8]}])", attendu: "'Sami'" },
            { appel: `meilleur_eleve(${CARNET_EGALITE})`, attendu: "'Zoé'" },
          ]),
          indices: [
            'Commencez par `resultats = moyennes(carnet)`.',
            "Gardez dans `meilleur` le nom de l'élève en tête, en partant du premier : `carnet[0]['nom']`.",
            'Parcourez `resultats.items()` : si une moyenne dépasse strictement `resultats[meilleur]`, cet élève devient `meilleur`.',
          ],
          solution:
            "def moyennes(carnet):\n    resultat = {}\n    for eleve in carnet:\n        notes = eleve['notes']\n        resultat[eleve['nom']] = sum(notes) / len(notes)\n    return resultat\n\n\ndef meilleur_eleve(carnet):\n    resultats = moyennes(carnet)\n    meilleur = carnet[0]['nom']\n    for nom, moyenne in resultats.items():\n        if moyenne > resultats[meilleur]:\n            meilleur = nom\n    return meilleur",
        },
      ],
    },
  ],
};

export const chapitresDonnees: Chapitre[] = [chapitreListes, chapitreTexte, chapitreDictionnaires];

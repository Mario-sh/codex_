import type { Chapitre, ContexteVerification, ResultatCapture, Verificateur } from '../types';
import {
  codeUtilise,
  decrireDifference,
  derniereLigne,
  lignes,
  normaliser,
  regle,
  sansErreur,
  scenarios,
  sortieEgale,
  testsFonction,
  toutes,
} from '../verifs';

/** Erreurs et débogage, modules, fichiers, objets, mini-projets. */

// ——— Outils de vérification propres à ces chapitres ———

/** Un test caché : des instructions, puis une expression dont on compare la valeur, ou ce qui s'est affiché. */
interface Cas {
  /** Ce que l'élève lit dans le message d'échec (Markdown simplifié). */
  description: string;
  /** Instructions exécutées d'abord (création d'objets, appels…). */
  avant?: string;
  /** Expression évaluée ensuite ; sa valeur est comparée à `attendu`, écrite comme repr() l'afficherait. */
  expression?: string;
  attendu?: string;
  /** Texte que `avant` et `expression` doivent afficher. */
  affiche?: string;
  /** Remplace le message automatique quand la valeur ou l'affichage ne conviennent pas. */
  message?: string;
  /** false : pas de conseil automatique (par exemple quand None est une réponse possible). */
  conseil?: false;
}

const MARQUE_TESTS = '@@LDC-TESTS@@';
const MARQUE_FICHIERS = '@@LDC-FICHIERS@@';

/** Une chaîne JSON est aussi une chaîne Python valide : on s'en sert pour passer des données au programme. */
const chainePython = (valeur: unknown) => JSON.stringify(JSON.stringify(valeur));

function harnais(code: string, cas: Cas[]): string {
  return `${code}


def __ldc_tester():
    import contextlib, io, json
    resultats = []
    for avant, expression in json.loads(${chainePython(cas.map((c) => [c.avant ?? '', c.expression ?? '']))}):
        espace = dict(globals())
        tampon = io.StringIO()
        try:
            with contextlib.redirect_stdout(tampon):
                exec(avant, espace)
                valeur = repr(eval(expression, espace)) if expression else ''
            resultats.append(['ok', valeur, tampon.getvalue()])
        except Exception as e:
            resultats.append([type(e).__name__, str(e), tampon.getvalue()])
    print('\\n${MARQUE_TESTS}' + json.dumps(resultats))


__ldc_tester()
`;
}

/** Conseil ajouté au message quand un test provoque une erreur Python courante. */
function conseilErreur(type: string, detail: string): string {
  const nomInconnu = /name '(\w+)' is not defined/.exec(detail);
  if (type === 'NameError' && nomInconnu) {
    return ` Python ne connaît pas \`${nomInconnu[1]}\` : vérifiez qu'il est bien défini, et écrit exactement ainsi (majuscules comprises).`;
  }
  if (/__str__ returned non-string/.test(detail)) return ' `__str__` doit **renvoyer** le texte avec `return`, et non l’afficher avec `print`.';
  if (/takes no arguments/.test(detail)) {
    return ' Votre classe ne reçoit pas ces valeurs : vérifiez que sa méthode s’appelle exactement `__init__`, avec deux tirets bas de chaque côté.';
  }
  if (/^\w+\.\w+\(\) takes \d+ positional arguments? but \d+ (was|were) given/.test(detail)) {
    return ' Dans une classe, chaque méthode doit avoir `self` comme premier paramètre.';
  }
  if (/takes \d+ positional arguments? but|missing \d+ required positional argument/.test(detail)) {
    return ' Le nombre de paramètres ne correspond pas à la consigne : relisez ce que la fonction (ou la classe) doit recevoir.';
  }
  const attribut = /'(\w+)' object has no attribute '(\w+)'/.exec(detail);
  if (attribut && /^[A-Z]/.test(attribut[1])) {
    return ` Vérifiez l’orthographe de \`${attribut[2]}\`. S’il s’agit d’un attribut, il doit être rangé dans l’objet avec \`self.${attribut[2]} = …\` ; s’il s’agit d’une méthode, elle doit être définie dans la classe.`;
  }
  if (type === 'TypeError' && /'int' and 'str'|'str' and 'int'|concatenate str/.test(detail)) {
    return ' Vous mélangez nombres et texte : convertissez le texte en nombre avec `int()` (ce qu’on lit dans un fichier est toujours du texte), ou le nombre en texte avec `str()`.';
  }
  if (type === 'FileNotFoundError') return ' Vérifiez le nom du fichier ouvert : utilisez celui que la fonction reçoit en paramètre.';
  return '';
}

/** Conseil ajouté quand la valeur obtenue n'est pas la bonne. */
function conseilValeur(obtenu: string, attendu: string): string {
  if (/ object at 0x/.test(obtenu)) {
    return ' Python utilise encore l’affichage par défaut des objets : vérifiez que la méthode s’appelle exactement `__str__` et qu’elle est bien indentée dans la classe.';
  }
  if (/\bNone\b/.test(obtenu) && !/\bNone\b/.test(attendu)) return ' Avez-vous oublié `return` ?';
  if (obtenu.replace(/'(-?\d+)'/g, '$1') === attendu) return ' Votre code donne du texte (entre guillemets) au lieu de nombres : pensez à `int()`.';
  if (/^'.*'$/.test(obtenu) && /^'.*'$/.test(attendu) && obtenu.slice(1, -1).trim() === attendu.slice(1, -1)) {
    return ' Attention aux espaces en trop au début ou à la fin.';
  }
  return '';
}

/** Ce qui empêche d'exploiter une exécution cachée, ou null si elle s'est bien passée. */
function problemeExecution(r: ResultatCapture, entrees: string[] = []): string | null {
  const quand = entrees.length ? ` quand on tape ${entrees.map((e) => `« ${e} »`).join(' puis ')}` : '';
  if (r.tropLong) return `Votre programme ne s'arrête pas${quand}. Y aurait-il une boucle infinie ?`;
  if (r.saisiesEpuisees) {
    return entrees.length
      ? `Votre programme demande trop de saisies${quand} : il ne devrait en demander que ${entrees.length}.`
      : 'Votre programme attend une saisie : pour cet exercice, il ne doit pas utiliser `input()`.';
  }
  if (r.issue.statut === 'erreur' || r.issue.statut === 'erreur-compilation') {
    return `Votre programme s’arrête sur une erreur${quand} : « ${derniereLigne(r.erreur)} ».`;
  }
  if (r.issue.statut === 'arrete') return `Votre programme a été interrompu${quand}.`;
  return null;
}

/** Ajoute le code de test à la suite du programme de l'élève et compare chaque résultat. */
async function executerCas(ctx: ContexteVerification, cas: Cas[]): Promise<string | null> {
  const r = await ctx.executer(harnais(ctx.code, cas), []);
  const repere = r.sortie.lastIndexOf(MARQUE_TESTS);
  if (repere === -1) {
    const probleme = problemeExecution(r);
    return probleme ? `${probleme} On ne peut donc pas le tester.` : "Votre programme s'arrête avant qu'on puisse le tester.";
  }
  const resultats = JSON.parse(r.sortie.slice(repere + MARQUE_TESTS.length).trim()) as [string, string, string][];
  for (let i = 0; i < cas.length; i++) {
    const [statut, valeur, affichage] = resultats[i];
    const c = cas[i];
    if (statut !== 'ok') {
      const detail = valeur ? `${statut}: ${valeur}` : statut;
      return `${c.description} : ce test provoque l’erreur \`${detail}\`.${conseilErreur(statut, valeur)}`;
    }
    if (c.attendu !== undefined && valeur !== c.attendu) {
      return c.message ?? `${c.description} : on attend \`${c.attendu}\`, votre code donne \`${valeur}\`.${c.conseil === false ? '' : conseilValeur(valeur, c.attendu)}`;
    }
    if (c.affiche !== undefined && normaliser(affichage) !== normaliser(c.affiche)) {
      return c.message ?? `${c.description} : ${decrireDifference(affichage, c.affiche)}`;
    }
  }
  return null;
}

/** Lit des fichiers du système de fichiers de Python (null : fichier absent). */
async function lireFichiers(ctx: ContexteVerification, noms: string[]): Promise<Record<string, string | null>> {
  const r = await ctx.executer(
    `import json, os
contenus = {}
for nom in json.loads(${chainePython(noms)}):
    if os.path.isfile(nom):
        with open(nom, encoding='utf-8', errors='replace', newline='') as f:
            contenus[nom] = f.read()
    else:
        contenus[nom] = None
print('${MARQUE_FICHIERS}' + json.dumps(contenus))
`,
    [],
  );
  const repere = r.sortie.lastIndexOf(MARQUE_FICHIERS);
  if (repere === -1) throw new Error(`lecture des fichiers impossible (${derniereLigne(r.erreur)})`);
  return JSON.parse(r.sortie.slice(repere + MARQUE_FICHIERS.length).trim()) as Record<string, string | null>;
}

/** Crée (texte) ou supprime (null) des fichiers avant un test. */
async function ecrireFichiers(ctx: ContexteVerification, fichiers: Record<string, string | null>): Promise<void> {
  const r = await ctx.executer(
    `import json, os
for nom, contenu in json.loads(${chainePython(fichiers)}).items():
    if contenu is None:
        if os.path.isfile(nom):
            os.remove(nom)
    else:
        with open(nom, 'w', encoding='utf-8', newline='') as f:
            f.write(contenu)
`,
    [],
  );
  if (r.issue.statut !== 'termine') throw new Error(`préparation des fichiers impossible (${derniereLigne(r.erreur)})`);
}

/** Les fichiers touchés par un test retrouvent ensuite l'état où l'élève les avait laissés. */
async function avecFichiers<T>(ctx: ContexteVerification, noms: string[], test: () => Promise<T>): Promise<T> {
  const sauvegarde = await lireFichiers(ctx, noms);
  try {
    return await test();
  } finally {
    await ecrireFichiers(ctx, sauvegarde);
  }
}

/**
 * Python : teste des fonctions, des classes, des objets.
 * `fichiers` sont créés (ou supprimés, avec null) juste avant, puis remis dans leur état d'origine.
 */
function testsPython(cas: Cas[], fichiers?: Record<string, string | null>): Verificateur {
  return regle((ctx) =>
    fichiers
      ? avecFichiers(ctx, Object.keys(fichiers), async () => {
          await ecrireFichiers(ctx, fichiers);
          return executerCas(ctx, cas);
        })
      : executerCas(ctx, cas),
  );
}

/** Une partie jouée avec des saisies prédéfinies : messages plus courts que scenarios() pour les jeux. */
interface Partie {
  entrees: string[];
  contient?: string[];
  evite?: string[];
}

function parties(liste: Partie[]): Verificateur {
  return regle(async (ctx) => {
    for (const p of liste) {
      const r = await ctx.executer(ctx.code, p.entrees);
      const coups = `En proposant les lettres ${p.entrees.join(', ')}`;
      if (r.tropLong) return `${coups}, votre programme ne s'arrête pas. Y aurait-il une boucle infinie ?`;
      if (r.saisiesEpuisees) return `${coups}, la partie devrait être terminée, mais votre programme demande encore une lettre.`;
      const probleme = problemeExecution(r, p.entrees);
      if (probleme) return probleme;
      const fin = lignes(r.sortie).slice(-3).join(' / ');
      for (const motif of p.contient ?? []) {
        if (!r.sortie.includes(motif)) return `${coups}, votre programme devrait afficher « ${motif} ». Les dernières lignes affichées sont : « ${fin} ».`;
      }
      for (const motif of p.evite ?? []) {
        if (r.sortie.includes(motif)) return `${coups}, votre programme ne devrait pas afficher « ${motif} ».`;
      }
    }
    return null;
  });
}

/** Une grille de morpion écrite ligne par ligne, par exemple grille('XO.', '.X.', 'O.X'). */
function grille(...rangees: string[]) {
  return {
    python: `[${rangees.map((r) => `[${[...r].map((c) => `'${c}'`).join(', ')}]`).join(', ')}]`,
    texte: `« ${rangees.map((r) => [...r].join(' ')).join(' / ')} »`,
  };
}

function testGagnant(attendu: string, ...rangees: string[]): Cas {
  const g = grille(...rangees);
  return { description: `Avec la grille ${g.texte}, \`gagnant(grille)\``, expression: `gagnant(${g.python})`, attendu, conseil: false };
}

function testEtat(attendu: string, ...rangees: string[]): Cas {
  const g = grille(...rangees);
  return { description: `Avec la grille ${g.texte}, \`etat_partie(grille)\``, expression: `etat_partie(${g.python})`, attendu: `'${attendu}'` };
}

function testAffichage(...rangees: string[]): Cas {
  const g = grille(...rangees);
  return {
    description: `Avec la grille ${g.texte}, \`afficher(grille)\``,
    avant: `afficher(${g.python})`,
    affiche: rangees.map((r) => [...r].join(' | ')).join('\n'),
  };
}

const BAT: Record<string, string> = { pierre: 'ciseaux', ciseaux: 'feuille', feuille: 'pierre' };

// ——— Erreurs et débogage ———

const chapitreErreurs: Chapitre = {
  titre: 'Erreurs et débogage',
  pages: [
    {
      id: 'traceback',
      titre: "Lire un message d'erreur",
      outil: 'editeur',
      etapes: [
        {
          texte: `Vous avez déjà croisé quelques erreurs dans la console. Quand un programme s'arrête sur une erreur, Python en dit davantage :

\`\`\`python
nombre_eleves = 0
total = 45
print(total / nombre_eleves)
\`\`\`

\`\`\`texte
Traceback (most recent call last):
  File "main.py", line 3, in <module>
    print(total / nombre_eleves)
          ~~~~~~^~~~~~~~~~~~~~~
ZeroDivisionError: division by zero
\`\`\`

Ce message s'appelle un *traceback*. Il se lit de bas en haut :

1. La dernière ligne donne le **type** de l'erreur (\`ZeroDivisionError\`), puis une explication (\`division by zero\`).
2. Juste au-dessus, Python recopie l'instruction fautive et souligne l'endroit exact avec \`~\` et \`^\`.
3. Encore au-dessus, \`File "main.py", line 3\` donne le **numéro de la ligne** : c'est cette ligne du programme qu'il faut examiner en premier.

Le programme de l'éditeur contient une erreur. Exécutez-le, repérez la ligne indiquée par le message, puis corrigez-la pour que le programme affiche \`Vous payez 6.0 euros\`.`,
          exigences: 'Corriger le programme pour qu’il affiche `Vous payez 6.0 euros`, sans erreur.',
          codeDepart: "prix_unitaire = 1.2\nquantite = 5\nprix_total = prix_unitaire * quantite\nprint('Vous payez', prix_totale, 'euros')\n",
          verifier: toutes(sansErreur(), sortieEgale('Vous payez 6.0 euros')),
          indices: [
            'Le message indique la ligne 4. Comparez le nom de variable utilisé sur cette ligne avec celui créé à la ligne 3.',
            "Python propose même la correction : `Did you mean: 'prix_total'?` signifie « Vouliez-vous dire prix_total ? »",
          ],
          solution: "prix_unitaire = 1.2\nquantite = 5\nprix_total = prix_unitaire * quantite\nprint('Vous payez', prix_total, 'euros')",
          puzzle: false,
        },
        {
          texte: `Quand l'erreur se produit dans une fonction, le traceback s'allonge : il montre le chemin suivi par Python, depuis l'appel de départ jusqu'à l'instruction qui a échoué.`,
          qcm: {
            question: `Voici un programme et le message qu'il produit :

\`\`\`python
def moyenne(notes):
    return sum(notes) / len(notes)

resultats = []
print(moyenne(resultats))
\`\`\`

\`\`\`texte
Traceback (most recent call last):
  File "main.py", line 5, in <module>
    print(moyenne(resultats))
          ~~~~~~~^^^^^^^^^^^
  File "main.py", line 2, in moyenne
    return sum(notes) / len(notes)
           ~~~~~~~~~~~^~~~~~~~~~~~
ZeroDivisionError: division by zero
\`\`\`

À quelle ligne se trouve l'opération qui a échoué ?`,
            choix: ['Ligne 5, dans le programme principal', 'Ligne 2, dans la fonction `moyenne`', 'Ligne 4, où la liste est créée'],
            bonne: 1,
            explication: `Les blocs \`File …\` vont du plus ancien au plus récent : la ligne 5 a appelé \`moyenne\`, puis la ligne 2, dans la fonction, a divisé par zéro. Le dernier bloc indique donc où le programme s'est arrêté.

La cause, elle, se trouve plus haut : la liste vide créée à la ligne 4. L'endroit où un programme s'arrête n'est pas toujours celui où se trouve l'erreur. Remontez le traceback, puis le programme, pour comprendre d'où vient la valeur fautive.`,
          },
        },
        {
          texte: `Avec l'habitude, vous reconnaîtrez les erreurs les plus fréquentes au premier coup d'œil :

- \`NameError\` : Python ne connaît pas ce nom. Faute de frappe, variable utilisée avant d'être créée, ou guillemets oubliés autour d'un texte.
- \`TypeError\` : l'opération ne convient pas au type des valeurs, comme \`'Total : ' + 5\` (un texte plus un nombre), ou une fonction appelée avec un mauvais nombre de paramètres.
- \`ValueError\` : le type est bon, mais pas la valeur, comme \`int('douze')\`.
- \`IndexError\` : la position demandée n'existe pas. \`[1, 2, 3][3]\` échoue, car les positions vont de 0 à 2.
- \`KeyError\` : la clé n'existe pas dans le dictionnaire. Le message affiche la clé cherchée, par exemple \`KeyError: 'Tom'\`.
- \`ZeroDivisionError\` : une division par zéro.
- \`AttributeError\` : la valeur n'a pas cette méthode, comme \`'abc'.push('d')\`.

\`SyntaxError\` et \`IndentationError\` sont à part : Python les détecte avant même de lancer le programme, parce que le code est mal écrit (parenthèse non fermée, deux-points oublié, décalage incorrect).`,
        },
        {
          texte: 'Entraînez-vous à prévoir une erreur sans exécuter le code.',
          qcm: {
            question: `Quelle erreur ce programme provoque-t-il ?

\`\`\`python
ages = {'Lina': 16, 'Tom': 17}
print(ages['lina'])
\`\`\``,
            choix: ['`NameError`', '`KeyError`', '`IndexError`', 'Aucune : il affiche `16`'],
            bonne: 1,
            explication:
              "Les clés d'un dictionnaire sont comparées exactement, majuscules comprises : `'lina'` et `'Lina'` sont deux textes différents. Python lève donc `KeyError: 'lina'`.",
          },
        },
        {
          texte: `Dernier exercice de cette page : le programme de l'éditeur calcule la moyenne de chaque élève, mais il contient **trois** erreurs. Python s'arrête à la première qu'il rencontre : corrigez-la, relancez, et recommencez jusqu'à ce que le programme fonctionne.

Une fois corrigé, il doit afficher exactement :

\`\`\`texte
Lina : 14.0
Tom : 10.0
Sam : 17.0
\`\`\``,
          exigences: 'Corriger les trois erreurs pour obtenir exactement les trois lignes attendues.',
          codeDepart: String.raw`eleves = [
    {'nom': 'Lina', 'notes': [14, 16, 12]},
    {'nom': 'Tom', 'notes': [9, 11, 10]},
    {'nom': 'Sam', 'notes': [17, 15, 19]},
]

for eleve in eleves:
    notes = eleve['notes']
    total = 0
    for i in range(len(notes) + 1):
        total = total + notes[i]
    moyenne = total / len(notes)
    print(eleve['Nom'] + ' : ' + moyenne)
`,
          verifier: toutes(sansErreur(), sortieEgale('Lina : 14.0\nTom : 10.0\nSam : 17.0')),
          indices: [
            'À chaque exécution, lisez la dernière ligne du message, puis la ligne indiquée par `line …`.',
            '`IndexError` : les positions d’une liste de 3 notes vont de 0 à 2. Quelles valeurs prend `i` avec `range(len(notes) + 1)` ?',
            "`KeyError: 'Nom'` : regardez comment la clé est écrite dans les dictionnaires. `TypeError` : un texte et un nombre ne s’additionnent pas, utilisez `str()` ou une f-string.",
          ],
          solution: String.raw`eleves = [
    {'nom': 'Lina', 'notes': [14, 16, 12]},
    {'nom': 'Tom', 'notes': [9, 11, 10]},
    {'nom': 'Sam', 'notes': [17, 15, 19]},
]

for eleve in eleves:
    notes = eleve['notes']
    total = 0
    for i in range(len(notes)):
        total = total + notes[i]
    moyenne = total / len(notes)
    print(eleve['nom'] + ' : ' + str(moyenne))`,
          puzzle: false,
        },
      ],
    },
    {
      id: 'deboguer',
      titre: 'Trouver une erreur de logique',
      outil: 'editeur',
      etapes: [
        {
          texte: `Certaines erreurs ne provoquent aucun message : le programme va jusqu'au bout, mais le résultat est faux. On parle d'erreur de logique, ou de *bug*.

Pour la trouver, la méthode la plus simple consiste à afficher les valeurs intermédiaires avec \`print()\`. Vous comparez alors ce que fait vraiment le programme avec ce que vous pensiez qu'il faisait :

\`\`\`python
def compter_pairs(nombres):
    compteur = 0
    for n in nombres:
        if n % 2 == 0:
            compteur = compteur + 1
        print('n =', n, '| compteur =', compteur)
    return compteur
\`\`\`

Une fois le bug trouvé, retirez ces \`print()\` de contrôle.

La fonction \`moyenne\` de l'éditeur se trompe : \`moyenne([10, 12, 14])\` donne \`4.666…\` au lieu de \`12.0\`. Ajoutez un \`print()\` dans la boucle pour suivre la valeur de \`total\`, trouvez le problème, puis corrigez-le.`,
          exigences: '`moyenne([10, 12, 14])` doit renvoyer `12.0`, et la fonction doit marcher pour n’importe quelle liste non vide.',
          codeDepart: 'def moyenne(notes):\n    for note in notes:\n        total = 0\n        total = total + note\n    return total / len(notes)\n\n\nprint(moyenne([10, 12, 14]))\n',
          verifier: toutes(
            sansErreur(),
            testsFonction('moyenne', [
              { appel: 'moyenne([10, 12, 14])', attendu: '12.0' },
              { appel: 'moyenne([7, 8])', attendu: '7.5' },
              { appel: 'moyenne([20])', attendu: '20.0' },
              { appel: 'moyenne([5, 15, 10, 10])', attendu: '10.0' },
            ]),
          ),
          indices: [
            "Ajoutez `print('total =', total)` dans la boucle, juste après l’addition, puis exécutez. Que remarquez-vous ?",
            '`total` repart de 0 à chaque tour, car `total = 0` est écrit **dans** la boucle.',
            'Placez `total = 0` avant la boucle, au même niveau que `for`.',
          ],
          solution: 'def moyenne(notes):\n    total = 0\n    for note in notes:\n        total = total + note\n    return total / len(notes)\n\n\nprint(moyenne([10, 12, 14]))',
        },
        {
          texte: `Autre source fréquente de bugs : \`return\` arrête la fonction **immédiatement**, même au milieu d'une boucle.

\`\`\`python
def premier_grand(nombres):
    for n in nombres:
        if n > 100:
            return n
    return None
\`\`\`

Ici, c'est voulu : dès qu'un nombre dépasse 100, inutile de regarder la suite. Si aucun ne dépasse, la boucle se termine et la fonction renvoie \`None\`, la valeur qui signifie « rien ».

La fonction \`contient_negatif\` de l'éditeur devrait renvoyer \`True\` si la liste contient au moins un nombre négatif, \`False\` sinon. Elle se trompe pour \`[3, -1, 4]\`. Testez-la avec plusieurs listes, trouvez pourquoi, puis corrigez-la.`,
          exigences: '`contient_negatif([3, -1, 4])` renvoie `True`, `contient_negatif([1, 2, 3])` et `contient_negatif([])` renvoient `False`.',
          codeDepart:
            'def contient_negatif(nombres):\n    for n in nombres:\n        if n < 0:\n            return True\n        else:\n            return False\n\n\nprint(contient_negatif([3, -1, 4]))\n',
          verifier: toutes(
            sansErreur(),
            testsFonction('contient_negatif', [
              { appel: 'contient_negatif([3, -1, 4])', attendu: 'True' },
              { appel: 'contient_negatif([-2])', attendu: 'True' },
              { appel: 'contient_negatif([1, 2, 3])', attendu: 'False' },
              { appel: 'contient_negatif([5, 6, -7])', attendu: 'True' },
              { appel: 'contient_negatif([])', attendu: 'False' },
            ]),
          ),
          indices: [
            'Ajoutez un `print(n)` au début de la boucle : combien de nombres la fonction examine-t-elle vraiment ?',
            'Dès le premier nombre, l’un des deux `return` est exécuté, et la fonction s’arrête.',
            'On ne peut conclure « pas de négatif » qu’après avoir examiné **tous** les nombres : le `return False` doit venir après la boucle.',
          ],
          solution:
            'def contient_negatif(nombres):\n    for n in nombres:\n        if n < 0:\n            return True\n    return False\n\n\nprint(contient_negatif([3, -1, 4]))',
        },
        {
          texte: `Autre symptôme : le programme ne s'arrête jamais. C'est souvent une boucle \`while\` dont la condition reste toujours vraie. Arrêtez le programme avec le bouton « Arrêter », puis cherchez quelle variable devrait changer à chaque tour.`,
          qcm: {
            question: `Ce programme devrait afficher le premier multiple de 4 à partir de 10, mais il ne s'arrête jamais. Pourquoi ?

\`\`\`python
n = 10
while n % 4 != 0:
    n + 1
print(n)
\`\`\``,
            choix: [
              '`n + 1` calcule une valeur mais ne la range nulle part : `n` reste égal à 10',
              '10 n’est pas un multiple de 4, donc la boucle ne peut pas se terminer',
              'Il faut un `print()` dans la boucle pour qu’elle avance',
            ],
            bonne: 0,
            explication:
              "Il fallait écrire `n = n + 1`. Sans le `=`, Python calcule 11 puis oublie aussitôt ce résultat : la condition `n % 4 != 0` reste vraie pour toujours. Avec la correction, `n` passe à 11, puis à 12, et la boucle s'arrête.",
          },
        },
        {
          texte: `Les bugs se cachent souvent aux **cas limites** : la première ou la dernière valeur d'un intervalle, une liste vide, zéro… Quand vous testez une fonction, essayez toujours ces valeurs-là, et pas seulement un cas « au milieu ».

Un cinéma applique ces tarifs :

- moins de 4 ans : gratuit (\`0\`)
- de 4 à 17 ans inclus : \`5\` euros
- 18 ans et plus : \`9\` euros

La fonction \`tarif\` de l'éditeur donne le bon prix pour 10 ans et pour 30 ans, mais elle contient deux erreurs. Testez-la aux âges limites, puis corrigez-la.

> En résumé, face à un bug : reproduisez-le, affichez les valeurs intermédiaires, testez les cas limites, et ne modifiez qu'une chose à la fois.`,
          exigences: '`tarif(3)` → `0`, `tarif(4)` → `5`, `tarif(17)` → `5`, `tarif(18)` → `9`.',
          codeDepart:
            'def tarif(age):\n    if age <= 4:\n        return 0\n    elif age < 17:\n        return 5\n    else:\n        return 9\n\n\nprint(tarif(10))\nprint(tarif(30))\n',
          verifier: toutes(
            sansErreur(),
            testsFonction('tarif', [
              { appel: 'tarif(10)', attendu: '5' },
              { appel: 'tarif(3)', attendu: '0' },
              { appel: 'tarif(4)', attendu: '5' },
              { appel: 'tarif(17)', attendu: '5' },
              { appel: 'tarif(18)', attendu: '9' },
              { appel: 'tarif(0)', attendu: '0' },
              { appel: 'tarif(65)', attendu: '9' },
            ]),
          ),
          indices: [
            'Ajoutez des `print(tarif(…))` pour 3, 4, 17 et 18 ans, et comparez avec les règles.',
            'À 4 ans, on paie déjà 5 euros : la première condition ne doit pas inclure 4. À 17 ans, on paie encore 5 euros.',
            'Pour la gratuité, la condition devient `age < 4`. Corrigez de même celle du tarif à 5 euros, pour qu’elle inclue 17 ans.',
          ],
          solution:
            'def tarif(age):\n    if age < 4:\n        return 0\n    elif age < 18:\n        return 5\n    else:\n        return 9\n\n\nprint(tarif(10))\nprint(tarif(30))',
        },
      ],
    },
    {
      id: 'try-except',
      titre: 'Gérer les erreurs avec try',
      outil: 'editeur',
      etapes: [
        {
          texte: `Quand un programme demande un nombre, l'utilisateur peut taper n'importe quoi. Avec \`int(input())\`, une réponse comme \`douze\` provoque une \`ValueError\`, et le programme s'arrête.

Plutôt que de laisser le programme s'arrêter, on peut **intercepter** l'erreur avec \`try\` et \`except\` :

\`\`\`python
texte = input('Un nombre ? ')
try:
    nombre = int(texte)
    print('Le double vaut', nombre * 2)
except ValueError:
    print("Ce n'est pas un nombre entier.")
\`\`\`

Python exécute le bloc \`try\`. Si une \`ValueError\` survient, il abandonne ce bloc et passe au bloc \`except\`. Si tout se passe bien, le bloc \`except\` est ignoré.

Précisez toujours le type d'erreur attendu après \`except\` : les autres erreurs, comme une faute de frappe dans un nom, continueront ainsi de s'afficher normalement.

Le programme de l'éditeur demande l'âge de l'utilisateur. Complétez-le : si la réponse est un nombre entier, affichez \`Dans 10 ans, vous aurez … ans.\` ; sinon, affichez \`Saisie invalide.\``,
          exigences: 'Pour `17`, afficher `Dans 10 ans, vous aurez 27 ans.` ; pour une réponse qui n’est pas un entier, afficher `Saisie invalide.`',
          codeDepart: "texte = input('Votre âge ? ')\n",
          verifier: toutes(
            sansErreur(),
            codeUtilise(/\btry\s*:/, 'Utilisez un bloc `try` / `except` pour intercepter l’erreur.'),
            codeUtilise(/\bexcept\s*\(?\s*ValueError\b/, 'Précisez le type d’erreur à intercepter : `except ValueError:`.'),
            scenarios([
              { entrees: ['17'], contient: ['Dans 10 ans, vous aurez 27 ans.'], evite: ['Saisie invalide'] },
              { entrees: ['dix-sept'], contient: ['Saisie invalide.'], evite: ['Dans 10 ans'] },
              { entrees: ['16.5'], contient: ['Saisie invalide.'], evite: ['Dans 10 ans'] },
              { entrees: ['40'], contient: ['Dans 10 ans, vous aurez 50 ans.'] },
            ]),
          ),
          indices: [
            'Placez la conversion `int(texte)` **et** l’affichage du résultat dans le bloc `try`.',
            "Le bloc `except ValueError:` contient seulement `print('Saisie invalide.')`.",
            'Dans le `try` : `age = int(texte)`, puis l’affichage de la phrase, avec `age + 10`.',
          ],
          solution:
            "texte = input('Votre âge ? ')\ntry:\n    age = int(texte)\n    print('Dans 10 ans, vous aurez', age + 10, 'ans.')\nexcept ValueError:\n    print('Saisie invalide.')",
        },
        {
          texte: `Retenez bien l'ordre d'exécution : dès qu'une erreur survient dans le bloc \`try\`, la suite de ce bloc est sautée.`,
          qcm: {
            question: `Qu'affiche ce programme ?

\`\`\`python
try:
    print('A')
    nombre = int('trois')
    print('B')
except ValueError:
    print('C')
print('D')
\`\`\``,
            choix: ['`A`, `B`, `C`, `D`', '`A`, `C`, `D`', '`A`, `C`', '`C`, `D`'],
            bonne: 1,
            explication:
              "`A` s'affiche, puis `int('trois')` lève une `ValueError` : `print('B')` est sauté et Python passe au bloc `except`, qui affiche `C`. L'erreur ayant été traitée, le programme continue normalement après le `try` et affiche `D`.",
          },
        },
        {
          texte: `Afficher « Saisie invalide » évite l'arrêt du programme ; reposer la question est encore mieux. Pour répéter la question jusqu'à obtenir une réponse correcte, on combine \`try\` avec une boucle \`while True\`, qui tourne sans fin, et l'instruction \`break\`, qui fait sortir de la boucle immédiatement :

\`\`\`python
while True:
    texte = input('Un nombre ? ')
    try:
        nombre = int(texte)
        break
    except ValueError:
        print("Ce n'est pas un nombre, recommencez.")
print('Merci, vous avez tapé', nombre)
\`\`\`

Si la conversion réussit, \`break\` est atteint et la boucle s'arrête. Sinon, Python passe au bloc \`except\`, puis la boucle recommence.

Une place de cinéma coûte 12 euros. Complétez le programme : il demande \`Combien de places ? \` jusqu'à obtenir un nombre entier, en affichant \`Saisie invalide.\` après chaque mauvaise réponse, puis il affiche le prix total, par exemple \`Total : 36 euros\` pour 3 places.`,
          exigences: 'Reposer la question tant que la réponse n’est pas un entier, puis afficher `Total : … euros`.',
          codeDepart: 'prix_place = 12\n',
          verifier: toutes(
            sansErreur(),
            codeUtilise(/\bwhile\b/, 'Utilisez une boucle `while` pour reposer la question.'),
            codeUtilise(/\btry\s*:/, 'Utilisez `try` / `except` pour détecter les réponses invalides.'),
            scenarios([
              { entrees: ['3'], contient: ['Total : 36 euros'], evite: ['Saisie invalide'] },
              { entrees: ['trois', '3'], contient: ['Saisie invalide.', 'Total : 36 euros'] },
              { entrees: ['deux', '2.5', '10'], contient: ['Total : 120 euros'] },
            ]),
          ),
          indices: [
            'Reprenez l’exemple : la question, la conversion et le `break` sont tous dans la boucle.',
            'Le calcul du total et son affichage viennent **après** la boucle, sans indentation.',
            "Après la boucle, si le nombre de places est rangé dans `places` : `print('Total :', places * prix_place, 'euros')`.",
          ],
          solution:
            "prix_place = 12\nwhile True:\n    texte = input('Combien de places ? ')\n    try:\n        places = int(texte)\n        break\n    except ValueError:\n        print('Saisie invalide.')\nprint('Total :', places * prix_place, 'euros')",
        },
        {
          texte: `\`try\` fonctionne aussi dans une boucle \`for\` : chaque élément est traité séparément, et un élément invalide n'arrête pas tout.

\`\`\`python
for texte in ['4', 'x', '9']:
    try:
        print(int(texte) * 10)
    except ValueError:
        print(texte, 'est ignoré')
\`\`\`

Ce programme affiche \`40\`, \`x est ignoré\`, puis \`90\`.

Un bloc ne peut pas être vide. Quand il n'y a rien à faire, on écrit \`pass\`, l'instruction qui ne fait rien :

\`\`\`python
except ValueError:
    pass
\`\`\`

Écrivez une fonction \`entiers_valides(textes)\` qui reçoit une liste de textes et renvoie la liste des entiers qu'on peut en tirer, dans l'ordre, en ignorant les textes qui ne sont pas des entiers. Par exemple, \`entiers_valides(['12', 'abc', '7'])\` renvoie \`[12, 7]\`.

> \`int()\` accepte les nombres négatifs (\`'-4'\`) et ignore les espaces autour (\`' 8 '\`) : laissez-le décider, plutôt que d'examiner les caractères vous-même.`,
          exigences: "`entiers_valides(['12', 'abc', '7'])` renvoie `[12, 7]` ; `entiers_valides(['-4', ' 8 ', '3.5'])` renvoie `[-4, 8]`.",
          codeDepart: "def entiers_valides(textes):\n    resultat = []\n    \n    return resultat\n\n\nprint(entiers_valides(['12', 'abc', '7']))\n",
          verifier: toutes(
            sansErreur(),
            codeUtilise(/\btry\s*:/, 'Utilisez `try` / `except` pour reconnaître les textes qui ne sont pas des entiers.'),
            testsFonction('entiers_valides', [
              { appel: "entiers_valides(['12', 'abc', '7'])", attendu: '[12, 7]' },
              { appel: "entiers_valides(['-4', ' 8 ', '3.5', ''])", attendu: '[-4, 8]' },
              { appel: 'entiers_valides([])', attendu: '[]' },
              { appel: "entiers_valides(['x', 'y'])", attendu: '[]' },
              { appel: "entiers_valides(['0', '100'])", attendu: '[0, 100]' },
            ]),
          ),
          indices: [
            'Parcourez `textes` avec une boucle `for`, et essayez de convertir chaque texte avec `int()` dans un bloc `try`.',
            'Dans le `try`, ajoutez le nombre converti à `resultat` avec `append`.',
            'Le bloc `except ValueError:` n’a rien à faire : il contient seulement `pass`.',
          ],
          solution:
            "def entiers_valides(textes):\n    resultat = []\n    for texte in textes:\n        try:\n            resultat.append(int(texte))\n        except ValueError:\n            pass\n    return resultat\n\n\nprint(entiers_valides(['12', 'abc', '7']))",
        },
      ],
    },
  ],
};

// ——— Modules ———

const chapitreModules: Chapitre = {
  titre: 'Les modules',
  pages: [
    {
      id: 'modules',
      titre: 'Importer un module',
      outil: 'editeur',
      etapes: [
        {
          texte: `Python est livré avec une grande collection de **modules** : des fichiers de code prêts à l'emploi, rangés par thème. Pour utiliser un module, on l'importe au début du programme avec \`import\`. On écrit ensuite le nom du module, un point, puis ce qu'on veut utiliser :

\`\`\`python
import math

print(math.sqrt(16))    # racine carrée : 4.0
print(math.pi)          # 3.141592653589793
print(math.floor(2.7))  # arrondi vers le bas : 2
print(math.ceil(2.1))   # arrondi vers le haut : 3
\`\`\`

Dans un triangle rectangle, le plus grand côté (l'hypoténuse) se calcule à partir des deux autres côtés \`a\` et \`b\` : c'est la racine carrée de \`a * a + b * b\`.

Complétez le programme pour qu'il affiche la longueur de l'hypoténuse, calculée avec \`math.sqrt\`.`,
          exigences: 'Avec les côtés 3 et 4, afficher `5.0`, calculé avec `math.sqrt`.',
          codeDepart: "import math\n\na = int(input('Premier côté ? '))\nb = int(input('Second côté ? '))\n",
          verifier: toutes(
            sansErreur(),
            codeUtilise(/\bsqrt\s*\(/, 'Calculez la racine carrée avec `math.sqrt()`.'),
            scenarios([
              { entrees: ['3', '4'], contient: [/\b5\.0\s*$/], message: 'Avec les côtés 3 et 4, votre programme doit afficher 5.0 à la fin.' },
              { entrees: ['5', '12'], contient: [/\b13\.0\s*$/], message: 'Avec les côtés 5 et 12, votre programme doit afficher 13.0 à la fin.' },
              { entrees: ['8', '15'], contient: [/\b17\.0\s*$/], message: 'Avec les côtés 8 et 15, votre programme doit afficher 17.0 à la fin.' },
            ]),
          ),
          indices: ['Calculez d’abord `a * a + b * b`, puis donnez ce résultat à `math.sqrt()`.', 'Affichez la valeur renvoyée par `math.sqrt(…)` avec `print()`, comme n’importe quelle valeur.'],
          solution: "import math\n\na = int(input('Premier côté ? '))\nb = int(input('Second côté ? '))\nprint(math.sqrt(a * a + b * b))",
        },
        {
          texte: `Le nom du module, placé devant la fonction, indique d'où elle vient. Que se passe-t-il si on l'oublie ?`,
          qcm: {
            question: `Qu'affiche ce programme ?

\`\`\`python
import math
print(sqrt(25))
\`\`\``,
            choix: ['`5.0`', '`5`', 'Une erreur `NameError`'],
            bonne: 2,
            explication:
              "`import math` donne accès au module sous le nom `math`, et à rien d'autre. Python ne connaît pas `sqrt` seul : il faut écrire `math.sqrt(25)`, ou utiliser la forme d'import présentée juste après.",
          },
        },
        {
          texte: `Quand on utilise souvent les mêmes fonctions d'un module, on peut les importer directement par leur nom avec \`from … import …\` :

\`\`\`python
from math import pi, sqrt

print(sqrt(9))  # plus besoin d'écrire math.sqrt
\`\`\`

Pour arrondir un résultat, Python fournit \`round(valeur, chiffres)\`, sans rien importer :

\`\`\`python
print(round(3.14159, 2))  # 3.14
\`\`\`

Écrivez une fonction \`aire_disque(r)\` qui renvoie l'aire d'un disque de rayon \`r\`, c'est-à-dire \`pi * r * r\`, arrondie à 2 chiffres après la virgule. Utilisez \`pi\`, déjà importé avec \`from math import pi\`, plutôt que de recopier sa valeur.`,
          exigences: '`aire_disque(1)` renvoie `3.14`, `aire_disque(2.5)` renvoie `19.63`.',
          codeDepart: 'from math import pi\n\n\ndef aire_disque(r):\n    \n\nprint(aire_disque(1))\n',
          verifier: toutes(
            sansErreur(),
            codeUtilise(/\bfrom\s+math\s+import\b/, 'Importez `pi` avec `from math import pi`.'),
            testsFonction('aire_disque', [
              { appel: 'aire_disque(1)', attendu: '3.14' },
              { appel: 'aire_disque(2.5)', attendu: '19.63' },
              { appel: 'aire_disque(100)', attendu: '31415.93' },
              { appel: 'aire_disque(0)', attendu: '0.0' },
            ]),
          ),
          indices: ['L’aire vaut `pi * r * r`.', 'Donnez ce calcul à `round(…, 2)`, et renvoyez le résultat avec `return`.'],
          solution: 'from math import pi\n\n\ndef aire_disque(r):\n    return round(pi * r * r, 2)\n\n\nprint(aire_disque(1))',
        },
        {
          texte: `Les arrondis de \`math\` servent souvent dans les problèmes de la vie courante. Une boîte contient 6 œufs : pour ranger 13 œufs, il faut 3 boîtes, dont une incomplète. Autrement dit, on divise, puis on arrondit **vers le haut**.

Écrivez une fonction \`boites_necessaires(oeufs)\` qui renvoie le nombre de boîtes de 6 nécessaires pour ranger \`oeufs\` œufs.

> Il existe des dizaines d'autres modules : \`random\` pour le hasard (page suivante), \`datetime\` pour les dates, \`statistics\` pour les moyennes et les médianes…`,
          exigences: '`boites_necessaires(12)` renvoie `2`, `boites_necessaires(13)` renvoie `3`, `boites_necessaires(0)` renvoie `0`.',
          codeDepart: 'import math\n\n\ndef boites_necessaires(oeufs):\n    \n\nprint(boites_necessaires(13))\n',
          verifier: toutes(
            sansErreur(),
            testsFonction('boites_necessaires', [
              { appel: 'boites_necessaires(12)', attendu: '2' },
              { appel: 'boites_necessaires(13)', attendu: '3' },
              { appel: 'boites_necessaires(1)', attendu: '1' },
              { appel: 'boites_necessaires(0)', attendu: '0' },
              { appel: 'boites_necessaires(30)', attendu: '5' },
              { appel: 'boites_necessaires(31)', attendu: '6' },
            ]),
          ),
          indices: [
            '`13 / 6` donne `2.1666…` : il faut arrondir ce résultat vers le haut.',
            '`math.ceil()` arrondit vers le haut, et renvoie un entier.',
            'Divisez `oeufs` par 6, donnez le résultat à `math.ceil()`, et renvoyez le nombre obtenu avec `return`.',
          ],
          solution: 'import math\n\n\ndef boites_necessaires(oeufs):\n    return math.ceil(oeufs / 6)\n\n\nprint(boites_necessaires(13))',
        },
      ],
    },
    {
      id: 'hasard',
      titre: 'Le hasard avec random',
      outil: 'editeur',
      etapes: [
        {
          texte: `Le module \`random\` produit des valeurs au hasard, ce qui est indispensable pour les jeux et les simulations :

\`\`\`python
import random

print(random.randint(1, 10))  # un entier entre 1 et 10
\`\`\`

Contrairement à \`range\`, \`randint(a, b)\` inclut les **deux** bornes : \`randint(1, 10)\` peut donner 1 comme 10.

Écrivez une fonction \`lancer_de()\`, sans paramètre, qui renvoie le résultat d'un dé à six faces : un entier au hasard entre 1 et 6.`,
          exigences: '`lancer_de()` renvoie un entier au hasard entre 1 et 6, et chacune des six faces doit pouvoir sortir.',
          codeDepart: 'import random\n\n\ndef lancer_de():\n    \n\nprint(lancer_de())\n',
          verifier: toutes(
            sansErreur(),
            testsPython([
              {
                description: 'Sur 1 200 appels de `lancer_de()`, les valeurs obtenues',
                expression: 'sorted(set(lancer_de() for _ in range(1200)))',
                attendu: '[1, 2, 3, 4, 5, 6]',
              },
            ]),
          ),
          indices: ['Utilisez `random.randint()` : quelles bornes donnent les six faces d’un dé ?', 'Renvoyez directement le tirage avec `return random.randint(…)`.'],
          solution: 'import random\n\n\ndef lancer_de():\n    return random.randint(1, 6)\n\n\nprint(lancer_de())',
        },
        {
          texte: `Le résultat change à chaque appel : c'est pourquoi la vérification a lancé votre dé 1 200 fois, pour s'assurer que les six faces sortent.

Dans beaucoup de jeux de plateau, on lance deux dés et on avance de la somme. Écrivez une fonction \`deux_des()\` qui simule ce lancer et renvoie la somme des deux dés.

> Lancer deux dés ne revient pas à tirer un nombre entre 2 et 12 : toutes les sommes ne sont pas aussi probables. Il n'y a qu'une façon d'obtenir 2 (1 et 1), mais six façons d'obtenir 7 (1 et 6, 2 et 5…) : le 7 sort donc six fois plus souvent que le 2.`,
          exigences: '`deux_des()` renvoie la somme de deux dés à six faces, lancés séparément.',
          codeDepart: 'import random\n\n\ndef deux_des():\n    \n\nprint(deux_des())\n',
          verifier: toutes(
            sansErreur(),
            testsPython([
              {
                description: 'Sur 3 000 appels de `deux_des()`, les valeurs obtenues',
                expression: 'sorted(set(deux_des() for _ in range(3000)))',
                attendu: '[2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]',
              },
              {
                description: 'Sur 3 600 appels de `deux_des()`',
                expression: 'sum(1 for _ in range(3600) if deux_des() == 7) > 450',
                attendu: 'True',
                message:
                  'Sur 3 600 lancers, votre fonction donne 7 bien moins souvent que deux vrais dés, qui le donnent environ 600 fois. Tirez deux dés séparément, chacun entre 1 et 6, puis additionnez-les.',
              },
            ]),
          ),
          indices: ['Lancez un premier dé avec `random.randint(1, 6)`, puis un second.', 'Additionnez les deux tirages, et renvoyez le résultat avec `return`.'],
          solution: 'import random\n\n\ndef deux_des():\n    return random.randint(1, 6) + random.randint(1, 6)\n\n\nprint(deux_des())',
        },
        {
          texte: `\`random.choice(liste)\` renvoie un élément de la liste, pris au hasard :

\`\`\`python
import random

couleurs = ['rouge', 'vert', 'bleu']
print(random.choice(couleurs))
\`\`\`

Programmez une partie de pierre-feuille-ciseaux contre l'ordinateur. La pierre bat les ciseaux, les ciseaux battent la feuille, et la feuille bat la pierre. Le programme :

1. demande le coup du joueur : \`pierre\`, \`feuille\` ou \`ciseaux\` ;
2. tire au hasard le coup de l'ordinateur et l'affiche, par exemple \`L'ordinateur joue : ciseaux\` ;
3. affiche \`Gagné !\`, \`Perdu !\` ou \`Égalité !\`.`,
          exigences: "Afficher le coup tiré au hasard (`L'ordinateur joue : …`), puis `Gagné !`, `Perdu !` ou `Égalité !` selon les règles.",
          codeDepart: "import random\n\njoueur = input('pierre, feuille ou ciseaux ? ')\n",
          verifier: toutes(
            sansErreur(),
            regle(async (ctx) => {
              const vus = new Set<string>();
              for (let tour = 0; tour < 4; tour++) {
                for (const joueur of ['pierre', 'feuille', 'ciseaux']) {
                  const r = await ctx.executer(ctx.code, [joueur]);
                  const probleme = problemeExecution(r, [joueur]);
                  if (probleme) return probleme;
                  const coup = /joue\s*:?\s*(pierre|feuille|ciseaux)/i.exec(r.sortie);
                  if (!coup) return `Quand vous jouez ${joueur}, la ligne « L'ordinateur joue : … » est introuvable dans ce qu'affiche votre programme.`;
                  const ordi = coup[1].toLowerCase();
                  vus.add(ordi);
                  const attendu = ordi === joueur ? 'Égalité !' : BAT[joueur] === ordi ? 'Gagné !' : 'Perdu !';
                  const annonces = [/gagn[ée]/i, /perdu/i, /[ée]galit[ée]/i].filter((m) => m.test(r.sortie)).length;
                  if (!r.sortie.includes(attendu) || annonces !== 1) {
                    return `Quand vous jouez ${joueur} et que l'ordinateur joue ${ordi}, le programme doit afficher « ${attendu} », et seulement cela. Il affiche : « ${lignes(r.sortie).slice(1).join(' / ')} ».`;
                  }
                }
              }
              if (vus.size < 2) return `Sur 12 parties, l'ordinateur a toujours joué ${[...vus][0]} : son coup doit être tiré au hasard avec \`random.choice()\`.`;
              return null;
            }),
          ),
          indices: [
            "Tirez le coup de l’ordinateur avec `random.choice(['pierre', 'feuille', 'ciseaux'])` et rangez-le dans une variable `ordi`.",
            'Traitez d’abord l’égalité (`joueur == ordi`), puis les cas où le joueur gagne ; tous les autres cas sont perdus.',
            "Un dictionnaire simplifie les règles : avec `bat = {'pierre': 'ciseaux', 'ciseaux': 'feuille', 'feuille': 'pierre'}`, le joueur gagne si `bat[joueur] == ordi`.",
          ],
          solution: `import random

joueur = input('pierre, feuille ou ciseaux ? ')
ordi = random.choice(['pierre', 'feuille', 'ciseaux'])
print("L'ordinateur joue :", ordi)
bat = {'pierre': 'ciseaux', 'ciseaux': 'feuille', 'feuille': 'pierre'}
if joueur == ordi:
    print('Égalité !')
elif bat[joueur] == ordi:
    print('Gagné !')
else:
    print('Perdu !')`,
        },
        {
          texte: `Le hasard complique les tests : comment vérifier un programme dont le résultat change à chaque exécution ? \`random.seed(n)\` fixe le point de départ du générateur de hasard, qu'on appelle la **graine** (*seed* en anglais). Avec la même valeur \`n\`, le programme tire alors exactement la même suite de nombres à chaque exécution :

\`\`\`python
import random

random.seed(42)
print(random.randint(1, 100))  # toujours le même nombre
\`\`\`

Le programme de l'éditeur lance cinq dés. Exécutez-le deux fois : les résultats changent. Ajoutez \`random.seed(2024)\` pour que les cinq résultats soient identiques d'une exécution à l'autre.

> En dehors des tests, on ne fixe pas la graine : le jeu deviendrait prévisible.`,
          exigences: 'Deux exécutions successives affichent les mêmes cinq résultats.',
          codeDepart: 'import random\n\nfor i in range(5):\n    print(random.randint(1, 6))\n',
          verifier: toutes(
            sansErreur(),
            codeUtilise(/\bseed\s*\(/, 'Utilisez `random.seed()` pour fixer le point de départ du hasard.'),
            regle(async (ctx) => {
              const sorties: string[][] = [];
              for (let i = 0; i < 2; i++) {
                const r = await ctx.executer(ctx.code, []);
                const probleme = problemeExecution(r);
                if (probleme) return probleme;
                sorties.push(lignes(r.sortie));
              }
              const [premiere, seconde] = sorties;
              if (premiere.length !== 5 || !premiere.every((l) => /^[1-6]$/.test(l))) {
                return 'Le programme doit toujours afficher cinq résultats de dé, un par ligne, et rien d’autre.';
              }
              if (premiere.join() !== seconde.join()) return 'Deux exécutions donnent des résultats différents : appelez `random.seed(2024)` avant de lancer les dés.';
              if (new Set(premiere).size === 1) {
                return 'Les cinq dés donnent la même valeur : `random.seed()` est sans doute dans la boucle, et le hasard repart du même point à chaque tour. Placez-le avant la boucle.';
              }
              return null;
            }),
          ),
          indices: ['La ligne `random.seed(2024)` doit être exécutée une seule fois, avant le premier tirage.', 'Placez-la juste après `import random`, avant la boucle.'],
          solution: 'import random\n\nrandom.seed(2024)\nfor i in range(5):\n    print(random.randint(1, 6))',
        },
      ],
    },
  ],
};

// ——— Fichiers ———

const chapitreFichiers: Chapitre = {
  titre: 'Les fichiers',
  pages: [
    {
      id: 'fichiers',
      titre: 'Lire et écrire des fichiers',
      outil: 'editeur',
      etapes: [
        {
          texte: `Les variables disparaissent dès que le programme se termine. Pour conserver des données, on les enregistre dans un **fichier**.

On ouvre un fichier avec \`open(nom, mode)\`. Le mode \`'w'\` (*write*, écrire) crée le fichier, ou le vide s'il existait déjà. La méthode \`write()\` y écrit du texte :

\`\`\`python
with open('salut.txt', 'w') as f:
    f.write('Bonjour\\n')
    f.write('Au revoir\\n')
\`\`\`

- \`with … as f:\` ouvre le fichier et le range dans la variable \`f\`. À la fin du bloc indenté, Python ferme le fichier automatiquement.
- \`write()\` n'ajoute pas de retour à la ligne : c'est à vous d'écrire \`\\n\`.

> Ici, les fichiers sont enregistrés dans la mémoire du navigateur : ils disparaissent quand vous fermez ou rechargez la page.

Complétez le programme pour qu'il écrive une liste de courses dans \`courses.txt\` : \`pain\`, \`lait\` et \`pommes\`, un article par ligne. La fin du programme relit le fichier pour vous montrer son contenu : tant que le fichier n'a pas été créé, cette relecture provoque une \`FileNotFoundError\` (fichier introuvable).`,
          exigences: '`courses.txt` doit contenir trois lignes : `pain`, `lait` et `pommes`.',
          codeDepart: "# Écrivez la liste de courses dans courses.txt\n\n\n# Relecture du fichier, pour voir ce qu'il contient\nwith open('courses.txt') as f:\n    print(f.read())\n",
          verifier: toutes(
            sansErreur(),
            codeUtilise(/\.write\s*\(/, 'Écrivez dans le fichier avec `f.write(…)`.'),
            regle((ctx) =>
              avecFichiers(ctx, ['courses.txt'], async () => {
                await ecrireFichiers(ctx, { 'courses.txt': null });
                const r = await ctx.executer(ctx.code, []);
                const probleme = problemeExecution(r);
                if (probleme) return probleme;
                const contenu = (await lireFichiers(ctx, ['courses.txt']))['courses.txt'];
                if (contenu === null) return "Votre programme ne crée pas le fichier `courses.txt`. Vérifiez son nom, et le mode `'w'`.";
                if (normaliser(contenu) === 'pain\nlait\npommes') return null;
                if (contenu.replace(/\s/g, '') === 'painlaitpommes') {
                  return "Les trois articles sont collés sur une seule ligne : `write()` n'ajoute pas de retour à la ligne. Terminez chaque article par `'\\n'`.";
                }
                return `Le fichier contient « ${lignes(contenu).join(' / ')} » : on attend pain, lait et pommes, un article par ligne.`;
              }),
            ),
          ),
          indices: ["Ouvrez le fichier en écriture : `with open('courses.txt', 'w') as f:`", "Dans ce bloc, écrivez un `f.write()` par article, chacun terminé par `\\n` : `f.write('pain\\n')`…"],
          solution: String.raw`with open('courses.txt', 'w') as f:
    f.write('pain\n')
    f.write('lait\n')
    f.write('pommes\n')

with open('courses.txt') as f:
    print(f.read())`,
        },
        {
          texte: `Pour lire un fichier, on l'ouvre avec le mode \`'r'\` (*read*, lire), qui est le mode par défaut. \`f.read()\` renvoie tout le contenu d'un coup, dans une seule chaîne. Mais le plus souvent, on parcourt le fichier **ligne par ligne** avec une boucle \`for\` :

\`\`\`python
with open('courses.txt') as f:
    for ligne in f:
        print('Article :', ligne.strip())
\`\`\`

Chaque ligne lue se termine par le retour à la ligne \`\\n\`. La méthode \`strip()\` retire ce caractère invisible, ainsi que les espaces, au début et à la fin du texte.

Le programme de l'éditeur crée un fichier \`scores.txt\` qui contient un score par ligne. Écrivez la fonction \`somme_fichier(nom_fichier)\` : elle ouvre le fichier dont on lui donne le nom, et renvoie la somme des nombres qu'il contient.`,
          exigences: "`somme_fichier('scores.txt')` renvoie `49`, et la fonction marche avec n'importe quel fichier qui contient un nombre par ligne.",
          codeDepart: String.raw`def somme_fichier(nom_fichier):
    total = 0

    return total


with open('scores.txt', 'w') as f:
    f.write('12\n7\n30\n')

print(somme_fichier('scores.txt'))
`,
          verifier: toutes(
            sansErreur(),
            testsPython(
              [
                { description: 'Avec un fichier contenant `3`, `5` et `10`, `somme_fichier(…)`', expression: "somme_fichier('essai_somme_1.txt')", attendu: '18' },
                { description: 'Avec un fichier contenant seulement `100`, `somme_fichier(…)`', expression: "somme_fichier('essai_somme_2.txt')", attendu: '100' },
                { description: 'Avec un fichier vide, `somme_fichier(…)`', expression: "somme_fichier('essai_somme_3.txt')", attendu: '0' },
                { description: 'Avec un fichier contenant `-4`, `20` et `6`, `somme_fichier(…)`', expression: "somme_fichier('essai_somme_4.txt')", attendu: '22' },
              ],
              { 'essai_somme_1.txt': '3\n5\n10\n', 'essai_somme_2.txt': '100', 'essai_somme_3.txt': '', 'essai_somme_4.txt': '-4\n20\n6\n' },
            ),
          ),
          indices: [
            "Ouvrez le fichier avec `with open(nom_fichier) as f:` : utilisez le paramètre, et non le nom `'scores.txt'` écrit en dur.",
            'Parcourez les lignes avec `for ligne in f:`, et ajoutez chacune à `total`.',
            'Une ligne lue est du texte. Convertissez-la avec `int()`, qui ignore le retour à la ligne : `total = total + int(ligne)`.',
          ],
          solution: String.raw`def somme_fichier(nom_fichier):
    total = 0
    with open(nom_fichier) as f:
        for ligne in f:
            total = total + int(ligne)
    return total


with open('scores.txt', 'w') as f:
    f.write('12\n7\n30\n')

print(somme_fichier('scores.txt'))`,
        },
        {
          texte: `Il existe un troisième mode, \`'a'\` (*append*, ajouter) : il ouvre le fichier sans l'effacer, et écrit à la suite de ce qu'il contient déjà. Si le fichier n'existe pas, il est créé.`,
          qcm: {
            question: `Que contient \`notes.txt\` après ce programme ?

\`\`\`python
with open('notes.txt', 'w') as f:
    f.write('un\\n')
with open('notes.txt', 'w') as f:
    f.write('deux\\n')
with open('notes.txt', 'a') as f:
    f.write('trois\\n')
\`\`\``,
            choix: ['`un`, `deux` et `trois`', '`deux` et `trois`', '`trois` seulement', '`un` et `trois`'],
            bonne: 1,
            explication:
              "Le deuxième `open` en mode `'w'` vide le fichier : `un` est effacé et remplacé par `deux`. Le mode `'a'` ajoute ensuite `trois` à la suite, sans rien effacer. Retenez-le : `'w'` repart de zéro, `'a'` complète.",
          },
        },
        {
          texte: `Avec le mode \`'a'\`, un fichier peut grandir d'une exécution à l'autre. Écrivez un petit journal de bord : le programme demande un message, l'ajoute à la fin de \`journal.txt\`, puis relit le fichier et affiche tous les messages enregistrés, un par ligne.

Exécutez-le plusieurs fois : les messages des exécutions précédentes doivent toujours être là.`,
          exigences: 'Chaque exécution ajoute le message à `journal.txt` sans effacer les précédents, puis affiche tous les messages.',
          codeDepart: "message = input('Votre message : ')\n\n# 1. Ajoutez le message à la fin de journal.txt\n\n# 2. Relisez journal.txt et affichez chaque message\n",
          verifier: toutes(
            sansErreur(),
            regle((ctx) =>
              avecFichiers(ctx, ['journal.txt'], async () => {
                await ecrireFichiers(ctx, { 'journal.txt': null });
                let derniere: ResultatCapture | null = null;
                for (const message of ['Premier jour', 'Second jour']) {
                  derniere = await ctx.executer(ctx.code, [message]);
                  const probleme = problemeExecution(derniere, [message]);
                  if (probleme) return probleme;
                }
                const contenu = (await lireFichiers(ctx, ['journal.txt']))['journal.txt'];
                if (contenu === null) return 'Votre programme ne crée pas le fichier `journal.txt`.';
                if (contenu.includes('Premier jourSecond jour')) return "Dans le fichier, les messages sont collés les uns aux autres : ajoutez `'\\n'` après chaque message.";
                if (!contenu.includes('Premier jour')) {
                  return "Après deux exécutions, `journal.txt` ne contient plus le premier message : le mode `'w'` vide le fichier à chaque ouverture. Utilisez le mode `'a'`.";
                }
                if (lignes(contenu).join('\n') !== 'Premier jour\nSecond jour') {
                  return `Après deux exécutions (avec « Premier jour » puis « Second jour »), \`journal.txt\` devrait contenir ces deux lignes. Il contient : « ${lignes(contenu).join(' / ')} ».`;
                }
                const affichees = lignes(derniere!.sortie).slice(1);
                const premier = affichees.findIndex((l) => l.includes('Premier jour'));
                const second = affichees.findIndex((l, i) => i > premier && l.includes('Second jour'));
                if (premier === -1 || second === -1) {
                  return 'Le fichier est correct, mais le programme doit ensuite afficher tous les messages : à la deuxième exécution, on attend « Premier jour » puis « Second jour ».';
                }
                return null;
              }),
            ),
          ),
          indices: [
            "Pour ajouter : `with open('journal.txt', 'a') as f:`, puis `f.write(message + '\\n')`.",
            "Pour relire : un second bloc `with open('journal.txt') as f:`, avec une boucle `for ligne in f:`.",
            'Affichez chaque ligne avec `print(ligne.strip())`.',
          ],
          solution: String.raw`message = input('Votre message : ')

with open('journal.txt', 'a') as f:
    f.write(message + '\n')

with open('journal.txt') as f:
    for ligne in f:
        print(ligne.strip())`,
        },
        {
          texte: `Dernier exercice sur les fichiers : lire un fichier pour en écrire un autre. Il suffit d'ouvrir les deux, l'un en lecture, l'autre en écriture :

\`\`\`python
with open('source.txt') as entree:
    contenu = entree.read()
with open('copie.txt', 'w') as sortie:
    sortie.write(contenu)
\`\`\`

Écrivez une fonction \`copier_majuscules(source, destination)\` qui recopie le fichier \`source\` dans le fichier \`destination\`, entièrement en majuscules. Si \`destination\` existe déjà, son ancien contenu doit être remplacé.`,
          exigences: 'Le fichier `destination` contient le texte de `source` en majuscules, et rien d’autre ; `source` n’est pas modifié.',
          codeDepart: String.raw`def copier_majuscules(source, destination):



with open('poeme.txt', 'w') as f:
    f.write('Le ciel est bleu\nLa mer est calme\n')

copier_majuscules('poeme.txt', 'poeme_maj.txt')
with open('poeme_maj.txt') as f:
    print(f.read())
`,
          verifier: toutes(
            sansErreur(),
            testsPython(
              [
                {
                  description: 'Avec un fichier source contenant `Bonjour` et `le monde`, le fichier destination',
                  avant: "copier_majuscules('essai_source.txt', 'essai_copie.txt')",
                  expression: "open('essai_copie.txt').read()",
                  attendu: String.raw`'BONJOUR\nLE MONDE\n'`,
                },
                {
                  description: 'Après la copie, le fichier source',
                  expression: "open('essai_source.txt').read()",
                  attendu: String.raw`'Bonjour\nle monde\n'`,
                  message: 'Le fichier source a été modifié : il doit seulement être lu.',
                },
                {
                  description: 'Quand le fichier destination contenait déjà `ancien contenu`, son contenu après la copie',
                  avant: "copier_majuscules('essai_source_2.txt', 'essai_copie_2.txt')",
                  expression: "open('essai_copie_2.txt').read()",
                  attendu: String.raw`'ABC 123\n'`,
                },
              ],
              {
                'essai_source.txt': 'Bonjour\nle monde\n',
                'essai_copie.txt': null,
                'essai_source_2.txt': 'abc 123\n',
                'essai_copie_2.txt': 'ancien contenu\n',
              },
            ),
          ),
          indices: [
            'Lisez tout le fichier `source` avec `read()`, dans un premier bloc `with`.',
            '`contenu.upper()` renvoie le même texte en majuscules.',
            "Écrivez ce texte dans `destination`, ouvert en mode `'w'` pour remplacer l’ancien contenu.",
          ],
          solution: String.raw`def copier_majuscules(source, destination):
    with open(source) as entree:
        contenu = entree.read()
    with open(destination, 'w') as sortie:
        sortie.write(contenu.upper())


with open('poeme.txt', 'w') as f:
    f.write('Le ciel est bleu\nLa mer est calme\n')

copier_majuscules('poeme.txt', 'poeme_maj.txt')
with open('poeme_maj.txt') as f:
    print(f.read())`,
        },
      ],
    },
  ],
};

// ——— Objets et classes ———

const PERSONNAGE = `class Personnage:
    def __init__(self, nom, vie):
        self.nom = nom
        self.vie = vie

    def recevoir(self, degats):
        self.vie = max(0, self.vie - degats)

    def __str__(self):
        return f'{self.nom} : {self.vie} PV'
`;

const chapitreObjets: Chapitre = {
  titre: 'Objets et classes',
  pages: [
    {
      id: 'classes',
      titre: 'Créer ses propres objets',
      outil: 'editeur',
      etapes: [
        {
          texte: `Vous manipulez des **objets** depuis le début : une chaîne, une liste, un dictionnaire sont des objets. Chacun regroupe des données et des **méthodes**, ces fonctions qu'on appelle avec un point, comme \`'abc'.upper()\` ou \`liste.append(4)\`.

Une **classe** permet de créer votre propre type d'objet. Elle décrit ce que contiendra chaque objet :

\`\`\`python
class Chien:
    def __init__(self, nom, age):
        self.nom = nom
        self.age = age


rex = Chien('Rex', 3)
print(rex.nom, 'a', rex.age, 'ans')
\`\`\`

- \`Chien('Rex', 3)\` fabrique un nouvel objet de la classe \`Chien\`.
- Python appelle alors automatiquement la méthode spéciale \`__init__\` (deux tirets bas de chaque côté). Il lui passe l'objet en cours de création dans \`self\`, puis \`'Rex'\` et \`3\`.
- \`self.nom = nom\` range la valeur dans l'objet : c'est un **attribut**. On le retrouve ensuite avec \`rex.nom\`.

Par convention, le nom d'une classe commence par une majuscule.

Écrivez une classe \`Livre\` dont les objets ont trois attributs : \`titre\`, \`auteur\` et \`pages\`, donnés dans cet ordre à la création.`,
          exigences: "`Livre('Dune', 'Frank Herbert', 412)` crée un objet dont les attributs `titre`, `auteur` et `pages` valent `'Dune'`, `'Frank Herbert'` et `412`.",
          codeDepart: "class Livre:\n    \n\n\ndune = Livre('Dune', 'Frank Herbert', 412)\nprint(dune.titre, 'compte', dune.pages, 'pages')\n",
          verifier: toutes(
            sansErreur(),
            testsPython([
              { description: "`Livre('Dune', 'Frank Herbert', 412).titre`", expression: "Livre('Dune', 'Frank Herbert', 412).titre", attendu: "'Dune'" },
              { description: "`Livre('Dune', 'Frank Herbert', 412).auteur`", expression: "Livre('Dune', 'Frank Herbert', 412).auteur", attendu: "'Frank Herbert'" },
              { description: "`Livre('Dune', 'Frank Herbert', 412).pages`", expression: "Livre('Dune', 'Frank Herbert', 412).pages", attendu: '412' },
              {
                description: "Après `premier = Livre('Candide', 'Voltaire', 120)` puis `second = Livre('Zadig', 'Voltaire', 95)`, `premier.titre`",
                avant: "premier = Livre('Candide', 'Voltaire', 120)\nsecond = Livre('Zadig', 'Voltaire', 95)",
                expression: 'premier.titre',
                attendu: "'Candide'",
              },
            ]),
          ),
          indices: [
            'La classe contient une seule méthode : `def __init__(self, titre, auteur, pages):`',
            'Dans `__init__`, rangez chaque paramètre dans l’objet : `self.titre = titre`, et de même pour les deux autres.',
          ],
          solution:
            "class Livre:\n    def __init__(self, titre, auteur, pages):\n        self.titre = titre\n        self.auteur = auteur\n        self.pages = pages\n\n\ndune = Livre('Dune', 'Frank Herbert', 412)\nprint(dune.titre, 'compte', dune.pages, 'pages')",
        },
        {
          texte: `Une classe peut aussi définir des méthodes, qui utilisent les attributs de l'objet. Une méthode s'écrit comme une fonction, à l'intérieur de la classe, avec toujours \`self\` comme premier paramètre :

\`\`\`python
class Chien:
    def __init__(self, nom, age):
        self.nom = nom
        self.age = age

    def age_humain(self):
        return self.age * 7


rex = Chien('Rex', 3)
print(rex.age_humain())  # 21
\`\`\`

Lors de l'appel \`rex.age_humain()\`, Python passe \`rex\` dans \`self\` : la méthode lit donc l'âge de Rex.

Complétez la classe \`Rectangle\` avec trois méthodes :

- \`aire()\` renvoie la largeur multipliée par la hauteur ;
- \`perimetre()\` renvoie le tour du rectangle, soit deux fois la somme de la largeur et de la hauteur ;
- \`est_carre()\` renvoie \`True\` si la largeur et la hauteur sont égales, \`False\` sinon.`,
          exigences: '`Rectangle(3, 4)` : `aire()` renvoie `12`, `perimetre()` renvoie `14`, `est_carre()` renvoie `False`.',
          codeDepart:
            'class Rectangle:\n    def __init__(self, largeur, hauteur):\n        self.largeur = largeur\n        self.hauteur = hauteur\n\n\nr = Rectangle(3, 4)\nprint(r.aire(), r.perimetre(), r.est_carre())\n',
          verifier: toutes(
            sansErreur(),
            testsPython([
              { description: '`Rectangle(3, 4).aire()`', expression: 'Rectangle(3, 4).aire()', attendu: '12' },
              { description: '`Rectangle(3, 4).perimetre()`', expression: 'Rectangle(3, 4).perimetre()', attendu: '14' },
              { description: '`Rectangle(3, 4).est_carre()`', expression: 'Rectangle(3, 4).est_carre()', attendu: 'False' },
              { description: '`Rectangle(5, 5).est_carre()`', expression: 'Rectangle(5, 5).est_carre()', attendu: 'True' },
              { description: '`Rectangle(5, 5).aire()`', expression: 'Rectangle(5, 5).aire()', attendu: '25' },
              { description: '`Rectangle(2.5, 2).perimetre()`', expression: 'Rectangle(2.5, 2).perimetre()', attendu: '9.0' },
              { description: '`Rectangle(1, 10).aire()`', expression: 'Rectangle(1, 10).aire()', attendu: '10' },
            ]),
          ),
          indices: [
            'Ajoutez les trois méthodes dans la classe, sous `__init__`, chacune avec `self` comme seul paramètre.',
            'Dans une méthode, les attributs s’écrivent `self.largeur` et `self.hauteur`.',
            '`est_carre` peut renvoyer directement le résultat de la comparaison : `return self.largeur == self.hauteur`.',
          ],
          solution: `class Rectangle:
    def __init__(self, largeur, hauteur):
        self.largeur = largeur
        self.hauteur = hauteur

    def aire(self):
        return self.largeur * self.hauteur

    def perimetre(self):
        return 2 * (self.largeur + self.hauteur)

    def est_carre(self):
        return self.largeur == self.hauteur


r = Rectangle(3, 4)
print(r.aire(), r.perimetre(), r.est_carre())`,
        },
        {
          texte: `Une méthode peut aussi **modifier** les attributs de son objet. Et chaque objet possède ses propres attributs : modifier un objet ne change pas les autres.`,
          qcm: {
            question: `Qu'affiche ce programme ?

\`\`\`python
class Compteur:
    def __init__(self):
        self.valeur = 0

    def augmenter(self):
        self.valeur = self.valeur + 1


a = Compteur()
b = Compteur()
a.augmenter()
a.augmenter()
b.augmenter()
print(a.valeur, b.valeur)
\`\`\``,
            choix: ['`3 3`', '`2 1`', '`0 0`', '`1 1`'],
            bonne: 1,
            explication:
              '`a` et `b` sont deux objets distincts, chacun avec son propre attribut `valeur`. `a.augmenter()` ne modifie que `a` : `a.valeur` vaut 2, et `b.valeur` vaut 1.',
          },
        },
        {
          texte: `Les objets sont particulièrement utiles quand leurs données évoluent au fil du programme. Complétez la classe \`Compte\`, qui représente un compte bancaire :

- \`Compte('Lina')\` crée un compte au nom de Lina, avec un attribut \`titulaire\`, et un attribut \`solde\` qui vaut \`0\` au départ ;
- \`deposer(montant)\` ajoute le montant au solde ;
- \`retirer(montant)\` retire le montant et renvoie \`True\`, sauf si le solde est insuffisant : dans ce cas, le solde ne change pas et la méthode renvoie \`False\`.`,
          exigences: 'Après un dépôt de 100, `retirer(30)` renvoie `True` et le solde passe à 70 ; `retirer(500)` renvoie `False` et le solde ne change pas.',
          codeDepart:
            "class Compte:\n    def __init__(self, titulaire):\n        self.titulaire = titulaire\n        \n\n\ncompte = Compte('Lina')\ncompte.deposer(100)\nprint(compte.retirer(30), compte.solde)\n",
          verifier: toutes(
            sansErreur(),
            testsPython([
              { description: "`Compte('Lina').solde`", expression: "Compte('Lina').solde", attendu: '0' },
              { description: "`Compte('Lina').titulaire`", expression: "Compte('Lina').titulaire", attendu: "'Lina'" },
              { description: 'Après `deposer(100)` puis `deposer(20)`, le solde', avant: "c = Compte('Lina')\nc.deposer(100)\nc.deposer(20)", expression: 'c.solde', attendu: '120' },
              { description: 'Après un dépôt de 100, `retirer(30)`', avant: "c = Compte('Lina')\nc.deposer(100)", expression: 'c.retirer(30)', attendu: 'True' },
              { description: 'Après un dépôt de 100 puis `retirer(30)`, le solde', avant: "c = Compte('Lina')\nc.deposer(100)\nc.retirer(30)", expression: 'c.solde', attendu: '70' },
              { description: 'Après un dépôt de 50, `retirer(80)`', avant: "c = Compte('Lina')\nc.deposer(50)", expression: 'c.retirer(80)', attendu: 'False' },
              { description: 'Après un dépôt de 50 puis `retirer(80)`, le solde', avant: "c = Compte('Lina')\nc.deposer(50)\nc.retirer(80)", expression: 'c.solde', attendu: '50' },
              { description: 'Après un dépôt de 50, `retirer(50)` (tout le solde)', avant: "c = Compte('Lina')\nc.deposer(50)", expression: 'c.retirer(50)', attendu: 'True' },
              {
                description: 'Après un dépôt de 40 sur le compte de Lina, le solde du compte de Tom',
                avant: "a = Compte('Lina')\nb = Compte('Tom')\na.deposer(40)",
                expression: 'b.solde',
                attendu: '0',
              },
            ]),
          ),
          indices: [
            'Dans `__init__`, ajoutez `self.solde = 0`.',
            '`deposer` ajoute `montant` à `self.solde`. `retirer` commence par comparer `montant` et `self.solde`.',
            'Dans `retirer` : si `montant > self.solde`, renvoyez `False` ; sinon, diminuez le solde, puis renvoyez `True`.',
          ],
          solution: `class Compte:
    def __init__(self, titulaire):
        self.titulaire = titulaire
        self.solde = 0

    def deposer(self, montant):
        self.solde = self.solde + montant

    def retirer(self, montant):
        if montant > self.solde:
            return False
        self.solde = self.solde - montant
        return True


compte = Compte('Lina')
compte.deposer(100)
print(compte.retirer(30), compte.solde)`,
        },
      ],
    },
    {
      id: 'heritage',
      titre: 'Afficher un objet, hériter d’une classe',
      outil: 'editeur',
      etapes: [
        {
          texte: `Que se passe-t-il si on affiche directement un objet ?

\`\`\`python
p = Point(3, -1)
print(p)
\`\`\`

\`\`\`texte
<__main__.Point object at 0x7f3a2c1d5e50>
\`\`\`

Python ne sait pas comment présenter votre objet : il indique seulement sa classe et son adresse en mémoire. Pour choisir l'affichage, définissez la méthode spéciale \`__str__\`. Elle doit **renvoyer** un texte, que \`print()\` et \`str()\` utiliseront :

\`\`\`python
class Chien:
    def __init__(self, nom, age):
        self.nom = nom
        self.age = age

    def __str__(self):
        return f'{self.nom}, {self.age} ans'


print(Chien('Rex', 3))  # Rex, 3 ans
\`\`\`

Ajoutez une méthode \`__str__\` à la classe \`Point\` pour que \`print(Point(3, -1))\` affiche \`(3, -1)\`.`,
          exigences: "`str(Point(3, -1))` doit valoir `'(3, -1)'`.",
          codeDepart: 'class Point:\n    def __init__(self, x, y):\n        self.x = x\n        self.y = y\n\n\np = Point(3, -1)\nprint(p)\n',
          verifier: toutes(
            sansErreur(),
            testsPython([
              { description: '`str(Point(3, -1))`', expression: 'str(Point(3, -1))', attendu: "'(3, -1)'" },
              { description: '`str(Point(0, 0))`', expression: 'str(Point(0, 0))', attendu: "'(0, 0)'" },
              { description: '`str(Point(2.5, 10))`', expression: 'str(Point(2.5, 10))', attendu: "'(2.5, 10)'" },
              { description: '`print(Point(7, 8))`', avant: 'print(Point(7, 8))', affiche: '(7, 8)' },
            ]),
          ),
          indices: [
            'Ajoutez dans la classe une méthode `def __str__(self):`',
            "Elle renvoie un texte construit à partir de `self.x` et `self.y`, par exemple avec une f-string : `f'({self.x}, {self.y})'`.",
          ],
          solution: "class Point:\n    def __init__(self, x, y):\n        self.x = x\n        self.y = y\n\n    def __str__(self):\n        return f'({self.x}, {self.y})'\n\n\np = Point(3, -1)\nprint(p)",
        },
        {
          texte: `Passons à l'**héritage**. Une classe peut être construite à partir d'une autre : elle en *hérite* les attributs et les méthodes, et peut en ajouter de nouveaux.

\`\`\`python
class Animal:
    def __init__(self, nom):
        self.nom = nom

    def presenter(self):
        return 'Je suis ' + self.nom


class Chat(Animal):
    def miauler(self):
        return self.nom + ' miaule'


felix = Chat('Félix')
print(felix.presenter())  # méthode héritée d'Animal
print(felix.miauler())    # méthode propre à Chat
\`\`\`

\`class Chat(Animal):\` signifie « un chat est un animal ». \`Animal\` est la classe **parente**, \`Chat\` la classe **enfant**.

Si la classe enfant a besoin de son propre \`__init__\`, elle peut appeler celui de la classe parente avec \`super()\`, au lieu de réécrire ce qui existe déjà :

\`\`\`python
class Chaton(Animal):
    def __init__(self, nom):
        super().__init__(nom)
        self.age = 0
\`\`\`

L'éditeur contient une classe \`Personnage\`. Écrivez une classe \`Guerrier\`, enfant de \`Personnage\`, qu'on crée avec un nom seulement : un guerrier commence toujours avec 150 points de vie. Son \`__init__\` appellera celui de \`Personnage\` avec \`super()\`.`,
          exigences: "`Guerrier('Aya')` crée un personnage de 150 points de vie, en appelant le `__init__` de `Personnage` avec `super()`, et `print(Guerrier('Aya'))` affiche `Aya : 150 PV`.",
          codeDepart: `${PERSONNAGE}

# Écrivez la classe Guerrier ici


aya = Guerrier('Aya')
print(aya)
`,
          verifier: toutes(
            sansErreur(),
            codeUtilise(
              /\bsuper\s*\(\s*\)\s*\.\s*__init__\s*\(|\bPersonnage\s*\.\s*__init__\s*\(/,
              'Dans le `__init__` de `Guerrier`, appelez celui de `Personnage` avec `super().__init__(…)`.',
            ),
            testsPython([
              {
                description: "`isinstance(Guerrier('Aya'), Personnage)`, qui vérifie qu'un guerrier est bien un personnage",
                expression: "isinstance(Guerrier('Aya'), Personnage)",
                attendu: 'True',
                message: 'Un guerrier doit être un personnage : déclarez la classe avec `class Guerrier(Personnage):`.',
              },
              { description: "`Guerrier('Aya').vie`", expression: "Guerrier('Aya').vie", attendu: '150' },
              { description: "`Guerrier('Aya').nom`", expression: "Guerrier('Aya').nom", attendu: "'Aya'" },
              { description: "`str(Guerrier('Bo'))`", expression: "str(Guerrier('Bo'))", attendu: "'Bo : 150 PV'" },
              { description: 'Après `recevoir(40)`, la vie d’un guerrier', avant: "g = Guerrier('Aya')\ng.recevoir(40)", expression: 'g.vie', attendu: '110' },
            ]),
          ),
          indices: [
            'La classe se déclare avec `class Guerrier(Personnage):`',
            'Son `__init__` ne reçoit que `self` et `nom`.',
            'Dans ce `__init__`, une seule ligne suffit : `super().__init__(nom, 150)`.',
          ],
          solution: `${PERSONNAGE}

class Guerrier(Personnage):
    def __init__(self, nom):
        super().__init__(nom, 150)


aya = Guerrier('Aya')
print(aya)`,
        },
        {
          texte: `Une classe enfant peut aussi **redéfinir** une méthode de sa classe parente : il suffit d'écrire une méthode du même nom, et Python utilise alors la version de l'enfant. Pour réutiliser la version de la classe parente à l'intérieur, on passe encore par \`super()\` :

\`\`\`python
class Chat(Animal):
    def presenter(self):
        return super().presenter() + ' et je ronronne'
\`\`\`

Grâce à son armure, un guerrier ne subit que la moitié des dégâts, arrondie vers le bas avec \`//\`. Redéfinissez \`recevoir\` dans \`Guerrier\` en réutilisant celle de \`Personnage\` : ainsi, la vie ne pourra toujours pas descendre sous 0.`,
          exigences: 'Un guerrier qui reçoit 40 dégâts perd 20 points de vie ; un `Personnage` ordinaire perd toujours la totalité des dégâts.',
          verifier: toutes(
            sansErreur(),
            codeUtilise(/\bsuper\s*\(\s*\)\s*\.\s*recevoir\s*\(|\bPersonnage\s*\.\s*recevoir\s*\(/, 'Réutilisez la méthode de la classe parente avec `super().recevoir(…)`.'),
            testsPython([
              { description: 'Après `recevoir(40)`, la vie d’un guerrier', avant: "g = Guerrier('Aya')\ng.recevoir(40)", expression: 'g.vie', attendu: '130' },
              { description: 'Après `recevoir(41)`, la vie d’un guerrier', avant: "g = Guerrier('Aya')\ng.recevoir(41)", expression: 'g.vie', attendu: '130' },
              { description: 'Après `recevoir(1000)`, la vie d’un guerrier', avant: "g = Guerrier('Aya')\ng.recevoir(1000)", expression: 'g.vie', attendu: '0' },
              { description: 'Après `recevoir(40)`, `str()` d’un guerrier', avant: "g = Guerrier('Aya')\ng.recevoir(40)", expression: 'str(g)', attendu: "'Aya : 130 PV'" },
              {
                description: "Après `recevoir(40)`, la vie d'un `Personnage('Bob', 100)` ordinaire",
                avant: "p = Personnage('Bob', 100)\np.recevoir(40)",
                expression: 'p.vie',
                attendu: '60',
                message: 'Un personnage ordinaire doit toujours perdre la totalité des dégâts : ne modifiez pas la classe `Personnage`, redéfinissez `recevoir` dans `Guerrier`.',
              },
            ]),
          ),
          indices: [
            'Dans la classe `Guerrier`, ajoutez `def recevoir(self, degats):`',
            'Cette méthode appelle la version de `Personnage`, avec des dégâts divisés par deux.',
            'Appelez `super().recevoir(…)` en lui donnant la moitié des dégâts, calculée avec `//`.',
          ],
          solution: `${PERSONNAGE}

class Guerrier(Personnage):
    def __init__(self, nom):
        super().__init__(nom, 150)

    def recevoir(self, degats):
        super().recevoir(degats // 2)


aya = Guerrier('Aya')
print(aya)`,
          puzzle: false,
        },
        {
          texte: `Pour trouver la méthode à exécuter, Python cherche d'abord dans la classe de l'objet, puis, s'il ne l'y trouve pas, dans la classe parente.`,
          qcm: {
            question: `Qu'affiche ce programme ?

\`\`\`python
class A:
    def parler(self):
        return 'A'


class B(A):
    def parler(self):
        return 'B'


class C(A):
    pass


print(B().parler(), C().parler())
\`\`\``,
            choix: ['`A A`', '`B A`', '`B B`', 'Une erreur, car `C` n’a pas de méthode `parler`'],
            bonne: 1,
            explication:
              "`B` redéfinit `parler` : c'est sa version qui est utilisée. `C` ne définit rien (`pass`), donc Python remonte à la classe parente `A` et utilise la sienne.",
          },
        },
      ],
    },
  ],
};

// ——— Résolution de problèmes ———

const BILAN_1 = "Nombre d'élèves : 4\nMoyenne : 12.5\nMeilleure note : Sam (17)\nSous la moyenne : Tom";

const chapitreProjets: Chapitre = {
  titre: 'Résolution de problèmes',
  pages: [
    {
      id: 'projet-notes',
      titre: 'Projet : le carnet de notes',
      outil: 'editeur',
      etapes: [
        {
          texte: `Dans ce chapitre, vous allez combiner tout ce que vous avez appris pour résoudre des problèmes plus complets. La méthode est toujours la même : découper le problème en petites fonctions, écrire et tester chacune, puis les assembler.

Premier projet : un professeur enregistre les notes de sa classe dans un fichier \`notes.txt\`, au format \`nom;note\` :

\`\`\`texte
Lina;14
Tom;8
Sam;17
Nora;11
\`\`\`

Il veut en tirer automatiquement un bilan : le nombre d'élèves, la moyenne, la meilleure note, et la liste des élèves sous la moyenne, c'est-à-dire qui ont moins de 10.

Première étape : lire le fichier. La méthode \`split()\` découpe un texte selon un séparateur :

\`\`\`python
morceaux = 'Lina;14'.split(';')
print(morceaux)  # ['Lina', '14']
\`\`\`

Écrivez une fonction \`lire_notes(nom_fichier)\` qui lit un fichier à ce format, et renvoie un dictionnaire qui associe chaque nom à sa note, sous forme d'entier : \`{'Lina': 14, 'Tom': 8, …}\`.`,
          exigences: "`lire_notes('notes.txt')` renvoie `{'Lina': 14, 'Tom': 8, 'Sam': 17, 'Nora': 11}`.",
          codeDepart: String.raw`def lire_notes(nom_fichier):
    notes = {}

    return notes


with open('notes.txt', 'w') as f:
    f.write('Lina;14\nTom;8\nSam;17\nNora;11\n')

print(lire_notes('notes.txt'))
`,
          verifier: toutes(
            sansErreur(),
            testsPython(
              [
                {
                  description: 'Avec un fichier contenant `Hugo;6`, `Iris;20` et `Lea;9`, `lire_notes(…)`',
                  expression: "lire_notes('essai_notes_1.txt')",
                  attendu: "{'Hugo': 6, 'Iris': 20, 'Lea': 9}",
                },
                {
                  description: 'Avec un fichier contenant seulement `Yanis;12`, `lire_notes(…)`',
                  expression: "lire_notes('essai_notes_2.txt')",
                  attendu: "{'Yanis': 12}",
                },
                { description: 'Avec un fichier vide, `lire_notes(…)`', expression: "lire_notes('essai_notes_3.txt')", attendu: '{}' },
              ],
              { 'essai_notes_1.txt': 'Hugo;6\nIris;20\nLea;9\n', 'essai_notes_2.txt': 'Yanis;12', 'essai_notes_3.txt': '' },
            ),
          ),
          indices: [
            "Parcourez le fichier ligne par ligne, et découpez chaque ligne avec `ligne.strip().split(';')`.",
            'Le premier morceau est le nom, le second la note : convertissez-la avec `int()`.',
            'Rangez la note dans le dictionnaire : `notes[morceaux[0]] = int(morceaux[1])`.',
          ],
          solution: String.raw`def lire_notes(nom_fichier):
    notes = {}
    with open(nom_fichier) as f:
        for ligne in f:
            morceaux = ligne.strip().split(';')
            notes[morceaux[0]] = int(morceaux[1])
    return notes


with open('notes.txt', 'w') as f:
    f.write('Lina;14\nTom;8\nSam;17\nNora;11\n')

print(lire_notes('notes.txt'))`,
        },
        {
          texte: `Deuxième étape : la moyenne. Sous \`lire_notes\`, ajoutez une fonction \`moyenne(notes)\` qui reçoit un dictionnaire de notes et renvoie la moyenne de la classe, arrondie à un chiffre après la virgule avec \`round(…, 1)\`.

Rappel : \`notes.values()\` donne toutes les valeurs d'un dictionnaire, et \`len(notes)\` son nombre d'entrées.

Pour la tester, ajoutez \`print(moyenne(lire_notes('notes.txt')))\` à la fin du programme.`,
          exigences: "`moyenne({'Lina': 14, 'Tom': 8, 'Sam': 17, 'Nora': 11})` renvoie `12.5`.",
          verifier: toutes(
            sansErreur(),
            testsFonction('moyenne', [
              { appel: "moyenne({'Lina': 14, 'Tom': 8, 'Sam': 17, 'Nora': 11})", attendu: '12.5' },
              { appel: "moyenne({'Hugo': 6, 'Iris': 20, 'Lea': 9})", attendu: '11.7' },
              { appel: "moyenne({'Yanis': 12})", attendu: '12.0' },
              { appel: "moyenne({'Ana': 10, 'Ben': 15, 'Cem': 15})", attendu: '13.3' },
            ]),
          ),
          indices: [
            'Additionnez les notes avec une boucle sur `notes.values()`.',
            'Divisez ce total par `len(notes)`.',
            'Renvoyez `round(total / len(notes), 1)`.',
          ],
          solution: 'def moyenne(notes):\n    total = 0\n    for note in notes.values():\n        total = total + note\n    return round(total / len(notes), 1)',
        },
        {
          texte: `Troisième étape : trouver le meilleur élève. Une boucle \`for nom in notes:\` parcourt les clés du dictionnaire une par une ; \`notes[nom]\` donne alors la note correspondante.

Écrivez une fonction \`meilleur(notes)\` qui renvoie le **nom** de l'élève qui a la meilleure note. En cas d'égalité, renvoyez celui qui apparaît en premier dans le dictionnaire.`,
          exigences: "`meilleur({'Lina': 14, 'Tom': 8, 'Sam': 17, 'Nora': 11})` renvoie `'Sam'` ; en cas d'égalité, le premier nom l'emporte.",
          verifier: toutes(
            sansErreur(),
            testsFonction('meilleur', [
              { appel: "meilleur({'Lina': 14, 'Tom': 8, 'Sam': 17, 'Nora': 11})", attendu: "'Sam'" },
              { appel: "meilleur({'Hugo': 6, 'Iris': 20, 'Lea': 9})", attendu: "'Iris'" },
              { appel: "meilleur({'Lou': 3, 'Max': 19})", attendu: "'Max'" },
              { appel: "meilleur({'Yanis': 12})", attendu: "'Yanis'" },
              { appel: "meilleur({'Ana': 15, 'Ben': 15, 'Cem': 9})", attendu: "'Ana'" },
              { appel: "meilleur({'Ali': 0, 'Zoe': 0})", attendu: "'Ali'" },
            ]),
          ),
          indices: [
            'Gardez en mémoire le meilleur nom trouvé jusqu’ici et sa note, puis comparez chaque élève à ce record.',
            'Pour démarrer, prenez une note impossible, comme `-1` : la première note la dépassera forcément.',
            'Ne remplacez le record que si la note est **strictement** supérieure : en cas d’égalité, le premier est ainsi conservé.',
          ],
          solution:
            "def meilleur(notes):\n    meilleur_nom = ''\n    meilleure_note = -1\n    for nom in notes:\n        if notes[nom] > meilleure_note:\n            meilleur_nom = nom\n            meilleure_note = notes[nom]\n    return meilleur_nom",
        },
        {
          texte: `Dernière étape : assembler les morceaux. Pour afficher des noms séparés par des virgules, la méthode \`join()\` colle les éléments d'une liste de textes, en les séparant par le texte de votre choix :

\`\`\`python
print(', '.join(['Tom', 'Lea']))  # Tom, Lea
\`\`\`

Écrivez une fonction \`afficher_bilan(nom_fichier)\` qui lit le fichier avec \`lire_notes\`, puis s'appuie sur vos autres fonctions pour afficher exactement :

\`\`\`texte
${BILAN_1}
\`\`\`

La dernière ligne donne, dans l'ordre du fichier, les élèves qui ont moins de 10. S'il n'y en a aucun, elle affiche \`Sous la moyenne : personne\`.

Terminez le programme par \`afficher_bilan('notes.txt')\`.`,
          exigences: "`afficher_bilan('notes.txt')` affiche les quatre lignes du bilan, avec `personne` quand aucun élève n'a moins de 10.",
          verifier: toutes(
            sansErreur(),
            testsPython(
              [
                {
                  description: 'Avec un fichier contenant `Lina;14`, `Tom;8`, `Sam;17` et `Nora;11`, `afficher_bilan(…)`',
                  avant: "afficher_bilan('essai_bilan_1.txt')",
                  affiche: BILAN_1,
                },
                {
                  description: 'Avec un fichier contenant `Hugo;6`, `Iris;20` et `Lea;9`, `afficher_bilan(…)`',
                  avant: "afficher_bilan('essai_bilan_2.txt')",
                  affiche: "Nombre d'élèves : 3\nMoyenne : 11.7\nMeilleure note : Iris (20)\nSous la moyenne : Hugo, Lea",
                },
                {
                  description: 'Avec un fichier contenant seulement `Yanis;12`, `afficher_bilan(…)`',
                  avant: "afficher_bilan('essai_bilan_3.txt')",
                  affiche: "Nombre d'élèves : 1\nMoyenne : 12.0\nMeilleure note : Yanis (12)\nSous la moyenne : personne",
                },
              ],
              { 'essai_bilan_1.txt': 'Lina;14\nTom;8\nSam;17\nNora;11\n', 'essai_bilan_2.txt': 'Hugo;6\nIris;20\nLea;9\n', 'essai_bilan_3.txt': 'Yanis;12\n' },
            ),
          ),
          indices: [
            'Commencez par `notes = lire_notes(nom_fichier)`, puis affichez chaque ligne à l’aide des fonctions déjà écrites.',
            'Pour la dernière ligne, construisez d’abord une liste `faibles` avec les élèves qui ont moins de 10, à l’aide d’une boucle et de `append`.',
            "Si cette liste est vide, affichez `Sous la moyenne : personne` ; sinon, `print('Sous la moyenne :', ', '.join(faibles))`.",
          ],
          solution: String.raw`def lire_notes(nom_fichier):
    notes = {}
    with open(nom_fichier) as f:
        for ligne in f:
            morceaux = ligne.strip().split(';')
            notes[morceaux[0]] = int(morceaux[1])
    return notes


def moyenne(notes):
    total = 0
    for note in notes.values():
        total = total + note
    return round(total / len(notes), 1)


def meilleur(notes):
    meilleur_nom = ''
    meilleure_note = -1
    for nom in notes:
        if notes[nom] > meilleure_note:
            meilleur_nom = nom
            meilleure_note = notes[nom]
    return meilleur_nom


def afficher_bilan(nom_fichier):
    notes = lire_notes(nom_fichier)
    print("Nombre d'élèves :", len(notes))
    print('Moyenne :', moyenne(notes))
    nom = meilleur(notes)
    print(f'Meilleure note : {nom} ({notes[nom]})')
    faibles = []
    for eleve in notes:
        if notes[eleve] < 10:
            faibles.append(eleve)
    if len(faibles) == 0:
        print('Sous la moyenne : personne')
    else:
        print('Sous la moyenne :', ', '.join(faibles))


with open('notes.txt', 'w') as f:
    f.write('Lina;14\nTom;8\nSam;17\nNora;11\n')

afficher_bilan('notes.txt')`,
          puzzle: false,
        },
      ],
    },
    {
      id: 'projet-pendu',
      titre: 'Projet : le pendu',
      outil: 'editeur',
      etapes: [
        {
          texte: `Deuxième projet : le jeu du pendu. Le programme cache un mot, et le joueur propose des lettres une à une. Chaque lettre présente dans le mot est dévoilée ; chaque lettre absente compte comme une erreur. Le joueur gagne s'il découvre tout le mot avant sa sixième erreur.

Commençons par l'affichage du mot à moitié découvert. Les lettres trouvées sont montrées, les autres sont remplacées par \`_\`, et toutes sont séparées par des espaces pour bien distinguer les cases :

\`\`\`texte
p _ _ _ o _
\`\`\`

Pour construire ce texte, le plus simple est de remplir une liste, puis d'en coller les éléments avec \`join()\` :

\`\`\`python
print(' '.join(['p', '_', '_']))  # p _ _
\`\`\`

Écrivez la fonction \`masquer(mot, trouvees)\`, où \`trouvees\` est la liste des lettres déjà trouvées : elle renvoie ce texte.`,
          exigences: "`masquer('python', ['p', 'o'])` renvoie `'p _ _ _ o _'`.",
          codeDepart: "def masquer(mot, trouvees):\n    cases = []\n    \n    return ' '.join(cases)\n\n\nprint(masquer('python', ['p', 'o']))\n",
          verifier: toutes(
            sansErreur(),
            testsFonction('masquer', [
              { appel: "masquer('python', ['p', 'o'])", attendu: "'p _ _ _ o _'" },
              { appel: "masquer('python', [])", attendu: "'_ _ _ _ _ _'" },
              { appel: "masquer('banane', ['a', 'n'])", attendu: "'_ a n a n _'" },
              { appel: "masquer('ok', ['o', 'k', 'z'])", attendu: "'o k'" },
            ]),
          ),
          indices: ['Parcourez `mot` lettre par lettre avec une boucle `for`.', "Si la lettre est dans `trouvees`, ajoutez-la à `cases` ; sinon, ajoutez `'_'`."],
          solution:
            "def masquer(mot, trouvees):\n    cases = []\n    for lettre in mot:\n        if lettre in trouvees:\n            cases.append(lettre)\n        else:\n            cases.append('_')\n    return ' '.join(cases)\n\n\nprint(masquer('python', ['p', 'o']))",
        },
        {
          texte: `Il faut maintenant savoir quand la partie est gagnée : c'est le cas quand toutes les lettres du mot ont été trouvées.

Pour tester qu'une valeur est **absente** d'une liste, Python propose \`not in\` :

\`\`\`python
print('z' not in ['a', 'b'])  # True
\`\`\`

Sous \`masquer\`, écrivez une fonction \`est_gagne(mot, trouvees)\` qui renvoie \`True\` si chaque lettre de \`mot\` figure dans \`trouvees\`, \`False\` sinon.`,
          exigences: "`est_gagne('python', ['p', 'y', 't', 'h', 'o', 'n'])` renvoie `True` ; s'il manque une lettre, `False`.",
          verifier: toutes(
            sansErreur(),
            testsFonction('est_gagne', [
              { appel: "est_gagne('python', ['p', 'y', 't', 'h', 'o', 'n'])", attendu: 'True' },
              { appel: "est_gagne('python', ['p', 'y', 't', 'h', 'o'])", attendu: 'False' },
              { appel: "est_gagne('banane', ['n', 'a', 'b', 'e'])", attendu: 'True' },
              { appel: "est_gagne('ok', [])", attendu: 'False' },
              { appel: "est_gagne('ok', ['o'])", attendu: 'False' },
              { appel: "est_gagne('ok', ['k', 'z', 'o'])", attendu: 'True' },
            ]),
          ),
          indices: [
            'Il suffit d’une seule lettre absente de `trouvees` pour que la partie ne soit pas gagnée.',
            'Parcourez `mot` : dès qu’une lettre n’est pas dans `trouvees`, renvoyez `False`.',
            'Si la boucle se termine sans avoir renvoyé `False`, toutes les lettres sont trouvées : renvoyez `True`, après la boucle.',
          ],
          solution: 'def est_gagne(mot, trouvees):\n    for lettre in mot:\n        if lettre not in trouvees:\n            return False\n    return True',
        },
        {
          texte: `Vous avez toutes les pièces. Il reste la boucle de jeu, dont la condition combine deux tests : on continue tant que le joueur a fait moins de 6 erreurs **et** n'a pas gagné. Une condition peut relier deux tests avec \`and\` (les deux doivent être vrais) ou \`or\` (l'un des deux suffit), et \`not\` inverse le résultat d'un test :

\`\`\`python
if age >= 12 and not accompagne:
    print('Entrée seule autorisée')
\`\`\`

Sous vos deux fonctions, écrivez la partie, avec le mot \`python\` :

1. Tant que le joueur a fait moins de 6 erreurs et n'a pas gagné, affichez le mot masqué, puis demandez une lettre avec \`input('Lettre ? ')\`.
2. Si la lettre est dans le mot, ajoutez-la aux lettres trouvées. Sinon, augmentez le nombre d'erreurs et affichez \`Raté ! Erreurs : 1\` (avec le nombre d'erreurs du moment).
3. Après la boucle, affichez \`Gagné !\` ou \`Perdu ! Le mot était python\`.

Le début d'une partie ressemble à ceci :

\`\`\`texte
_ _ _ _ _ _
Lettre ? p
p _ _ _ _ _
Lettre ? a
Raté ! Erreurs : 1
p _ _ _ _ _
Lettre ? y
p y _ _ _ _
\`\`\``,
          exigences: 'Une partie complète : le mot masqué à chaque tour, `Raté ! Erreurs : …` après chaque erreur, puis `Gagné !` ou `Perdu ! Le mot était python`.',
          verifier: toutes(
            sansErreur(),
            codeUtilise(/\bwhile\b/, 'Utilisez une boucle `while` pour enchaîner les tours.'),
            parties([
              { entrees: ['p', 'y', 't', 'h', 'o', 'n'], contient: ['_ _ _ _ _ _', 'p _ _ _ _ _', 'p y t h o _', 'Gagné !'], evite: ['Perdu', 'Raté'] },
              { entrees: ['a', 'p', 'y', 'z', 't', 'h', 'o', 'n'], contient: ['Raté ! Erreurs : 1', 'Raté ! Erreurs : 2', 'Gagné !'], evite: ['Erreurs : 3', 'Perdu'] },
              { entrees: ['p', 'a', 'b', 'c', 'd', 'e', 'f'], contient: ['Raté ! Erreurs : 6', 'Perdu ! Le mot était python'], evite: ['Gagné'] },
              { entrees: ['n', 'o', 'h', 't', 'y', 'p'], contient: ['_ _ _ _ _ n', 'Gagné !'], evite: ['Perdu'] },
            ]),
          ),
          indices: [
            "Avant la boucle, préparez `mot = 'python'`, une liste `trouvees` vide et un compteur `erreurs` à 0.",
            'La boucle : `while erreurs < 6 and not est_gagne(mot, trouvees):`',
            'Après la boucle, testez à nouveau `est_gagne(mot, trouvees)` pour choisir entre `Gagné !` et `Perdu ! Le mot était python`.',
          ],
          solution: `def masquer(mot, trouvees):
    cases = []
    for lettre in mot:
        if lettre in trouvees:
            cases.append(lettre)
        else:
            cases.append('_')
    return ' '.join(cases)


def est_gagne(mot, trouvees):
    for lettre in mot:
        if lettre not in trouvees:
            return False
    return True


mot = 'python'
trouvees = []
erreurs = 0
while erreurs < 6 and not est_gagne(mot, trouvees):
    print(masquer(mot, trouvees))
    lettre = input('Lettre ? ')
    if lettre in mot:
        trouvees.append(lettre)
    else:
        erreurs = erreurs + 1
        print('Raté ! Erreurs :', erreurs)
if est_gagne(mot, trouvees):
    print('Gagné !')
else:
    print('Perdu ! Le mot était', mot)`,
          puzzle: false,
        },
        {
          texte: `Bravo, le jeu fonctionne ! Un défaut subsiste : un joueur distrait qui propose deux fois la même lettre absente perd deux essais.

Améliorez le jeu : gardez la liste de toutes les lettres proposées. Si le joueur propose une lettre déjà donnée, affichez \`Déjà proposée.\`, sans compter d'erreur, et passez au tour suivant.

> Une fois cette étape validée, vous pourrez tirer le mot au hasard dans une liste avec \`random.choice()\` : le jeu deviendra rejouable.`,
          exigences: 'Une lettre proposée une deuxième fois affiche `Déjà proposée.` et ne compte pas comme une erreur.',
          verifier: toutes(
            sansErreur(),
            parties([
              { entrees: ['z', 'z', 'p', 'y', 't', 'h', 'o', 'n'], contient: ['Déjà proposée.', 'Raté ! Erreurs : 1', 'Gagné !'], evite: ['Erreurs : 2'] },
              { entrees: ['p', 'p', 'y', 't', 'h', 'o', 'n'], contient: ['Déjà proposée.', 'Gagné !'], evite: ['Raté'] },
              { entrees: ['a', 'b', 'c', 'd', 'e', 'f'], contient: ['Perdu ! Le mot était python'], evite: ['Déjà proposée'] },
              { entrees: ['p', 'y', 't', 'h', 'o', 'n'], contient: ['Gagné !'], evite: ['Déjà proposée'] },
            ]),
          ),
          indices: [
            'Créez une liste `proposees` vide avant la boucle, et ajoutez-y chaque lettre proposée.',
            'Juste après `input`, testez d’abord `if lettre in proposees:` ; les deux autres cas deviennent un `elif` et un `else`.',
          ],
          solution: `def masquer(mot, trouvees):
    cases = []
    for lettre in mot:
        if lettre in trouvees:
            cases.append(lettre)
        else:
            cases.append('_')
    return ' '.join(cases)


def est_gagne(mot, trouvees):
    for lettre in mot:
        if lettre not in trouvees:
            return False
    return True


mot = 'python'
trouvees = []
proposees = []
erreurs = 0
while erreurs < 6 and not est_gagne(mot, trouvees):
    print(masquer(mot, trouvees))
    lettre = input('Lettre ? ')
    if lettre in proposees:
        print('Déjà proposée.')
    elif lettre in mot:
        trouvees.append(lettre)
    else:
        erreurs = erreurs + 1
        print('Raté ! Erreurs :', erreurs)
    proposees.append(lettre)
if est_gagne(mot, trouvees):
    print('Gagné !')
else:
    print('Perdu ! Le mot était', mot)`,
          puzzle: false,
        },
      ],
    },
    {
      id: 'projet-morpion',
      titre: 'Projet : le morpion',
      outil: 'editeur',
      etapes: [
        {
          texte: `Dernier projet : le morpion. Deux joueurs, \`X\` et \`O\`, placent tour à tour leur symbole sur une grille de 3 cases sur 3. Le premier qui aligne trois symboles, en ligne, en colonne ou en diagonale, a gagné.

On représente la grille par une liste de trois lignes, chaque ligne étant elle-même une liste de trois cases. Une case vide contient \`'.'\` :

\`\`\`python
grille = [
    ['X', 'O', '.'],
    ['.', 'X', '.'],
    ['O', '.', 'X'],
]
print(grille[0][1])  # ligne 0, colonne 1 : O
\`\`\`

\`grille[ligne]\` donne une ligne entière, et \`grille[ligne][colonne]\` une case. Les numéros commencent à 0.`,
          qcm: {
            question: 'Dans la grille ci-dessus, que vaut `grille[2][0]` ?',
            choix: ["`'O'`", "`'X'`", "`'.'`"],
            bonne: 0,
            explication: "`grille[2]` est la dernière ligne, `['O', '.', 'X']`, et `[0]` en prend la première case : `'O'`, la case en bas à gauche.",
          },
        },
        {
          texte: `Pour suivre une partie, il faut voir la grille. Écrivez une fonction \`afficher(grille)\` qui affiche la grille sur trois lignes, les cases étant séparées par \` | \` :

\`\`\`texte
X | O | .
. | X | .
O | . | X
\`\`\``,
          exigences: 'Afficher les trois lignes de la grille, avec les cases séparées par ` | `.',
          codeDepart: "def afficher(grille):\n    \n\n\ngrille = [\n    ['X', 'O', '.'],\n    ['.', 'X', '.'],\n    ['O', '.', 'X'],\n]\nafficher(grille)\n",
          verifier: toutes(sansErreur(), testsPython([testAffichage('XO.', '.X.', 'O.X'), testAffichage('...', '...', '...'), testAffichage('OOX', 'XXO', 'OXO')])),
          indices: ['Parcourez la grille ligne par ligne avec `for ligne in grille:`.', "Chaque ligne est une liste de trois textes : `' | '.join(ligne)` les colle avec le séparateur."],
          solution: "def afficher(grille):\n    for ligne in grille:\n        print(' | '.join(ligne))\n\n\ngrille = [\n    ['X', 'O', '.'],\n    ['.', 'X', '.'],\n    ['O', '.', 'X'],\n]\nafficher(grille)",
        },
        {
          texte: `Pour savoir si quelqu'un a gagné, il faut examiner huit alignements : 3 lignes, 3 colonnes et 2 diagonales. Chaque fois, la question est la même : les trois cases contiennent-elles le même symbole, et ce symbole est-il autre chose qu'une case vide ?

Sous \`afficher\`, écrivez une fonction \`trois_pareils(a, b, c)\` qui renvoie \`True\` si \`a\`, \`b\` et \`c\` sont égaux et différents de \`'.'\`, \`False\` sinon.`,
          exigences: "`trois_pareils('X', 'X', 'X')` renvoie `True` ; `trois_pareils('.', '.', '.')` et `trois_pareils('X', 'O', 'X')` renvoient `False`.",
          verifier: toutes(
            sansErreur(),
            testsFonction('trois_pareils', [
              { appel: "trois_pareils('X', 'X', 'X')", attendu: 'True' },
              { appel: "trois_pareils('O', 'O', 'O')", attendu: 'True' },
              { appel: "trois_pareils('.', '.', '.')", attendu: 'False' },
              { appel: "trois_pareils('X', 'O', 'X')", attendu: 'False' },
              { appel: "trois_pareils('X', 'X', '.')", attendu: 'False' },
              { appel: "trois_pareils('.', 'X', 'X')", attendu: 'False' },
              { appel: "trois_pareils('O', 'O', 'X')", attendu: 'False' },
            ]),
          ),
          indices: ["Il faut trois conditions à la fois : `a == b`, `b == c` et `a != '.'`.", 'Reliez-les avec `and`, et renvoyez directement le résultat avec `return` : il vaut déjà `True` ou `False`.'],
          solution: "def trois_pareils(a, b, c):\n    return a == b and b == c and a != '.'",
        },
        {
          texte: `Avec \`trois_pareils\`, la recherche du gagnant devient une suite de vérifications. Écrivez une fonction \`gagnant(grille)\` qui renvoie \`'X'\` ou \`'O'\` si l'un des joueurs a aligné trois symboles, et \`None\` si personne n'a gagné.

Une boucle \`for i in range(3)\` permet de traiter d'un coup la ligne \`i\` et la colonne \`i\` :

- la ligne \`i\`, ce sont les cases \`grille[i][0]\`, \`grille[i][1]\` et \`grille[i][2]\` ;
- la colonne \`i\`, ce sont les cases \`grille[0][i]\`, \`grille[1][i]\` et \`grille[2][i]\`.

Il reste ensuite les deux diagonales.`,
          exigences: "`gagnant(grille)` renvoie `'X'`, `'O'` ou `None`, en examinant les lignes, les colonnes et les deux diagonales.",
          verifier: toutes(
            sansErreur(),
            testsPython([
              testGagnant("'X'", 'XXX', 'OO.', '...'),
              testGagnant("'O'", 'XX.', 'X..', 'OOO'),
              testGagnant("'O'", 'XOX', '.OX', '.O.'),
              testGagnant("'X'", 'OOX', '..X', '..X'),
              testGagnant("'X'", 'XOO', '.X.', '..X'),
              testGagnant("'O'", 'XXO', '.O.', 'O.X'),
              testGagnant('None', '...', '...', '...'),
              testGagnant('None', 'XOX', 'XOO', 'OXX'),
              testGagnant('None', '...', 'XOX', 'OXO'),
            ]),
          ),
          indices: [
            'Dans la boucle, testez la ligne `i` avec `trois_pareils(grille[i][0], grille[i][1], grille[i][2])` ; si c’est vrai, renvoyez le symbole d’une de ces cases.',
            'Faites de même pour la colonne `i`. Après la boucle, testez les diagonales : `grille[0][0]`, `grille[1][1]`, `grille[2][2]`, puis `grille[0][2]`, `grille[1][1]`, `grille[2][0]`.',
            'Si aucun alignement n’a été trouvé, terminez par `return None`.',
          ],
          solution: `def trois_pareils(a, b, c):
    return a == b and b == c and a != '.'


def gagnant(grille):
    for i in range(3):
        if trois_pareils(grille[i][0], grille[i][1], grille[i][2]):
            return grille[i][0]
        if trois_pareils(grille[0][i], grille[1][i], grille[2][i]):
            return grille[0][i]
    if trois_pareils(grille[0][0], grille[1][1], grille[2][2]):
        return grille[1][1]
    if trois_pareils(grille[0][2], grille[1][1], grille[2][0]):
        return grille[1][1]
    return None`,
        },
        {
          texte: `Dernière pièce : une fonction \`etat_partie(grille)\` qui résume la situation en un texte :

- \`'X a gagné'\` ou \`'O a gagné'\` si un joueur a aligné trois symboles ;
- \`'Match nul'\` si la grille est pleine (plus aucune case \`'.'\`) et que personne n'a gagné ;
- \`'En cours'\` sinon.

Attention à l'ordre des vérifications : une grille pleine peut aussi contenir un alignement gagnant.

> Avec ces fonctions, il ne manque plus que la boucle de jeu : demander où jouer, placer le symbole, afficher la grille, puis appeler \`etat_partie\`. Vous savez désormais tout faire : à vous de l'écrire, une fois cette étape validée.`,
          exigences: "`etat_partie(grille)` renvoie `'X a gagné'`, `'O a gagné'`, `'Match nul'` ou `'En cours'`.",
          verifier: toutes(
            sansErreur(),
            testsPython([
              testEtat('X a gagné', 'XXX', 'OOX', 'XOO'),
              testEtat('O a gagné', 'OXX', '.OX', '..O'),
              testEtat('Match nul', 'XOX', 'XOO', 'OXX'),
              testEtat('En cours', 'XO.', '.X.', 'O..'),
              testEtat('En cours', '...', '...', '...'),
              testEtat('En cours', 'XOX', 'XOO', 'OX.'),
            ]),
          ),
          indices: [
            'Commencez par appeler `gagnant(grille)` : s’il renvoie `\'X\'` ou `\'O\'`, construisez le texte avec ce symbole.',
            "Ensuite seulement, cherchez une case vide : `if '.' in ligne`, pour chaque ligne de la grille.",
            "S'il reste une case vide, la partie est `'En cours'` ; sinon, c'est `'Match nul'`.",
          ],
          solution: `def trois_pareils(a, b, c):
    return a == b and b == c and a != '.'


def gagnant(grille):
    for i in range(3):
        if trois_pareils(grille[i][0], grille[i][1], grille[i][2]):
            return grille[i][0]
        if trois_pareils(grille[0][i], grille[1][i], grille[2][i]):
            return grille[0][i]
    if trois_pareils(grille[0][0], grille[1][1], grille[2][2]):
        return grille[1][1]
    if trois_pareils(grille[0][2], grille[1][1], grille[2][0]):
        return grille[1][1]
    return None


def etat_partie(grille):
    symbole = gagnant(grille)
    if symbole == 'X' or symbole == 'O':
        return symbole + ' a gagné'
    for ligne in grille:
        if '.' in ligne:
            return 'En cours'
    return 'Match nul'`,
          puzzle: false,
        },
      ],
    },
  ],
};

export const chapitresApprofondir: Chapitre[] = [chapitreErreurs, chapitreModules, chapitreFichiers, chapitreObjets, chapitreProjets];

import type { Chapitre } from '../types';
import { codeEvite, codeUtilise, regle, sansErreur, scenarios, testsFonction, toutes } from '../verifs';

/** Chapitres 5 à 7 : conditions, boucles, fonctions. C'est ici que commence la résolution de problèmes. */

export const chapitreConditions: Chapitre = {
  titre: 'Prendre des décisions',
  pages: [
    {
      id: 'if',
      titre: 'Si… sinon…',
      outil: 'editeur',
      etapes: [
        {
          texte: `Un programme peut choisir quoi faire selon la situation, avec \`if\` (si) et \`else\` (sinon) :

\`\`\`python
age = int(input('Votre âge ? '))
if age >= 18:
    print('Majeur')
else:
    print('Mineur')
\`\`\`

Deux règles importantes :

- la ligne du \`if\` et celle du \`else\` se terminent par un deux-points \`:\` ;
- les instructions qui en dépendent sont décalées de 4 espaces (touche Tab). Ce décalage s'appelle l'**indentation** : c'est lui qui indique à Python ce qui dépend du \`if\` et ce qui dépend du \`else\`.

Pour comparer deux valeurs : \`==\` (égal), \`!=\` (différent), \`<\`, \`>\`, \`<=\`, \`>=\`. Attention : \`=\` range une valeur, \`==\` compare.

Le programme demande déjà un nombre. Complétez-le pour qu'il affiche \`Pair\` si ce nombre est pair, \`Impair\` sinon.`,
          exigences: 'Demander un nombre, afficher `Pair` ou `Impair`.',
          codeDepart: "nombre = int(input('Un nombre ? '))\n",
          verifier: toutes(
            sansErreur(),
            codeUtilise(/\bif\b/, 'Utilisez `if` pour choisir quoi afficher.'),
            scenarios([
              { entrees: ['4'], contient: ['Pair'], evite: ['Impair'] },
              { entrees: ['7'], contient: ['Impair'] },
              { entrees: ['0'], contient: ['Pair'], evite: ['Impair'] },
            ]),
          ),
          indices: [
            'Un nombre est pair si le reste de sa division par 2 vaut 0. Pensez à l’opérateur `%`.',
            'La condition s’écrit `if nombre % 2 == 0:`',
          ],
          solution: "nombre = int(input('Un nombre ? '))\nif nombre % 2 == 0:\n    print('Pair')\nelse:\n    print('Impair')",
        },
        {
          texte: `Pour plus de deux cas, on enchaîne avec \`elif\` (contraction de *else if*, « sinon si ») :

\`\`\`python
if note >= 16:
    print('Très bien')
elif note >= 14:
    print('Bien')
else:
    print('Peut mieux faire')
\`\`\`

Python teste les conditions dans l'ordre et n'exécute que le bloc de la **première** condition vraie.

Le programme demande déjà une température. Complétez-le pour qu'il affiche :

- \`Glacial\` en dessous de 0 (strictement)
- \`Frais\` de 0 à 19
- \`Chaud\` à partir de 20`,
          exigences: 'Trois cas : `Glacial` (< 0), `Frais` (0 à 19), `Chaud` (≥ 20).',
          codeDepart: "temperature = int(input('Température ? '))\n",
          verifier: toutes(
            sansErreur(),
            codeUtilise(/\belif\b/, 'Utilisez `elif` pour le cas du milieu.'),
            scenarios([
              { entrees: ['-5'], contient: ['Glacial'], evite: ['Frais', 'Chaud'] },
              { entrees: ['0'], contient: ['Frais'], evite: ['Glacial', 'Chaud'] },
              { entrees: ['19'], contient: ['Frais'], evite: ['Chaud'] },
              { entrees: ['20'], contient: ['Chaud'], evite: ['Frais'] },
            ]),
          ),
          indices: ['Commencez par le cas `temperature < 0`.', 'Puis `elif temperature < 20:` pour Frais, et `else:` pour Chaud.'],
          solution:
            "temperature = int(input('Température ? '))\nif temperature < 0:\n    print('Glacial')\nelif temperature < 20:\n    print('Frais')\nelse:\n    print('Chaud')",
        },
      ],
    },
  ],
};

export const chapitreBoucles: Chapitre = {
  titre: 'Répéter : les boucles',
  pages: [
    {
      id: 'for-range',
      titre: 'La boucle for',
      outil: 'editeur',
      etapes: [
        {
          texte: `Pour répéter des instructions, on utilise une **boucle**. \`range(5)\` produit les nombres de 0 à 4, et \`for\` les prend un par un :

\`\`\`python
for i in range(5):
    print('Tour numéro', i)
\`\`\`

À chaque tour de boucle, la variable \`i\` prend le nombre suivant, puis les instructions indentées sous le \`for\` sont exécutées.

\`range(1, 6)\` va de 1 à 5 : le second nombre est **exclu**.

Exécutez ce programme pour observer le résultat, puis modifiez-le pour qu'il affiche les nombres de 1 à 10, un par ligne (uniquement le nombre).`,
          exigences: 'Afficher 1, 2, … 10, un nombre par ligne, avec une boucle.',
          codeDepart: "for i in range(5):\n    print('Tour numéro', i)\n",
          verifier: toutes(
            sansErreur(),
            codeUtilise(/\bfor\b/, 'Utilisez une boucle `for`.'),
            regle((ctx) => {
              const attendu = Array.from({ length: 10 }, (_, i) => String(i + 1)).join('\n');
              if (ctx.sortie.trim() === attendu) return null;
              if (ctx.sortie.trim().startsWith('0')) return 'Votre boucle commence à 0. Avec `range(debut, fin)`, vous choisissez où commencer.';
              if (ctx.sortie.trim().endsWith('9')) return 'Il manque le 10 : dans `range(debut, fin)`, la fin est exclue.';
              return 'On attend les nombres de 1 à 10, un par ligne, et rien d’autre.';
            }),
          ),
          indices: ['`range(1, 11)` produit 1, 2, … 10.', "Affichez seulement `i` : `print(i)`."],
          solution: 'for i in range(1, 11):\n    print(i)',
          puzzle: false,
        },
        {
          texte: `Combinons maintenant une boucle et une variable. Pour calculer une somme, on part de 0 et on ajoute chaque nombre :

\`\`\`python
total = 0
for i in range(1, 4):
    total = total + i
print(total)
\`\`\`

Ce programme affiche \`6\` (1 + 2 + 3). Le \`print\` n'est **pas** indenté : il s'exécute une seule fois, après la boucle.

Le programme demande déjà un nombre \`n\`. Complétez-le pour qu'il affiche la somme de tous les entiers de 1 à \`n\`.`,
          exigences: 'Lire `n`, afficher `1 + 2 + … + n` calculé avec une boucle.',
          codeDepart: "n = int(input('n ? '))\n",
          verifier: toutes(
            sansErreur(),
            codeUtilise(/\bfor\b|\bwhile\b/, 'Calculez la somme avec une boucle.'),
            codeEvite(/\bsum\s*\(/, '`sum()` n’est pas autorisée ici : le but est de calculer la somme vous-même avec une boucle.'),
            scenarios([
              { entrees: ['3'], contient: [/\b6\s*$/], message: 'Avec n = 3, la dernière chose affichée doit être 6 (1 + 2 + 3).' },
              { entrees: ['100'], contient: [/\b5050\s*$/], message: 'Avec n = 100, votre programme doit afficher 5050 à la fin.' },
              { entrees: ['1'], contient: [/\b1\s*$/], message: 'Avec n = 1, votre programme doit afficher 1 à la fin.' },
            ]),
          ),
          indices: [
            'Il faut une variable `total` qui commence à 0, **avant** la boucle.',
            'La boucle doit aller jusqu’à `n` inclus : `range(1, n + 1)`.',
            'Le `print(total)` vient après la boucle, sans indentation.',
          ],
          solution: "n = int(input('n ? '))\ntotal = 0\nfor i in range(1, n + 1):\n    total = total + i\nprint(total)",
        },
        {
          texte: `Exercice de logique : la table de multiplication.

Le programme demande déjà un nombre. Complétez-le pour qu'il affiche la table de multiplication de ce nombre, de 1 à 10, exactement sous cette forme :

\`\`\`texte
7 x 1 = 7
7 x 2 = 14
…
7 x 10 = 70
\`\`\``,
          exigences: 'Dix lignes de la forme `7 x 1 = 7` pour le nombre saisi (la lettre `x`, entourée d’espaces).',
          codeDepart: "nombre = int(input('Quelle table ? '))\n",
          verifier: toutes(
            sansErreur(),
            codeUtilise(/\bfor\b|\bwhile\b/, 'Utilisez une boucle pour afficher les dix lignes, plutôt que dix `print()`.'),
            regle(async (ctx) => {
              for (const n of [7, 3]) {
                const r = await ctx.executer(ctx.code, [String(n)]);
                const lignes = r.sortie.trim().split('\n').slice(1).map((l) => l.trim());
                for (let i = 1; i <= 10; i++) {
                  const attendue = `${n} x ${i} = ${n * i}`;
                  if (lignes[i - 1] !== attendue) {
                    return `Pour la table de ${n}, la ligne ${i} devrait être « ${attendue} », mais votre programme affiche « ${lignes[i - 1] ?? 'rien'} ».`;
                  }
                }
                if (lignes.length > 10) return 'Votre programme affiche plus de 10 lignes.';
              }
              return null;
            }),
          ),
          indices: ['`print(nombre, \'x\', i, \'=\', nombre * i)` affiche une ligne au bon format.'],
          solution: "nombre = int(input('Quelle table ? '))\nfor i in range(1, 11):\n    print(nombre, 'x', i, '=', nombre * i)",
        },
      ],
    },
    {
      id: 'while',
      titre: 'La boucle while',
      outil: 'editeur',
      etapes: [
        {
          texte: `\`for\` convient quand on sait à l'avance combien de tours faire. Sinon, on utilise \`while\` (tant que) :

\`\`\`python
reponse = ''
while reponse != 'stop':
    reponse = input('Tapez stop pour arrêter : ')
print('Fini !')
\`\`\`

La condition est vérifiée avant chaque tour : la boucle recommence **tant qu'elle est vraie**. Si elle ne devient jamais fausse, le programme ne s'arrête pas : c'est une **boucle infinie**. Dans ce cas, cliquez sur le bouton **Arrêter**.

Écrivez un compte à rebours. Le programme demande déjà le nombre de départ : il doit ensuite afficher chaque nombre, de celui-ci jusqu'à 1, un par ligne, puis \`Décollage !\`.`,
          exigences: 'Avec 3 : afficher `3`, `2`, `1`, puis `Décollage !`, un par ligne.',
          codeDepart: "n = int(input('Départ ? '))\n",
          verifier: toutes(
            sansErreur(),
            codeUtilise(/\bwhile\b/, 'Utilisez une boucle `while` pour cet exercice.'),
            scenarios([
              { entrees: ['3'], attendu: 'Départ ? 3\n3\n2\n1\nDécollage !' },
              { entrees: ['1'], attendu: 'Départ ? 1\n1\nDécollage !' },
            ]),
          ),
          indices: ['La boucle tourne tant que `n > 0`.', 'Dans la boucle : affichez `n`, puis diminuez-le de 1 avec `n = n - 1`.'],
          solution: "n = int(input('Départ ? '))\nwhile n > 0:\n    print(n)\n    n = n - 1\nprint('Décollage !')",
        },
      ],
    },
  ],
};

export const chapitreFonctions: Chapitre = {
  titre: 'Les fonctions',
  pages: [
    {
      id: 'fonctions',
      titre: 'Créer ses propres fonctions',
      outil: 'editeur',
      etapes: [
        {
          texte: `Vous utilisez déjà des fonctions : \`print()\`, \`input()\`, \`int()\`. Vous pouvez créer les vôtres avec \`def\` :

\`\`\`python
def double(x):
    return x * 2

print(double(21))
\`\`\`

- \`x\` est le **paramètre** : il reçoit la valeur donnée à la fonction lors de l'appel (ici, \`21\`).
- \`return\` renvoie le résultat au code qui a appelé la fonction.

Comme pour \`if\`, la ligne du \`def\` se termine par un deux-points, et les instructions de la fonction (son **corps**) sont indentées.

Une fonction résout un petit problème une fois pour toutes : vous pouvez ensuite la réutiliser partout.

Écrivez une fonction \`carre(n)\` qui renvoie \`n\` multiplié par lui-même. Son corps va sur la ligne vide, sous le \`def\`. Tant que cette ligne est vide, Python signale une \`IndentationError\` : il attend au moins une instruction indentée.`,
          exigences: '`carre(3)` doit renvoyer `9`, `carre(-4)` doit renvoyer `16`.',
          codeDepart: 'def carre(n):\n    \n\nprint(carre(3))\n',
          verifier: toutes(
            testsFonction('carre', [
              { appel: 'carre(3)', attendu: '9' },
              { appel: 'carre(-4)', attendu: '16' },
              { appel: 'carre(0)', attendu: '0' },
            ]),
          ),
          indices: ['Le corps de la fonction tient en une ligne qui commence par `return`.'],
          solution: 'def carre(n):\n    return n * n\n\nprint(carre(3))',
          puzzle: false,
        },
        {
          texte: `\`return\` et \`print\` sont différents : \`print\` affiche une valeur à l'écran, pour la personne qui utilise le programme ; \`return\` transmet la valeur au programme, qui peut la réutiliser.

Écrivez une fonction \`maximum(a, b)\` qui renvoie le plus grand des deux nombres, **sans utiliser** la fonction \`max()\` de Python.`,
          exigences: '`maximum(3, 8)` → `8`, `maximum(10, 2)` → `10`, sans `max()`.',
          codeDepart: 'def maximum(a, b):\n    \n\nprint(maximum(3, 8))\n',
          verifier: toutes(
            codeEvite(/\bmax\s*\(/, '`max()` n’est pas autorisée ici : trouvez une solution avec `if`.'),
            testsFonction('maximum', [
              { appel: 'maximum(3, 8)', attendu: '8' },
              { appel: 'maximum(10, 2)', attendu: '10' },
              { appel: 'maximum(-1, -5)', attendu: '-1' },
              { appel: 'maximum(4, 4)', attendu: '4' },
            ]),
          ),
          indices: ['Avec un `if`, comparez `a` et `b`.', 'Une fonction peut avoir plusieurs `return` : le premier exécuté termine la fonction.'],
          solution: 'def maximum(a, b):\n    if a > b:\n        return a\n    return b',
        },
        {
          texte: `Dernier exercice de ce chapitre, qui réunit tout ce que vous avez vu : écrivez une fonction \`compter_voyelles(mot)\` qui renvoie le nombre de voyelles (a, e, i, o, u, y) dans un mot écrit en minuscules.

À savoir : une boucle \`for\` peut parcourir une chaîne lettre par lettre, et \`in\` teste si une lettre fait partie d'une chaîne :

\`\`\`python
for lettre in 'chat':
    if lettre in 'aeiouy':
        print(lettre, 'est une voyelle')
\`\`\``,
          exigences: "`compter_voyelles('python')` → `2`, `compter_voyelles('rythme')` → `2`.",
          codeDepart: "def compter_voyelles(mot):\n    \n\nprint(compter_voyelles('python'))\n",
          verifier: testsFonction('compter_voyelles', [
            { appel: "compter_voyelles('python')", attendu: '2' },
            { appel: "compter_voyelles('rythme')", attendu: '2' },
            { appel: "compter_voyelles('bzz')", attendu: '0' },
            { appel: "compter_voyelles('oiseau')", attendu: '5' },
            { appel: "compter_voyelles('')", attendu: '0' },
          ]),
          indices: [
            'Il vous faut un compteur qui commence à 0.',
            'Parcourez `mot` lettre par lettre ; si la lettre est dans `\'aeiouy\'`, ajoutez 1 au compteur.',
            'Le `return` vient après la boucle.',
          ],
          solution:
            "def compter_voyelles(mot):\n    compteur = 0\n    for lettre in mot:\n        if lettre in 'aeiouy':\n            compteur = compteur + 1\n    return compteur",
        },
      ],
    },
  ],
};

import type { Chapitre } from '../types';
import { codeUtilise, regle, sansErreur, toutes } from '../verifs';

/** Chapitres 1 et 2 : la console, les calculs, les chaînes de caractères. */

const resultatConsole = (attendu: string) => (sortie: string) => sortie.trim() === attendu;

export const chapitreConsole: Chapitre = {
  titre: 'La console',
  pages: [
    {
      id: 'console',
      titre: 'Découvrez la console',
      outil: 'console',
      etapes: [
        {
          texte: `À droite, la zone sombre est la **console** Python. Vous y tapez une instruction, vous appuyez sur Entrée, et Python l'exécute aussitôt.

Essayez :

1. Cliquez dans la console, après \`>>>\`.
2. Tapez \`1 + 2\`.
3. Appuyez sur Entrée.`,
          exigences: 'Taper `1 + 2` dans la console et appuyer sur Entrée.',
          solution: '1 + 2',
          verifier: regle((ctx) =>
            resultatConsole('3')(ctx.sortie) && /^\s*1\s*\+\s*2\s*$/.test(ctx.code)
              ? null
              : 'Tapez exactement `1 + 2` après les trois chevrons `>>>`, puis appuyez sur Entrée.',
          ),
          indices: ['Cliquez dans la zone sombre à droite : un curseur apparaît après `>>>`.'],
        },
        {
          texte: `Python a calculé \`1 + 2\` et affiché le résultat, \`3\`.

La console sert à expérimenter. Dès que vous vous demandez « que se passe-t-il si… ? », essayez et observez le résultat. Une erreur n'a aucune conséquence.

Python connaît les opérations de base :

- \`+\` addition, \`-\` soustraction
- \`*\` multiplication (l'étoile, pas la lettre x)
- \`/\` division
- les parenthèses \`( )\` pour regrouper

Calculez avec Python le prix de 3 places de cinéma à 12 euros, plus 5 euros de pop-corn.`,
          exigences: 'Une seule instruction qui utilise `*` et `+` et qui donne `41`.',
          verifier: regle((ctx) => {
            if (!resultatConsole('41')(ctx.sortie)) return "Le résultat attendu est 41 : 3 places à 12 euros, plus 5 euros de pop-corn. Vérifiez votre calcul.";
            if (!/\*/.test(ctx.code)) return 'Bon résultat, mais laissez Python faire la multiplication avec `*` au lieu de la calculer de tête.';
            return null;
          }),
          indices: ['Le prix des places, c’est `3 * 12`.', 'Il reste à ajouter le pop-corn avec `+`.'],
          solution: '3 * 12 + 5',
          puzzle: false,
        },
        {
          qcm: {
            question: 'Sans la taper, que va afficher Python pour `2 + 3 * 4` ?',
            choix: ['`20`', '`14`', '`24`'],
            bonne: 1,
            explication:
              'Comme en mathématiques, la multiplication passe avant l’addition : `3 * 4` fait `12`, puis `2 + 12` fait `14`. Pour obtenir `20`, il faudrait écrire `(2 + 3) * 4`. Vous pouvez le vérifier dans la console.',
          },
          texte: `Bravo ! Avant de continuer, une question sur l'ordre dans lequel Python effectue les calculs.`,
        },
        {
          texte: `La division \`/\` donne toujours un nombre à virgule : \`7 / 2\` donne \`3.5\` (en Python, la virgule des nombres décimaux s'écrit avec un point).

Deux autres opérations vous serviront très souvent :

- \`//\` : la division entière. \`7 // 2\` donne \`3\`.
- \`%\` : le reste de la division entière, appelé *modulo*. \`7 % 2\` donne \`1\`.

On partage 17 bonbons entre 5 enfants, de sorte que chacun en reçoive autant que les autres. Utilisez \`%\` pour savoir combien de bonbons il restera.`,
          exigences: 'Une instruction qui utilise `%` et qui donne `2`.',
          solution: '17 % 5',
          verifier: regle((ctx) => {
            if (!/%/.test(ctx.code)) return 'Utilisez l’opérateur `%` (modulo).';
            if (!resultatConsole('2')(ctx.sortie)) return 'Ce n’est pas le bon reste. Le nombre de bonbons vient en premier, le nombre d’enfants en second.';
            return null;
          }),
          indices: ['Chaque enfant reçoit `17 // 5` bonbons. Le reste, c’est ce qui ne peut pas être partagé.', 'Écrivez le nombre de bonbons à gauche de `%`, et le nombre d’enfants à droite.'],
        },
      ],
    },
    {
      id: 'erreurs',
      titre: 'Lire les erreurs',
      outil: 'console',
      etapes: [
        {
          texte: `Tous les programmeurs font des erreurs, et **très souvent**. Ce qui distingue un programmeur expérimenté d'un débutant, c'est surtout qu'il sait lire les messages d'erreur.

Provoquez volontairement une erreur : demandez à Python de diviser \`10\` par \`0\`.`,
          exigences: 'Taper une division par zéro dans la console.',
          solution: '10 / 0',
          verifier: regle((ctx) =>
            /ZeroDivisionError/.test(ctx.erreur) ? null : 'Tapez `10 / 0` pour voir comment Python réagit.',
          ),
        },
        {
          texte: `Le message rouge s'appelle un *traceback*. Lisez-le **en commençant par la dernière ligne** : c'est elle qui dit ce qui ne va pas.

\`\`\`texte
ZeroDivisionError: division by zero
\`\`\`

Le nom de l'erreur (\`ZeroDivisionError\`) dit de quel genre de problème il s'agit. Le texte après les deux points donne le détail. Les messages sont en anglais : avec l'habitude, vous reconnaîtrez vite les plus courants.

Provoquez maintenant une autre erreur : tapez \`5 +\` (une addition inachevée).`,
          exigences: 'Taper `5 +` dans la console.',
          solution: '5 +',
          verifier: regle((ctx) => (/SyntaxError/.test(ctx.erreur) ? null : 'Tapez `5 +` sans rien après le plus.')),
        },
        {
          texte: `\`SyntaxError\` signifie que Python ne comprend pas la façon dont l'instruction est écrite. Il indique même l'endroit du problème avec un petit \`^\`.

Une erreur de syntaxe ressemble à une faute de grammaire : il manque un élément, une parenthèse n'est pas fermée…

À vous maintenant : tapez un calcul qui utilise des parenthèses pour obtenir la moyenne des trois notes \`12\`, \`15\` et \`9\` (additionnez-les, puis divisez par \`3\`).`,
          exigences: 'Un calcul avec des parenthèses qui donne `12.0`.',
          verifier: regle((ctx) => {
            if (ctx.issue?.statut === 'erreur') return 'Python a signalé une erreur. Lisez la dernière ligne du message, corrigez votre calcul, puis réessayez.';
            if (!/\(/.test(ctx.code)) return 'Il faut des parenthèses : sinon seule la dernière note serait divisée par 3.';
            if (ctx.sortie.trim() !== '12.0') return 'La moyenne de 12, 15 et 9 vaut 12. Vérifiez que toute la somme est entre parenthèses.';
            return null;
          }),
          indices: ['La somme des trois notes : `12 + 15 + 9`.', 'Mettez cette somme entre parenthèses, puis divisez : `( … ) / 3`.'],
          solution: '(12 + 15 + 9) / 3',
          puzzle: false,
        },
      ],
    },
  ],
};

export const chapitreChaines: Chapitre = {
  titre: 'Le texte : les chaînes de caractères',
  pages: [
    {
      id: 'chaines',
      titre: 'Écrire du texte',
      outil: 'console',
      etapes: [
        {
          texte: `Python ne manipule pas que des nombres. Pour écrire du texte, on le met entre guillemets :

\`\`\`python
'Bonjour'
\`\`\`

Un texte entre guillemets s'appelle une **chaîne de caractères** (en anglais *string*). Vous pouvez utiliser des guillemets simples \`'…'\` ou doubles \`"…"\` : les deux sont équivalents.

Tapez une chaîne qui contient votre prénom.`,
          exigences: 'Taper un texte entre guillemets dans la console.',
          solution: "'Lina'",
          verifier: regle((ctx) =>
            /^\s*(['"]).+\1\s*$/.test(ctx.code) ? null : 'Mettez votre prénom entre guillemets, par exemple `\'Lina\'`.',
          ),
          indices: ['N’oubliez pas les guillemets : sans eux, Python ne comprend pas qu’il s’agit d’un texte et signale une erreur.'],
        },
        {
          texte: `Le signe \`+\` colle deux chaînes bout à bout. Cette opération s'appelle la **concaténation** :

\`\`\`python
'Bon' + 'jour'
\`\`\`

donne \`'Bonjour'\`.

Avec \`+\`, écrivez une instruction qui donne exactement \`'Bonjour le monde'\` à partir des deux chaînes \`'Bonjour'\` et \`'le monde'\`. Attention à l'espace entre les deux mots.`,
          exigences: "Coller `'Bonjour'` et `'le monde'` avec `+`, en obtenant `'Bonjour le monde'`.",
          verifier: regle((ctx) => {
            if (!/\+/.test(ctx.code)) return 'Utilisez `+` pour coller les chaînes.';
            if (ctx.sortie.trim() === "'Bonjourle monde'") return 'Il manque l’espace entre les deux mots : Python ne l’ajoute pas de lui-même.';
            if (ctx.sortie.trim() !== "'Bonjour le monde'") return 'On attend exactement `\'Bonjour le monde\'`.';
            return null;
          }),
          indices: ['L’espace est un caractère comme un autre : il doit être dans l’une des chaînes, ou dans une troisième chaîne `\' \'`.'],
          solution: "'Bonjour' + ' ' + 'le monde'",
          puzzle: false,
        },
        {
          qcm: {
            question: "Que donne `'3' + '4'` ?",
            choix: ['`7`', "`'34'`", 'Une erreur'],
            bonne: 1,
            explication:
              "`'3'` et `'4'` sont entre guillemets : ce sont des **textes**, pas des nombres. Le `+` les colle : `'34'`. Le type d'une valeur (nombre ou texte) change complètement le sens de `+`.",
          },
          texte: 'Voici une question pour vérifier que tout est clair.',
        },
        {
          texte: `Que se passe-t-il si l'on mélange un texte et un nombre ? Tapez \`'J\\'ai ' + 18\` (le \`\\'\` permet de mettre une apostrophe dans une chaîne entourée de \`'\`).`,
          exigences: 'Taper l’instruction et observer l’erreur.',
          solution: "'J\\'ai ' + 18",
          verifier: regle((ctx) => (/TypeError/.test(ctx.erreur) ? null : "Tapez `'J\\'ai ' + 18` : un texte plus un nombre.")),
        },
        {
          texte: `\`TypeError\` : Python refuse d'additionner un texte et un nombre, car il ne peut pas deviner le résultat que vous voulez obtenir.

Pour transformer un nombre en texte, on utilise \`str()\` :

\`\`\`python
'J\\'ai ' + str(18) + ' ans'
\`\`\`

Écrivez une instruction qui donne \`'Niveau 7'\` en collant \`'Niveau '\` et le nombre \`7\` transformé avec \`str()\`.`,
          exigences: "Obtenir `'Niveau 7'` avec `str(7)`.",
          verifier: regle((ctx) => {
            if (!/str\s*\(/.test(ctx.code)) return 'Utilisez `str()` pour transformer le nombre 7 en texte.';
            if (ctx.sortie.trim() !== "'Niveau 7'") return "On attend `'Niveau 7'`, avec un espace après Niveau.";
            return null;
          }),
          solution: "'Niveau ' + str(7)",
          puzzle: false,
        },
      ],
    },
  ],
};

export const chapitreVariables: Chapitre = {
  titre: 'Les variables',
  pages: [
    {
      id: 'variables',
      titre: 'Ranger des valeurs',
      outil: 'console',
      etapes: [
        {
          texte: `Une **variable** est une étiquette que l'on associe à une valeur pour la retrouver plus tard :

\`\`\`python
prenom = 'Lina'
\`\`\`

Le signe \`=\` ne signifie pas « égal » comme en mathématiques : il signifie « ranger la valeur de droite sous le nom de gauche ».

Créez une variable \`prenom\` qui contient votre prénom.`,
          exigences: 'Écrire `prenom = …` avec un texte entre guillemets.',
          solution: "prenom = 'Lina'",
          verifier: regle((ctx) =>
            /^\s*prenom\s*=\s*(['"]).+\1\s*$/.test(ctx.code)
              ? null
              : 'Écrivez `prenom = ` puis votre prénom entre guillemets.',
          ),
        },
        {
          texte: `Rien ne s'affiche, et c'est normal : Python a seulement rangé la valeur.

Pour la retrouver, tapez simplement le nom de la variable : \`prenom\`.`,
          solution: 'prenom',
          verifier: regle((ctx) =>
            /^\s*prenom\s*$/.test(ctx.code) && !ctx.erreur ? null : 'Tapez seulement `prenom` (sans guillemets), puis appuyez sur Entrée. Si Python répond par une `NameError`, la variable n’existe plus (par exemple après un rechargement de la page) : recréez-la d’abord avec `prenom = …`.',
          ),
        },
        {
          texte: `Une variable s'utilise partout où l'on utiliserait sa valeur. Par exemple, \`'Bonjour ' + prenom\`.

Créez une variable \`age\` qui contient votre âge (un nombre, **sans** guillemets). Puis, dans une deuxième instruction, calculez votre âge dans 10 ans à partir de \`age\`.`,
          exigences: 'Une instruction qui utilise `age + 10`, après avoir créé `age`.',
          solution: 'age = 16\nage + 10',
          verifier: regle((ctx) => {
            if (/^\s*age\s*=(?!=)/.test(ctx.code)) return false;
            if (/NameError/.test(ctx.erreur)) return 'La variable `age` n’existe pas encore : créez-la d’abord avec `age = …`.';
            if (!/\bage\b/.test(ctx.code) || !/\+/.test(ctx.code)) return 'Calculez votre âge dans 10 ans en écrivant `age + 10`.';
            if (/TypeError/.test(ctx.erreur)) return 'Votre âge est entre guillemets : c’est un texte, pas un nombre. Recréez `age` sans guillemets.';
            return null;
          }),
          indices: ['Première instruction : `age = 16` (avec votre âge).', 'Deuxième instruction : `age + 10`.'],
        },
        {
          qcm: {
            question: `Vous tapez ces trois lignes dans la console :

\`\`\`python
score = 10
score = score + 5
score
\`\`\`

Qu'affiche la dernière ligne ?`,
            choix: ['`10`', '`15`', '`score + 5`', 'Une erreur'],
            bonne: 1,
            explication:
              'Python calcule d’abord la partie droite, `score + 5`, avec l’ancienne valeur (10), puis range le résultat (15) dans `score`. C’est ainsi qu’on fait évoluer une variable : un score, un compteur, un total…',
          },
          texte: 'Une variable peut changer de valeur : il suffit de lui en ranger une nouvelle.',
        },
      ],
    },
  ],
};

export const chapitreProgrammes: Chapitre = {
  titre: 'Écrire des programmes',
  pages: [
    {
      id: 'print',
      titre: 'Votre premier programme',
      outil: 'editeur',
      etapes: [
        {
          texte: `La console est pratique pour essayer une instruction. Un programme, en revanche, est une suite d'instructions enregistrées dans un fichier et exécutées dans l'ordre, de haut en bas.

À droite, vous avez maintenant un **éditeur**. Vous écrivez votre programme dedans, puis vous cliquez sur **Exécuter** (ou Ctrl+Entrée).

Dans un programme, Python n'affiche rien de lui-même : il faut le lui demander avec \`print()\`.

\`\`\`python
print('Bonjour')
\`\`\`

Écrivez un programme qui affiche \`Bonjour\` puis, sur la ligne suivante, \`Je code en Python\`.`,
          exigences: 'Deux `print()`, qui affichent exactement ces deux lignes.',
          codeDepart: '',
          verifier: toutes(
            sansErreur(),
            codeUtilise(/print\s*\(/, 'Utilisez `print()` pour afficher du texte.'),
            regle((ctx) => {
              const l = ctx.sortie.trim().split('\n').map((x) => x.trim());
              if (l[0] !== 'Bonjour') return `La première ligne doit être exactement « Bonjour ». Votre programme affiche « ${l[0] ?? ''} ».`;
              if (l[1] !== 'Je code en Python') return 'La deuxième ligne doit être exactement « Je code en Python » (attention aux majuscules).';
              if (l.length > 2) return 'Votre programme affiche plus de deux lignes.';
              return null;
            }),
          ),
          indices: ['Chaque `print()` affiche une ligne.', 'Le texte à afficher va entre guillemets, à l’intérieur des parenthèses.'],
          solution: "print('Bonjour')\nprint('Je code en Python')",
          puzzle: false,
        },
        {
          texte: `\`print()\` peut afficher plusieurs valeurs à la fois : il suffit de les séparer par des virgules. À l'affichage, il met un espace entre chacune :

\`\`\`python
prenom = 'Lina'
print('Bonjour', prenom, '!')
\`\`\`

affiche \`Bonjour Lina !\`. Avec les virgules, \`str()\` n'est plus nécessaire pour les nombres.

Complétez le programme pour qu'il affiche \`Lina a 16 ans\`, en utilisant les variables \`prenom\` et \`age\` (pas le texte Lina ni le nombre 16 directement).`,
          exigences: "Afficher `Lina a 16 ans` avec un seul `print()` qui utilise `prenom` et `age`.",
          codeDepart: "prenom = 'Lina'\nage = 16\n",
          verifier: toutes(
            sansErreur(),
            regle((ctx) => {
              if (ctx.sortie.trim() !== 'Lina a 16 ans') {
                return ctx.sortie.trim()
                  ? `On attend « Lina a 16 ans », mais votre programme affiche « ${ctx.sortie.trim()} ».`
                  : 'On attend « Lina a 16 ans », mais votre programme n’affiche rien : ajoutez un `print()`.';
              }
              const corps = ctx.code.split('\n').filter((l) => /print/.test(l)).join('\n');
              if (!/\bprenom\b/.test(corps) || !/\bage\b/.test(corps)) return 'Le résultat est correct, mais utilisez les variables `prenom` et `age` dans votre `print()`.';
              return null;
            }),
          ),
          indices: ["Il y a quatre éléments à afficher : `prenom`, le texte `'a'`, `age`, puis le texte `'ans'`.", 'Séparez-les par des virgules dans un seul `print()`.'],
          solution: "prenom = 'Lina'\nage = 16\nprint(prenom, 'a', age, 'ans')",
        },
      ],
    },
    {
      id: 'input',
      titre: 'Poser des questions',
      outil: 'editeur',
      etapes: [
        {
          texte: `Un programme devient plus intéressant quand il réagit à ce que tape l'utilisateur. \`input()\` affiche une question, attend que l'utilisateur tape une réponse, puis transmet cette réponse au programme, qui peut la ranger dans une variable :

\`\`\`python
prenom = input('Comment vous appelez-vous ? ')
print('Bonjour', prenom)
\`\`\`

Quand le programme arrive à \`input()\`, il attend votre réponse : tapez-la dans la console, puis appuyez sur Entrée.

Écrivez un programme qui demande la ville de l'utilisateur, puis affiche \`Vous habitez à\` suivi de la ville.`,
          exigences: 'Demander la ville avec `input()`, puis afficher « Vous habitez à … ».',
          codeDepart: '',
          verifier: toutes(
            codeUtilise(/input\s*\(/, 'Utilisez `input()` pour poser la question.'),
            sansErreur(),
            regle(async (ctx) => {
              const r = await ctx.executer(ctx.code, ['Lyon']);
              if (r.saisiesEpuisees) return 'Votre programme doit poser une seule question.';
              const derniere = r.sortie.trim().split('\n').pop() ?? '';
              if (!/Vous habitez à\s+Lyon/.test(derniere)) {
                return `Test avec la réponse « Lyon » : la dernière ligne devrait être « Vous habitez à Lyon », mais elle est : « ${derniere} ».`;
              }
              return null;
            }),
          ),
          indices: ['Rangez la réponse de `input()` dans une variable, par exemple `ville`.', "Affichez ensuite `'Vous habitez à'` et `ville` avec un `print()` et une virgule."],
          solution: "ville = input('Dans quelle ville habitez-vous ? ')\nprint('Vous habitez à', ville)",
          puzzle: false,
        },
        {
          texte: `Bravo ! Attention cependant : \`input()\` renvoie **toujours du texte**, même si l'utilisateur tape un nombre.

\`\`\`python
age = input('Votre âge ? ')
print(age + 1)
\`\`\`

provoque une \`TypeError\` : si l'utilisateur tape 16, \`age\` vaut \`'16'\`, c'est-à-dire du texte. Pour obtenir un nombre entier, on place \`input()\` à l'intérieur de \`int()\` :

\`\`\`python
age = int(input('Votre âge ? '))
\`\`\`

Écrivez un programme qui demande l'année de naissance, puis affiche l'âge que la personne aura en 2030.`,
          exigences: "Demander l'année de naissance avec `int(input(…))`, puis afficher l'âge en 2030 (2030 moins l'année).",
          codeDepart: '',
          verifier: toutes(
            sansErreur(),
            codeUtilise(/int\s*\(\s*input/, "Demandez l'année avec `int(input(…))` : `int()` transforme la réponse en nombre."),
            regle(async (ctx) => {
              for (const [annee, age] of [
                ['2010', '20'],
                ['1990', '40'],
              ]) {
                const r = await ctx.executer(ctx.code, [annee]);
                const derniere = r.sortie.trim().split('\n').pop() ?? '';
                if (!new RegExp(`\\b${age}\\b`).test(derniere)) {
                  return `Test avec l'année ${annee} : la dernière ligne devrait contenir ${age}, mais elle est : « ${derniere} ».`;
                }
              }
              return null;
            }),
          ),
          indices: ['`annee = int(input(\'Votre année de naissance ? \'))`', "L'âge en 2030, c'est `2030 - annee`."],
          solution: "annee = int(input('Votre année de naissance ? '))\nprint('En 2030, vous aurez', 2030 - annee, 'ans')",
        },
      ],
    },
  ],
};

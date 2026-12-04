import type { Chapitre, Verificateur } from '../types';
import { codeUtile, codeUtilise, moulinette, regle, sansErreur, scenarios, sortieEgale, toutes } from '../verifs';

/** Comprendre et construire : chapitres 3 et 4 (fonctions ; tableaux et chaînes). */

/** Code C écrit tel quel : `\n` reste une séquence d'échappement du C. */
const C = String.raw;

// ——— Outils de vérification propres à ces chapitres ———

/** Corps (entre accolades) de la fonction `nom` dans le code de l'élève, hors commentaires ; null si elle n'est pas définie. */
function corps(code: string, nom: string): string | null {
  const utile = codeUtile(code, 'c');
  const debut = new RegExp(`\\b${nom}\\s*\\([^;{}()]*\\)\\s*\\{`).exec(utile);
  if (!debut) return null;
  let profondeur = 1;
  let i = debut.index + debut[0].length;
  const ouverture = i;
  while (i < utile.length && profondeur > 0) {
    if (utile[i] === '{') profondeur++;
    else if (utile[i] === '}') profondeur--;
    i++;
  }
  return utile.slice(ouverture, i - 1);
}

/** La fonction doit exister, avec ce prototype. */
function definie(nom: string, prototype: string): Verificateur {
  return regle((ctx) =>
    corps(ctx.code, nom) === null
      ? `Aucune fonction \`${nom}\` n'a été trouvée. Vérifiez son nom (majuscules comprises) et écrivez son corps entre accolades : \`${prototype}\`.`
      : null,
  );
}

/** Le corps de la fonction `nom` doit (ou ne doit pas) contenir le motif. */
function dansCorps(nom: string, motif: RegExp, message: string, present = true): Verificateur {
  return regle((ctx) => {
    const c = corps(ctx.code, nom);
    if (c === null) return null;
    return motif.test(c) === present ? null : message;
  });
}

interface Cas {
  /** Instructions C qui appellent les fonctions de l'élève et affichent une ou plusieurs lignes. */
  code: string;
  attendu: string | string[];
  /** Description du cas, reprise dans le message d'échec. */
  cas: string;
}

/** Programme de test : chaque cas dans son propre bloc ; chaque ligne affichée est comparée à celle attendue. */
function tester(liste: Cas[], outils = ''): Verificateur {
  const blocs = liste.map((x) => `    {\n        ${x.code}\n    }`).join('\n');
  const attendu: string[] = [];
  const cas: string[] = [];
  for (const x of liste) {
    for (const l of Array.isArray(x.attendu) ? x.attendu : [x.attendu]) {
      attendu.push(l);
      cas.push(x.cas);
    }
  }
  return moulinette({
    tests: `#include <stdio.h>\n#include <string.h>\n\n${outils}\nint main(void)\n{\n${blocs}\n    return 0;\n}\n`,
    attendu,
    cas,
  });
}

/** Utilitaires du programme de test (préfixe ldc_ pour ne pas gêner les fonctions de l'élève). */
const AFFICHER_INT = C`static void ldc_afficher(int t[], int n)
{
    for (int i = 0; i < n; i++)
        printf(i > 0 ? " %d" : "%d", t[i]);
    printf("\n");
}
`;

const AFFICHER_DOUBLE = C`static void ldc_afficher(double t[], int n)
{
    for (int i = 0; i < n; i++)
        printf(i > 0 ? " %.2f" : "%.2f", t[i]);
    printf("\n");
}
`;

const ECHAPPEMENTS: Record<string, string> = { '\\': '\\\\', '"': '\\"', '\n': '\\n', '\t': '\\t' };

/** Chaîne JavaScript écrite comme une chaîne littérale C. */
function litteral(s: string): string {
  return `"${s.replace(/[\\"\n\t]/g, (x) => ECHAPPEMENTS[x])}"`;
}

/** Nombre d'apparitions d'un texte dans la sortie d'un essai caché. */
function compterDans(texte: string, motif: string): number {
  return texte.split(motif).length - 1;
}

// ——— Codes de départ partagés entre étapes ———

const OPERATIONS = C`double addition(double a, double b)
{
    return a + b;
}

double soustraction(double a, double b)
{
    return a - b;
}

double multiplication(double a, double b)
{
    return a * b;
}

double division(double a, double b)
{
    return a / b;
}`;

const CALCULER = C`void calculer(int choix, double a, double b)
{
    switch (choix)
    {
        case 1:
            printf("Résultat : %.2f\n", addition(a, b));
            break;
        case 2:
            printf("Résultat : %.2f\n", soustraction(a, b));
            break;
        case 3:
            printf("Résultat : %.2f\n", multiplication(a, b));
            break;
        case 4:
            if (b == 0)
                printf("Erreur : division par zéro.\n");
            else
                printf("Résultat : %.2f\n", division(a, b));
            break;
    }
}`;

const LIRE_LIGNE = C`void lire_ligne(char texte[], int taille)
{
    fgets(texte, taille, stdin);
    int i = 0;
    while (texte[i] != '\0' && texte[i] != '\n')
        i++;
    texte[i] = '\0';
}`;

// ——— Chapitre 3 : les fonctions ———

const chapitreFonctions: Chapitre = {
  titre: 'Les fonctions',
  pages: [
    {
      id: 'c-fonctions-definir',
      titre: 'Écrire ses propres fonctions',
      outil: 'editeur',
      etapes: [
        {
          texte: `Depuis le premier chapitre, vous utilisez des fonctions : \`printf\`, \`scanf\`, et \`main\` elle-même. Vous allez maintenant écrire les vôtres.

Une **fonction** est un bloc d'instructions auquel on donne un nom. On l'écrit une fois, puis on l'**appelle** autant de fois que nécessaire, en écrivant son nom suivi de parenthèses.

\`\`\`c
#include <stdio.h>

void dire_bonjour(void)
{
    printf("Bonjour !\\n");
}

int main(void)
{
    dire_bonjour();
    dire_bonjour();
    return 0;
}
\`\`\`

- \`void\` devant le nom indique que la fonction ne renvoie aucun résultat : elle se contente d'agir, ici d'afficher.
- \`(void)\` entre les parenthèses indique qu'elle n'attend aucune information.
- Le **corps** de la fonction est écrit entre accolades.

Le programme commence toujours par \`main\`. À chaque appel \`dire_bonjour();\`, l'exécution entre dans la fonction, exécute son corps, puis revient juste après l'appel. Ce programme affiche donc deux fois \`Bonjour !\`.

Complétez la fonction \`afficher_separateur\` : elle doit afficher une ligne de 20 tirets \`-\`, suivie d'un retour à la ligne. Le \`main\` l'appelle déjà deux fois, autour d'un titre.`,
          exigences: '`afficher_separateur()` affiche exactement 20 tirets puis un retour à la ligne.',
          codeDepart: C`#include <stdio.h>

void afficher_separateur(void)
{

}

int main(void)
{
    afficher_separateur();
    printf("Menu du jour\n");
    afficher_separateur();
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            definie('afficher_separateur', 'void afficher_separateur(void)'),
            tester([
              { code: 'afficher_separateur();', attendu: '-'.repeat(20), cas: 'afficher_separateur() (premier appel)' },
              { code: 'afficher_separateur();', attendu: '-'.repeat(20), cas: 'afficher_separateur() (second appel)' },
            ]),
          ),
          indices: [
            'Le corps de la fonction peut contenir un simple `printf`, ou une boucle `for` qui affiche un tiret à chaque tour.',
            'Comptez bien vos tirets : il en faut 20, puis `\\n`.',
          ],
          solution: C`void afficher_separateur(void)
{
    for (int i = 0; i < 20; i++)
        printf("-");
    printf("\n");
}`,
        },
        {
          texte: `Votre séparateur a toujours 20 tirets. Pour qu'une fonction adapte son travail à chaque appel, on lui transmet des informations : ses **paramètres**.

\`\`\`c
void afficher_ligne(int longueur, char motif)
{
    for (int i = 0; i < longueur; i++)
        printf("%c", motif);
    printf("\\n");
}
\`\`\`

Chaque paramètre est déclaré comme une variable, avec son type, et les paramètres sont séparés par des virgules. À l'appel, on écrit les valeurs dans le même ordre :

\`\`\`c
afficher_ligne(5, '*');    /* longueur vaut 5, motif vaut '*' : affiche ***** */
afficher_ligne(3, '=');    /* affiche === */
\`\`\`

Les valeurs données à l'appel s'appellent les **arguments**. Le premier argument va dans le premier paramètre, le deuxième dans le deuxième, et ainsi de suite.

Écrivez la fonction \`afficher_rectangle\` : elle affiche un rectangle de \`hauteur\` lignes, chacune composée de \`largeur\` fois le caractère \`motif\`.

\`\`\`c
void afficher_rectangle(int largeur, int hauteur, char motif);
\`\`\`

Par exemple, \`afficher_rectangle(4, 2, '#')\` affiche :

\`\`\`texte
####
####
\`\`\``,
          exigences: '`afficher_rectangle(largeur, hauteur, motif)` affiche `hauteur` lignes de `largeur` caractères `motif`.',
          codeDepart: C`#include <stdio.h>

void afficher_rectangle(int largeur, int hauteur, char motif)
{

}

int main(void)
{
    afficher_rectangle(4, 2, '#');
    afficher_rectangle(6, 3, '*');
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            definie('afficher_rectangle', 'void afficher_rectangle(int largeur, int hauteur, char motif)'),
            tester([
              { code: "afficher_rectangle(3, 2, '#');", attendu: ['###', '###'], cas: "afficher_rectangle(3, 2, '#')" },
              { code: "afficher_rectangle(5, 1, '*');", attendu: '*****', cas: "afficher_rectangle(5, 1, '*')" },
              { code: "afficher_rectangle(1, 3, 'o');", attendu: ['o', 'o', 'o'], cas: "afficher_rectangle(1, 3, 'o')" },
              { code: "afficher_rectangle(7, 2, '+');", attendu: ['+++++++', '+++++++'], cas: "afficher_rectangle(7, 2, '+')" },
            ]),
          ),
          indices: [
            'Il faut deux boucles imbriquées : une pour les lignes (`hauteur` tours), et à l’intérieur, une pour les caractères d’une ligne (`largeur` tours).',
            'Après la boucle intérieure, affichez `\\n` pour passer à la ligne suivante.',
            'Vous pouvez aussi réutiliser l’idée de `afficher_ligne` : une fonction peut en appeler une autre.',
          ],
          solution: C`void afficher_rectangle(int largeur, int hauteur, char motif)
{
    for (int ligne = 0; ligne < hauteur; ligne++)
    {
        for (int i = 0; i < largeur; i++)
            printf("%c", motif);
        printf("\n");
    }
}`,
        },
        {
          texte: 'Les arguments sont associés aux paramètres selon leur position, et non selon leur nom.',
          qcm: {
            question: 'Avec `void afficher_rectangle(int largeur, int hauteur, char motif)`, que fait l’appel `afficher_rectangle(2, 5, \'x\')` ?',
            choix: [
              'Il affiche 2 lignes de 5 caractères `x`.',
              'Il affiche 5 lignes de 2 caractères `x`.',
              'Il ne compile pas : il faudrait écrire `largeur = 2, hauteur = 5`.',
            ],
            bonne: 1,
            explication:
              'Le premier argument, `2`, va dans le premier paramètre, `largeur` ; le deuxième, `5`, va dans `hauteur`. On obtient donc 5 lignes de 2 caractères. En C, on ne nomme pas les paramètres lors de l’appel : seul l’ordre compte.',
          },
        },
      ],
    },
    {
      id: 'c-fonctions-retour',
      titre: 'Renvoyer un résultat',
      outil: 'editeur',
      etapes: [
        {
          texte: `Une fonction peut aussi calculer une valeur et la **renvoyer** à celui qui l'appelle. On remplace alors \`void\` par le type du résultat, et on termine avec \`return\` :

\`\`\`c
int carre(int x)
{
    return x * x;
}
\`\`\`

L'appel \`carre(5)\` est remplacé par la valeur renvoyée, \`25\`. On peut le ranger dans une variable, l'afficher, ou l'utiliser dans un calcul :

\`\`\`c
int c = carre(5);                  /* c vaut 25 */
printf("%d\\n", carre(3) + 1);      /* affiche 10 */
\`\`\`

\`return\` termine immédiatement la fonction : les instructions écrites après ne sont pas exécutées.

Écrivez la fonction \`prix_ttc\`, qui reçoit un prix hors taxes et un taux de TVA en pourcentage, et renvoie le prix toutes taxes comprises :

\`\`\`c
double prix_ttc(double prix_ht, double taux);
\`\`\`

Par exemple, \`prix_ttc(100, 20)\` renvoie \`120.0\` : on ajoute 20 % de 100.`,
          exigences: '`prix_ttc(prix_ht, taux)` renvoie le prix augmenté de `taux` pour cent.',
          codeDepart: C`#include <stdio.h>

double prix_ttc(double prix_ht, double taux)
{
    return 0;
}

int main(void)
{
    printf("%.2f\n", prix_ttc(100, 20));
    printf("%.2f\n", prix_ttc(12.5, 10));
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            definie('prix_ttc', 'double prix_ttc(double prix_ht, double taux)'),
            dansCorps('prix_ttc', /\breturn\b/, 'La fonction doit renvoyer le résultat avec `return`, et non l’afficher.'),
            dansCorps('prix_ttc', /\bprintf\s*\(/, '`prix_ttc` doit renvoyer le prix avec `return`, sans l’afficher : c’est `main` qui s’en charge.', false),
            tester(
              (
                [
                  [100, 20, '120.00'],
                  [12.5, 10, '13.75'],
                  [80, 5.5, '84.40'],
                  [0, 20, '0.00'],
                  [50, 0, '50.00'],
                ] as [number, number, string][]
              ).map(([p, t, r]) => ({ code: `printf("%.2f\\n", prix_ttc(${p}, ${t}));`, attendu: r, cas: `prix_ttc(${p}, ${t})` })),
            ),
          ),
          indices: [
            'Le montant de la taxe vaut `prix_ht * taux / 100`.',
            'Le prix TTC est le prix hors taxes plus cette taxe : renvoyez ce calcul avec `return`.',
          ],
          solution: C`double prix_ttc(double prix_ht, double taux)
{
    return prix_ht + prix_ht * taux / 100;
}`,
          puzzle: false,
        },
        {
          texte: 'Une fonction pourrait aussi afficher son résultat avec `printf` au lieu de le renvoyer.',
          qcm: {
            question: 'Pourquoi est-il généralement préférable de **renvoyer** un résultat plutôt que de l’afficher dans la fonction ?',
            choix: [
              '`return` est plus rapide que `printf`.',
              'Le code qui appelle la fonction peut réutiliser le résultat : le ranger, le comparer, faire un calcul, ou l’afficher comme il le souhaite.',
              'Une fonction autre que `main` n’a pas le droit d’appeler `printf`.',
            ],
            bonne: 1,
            explication:
              'Un résultat affiché part à l’écran et ne peut plus servir au programme. Un résultat renvoyé reste une valeur : `prix_ttc(100, 20) * 3`, `if (carre(n) > 50)`… C’est ce qui permet de construire des fonctions à partir d’autres fonctions.',
          },
        },
        {
          texte: `Une fonction peut contenir plusieurs \`return\`, par exemple un dans chaque branche d'un \`if\` :

\`\`\`c
int valeur_absolue(int n)
{
    if (n < 0)
        return -n;
    return n;
}
\`\`\`

Si \`n\` est négatif, le premier \`return\` termine la fonction ; sinon, l'exécution continue jusqu'au second.

Une fonction peut aussi en appeler une autre. Écrivez deux fonctions :

- \`maximum\`, qui renvoie le plus grand de deux entiers ;
- \`maximum3\`, qui renvoie le plus grand de trois entiers, en appelant \`maximum\` (deux appels suffisent).

\`\`\`c
int maximum(int a, int b);
int maximum3(int a, int b, int c);
\`\`\``,
          exigences: '`maximum` renvoie le plus grand de deux entiers ; `maximum3` renvoie le plus grand de trois entiers en appelant `maximum`.',
          codeDepart: C`#include <stdio.h>

int maximum(int a, int b)
{
    return 0;
}

int maximum3(int a, int b, int c)
{
    return 0;
}

int main(void)
{
    printf("%d\n", maximum(3, 9));
    printf("%d\n", maximum3(4, 11, 7));
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            definie('maximum', 'int maximum(int a, int b)'),
            definie('maximum3', 'int maximum3(int a, int b, int c)'),
            dansCorps('maximum3', /\bmaximum\s*\(/, '`maximum3` doit appeler `maximum` : c’est le but de l’exercice.'),
            tester(
              (
                [
                  ['maximum(3, 9)', 9],
                  ['maximum(9, 3)', 9],
                  ['maximum(-1, -7)', -1],
                  ['maximum(4, 4)', 4],
                  ['maximum3(1, 2, 3)', 3],
                  ['maximum3(3, 2, 1)', 3],
                  ['maximum3(2, 3, 1)', 3],
                  ['maximum3(-5, -2, -9)', -2],
                  ['maximum3(4, 4, 1)', 4],
                ] as [string, number][]
              ).map(([appel, r]) => ({ code: `printf("%d\\n", ${appel});`, attendu: String(r), cas: appel })),
            ),
          ),
          indices: [
            '`maximum` : si `a > b`, renvoyez `a` ; sinon renvoyez `b`.',
            'Le plus grand des trois est le plus grand entre `a` et le plus grand de `b` et `c`.',
            'Un appel peut servir d’argument à un autre : la valeur de `maximum(b, c)` peut être passée directement à un second appel de `maximum`.',
          ],
          solution: C`int maximum(int a, int b)
{
    if (a > b)
        return a;
    return b;
}

int maximum3(int a, int b, int c)
{
    return maximum(a, maximum(b, c));
}`,
        },
      ],
    },
    {
      id: 'c-fonctions-prototypes-portee',
      titre: 'Prototypes, variables locales et copies',
      outil: 'editeur',
      etapes: [
        {
          texte: `Le compilateur lit votre fichier **de haut en bas**. Quand il rencontre un appel de fonction, il doit déjà connaître cette fonction : son nom, le type de ses paramètres et le type de ce qu'elle renvoie. Sinon, il s'arrête sur une erreur du type \`call to undeclared function\`.

Jusqu'ici, vos fonctions étaient écrites avant \`main\`, donc tout allait bien. Pour les écrire après, on place leur **prototype** au début du fichier : c'est la première ligne de la fonction, suivie d'un point-virgule.

\`\`\`c
#include <stdio.h>

int carre(int x);    /* prototype : « cette fonction existe, la voici décrite » */

int main(void)
{
    printf("%d\\n", carre(4));
    return 0;
}

int carre(int x)     /* définition, plus bas */
{
    return x * x;
}
\`\`\`

Cette organisation est courante : les prototypes en haut donnent un sommaire du programme, et \`main\` apparaît tôt.

Le programme de l'éditeur ne compile pas : exécutez-le pour lire l'erreur. Corrigez-le **sans déplacer la fonction** \`moyenne\`, en ajoutant son prototype au bon endroit.`,
          exigences: 'Ajouter le prototype de `moyenne` avant `main`, sans déplacer la fonction.',
          codeDepart: C`#include <stdio.h>

int main(void)
{
    printf("Moyenne de 12 et 15 : %.1f\n", moyenne(12, 15));
    printf("Moyenne de 7 et 8 : %.1f\n", moyenne(7, 8));
    return 0;
}

double moyenne(double a, double b)
{
    return (a + b) / 2;
}
`,
          verifier: toutes(
            sansErreur(),
            regle((ctx) => {
              const code = codeUtile(ctx.code, 'c');
              const prototype = /\bdouble\s+moyenne\s*\([^;{}()]*\)\s*;/.exec(code);
              const main = /\bint\s+main\s*\(/.exec(code);
              const definition = /\bdouble\s+moyenne\s*\([^;{}()]*\)\s*\{/.exec(code);
              if (!prototype) return 'Ajoutez le prototype de `moyenne` : sa première ligne, suivie d’un point-virgule.';
              if (main && prototype.index > main.index) return 'Le prototype doit se trouver avant `main`, pour que le compilateur connaisse `moyenne` au moment de l’appel.';
              if (main && definition && definition.index < main.index) return 'Laissez la définition de `moyenne` après `main` : seul le prototype doit se trouver avant.';
              return null;
            }),
            sortieEgale('Moyenne de 12 et 15 : 13.5\nMoyenne de 7 et 8 : 7.5'),
          ),
          indices: [
            'Le prototype reprend exactement la première ligne de la fonction : `double moyenne(double a, double b)`.',
            'Placez cette ligne, suivie d’un point-virgule, entre la ligne `#include` et `int main(void)`.',
          ],
          solution: C`#include <stdio.h>

double moyenne(double a, double b);

int main(void)
{
    printf("Moyenne de 12 et 15 : %.1f\n", moyenne(12, 15));
    printf("Moyenne de 7 et 8 : %.1f\n", moyenne(7, 8));
    return 0;
}

double moyenne(double a, double b)
{
    return (a + b) / 2;
}`,
        },
        {
          texte: `Voyons maintenant où vivent les variables.

Une variable déclarée dans une fonction est **locale** : elle n'existe que pendant l'exécution de cette fonction, et seule cette fonction peut l'utiliser. Les paramètres sont eux aussi des variables locales.

\`\`\`c
void compter_jusqua(int n)
{
    for (int i = 1; i <= n; i++)
        printf("%d ", i);
}

int main(void)
{
    int i = 100;

    compter_jusqua(3);
    printf("\\ni vaut toujours %d\\n", i);    /* affiche 100 */
    return 0;
}
\`\`\`

Le \`i\` de \`compter_jusqua\` et celui de \`main\` sont deux variables différentes, rangées à deux endroits différents de la mémoire. Chaque fonction peut donc choisir ses noms de variables sans se soucier des autres.

Quand une fonction est appelée, la machine lui réserve un espace pour ses variables locales ; cet espace est libéré dès qu'elle se termine. C'est pourquoi une variable locale ne garde pas sa valeur d'un appel à l'autre.`,
        },
        {
          texte: 'Que se passe-t-il quand une fonction modifie l’un de ses paramètres ?',
          qcm: {
            question: `Qu'affiche ce programme ?

\`\`\`c
void augmenter(int n)
{
    n = n + 10;
}

int main(void)
{
    int score = 5;

    augmenter(score);
    printf("%d\\n", score);
    return 0;
}
\`\`\``,
            choix: ['`15`', '`5`', 'Rien : le programme ne compile pas.'],
            bonne: 1,
            explication:
              'À l’appel, le paramètre `n` reçoit une **copie** de la valeur de `score`. `n` et `score` sont deux cases distinctes de la mémoire : augmenter `n` ne change pas `score`, qui vaut toujours 5. On dit que les arguments sont passés **par copie** (ou par valeur). Le chapitre 5 montrera comment une fonction peut modifier une variable de l’appelant ; pour l’instant, on lui fait renvoyer la nouvelle valeur.',
          },
        },
        {
          texte: `Puisque la fonction travaille sur une copie, la solution consiste à **renvoyer** la nouvelle valeur, puis à la ranger dans la variable de l'appelant :

\`\`\`c
int doubler(int n)
{
    return n * 2;
}

/* dans main : */
x = doubler(x);
\`\`\`

Modifiez le programme pour qu'il affiche \`Score : 15\` :

- \`augmenter\` doit renvoyer \`n + 10\` (son type de retour devient \`int\`) ;
- \`main\` doit ranger le résultat dans \`score\`.`,
          exigences: '`augmenter` renvoie `n + 10` ; `main` écrit `score = augmenter(score);` et affiche `Score : 15`.',
          codeDepart: C`#include <stdio.h>

void augmenter(int n)
{
    n = n + 10;
}

int main(void)
{
    int score = 5;

    augmenter(score);
    printf("Score : %d\n", score);
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            regle((ctx) =>
              /\bint\s+augmenter\s*\(/.test(codeUtile(ctx.code, 'c'))
                ? null
                : '`augmenter` doit renvoyer un entier : remplacez `void` par `int` devant son nom.',
            ),
            definie('augmenter', 'int augmenter(int n)'),
            tester(
              [5, -10, 0, 32].map((n) => ({ code: `printf("%d\\n", augmenter(${n}));`, attendu: String(n + 10), cas: `augmenter(${n})` })),
            ),
            codeUtilise(/\bscore\s*=\s*augmenter\s*\(\s*score\s*\)/, 'Dans `main`, rangez le résultat dans `score` : `score = augmenter(score);`'),
            sortieEgale('Score : 15'),
          ),
          indices: [
            'Dans `augmenter`, remplacez `void` par `int` et terminez par `return n;` (ou directement `return n + 10;`).',
            'Dans `main`, un appel seul ne suffit pas : la valeur renvoyée serait perdue. Écrivez `score = augmenter(score);`.',
          ],
          solution: C`#include <stdio.h>

int augmenter(int n)
{
    return n + 10;
}

int main(void)
{
    int score = 5;

    score = augmenter(score);
    printf("Score : %d\n", score);
    return 0;
}`,
        },
      ],
    },
    {
      id: 'c-fonctions-recursivite',
      titre: 'Les fonctions récursives',
      outil: 'editeur',
      etapes: [
        {
          texte: `Une fonction peut s'appeler elle-même : on dit qu'elle est **récursive**. C'est utile quand un problème se ramène à une version plus petite de lui-même.

La factorielle en est l'exemple classique : \`4! = 4 × 3 × 2 × 1\`. On remarque que \`4! = 4 × 3!\`, que \`3! = 3 × 2!\`, et ainsi de suite jusqu'à \`1! = 1\`.

\`\`\`c
long long factorielle(int n)
{
    if (n <= 1)
        return 1;                       /* cas de base : on s'arrête */
    return n * factorielle(n - 1);      /* appel récursif, sur un problème plus petit */
}
\`\`\`

Suivons \`factorielle(3)\` :

1. \`factorielle(3)\` doit calculer \`3 * factorielle(2)\` : elle attend.
2. \`factorielle(2)\` doit calculer \`2 * factorielle(1)\` : elle attend aussi.
3. \`factorielle(1)\` renvoie \`1\` directement.
4. \`factorielle(2)\` peut alors renvoyer \`2 * 1 = 2\`, puis \`factorielle(3)\` renvoie \`3 * 2 = 6\`.

Chaque appel a ses propres variables locales : il existe à un moment trois \`n\` différents (3, 2 et 1). La machine les range sur la **pile d'appels**, une zone de mémoire où chaque appel en cours occupe un étage, libéré quand il se termine.

> Le type \`long long\` (affiché avec \`%lld\`) contient des entiers sur 64 bits. Un \`int\` s'arrête à 2 147 483 647, alors que \`13!\` vaut déjà 6 227 020 800.`,
        },
        {
          texte: 'Le cas de base est indispensable.',
          qcm: {
            question: 'Que se passe-t-il si l’on retire les deux lignes `if (n <= 1) return 1;` de `factorielle` ?',
            choix: [
              'La fonction renvoie 0.',
              'La fonction s’appelle sans fin, avec `n` de plus en plus petit, jusqu’à ce que la pile d’appels soit pleine : le programme s’arrête sur une erreur.',
              'Le compilateur refuse le programme.',
            ],
            bonne: 1,
            explication:
              'Sans cas de base, rien n’arrête la descente : `factorielle(0)` appelle `factorielle(-1)`, qui appelle `factorielle(-2)`… Chaque appel occupe un étage de la pile, et la pile finit par déborder. Le compilateur, lui, produit quand même le programme (Clang affiche tout au plus un avertissement) : c’est à vous de prévoir un cas où la fonction ne s’appelle plus.',
          },
        },
        {
          texte: `À vous d'écrire une fonction récursive. La puissance d'un nombre suit le même schéma que la factorielle :

- \`base\` puissance 0 vaut \`1\` (cas de base) ;
- \`base\` puissance \`exposant\` vaut \`base × base\` puissance \`exposant - 1\`.

Écrivez la fonction \`puissance\`, **sans boucle**, en la faisant s'appeler elle-même. L'exposant est toujours positif ou nul.

\`\`\`c
long long puissance(int base, int exposant);
\`\`\``,
          exigences: '`puissance(base, exposant)` renvoie base à la puissance exposant, de façon récursive, sans boucle.',
          codeDepart: C`#include <stdio.h>

long long puissance(int base, int exposant)
{
    return 0;
}

int main(void)
{
    printf("%lld\n", puissance(2, 10));
    printf("%lld\n", puissance(3, 4));
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            definie('puissance', 'long long puissance(int base, int exposant)'),
            dansCorps('puissance', /\b(for|while|do)\b/, 'Écrivez `puissance` sans boucle : c’est l’appel récursif qui doit faire le travail.', false),
            dansCorps('puissance', /\bpuissance\s*\(/, '`puissance` doit s’appeler elle-même, avec un exposant plus petit.'),
            tester(
              (
                [
                  [2, 10, '1024'],
                  [3, 0, '1'],
                  [5, 1, '5'],
                  [-2, 3, '-8'],
                  [7, 2, '49'],
                  [10, 12, '1000000000000'],
                ] as [number, number, string][]
              ).map(([b, e, r]) => ({ code: `printf("%lld\\n", puissance(${b}, ${e}));`, attendu: r, cas: `puissance(${b}, ${e})` })),
            ),
          ),
          indices: [
            'Commencez par le cas de base : si `exposant == 0`, renvoyez `1`.',
            'Sinon, renvoyez `base` multiplié par la puissance de `base` pour un exposant diminué de 1 : c’est l’appel récursif.',
          ],
          solution: C`long long puissance(int base, int exposant)
{
    if (exposant == 0)
        return 1;
    return base * puissance(base, exposant - 1);
}`,
        },
        {
          texte: `Un dernier exemple : la somme des chiffres d'un nombre. Pour \`1234\`, elle vaut \`1 + 2 + 3 + 4 = 10\`.

Deux opérations vues au chapitre 1 permettent de découper un nombre :

- \`n % 10\` donne son dernier chiffre (\`1234 % 10\` vaut \`4\`) ;
- \`n / 10\` le retire (\`1234 / 10\` vaut \`123\`, car la division est entière).

La somme des chiffres de \`1234\` est donc \`4\` plus la somme des chiffres de \`123\`. Écrivez la fonction récursive \`somme_chiffres\` ; \`n\` est toujours positif ou nul.

\`\`\`c
int somme_chiffres(int n);
\`\`\``,
          exigences: '`somme_chiffres(n)` renvoie la somme des chiffres de `n`, de façon récursive.',
          codeDepart: C`#include <stdio.h>

int somme_chiffres(int n)
{
    return 0;
}

int main(void)
{
    printf("%d\n", somme_chiffres(1234));
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            definie('somme_chiffres', 'int somme_chiffres(int n)'),
            dansCorps('somme_chiffres', /\bsomme_chiffres\s*\(/, '`somme_chiffres` doit s’appeler elle-même, sur le nombre privé de son dernier chiffre.'),
            tester(
              [
                [0, 0],
                [7, 7],
                [1234, 10],
                [9999, 36],
                [1000000, 1],
                [2147483647, 46],
              ].map(([n, r]) => ({ code: `printf("%d\\n", somme_chiffres(${n}));`, attendu: String(r), cas: `somme_chiffres(${n})` })),
            ),
          ),
          indices: [
            'Cas de base : un nombre d’un seul chiffre (`n < 10`) est sa propre somme.',
            'Sinon, renvoyez le dernier chiffre (`n % 10`) plus la somme des chiffres du nombre privé de ce chiffre, calculée par un appel récursif.',
          ],
          solution: C`int somme_chiffres(int n)
{
    if (n < 10)
        return n;
    return n % 10 + somme_chiffres(n / 10);
}`,
        },
      ],
    },
    {
      id: 'c-projet-calculatrice',
      titre: 'Projet : une calculatrice à menu',
      outil: 'editeur',
      etapes: [
        {
          texte: `Pour terminer ce chapitre, vous allez construire une calculatrice qui fonctionne dans la console. Voici une session d'utilisation (les nombres après les \`:\` sont tapés par l'utilisateur) :

\`\`\`texte
=== Calculatrice ===
1. Addition
2. Soustraction
3. Multiplication
4. Division
0. Quitter
Votre choix : 4
Premier nombre : 7
Second nombre : 2
Résultat : 3.50
=== Calculatrice ===
…
Votre choix : 0
Au revoir.
\`\`\`

Plutôt que d'écrire tout le programme dans \`main\`, vous allez le découper en fonctions, chacune avec un rôle précis :

1. une fonction par opération : \`addition\`, \`soustraction\`, \`multiplication\`, \`division\` ;
2. \`calculer\`, qui effectue l'opération choisie et affiche le résultat, en refusant la division par zéro ;
3. \`afficher_menu\`, puis la boucle de \`main\`, qui répète jusqu'à ce que l'utilisateur choisisse \`0\`.

Chaque fonction sera vérifiée séparément : c'est l'un des grands avantages du découpage.`,
        },
        {
          texte: `Commencez par les quatre opérations. Chacune reçoit deux \`double\` et renvoie un \`double\` :

\`\`\`c
double addition(double a, double b);
double soustraction(double a, double b);
double multiplication(double a, double b);
double division(double a, double b);
\`\`\`

L'éditeur contient déjà \`addition\`, qui renvoie 0 pour l'instant : complétez-la, puis écrivez les trois autres fonctions, avant \`main\`. \`soustraction(a, b)\` calcule \`a - b\`, et \`division(a, b)\` calcule \`a / b\`. Ne vous occupez pas encore de la division par zéro : ce sera le rôle de \`calculer\`.`,
          exigences: 'Les quatre fonctions renvoient respectivement `a + b`, `a - b`, `a * b` et `a / b`.',
          codeDepart: C`#include <stdio.h>

double addition(double a, double b)
{
    return 0;
}

int main(void)
{
    printf("%.2f\n", addition(2.5, 4));
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            definie('addition', 'double addition(double a, double b)'),
            definie('soustraction', 'double soustraction(double a, double b)'),
            definie('multiplication', 'double multiplication(double a, double b)'),
            definie('division', 'double division(double a, double b)'),
            tester(
              [
                ['addition(2.5, 4)', '6.50'],
                ['addition(0.1, 0.2)', '0.30'],
                ['soustraction(3, 7.25)', '-4.25'],
                ['soustraction(10, 4)', '6.00'],
                ['multiplication(-1.5, 4)', '-6.00'],
                ['multiplication(0.5, 0.5)', '0.25'],
                ['division(7, 2)', '3.50'],
                ['division(1, 3)', '0.33'],
                ['division(-9, 4)', '-2.25'],
              ].map(([appel, r]) => ({ code: `printf("%.2f\\n", ${appel});`, attendu: r, cas: appel })),
            ),
          ),
          indices: [
            'Les quatre fonctions ont la même forme : seule l’opération change. Écrivez-les l’une sous l’autre, avant `main`.',
            'Par exemple : `double soustraction(double a, double b)`, puis entre accolades `return a - b;`.',
          ],
          solution: OPERATIONS,
          puzzle: false,
        },
        {
          texte: `Écrivez maintenant la fonction \`calculer\`. Elle reçoit le numéro de l'opération choisie dans le menu et les deux nombres, et affiche :

- \`Résultat : …\` avec deux chiffres après la virgule (\`%.2f\`), pour les choix 1 à 4 ;
- \`Erreur : division par zéro.\` si l'on demande une division par 0.

\`\`\`c
void calculer(int choix, double a, double b);
\`\`\`

\`calculer\` doit appeler vos quatre fonctions d'opération. Un \`switch\` sur \`choix\` convient bien ici. Par exemple, \`calculer(4, 7, 2)\` affiche \`Résultat : 3.50\`.`,
          exigences: '`calculer(choix, a, b)` affiche `Résultat : …` (avec `%.2f`), ou `Erreur : division par zéro.` quand `choix` vaut 4 et `b` vaut 0.',
          codeDepart: C`#include <stdio.h>

${OPERATIONS}

void calculer(int choix, double a, double b)
{

}

int main(void)
{
    calculer(4, 7, 2);
    calculer(4, 7, 0);
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            definie('calculer', 'void calculer(int choix, double a, double b)'),
            dansCorps('calculer', /\b(addition|soustraction|multiplication|division)\s*\(/, '`calculer` doit appeler vos fonctions `addition`, `soustraction`, `multiplication` et `division`.'),
            tester(
              [
                ['calculer(1, 2.5, 4)', 'Résultat : 6.50'],
                ['calculer(2, 3, 7.25)', 'Résultat : -4.25'],
                ['calculer(3, -1.5, 4)', 'Résultat : -6.00'],
                ['calculer(4, 7, 2)', 'Résultat : 3.50'],
                ['calculer(4, 5, 0)', 'Erreur : division par zéro.'],
                ['calculer(4, 0, 8)', 'Résultat : 0.00'],
              ].map(([appel, r]) => ({ code: `${appel};`, attendu: r, cas: appel })),
            ),
          ),
          indices: [
            'Avec un `switch (choix)`, prévoyez un `case` par opération, sans oublier `break;` à la fin de chacun.',
            'Dans le `case 4`, testez d’abord `if (b == 0)` : affichez l’erreur dans ce cas, et le résultat sinon.',
            'Chaque résultat s’affiche avec `printf("Résultat : %.2f\\n", addition(a, b));` (et de même pour les autres).',
          ],
          solution: CALCULER,
          puzzle: false,
        },
        {
          texte: `Dernière étape : le menu et la boucle principale.

1. Écrivez \`void afficher_menu(void)\`, qui affiche les six lignes du menu exactement comme dans la session montrée au début.
2. Dans \`main\`, répétez : afficher le menu, demander \`Votre choix : \`, puis
   - pour un choix de 1 à 4 : demander \`Premier nombre : \` et \`Second nombre : \`, puis appeler \`calculer\` ;
   - pour \`0\` : sortir de la boucle ;
   - pour tout autre nombre : afficher \`Choix inconnu.\`, sans demander de nombres.
3. Après la boucle, affichez \`Au revoir.\`.

Rappel : un \`double\` se lit avec \`scanf("%lf", &a);\`. Une boucle \`do … while (choix != 0);\` est bien adaptée : le menu s'affiche au moins une fois.

Testez votre calculatrice en l'exécutant : essayez une division par zéro, un choix inconnu, puis quittez avec \`0\`.`,
          exigences: 'Afficher le menu à chaque tour, lire le choix, lire deux nombres seulement pour les choix 1 à 4, afficher `Choix inconnu.` sinon, et terminer par `Au revoir.` quand on choisit 0.',
          codeDepart: C`#include <stdio.h>

${OPERATIONS}

${CALCULER}

void afficher_menu(void)
{

}

int main(void)
{
    int choix;
    double a;
    double b;

    do
    {
        afficher_menu();
        printf("Votre choix : ");
        scanf("%d", &choix);
        /* À compléter */
    } while (choix != 0);
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            definie('afficher_menu', 'void afficher_menu(void)'),
            tester([
              {
                code: 'afficher_menu();',
                attendu: ['=== Calculatrice ===', '1. Addition', '2. Soustraction', '3. Multiplication', '4. Division', '0. Quitter'],
                cas: 'afficher_menu()',
              },
            ]),
            codeUtilise(/\bcalculer\s*\(/, 'Dans `main`, appelez `calculer` pour effectuer l’opération choisie.'),
            scenarios([
              { entrees: ['1', '2.5', '4', '0'], contient: ['Résultat : 6.50', 'Au revoir.'] },
              { entrees: ['4', '7', '2', '3', '6', '-1.5', '0'], contient: ['Résultat : 3.50', 'Résultat : -9.00', 'Au revoir.'] },
              { entrees: ['4', '5', '0', '2', '5', '8', '0'], contient: ['Erreur : division par zéro.', 'Résultat : -3.00'] },
              { entrees: ['9', '0'], contient: ['Choix inconnu.', 'Au revoir.'], evite: ['Premier nombre'] },
              { entrees: ['0'], contient: ['Au revoir.'], evite: ['Premier nombre', 'Résultat', 'Choix inconnu'] },
            ]),
            regle(async (ctx) => {
              const r = await ctx.executer(ctx.code, ['1', '1', '1', '2', '2', '2', '0']);
              const menus = compterDans(r.sortie, '=== Calculatrice ===');
              return menus === 3
                ? null
                : `Test avec trois choix successifs (1, 2 puis 0) : le menu devrait s’afficher 3 fois, une fois avant chaque choix, mais il s’affiche ${menus} fois.`;
            }),
          ),
          indices: [
            '`afficher_menu` contient six `printf`, un par ligne du menu.',
            'Après `scanf("%d", &choix);` : `if (choix >= 1 && choix <= 4)` lisez `a` et `b` puis appelez `calculer(choix, a, b);`, `else if (choix != 0)` affichez `Choix inconnu.`.',
            'Le `printf("Au revoir.\\n");` se place après le `while (choix != 0);`, juste avant `return 0;`.',
          ],
          solution: C`void afficher_menu(void)
{
    printf("=== Calculatrice ===\n");
    printf("1. Addition\n");
    printf("2. Soustraction\n");
    printf("3. Multiplication\n");
    printf("4. Division\n");
    printf("0. Quitter\n");
}

int main(void)
{
    int choix;
    double a;
    double b;

    do
    {
        afficher_menu();
        printf("Votre choix : ");
        scanf("%d", &choix);
        if (choix >= 1 && choix <= 4)
        {
            printf("Premier nombre : ");
            scanf("%lf", &a);
            printf("Second nombre : ");
            scanf("%lf", &b);
            calculer(choix, a, b);
        }
        else if (choix != 0)
            printf("Choix inconnu.\n");
    } while (choix != 0);
    printf("Au revoir.\n");
    return 0;
}`,
          puzzle: false,
        },
      ],
    },
  ],
};

// ——— Chapitre 4 : tableaux et chaînes de caractères ———

const chapitreTableaux: Chapitre = {
  titre: 'Tableaux et chaînes de caractères',
  pages: [
    {
      id: 'c-tableaux-declarer',
      titre: 'Les tableaux',
      outil: 'editeur',
      etapes: [
        {
          texte: `Pour ranger cinq notes, il faudrait cinq variables… ou un seul **tableau** : une suite de cases du même type, désignées par un seul nom.

\`\`\`c
int notes[5] = {12, 8, 15, 10, 17};
\`\`\`

Le nombre entre crochets est la **taille** du tableau : elle est fixée à la déclaration et ne change plus. Chaque case est repérée par son **indice**, qui commence à **0** :

\`\`\`texte
indice :   0    1    2    3    4
notes  : [12] [ 8] [15] [10] [17]
\`\`\`

\`notes[0]\` vaut 12 et \`notes[4]\` vaut 17. Une case s'utilise comme une variable ordinaire :

\`\`\`c
notes[1] = 9;                 /* modifie la deuxième case */
printf("%d\\n", notes[2]);     /* affiche 15 */
\`\`\`

En mémoire, les cinq cases sont rangées **côte à côte**. Un \`int\` occupe 4 octets : le tableau occupe donc 20 octets d'un seul tenant. Pour trouver \`notes[i]\`, la machine part du début du tableau et avance de \`i\` cases ; c'est pourquoi la première case a l'indice 0.

Une boucle \`for\` permet de parcourir toutes les cases :

\`\`\`c
for (int i = 0; i < 5; i++)
    printf("%d\\n", notes[i]);
\`\`\``,
        },
        {
          texte: 'Le dernier indice d’un tableau de taille 5 est donc 4.',
          qcm: {
            question: 'Avec `int notes[5]`, que se passe-t-il si le programme lit `notes[5]` ?',
            choix: [
              'Le programme s’arrête avec un message clair, « indice hors limites ».',
              'On obtient 0.',
              'Le C ne vérifie pas les indices : le programme lit la case mémoire située juste après le tableau, qui ne lui appartient pas. Le résultat est imprévisible.',
            ],
            bonne: 2,
            explication:
              'Contrairement à d’autres langages, le C ne contrôle pas les indices : `notes[5]` désigne simplement « 5 cases après le début », même si cette case n’existe pas. On peut y lire une valeur sans signification, ou, en écriture, abîmer une autre variable sans s’en apercevoir. C’est l’une des erreurs les plus fréquentes en C : vérifiez toujours que vos indices vont de 0 à taille − 1.',
          },
        },
        {
          texte: `Un tableau permet de garder des valeurs pour les utiliser plus tard. Pour lire une valeur au clavier dans une case, on écrit \`&\` devant la case, comme pour une variable :

\`\`\`c
scanf("%d", &notes[i]);
\`\`\`

Pour éviter de répéter la taille partout, on lui donne souvent un nom au début du programme :

\`\`\`c
#define TAILLE 5
\`\`\`

Avant la compilation, \`TAILLE\` est remplacé par \`5\` partout dans le fichier. Pour changer la taille, il suffit alors de modifier cette seule ligne.

Écrivez un programme qui lit 5 entiers, en affichant \`Nombre 1 : \`, \`Nombre 2 : \`… avant chaque saisie, puis les affiche **dans l'ordre inverse**, sur une seule ligne :

\`\`\`texte
Dans l'ordre inverse : 42 0 -1 8 3
\`\`\``,
          exigences: "Lire 5 entiers dans un tableau, puis afficher `Dans l'ordre inverse :` suivi des 5 nombres du dernier au premier, séparés par des espaces.",
          codeDepart: C`#include <stdio.h>

#define TAILLE 5

int main(void)
{
    int nombres[TAILLE];

    for (int i = 0; i < TAILLE; i++)
    {
        printf("Nombre %d : ", i + 1);
        scanf("%d", &nombres[i]);
    }
    printf("Dans l'ordre inverse :");
    printf("\n");
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            codeUtilise(/\bint\s+\w+\s*\[/, 'Rangez les nombres dans un tableau d’entiers, par exemple `int nombres[TAILLE];`.'),
            scenarios([
              { entrees: ['3', '8', '-1', '0', '42'], contient: ["Dans l'ordre inverse : 42 0 -1 8 3"] },
              { entrees: ['1', '2', '3', '4', '5'], contient: ["Dans l'ordre inverse : 5 4 3 2 1"] },
              { entrees: ['7', '7', '9', '7', '7'], contient: ["Dans l'ordre inverse : 7 7 9 7 7"] },
            ]),
          ),
          indices: [
            'Une seconde boucle parcourt le tableau à l’envers : elle part du dernier indice, `TAILLE - 1`, et descend jusqu’à 0.',
            'Dans cette boucle, affichez `nombres[i]` avec `" %d"` : l’espace avant `%d` sépare les nombres. Placez-la entre les deux `printf` déjà écrits.',
          ],
          solution: C`#include <stdio.h>

#define TAILLE 5

int main(void)
{
    int nombres[TAILLE];

    for (int i = 0; i < TAILLE; i++)
    {
        printf("Nombre %d : ", i + 1);
        scanf("%d", &nombres[i]);
    }
    printf("Dans l'ordre inverse :");
    for (int i = TAILLE - 1; i >= 0; i--)
        printf(" %d", nombres[i]);
    printf("\n");
    return 0;
}`,
          puzzle: false,
        },
        {
          texte: `Voici un cas où le tableau est indispensable : on veut savoir combien de valeurs dépassent la moyenne. Il faut d'abord **toutes** les lire pour calculer la moyenne, puis les **reparcourir** pour les comparer à celle-ci. Sans tableau, les premières valeurs seraient perdues.

Écrivez un programme qui lit 6 températures entières (\`Température 1 : \`…), puis affiche :

\`\`\`texte
Moyenne : 15.00
Au-dessus de la moyenne : 3
\`\`\`

La moyenne s'affiche avec deux chiffres après la virgule. Une valeur égale à la moyenne n'est pas « au-dessus ».

> Attention à la division : si la somme et le nombre de valeurs sont des \`int\`, la division est entière. Convertissez l'un des deux en \`double\`, par exemple \`(double)somme / 6\`.`,
          exigences: 'Lire 6 entiers, afficher `Moyenne : …` (avec `%.2f`) puis `Au-dessus de la moyenne : …` (nombre de valeurs strictement supérieures).',
          codeDepart: C`#include <stdio.h>

#define TAILLE 6

int main(void)
{
    int temperatures[TAILLE];

    for (int i = 0; i < TAILLE; i++)
    {
        printf("Température %d : ", i + 1);
        scanf("%d", &temperatures[i]);
    }
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            scenarios([
              { entrees: ['10', '12', '14', '16', '18', '20'], contient: ['Moyenne : 15.00', 'Au-dessus de la moyenne : 3'] },
              { entrees: ['5', '5', '5', '5', '5', '5'], contient: ['Moyenne : 5.00', 'Au-dessus de la moyenne : 0'] },
              { entrees: ['-3', '0', '7', '1', '1', '100'], contient: ['Moyenne : 17.67', 'Au-dessus de la moyenne : 1'] },
              { entrees: ['2', '3', '2', '3', '2', '3'], contient: ['Moyenne : 2.50', 'Au-dessus de la moyenne : 3'] },
            ]),
          ),
          indices: [
            'Première boucle (après la lecture) : additionnez toutes les cases dans `somme`. Calculez ensuite `double moyenne = (double)somme / TAILLE;`.',
            'Seconde boucle : comptez les cases pour lesquelles `temperatures[i] > moyenne`.',
            'Affichez avec `printf("Moyenne : %.2f\\n", moyenne);` puis `printf("Au-dessus de la moyenne : %d\\n", compte);`.',
          ],
          solution: C`#include <stdio.h>

#define TAILLE 6

int main(void)
{
    int temperatures[TAILLE];
    int somme = 0;
    int compte = 0;

    for (int i = 0; i < TAILLE; i++)
    {
        printf("Température %d : ", i + 1);
        scanf("%d", &temperatures[i]);
        somme = somme + temperatures[i];
    }
    double moyenne = (double)somme / TAILLE;
    for (int i = 0; i < TAILLE; i++)
        if (temperatures[i] > moyenne)
            compte++;
    printf("Moyenne : %.2f\n", moyenne);
    printf("Au-dessus de la moyenne : %d\n", compte);
    return 0;
}`,
          puzzle: false,
        },
      ],
    },
    {
      id: 'c-tableaux-fonctions',
      titre: 'Passer un tableau à une fonction',
      outil: 'editeur',
      etapes: [
        {
          texte: `Un tableau se passe à une fonction comme n'importe quel argument. Le paramètre s'écrit avec des crochets vides, et on ajoute **toujours** un second paramètre pour la taille :

\`\`\`c
void afficher_tableau(int tab[], int taille)
{
    for (int i = 0; i < taille; i++)
        printf("%d ", tab[i]);
    printf("\\n");
}

int main(void)
{
    int notes[5] = {12, 8, 15, 10, 17};

    afficher_tableau(notes, 5);
    return 0;
}
\`\`\`

Pourquoi la taille ? Quand on passe un tableau, le C ne copie pas ses cases : la fonction reçoit seulement **l'endroit où le tableau commence** en mémoire. Elle peut accéder à toutes ses cases, mais ne sait pas combien il y en a. C'est à l'appelant de le lui dire. Le chapitre 5 expliquera précisément ce mécanisme.

Écrivez deux fonctions :

- \`somme\`, qui renvoie la somme des \`taille\` premières cases du tableau ;
- \`moyenne\`, qui renvoie leur moyenne en appelant \`somme\` (la taille est toujours au moins 1).

\`\`\`c
int somme(int tab[], int taille);
double moyenne(int tab[], int taille);
\`\`\``,
          exigences: '`somme(tab, taille)` renvoie la somme des `taille` premières cases ; `moyenne(tab, taille)` renvoie leur moyenne, en appelant `somme`.',
          codeDepart: C`#include <stdio.h>

int somme(int tab[], int taille)
{
    return 0;
}

double moyenne(int tab[], int taille)
{
    return 0;
}

int main(void)
{
    int notes[5] = {12, 8, 15, 10, 17};

    printf("Somme : %d\n", somme(notes, 5));
    printf("Moyenne : %.2f\n", moyenne(notes, 5));
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            definie('somme', 'int somme(int tab[], int taille)'),
            definie('moyenne', 'double moyenne(int tab[], int taille)'),
            dansCorps('moyenne', /\bsomme\s*\(/, '`moyenne` doit appeler `somme` plutôt que de refaire l’addition.'),
            tester([
              { code: 'int t[] = {4, 8, 15, 16, 23, 42}; printf("%d\\n", somme(t, 6));', attendu: '108', cas: 'somme({4, 8, 15, 16, 23, 42}, 6)' },
              { code: 'int t[] = {-5}; printf("%d\\n", somme(t, 1));', attendu: '-5', cas: 'somme({-5}, 1)' },
              { code: 'int t[] = {1, 2, 3, 4, 5}; printf("%d\\n", somme(t, 3));', attendu: '6', cas: 'somme({1, 2, 3, 4, 5}, 3) (seulement les 3 premières cases)' },
              { code: 'int t[] = {1, 2}; printf("%.2f\\n", moyenne(t, 2));', attendu: '1.50', cas: 'moyenne({1, 2}, 2)' },
              { code: 'int t[] = {10, 20, 30, 40}; printf("%.2f\\n", moyenne(t, 4));', attendu: '25.00', cas: 'moyenne({10, 20, 30, 40}, 4)' },
              { code: 'int t[] = {7, 8, 9, 9}; printf("%.2f\\n", moyenne(t, 4));', attendu: '8.25', cas: 'moyenne({7, 8, 9, 9}, 4)' },
              { code: 'int t[] = {2, 4, 100}; printf("%.2f\\n", moyenne(t, 2));', attendu: '3.00', cas: 'moyenne({2, 4, 100}, 2)' },
            ]),
          ),
          indices: [
            '`somme` : une variable `total` à 0, une boucle de `0` à `taille` (exclu) qui ajoute `tab[i]`, puis `return total;`.',
            '`moyenne` : attention à la division entière. Convertissez le résultat de `somme` en `double` avant de le diviser par `taille`.',
          ],
          solution: C`int somme(int tab[], int taille)
{
    int total = 0;

    for (int i = 0; i < taille; i++)
        total = total + tab[i];
    return total;
}

double moyenne(int tab[], int taille)
{
    return (double)somme(tab, taille) / taille;
}`,
        },
        {
          texte: `Une autre question fréquente : **où** se trouve la plus petite valeur ? On parcourt le tableau en retenant l'indice du plus petit élément vu jusque-là.

Écrivez la fonction \`indice_minimum\`, qui renvoie l'indice de la plus petite valeur du tableau. Si cette valeur apparaît plusieurs fois, renvoyez l'indice de sa **première** apparition. La taille est toujours au moins 1.

\`\`\`c
int indice_minimum(int tab[], int taille);
\`\`\`

Par exemple, pour \`{5, 3, 8, 3}\`, la fonction renvoie \`1\`.`,
          exigences: '`indice_minimum(tab, taille)` renvoie l’indice de la première apparition de la plus petite valeur.',
          codeDepart: C`#include <stdio.h>

int indice_minimum(int tab[], int taille)
{
    return 0;
}

int main(void)
{
    int t[4] = {5, 3, 8, 3};

    printf("%d\n", indice_minimum(t, 4));
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            definie('indice_minimum', 'int indice_minimum(int tab[], int taille)'),
            tester(
              (
                [
                  [[5, 3, 8, 3], 1],
                  [[9, 8, 7], 2],
                  [[1, 2, 3], 0],
                  [[4, -2, 7, -2], 1],
                  [[42], 0],
                  [[3, 5, 1, 1, 9], 2],
                  [[10, 20, 30, 5], 3],
                ] as [number[], number][]
              ).map(([t, r]) => ({
                code: `int t[] = {${t.join(', ')}}; printf("%d\\n", indice_minimum(t, ${t.length}));`,
                attendu: String(r),
                cas: `indice_minimum({${t.join(', ')}}, ${t.length})`,
              })),
            ),
          ),
          indices: [
            'Commencez avec `int imin = 0;` : au départ, la plus petite valeur connue est la première case.',
            'Parcourez les cases à partir de l’indice 1 : si `tab[i] < tab[imin]`, retenez `imin = i;`. Le `<` strict garde la première apparition.',
          ],
          solution: C`int indice_minimum(int tab[], int taille)
{
    int imin = 0;

    for (int i = 1; i < taille; i++)
        if (tab[i] < tab[imin])
            imin = i;
    return imin;
}`,
        },
        {
          texte: `Au chapitre 3, une fonction qui modifiait son paramètre ne changeait pas la variable de l'appelant, car elle travaillait sur une copie. Pour un tableau, c'est différent : la fonction travaille directement sur le tableau de l'appelant. Ses modifications restent donc visibles après l'appel.

\`\`\`c
void mettre_a_zero(int tab[], int taille)
{
    for (int i = 0; i < taille; i++)
        tab[i] = 0;
}
\`\`\`

Après \`mettre_a_zero(notes, 5);\`, toutes les cases de \`notes\` valent 0 dans \`main\`.

Écrivez la fonction \`doubler_tout\`, qui multiplie par 2 chacune des \`taille\` premières cases du tableau :

\`\`\`c
void doubler_tout(int tab[], int taille);
\`\`\``,
          exigences: 'Après `doubler_tout(tab, taille)`, chacune des `taille` premières cases du tableau a doublé ; les autres sont inchangées.',
          codeDepart: C`#include <stdio.h>

void doubler_tout(int tab[], int taille)
{

}

int main(void)
{
    int t[4] = {1, 5, -3, 10};

    doubler_tout(t, 4);
    for (int i = 0; i < 4; i++)
        printf("%d ", t[i]);
    printf("\n");
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            definie('doubler_tout', 'void doubler_tout(int tab[], int taille)'),
            tester(
              (
                [
                  [[1, 5, -3, 10], 4],
                  [[7], 1],
                  [[1, 2, 3, 4, 5], 2],
                  [[0, -8, 21], 3],
                ] as [number[], number][]
              ).map(([t, n]) => ({
                code: `int t[] = {${t.join(', ')}}; doubler_tout(t, ${n}); ldc_afficher(t, ${t.length});`,
                attendu: t.map((x, i) => (i < n ? 2 * x : x)).join(' '),
                cas: `doubler_tout({${t.join(', ')}}, ${n}) (on affiche ensuite tout le tableau)`,
              })),
              AFFICHER_INT,
            ),
          ),
          indices: [
            'Une boucle de `0` à `taille` (exclu) suffit.',
            'Dans la boucle, remplacez chaque case `tab[i]` par son double.',
          ],
          solution: C`void doubler_tout(int tab[], int taille)
{
    for (int i = 0; i < taille; i++)
        tab[i] = tab[i] * 2;
}`,
        },
        {
          texte: 'Résumons ce qui distingue un `int` d’un tableau passé en argument.',
          qcm: {
            question: 'On appelle `f(x, t)` avec `int x` et `int t[3]`. La fonction exécute `x = 0;` et `t[0] = 0;` sur ses paramètres. Après l’appel, dans `main` :',
            choix: [
              '`x` et `t[0]` valent 0.',
              '`x` est inchangé, `t[0]` vaut 0.',
              '`x` vaut 0, `t[0]` est inchangé.',
              'Ni `x` ni `t[0]` ne changent.',
            ],
            bonne: 1,
            explication:
              'L’entier est passé par copie : la fonction modifie sa propre copie, et `x` ne change pas. Le tableau, lui, n’est pas copié : la fonction reçoit l’endroit où il se trouve et modifie donc les cases de l’appelant. Le chapitre 5 montrera que ces deux comportements obéissent en fait à la même règle.',
          },
        },
      ],
    },
    {
      id: 'c-chaines-bases',
      titre: 'Les chaînes de caractères',
      outil: 'editeur',
      etapes: [
        {
          texte: `En C, un texte est un **tableau de \`char\`**. Chaque case contient un caractère, et le texte se termine par un caractère spécial, \`'\\0'\` (le caractère nul, de code 0), qui marque la fin.

\`\`\`c
char mot[6] = "salut";
\`\`\`

\`\`\`texte
indice :   0     1     2     3     4     5
mot    : ['s'] ['a'] ['l'] ['u'] ['t'] ['\\0']
\`\`\`

Les guillemets ajoutent automatiquement le \`'\\0'\` final : \`"salut"\` occupe donc 6 cases, pour 5 lettres. Le tableau peut être plus grand que le texte : dans \`char prenom[20] = "Lea";\`, seules les 4 premières cases servent, et le \`'\\0'\` indique où le texte s'arrête.

\`printf\` affiche une chaîne avec \`%s\` : il lit les caractères un par un, jusqu'au \`'\\0'\`.

\`\`\`c
printf("%s\\n", mot);       /* affiche salut */
printf("%c\\n", mot[1]);    /* affiche a */
\`\`\`

Grâce au \`'\\0'\`, une fonction qui reçoit une chaîne n'a pas besoin de sa taille : elle avance jusqu'à rencontrer ce caractère.

\`\`\`c
int i = 0;
while (texte[i] != '\\0')
{
    /* traiter texte[i] */
    i++;
}
\`\`\``,
        },
        {
          texte: 'Le caractère de fin occupe une case, comme les autres.',
          qcm: {
            question: 'Combien de cases faut-il au minimum pour ranger le texte `"chat"` dans un tableau de `char` ?',
            choix: ['4', '5', '8'],
            bonne: 1,
            explication:
              'Il faut 4 cases pour les lettres et une cinquième pour le `\'\\0\'` final. Sans lui, `printf` et les autres fonctions ne sauraient pas où le texte s’arrête, et continueraient à lire la mémoire au-delà du tableau.',
          },
        },
        {
          texte: `Écrivez la fonction \`compter\`, qui renvoie le nombre d'apparitions du caractère \`c\` dans le texte :

\`\`\`c
int compter(char texte[], char c);
\`\`\`

Par exemple, \`compter("banane", 'a')\` renvoie \`2\`, et \`compter("Mississippi", 's')\` renvoie \`4\`. Parcourez le texte jusqu'au \`'\\0'\`.`,
          exigences: '`compter(texte, c)` renvoie le nombre de cases de `texte` égales à `c`, en s’arrêtant au `\'\\0\'`.',
          codeDepart: C`#include <stdio.h>

int compter(char texte[], char c)
{
    return 0;
}

int main(void)
{
    printf("%d\n", compter("banane", 'a'));
    printf("%d\n", compter("Mississippi", 's'));
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            definie('compter', 'int compter(char texte[], char c)'),
            tester(
              (
                [
                  ['banane', 'a', 2],
                  ['Mississippi', 's', 4],
                  ['Mississippi', 'M', 1],
                  ['abc', 'd', 0],
                  ['', 'x', 0],
                  ['aaa', 'a', 3],
                  ['un deux trois', ' ', 2],
                ] as [string, string, number][]
              ).map(([t, c, r]) => ({
                code: `char t[] = ${litteral(t)}; printf("%d\\n", compter(t, '${c}'));`,
                attendu: String(r),
                cas: `compter(${litteral(t)}, '${c}')`,
              })),
            ),
          ),
          indices: [
            'Reprenez la boucle `while (texte[i] != \'\\0\')` montrée plus haut, avec un compteur initialisé à 0.',
            'Dans la boucle, augmentez le compteur quand `texte[i] == c`, puis passez à la case suivante avec `i++`. Renvoyez le compteur après la boucle.',
          ],
          solution: C`int compter(char texte[], char c)
{
    int total = 0;
    int i = 0;

    while (texte[i] != '\0')
    {
        if (texte[i] == c)
            total++;
        i++;
    }
    return total;
}`,
        },
        {
          texte: `Passons à la saisie. Pour lire un mot au clavier, on utilise \`scanf\` avec \`%s\` :

\`\`\`c
char prenom[20];

scanf("%19s", prenom);
\`\`\`

Deux remarques :

- Il n'y a **pas de \`&\`** devant \`prenom\` : le nom d'un tableau désigne déjà l'endroit où ranger les caractères. Le chapitre 5 expliquera pourquoi.
- Le nombre \`19\` est une **largeur maximale** : \`scanf\` lira au plus 19 caractères, et gardera la vingtième case pour le \`'\\0'\`. Sans cette limite, un mot trop long déborderait du tableau et écraserait d'autres données.

\`%s\` s'arrête au premier espace : il lit un seul mot.

Écrivez un programme qui demande \`Votre prénom : \`, puis affiche :

\`\`\`texte
Bonjour, Lea !
Initiale : L
\`\`\``,
          exigences: 'Lire un mot avec `scanf` et une largeur maximale adaptée au tableau, puis afficher `Bonjour, … !` et `Initiale : …`.',
          codeDepart: C`#include <stdio.h>

int main(void)
{
    char prenom[20];

    printf("Votre prénom : ");
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            regle((ctx) => {
              const code = codeUtile(ctx.code, 'c');
              if (!/\bscanf\s*\(/.test(code)) return 'Lisez le prénom avec `scanf`.';
              const largeur = /\bscanf\s*\(\s*"%(\d*)s"/.exec(ctx.code);
              if (!largeur) return 'Lisez le prénom avec `scanf("%19s", prenom);`.';
              if (largeur[1] === '') return 'Indiquez une largeur maximale entre `%` et `s`, par exemple `%19s` pour un tableau de 20 cases : sinon, un prénom trop long déborderait du tableau.';
              const taille = /\bchar\s+\w+\s*\[\s*(\d+)\s*\]/.exec(code);
              if (taille && Number(largeur[1]) >= Number(taille[1])) {
                return `Avec un tableau de ${taille[1]} cases, la largeur doit être au plus ${Number(taille[1]) - 1} : il faut garder une case pour le \`'\\0'\`.`;
              }
              return null;
            }),
            scenarios([
              { entrees: ['Lea'], contient: ['Bonjour, Lea !', 'Initiale : L'] },
              { entrees: ['Maximilien'], contient: ['Bonjour, Maximilien !', 'Initiale : M'] },
              { entrees: ['Anne-Charlotte-Marie-Louise'], contient: ['Bonjour, Anne-Charlotte', 'Initiale : A'] },
            ]),
          ),
          indices: [
            'Après le `printf`, lisez le prénom : `scanf("%19s", prenom);` (sans `&`).',
            'L’initiale est la première case du tableau : `prenom[0]`, à afficher avec `%c`.',
          ],
          solution: C`#include <stdio.h>

int main(void)
{
    char prenom[20];

    printf("Votre prénom : ");
    scanf("%19s", prenom);
    printf("Bonjour, %s !\n", prenom);
    printf("Initiale : %c\n", prenom[0]);
    return 0;
}`,
        },
        {
          texte: `Pour lire une **ligne entière**, espaces compris, on utilise \`fgets\` :

\`\`\`c
char ligne[100];

fgets(ligne, 100, stdin);
\`\`\`

\`fgets\` reçoit le tableau, sa taille (elle lira au plus 99 caractères, pour garder la place du \`'\\0'\`), et \`stdin\`, l'entrée standard, c'est-à-dire le clavier.

Une particularité : \`fgets\` garde le retour à la ligne tapé à la fin (\`'\\n'\`). Si l'utilisateur tape \`Il pleut\`, le tableau contient \`"Il pleut\\n"\`. Pour le retirer, on cherche la fin du texte et on remplace le \`'\\n'\` par \`'\\0'\` :

\`\`\`c
int i = 0;
while (ligne[i] != '\\0' && ligne[i] != '\\n')
    i++;
ligne[i] = '\\0';
\`\`\`

Après cette boucle, \`i\` vaut aussi le nombre de caractères du texte.

Écrivez un programme qui demande \`Phrase : \`, lit une ligne, retire le \`'\\n'\`, puis affiche :

\`\`\`texte
Vous avez écrit : [Il fait beau]
Longueur : 12
\`\`\`

Les crochets permettent de vérifier que le retour à la ligne a bien disparu.`,
          exigences: 'Lire une ligne avec `fgets`, retirer le `\'\\n\'` final, afficher `Vous avez écrit : [ … ]` puis `Longueur : …`.',
          codeDepart: C`#include <stdio.h>

int main(void)
{
    char ligne[100];

    printf("Phrase : ");
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            codeUtilise(/\bfgets\s*\(/, 'Lisez la ligne avec `fgets`, qui accepte les espaces.'),
            scenarios([
              { entrees: ['Il fait beau'], contient: ['Vous avez écrit : [Il fait beau]', 'Longueur : 12'] },
              { entrees: ['C'], contient: ['Vous avez écrit : [C]', 'Longueur : 1'] },
              { entrees: ['  deux espaces avant'], contient: ['Vous avez écrit : [  deux espaces avant]', 'Longueur : 20'] },
            ]),
          ),
          indices: [
            'Après le `printf`, lisez avec `fgets(ligne, 100, stdin);`, puis recopiez la boucle qui cherche le `\'\\n\'`.',
            'Après la boucle, `ligne[i] = \'\\0\';` retire le retour à la ligne, et `i` contient la longueur.',
            'Affichage : `printf("Vous avez écrit : [%s]\\n", ligne);` puis `printf("Longueur : %d\\n", i);`.',
          ],
          solution: C`#include <stdio.h>

int main(void)
{
    char ligne[100];

    printf("Phrase : ");
    fgets(ligne, 100, stdin);
    int i = 0;
    while (ligne[i] != '\0' && ligne[i] != '\n')
        i++;
    ligne[i] = '\0';
    printf("Vous avez écrit : [%s]\n", ligne);
    printf("Longueur : %d\n", i);
    return 0;
}`,
        },
      ],
    },
    {
      id: 'c-chaines-outils',
      titre: 'Les outils de string.h et ctype.h',
      outil: 'editeur',
      etapes: [
        {
          texte: `La bibliothèque standard fournit des fonctions toutes prêtes pour les chaînes. Elles sont déclarées dans \`<string.h>\` :

\`\`\`c
#include <string.h>

char a[20] = "chat";
char b[20];

strlen(a);           /* 4 : nombre de caractères, sans compter le '\\0' */
strcpy(b, a);        /* copie a dans b : b contient maintenant "chat" */
strcmp(a, "chien");  /* compare deux chaînes */
\`\`\`

Quelques précisions :

- \`strcpy(destination, source)\` copie la source **dans** la destination, \`'\\0'\` compris. La destination doit être assez grande : \`strcpy\` ne le vérifie pas.
- \`strcmp(a, b)\` renvoie \`0\` si les deux chaînes sont identiques, un nombre négatif si \`a\` vient avant \`b\` dans l'ordre alphabétique (plus exactement, dans l'ordre des codes ASCII : les majuscules passent avant les minuscules), et un nombre positif sinon.
- On ne peut pas copier un tableau avec \`=\` : \`b = a;\` ne compile pas. Il faut \`strcpy\`.

\`strlen\` renvoie un nombre de type \`size_t\`, un entier positif ou nul. Pour l'afficher, utilisez \`%zu\`, ou rangez-le dans un \`int\`.`,
        },
        {
          texte: 'Pour comparer deux chaînes, il faut aussi passer par une fonction.',
          qcm: {
            question: 'Pourquoi `if (reponse == "oui")` ne permet-il pas de savoir si l’utilisateur a tapé `oui` ?',
            choix: [
              'Il faudrait écrire `if (reponse = "oui")`.',
              '`==` compare les emplacements en mémoire des deux tableaux, et non leur contenu : il faut écrire `strcmp(reponse, "oui") == 0`.',
              '`==` ne fonctionne qu’avec des chaînes en majuscules.',
            ],
            bonne: 1,
            explication:
              'Appliqué à deux tableaux, `==` compare les endroits où ils sont rangés. `reponse` et `"oui"` sont à deux endroits différents, donc le test est toujours faux, même si les lettres sont les mêmes. `strcmp` compare les caractères un par un ; Clang signale d’ailleurs ce genre de comparaison par un avertissement.',
          },
        },
        {
          texte: `Mettons \`strcmp\` en pratique avec un contrôle d'accès.

Écrivez un programme qui demande \`Mot de passe : \` et lit un mot (\`scanf\` avec une largeur maximale). Le mot de passe attendu est \`sesame\`.

- S'il est correct : le programme affiche \`Accès autorisé.\` et s'arrête.
- Sinon : il affiche \`Mot de passe incorrect.\` et redemande le mot de passe.
- Après **3** essais incorrects : il affiche \`Accès refusé.\` et s'arrête, sans demander de quatrième essai.`,
          exigences: 'Au plus 3 essais. `Accès autorisé.` dès que `sesame` est saisi ; `Mot de passe incorrect.` après chaque erreur ; `Accès refusé.` après la troisième erreur.',
          codeDepart: C`#include <stdio.h>
#include <string.h>

int main(void)
{
    char saisie[30];

    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            codeUtilise(/\bstrcmp\s*\(/, 'Comparez la saisie au mot de passe avec `strcmp`.'),
            scenarios([
              { entrees: ['sesame'], contient: ['Accès autorisé.'], evite: ['incorrect', 'refusé'] },
              { entrees: ['abc', 'sesame'], contient: ['Mot de passe incorrect.', 'Accès autorisé.'], evite: ['refusé'] },
              { entrees: ['Sesame', 'sesame2', 'sesame'], contient: ['Accès autorisé.'], evite: ['refusé'] },
              { entrees: ['a', 'b', 'c'], contient: ['Accès refusé.'], evite: ['autorisé'] },
            ]),
            regle(async (ctx) => {
              const r = await ctx.executer(ctx.code, ['a', 'b', 'c']);
              const n = compterDans(r.sortie, 'Mot de passe incorrect.');
              return n === 3 ? null : `Test avec trois mots de passe faux : \`Mot de passe incorrect.\` devrait s’afficher 3 fois, mais il s’affiche ${n} fois.`;
            }),
          ),
          indices: [
            'Utilisez un compteur d’essais et une boucle `while (essais < 3)`. À chaque tour : demandez, lisez avec `scanf("%29s", saisie);`, puis comparez.',
            'Si `strcmp(saisie, "sesame") == 0`, affichez `Accès autorisé.` et terminez avec `return 0;`. Sinon, affichez le message d’erreur et augmentez le compteur.',
            'Si la boucle se termine, c’est que les 3 essais ont échoué : affichez `Accès refusé.` après elle.',
          ],
          solution: C`#include <stdio.h>
#include <string.h>

int main(void)
{
    char saisie[30];

    for (int essais = 0; essais < 3; essais++)
    {
        printf("Mot de passe : ");
        scanf("%29s", saisie);
        if (strcmp(saisie, "sesame") == 0)
        {
            printf("Accès autorisé.\n");
            return 0;
        }
        printf("Mot de passe incorrect.\n");
    }
    printf("Accès refusé.\n");
    return 0;
}`,
          puzzle: false,
        },
        {
          texte: `Les fonctions déclarées dans \`<ctype.h>\` travaillent sur **un seul caractère** à la fois :

- \`isalpha(c)\` : vrai (non nul) si \`c\` est une lettre ;
- \`isdigit(c)\` : vrai si c'est un chiffre ;
- \`isspace(c)\` : vrai si c'est un espace, une tabulation ou un retour à la ligne ;
- \`toupper(c)\` et \`tolower(c)\` : renvoient le caractère en majuscule ou en minuscule (les autres caractères sont renvoyés tels quels).

\`\`\`c
#include <ctype.h>

char c = 'g';
if (isalpha(c))
    c = toupper(c);    /* c vaut maintenant 'G' */
\`\`\`

> Ces fonctions ne connaissent que les lettres sans accent. Dans un texte en UTF-8, un caractère comme \`é\` occupe en effet **deux** cases de type \`char\`, et aucune des deux n'est une lettre au sens de \`isalpha\`.

Écrivez la fonction \`majuscules\`, qui met en majuscules toutes les lettres d'une chaîne, directement dans le tableau reçu (les autres caractères ne changent pas) :

\`\`\`c
void majuscules(char texte[]);
\`\`\``,
          exigences: 'Après `majuscules(texte)`, toutes les lettres minuscules de `texte` sont devenues des majuscules.',
          codeDepart: C`#include <stdio.h>
#include <ctype.h>

void majuscules(char texte[])
{

}

int main(void)
{
    char phrase[] = "Il fait 21 degres.";

    majuscules(phrase);
    printf("%s\n", phrase);
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            definie('majuscules', 'void majuscules(char texte[])'),
            tester(
              ['Bonjour', "c'est 2024 !", '', 'DEJA EN MAJUSCULES', 'a', 'mot1 mot2\tfin'].map((t) => ({
                code: `char t[] = ${litteral(t)}; majuscules(t); printf("[%s]\\n", t);`,
                attendu: `[${t.toUpperCase()}]`,
                cas: `majuscules(${litteral(t)})`,
              })),
            ),
          ),
          indices: [
            'Parcourez la chaîne jusqu’au `\'\\0\'`, comme pour `compter`.',
            'Pour chaque case : `texte[i] = toupper(texte[i]);` (`toupper` laisse les caractères qui ne sont pas des lettres inchangés).',
          ],
          solution: C`void majuscules(char texte[])
{
    int i = 0;

    while (texte[i] != '\0')
    {
        texte[i] = toupper(texte[i]);
        i++;
    }
}`,
        },
      ],
    },
    {
      id: 'c-projet-statistiques-notes',
      titre: 'Projet : statistiques de notes',
      outil: 'editeur',
      etapes: [
        {
          texte: `Premier projet de ce chapitre : un programme qui lit des notes et en tire des statistiques. Voici une session :

\`\`\`texte
Nombre de notes (1 à 30) : 3
Note 1 : 12.5
Note 2 : 25
Note invalide, recommencez.
Note 2 : 8
Note 3 : 15
Moyenne : 11.83
Minimum : 8.00
Maximum : 15.00
Notes triées : 8.00 12.50 15.00
\`\`\`

Les notes sont des \`double\`, comprises entre 0 et 20. Elles sont rangées dans un tableau de 30 cases, dont seules les \`n\` premières sont utilisées.

Le programme est découpé en fonctions :

1. \`lire_notes\`, qui remplit le tableau en refusant les notes invalides ;
2. \`moyenne\`, \`minimum\` et \`maximum\` ;
3. \`trier\`, qui range les notes dans l'ordre croissant ;
4. enfin, \`main\` assemble le tout.`,
        },
        {
          texte: `Le \`main\` de l'éditeur lit déjà le nombre de notes (en redemandant tant qu'il n'est pas entre 1 et 30), puis affiche les notes enregistrées. Il vous reste à écrire \`lire_notes\` :

\`\`\`c
void lire_notes(double notes[], int n);
\`\`\`

Pour chaque note, de 1 à \`n\` : affichez \`Note 1 : \`, \`Note 2 : \`…, puis lisez un \`double\` avec \`scanf("%lf", &notes[i]);\`. Si la note n'est pas comprise entre 0 et 20, affichez \`Note invalide, recommencez.\` et redemandez **la même** note.

Comme vu à la page précédente, la fonction remplit directement le tableau de \`main\`.`,
          exigences: '`lire_notes` lit `n` notes dans le tableau, en redemandant chaque note tant qu’elle n’est pas entre 0 et 20 (avec le message `Note invalide, recommencez.`).',
          codeDepart: C`#include <stdio.h>

#define NOTES_MAX 30

void lire_notes(double notes[], int n)
{

}

int main(void)
{
    double notes[NOTES_MAX];
    int n;

    do
    {
        printf("Nombre de notes (1 à %d) : ", NOTES_MAX);
        scanf("%d", &n);
    } while (n < 1 || n > NOTES_MAX);
    lire_notes(notes, n);
    printf("Notes enregistrées :");
    for (int i = 0; i < n; i++)
        printf(" %.2f", notes[i]);
    printf("\n");
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            definie('lire_notes', 'void lire_notes(double notes[], int n)'),
            scenarios([
              { entrees: ['3', '12', '8.5', '15'], contient: ['Notes enregistrées : 12.00 8.50 15.00'], evite: ['invalide'] },
              {
                entrees: ['2', '25', '-1', '14', '20'],
                contient: [/Note invalide, recommencez\.[\s\S]*Note invalide, recommencez\./],
                message:
                  'Test quand on saisit « 2 » puis « 25 » puis « -1 » puis « 14 » puis « 20 » : les notes 25 et -1 ne sont pas comprises entre 0 et 20. Votre programme devrait afficher deux fois « Note invalide, recommencez. » et redemander la note à chaque fois.',
              },
              { entrees: ['2', '25', '-1', '14', '20'], contient: ['Notes enregistrées : 14.00 20.00'] },
              { entrees: ['1', '0'], contient: ['Notes enregistrées : 0.00'], evite: ['invalide'] },
              { entrees: ['0', '31', '2', '20.5', '19.5', '7'], contient: ['Notes enregistrées : 19.50 7.00'] },
            ]),
          ),
          indices: [
            'Une boucle `for` sur `i` de 0 à `n` (exclu) ; à l’intérieur, une boucle `do … while` qui demande la note tant qu’elle est invalide.',
            'Dans le `do` : `printf("Note %d : ", i + 1);` puis `scanf("%lf", &notes[i]);`, et, si la note n’est pas comprise entre 0 et 20, le message d’erreur.',
            'La boucle `do … while` se répète tant que la note n’est pas comprise entre 0 et 20 : c’est la même condition que pour le message d’erreur.',
          ],
          solution: C`void lire_notes(double notes[], int n)
{
    for (int i = 0; i < n; i++)
    {
        do
        {
            printf("Note %d : ", i + 1);
            scanf("%lf", &notes[i]);
            if (notes[i] < 0 || notes[i] > 20)
                printf("Note invalide, recommencez.\n");
        } while (notes[i] < 0 || notes[i] > 20);
    }
}`,
        },
        {
          texte: `Écrivez maintenant les trois fonctions de calcul. Elles reçoivent le tableau et le nombre de notes \`n\` (toujours au moins 1) :

\`\`\`c
double moyenne(double notes[], int n);
double minimum(double notes[], int n);
double maximum(double notes[], int n);
\`\`\`

Pour \`minimum\` et \`maximum\`, partez de la première note, puis comparez-la à chacune des suivantes.`,
          exigences: '`moyenne`, `minimum` et `maximum` renvoient la moyenne, la plus petite et la plus grande des `n` premières notes.',
          verifier: toutes(
            sansErreur(),
            definie('moyenne', 'double moyenne(double notes[], int n)'),
            definie('minimum', 'double minimum(double notes[], int n)'),
            definie('maximum', 'double maximum(double notes[], int n)'),
            tester(
              (
                [
                  [[12.5, 8, 15], 3],
                  [[14], 1],
                  [[3, 19.5, 11, 0, 7], 5],
                  [[20, 20, 20], 3],
                  [[9, 4, 18, 25], 3],
                ] as [number[], number][]
              ).flatMap(([t, n]) => {
                const u = t.slice(0, n);
                const tableau = `double t[] = {${t.join(', ')}};`;
                const decrire = (f: string) => `${f}({${t.join(', ')}}, ${n})`;
                return [
                  { code: `${tableau} printf("%.2f\\n", moyenne(t, ${n}));`, attendu: (u.reduce((a, b) => a + b, 0) / n).toFixed(2), cas: decrire('moyenne') },
                  { code: `${tableau} printf("%.2f\\n", minimum(t, ${n}));`, attendu: Math.min(...u).toFixed(2), cas: decrire('minimum') },
                  { code: `${tableau} printf("%.2f\\n", maximum(t, ${n}));`, attendu: Math.max(...u).toFixed(2), cas: decrire('maximum') },
                ];
              }),
            ),
          ),
          indices: [
            '`moyenne` : additionnez les `n` notes dans un `double`, puis divisez par `n`.',
            '`minimum` : partez de `double min = notes[0];`, puis parcourez les notes suivantes en remplaçant `min` dès qu’une note est plus petite. `maximum` est symétrique.',
          ],
          solution: C`double moyenne(double notes[], int n)
{
    double total = 0;

    for (int i = 0; i < n; i++)
        total = total + notes[i];
    return total / n;
}

double minimum(double notes[], int n)
{
    double min = notes[0];

    for (int i = 1; i < n; i++)
        if (notes[i] < min)
            min = notes[i];
    return min;
}

double maximum(double notes[], int n)
{
    double max = notes[0];

    for (int i = 1; i < n; i++)
        if (notes[i] > max)
            max = notes[i];
    return max;
}`,
          puzzle: false,
        },
        {
          texte: `Pour afficher les notes dans l'ordre, il faut les **trier**. Voici le **tri par sélection**, l'une des méthodes les plus simples :

1. Cherchez la plus petite valeur du tableau, et échangez-la avec la case 0.
2. Cherchez la plus petite valeur parmi les cases 1 et suivantes, et échangez-la avec la case 1.
3. Continuez ainsi : à l'étape \`i\`, la plus petite valeur des cases \`i\` et suivantes vient se placer en case \`i\`.

\`\`\`texte
départ          : 12.5   8    15   10
après l'étape 0 :  8    12.5  15   10     (8 échangé avec 12.5)
après l'étape 1 :  8    10    15   12.5   (10 échangé avec 12.5)
après l'étape 2 :  8    10    12.5 15     (12.5 échangé avec 15)
\`\`\`

Pour échanger deux cases, on passe par une variable temporaire, sinon l'une des valeurs serait perdue :

\`\`\`c
double tmp = notes[i];
notes[i] = notes[j];
notes[j] = tmp;
\`\`\`

Écrivez la fonction \`trier\`, qui range les \`n\` premières notes dans l'ordre croissant :

\`\`\`c
void trier(double notes[], int n);
\`\`\``,
          exigences: 'Après `trier(notes, n)`, les `n` premières cases sont rangées dans l’ordre croissant.',
          verifier: toutes(
            sansErreur(),
            definie('trier', 'void trier(double notes[], int n)'),
            tester(
              (
                [
                  [12.5, 8, 15, 10],
                  [1, 2, 3],
                  [20, 15, 10, 5, 0],
                  [7],
                  [11, 4, 11, 4, 9],
                  [0, 20, 0.5, 19.5, 10, 10.25],
                ] as number[][]
              ).map((t) => ({
                code: `double t[] = {${t.join(', ')}}; trier(t, ${t.length}); ldc_afficher(t, ${t.length});`,
                attendu: [...t].sort((a, b) => a - b).map((x) => x.toFixed(2)).join(' '),
                cas: `trier({${t.join(', ')}}, ${t.length}) (on affiche ensuite le tableau)`,
              })),
              AFFICHER_DOUBLE,
            ),
          ),
          indices: [
            'Une boucle extérieure sur `i` de 0 à `n - 1` ; à chaque tour, cherchez l’indice `imin` de la plus petite valeur parmi les cases `i` à `n - 1` (comme `indice_minimum`, mais en partant de `i`).',
            'Avant la boucle intérieure, `int imin = i;`. La boucle intérieure parcourt `j` de `i + 1` à `n` (exclu), et range `j` dans `imin` quand `notes[j]` est plus petite que `notes[imin]`.',
            'Après la boucle intérieure, échangez `notes[i]` et `notes[imin]` avec une variable `tmp`.',
          ],
          solution: C`void trier(double notes[], int n)
{
    for (int i = 0; i < n - 1; i++)
    {
        int imin = i;
        for (int j = i + 1; j < n; j++)
            if (notes[j] < notes[imin])
                imin = j;
        double tmp = notes[i];
        notes[i] = notes[imin];
        notes[imin] = tmp;
    }
}`,
        },
        {
          texte: `Toutes les pièces sont prêtes. Modifiez la fin de \`main\` : à la place de la ligne \`Notes enregistrées\`, affichez, avec deux chiffres après la virgule :

\`\`\`texte
Moyenne : 11.83
Minimum : 8.00
Maximum : 15.00
Notes triées : 8.00 12.50 15.00
\`\`\`

Appelez vos fonctions \`moyenne\`, \`minimum\` et \`maximum\`, puis \`trier\` avant d'afficher la liste triée. Exécutez votre programme pour l'essayer avec vos propres notes.`,
          exigences: 'Afficher `Moyenne`, `Minimum`, `Maximum` (avec `%.2f`) et `Notes triées :` suivi des notes dans l’ordre croissant.',
          verifier: toutes(
            sansErreur(),
            codeUtilise(/\btrier\s*\(\s*\w+/, 'Dans `main`, appelez `trier` avant d’afficher la liste triée.'),
            scenarios([
              {
                entrees: ['3', '12.5', '25', '8', '15'],
                contient: ['Moyenne : 11.83', 'Minimum : 8.00', 'Maximum : 15.00', 'Notes triées : 8.00 12.50 15.00'],
              },
              {
                entrees: ['5', '10', '20', '0', '14.5', '7'],
                contient: ['Moyenne : 10.30', 'Minimum : 0.00', 'Maximum : 20.00', 'Notes triées : 0.00 7.00 10.00 14.50 20.00'],
              },
              { entrees: ['1', '13'], contient: ['Moyenne : 13.00', 'Minimum : 13.00', 'Maximum : 13.00', 'Notes triées : 13.00'] },
            ]),
          ),
          indices: [
            'Après `lire_notes(notes, n);` : `printf("Moyenne : %.2f\\n", moyenne(notes, n));`, et de même pour le minimum et le maximum.',
            'Puis `trier(notes, n);`, `printf("Notes triées :");`, la boucle qui affiche chaque note avec `" %.2f"`, et enfin `printf("\\n");`.',
          ],
          solution: C`int main(void)
{
    double notes[NOTES_MAX];
    int n;

    do
    {
        printf("Nombre de notes (1 à %d) : ", NOTES_MAX);
        scanf("%d", &n);
    } while (n < 1 || n > NOTES_MAX);
    lire_notes(notes, n);
    printf("Moyenne : %.2f\n", moyenne(notes, n));
    printf("Minimum : %.2f\n", minimum(notes, n));
    printf("Maximum : %.2f\n", maximum(notes, n));
    trier(notes, n);
    printf("Notes triées :");
    for (int i = 0; i < n; i++)
        printf(" %.2f", notes[i]);
    printf("\n");
    return 0;
}`,
          puzzle: false,
        },
      ],
    },
    {
      id: 'c-projet-analyse-texte',
      titre: 'Projet : analyser un texte',
      outil: 'editeur',
      etapes: [
        {
          texte: `Dernier projet du chapitre : un analyseur de texte. L'utilisateur tape une phrase, et le programme affiche quelques mesures :

\`\`\`texte
Votre texte : Esope reste ici et se repose
Longueur : 28
Voyelles : 12
Mots : 6
Palindrome : oui
\`\`\`

Un **palindrome** se lit de la même façon dans les deux sens, si l'on ignore les espaces, la ponctuation et les majuscules : \`kayak\`, ou la phrase ci-dessus.

La lecture de la ligne est déjà écrite dans la fonction \`lire_ligne\`, qui reprend la méthode de la page sur les chaînes (\`fgets\`, puis retrait du \`'\\n'\`). Vous allez écrire trois fonctions d'analyse, puis le \`main\` :

1. \`compter_voyelles\` ;
2. \`compter_mots\` ;
3. \`est_palindrome\`.`,
        },
        {
          texte: `Écrivez la fonction \`compter_voyelles\`, qui renvoie le nombre de voyelles du texte. Les voyelles sont \`a\`, \`e\`, \`i\`, \`o\`, \`u\` et \`y\`, en minuscule **ou en majuscule**.

\`\`\`c
int compter_voyelles(char texte[]);
\`\`\`

Pour ne pas tester chaque lettre deux fois, convertissez d'abord le caractère en minuscule avec \`tolower\`.`,
          exigences: '`compter_voyelles(texte)` renvoie le nombre de caractères parmi a, e, i, o, u, y (minuscules ou majuscules).',
          codeDepart: C`#include <stdio.h>
#include <ctype.h>
#include <string.h>

${LIRE_LIGNE}

int compter_voyelles(char texte[])
{
    return 0;
}

int main(void)
{
    char texte[200];

    printf("Votre texte : ");
    lire_ligne(texte, 200);
    printf("Voyelles : %d\n", compter_voyelles(texte));
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            definie('compter_voyelles', 'int compter_voyelles(char texte[])'),
            tester(
              (
                [
                  ['Bonjour', 3],
                  ['AEIOUY aeiouy', 12],
                  ['rythme', 2],
                  ['', 0],
                  ['C17 !', 0],
                  ['Esope reste ici et se repose', 12],
                ] as [string, number][]
              ).map(([t, r]) => ({
                code: `char t[] = ${litteral(t)}; printf("%d\\n", compter_voyelles(t));`,
                attendu: String(r),
                cas: `compter_voyelles(${litteral(t)})`,
              })),
            ),
          ),
          indices: [
            'Parcourez le texte jusqu’au `\'\\0\'`. Pour chaque case, rangez `tolower(texte[i])` dans une variable `char c`.',
            'Comptez la case si `c == \'a\' || c == \'e\' || c == \'i\' || c == \'o\' || c == \'u\' || c == \'y\'`.',
          ],
          solution: C`int compter_voyelles(char texte[])
{
    int total = 0;

    for (int i = 0; texte[i] != '\0'; i++)
    {
        char c = tolower(texte[i]);
        if (c == 'a' || c == 'e' || c == 'i' || c == 'o' || c == 'u' || c == 'y')
            total++;
    }
    return total;
}`,
        },
        {
          texte: `Compter les mots est plus délicat : ils peuvent être séparés par plusieurs espaces, et le texte peut commencer ou finir par des espaces.

L'idée : un mot commence chaque fois qu'on trouve un caractère qui n'est pas un espace **juste après** un espace (ou au tout début du texte). On parcourt donc le texte en retenant, dans une variable, si l'on se trouve actuellement dans un mot (ci-dessous, \`·\` représente un espace) :

\`\`\`texte
texte    : · · l e · · c h a t ·
dans_mot : 0 0 1 1 0 0 1 1 1 1 0
               ^       ^          deux débuts de mot : 2 mots
\`\`\`

Écrivez la fonction \`compter_mots\` (utilisez \`isspace\` pour reconnaître les espaces) :

\`\`\`c
int compter_mots(char texte[]);
\`\`\``,
          exigences: '`compter_mots(texte)` renvoie le nombre de mots, même avec plusieurs espaces entre eux ou au début et à la fin.',
          verifier: toutes(
            sansErreur(),
            definie('compter_mots', 'int compter_mots(char texte[])'),
            tester(
              (
                [
                  ['Le C est un langage', 5],
                  ['  deux   espaces  ', 2],
                  ['', 0],
                  ['un', 1],
                  ['   ', 0],
                  ['a b c', 3],
                  ['fin. ', 1],
                ] as [string, number][]
              ).map(([t, r]) => ({
                code: `char t[] = ${litteral(t)}; printf("%d\\n", compter_mots(t));`,
                attendu: String(r),
                cas: `compter_mots(${litteral(t)})`,
              })),
            ),
          ),
          indices: [
            'Deux variables : `int mots = 0;` et `int dans_mot = 0;`.',
            'Pour chaque caractère : si c’est un espace, `dans_mot = 0;`. Sinon, si `dans_mot` vaut 0, un mot commence : `mots++;` et `dans_mot = 1;`.',
          ],
          solution: C`int compter_mots(char texte[])
{
    int mots = 0;
    int dans_mot = 0;

    for (int i = 0; texte[i] != '\0'; i++)
    {
        if (isspace(texte[i]))
            dans_mot = 0;
        else if (!dans_mot)
        {
            mots++;
            dans_mot = 1;
        }
    }
    return mots;
}`,
          puzzle: false,
        },
        {
          texte: `Pour tester un palindrome, on utilise deux indices : \`i\` part du début du texte, \`j\` de la fin (\`strlen(texte) - 1\`). Tant que \`i < j\` :

- si \`texte[i]\` n'est pas une lettre, on l'ignore : \`i\` avance ;
- sinon, si \`texte[j]\` n'est pas une lettre, \`j\` recule ;
- sinon, on compare les deux lettres en minuscule : si elles diffèrent, ce n'est pas un palindrome ; sinon, \`i\` avance et \`j\` recule.

Si les deux indices se rejoignent sans différence, c'est un palindrome.

Écrivez la fonction \`est_palindrome\`, qui renvoie \`1\` si le texte est un palindrome (en ne tenant compte que des lettres, sans distinguer majuscules et minuscules), et \`0\` sinon. Un texte vide est considéré comme un palindrome.

\`\`\`c
int est_palindrome(char texte[]);
\`\`\``,
          exigences: '`est_palindrome(texte)` renvoie 1 si les lettres du texte, lues sans tenir compte des majuscules, forment un palindrome, et 0 sinon.',
          verifier: toutes(
            sansErreur(),
            definie('est_palindrome', 'int est_palindrome(char texte[])'),
            tester(
              (
                [
                  ['kayak', 1],
                  ['Kayak', 1],
                  ['Bonjour', 0],
                  ['Esope reste ici et se repose', 1],
                  ['Engage le jeu, que je le gagne !', 1],
                  ['', 1],
                  ['A', 1],
                  ['ab', 0],
                  ['abca', 0],
                  ['Ressasser', 1],
                ] as [string, number][]
              ).map(([t, r]) => ({
                code: `char t[] = ${litteral(t)}; printf("%d\\n", est_palindrome(t));`,
                attendu: String(r),
                cas: `est_palindrome(${litteral(t)})`,
              })),
            ),
          ),
          indices: [
            'Déclarez `int i = 0;` et `int j = strlen(texte) - 1;`, puis une boucle `while (i < j)`.',
            'Dans la boucle, traduisez les trois cas décrits plus haut par une suite `if / else if / else` : `isalpha` reconnaît une lettre, et `tolower` permet de comparer sans tenir compte des majuscules. Dès que deux lettres diffèrent, `return 0;`.',
            'Après la boucle, `return 1;`.',
          ],
          solution: C`int est_palindrome(char texte[])
{
    int i = 0;
    int j = strlen(texte) - 1;

    while (i < j)
    {
        if (!isalpha(texte[i]))
            i++;
        else if (!isalpha(texte[j]))
            j--;
        else if (tolower(texte[i]) != tolower(texte[j]))
            return 0;
        else
        {
            i++;
            j--;
        }
    }
    return 1;
}`,
          puzzle: false,
        },
        {
          texte: `Il ne reste qu'à assembler le programme. Complétez \`main\` pour qu'il affiche, après la lecture du texte :

\`\`\`texte
Longueur : 28
Voyelles : 12
Mots : 6
Palindrome : oui
\`\`\`

La longueur est le nombre de caractères du texte (\`strlen\`). La dernière ligne affiche \`oui\` ou \`non\` selon la valeur renvoyée par \`est_palindrome\`.`,
          exigences: 'Afficher `Longueur`, `Voyelles`, `Mots` et `Palindrome : oui` ou `Palindrome : non`, dans cet ordre.',
          verifier: toutes(
            sansErreur(),
            codeUtilise(/\bcompter_mots\s*\(\s*\w+/, 'Dans `main`, appelez `compter_mots`.'),
            codeUtilise(/\best_palindrome\s*\(\s*\w+/, 'Dans `main`, appelez `est_palindrome`.'),
            scenarios([
              {
                entrees: ['Esope reste ici et se repose'],
                contient: [/Longueur : 28\s+Voyelles : 12\s+Mots : 6\s+Palindrome : oui/],
                message: 'Test avec « Esope reste ici et se repose » : on attend les quatre lignes `Longueur : 28`, `Voyelles : 12`, `Mots : 6` et `Palindrome : oui`, dans cet ordre.',
              },
              { entrees: ['Le C est un langage compile'], contient: ['Longueur : 27', 'Voyelles : 9', 'Mots : 6', 'Palindrome : non'] },
              { entrees: ['  Radar  '], contient: ['Longueur : 9', 'Voyelles : 2', 'Mots : 1', 'Palindrome : oui'] },
            ]),
          ),
          indices: [
            '`printf("Longueur : %zu\\n", strlen(texte));` puis, de la même façon, les voyelles et les mots.',
            'Pour la dernière ligne : `if (est_palindrome(texte))` affichez `Palindrome : oui`, sinon `Palindrome : non`.',
          ],
          solution: C`int main(void)
{
    char texte[200];

    printf("Votre texte : ");
    lire_ligne(texte, 200);
    printf("Longueur : %zu\n", strlen(texte));
    printf("Voyelles : %d\n", compter_voyelles(texte));
    printf("Mots : %d\n", compter_mots(texte));
    if (est_palindrome(texte))
        printf("Palindrome : oui\n");
    else
        printf("Palindrome : non\n");
    return 0;
}`,
        },
      ],
    },
  ],
};

export const chapitresConstruire0304: Chapitre[] = [chapitreFonctions, chapitreTableaux];

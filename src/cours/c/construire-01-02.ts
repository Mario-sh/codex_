import type { Chapitre, ContexteVerification, Verificateur } from '../types';
import { codeUtile, codeUtilise, decrireDifference, lignes, normaliser, premiereErreurCompilation, regle, sansErreur, sortieEgale, toutes } from '../verifs';

/**
 * Comprendre et construire, chapitres 1 et 2.
 * Chapitre 1 : premiers programmes (printf, types, scanf, calculs), jusqu'au convertisseur d'unités.
 * Chapitre 2 : décider et répéter (if, switch, boucles), jusqu'au jeu du nombre mystère.
 *
 * Les exercices sont vérifiés par leur comportement : le programme de l'élève est relancé
 * avec d'autres saisies (ou d'autres valeurs de départ), si bien que tout programme correct
 * est accepté, et qu'une réponse écrite en dur ou décalée d'une unité est refusée.
 */

/** Code C écrit tel quel : `\n` reste une séquence d'échappement du C. */
const C = String.raw;

// ——— Outils de vérification propres à ces chapitres ———

function citerSaisies(entrees: string[]): string {
  return entrees.map((e) => `« ${e} »`).join(' puis ');
}

/** Début de message qui rappelle les saisies utilisées pour le test. */
function quand(entrees: string[]): string {
  if (entrees.length === 0) return 'Quand on lance votre programme';
  return `Avec ${entrees.length > 1 ? 'les saisies' : 'la saisie'} ${citerSaisies(entrees)}`;
}

/** Une ligne affichée, citée dans un message. Les espaces du début, invisibles à l'écran, sont comptés. */
function citer(ligne: string | undefined): string {
  if (ligne === undefined) return '(rien)';
  if (ligne.trim() === '') return '(une ligne vide)';
  const espaces = /^ */.exec(ligne)![0].length;
  return `\`${ligne}\`${espaces ? ` (${espaces} espace${espaces > 1 ? 's' : ''} au début)` : ''}`;
}

function citerListe(liste: string[]): string {
  return liste.length ? liste.map(citer).join(', ') : '(rien)';
}

/** Relance le programme avec des saisies ; renvoie les lignes affichées, ou un message d'échec. */
async function lancer(ctx: ContexteVerification, entrees: string[]): Promise<string[] | string> {
  const r = await ctx.executer(ctx.code, entrees);
  const q = quand(entrees);
  if (r.tropLong) return `${q}, votre programme ne s'arrête pas. Y aurait-il une boucle infinie ?`;
  if (r.saisiesEpuisees) {
    const prevu = entrees.length === 1 ? 'une seule saisie' : `${entrees.length} saisies`;
    return `${q}, votre programme demande encore une saisie, alors qu'il devrait s'arrêter après ${prevu}.`;
  }
  if (r.issue.statut === 'erreur-compilation') {
    return `Votre programme ne compile pas. Lisez la première erreur : « ${premiereErreurCompilation(r.erreur)} »`;
  }
  if (r.issue.statut === 'erreur') {
    return `${q}, votre programme s'arrête sur une erreur${r.issue.message ? ` : ${r.issue.message}` : '.'}`;
  }
  return lignes(r.sortie);
}

/** Conseils pour des erreurs prévisibles : si le motif est trouvé dans l'affichage, le conseil complète le message. */
type Conseils = [RegExp, string][];

function conseil(obtenu: string[], conseils: Conseils | undefined): string {
  const texte = obtenu.join('\n');
  const trouve = conseils?.find(([motif]) => motif.test(texte));
  return trouve ? ` ${trouve[1]}` : '';
}

interface Essai {
  entrees: string[];
  /** Les dernières lignes que le programme doit afficher. */
  fin: string[];
  /**
   * Rien d'autre ne doit être affiché après la dernière saisie : la ligne qui précède `fin`
   * doit être celle où la saisie a été tapée.
   */
  seul?: boolean;
}

/** Lance le programme sur chaque essai et compare la fin de l'affichage à celle attendue. */
function essais(liste: Essai[], conseils?: Conseils): Verificateur {
  return regle(async (ctx) => {
    for (const e of liste) {
      const r = await lancer(ctx, e.entrees);
      if (typeof r === 'string') return r;
      const q = quand(e.entrees);
      if (r.length === 0) return `${q}, votre programme n'affiche rien.`;
      const n = e.fin.length;
      const obtenu = r.slice(Math.max(0, r.length - n));
      if (obtenu.length !== n || obtenu.some((l, i) => l !== e.fin[i])) {
        if (n === 1) {
          return `${q}, la dernière ligne affichée devrait être ${citer(e.fin[0])}, mais votre programme affiche ${citer(r[r.length - 1])}.${conseil(r, conseils)}`;
        }
        if (n <= 4) {
          return `${q}, votre programme devrait terminer par ces ${n} lignes : ${citerListe(e.fin)}. Il termine par : ${citerListe(obtenu)}.${conseil(r, conseils)}`;
        }
        if (r[r.length - 1] !== e.fin[n - 1]) {
          return `${q}, la dernière ligne affichée devrait être ${citer(e.fin[n - 1])}, mais votre programme affiche ${citer(r[r.length - 1])}.${conseil(r, conseils)}`;
        }
        // Lignes alignées sur la fin : la première différence en partant du haut du bloc attendu.
        const i = e.fin.findIndex((l, j) => l !== r[r.length - n + j]);
        const ici = r[r.length - n + i];
        return `${q}, votre programme devrait afficher ${n} lignes, de ${citer(e.fin[0])} à ${citer(e.fin[n - 1])}. ${
          ici === undefined ? "Il n'affiche pas assez de lignes." : `À la place de ${citer(e.fin[i])}, il affiche ${citer(ici)}.`
        }${conseil(r, conseils)}`;
      }
      if (e.seul && e.entrees.length > 0) {
        const avant = r[r.length - n - 1];
        const saisie = e.entrees[e.entrees.length - 1].trim();
        if (avant !== undefined && !avant.endsWith(saisie)) {
          return `${q}, votre programme affiche ${citer(avant)} en trop, juste avant ${citer(e.fin[0])}. Après la saisie, il doit afficher exactement ${n === 1 ? 'cette ligne' : `ces ${n} lignes`}, sans rien d'autre.${conseil(r, conseils)}`;
        }
      }
    }
    return null;
  });
}

interface Partie {
  entrees: string[];
  /** Les messages attendus, dans l'ordre. */
  messages: string[];
}

/**
 * Pour les programmes qui dialoguent : ne garde que les lignes qui correspondent à `motif`
 * (les messages du programme, sans les questions) et les compare à la liste attendue.
 */
function deroulement(motif: RegExp, liste: Partie[], conseils?: Conseils): Verificateur {
  return regle(async (ctx) => {
    for (const p of liste) {
      const r = await lancer(ctx, p.entrees);
      if (typeof r === 'string') return r;
      const obtenu = r.filter((l) => motif.test(l)).map((l) => l.trim());
      if (obtenu.length !== p.messages.length || obtenu.some((l, i) => l !== p.messages[i])) {
        return `${quand(p.entrees)}, votre programme devrait afficher ces messages, dans l'ordre : ${citerListe(p.messages)}. Il affiche : ${obtenu.length ? citerListe(obtenu) : 'aucun de ces messages'}.${conseil(r, conseils)}`;
      }
    }
    return null;
  });
}

function echapper(texte: string): string {
  return texte.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Motif qui retrouve une ligne de code, quels que soient les espaces autour des symboles. */
function motifLigne(ligne: string): RegExp {
  const morceaux = ligne.match(/\w+|[^\s\w]/g) ?? [];
  return new RegExp(`\\b${morceaux.map(echapper).join('\\s*')}`);
}

interface Variante {
  /** Lignes du code de départ à remplacer : [ligne d'origine, nouvelle ligne]. */
  remplacer: [string, string][];
  attendu: string;
}

/**
 * Programmes sans saisie : change les valeurs de départ des variables et relance le programme.
 * L'affichage doit suivre, ce qui prouve que printf utilise bien les variables.
 */
function variantes(liste: Variante[]): Verificateur {
  return regle(async (ctx) => {
    for (const v of liste) {
      let code = ctx.code;
      for (const [avant, apres] of v.remplacer) {
        const motif = motifLigne(avant);
        if (!motif.test(code)) {
          return `Gardez la ligne \`${avant}\` telle qu'elle est : la vérification change cette valeur pour tester votre programme.`;
        }
        code = code.replace(motif, apres);
      }
      const r = await ctx.executer(code, []);
      if (r.issue.statut !== 'termine') return `Votre programme ne fonctionne plus quand on change les valeurs de départ.`;
      if (normaliser(r.sortie) !== normaliser(v.attendu)) {
        const changement = v.remplacer.map(([, apres]) => `\`${apres}\``).join(', ');
        return `Avec d'autres valeurs de départ (${changement}), votre programme devrait s'adapter. ${decrireDifference(r.sortie, v.attendu)} Dans \`printf\`, utilisez les variables plutôt que d'écrire leurs valeurs.`;
      }
    }
    return null;
  });
}

/** Nombre d'appels à une fonction, hors commentaires et chaînes. */
function appels(code: string, nom: string): number {
  return (codeUtile(code, 'c').match(new RegExp(`\\b${nom}\\s*\\(`, 'g')) ?? []).length;
}

// ——— Résultats attendus, calculés une fois pour toutes ———

function compteARebours(n: number): string[] {
  const l: string[] = [];
  for (let i = n; i >= 1; i--) l.push(String(i));
  return [...l, 'Décollage !'];
}

function table(n: number): string[] {
  return Array.from({ length: 10 }, (_, i) => `${n} x ${i + 1} = ${n * (i + 1)}`);
}

function rectangle(largeur: number, hauteur: number): string[] {
  return Array.from({ length: hauteur }, () => '#'.repeat(largeur));
}

function triangle(n: number): string[] {
  return Array.from({ length: n }, (_, i) => '*'.repeat(i + 1));
}

function pyramide(n: number): string[] {
  return Array.from({ length: n }, (_, i) => ' '.repeat(n - i - 1) + '*'.repeat(2 * i + 1));
}

const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];

const PLUS_GRAND = 'Le nombre mystère est plus grand.';
const PLUS_PETIT = 'Le nombre mystère est plus petit.';

/** Les messages du jeu pour un nombre secret et une suite de propositions (null : pas de limite d'essais). */
function partie(secret: number, propositions: number[], max: number | null): string[] {
  const messages: string[] = [];
  for (const [i, p] of propositions.entries()) {
    if (p === secret) return [...messages, 'Trouvé !', `Nombre d'essais : ${i + 1}`];
    messages.push(p < secret ? PLUS_GRAND : PLUS_PETIT);
    if (max !== null && i + 1 === max) return [...messages, `Perdu ! Le nombre mystère était ${secret}.`];
  }
  return messages;
}

function testPartie(secret: number, propositions: number[], max: number | null): Partie {
  return { entrees: [secret, ...propositions].map(String), messages: partie(secret, propositions, max) };
}

const MESSAGES_JEU = /plus grand|plus petit|Trouvé|Nombre d'essais|Perdu/;

// ——— Codes de départ ———

/** Un programme qui lit un entier `nom` après avoir posé une question. */
function lireEntier(nom: string, question: string): string {
  return C`#include <stdio.h>

int main(void)
{
    int ${nom};

    printf("${question}");
    scanf("%d", &${nom});

    return 0;
}
`;
}

// ——— Chapitre 1 : premiers programmes ———

const chapitrePremiersProgrammes: Chapitre = {
  titre: 'Premiers programmes',
  pages: [
    {
      id: 'c-premier-programme',
      titre: 'Un premier programme',
      outil: 'editeur',
      etapes: [
        {
          texte: `Un programme C est d'abord un simple fichier texte, qu'on appelle le **code source**. Voici le plus petit programme qui affiche quelque chose :

\`\`\`c
#include <stdio.h>

int main(void)
{
    printf("Bonjour !\\n");
    return 0;
}
\`\`\`

Lisons-le ligne par ligne :

- \`#include <stdio.h>\` donne accès aux outils d'entrée et de sortie (*standard input/output*), dont \`printf\`.
- \`int main(void)\` annonce la fonction \`main\`. Tout programme C commence par elle : les instructions placées entre ses accolades \`{\` et \`}\` sont exécutées dans l'ordre.
- \`printf("Bonjour !\\n");\` affiche le texte placé entre guillemets. \`\\n\` représente un **retour à la ligne**.
- Chaque instruction se termine par un point-virgule \`;\`.
- \`return 0;\` termine \`main\` ; la valeur 0 signale que tout s'est bien passé.

Cliquez sur **Exécuter** pour lancer ce programme. Ajoutez ensuite une seconde instruction \`printf\`, pour qu'il affiche sur la ligne suivante : \`Je découvre le C.\``,
          exigences: 'Afficher exactement deux lignes : `Bonjour !` puis `Je découvre le C.`',
          codeDepart: C`#include <stdio.h>

int main(void)
{
    printf("Bonjour !\n");
    return 0;
}
`,
          verifier: toutes(sansErreur(), sortieEgale('Bonjour !\nJe découvre le C.')),
          indices: [
            'Recopiez la ligne du `printf` juste en dessous d’elle, puis changez le texte entre guillemets.',
            'Le second texte se termine lui aussi par `\\n`, et l’instruction par un point-virgule.',
          ],
          solution: C`#include <stdio.h>

int main(void)
{
    printf("Bonjour !\n");
    printf("Je découvre le C.\n");
    return 0;
}`,
        },
        {
          texte: `Bravo ! Que s'est-il passé quand vous avez cliqué sur **Exécuter** ?

Le processeur d'un ordinateur ne comprend pas le texte du C. Il n'exécute que des **instructions machine** : des opérations très simples, codées par des nombres (« additionner ces deux valeurs », « copier cette case de la mémoire »…). Le code source doit donc d'abord être **traduit**. C'est le rôle du **compilateur** :

1. vous écrivez le code source (ici, le fichier \`main.c\`) ;
2. le compilateur (ici, Clang) le vérifie entièrement, puis le traduit en un programme en langage machine ;
3. ce programme est lancé : c'est lui qui affiche \`Bonjour !\`.

Sur ce site, le programme produit est du WebAssembly, un langage machine que votre navigateur sait exécuter. Sur un ordinateur, on obtiendrait un fichier exécutable, qu'on pourrait relancer autant de fois qu'on le souhaite sans recompiler.`,
          qcm: {
            question: 'Votre code contient une erreur à la ligne 6. Que se passe-t-il quand vous cliquez sur **Exécuter** ?',
            choix: [
              'Le programme exécute les lignes 1 à 5, puis s’arrête à la ligne 6',
              'Le compilateur ne produit aucun programme : rien n’est exécuté',
              'Le compilateur corrige l’erreur, puis lance le programme',
            ],
            bonne: 1,
            explication:
              'Le compilateur doit comprendre **tout** le code source avant de le traduire. S’il trouve une erreur, il n’y a pas de programme à lancer : il affiche seulement ses messages d’erreur. Même les lignes correctes ne sont pas exécutées.',
          },
        },
        {
          texte: `Savoir lire les messages du compilateur est essentiel. Un message ressemble à ceci :

\`\`\`texte
main.c:5:24: error: expected ';' after expression
\`\`\`

- \`main.c\` : le fichier concerné ;
- \`5:24\` : la ligne 5, colonne 24 ;
- \`error\` : une erreur, qui empêche la compilation. Un \`warning\` (avertissement) signale seulement un code suspect : le programme est tout de même produit ;
- la fin du message décrit le problème, en anglais : ici, il manque un \`;\` après l'instruction.

Le programme de l'éditeur contient deux erreurs. Exécutez-le, lisez les messages, puis corrigez-le pour qu'il affiche :

\`\`\`texte
Ligne 1
Ligne 2
\`\`\``,
          exigences: 'Corriger les deux erreurs pour que le programme affiche `Ligne 1` puis `Ligne 2`.',
          codeDepart: C`#include <stdio.h>

int main(void)
{
    printf("Ligne 1\n")
    printf("Ligne 2\n");
    return 0
}
`,
          verifier: toutes(sansErreur(), sortieEgale('Ligne 1\nLigne 2')),
          indices: [
            'Le premier message indique la ligne 5 : il manque quelque chose à la fin de cette instruction.',
            'Il manque deux points-virgules : à la fin du premier `printf`, et après `return 0`.',
          ],
          solution: C`#include <stdio.h>

int main(void)
{
    printf("Ligne 1\n");
    printf("Ligne 2\n");
    return 0;
}`,
        },
        {
          texte: `Quand le compilateur signale plusieurs erreurs, commencez toujours par la première : elle en entraîne parfois d'autres.

\`printf\` affiche exactement ce qu'on lui donne, ni plus ni moins. En particulier, il n'ajoute pas de retour à la ligne de lui-même :

\`\`\`c
printf("Bon");
printf("jour\\n");
\`\`\`

Ces deux instructions affichent \`Bonjour\` sur une seule ligne. À l'inverse, un seul \`printf\` peut afficher plusieurs lignes, si son texte contient plusieurs \`\\n\`.

Le caractère \`\\\` permet d'écrire des caractères spéciaux à l'intérieur des guillemets. On parle de **séquence d'échappement** :

- \`\\n\` : un retour à la ligne ;
- \`\\t\` : une tabulation ;
- \`\\"\` : un guillemet (sans le \`\\\`, il fermerait le texte) ;
- \`\\\\\` : une barre oblique inversée.

Avec **un seul** \`printf\`, affichez ce cadre :

\`\`\`texte
+-----------+
| "Bonjour" |
+-----------+
\`\`\``,
          exigences: 'Afficher les trois lignes du cadre avec un seul `printf`.',
          codeDepart: C`#include <stdio.h>

int main(void)
{
    printf("+-----------+\n");
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            sortieEgale('+-----------+\n| "Bonjour" |\n+-----------+'),
            regle((ctx) =>
              appels(ctx.code, 'printf') > 1 ? 'Le cadre est correct. Écrivez-le maintenant avec un seul `printf` : les trois lignes dans le même texte, séparées par des `\\n`.' : null,
            ),
          ),
          indices: [
            'Les trois lignes se suivent dans le même texte : `"ligne 1\\nligne 2\\nligne 3\\n"`.',
            'Chaque guillemet autour de Bonjour s’écrit `\\"` : `| \\"Bonjour\\" |`.',
          ],
          solution: C`#include <stdio.h>

int main(void)
{
    printf("+-----------+\n| \"Bonjour\" |\n+-----------+\n");
    return 0;
}`,
          puzzle: false,
        },
      ],
    },
    {
      id: 'c-variables',
      titre: 'Variables et types',
      outil: 'editeur',
      etapes: [
        {
          texte: `Un programme manipule des valeurs : un âge, un prix, une lettre… Pour les conserver, on utilise des **variables**. Une variable est une case de la mémoire de l'ordinateur, à laquelle on donne un nom.

En C, chaque variable a un **type**, fixé une fois pour toutes quand on la **déclare**. Le type indique au compilateur quelle sorte de valeur la case contient, et donc combien de place lui réserver :

- \`int\` : un nombre entier, comme \`42\` ou \`-7\` ;
- \`double\` : un nombre décimal, écrit avec un point : \`2.5\` ;
- \`char\` : un seul caractère, entre apostrophes : \`'A'\`.

\`\`\`c
int annee = 1969;
double prix = 1.5;
char note = 'B';
\`\`\`

Pour afficher une variable, on place dans le texte de \`printf\` un **indicateur de format**, puis la variable après une virgule. \`printf\` remplace chaque indicateur par la valeur correspondante, dans l'ordre :

\`\`\`c
printf("En %d, le ticket coûtait %f euro. Note : %c\\n", annee, prix, note);
\`\`\`

Cette instruction affiche \`En 1969, le ticket coûtait 1.500000 euro. Note : B\`. \`%d\` est l'indicateur des \`int\`, \`%f\` celui des \`double\`, et \`%c\` celui des \`char\`. Par défaut, \`%f\` affiche six chiffres après la virgule ; \`%.2f\` n'en affiche que deux, en arrondissant : \`1.50\`.

Complétez le programme pour qu'il affiche, à partir de ses trois variables :

\`\`\`texte
Commande : 3 t-shirts, taille M, 2.50 euros pièce
\`\`\`

Pour l'instant, le compilateur signale par un avertissement que \`taille\` et \`prix\` ne servent à rien : l'avertissement disparaîtra quand vous les utiliserez. La vérification changera ensuite les valeurs des variables, pour s'assurer que l'affichage suit.`,
          exigences: 'Afficher `Commande : 3 t-shirts, taille M, 2.50 euros pièce` en utilisant les trois variables dans `printf`.',
          codeDepart: C`#include <stdio.h>

int main(void)
{
    int quantite = 3;
    char taille = 'M';
    double prix = 2.5;

    printf("Commande : %d t-shirts\n", quantite);
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            sortieEgale('Commande : 3 t-shirts, taille M, 2.50 euros pièce'),
            variantes([
              {
                remplacer: [
                  ['int quantite = 3;', 'int quantite = 12;'],
                  ["char taille = 'M';", "char taille = 'L';"],
                  ['double prix = 2.5;', 'double prix = 12.9;'],
                ],
                attendu: 'Commande : 12 t-shirts, taille L, 12.90 euros pièce',
              },
            ]),
          ),
          indices: [
            'Il faut trois indicateurs dans le texte : `%d` pour `quantite`, `%c` pour `taille` et `%.2f` pour `prix`.',
            'Les variables se placent après le texte, séparées par des virgules, dans l’ordre des indicateurs : `quantite`, puis `taille`, puis `prix`.',
          ],
          solution: C`#include <stdio.h>

int main(void)
{
    int quantite = 3;
    char taille = 'M';
    double prix = 2.5;

    printf("Commande : %d t-shirts, taille %c, %.2f euros pièce\n", quantite, taille, prix);
    return 0;
}`,
        },
        {
          texte: `Que représente vraiment une variable ? La mémoire de l'ordinateur est une longue suite de cases numérotées, les **octets**. Un octet contient 8 **bits**, c'est-à-dire 8 chiffres binaires (0 ou 1). Quand vous déclarez une variable, le compilateur lui réserve un certain nombre d'octets, selon son type.

L'opérateur \`sizeof\` donne ce nombre. Exécutez le programme de l'éditeur : il affiche la taille de chaque type. Son résultat s'affiche avec \`%zu\`, l'indicateur prévu pour les tailles.

Un \`int\` occupe 4 octets, soit 32 bits. Avec 32 bits, on peut former 2³² combinaisons de 0 et de 1, soit environ 4,3 milliards de valeurs différentes : un \`int\` va de −2 147 483 648 à 2 147 483 647.`,
          codeDepart: C`#include <stdio.h>

int main(void)
{
    printf("char   : %zu octet\n", sizeof(char));
    printf("int    : %zu octets\n", sizeof(int));
    printf("double : %zu octets\n", sizeof(double));
    return 0;
}
`,
          qcm: {
            question: 'Pourquoi une variable `int` ne peut-elle pas contenir le nombre 5 000 000 000 ?',
            choix: [
              'Parce que le C ne sait pas calculer au-delà d’un milliard',
              'Parce qu’un `int` occupe 4 octets : 32 bits ne suffisent pas pour représenter un nombre aussi grand',
              'Parce qu’il faudrait l’écrire avec des espaces : `5 000 000 000`',
            ],
            bonne: 1,
            explication:
              'Le type fixe la taille de la case, et cette taille limite les valeurs possibles. Pour de plus grands entiers, le C propose `long long`, sur 8 octets (64 bits), qui va jusqu’à environ 9,2 milliards de milliards.',
          },
        },
        {
          texte: `Pour présenter des résultats en colonnes, \`printf\` sait réserver une **largeur** fixe à chaque valeur. On écrit cette largeur entre le \`%\` et la lettre :

- \`%5d\` : l'entier occupe au moins 5 caractères ; il est aligné à droite, avec des espaces ajoutés à gauche ;
- \`%8.2f\` : le décimal occupe au moins 8 caractères, dont 2 chiffres après la virgule ;
- \`%-8s\` : le texte occupe au moins 8 caractères, aligné à gauche grâce au signe \`-\`.

\`%s\` est l'indicateur d'un texte, qu'on appelle une **chaîne de caractères**, comme \`"Pain"\`. Vous verrez plus tard comment les chaînes sont rangées en mémoire.

\`\`\`c
printf("[%5d]\\n", 42);         // affiche [   42]
printf("[%-5d]\\n", 42);        // affiche [42   ]
printf("[%8.2f]\\n", 3.14159);  // affiche [    3.14]
\`\`\`

Le texte qui suit \`//\` est un **commentaire** : le compilateur l'ignore.

Complétez ce ticket de caisse (l'avertissement sur \`lait\` disparaîtra quand vous utiliserez cette variable). Chaque ligne contient un nom aligné à gauche sur 8 caractères, puis un prix aligné à droite sur 8 caractères, avec 2 décimales. La dernière ligne affiche le total, calculé avec \`+\` :

\`\`\`texte
Pain        1.30
Lait        0.95
Total       2.25
\`\`\``,
          exigences: 'Afficher les trois lignes du ticket avec `%-8s` et `%8.2f`, le total étant calculé à partir des variables.',
          codeDepart: C`#include <stdio.h>

int main(void)
{
    double pain = 1.3;
    double lait = 0.95;

    printf("%-8s%8.2f\n", "Pain", pain);
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            sortieEgale('Pain        1.30\nLait        0.95\nTotal       2.25'),
            variantes([
              {
                remplacer: [
                  ['double pain = 1.3;', 'double pain = 12.5;'],
                  ['double lait = 0.95;', 'double lait = 3;'],
                ],
                attendu: 'Pain       12.50\nLait        3.00\nTotal      15.50',
              },
            ]),
          ),
          indices: [
            'Les deux autres lignes ont la même forme que la première : seuls le nom et la valeur changent.',
            'Pour le total, la valeur à afficher se calcule directement dans `printf` : `pain + lait`.',
          ],
          solution: C`#include <stdio.h>

int main(void)
{
    double pain = 1.3;
    double lait = 0.95;

    printf("%-8s%8.2f\n", "Pain", pain);
    printf("%-8s%8.2f\n", "Lait", lait);
    printf("%-8s%8.2f\n", "Total", pain + lait);
    return 0;
}`,
        },
        {
          texte: `Une dernière découverte sur les types : pour l'ordinateur, un \`char\` est un **petit nombre**, rangé sur un seul octet. Chaque caractère a un code numérique, défini par la table **ASCII** : \`'A'\` vaut 65, \`'B'\` 66, \`'a'\` 97, \`'0'\` 48…

Le même octet peut donc s'afficher de deux façons, selon l'indicateur choisi :

\`\`\`c
char c = 'A';
printf("%c %d\\n", c, c);   // affiche A 65
\`\`\``,
          qcm: {
            question: 'Qu’affiche l’instruction `printf("%c\\n", \'A\' + 2);` ?',
            choix: ['`A2`', '`67`', '`C`'],
            bonne: 2,
            explication:
              '`\'A\' + 2` vaut 65 + 2 = 67, le code de `\'C\'`. Avec `%c`, `printf` affiche le caractère qui porte ce code ; avec `%d`, il aurait affiché `67`.',
          },
        },
      ],
    },
    {
      id: 'c-scanf',
      titre: 'Lire une saisie avec scanf',
      outil: 'editeur',
      etapes: [
        {
          texte: `Jusqu'ici, les valeurs étaient écrites dans le code. Pour être utile, un programme doit souvent **demander** des valeurs à la personne qui l'utilise. C'est le rôle de \`scanf\`, le symétrique de \`printf\` :

\`\`\`c
int age;

printf("Votre âge : ");
scanf("%d", &age);
printf("Dans 10 ans, vous aurez %d ans.\\n", age + 10);
\`\`\`

- \`int age;\` déclare la variable sans lui donner de valeur : c'est \`scanf\` qui la remplira.
- \`"%d"\` indique à \`scanf\` ce qu'il doit lire : un entier.
- \`&age\` indique **où ranger** la valeur lue : dans la case mémoire de \`age\`. \`printf\` n'a besoin que de la valeur d'une variable ; \`scanf\`, lui, doit la modifier, et il lui faut pour cela l'emplacement de la case. Le chapitre sur les pointeurs expliquera ce \`&\` en détail.
- Le premier \`printf\` n'a pas de \`\\n\` : la saisie se fait ainsi sur la même ligne que la question.

Quand le programme arrive à \`scanf\`, il s'arrête et attend : tapez une valeur dans la console, puis appuyez sur Entrée.

Écrivez un programme qui demande une année de naissance, puis affiche l'âge atteint en 2030. Pour une naissance en 2000 :

\`\`\`texte
En 2030, vous aurez 30 ans.
\`\`\``,
          exigences: 'Lire une année de naissance avec `scanf`, puis afficher `En 2030, vous aurez … ans.`',
          codeDepart: C`#include <stdio.h>

int main(void)
{
    printf("Année de naissance : ");

    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            essais(
              [
                { entrees: ['2000'], fin: ['En 2030, vous aurez 30 ans.'] },
                { entrees: ['1985'], fin: ['En 2030, vous aurez 45 ans.'] },
                { entrees: ['2030'], fin: ['En 2030, vous aurez 0 ans.'] },
              ],
              [[/vous aurez 2030 ans/, 'La variable ne semble pas avoir reçu l’année tapée : avez-vous écrit `&` devant son nom dans `scanf` ?']],
            ),
          ),
          indices: [
            'Déclarez une variable `int naissance;`, puis lisez-la avec `scanf("%d", &naissance);`.',
            'L’âge se calcule directement dans `printf` : `2030 - naissance`.',
          ],
          solution: C`#include <stdio.h>

int main(void)
{
    int naissance;

    printf("Année de naissance : ");
    scanf("%d", &naissance);
    printf("En 2030, vous aurez %d ans.\n", 2030 - naissance);
    return 0;
}`,
        },
        {
          texte: `Pour lire un \`double\`, \`scanf\` utilise \`%lf\` (pour *long float*), et non \`%f\` :

\`\`\`c
double prix;

scanf("%lf", &prix);
printf("%.2f\\n", prix);
\`\`\`

Pourquoi cette différence avec \`printf\` ? \`scanf\` écrit dans la case mémoire : il doit connaître exactement sa taille. \`%f\` correspond au type \`float\`, un décimal moins précis rangé sur 4 octets, alors qu'un \`double\` en occupe 8. Avec \`%f\`, \`scanf\` écrirait la valeur dans le mauvais format, et la variable contiendrait une valeur sans rapport. Le compilateur vous en avertit : lisez toujours ses avertissements.

Écrivez un programme qui lit la longueur puis la largeur d'un rectangle (deux nombres décimaux, tapés avec un point), et affiche son aire et son périmètre avec deux décimales. Pour une longueur de 5 et une largeur de 2.5 :

\`\`\`texte
Aire : 12.50
Périmètre : 15.00
\`\`\``,
          exigences: 'Lire deux `double` avec `%lf`, puis afficher `Aire : …` et `Périmètre : …` avec deux décimales.',
          codeDepart: C`#include <stdio.h>

int main(void)
{
    double longueur;

    printf("Longueur : ");
    scanf("%lf", &longueur);

    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            essais(
              [
                { entrees: ['5', '2.5'], fin: ['Aire : 12.50', 'Périmètre : 15.00'] },
                { entrees: ['3.2', '1.5'], fin: ['Aire : 4.80', 'Périmètre : 9.40'] },
                { entrees: ['10', '10'], fin: ['Aire : 100.00', 'Périmètre : 40.00'] },
              ],
              [
                [/Périmètre : 10\.00/, 'Le périmètre vaut deux fois la somme de la longueur et de la largeur : pensez aux parenthèses, car `*` est calculé avant `+`.'],
                [/Aire : 0\.00/, 'Les valeurs tapées semblent perdues : pour ranger un `double`, `scanf` attend `%lf`, et non `%f`.'],
              ],
            ),
          ),
          indices: [
            'Déclarez une seconde variable `double largeur;`, puis lisez-la comme la longueur : `scanf("%lf", &largeur);`.',
            'L’aire vaut `longueur * largeur` et le périmètre `2 * (longueur + largeur)` ; affichez-les avec `%.2f`.',
          ],
          solution: C`#include <stdio.h>

int main(void)
{
    double longueur;
    double largeur;

    printf("Longueur : ");
    scanf("%lf", &longueur);
    printf("Largeur : ");
    scanf("%lf", &largeur);
    printf("Aire : %.2f\n", longueur * largeur);
    printf("Périmètre : %.2f\n", 2 * (longueur + largeur));
    return 0;
}`,
        },
        {
          texte: `Une erreur fréquente consiste à oublier le \`&\` dans \`scanf\`. Le compilateur le signale par un avertissement, mais il produit quand même le programme, qui se comporte alors de façon imprévisible.`,
          qcm: {
            question: 'Dans `scanf("%d", &age);`, que désigne `&age` ?',
            choix: [
              'La valeur actuelle de `age`',
              'L’emplacement de `age` dans la mémoire, où `scanf` doit ranger le nombre lu',
              'Une copie de `age`, que `scanf` peut modifier sans risque',
            ],
            bonne: 1,
            explication:
              '`&age` se lit « l’adresse de `age` » : le numéro de la case mémoire où se trouve la variable. Sans le `&`, `scanf` recevrait la valeur de `age` (qui n’est même pas encore définie) et la prendrait pour un numéro de case : il écrirait n’importe où dans la mémoire.',
          },
        },
      ],
    },
    {
      id: 'c-calculs',
      titre: 'Calculer : division entière, reste et conversions',
      outil: 'editeur',
      etapes: [
        {
          texte: `Le C connaît les opérations habituelles : \`+\`, \`-\`, \`*\` (multiplication) et \`/\` (division). Comme en mathématiques, \`*\` et \`/\` sont calculés avant \`+\` et \`-\`, et les parenthèses permettent de changer cet ordre.

Une règle surprend souvent au début : **la division de deux entiers donne un entier**. La partie après la virgule est simplement supprimée, sans arrondi :

\`\`\`c
printf("%d\\n", 7 / 2);     // affiche 3
printf("%f\\n", 7.0 / 2);   // affiche 3.500000
\`\`\`

Dès que l'un des deux nombres est un décimal, la division est décimale.

L'opérateur \`%\` (modulo) donne le **reste** de la division entière : \`7 % 2\` vaut 1, car 7 = 2 × 3 + 1. Ce reste est très utile : \`n % 2\` vaut 0 quand \`n\` est pair, \`n % 10\` donne le dernier chiffre de \`n\`…`,
          qcm: {
            question: 'Que valent `17 / 5` et `17 % 5` ?',
            choix: ['`3.4` et `0`', '`3` et `2`', '`3` et `4`'],
            bonne: 1,
            explication: '17 = 5 × 3 + 2 : le quotient entier vaut 3 et le reste 2.',
          },
        },
        {
          texte: `Le quotient et le reste vont souvent ensemble. Pour ranger 14 œufs dans des boîtes de 6, on remplit \`14 / 6\` boîtes, soit 2, et il reste \`14 % 6\` œufs, soit 2.

Écrivez un programme qui lit un nombre de bonbons, puis un nombre d'enfants. Il affiche combien de bonbons chaque enfant reçoit (tous en reçoivent autant), et combien il en reste. Pour 17 bonbons et 5 enfants :

\`\`\`texte
Chacun reçoit 3 bonbons, il en reste 2.
\`\`\``,
          exigences: 'Lire deux entiers, puis afficher `Chacun reçoit … bonbons, il en reste ….`',
          codeDepart: C`#include <stdio.h>

int main(void)
{
    int bonbons;
    int enfants;

    printf("Nombre de bonbons : ");
    scanf("%d", &bonbons);
    printf("Nombre d'enfants : ");
    scanf("%d", &enfants);

    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            essais([
              { entrees: ['17', '5'], fin: ['Chacun reçoit 3 bonbons, il en reste 2.'] },
              { entrees: ['20', '4'], fin: ['Chacun reçoit 5 bonbons, il en reste 0.'] },
              { entrees: ['3', '5'], fin: ['Chacun reçoit 0 bonbons, il en reste 3.'] },
              { entrees: ['100', '7'], fin: ['Chacun reçoit 14 bonbons, il en reste 2.'] },
            ]),
          ),
          indices: [
            'La part de chacun est `bonbons / enfants`, et le reste `bonbons % enfants`.',
            'Un seul `printf` suffit, avec deux `%d` : le premier reçoit la part de chacun, le second le reste.',
          ],
          solution: C`#include <stdio.h>

int main(void)
{
    int bonbons;
    int enfants;

    printf("Nombre de bonbons : ");
    scanf("%d", &bonbons);
    printf("Nombre d'enfants : ");
    scanf("%d", &enfants);
    printf("Chacun reçoit %d bonbons, il en reste %d.\n", bonbons / enfants, bonbons % enfants);
    return 0;
}`,
        },
        {
          texte: `Parfois, on dispose d'entiers mais on veut un résultat décimal. Prenons la moyenne de 12, 15 et 14 :

\`\`\`c
int somme = 12 + 15 + 14;      // 41
printf("%d\\n", somme / 3);     // affiche 13 : division entière
\`\`\`

Pour obtenir 13.67, la division doit être décimale. On **convertit** alors l'un des nombres en \`double\`, en écrivant le type voulu entre parenthèses devant lui. Cette conversion explicite s'appelle un **cast** :

\`\`\`c
printf("%.2f\\n", (double)somme / 3);   // affiche 13.67
\`\`\`

La conversion inverse existe aussi : \`(int)3.99\` vaut 3, car la partie décimale est supprimée.

La place du cast compte : \`(double)(somme / 3)\` convertirait le résultat **après** la division entière, et donnerait 13.00.

Écrivez un programme qui lit trois notes entières et affiche leur moyenne avec deux décimales :

\`\`\`texte
Moyenne : 13.67
\`\`\``,
          exigences: 'Lire trois entiers et afficher `Moyenne : …` avec deux décimales, sans perdre la partie décimale.',
          codeDepart: C`#include <stdio.h>

int main(void)
{
    int a;
    int b;
    int c;

    printf("Trois notes : ");
    scanf("%d", &a);
    scanf("%d", &b);
    scanf("%d", &c);

    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            essais(
              [
                { entrees: ['12', '15', '14'], fin: ['Moyenne : 13.67'] },
                { entrees: ['10', '11', '11'], fin: ['Moyenne : 10.67'] },
                { entrees: ['20', '20', '19'], fin: ['Moyenne : 19.67'] },
                { entrees: ['0', '0', '1'], fin: ['Moyenne : 0.33'] },
              ],
              [
                [/Moyenne : 13\.00/, 'La division est encore entière : convertissez la somme en `double` **avant** de la diviser.'],
                [/Moyenne : 13$/m, 'Affichez la moyenne comme un décimal, avec `%.2f`.'],
              ],
            ),
          ),
          indices: [
            'Additionnez les trois notes, puis divisez par 3 en convertissant la somme : `(double)(a + b + c) / 3`.',
            'Affichez cette valeur avec le texte `"Moyenne : %.2f\\n"`.',
          ],
          solution: C`#include <stdio.h>

int main(void)
{
    int a;
    int b;
    int c;

    printf("Trois notes : ");
    scanf("%d", &a);
    scanf("%d", &b);
    scanf("%d", &c);
    printf("Moyenne : %.2f\n", (double)(a + b + c) / 3);
    return 0;
}`,
        },
        {
          texte: `Certains nombres ne doivent jamais changer pendant l'exécution : un taux, le nombre de secondes dans une minute… Plutôt que de les écrire tels quels au milieu des calculs, on leur donne un nom, avec le mot-clé \`const\` :

\`\`\`c
const double TAUX_TVA = 0.20;
\`\`\`

- Le nom explique à quoi sert la valeur : \`prix * TAUX_TVA\` se comprend mieux que \`prix * 0.20\`.
- Si le taux change, une seule ligne est à modifier.
- \`const\` interdit toute modification : \`TAUX_TVA = 0.5;\` provoque une erreur de compilation.

Par convention, ces noms s'écrivent en majuscules. Vous rencontrerez aussi une autre écriture, héritée des débuts du C, placée en haut du fichier : \`#define TAUX_TVA 0.20\`.

Écrivez un programme qui lit un prix hors taxes (un décimal) et affiche le prix toutes taxes comprises, avec une TVA de 20 % définie par une constante. Pour un prix hors taxes de 100 :

\`\`\`texte
Prix TTC : 120.00 euros
\`\`\``,
          exigences: 'Définir le taux de TVA avec une constante, lire un prix hors taxes et afficher `Prix TTC : … euros` avec deux décimales.',
          codeDepart: C`#include <stdio.h>

int main(void)
{
    double prix_ht;

    printf("Prix hors taxes : ");
    scanf("%lf", &prix_ht);

    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            essais(
              [
                { entrees: ['100'], fin: ['Prix TTC : 120.00 euros'] },
                { entrees: ['19.99'], fin: ['Prix TTC : 23.99 euros'] },
                { entrees: ['0.5'], fin: ['Prix TTC : 0.60 euros'] },
              ],
              [[/Prix TTC : 20\.00/, 'Votre programme affiche le montant de la taxe seule : ajoutez-le au prix hors taxes.']],
            ),
            codeUtilise(/\bconst\b|#\s*define\b/, 'Le résultat est juste. Définissez maintenant le taux avec une constante : `const double TAUX_TVA = 0.20;`, et utilisez ce nom dans le calcul.'),
          ),
          indices: [
            'Déclarez la constante au début de `main` : `const double TAUX_TVA = 0.20;`.',
            'Le prix TTC vaut `prix_ht + prix_ht * TAUX_TVA`, ou `prix_ht * (1 + TAUX_TVA)`.',
          ],
          solution: C`#include <stdio.h>

int main(void)
{
    const double TAUX_TVA = 0.20;
    double prix_ht;

    printf("Prix hors taxes : ");
    scanf("%lf", &prix_ht);
    printf("Prix TTC : %.2f euros\n", prix_ht * (1 + TAUX_TVA));
    return 0;
}`,
        },
      ],
    },
    {
      id: 'c-projet-convertisseur',
      titre: 'Mini-projet : un convertisseur d’unités',
      outil: 'editeur',
      etapes: [
        {
          texte: `Vous avez maintenant tout ce qu'il faut pour construire un premier outil utile : un **convertisseur d'unités**. Il sera construit en trois étapes : une durée, puis une durée avec des jours, puis une température.

Commençons par les durées. Un chronomètre donne souvent un nombre de secondes, peu parlant : 3725 secondes, combien est-ce ? La division entière et le reste permettent de le découper :

- une heure compte 3600 secondes : le nombre d'heures est \`3725 / 3600\`, soit 1 ;
- il reste \`3725 % 3600\`, soit 125 secondes, à découper en minutes : \`125 / 60\`, soit 2 minutes ;
- les secondes restantes sont \`125 % 60\`, soit 5.

Écrivez un programme qui lit un nombre de secondes et l'affiche en heures, minutes et secondes :

\`\`\`texte
3725 s = 1 h 2 min 5 s
\`\`\``,
          exigences: 'Lire un nombre de secondes et afficher `… s = … h … min … s`.',
          codeDepart: lireEntier('total', 'Durée en secondes : '),
          verifier: toutes(
            sansErreur(),
            essais(
              [
                { entrees: ['3725'], fin: ['3725 s = 1 h 2 min 5 s'] },
                { entrees: ['59'], fin: ['59 s = 0 h 0 min 59 s'] },
                { entrees: ['7200'], fin: ['7200 s = 2 h 0 min 0 s'] },
                { entrees: ['86399'], fin: ['86399 s = 23 h 59 min 59 s'] },
              ],
              [[/1 h 62 min/, 'Les minutes se calculent sur ce qui reste une fois les heures retirées : `(total % 3600) / 60`.']],
            ),
          ),
          indices: [
            'Calculez d’abord les heures avec `total / 3600`, puis rangez le reste, `total % 3600`, dans une variable.',
            'Dans ce reste, les minutes valent `reste / 60` et les secondes `reste % 60`.',
          ],
          solution: C`#include <stdio.h>

int main(void)
{
    int total;

    printf("Durée en secondes : ");
    scanf("%d", &total);
    int heures = total / 3600;
    int reste = total % 3600;
    printf("%d s = %d h %d min %d s\n", total, heures, reste / 60, reste % 60);
    return 0;
}`,
        },
        {
          texte: `Votre convertisseur fonctionne, mais 100000 secondes donnent \`27 h 46 min 40 s\`. Au-delà d'une journée, il serait plus clair de compter aussi les jours.

Le principe ne change pas : on retire d'abord la plus grande unité, puis on découpe le reste. Pour que les calculs restent lisibles, donnez un nom à chaque durée :

\`\`\`c
const int SECONDES_PAR_JOUR = 86400;
const int SECONDES_PAR_HEURE = 3600;
const int SECONDES_PAR_MINUTE = 60;
\`\`\`

Modifiez votre programme pour qu'il affiche aussi les jours, en utilisant ces constantes :

\`\`\`texte
100000 s = 1 j 3 h 46 min 40 s
\`\`\``,
          exigences: 'Afficher `… s = … j … h … min … s`, avec des constantes pour les durées.',
          verifier: toutes(
            sansErreur(),
            essais(
              [
                { entrees: ['100000'], fin: ['100000 s = 1 j 3 h 46 min 40 s'] },
                { entrees: ['86400'], fin: ['86400 s = 1 j 0 h 0 min 0 s'] },
                { entrees: ['3725'], fin: ['3725 s = 0 j 1 h 2 min 5 s'] },
                { entrees: ['1000000'], fin: ['1000000 s = 11 j 13 h 46 min 40 s'] },
              ],
              [[/ 27 h/, 'Les heures doivent être calculées sur ce qui reste une fois les jours retirés.']],
            ),
            codeUtilise(/\bconst\b|#\s*define\b/, 'Le résultat est juste. Donnez maintenant un nom aux durées avec `const`, par exemple `const int SECONDES_PAR_JOUR = 86400;`.'),
          ),
          indices: [
            'Commencez par les jours : `total / SECONDES_PAR_JOUR`, puis travaillez sur le reste, `total % SECONDES_PAR_JOUR`, comme avant.',
            'Dans ce reste, les heures valent `reste / SECONDES_PAR_HEURE`. Mettez ensuite `reste` à jour avec `reste % SECONDES_PAR_HEURE` pour calculer les minutes et les secondes.',
          ],
          solution: C`#include <stdio.h>

int main(void)
{
    const int SECONDES_PAR_JOUR = 86400;
    const int SECONDES_PAR_HEURE = 3600;
    const int SECONDES_PAR_MINUTE = 60;
    int total;

    printf("Durée en secondes : ");
    scanf("%d", &total);
    int jours = total / SECONDES_PAR_JOUR;
    int reste = total % SECONDES_PAR_JOUR;
    int heures = reste / SECONDES_PAR_HEURE;
    reste = reste % SECONDES_PAR_HEURE;
    printf("%d s = %d j %d h %d min %d s\n", total, jours, heures, reste / SECONDES_PAR_MINUTE, reste % SECONDES_PAR_MINUTE);
    return 0;
}`,
          puzzle: false,
        },
        {
          texte: `Seconde partie du convertisseur : les températures. Pour passer des degrés Celsius aux degrés Fahrenheit, on multiplie par 9/5, puis on ajoute 32 :

\`\`\`texte
F = C × 9 / 5 + 32
\`\`\`

L'éditeur contient le début d'un nouveau programme. Complétez-le : il lit une température en degrés Celsius (un décimal) et affiche sa conversion, avec une décimale :

\`\`\`texte
20.0 °C = 68.0 °F
\`\`\`

Essayez votre programme avec plusieurs valeurs : 100 (l'eau bout à 212 °F) ou -40 (la seule température identique dans les deux unités). Et souvenez-vous de la division entière : que vaut \`9 / 5\` en C ?`,
          exigences: 'Lire une température en °C et afficher `… °C = … °F` avec une décimale.',
          codeDepart: C`#include <stdio.h>

int main(void)
{
    double celsius;

    printf("Température en °C : ");
    scanf("%lf", &celsius);

    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            essais(
              [
                { entrees: ['20'], fin: ['20.0 °C = 68.0 °F'] },
                { entrees: ['37.5'], fin: ['37.5 °C = 99.5 °F'] },
                { entrees: ['-40'], fin: ['-40.0 °C = -40.0 °F'] },
                { entrees: ['100'], fin: ['100.0 °C = 212.0 °F'] },
              ],
              [[/= 52\.0 °F/, 'Votre calcul donne 52.0 au lieu de 68.0 : `9 / 5` est une division entière, qui vaut 1. Écrivez `9.0 / 5`, ou multipliez d’abord la température par 9.']],
            ),
          ),
          indices: [
            'La formule s’écrit `celsius * 9 / 5 + 32` : comme `celsius` est un `double`, chaque opération est décimale.',
            'Affichez les deux valeurs avec `%.1f` : d’abord la température lue, puis le résultat de la formule.',
          ],
          solution: C`#include <stdio.h>

int main(void)
{
    double celsius;

    printf("Température en °C : ");
    scanf("%lf", &celsius);
    printf("%.1f °C = %.1f °F\n", celsius, celsius * 9 / 5 + 32);
    return 0;
}`,
        },
      ],
    },
  ],
};

// ——— Chapitre 2 : décider et répéter ———

const chapitreDeciderRepeter: Chapitre = {
  titre: 'Décider et répéter',
  pages: [
    {
      id: 'c-conditions',
      titre: 'Prendre des décisions : if, else et switch',
      outil: 'editeur',
      etapes: [
        {
          texte: `Jusqu'ici, vos programmes exécutaient toutes leurs instructions, de haut en bas. Avec \`if\` (« si »), une instruction n'est exécutée que si une **condition** est vraie :

\`\`\`c
if (temperature < 0)
{
    printf("Attention, il gèle.\\n");
}
else
{
    printf("Pas de gel.\\n");
}
\`\`\`

La condition s'écrit entre parenthèses. Le bloc \`else\` (« sinon ») est facultatif : il est exécuté quand la condition est fausse.

Pour comparer deux valeurs, le C propose six opérateurs : \`==\` (égal), \`!=\` (différent), \`<\`, \`<=\`, \`>\` et \`>=\`. Notez le double \`=\` de l'égalité : un seul \`=\` sert à donner une valeur à une variable.

Écrivez un programme qui lit un entier et indique s'il est pair ou impair :

\`\`\`texte
14 est pair.
7 est impair.
\`\`\`

Pensez aux nombres négatifs : en C, \`-7 % 2\` vaut \`-1\`, et non \`1\`.`,
          exigences: 'Lire un entier et afficher `… est pair.` ou `… est impair.`, y compris pour les nombres négatifs.',
          codeDepart: lireEntier('n', 'Nombre : '),
          verifier: toutes(
            sansErreur(),
            essais(
              [
                { entrees: ['14'], fin: ['14 est pair.'] },
                { entrees: ['7'], fin: ['7 est impair.'] },
                { entrees: ['0'], fin: ['0 est pair.'] },
                { entrees: ['-7'], fin: ['-7 est impair.'] },
                { entrees: ['-4'], fin: ['-4 est pair.'] },
              ],
              [[/-7 est pair/, 'En C, `-7 % 2` vaut `-1`. Testez plutôt si le reste est égal à 0 (nombre pair) ou non.']],
            ),
          ),
          indices: [
            'Un nombre est pair quand le reste de sa division par 2 vaut 0 : `n % 2 == 0`.',
            'Dans le bloc `if`, affichez `printf("%d est pair.\\n", n);`, et l’autre message dans le bloc `else`.',
          ],
          solution: C`#include <stdio.h>

int main(void)
{
    int n;

    printf("Nombre : ");
    scanf("%d", &n);
    if (n % 2 == 0)
    {
        printf("%d est pair.\n", n);
    }
    else
    {
        printf("%d est impair.\n", n);
    }
    return 0;
}`,
        },
        {
          texte: `Quand il y a plus de deux cas, on enchaîne les conditions avec \`else if\` (« sinon, si ») :

\`\`\`c
if (vitesse > 130)
{
    printf("Trop rapide.\\n");
}
else if (vitesse >= 80)
{
    printf("Vitesse normale.\\n");
}
else
{
    printf("Plutôt lent.\\n");
}
\`\`\`

Les conditions sont testées dans l'ordre, et seul le **premier** bloc dont la condition est vraie est exécuté. Ici, la deuxième condition n'est testée que si la vitesse ne dépasse pas 130 : inutile de le vérifier à nouveau.

Écrivez un programme qui lit une note entière sur 20 et affiche la mention correspondante :

- moins de 10 : \`Non admis\`
- de 10 à 11 : \`Passable\`
- de 12 à 13 : \`Assez bien\`
- de 14 à 15 : \`Bien\`
- 16 et plus : \`Très bien\``,
          exigences: 'Lire une note et afficher la mention qui lui correspond.',
          codeDepart: lireEntier('note', 'Note sur 20 : '),
          verifier: toutes(
            sansErreur(),
            essais([
              { entrees: ['9'], fin: ['Non admis'] },
              { entrees: ['10'], fin: ['Passable'] },
              { entrees: ['11'], fin: ['Passable'] },
              { entrees: ['12'], fin: ['Assez bien'] },
              { entrees: ['13'], fin: ['Assez bien'] },
              { entrees: ['14'], fin: ['Bien'] },
              { entrees: ['16'], fin: ['Très bien'] },
              { entrees: ['20'], fin: ['Très bien'] },
              { entrees: ['0'], fin: ['Non admis'] },
            ]),
          ),
          indices: [
            'Partez de la plus haute mention : `if (note >= 16)`, puis `else if (note >= 14)`, et ainsi de suite.',
            'Le dernier cas, `Non admis`, n’a pas besoin de condition : c’est le `else` final.',
          ],
          solution: C`#include <stdio.h>

int main(void)
{
    int note;

    printf("Note sur 20 : ");
    scanf("%d", &note);
    if (note >= 16)
    {
        printf("Très bien\n");
    }
    else if (note >= 14)
    {
        printf("Bien\n");
    }
    else if (note >= 12)
    {
        printf("Assez bien\n");
    }
    else if (note >= 10)
    {
        printf("Passable\n");
    }
    else
    {
        printf("Non admis\n");
    }
    return 0;
}`,
          puzzle: false,
        },
        {
          texte: `Pour combiner plusieurs conditions, le C propose trois **opérateurs logiques** :

- \`a && b\` (« et ») est vrai si \`a\` **et** \`b\` sont vrais ;
- \`a || b\` (« ou ») est vrai si au moins l'un des deux est vrai ;
- \`!a\` (« non ») est vrai si \`a\` est faux.

\`\`\`c
if (age >= 18 && age < 65)
{
    printf("Tarif normal.\\n");
}
\`\`\`

Une année est **bissextile** (elle compte un 29 février) si elle est divisible par 4 mais pas par 100, ou si elle est divisible par 400. Ainsi, 2024 et 2000 sont bissextiles, mais pas 2023 ni 1900.

Écrivez un programme qui lit une année et affiche l'une de ces deux phrases :

\`\`\`texte
2024 est bissextile.
2023 n'est pas bissextile.
\`\`\``,
          exigences: 'Lire une année et afficher `… est bissextile.` ou `… n\'est pas bissextile.`',
          codeDepart: lireEntier('annee', 'Année : '),
          verifier: toutes(
            sansErreur(),
            essais(
              [
                { entrees: ['2024'], fin: ['2024 est bissextile.'] },
                { entrees: ['2023'], fin: ["2023 n'est pas bissextile."] },
                { entrees: ['1900'], fin: ["1900 n'est pas bissextile."] },
                { entrees: ['2000'], fin: ['2000 est bissextile.'] },
                { entrees: ['2100'], fin: ["2100 n'est pas bissextile."] },
                { entrees: ['1600'], fin: ['1600 est bissextile.'] },
              ],
              [
                [/1900 est bissextile/, '1900 est divisible par 4, mais aussi par 100 : elle n’est pas bissextile.'],
                [/2000 n'est pas bissextile/, '2000 est divisible par 400 : elle est bissextile, même si elle est divisible par 100.'],
              ],
            ),
          ),
          indices: [
            '« divisible par 4 » s’écrit `annee % 4 == 0`, et « pas divisible par 100 » s’écrit `annee % 100 != 0`.',
            'La condition complète : `(annee % 4 == 0 && annee % 100 != 0) || annee % 400 == 0`.',
          ],
          solution: C`#include <stdio.h>

int main(void)
{
    int annee;

    printf("Année : ");
    scanf("%d", &annee);
    if ((annee % 4 == 0 && annee % 100 != 0) || annee % 400 == 0)
    {
        printf("%d est bissextile.\n", annee);
    }
    else
    {
        printf("%d n'est pas bissextile.\n", annee);
    }
    return 0;
}`,
        },
        {
          texte: `Une erreur classique consiste à écrire \`=\` au lieu de \`==\` dans une condition :

\`\`\`c
int x = 3;

if (x = 5)
{
    printf("x vaut 5\\n");
}
\`\`\`

Ce code compile : Clang affiche seulement un avertissement. Pour comprendre ce qu'il fait, il faut savoir qu'en C, une condition est un nombre : 0 signifie « faux », et toute autre valeur signifie « vrai ».`,
          qcm: {
            question: 'Que fait ce programme ?',
            choix: [
              'Il n’affiche rien, car `x` vaut 3',
              'Il range 5 dans `x`, puis affiche `x vaut 5`',
              'Il s’arrête sur une erreur',
            ],
            bonne: 1,
            explication:
              '`x = 5` est une affectation : elle range 5 dans `x`, et sa valeur est 5. Comme 5 est différent de 0, la condition est vraie. C’est l’une des raisons de lire les avertissements du compilateur : ici, il signale qu’une affectation est utilisée comme condition.',
          },
        },
        {
          texte: `Quand on compare une même variable à une série de valeurs précises, \`switch\` est plus lisible qu'une longue suite de \`else if\` :

\`\`\`c
switch (choix)
{
    case 1:
        printf("Nouvelle partie\\n");
        break;
    case 2:
        printf("Charger une partie\\n");
        break;
    default:
        printf("Choix inconnu\\n");
        break;
}
\`\`\`

- \`switch\` compare la variable (un entier ou un caractère) à chaque \`case\`, et commence l'exécution au \`case\` correspondant ;
- \`break\` fait sortir du \`switch\`. Sans lui, l'exécution **continue** dans le \`case\` suivant ;
- \`default\` est exécuté si aucun \`case\` ne correspond.

Écrivez un programme qui lit un numéro de jour (1 pour lundi, 7 pour dimanche) et affiche le nom du jour, en minuscules. Pour tout autre nombre, il affiche \`Numéro invalide.\` Utilisez \`switch\`.`,
          exigences: 'Avec `switch`, afficher le nom du jour (`lundi` … `dimanche`), ou `Numéro invalide.`',
          codeDepart: lireEntier('jour', 'Numéro du jour : '),
          verifier: toutes(
            sansErreur(),
            codeUtilise(/\bswitch\b/, 'Utilisez `switch` pour choisir le nom du jour.'),
            essais(
              [
                ...[1, 3, 6, 7].map((j) => ({ entrees: [String(j)], fin: [JOURS[j - 1]], seul: true })),
                ...['0', '8', '-1'].map((j) => ({ entrees: [j], fin: ['Numéro invalide.'], seul: true })),
              ],
              [[/(lundi|mardi|mercredi|jeudi|vendredi|samedi)\n(mardi|mercredi|jeudi|vendredi|samedi|dimanche)/, 'Plusieurs jours s’affichent : avez-vous terminé chaque `case` par `break` ?']],
            ),
          ),
          indices: [
            'Un `case` par jour : `case 1: printf("lundi\\n"); break;`, et ainsi de suite jusqu’à 7.',
            'Le message `Numéro invalide.` se place dans `default`.',
          ],
          solution: C`#include <stdio.h>

int main(void)
{
    int jour;

    printf("Numéro du jour : ");
    scanf("%d", &jour);
    switch (jour)
    {
        case 1:
            printf("lundi\n");
            break;
        case 2:
            printf("mardi\n");
            break;
        case 3:
            printf("mercredi\n");
            break;
        case 4:
            printf("jeudi\n");
            break;
        case 5:
            printf("vendredi\n");
            break;
        case 6:
            printf("samedi\n");
            break;
        case 7:
            printf("dimanche\n");
            break;
        default:
            printf("Numéro invalide.\n");
            break;
    }
    return 0;
}`,
          puzzle: false,
        },
      ],
    },
    {
      id: 'c-boucles',
      titre: 'Répéter : while, for et do…while',
      outil: 'editeur',
      etapes: [
        {
          texte: `Pour répéter des instructions, on utilise une **boucle**. La plus simple est \`while\` (« tant que ») : son bloc est exécuté encore et encore, **tant que** la condition est vraie.

\`\`\`c
int i = 1;

while (i <= 3)
{
    printf("Tour %d\\n", i);
    i = i + 1;
}
printf("Fin\\n");
\`\`\`

Ce programme affiche \`Tour 1\`, \`Tour 2\`, \`Tour 3\`, puis \`Fin\`. Suivez la variable \`i\` : elle vaut 1, puis 2, puis 3, puis 4. À ce moment, la condition \`i <= 3\` devient fausse, et le programme passe à la suite.

Si la condition ne devient jamais fausse (par exemple si l'on oublie \`i = i + 1\`), la boucle ne s'arrête jamais : c'est une **boucle infinie**. Le bouton **Arrêter** permet alors d'interrompre le programme.

Écrivez un compte à rebours : le programme lit un entier \`n\`, affiche les nombres de \`n\` à 1, un par ligne, puis \`Décollage !\`. Pour 3 :

\`\`\`texte
3
2
1
Décollage !
\`\`\``,
          exigences: 'Lire `n`, puis afficher exactement les nombres de `n` à 1, un par ligne, et `Décollage !`.',
          codeDepart: lireEntier('n', 'Compte à rebours depuis : '),
          verifier: toutes(
            sansErreur(),
            essais(
              [3, 1, 5, 0].map((n) => ({ entrees: [String(n)], fin: compteARebours(n), seul: true })),
              [[/^0$/m, 'Le compte à rebours s’arrête à 1 : 0 ne doit pas être affiché.']],
            ),
          ),
          indices: [
            'Une boucle `while (n >= 1)` (ou `n > 0`) : dans son bloc, affichez `n`, puis diminuez-le avec `n = n - 1;`.',
            '`Décollage !` s’affiche une seule fois, après la boucle.',
          ],
          solution: C`#include <stdio.h>

int main(void)
{
    int n;

    printf("Compte à rebours depuis : ");
    scanf("%d", &n);
    while (n >= 1)
    {
        printf("%d\n", n);
        n = n - 1;
    }
    printf("Décollage !\n");
    return 0;
}`,
        },
        {
          texte: `Compter de cette façon est si fréquent que le C lui consacre une boucle à part, \`for\`, qui rassemble tout sur une seule ligne :

\`\`\`c
for (int i = 1; i <= 3; i++)
{
    printf("Tour %d\\n", i);
}
\`\`\`

Entre les parenthèses, trois parties sont séparées par des points-virgules :

1. \`int i = 1\` : l'initialisation, faite une seule fois, avant la boucle ;
2. \`i <= 3\` : la condition, vérifiée avant chaque tour ;
3. \`i++\` : l'avancée, faite à la fin de chaque tour. \`i++\` est un raccourci pour \`i = i + 1\`.

Cette boucle fait exactement le même travail que la boucle \`while\` donnée en exemple à l'étape précédente. On choisit en général \`for\` quand on connaît le nombre de tours à l'avance, et \`while\` sinon.

Écrivez un programme qui lit un entier et affiche sa table de multiplication, de 1 à 10. Pour 7 :

\`\`\`texte
7 x 1 = 7
7 x 2 = 14
…
7 x 10 = 70
\`\`\``,
          exigences: 'Lire un entier et afficher exactement les dix lignes de sa table de multiplication.',
          codeDepart: lireEntier('n', 'Table de : '),
          verifier: toutes(
            sansErreur(),
            essais([7, 1, -3, 12].map((n) => ({ entrees: [String(n)], fin: table(n), seul: true }))),
          ),
          indices: [
            'Une boucle `for (int i = 1; i <= 10; i++)` fait exactement dix tours, avec `i` de 1 à 10.',
            'Dans la boucle, un seul `printf` avec trois `%d` : le nombre `n`, le compteur `i`, puis le produit `n * i`.',
          ],
          solution: C`#include <stdio.h>

int main(void)
{
    int n;

    printf("Table de : ");
    scanf("%d", &n);
    for (int i = 1; i <= 10; i++)
    {
        printf("%d x %d = %d\n", n, i, n * i);
    }
    return 0;
}`,
        },
        {
          texte: `La boucle \`while\` est utile quand on ne sait pas à l'avance combien de tours il faudra. Par exemple, pour lire des nombres jusqu'à ce que l'utilisateur tape 0 :

\`\`\`c
int n;

printf("Nombre (0 pour finir) : ");
scanf("%d", &n);
while (n != 0)
{
    // utiliser n…
    printf("Nombre (0 pour finir) : ");
    scanf("%d", &n);
}
\`\`\`

La valeur 0 sert de signal d'arrêt : on l'appelle une **sentinelle**. Remarquez que la lecture est écrite deux fois : avant la boucle, pour le premier nombre, et à la fin de chaque tour, pour le suivant.

Écrivez un programme qui lit des entiers jusqu'à la saisie de 0, puis affiche leur somme et le nombre de valeurs saisies (sans compter le 0). Pour 5, 4, 6 puis 0 :

\`\`\`texte
Somme : 15
Nombre de valeurs : 3
\`\`\``,
          exigences: 'Lire des entiers jusqu’à 0, puis afficher `Somme : …` et `Nombre de valeurs : …`.',
          codeDepart: C`#include <stdio.h>

int main(void)
{
    int n;

    printf("Nombre (0 pour finir) : ");
    scanf("%d", &n);

    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            essais(
              [
                { entrees: ['5', '4', '6', '0'], fin: ['Somme : 15', 'Nombre de valeurs : 3'] },
                { entrees: ['0'], fin: ['Somme : 0', 'Nombre de valeurs : 0'] },
                { entrees: ['-2', '7', '0'], fin: ['Somme : 5', 'Nombre de valeurs : 2'] },
                { entrees: ['10', '0'], fin: ['Somme : 10', 'Nombre de valeurs : 1'] },
              ],
              [[/Nombre de valeurs : 4/, 'Le 0 final ne compte pas : il signale seulement la fin de la saisie.']],
            ),
          ),
          indices: [
            'Avant la boucle, créez deux variables qui valent 0 : la somme et le compteur.',
            'Dans la boucle, ajoutez `n` à la somme et 1 au compteur, puis lisez le nombre suivant. Les deux lignes du résultat s’affichent après la boucle.',
          ],
          solution: C`#include <stdio.h>

int main(void)
{
    int n;
    int somme = 0;
    int compte = 0;

    printf("Nombre (0 pour finir) : ");
    scanf("%d", &n);
    while (n != 0)
    {
        somme = somme + n;
        compte = compte + 1;
        printf("Nombre (0 pour finir) : ");
        scanf("%d", &n);
    }
    printf("Somme : %d\n", somme);
    printf("Nombre de valeurs : %d\n", compte);
    return 0;
}`,
          puzzle: false,
        },
        {
          texte: `Il existe une troisième boucle, \`do … while\`, dont la condition est vérifiée **après** chaque tour. Son bloc est donc toujours exécuté au moins une fois. C'est la boucle idéale pour redemander une saisie tant qu'elle ne convient pas :

\`\`\`c
int age;

do
{
    printf("Votre âge : ");
    scanf("%d", &age);
} while (age < 0);
\`\`\`

Notez le point-virgule après la condition finale.

Écrivez un programme qui demande une note entre 0 et 20. Tant que la note est hors limites, il affiche \`Note invalide.\` et la redemande. Il affiche ensuite la note retenue. Pour 25, -1 puis 14 :

\`\`\`texte
Note : 25
Note invalide.
Note : -1
Note invalide.
Note : 14
Note enregistrée : 14
\`\`\``,
          exigences: 'Redemander la note tant qu’elle n’est pas entre 0 et 20 (avec `Note invalide.`), puis afficher `Note enregistrée : …`.',
          codeDepart: C`#include <stdio.h>

int main(void)
{
    int note;

    printf("Note : ");
    scanf("%d", &note);

    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            deroulement(/invalide|enregistrée/, [
              { entrees: ['25', '-1', '14'], messages: ['Note invalide.', 'Note invalide.', 'Note enregistrée : 14'] },
              { entrees: ['14'], messages: ['Note enregistrée : 14'] },
              { entrees: ['21', '0'], messages: ['Note invalide.', 'Note enregistrée : 0'] },
              { entrees: ['20'], messages: ['Note enregistrée : 20'] },
              { entrees: ['-5', '100', '-1', '7'], messages: ['Note invalide.', 'Note invalide.', 'Note invalide.', 'Note enregistrée : 7'] },
            ]),
          ),
          indices: [
            'Placez la question et le `scanf` dans un bloc `do { … } while (note < 0 || note > 20);`.',
            'Dans ce bloc, après le `scanf`, affichez `Note invalide.` seulement si la note est hors limites : un `if` avec la même condition.',
          ],
          solution: C`#include <stdio.h>

int main(void)
{
    int note;

    do
    {
        printf("Note : ");
        scanf("%d", &note);
        if (note < 0 || note > 20)
        {
            printf("Note invalide.\n");
        }
    } while (note < 0 || note > 20);
    printf("Note enregistrée : %d\n", note);
    return 0;
}`,
        },
      ],
    },
    {
      id: 'c-boucles-imbriquees',
      titre: 'Sortir d’une boucle, boucles imbriquées',
      outil: 'editeur',
      etapes: [
        {
          texte: `Parfois, on veut quitter une boucle avant la fin, dès qu'on a trouvé ce qu'on cherchait. L'instruction \`break\`, déjà vue avec \`switch\`, sert aussi à cela : elle fait sortir immédiatement de la boucle en cours.

\`\`\`c
for (int i = 1; i <= 100; i++)
{
    if (i * i > 50)
    {
        printf("%d est le premier entier dont le carré dépasse 50.\\n", i);
        break;
    }
}
\`\`\`

Sans le \`break\`, la boucle continuerait jusqu'à 100, et le message s'afficherait aussi pour 9, 10, 11…

Écrivez un programme qui lit un entier \`n\` supérieur ou égal à 2 et affiche son plus petit diviseur autre que 1. Un nombre \`d\` divise \`n\` quand \`n % d == 0\`. Pour 15 et 13 :

\`\`\`texte
Plus petit diviseur de 15 : 3
Plus petit diviseur de 13 : 13
\`\`\``,
          exigences: 'Lire `n` et afficher une seule ligne : `Plus petit diviseur de … : …`.',
          codeDepart: lireEntier('n', 'Nombre : '),
          verifier: toutes(
            sansErreur(),
            essais(
              [
                [15, 3],
                [13, 13],
                [2, 2],
                [49, 7],
                [1000, 2],
                [97, 97],
              ].map(([n, d]) => ({ entrees: [String(n)], fin: [`Plus petit diviseur de ${n} : ${d}`], seul: true })),
              [[/diviseur de \d+ : 1$/m, '1 divise tous les nombres : commencez la recherche à 2.']],
            ),
          ),
          indices: [
            'Essayez les diviseurs possibles un par un, avec une boucle `for` où `d` va de 2 à `n`.',
            'Dès que `n % d == 0`, affichez `d`, puis quittez la boucle avec `break` : les diviseurs suivants ne vous intéressent pas.',
          ],
          solution: C`#include <stdio.h>

int main(void)
{
    int n;

    printf("Nombre : ");
    scanf("%d", &n);
    for (int d = 2; d <= n; d++)
    {
        if (n % d == 0)
        {
            printf("Plus petit diviseur de %d : %d\n", n, d);
            break;
        }
    }
    return 0;
}`,
        },
        {
          texte: `Une boucle peut en contenir une autre : on parle de boucles **imbriquées**. À chaque tour de la boucle extérieure, la boucle intérieure fait tous ses tours.

\`\`\`c
for (int ligne = 1; ligne <= 2; ligne++)
{
    for (int col = 1; col <= 3; col++)
    {
        printf("(%d,%d) ", ligne, col);
    }
    printf("\\n");
}
\`\`\`

Ce programme affiche :

\`\`\`texte
(1,1) (1,2) (1,3)
(2,1) (2,2) (2,3)
\`\`\`

La boucle extérieure s'occupe des lignes ; pour chaque ligne, la boucle intérieure affiche les colonnes, puis le \`\\n\` termine la ligne. C'est la méthode de base pour dessiner avec du texte.

Écrivez un programme qui lit une largeur, puis une hauteur, et dessine un rectangle plein avec le caractère \`#\`. Pour une largeur de 5 et une hauteur de 3 :

\`\`\`texte
#####
#####
#####
\`\`\``,
          exigences: 'Lire la largeur puis la hauteur, et afficher exactement le rectangle de `#`.',
          codeDepart: C`#include <stdio.h>

int main(void)
{
    int largeur;
    int hauteur;

    printf("Largeur : ");
    scanf("%d", &largeur);
    printf("Hauteur : ");
    scanf("%d", &hauteur);

    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            essais(
              [
                [5, 3],
                [1, 1],
                [8, 2],
                [3, 4],
              ].map(([l, h]) => ({ entrees: [String(l), String(h)], fin: rectangle(l, h), seul: true })),
            ),
          ),
          indices: [
            'La boucle extérieure fait `hauteur` tours, un par ligne ; la boucle intérieure fait `largeur` tours, un par `#`.',
            'Après la boucle intérieure, mais toujours dans la boucle extérieure, affichez `\\n` pour passer à la ligne suivante.',
          ],
          solution: C`#include <stdio.h>

int main(void)
{
    int largeur;
    int hauteur;

    printf("Largeur : ");
    scanf("%d", &largeur);
    printf("Hauteur : ");
    scanf("%d", &hauteur);
    for (int ligne = 0; ligne < hauteur; ligne++)
    {
        for (int col = 0; col < largeur; col++)
        {
            printf("#");
        }
        printf("\n");
    }
    return 0;
}`,
          puzzle: false,
        },
        {
          texte: `Dans un rectangle, toutes les lignes ont la même longueur. Pour d'autres formes, la boucle intérieure dépend de la ligne en cours. Par exemple, pour que la ligne numéro \`ligne\` contienne \`ligne\` caractères, la boucle intérieure s'arrête à \`ligne\` :

\`\`\`c
for (int col = 1; col <= ligne; col++)
\`\`\`

Écrivez un programme qui lit un entier \`n\` et dessine un triangle de \`n\` lignes : la première contient une étoile \`*\`, la deuxième deux, et ainsi de suite. Pour 4 :

\`\`\`texte
*
**
***
****
\`\`\``,
          exigences: 'Lire `n` et afficher exactement le triangle de `n` lignes.',
          codeDepart: lireEntier('n', 'Nombre de lignes : '),
          verifier: toutes(
            sansErreur(),
            essais([4, 1, 6].map((n) => ({ entrees: [String(n)], fin: triangle(n), seul: true }))),
          ),
          indices: [
            'La boucle extérieure numérote les lignes de 1 à `n`.',
            'Pour la ligne numéro `ligne`, la boucle intérieure affiche `ligne` étoiles : `for (int col = 1; col <= ligne; col++)`.',
          ],
          solution: C`#include <stdio.h>

int main(void)
{
    int n;

    printf("Nombre de lignes : ");
    scanf("%d", &n);
    for (int ligne = 1; ligne <= n; ligne++)
    {
        for (int col = 1; col <= ligne; col++)
        {
            printf("*");
        }
        printf("\n");
    }
    return 0;
}`,
        },
        {
          texte: `Une dernière forme, un peu plus difficile : une pyramide centrée. Chaque ligne commence par des espaces, puis contient un nombre impair d'étoiles. Pour 3 :

\`\`\`texte
  *
 ***
*****
\`\`\`

Comptez sur ce dessin, pour la ligne numéro \`ligne\` (de 1 à \`n\`) :

- les espaces du début : 2, 1, puis 0, soit \`n - ligne\` ;
- les étoiles : 1, 3, puis 5, soit \`2 * ligne - 1\`.

Écrivez un programme qui lit \`n\` et dessine cette pyramide de \`n\` lignes. Chaque ligne demande cette fois **deux** boucles intérieures, l'une après l'autre : une pour les espaces, une pour les étoiles.`,
          exigences: 'Lire `n` et afficher exactement la pyramide de `n` lignes.',
          codeDepart: lireEntier('n', 'Nombre de lignes : '),
          verifier: toutes(
            sansErreur(),
            essais([3, 1, 5].map((n) => ({ entrees: [String(n)], fin: pyramide(n), seul: true }))),
          ),
          indices: [
            'Dans la boucle des lignes, la première boucle intérieure affiche `n - ligne` espaces avec `printf(" ")`.',
            'La seconde boucle intérieure affiche `2 * ligne - 1` étoiles ; la ligne se termine ensuite par `printf("\\n")`.',
          ],
          solution: C`#include <stdio.h>

int main(void)
{
    int n;

    printf("Nombre de lignes : ");
    scanf("%d", &n);
    for (int ligne = 1; ligne <= n; ligne++)
    {
        for (int i = 0; i < n - ligne; i++)
        {
            printf(" ");
        }
        for (int i = 0; i < 2 * ligne - 1; i++)
        {
            printf("*");
        }
        printf("\n");
    }
    return 0;
}`,
          puzzle: false,
        },
      ],
    },
    {
      id: 'c-projet-nombre-mystere',
      titre: 'Mini-projet : le nombre mystère',
      outil: 'editeur',
      etapes: [
        {
          texte: `Pour terminer ce chapitre, vous allez construire un jeu complet : le **nombre mystère**. Un premier joueur choisit un nombre secret, le second doit le deviner. À chaque proposition, le programme indique si le nombre mystère est plus grand ou plus petit.

Pour que le jeu puisse être testé, le programme lit d'abord le nombre secret, puis les propositions. À la fin de la page, vous verrez comment faire choisir le nombre par l'ordinateur.

Première version, avec une seule proposition. Le programme de l'éditeur lit déjà le nombre secret et la proposition. Complétez-le pour qu'il affiche l'un de ces trois messages :

\`\`\`texte
${PLUS_GRAND}
${PLUS_PETIT}
Trouvé !
\`\`\``,
          exigences: 'Comparer la proposition au nombre secret et afficher le message qui convient.',
          codeDepart: C`#include <stdio.h>

int main(void)
{
    int secret;
    int proposition;

    printf("Nombre secret : ");
    scanf("%d", &secret);
    printf("Votre proposition : ");
    scanf("%d", &proposition);

    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            essais(
              [
                { entrees: ['50', '30'], fin: [PLUS_GRAND] },
                { entrees: ['50', '70'], fin: [PLUS_PETIT] },
                { entrees: ['50', '50'], fin: ['Trouvé !'] },
                { entrees: ['1', '2'], fin: [PLUS_PETIT] },
                { entrees: ['100', '99'], fin: [PLUS_GRAND] },
              ].map((e) => ({ ...e, seul: true })),
            ),
          ),
          indices: [
            'Trois cas : `proposition < secret`, `proposition > secret`, et sinon le nombre est trouvé.',
            'Si la proposition est plus petite que le secret, le nombre mystère est **plus grand** : `if (proposition < secret)` affiche `Le nombre mystère est plus grand.`',
          ],
          solution: C`#include <stdio.h>

int main(void)
{
    int secret;
    int proposition;

    printf("Nombre secret : ");
    scanf("%d", &secret);
    printf("Votre proposition : ");
    scanf("%d", &proposition);
    if (proposition < secret)
    {
        printf("Le nombre mystère est plus grand.\n");
    }
    else if (proposition > secret)
    {
        printf("Le nombre mystère est plus petit.\n");
    }
    else
    {
        printf("Trouvé !\n");
    }
    return 0;
}`,
          puzzle: false,
        },
        {
          texte: `Pour que le joueur puisse proposer plusieurs nombres, placez la lecture de la proposition et les indices dans une boucle, qui continue tant que le nombre n'est pas trouvé. Comptez aussi les essais : une fois le nombre trouvé, le programme affiche \`Trouvé !\`, puis le nombre d'essais.

Pour le nombre secret 50, puis les propositions 25, 75 et 50 :

\`\`\`texte
Nombre secret : 50
Votre proposition : 25
${PLUS_GRAND}
Votre proposition : 75
${PLUS_PETIT}
Votre proposition : 50
Trouvé !
Nombre d'essais : 3
\`\`\`

Quelle boucle choisir ? Le joueur propose au moins un nombre, et on ne sait pas combien d'essais il lui faudra : \`do … while\` convient bien.`,
          exigences: 'Redemander une proposition jusqu’à ce que le nombre soit trouvé, avec un indice à chaque erreur, puis afficher `Trouvé !` et `Nombre d\'essais : …`.',
          verifier: toutes(
            sansErreur(),
            deroulement(
              MESSAGES_JEU,
              [
                testPartie(50, [25, 75, 50], null),
                testPartie(7, [7], null),
                testPartie(10, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], null),
                testPartie(99, [100, 98, 99], null),
              ],
              [[/plus grand[\s\S]*Trouvé[\s\S]*Votre proposition/, 'Le jeu continue après `Trouvé !` : vérifiez la condition de votre boucle.']],
            ),
          ),
          indices: [
            'Placez la lecture de la proposition et les indices dans un bloc `do { … } while (proposition != secret);`.',
            'Créez `int essais = 0;` avant la boucle et augmentez-le de 1 à chaque proposition. `Trouvé !` et le nombre d’essais s’affichent après la boucle.',
          ],
          solution: C`#include <stdio.h>

int main(void)
{
    int secret;
    int proposition;
    int essais = 0;

    printf("Nombre secret : ");
    scanf("%d", &secret);
    do
    {
        printf("Votre proposition : ");
        scanf("%d", &proposition);
        essais++;
        if (proposition < secret)
        {
            printf("Le nombre mystère est plus grand.\n");
        }
        else if (proposition > secret)
        {
            printf("Le nombre mystère est plus petit.\n");
        }
    } while (proposition != secret);
    printf("Trouvé !\n");
    printf("Nombre d'essais : %d\n", essais);
    return 0;
}`,
          puzzle: false,
        },
        {
          texte: `Pour rendre le jeu plus intéressant, le joueur n'a plus droit qu'à **5 essais**. S'il trouve, le programme affiche \`Trouvé !\` et le nombre d'essais, comme avant. Chaque proposition fausse reçoit son indice, y compris la cinquième ; après celle-ci, le programme s'arrête et dévoile le nombre :

\`\`\`texte
Perdu ! Le nombre mystère était 50.
\`\`\`

La boucle peut maintenant s'arrêter pour deux raisons : le nombre est trouvé, ou les essais sont épuisés. Vous pouvez réunir les deux dans la condition de la boucle (avec \`&&\`), ou bien sortir avec \`break\` dès que le nombre est trouvé. Après la boucle, un \`if\` permet de savoir laquelle des deux raisons l'a arrêtée.

Pensez à définir le nombre maximal d'essais avec une constante, par exemple \`MAX_ESSAIS\` : il sera ainsi facile à modifier.`,
          exigences: 'Limiter le jeu à 5 essais ; après 5 propositions fausses, afficher `Perdu ! Le nombre mystère était ….`',
          verifier: toutes(
            sansErreur(),
            deroulement(MESSAGES_JEU, [
              testPartie(50, [25, 75, 50], 5),
              testPartie(50, [10, 20, 30, 40, 50], 5),
              testPartie(50, [10, 20, 30, 40, 45], 5),
              testPartie(7, [1, 9, 2, 8, 3], 5),
              testPartie(3, [3], 5),
            ]),
          ),
          indices: [
            'Ajoutez une seconde condition à la boucle : elle continue tant que le nombre n’est pas trouvé **et** que `essais < MAX_ESSAIS`.',
            'Après la boucle, testez `proposition == secret` : si c’est vrai, affichez `Trouvé !` et le nombre d’essais ; sinon, le message `Perdu !`.',
          ],
          solution: C`#include <stdio.h>

int main(void)
{
    const int MAX_ESSAIS = 5;
    int secret;
    int proposition;
    int essais = 0;

    printf("Nombre secret : ");
    scanf("%d", &secret);
    do
    {
        printf("Votre proposition : ");
        scanf("%d", &proposition);
        essais++;
        if (proposition < secret)
        {
            printf("Le nombre mystère est plus grand.\n");
        }
        else if (proposition > secret)
        {
            printf("Le nombre mystère est plus petit.\n");
        }
    } while (proposition != secret && essais < MAX_ESSAIS);
    if (proposition == secret)
    {
        printf("Trouvé !\n");
        printf("Nombre d'essais : %d\n", essais);
    }
    else
    {
        printf("Perdu ! Le nombre mystère était %d.\n", secret);
    }
    return 0;
}`,
          puzzle: false,
        },
        {
          texte: `Bravo ! Votre jeu est complet. Il ne reste qu'un détail pour y jouer seul : faire choisir le nombre secret par l'ordinateur.

La bibliothèque standard fournit \`rand()\`, déclarée dans \`<stdlib.h>\`. Elle renvoie un entier **pseudo-aléatoire** : il semble pris au hasard, mais il est calculé à partir d'une valeur de départ. Pour obtenir une suite différente à chaque lancement, on choisit cette valeur de départ d'après l'heure actuelle, une seule fois au début du programme, avec \`srand(time(NULL))\` (\`time\` vient de \`<time.h>\`) :

\`\`\`c
srand(time(NULL));
int secret = rand() % 100 + 1;
\`\`\`

\`rand() % 100\` donne un reste entre 0 et 99 ; en ajoutant 1, on obtient un nombre entre 1 et 100.

L'éditeur contient votre jeu, modifié pour tirer le nombre au hasard, avec 7 essais. Exécutez-le et cherchez le nombre. Avec la bonne méthode, 7 essais suffisent toujours : proposez à chaque fois le milieu de l'intervalle qui reste possible.`,
          codeDepart: C`#include <stdio.h>
#include <stdlib.h>
#include <time.h>

int main(void)
{
    const int MAX_ESSAIS = 7;
    int proposition;
    int essais = 0;

    srand(time(NULL));
    int secret = rand() % 100 + 1;
    printf("J'ai choisi un nombre entre 1 et 100.\n");
    do
    {
        printf("Votre proposition : ");
        scanf("%d", &proposition);
        essais++;
        if (proposition < secret)
        {
            printf("Le nombre mystère est plus grand.\n");
        }
        else if (proposition > secret)
        {
            printf("Le nombre mystère est plus petit.\n");
        }
    } while (proposition != secret && essais < MAX_ESSAIS);
    if (proposition == secret)
    {
        printf("Trouvé !\n");
        printf("Nombre d'essais : %d\n", essais);
    }
    else
    {
        printf("Perdu ! Le nombre mystère était %d.\n", secret);
    }
    return 0;
}
`,
        },
      ],
    },
  ],
};

export const chapitresConstruire0102: Chapitre[] = [chapitrePremiersProgrammes, chapitreDeciderRepeter];

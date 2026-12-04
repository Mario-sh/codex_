import type { Chapitre, ResultatCapture, Verificateur } from '../types';
import { codeUtile, codeUtilise, echec, interditesHorsMain, premiereErreurCompilation, regle, reussi, toutes } from '../verifs';

/**
 * Piscine, jours 01 et 02.
 * Jour 01 : boucles, boucles imbriquées et combinaisons, avec write() pour seul outil d'affichage.
 * Jour 02 : fonctions qui renvoient une valeur, récursivité, conventions de la piscine
 * (0 ou -1 pour signaler un cas impossible).
 */

/** Comme au jour 00 : seul write() est autorisé pour afficher. */
const SEULEMENT_WRITE = interditesHorsMain(['printf', 'puts', 'putchar', 'fputs', 'fprintf', 'putc'], 'seule `write` est autorisée');

/** Le code sans ses commentaires : un commentaire ne doit pas faire refuser un exercice. */
const sansCommentaires = (code: string) => code.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');

// ——— Codes de départ ———

const PUTCHAR = `#include <unistd.h>

void ft_putchar(char c)
{
    write(1, &c, 1);
}
`;

/** Exercice d'affichage : ft_putchar, une éventuelle fonction fournie, la fonction à écrire et un petit main. */
function departAffichage(signature: string, essai: string, fourni = ''): string {
  return `${PUTCHAR}\n${fourni}${signature}\n{\n    \n}\n\nint main(void)\n{\n    ${essai};\n    ft_putchar('\\n');\n    return 0;\n}\n`;
}

/** Exercice qui renvoie une valeur : la fonction à écrire et un main qui affiche quelques résultats avec printf. */
function departValeur(signature: string, essais: string[], fourni = ''): string {
  const lignes = essais.map((e) => `    printf("${e} = %d\\n", ${e});`).join('\n');
  return `#include <stdio.h>\n\n${fourni}${signature}\n{\n    return 0;\n}\n\nint main(void)\n{\n${lignes}\n    return 0;\n}\n`;
}

// ——— Lecture du code de l'élève ———

/** Position de l'accolade qui ferme le bloc ouvert à la position `ouverture`. */
function finDeBloc(code: string, ouverture: number): number {
  let profondeur = 0;
  for (let i = ouverture; i < code.length; i++) {
    if (code[i] === '{') profondeur++;
    else if (code[i] === '}' && --profondeur === 0) return i;
  }
  return code.length;
}

/** Le corps de la fonction `nom`, sans commentaires ni chaînes, ou null si elle n'est pas définie. */
function corpsDe(code: string, nom: string): string | null {
  const utile = codeUtile(code, 'c');
  const definition = new RegExp(`\\b${nom}\\s*\\([^)]*\\)\\s*\\{`).exec(utile);
  if (!definition) return null;
  const ouverture = definition.index + definition[0].length - 1;
  return utile.slice(ouverture + 1, finDeBloc(utile, ouverture));
}

/** Le code sans le corps de main : ce que l'élève écrit pour ses essais ne compte pas. */
function horsMain(code: string): string {
  const utile = codeUtile(code, 'c');
  const definition = /\bmain\s*\([^)]*\)\s*\{/.exec(utile);
  if (!definition) return utile;
  const ouverture = definition.index + definition[0].length - 1;
  return utile.slice(0, ouverture) + utile.slice(finDeBloc(utile, ouverture) + 1);
}

const BOUCLE = /\b(for|while)\b/;
const appelDe = (nom: string) => new RegExp(`\\b${nom}\\s*\\(`);

function introuvable(nom: string): string {
  return `La définition de \`${nom}\` est introuvable. Vérifiez son nom et son prototype.`;
}

/** Version itérative : une boucle, et pas d'appel de la fonction à elle-même. */
function versionIterative(nom: string): Verificateur {
  return regle((ctx) => {
    const corps = corpsDe(ctx.code, nom);
    if (corps === null) return introuvable(nom);
    if (appelDe(nom).test(corps)) {
      return `Cette version doit être itérative : \`${nom}\` ne doit pas s'appeler elle-même. La version récursive viendra à la page suivante.`;
    }
    if (!BOUCLE.test(corps)) return `Utilisez une boucle (\`while\` ou \`for\`) dans \`${nom}\`.`;
    return null;
  });
}

/** Version récursive : aucune boucle (hors main), et la fonction s'appelle elle-même. */
function versionRecursive(nom: string): Verificateur {
  return regle((ctx) => {
    const corps = corpsDe(ctx.code, nom);
    if (corps === null) return introuvable(nom);
    if (BOUCLE.test(horsMain(ctx.code))) {
      return `Les boucles (\`for\`, \`while\`) sont interdites dans cet exercice : \`${nom}\` doit obtenir son résultat en s'appelant elle-même.`;
    }
    if (!appelDe(nom).test(corps)) return `\`${nom}\` doit s'appeler elle-même : c'est le principe d'une fonction récursive.`;
    return null;
  });
}

/** Une fonction qui renvoie un résultat ne l'affiche pas. */
function rienAfficher(nom: string): Verificateur {
  return regle((ctx) => {
    const corps = corpsDe(ctx.code, nom);
    if (corps !== null && /\b(printf|puts|putchar|write|ft_putchar|ft_putnbr)\s*\(/.test(corps)) {
      return `\`${nom}\` ne doit rien afficher : elle transmet son résultat avec \`return\`. Gardez \`printf\` pour vos essais, dans \`main\`.`;
    }
    return null;
  });
}

// ——— Moulinette détaillée ———

/** Un appel testé par la moulinette. */
interface Cas {
  /** L'appel, tel qu'il est écrit dans le programme de test et montré à l'élève : ft_sqrt(16). */
  appel: string;
  /** Ce que la fonction doit afficher, ou la valeur qu'elle doit renvoyer. */
  attendu: string;
  /** Rappel ajouté au message d'échec de ce cas (une convention, un cas limite). */
  note?: string;
}

interface Conseils {
  /** Ajouté quand la fonction ne rend pas la main. */
  siTropLong?: string;
  /** Ajouté quand la fonction fait planter le programme. */
  siPlantage?: string;
}

/**
 * Marque écrite par le programme de test après chaque cas, comme le « $ » de cat -e :
 * on sait ainsi où s'arrête chaque test, même si la fonction affiche un retour à la ligne.
 */
const MARQUE = '$';

/** Montre les caractères invisibles d'un affichage. */
function visible(texte: string): string {
  return texte.replace(/\n/g, '\\n').replace(/\t/g, '\\t');
}

function extraitAvant(texte: string, fin: number): string {
  if (fin <= 28) return texte.slice(0, fin);
  let debut = fin - 28;
  const espace = texte.indexOf(' ', debut);
  if (espace !== -1 && espace < fin - 6) debut = espace + 1;
  return `…${texte.slice(debut, fin)}`;
}

function extraitApres(texte: string, debut: number): string {
  if (texte.length - debut <= 28) return texte.slice(debut);
  let fin = debut + 28;
  const espace = texte.lastIndexOf(' ', fin);
  if (espace > debut + 6) fin = espace;
  return `${texte.slice(debut, fin).replace(/,$/, '')}…`;
}

/** Compare ce qu'une fonction d'affichage a écrit à ce qui est attendu. Renvoie null si tout est bon. */
function ecartAffichage(appel: string, attendu: string, obtenu: string): string | null {
  if (obtenu === attendu) return null;
  const test = `Test \`${appel}\` :`;
  if (obtenu === '') return `${test} votre fonction n'affiche rien. On attend « ${extraitApres(attendu, 0)} ».`;
  if (obtenu.includes('\n')) {
    return `${test} votre fonction affiche un retour à la ligne, que la consigne ne demande pas. C'est le programme de test qui passe à la ligne entre deux tests.`;
  }
  if (/[\x00-\x1f\x7f]/.test(obtenu)) {
    return `${test} votre fonction affiche des caractères invisibles. Pour afficher le chiffre 7, il faut afficher le caractère \`'7'\`, c'est-à-dire \`ft_putchar('0' + 7)\`, et non \`ft_putchar(7)\`.`;
  }
  if (attendu.length <= 40 && obtenu.length <= 40) return `${test} on attend « ${attendu} », votre fonction affiche « ${obtenu} ».`;
  let k = 0;
  while (k < attendu.length && k < obtenu.length && attendu[k] === obtenu[k]) k++;
  if (k === attendu.length) {
    return `${test} après « ${extraitAvant(attendu, k)} », plus rien ne doit s'afficher, mais votre fonction affiche encore « ${extraitApres(obtenu, k)} ».`;
  }
  if (k === obtenu.length) {
    // obtenu n'est pas vide (cas traité plus haut) : k vaut au moins 1.
    return `${test} votre fonction s'arrête trop tôt. Après « ${extraitAvant(attendu, k)} », on attend encore « ${extraitApres(attendu, k)} ».`;
  }
  // Dans une liste « 012, 013, … », l'écart est montré à partir du début de l'élément où il se trouve.
  if (attendu.includes(', ')) {
    const separateur = attendu.lastIndexOf(', ', k - 2);
    k = separateur === -1 ? 0 : separateur + 2;
  }
  const apres = k === 0 ? 'dès le début, ' : `après « ${extraitAvant(attendu, attendu.includes(', ') ? k - 2 : k)} », `;
  return `${test} ${apres}on attend « ${extraitApres(attendu, k)} », mais votre fonction affiche « ${extraitApres(obtenu, k)} ».`;
}

/** Compare la valeur renvoyée (affichée par le programme de test) à celle attendue. */
function ecartValeur(appel: string, attendu: string, obtenu: string): string | null {
  if (obtenu === attendu) return null;
  const morceaux = /^([\s\S]*?)(-?\d+)$/.exec(obtenu);
  const test = `Test \`${appel}\` :`;
  if (!morceaux) return `${test} on attend ${attendu}, votre fonction donne « ${visible(obtenu)} ».`;
  if (morceaux[1] !== '') {
    return `${test} votre fonction affiche « ${visible(morceaux[1])} ». Elle ne doit rien afficher : elle transmet son résultat avec \`return\`.`;
  }
  return `${test} on attend ${attendu}, votre fonction renvoie ${morceaux[2]}.`;
}

function testInacheve(c: Cas, r: ResultatCapture, conseils: Conseils): string {
  const test = `\`${c.appel}\``;
  if (r.tropLong) {
    const conseil = conseils.siTropLong ? ` ${conseils.siTropLong}` : '';
    return `Test ${test} : votre fonction ne rend pas la main, et la moulinette l'a arrêtée au bout de quelques secondes. Y a-t-il une boucle infinie ?${conseil}`;
  }
  if (r.issue.statut === 'erreur') {
    const conseil = conseils.siPlantage ? ` ${conseils.siPlantage}` : '';
    return `Votre fonction fait planter le test ${test}${r.issue.message ? ` : ${r.issue.message}` : '.'}${conseil}`;
  }
  return `Le test ${test} ne s'est pas terminé : votre fonction a interrompu le programme.`;
}

/**
 * Variante locale de moulinette() (verifs.ts), construite de la même façon (#define main, #line…),
 * mais dont les messages disent précisément quel cas échoue :
 * - un affichage long (les combinaisons) est comparé caractère par caractère, et on montre l'endroit de l'écart ;
 * - si la fonction tourne sans fin ou plante, on sait pendant quel test, grâce à la marque écrite après chaque cas.
 */
function moulinetteCas(genre: 'affichage' | 'valeur', prototype: string, cas: Cas[], conseils: Conseils = {}): Verificateur {
  const appels = cas.map((c) =>
    genre === 'affichage' ? `    ${c.appel};\n    write(1, "${MARQUE}\\n", 2);` : `    printf("%d${MARQUE}\\n", ${c.appel});`,
  );
  const tests = `#include <unistd.h>\n#include <stdio.h>\n${prototype}\n\nint main(void)\n{\n${appels.join('\n')}\n    return 0;\n}\n`;
  return async (ctx) => {
    const source = `#define main ldc_main_eleve\n#line 1 "main.c"\n${ctx.code}\n#undef main\n${tests}`;
    const r = await ctx.executer(source, []);
    if (r.issue.statut === 'erreur-compilation') {
      return echec(`La moulinette n'arrive pas à compiler votre code : « ${premiereErreurCompilation(r.erreur)} »`);
    }
    const morceaux = r.sortie.split(`${MARQUE}\n`);
    for (let i = 0; i < cas.length; i++) {
      const c = cas[i];
      if (i >= morceaux.length - 1) return echec(testInacheve(c, r, conseils));
      const ecart = genre === 'affichage' ? ecartAffichage(c.appel, c.attendu, morceaux[i]) : ecartValeur(c.appel, c.attendu, morceaux[i]);
      if (ecart) return echec(c.note ? `${ecart} ${c.note}` : ecart);
    }
    return reussi;
  };
}

const testsAffichage = (prototype: string, cas: Cas[], conseils?: Conseils) => moulinetteCas('affichage', prototype, cas, conseils);
const testsValeurs = (prototype: string, cas: Cas[], conseils?: Conseils) => moulinetteCas('valeur', prototype, cas, conseils);

// ——— Résultats attendus des combinaisons ———

/** Les combinaisons de n chiffres différents, dans l'ordre croissant, séparées par « , ». */
function combinaisons(n: number): string {
  const resultat: string[] = [];
  const completer = (debut: number, prefixe: string) => {
    if (prefixe.length === n) {
      resultat.push(prefixe);
      return;
    }
    for (let d = debut; d <= 9; d++) completer(d + 1, prefixe + d);
  };
  completer(0, '');
  return resultat.join(', ');
}

/** Les paires « 00 01, 00 02, …, 98 99 » de ft_print_comb2. */
function paires(): string {
  const deuxChiffres = (x: number) => String(x).padStart(2, '0');
  const resultat: string[] = [];
  for (let a = 0; a <= 98; a++) for (let b = a + 1; b <= 99; b++) resultat.push(`${deuxChiffres(a)} ${deuxChiffres(b)}`);
  return resultat.join(', ');
}

// ——— Cas de test partagés entre versions itérative et récursive ———

const NOTE_FACTORIELLE_NEGATIVE = 'Pour un nombre négatif, la fonction renvoie 0.';

function casFactorielle(nom: string): Cas[] {
  const c = (nb: string, attendu: string, note?: string): Cas => ({ appel: `${nom}(${nb})`, attendu, note });
  return [
    c('0', '1', 'Par convention, 0! = 1.'),
    c('1', '1'),
    c('2', '2'),
    c('3', '6'),
    c('5', '120'),
    c('10', '3628800'),
    c('12', '479001600'),
    c('-1', '0', NOTE_FACTORIELLE_NEGATIVE),
    c('-5', '0', NOTE_FACTORIELLE_NEGATIVE),
    c('-2147483648', '0', NOTE_FACTORIELLE_NEGATIVE),
  ];
}

const NOTE_EXPOSANT_NEGATIF = 'Avec un exposant négatif, la fonction renvoie 0.';

function casPuissance(nom: string): Cas[] {
  const c = (nb: string, power: string, attendu: string, note?: string): Cas => ({ appel: `${nom}(${nb}, ${power})`, attendu, note });
  return [
    c('2', '0', '1', 'Tout nombre puissance 0 vaut 1.'),
    c('0', '0', '1', 'Par convention, 0 puissance 0 vaut 1.'),
    c('5', '1', '5'),
    c('2', '10', '1024'),
    c('3', '4', '81'),
    c('-2', '3', '-8'),
    c('-3', '2', '9'),
    c('0', '5', '0'),
    c('10', '9', '1000000000'),
    c('2', '-1', '0', NOTE_EXPOSANT_NEGATIF),
    c('5', '-3', '0', NOTE_EXPOSANT_NEGATIF),
    c('0', '-2', '0', NOTE_EXPOSANT_NEGATIF),
  ];
}

const RECURSION_SANS_FIN = "Vérifiez que chaque appel se rapproche d'un cas de base, y compris pour un nombre négatif.";

// ——— Solutions réutilisées dans les codes de départ ———

const SOLUTION_TWO_DIGITS = `void ft_print_two_digits(int n)
{
    ft_putchar('0' + n / 10);
    ft_putchar('0' + n % 10);
}`;

const SOLUTION_IS_PRIME = `int ft_is_prime(int nb)
{
    int d;

    if (nb < 2)
        return 0;
    d = 2;
    while (d <= nb / d)
    {
        if (nb % d == 0)
            return 0;
        d++;
    }
    return 1;
}`;

export const chapitresJours0102: Chapitre[] = [
  {
    titre: 'Jour 01 : boucles et combinaisons',
    pages: [
      {
        id: 'ft-print-reverse-alphabet',
        titre: 'ft_print_reverse_alphabet',
        outil: 'editeur',
        etapes: [
          {
            texte: `Une boucle peut aussi compter à rebours : on part de la dernière valeur et on retire 1 à chaque tour.

\`\`\`c
char c;

c = '5';
while (c > '0')
{
    ft_putchar(c);
    c--;
}
\`\`\`

Ce code affiche \`54321\`. L'écriture \`c--\` est un raccourci pour \`c = c - 1\` ; de la même façon, \`c++\` signifie \`c = c + 1\`. Ces raccourcis fonctionnent sur un \`int\` comme sur un \`char\`, puisqu'un caractère est un nombre.

Regardez bien la condition : avec \`c > '0'\`, la boucle s'arrête avant d'afficher \`0\`. Pour l'inclure, il faudrait écrire \`c >= '0'\`. Un tour de trop ou de moins, au début ou à la fin d'une boucle, est une erreur très fréquente : vérifiez toujours la première et la dernière valeur.

**Exercice ft_print_reverse_alphabet.** Écrivez une fonction qui affiche l'alphabet en minuscules dans l'ordre inverse, de \`z\` à \`a\`, sur une seule ligne et sans retour à la ligne.

\`\`\`c
void ft_print_reverse_alphabet(void);
\`\`\`

> Fonction autorisée : \`write\`. Les lettres doivent être produites par une boucle.`,
            exigences: 'Afficher `zyxwvutsrqponmlkjihgfedcba` avec une boucle, sans retour à la ligne.',
            codeDepart: departAffichage('void ft_print_reverse_alphabet(void)', 'ft_print_reverse_alphabet()'),
            verifier: toutes(
              SEULEMENT_WRITE,
              regle((ctx) => (/zyx/i.test(sansCommentaires(ctx.code)) ? "L'alphabet doit être produit par une boucle, et non écrit lettre par lettre." : null)),
              codeUtilise(BOUCLE, 'Utilisez une boucle pour produire les lettres une à une.'),
              testsAffichage('void ft_print_reverse_alphabet(void);', [
                { appel: 'ft_print_reverse_alphabet()', attendu: 'zyxwvutsrqponmlkjihgfedcba' },
              ]),
            ),
            indices: [
              "Partez d'une variable `lettre` qui vaut `'z'`, et reculez d'une lettre à chaque tour avec `lettre--`.",
              "La lettre `'a'` doit encore être affichée : la boucle continue tant que `lettre >= 'a'`.",
            ],
            solution: `void ft_print_reverse_alphabet(void)
{
    char lettre;

    lettre = 'z';
    while (lettre >= 'a')
    {
        ft_putchar(lettre);
        lettre--;
    }
}`,
          },
        ],
      },
      {
        id: 'ft-print-numbers',
        titre: 'ft_print_numbers',
        outil: 'editeur',
        etapes: [
          {
            texte: `Vous connaissez la boucle \`while\`. Le C propose aussi la boucle \`for\`, qui rassemble sur une seule ligne les trois éléments d'une boucle qui compte :

\`\`\`c
for (i = 0; i < 3; i++)
{
    ft_putchar('*');
}
\`\`\`

1. \`i = 0\` : l'initialisation, exécutée une seule fois, avant le premier tour ;
2. \`i < 3\` : la condition, vérifiée avant chaque tour ;
3. \`i++\` : la mise à jour, exécutée à la fin de chaque tour.

Cette boucle affiche \`***\`. Elle fait exactement la même chose que :

\`\`\`c
i = 0;
while (i < 3)
{
    ft_putchar('*');
    i++;
}
\`\`\`

> À l'école 42, la norme interdit \`for\` et impose \`while\`. Le langage C accepte les deux, et ce cours aussi : choisissez la forme qui vous paraît la plus claire.`,
            codeDepart: departAffichage('void ft_print_numbers(void)', 'ft_print_numbers()'),
            qcm: {
              question: `Combien d'étoiles affiche cette boucle ?

\`\`\`c
for (i = 0; i <= 3; i++)
    ft_putchar('*');
\`\`\``,
              choix: ['3', '4', '5'],
              bonne: 1,
              explication:
                "`i` prend les valeurs 0, 1, 2 et 3 : quatre tours. Avec `i < 3`, il n'y en aurait que trois. Une boucle qui part de 0 avec la condition `i < n` fait exactement `n` tours.",
            },
          },
          {
            texte: `Pour afficher un chiffre avec \`ft_putchar\`, il faut lui donner le **caractère** du chiffre, et non le nombre lui-même. Les caractères \`'0'\` à \`'9'\` ont des codes qui se suivent : \`'0'\` vaut 48, \`'1'\` vaut 49, et ainsi de suite jusqu'à \`'9'\`, qui vaut 57. On obtient donc le caractère du chiffre \`d\` en ajoutant \`d\` à \`'0'\` :

\`\`\`c
ft_putchar('0' + 7);   /* affiche 7 : 48 + 7 = 55, le code de '7' */
ft_putchar(7);         /* n'affiche rien de lisible : le code 7 est un caractère de contrôle */
\`\`\`

**Exercice ft_print_numbers.** Écrivez une fonction qui affiche tous les chiffres, de \`0\` à \`9\`, dans l'ordre croissant, sur une seule ligne et sans retour à la ligne.

\`\`\`c
void ft_print_numbers(void);
\`\`\`

> Fonction autorisée : \`write\`. Les chiffres doivent être produits par une boucle.`,
            exigences: 'Afficher `0123456789` avec une boucle, sans retour à la ligne.',
            verifier: toutes(
              SEULEMENT_WRITE,
              regle((ctx) => (/0123/.test(sansCommentaires(ctx.code)) ? 'Les chiffres doivent être produits par une boucle, et non écrits un par un.' : null)),
              codeUtilise(BOUCLE, 'Utilisez une boucle pour produire les chiffres un à un.'),
              testsAffichage('void ft_print_numbers(void);', [{ appel: 'ft_print_numbers()', attendu: '0123456789' }]),
            ),
            indices: [
              'Utilisez une boucle `for` sur un entier `i` qui va de 0 à 9.',
              "À chaque tour, affichez le caractère `'0' + i`. Pour que 9 soit affiché, la condition doit être `i <= 9` (ou `i < 10`).",
            ],
            solution: `void ft_print_numbers(void)
{
    int i;

    for (i = 0; i <= 9; i++)
    {
        ft_putchar('0' + i);
    }
}`,
          },
        ],
      },
      {
        id: 'ft-print-comb',
        titre: 'ft_print_comb',
        outil: 'editeur',
        etapes: [
          {
            texte: `Une boucle peut en contenir une autre : on parle de boucles **imbriquées**. À chaque tour de la boucle extérieure, la boucle intérieure s'exécute en entier, depuis le début.

\`\`\`c
char a;
char b;

for (a = '1'; a <= '3'; a++)
{
    for (b = '1'; b <= '3'; b++)
    {
        ft_putchar(a);
        ft_putchar(b);
        ft_putchar(' ');
    }
}
\`\`\`

Ce code affiche toutes les paires possibles : \`11 12 13 21 22 23 31 32 33\`. Quand \`a\` vaut \`'1'\`, \`b\` prend les valeurs \`'1'\`, \`'2'\` et \`'3'\` ; puis \`a\` passe à \`'2'\`, et \`b\` repart de \`'1'\`.

La valeur de départ de la boucle intérieure peut dépendre de la variable de la boucle extérieure. C'est ce qui permet d'éviter les doublons : la paire \`21\` contient les mêmes chiffres que \`12\`, dans l'autre sens.`,
            codeDepart: departAffichage('void ft_print_comb(void)', 'ft_print_comb()'),
            qcm: {
              question: "Qu'affiche ce code si l'on remplace la première ligne de la boucle intérieure par `for (b = a + 1; b <= '3'; b++)` ?",
              choix: ['`11 12 13 21 22 23 31 32 33`', '`12 13 23`', '`12 23`', '`21 31 32`'],
              bonne: 1,
              explication:
                "`b` part toujours juste après `a`. Pour `a = '1'`, `b` vaut `'2'` puis `'3'` ; pour `a = '2'`, `b` vaut seulement `'3'` ; pour `a = '3'`, la boucle intérieure ne fait aucun tour. Chaque paire n'apparaît qu'une fois, avec ses chiffres dans l'ordre croissant.",
            },
          },
          {
            texte: `**Exercice ft_print_comb.** Écrivez une fonction qui affiche, dans l'ordre croissant, toutes les combinaisons de trois chiffres différents. Chaque combinaison est écrite avec ses chiffres dans l'ordre croissant :

\`\`\`texte
012, 013, 014, 015, 016, 017, 018, 019, 023, 024, ..., 689, 789
\`\`\`

- \`987\` n'apparaît pas : c'est la même combinaison que \`789\` ;
- \`001\` n'apparaît pas non plus : les trois chiffres doivent être différents ;
- les combinaisons sont séparées par une virgule suivie d'un espace, et rien ne suit la dernière, \`789\`.

\`\`\`c
void ft_print_comb(void);
\`\`\`

> Fonction autorisée : \`write\`. Il y a 120 combinaisons : elles doivent être produites par des boucles.`,
            exigences: 'Afficher les 120 combinaisons, de `012` à `789`, séparées par `, `, sans rien après `789`.',
            verifier: toutes(
              SEULEMENT_WRITE,
              codeUtilise(BOUCLE, 'Utilisez des boucles imbriquées pour produire les combinaisons.'),
              testsAffichage('void ft_print_comb(void);', [{ appel: 'ft_print_comb()', attendu: combinaisons(3) }]),
            ),
            indices: [
              'Trois boucles imbriquées, une par chiffre : `a`, puis `b` qui part de `a + 1`, puis `c` qui part de `b + 1`.',
              "Affichez `, ` après chaque combinaison, sauf après la dernière. Une seule combinaison commence par `'7'` : `789`, justement la dernière.",
              `Le squelette des boucles :

\`\`\`c
for (a = '0'; a <= '7'; a++)
    for (b = a + 1; b <= '8'; b++)
        for (c = b + 1; c <= '9'; c++)
\`\`\``,
            ],
            solution: `void ft_print_comb(void)
{
    char a;
    char b;
    char c;

    for (a = '0'; a <= '7'; a++)
        for (b = a + 1; b <= '8'; b++)
            for (c = b + 1; c <= '9'; c++)
            {
                ft_putchar(a);
                ft_putchar(b);
                ft_putchar(c);
                if (a != '7')
                    write(1, ", ", 2);
            }
}`,
          },
        ],
      },
      {
        id: 'ft-print-comb2',
        titre: 'ft_print_comb2',
        outil: 'editeur',
        etapes: [
          {
            texte: `La division entre deux entiers donne un résultat entier : ce qui suivrait la virgule est perdu. L'opérateur \`%\` (modulo) donne le reste de cette division.

\`\`\`c
47 / 10    /* vaut 4 : le chiffre des dizaines */
47 % 10    /* vaut 7 : le chiffre des unités */
7 / 10     /* vaut 0 */
7 % 10     /* vaut 7 */
\`\`\`

Ces deux opérations permettent de découper un nombre en chiffres. Pour un nombre \`n\` compris entre 0 et 99, \`n / 10\` est le chiffre des dizaines et \`n % 10\` celui des unités.

**Exercice ft_print_two_digits.** Avant l'exercice de la piscine, écrivez une fonction utilitaire qui affiche un nombre compris entre 0 et 99 sur deux chiffres exactement : \`7\` s'affiche \`07\`, \`42\` s'affiche \`42\`.

\`\`\`c
void ft_print_two_digits(int n);
\`\`\`

> Fonction autorisée : \`write\`. Cette fonction vous servira à l'étape suivante.`,
            exigences: '`ft_print_two_digits(7)` affiche `07`, `ft_print_two_digits(42)` affiche `42`.',
            codeDepart: departAffichage('void ft_print_two_digits(int n)', 'ft_print_two_digits(7)'),
            verifier: toutes(
              SEULEMENT_WRITE,
              testsAffichage('void ft_print_two_digits(int n);', [
                { appel: 'ft_print_two_digits(0)', attendu: '00', note: "Un nombre inférieur à 10 s'affiche avec un 0 devant." },
                { appel: 'ft_print_two_digits(7)', attendu: '07', note: "Un nombre inférieur à 10 s'affiche avec un 0 devant." },
                { appel: 'ft_print_two_digits(10)', attendu: '10' },
                { appel: 'ft_print_two_digits(42)', attendu: '42' },
                { appel: 'ft_print_two_digits(99)', attendu: '99' },
              ]),
            ),
            indices: [
              "Deux appels à `ft_putchar` : d'abord le chiffre des dizaines, puis celui des unités.",
              "Le chiffre des dizaines est `n / 10`, et son caractère est `'0' + n / 10`. Même chose pour les unités avec `n % 10`.",
            ],
            solution: SOLUTION_TWO_DIGITS,
          },
          {
            texte: `**Exercice ft_print_comb2.** Écrivez une fonction qui affiche toutes les paires de deux nombres différents compris entre \`00\` et \`99\`, chacun écrit sur deux chiffres, le premier plus petit que le second. Les paires sont rangées dans l'ordre croissant :

\`\`\`texte
00 01, 00 02, 00 03, ..., 00 99, 01 02, 01 03, ..., 97 99, 98 99
\`\`\`

- dans une paire, les deux nombres sont séparés par un espace ;
- les paires sont séparées par une virgule suivie d'un espace, et rien ne suit la dernière, \`98 99\`.

\`\`\`c
void ft_print_comb2(void);
\`\`\`

Une version de \`ft_print_two_digits\` est déjà dans l'éditeur : utilisez-la.

> Fonction autorisée : \`write\`. Cela fait 4 950 paires : elles doivent être produites par des boucles.`,
            exigences: 'Afficher toutes les paires, de `00 01` à `98 99`, séparées par `, `, sans rien après `98 99`.',
            codeDepart: departAffichage('void ft_print_comb2(void)', 'ft_print_comb2()', `${SOLUTION_TWO_DIGITS}\n\n`),
            verifier: toutes(
              SEULEMENT_WRITE,
              codeUtilise(BOUCLE, 'Utilisez des boucles imbriquées pour produire les paires.'),
              testsAffichage('void ft_print_comb2(void);', [{ appel: 'ft_print_comb2()', attendu: paires() }]),
            ),
            indices: [
              "Deux boucles imbriquées sur des entiers : `a` de 0 à 98, et `b` qui part de `a + 1` et va jusqu'à 99.",
              "Pour chaque paire : `ft_print_two_digits(a)`, un espace, `ft_print_two_digits(b)`. Puis le séparateur `, `, sauf après la dernière paire : c'est la seule où `a` vaut 98.",
            ],
            solution: `void ft_print_comb2(void)
{
    int a;
    int b;

    for (a = 0; a <= 98; a++)
        for (b = a + 1; b <= 99; b++)
        {
            ft_print_two_digits(a);
            ft_putchar(' ');
            ft_print_two_digits(b);
            if (a != 98)
                write(1, ", ", 2);
        }
}`,
          },
        ],
      },
      {
        id: 'ft-print-combn',
        titre: 'ft_print_combn',
        outil: 'editeur',
        etapes: [
          {
            texte: `Cet exercice est plus difficile que les précédents : prenez votre temps.

\`ft_print_combn\` généralise \`ft_print_comb\` à \`n\` chiffres. Il est impossible d'écrire une boucle par chiffre, puisque \`n\` n'est connu qu'au moment de l'appel. Il faut donc ranger les chiffres de la combinaison en cours dans un **tableau**.

Un tableau regroupe plusieurs variables du même type, numérotées à partir de 0 :

\`\`\`c
int t[3];

t[0] = 4;
t[1] = 7;
t[2] = t[0] + t[1];   /* t[2] vaut 11 */
\`\`\`

\`int t[3];\` crée trois cases : \`t[0]\`, \`t[1]\` et \`t[2]\`. Le numéro de la case, l'**indice**, peut être une variable : \`t[i]\`. Attention, \`t[3]\` n'existe pas : en C, lire ou écrire en dehors d'un tableau est une erreur grave que le compilateur ne signale pas toujours.

Pour commencer, écrivez une version de \`ft_print_combn\` qui range dans un tableau la plus petite combinaison de \`n\` chiffres, \`0\`, \`1\`, …, \`n - 1\`, puis l'affiche. Par exemple, \`ft_print_combn(3)\` affiche \`012\` et \`ft_print_combn(5)\` affiche \`01234\`.

\`\`\`c
void ft_print_combn(int n);
\`\`\`

> Fonction autorisée : \`write\`. \`n\` est compris entre 1 et 9 : un tableau de 10 cases suffit.`,
            exigences: "`ft_print_combn(3)` affiche `012` ; les chiffres sont d'abord rangés dans un tableau.",
            codeDepart: departAffichage('void ft_print_combn(int n)', 'ft_print_combn(3)'),
            verifier: toutes(
              SEULEMENT_WRITE,
              regle((ctx) => {
                const corps = corpsDe(ctx.code, 'ft_print_combn');
                if (corps === null) return introuvable('ft_print_combn');
                if (!/\w\s*\[/.test(corps)) return "Rangez les chiffres dans un tableau, par exemple `int t[10];` : vous en aurez besoin à l'étape suivante.";
                return null;
              }),
              testsAffichage('void ft_print_combn(int n);', [
                { appel: 'ft_print_combn(1)', attendu: '0' },
                { appel: 'ft_print_combn(2)', attendu: '01' },
                { appel: 'ft_print_combn(3)', attendu: '012' },
                { appel: 'ft_print_combn(5)', attendu: '01234' },
                { appel: 'ft_print_combn(9)', attendu: '012345678' },
              ]),
            ),
            indices: [
              'Déclarez `int t[10];`. Une première boucle range `i` dans `t[i]`, pour `i` allant de 0 à `n - 1`.',
              "Une seconde boucle affiche chaque case : `ft_putchar('0' + t[i])`.",
            ],
            solution: `void ft_print_combn(int n)
{
    int t[10];
    int i;

    for (i = 0; i < n; i++)
        t[i] = i;
    for (i = 0; i < n; i++)
        ft_putchar('0' + t[i]);
}`,
          },
          {
            texte: `Il reste à passer d'une combinaison à la suivante. Chaque case a une valeur maximale : la dernière peut monter jusqu'à 9, l'avant-dernière jusqu'à 8, et ainsi de suite. Pour la case d'indice \`i\`, ce maximum vaut \`10 - n + i\`.

Pour obtenir la combinaison suivante :

1. partez de la dernière case et reculez tant que la case est à son maximum ;
2. augmentez de 1 la case trouvée ;
3. chaque case située après elle prend la valeur de la précédente plus 1.

Exemple avec \`n = 3\`, après \`019\` : la dernière case vaut 9, son maximum, on recule. La case du milieu vaut 1, moins que son maximum 8 : elle passe à 2. La dernière case prend alors 2 + 1 = 3. On obtient \`023\`.

La dernière combinaison est celle dont la première case a atteint son maximum, \`10 - n\` : par exemple \`789\` pour \`n = 3\`.

Pour répéter « afficher, puis passer à la suivante » jusqu'à la dernière combinaison, vous pouvez écrire \`while (1)\`. En C, une condition est un nombre, et toute valeur différente de 0 compte comme vraie : cette boucle ne s'arrête donc jamais d'elle-même. C'est l'instruction \`return;\` qui termine la fonction.

**Exercice ft_print_combn.** Complétez votre fonction : elle affiche maintenant toutes les combinaisons de \`n\` chiffres différents, dans l'ordre croissant, séparées par une virgule suivie d'un espace, comme \`ft_print_comb\`.

\`\`\`texte
ft_print_combn(2) : 01, 02, 03, ..., 09, 12, 13, ..., 79, 89
ft_print_combn(3) : 012, 013, ..., 689, 789
\`\`\`

> Fonction autorisée : \`write\`.`,
            exigences: 'Pour tout `n` de 1 à 9, afficher toutes les combinaisons de `n` chiffres, séparées par `, `, sans rien après la dernière.',
            verifier: toutes(
              SEULEMENT_WRITE,
              testsAffichage(
                'void ft_print_combn(int n);',
                [1, 2, 3, 4, 9].map((n) => ({ appel: `ft_print_combn(${n})`, attendu: combinaisons(n) })),
                {
                  siTropLong: "Vérifiez que la boucle s'arrête sur la dernière combinaison, celle dont la première case vaut `10 - n`.",
                  siPlantage: "Vérifiez que l'indice reste entre 0 et `n - 1` quand vous reculez dans le tableau.",
                },
              ),
            ),
            indices: [
              "La boucle principale : afficher la combinaison ; si `t[0]` vaut `10 - n`, c'était la dernière, `return;` ; sinon, afficher `, ` et calculer la suivante.",
              'Pour reculer : `i = n - 1;` puis `while (t[i] == 10 - n + i) i--;`. Ensuite, `t[i]++;`.',
              'Pour les cases suivantes : `for (i = i + 1; i < n; i++) t[i] = t[i - 1] + 1;`.',
            ],
            solution: `void ft_print_combn(int n)
{
    int t[10];
    int i;

    for (i = 0; i < n; i++)
        t[i] = i;
    while (1)
    {
        for (i = 0; i < n; i++)
            ft_putchar('0' + t[i]);
        if (t[0] == 10 - n)
            return;
        write(1, ", ", 2);
        i = n - 1;
        while (t[i] == 10 - n + i)
            i--;
        t[i]++;
        for (i = i + 1; i < n; i++)
            t[i] = t[i - 1] + 1;
    }
}`,
            puzzle: false,
          },
        ],
      },
    ],
  },
  {
    titre: 'Jour 02 : fonctions et récursivité',
    pages: [
      {
        id: 'ft-iterative-factorial',
        titre: 'ft_iterative_factorial',
        outil: 'editeur',
        etapes: [
          {
            texte: `Jusqu'ici, vos fonctions affichaient quelque chose et ne renvoyaient rien : leur type de retour était \`void\`. Une fonction peut aussi **renvoyer** une valeur à celui qui l'appelle, avec \`return\` :

\`\`\`c
int ft_double(int n)
{
    return n * 2;
}

int main(void)
{
    int x;

    x = ft_double(21);
    printf("%d\\n", x);   /* affiche 42 */
    return 0;
}
\`\`\`

- Le type écrit avant le nom, ici \`int\`, est le type de la valeur renvoyée.
- \`return\` termine la fonction **immédiatement** et transmet la valeur.
- La fonction n'affiche rien : c'est celui qui l'appelle qui décide de ce qu'il fait du résultat.

Dans ce chapitre, vos fonctions renvoient leur résultat sans rien afficher. Pour vos essais, \`printf\` reste disponible dans votre \`main\` : la moulinette ignore ce \`main\` et appelle directement votre fonction.`,
            codeDepart: departValeur('int ft_iterative_factorial(int nb)', [
              'ft_iterative_factorial(5)',
              'ft_iterative_factorial(0)',
              'ft_iterative_factorial(-3)',
            ]),
            qcm: {
              question: `Que renvoie \`ft_mystere(4)\` ?

\`\`\`c
int ft_mystere(int n)
{
    if (n < 0)
        return 0;
    return n + 1;
    return 100;
}
\`\`\``,
              choix: ['0', '5', '100', '105'],
              bonne: 1,
              explication:
                "4 n'est pas négatif : la fonction atteint `return n + 1;` et s'arrête aussitôt en renvoyant 5. La ligne `return 100;` n'est jamais exécutée. On se sert souvent de ce mécanisme pour traiter les cas particuliers en premier : on renvoie tout de suite une valeur convenue, puis on traite le cas général.",
            },
          },
          {
            texte: `La **factorielle** d'un entier \`n\`, notée \`n!\`, est le produit de tous les entiers de 1 à \`n\` : \`5! = 1 × 2 × 3 × 4 × 5 = 120\`. Par convention, \`0! = 1\`. La factorielle d'un nombre négatif n'existe pas : comme à la piscine, la fonction renvoie alors 0 pour signaler ce cas.

Pour calculer un produit avec une boucle, on part de 1 et on multiplie à chaque tour, de la même façon qu'on part de 0 pour calculer une somme.

Un \`int\` ne peut pas dépasser 2 147 483 647. Or \`13!\` vaut 6 227 020 800 : à partir de 13, le résultat ne tient plus dans un \`int\` et devient faux. C'est un **dépassement de capacité** (en anglais, *overflow*). La moulinette ne teste pas ces valeurs, mais gardez cette limite en tête : elle reviendra.

**Exercice ft_iterative_factorial.** Écrivez une fonction **itérative**, c'est-à-dire avec une boucle, qui renvoie la factorielle du nombre passé en paramètre.

\`\`\`c
int ft_iterative_factorial(int nb);
\`\`\`

> Fonctions autorisées : aucune. La fonction n'affiche rien ; si \`nb\` est négatif, elle renvoie 0.`,
            exigences: 'Renvoyer `nb!` avec une boucle ; `0! = 1` ; 0 pour un nombre négatif.',
            verifier: toutes(
              versionIterative('ft_iterative_factorial'),
              rienAfficher('ft_iterative_factorial'),
              testsValeurs('int ft_iterative_factorial(int nb);', casFactorielle('ft_iterative_factorial')),
            ),
            indices: [
              "Traitez d'abord le cas négatif : `if (nb < 0) return 0;`.",
              "Une variable `resultat` part de 1 ; une boucle la multiplie par `nb`, puis par `nb - 1`, et ainsi de suite jusqu'à 2.",
              'Avec `resultat = 1` au départ, le cas `0! = 1` est réglé sans rien ajouter : la boucle ne fait simplement aucun tour.',
            ],
            solution: `int ft_iterative_factorial(int nb)
{
    int resultat;

    if (nb < 0)
        return 0;
    resultat = 1;
    while (nb > 1)
    {
        resultat = resultat * nb;
        nb--;
    }
    return resultat;
}`,
          },
        ],
      },
      {
        id: 'ft-recursive-factorial',
        titre: 'ft_recursive_factorial',
        outil: 'editeur',
        etapes: [
          {
            texte: `Une fonction **récursive** est une fonction qui s'appelle elle-même. L'idée est de ramener un problème à une version plus petite du même problème :

\`\`\`c
void ft_compte(int n)
{
    if (n == 0)
        return;
    printf("%d ", n);
    ft_compte(n - 1);
}
\`\`\`

\`ft_compte(3)\` affiche \`3\`, puis appelle \`ft_compte(2)\`, qui affiche \`2\` et appelle \`ft_compte(1)\`, qui affiche \`1\` et appelle \`ft_compte(0)\`, qui s'arrête. Résultat : \`3 2 1\`. Dans une fonction \`void\`, \`return;\` sans valeur termine simplement la fonction.

Deux éléments sont indispensables :

- un **cas de base**, qui s'arrête sans s'appeler (ici \`n == 0\`) ;
- un appel récursif qui se **rapproche** du cas de base (ici \`n - 1\`).

Chaque appel en cours occupe un peu de mémoire, dans une zone appelée la **pile d'appels**. Sans cas de base, ou si les appels ne s'en rapprochent jamais, la fonction s'appelle sans fin, la pile se remplit et le programme plante.`,
            codeDepart: departValeur('int ft_recursive_factorial(int nb)', [
              'ft_recursive_factorial(5)',
              'ft_recursive_factorial(0)',
              'ft_recursive_factorial(-3)',
            ]),
            qcm: {
              question: `Qu'affiche \`ft_mystere(3)\` ?

\`\`\`c
void ft_mystere(int n)
{
    if (n == 0)
        return;
    ft_mystere(n - 1);
    printf("%d ", n);
}
\`\`\``,
              choix: ['`3 2 1`', '`1 2 3`', '`0 1 2 3`', "Rien : la fonction s'arrête tout de suite"],
              bonne: 1,
              explication:
                "Cette fois, l'affichage a lieu **après** l'appel récursif. `ft_mystere(3)` attend que `ft_mystere(2)` ait terminé avant d'afficher 3 ; `ft_mystere(2)` attend `ft_mystere(1)`, qui attend `ft_mystere(0)`. Les nombres s'affichent donc au retour des appels : 1, puis 2, puis 3.",
            },
          },
          {
            texte: `La factorielle se définit naturellement de façon récursive : \`0! = 1\`, et pour \`n\` supérieur à 0, \`n! = n × (n - 1)!\`. Par exemple, \`4! = 4 × 3!\`, puis \`3! = 3 × 2!\`, et ainsi de suite jusqu'au cas de base.

**Exercice ft_recursive_factorial.** Écrivez la même fonction qu'à la page précédente, mais **récursive** : aucune boucle, la fonction s'appelle elle-même.

\`\`\`c
int ft_recursive_factorial(int nb);
\`\`\`

> Fonctions autorisées : aucune. \`for\` et \`while\` sont interdits. Si \`nb\` est négatif, la fonction renvoie 0.`,
            exigences: 'Renvoyer `nb!` sans boucle, par des appels récursifs ; 0 pour un nombre négatif.',
            verifier: toutes(
              versionRecursive('ft_recursive_factorial'),
              rienAfficher('ft_recursive_factorial'),
              testsValeurs('int ft_recursive_factorial(int nb);', casFactorielle('ft_recursive_factorial'), { siPlantage: RECURSION_SANS_FIN }),
            ),
            indices: [
              'Deux cas de base : un nombre négatif (renvoyez 0), et `nb` égal à 0 ou 1 (renvoyez 1).',
              'Dans les autres cas, renvoyez `nb * ft_recursive_factorial(nb - 1)`.',
            ],
            solution: `int ft_recursive_factorial(int nb)
{
    if (nb < 0)
        return 0;
    if (nb <= 1)
        return 1;
    return nb * ft_recursive_factorial(nb - 1);
}`,
          },
        ],
      },
      {
        id: 'ft-iterative-power',
        titre: 'ft_iterative_power',
        outil: 'editeur',
        etapes: [
          {
            texte: `Élever un nombre à une puissance, c'est le multiplier par lui-même plusieurs fois : 2 puissance 5 vaut \`2 × 2 × 2 × 2 × 2 = 32\`. Le nombre de facteurs, ici 5, s'appelle l'**exposant**.

Les conventions de la piscine :

- tout nombre puissance 0 vaut 1, y compris 0 puissance 0 ;
- avec un exposant négatif, le résultat n'est en général pas un entier (2 puissance -1 vaut 0,5) : la fonction renvoie alors 0 ;
- comme pour la factorielle, les résultats trop grands pour un \`int\` ne sont pas gérés.

**Exercice ft_iterative_power.** Écrivez une fonction itérative qui renvoie \`nb\` élevé à la puissance \`power\`.

\`\`\`c
int ft_iterative_power(int nb, int power);
\`\`\`

> Fonctions autorisées : aucune. Utilisez une boucle.`,
            exigences: 'Renvoyer `nb` puissance `power` avec une boucle ; 1 si `power` vaut 0 ; 0 si `power` est négatif.',
            codeDepart: departValeur('int ft_iterative_power(int nb, int power)', [
              'ft_iterative_power(2, 5)',
              'ft_iterative_power(0, 0)',
              'ft_iterative_power(2, -1)',
            ]),
            verifier: toutes(
              versionIterative('ft_iterative_power'),
              rienAfficher('ft_iterative_power'),
              testsValeurs('int ft_iterative_power(int nb, int power);', casPuissance('ft_iterative_power')),
            ),
            indices: [
              'Commencez par le cas `power < 0`, qui renvoie 0.',
              'Comme pour la factorielle, partez de `resultat = 1` et multipliez par `nb`, `power` fois. Si `power` vaut 0, la boucle ne fait aucun tour et le résultat reste 1, même quand `nb` vaut 0.',
            ],
            solution: `int ft_iterative_power(int nb, int power)
{
    int resultat;

    if (power < 0)
        return 0;
    resultat = 1;
    while (power > 0)
    {
        resultat = resultat * nb;
        power--;
    }
    return resultat;
}`,
          },
        ],
      },
      {
        id: 'ft-recursive-power',
        titre: 'ft_recursive_power',
        outil: 'editeur',
        etapes: [
          {
            texte: `La puissance se définit elle aussi de façon récursive : \`nb\` puissance 0 vaut 1, et \`nb\` puissance \`power\` vaut \`nb\` multiplié par \`nb\` puissance \`power - 1\`. Par exemple, 2 puissance 3 vaut 2 fois 2 puissance 2.

**Exercice ft_recursive_power.** Écrivez la version récursive de \`ft_iterative_power\`, avec les mêmes conventions : 1 pour un exposant nul, 0 pour un exposant négatif.

\`\`\`c
int ft_recursive_power(int nb, int power);
\`\`\`

> Fonctions autorisées : aucune. \`for\` et \`while\` sont interdits.`,
            exigences: 'Renvoyer `nb` puissance `power` sans boucle, par des appels récursifs ; 1 si `power` vaut 0 ; 0 si `power` est négatif.',
            codeDepart: departValeur('int ft_recursive_power(int nb, int power)', [
              'ft_recursive_power(2, 5)',
              'ft_recursive_power(0, 0)',
              'ft_recursive_power(2, -1)',
            ]),
            verifier: toutes(
              versionRecursive('ft_recursive_power'),
              rienAfficher('ft_recursive_power'),
              testsValeurs('int ft_recursive_power(int nb, int power);', casPuissance('ft_recursive_power'), { siPlantage: RECURSION_SANS_FIN }),
            ),
            indices: [
              'Le cas de base est `power == 0`. Traitez le cas `power < 0` avant lui.',
              'Dans les autres cas : `return nb * ft_recursive_power(nb, power - 1);`.',
            ],
            solution: `int ft_recursive_power(int nb, int power)
{
    if (power < 0)
        return 0;
    if (power == 0)
        return 1;
    return nb * ft_recursive_power(nb, power - 1);
}`,
          },
          {
            texte: 'Votre fonction est validée. Une dernière question, pour bien voir ce qui se passe à chaque appel.',
            qcm: {
              question: "Combien d'appels à `ft_recursive_power` faut-il au total, en comptant le premier, pour calculer `ft_recursive_power(2, 3)` ?",
              choix: ['3', '4', '8'],
              bonne: 1,
              explication:
                "Les exposants successifs sont 3, 2, 1, puis 0, le cas de base : quatre appels. Leur nombre augmente avec l'exposant, et chacun occupe une place dans la pile d'appels jusqu'à ce que le cas de base soit atteint.",
            },
          },
        ],
      },
      {
        id: 'ft-fibonacci',
        titre: 'ft_fibonacci',
        outil: 'editeur',
        etapes: [
          {
            texte: `La **suite de Fibonacci** commence par 0 et 1 ; ensuite, chaque terme est la somme des deux précédents :

\`\`\`texte
index : 0  1  2  3  4  5  6  7   8   9
terme : 0  1  1  2  3  5  8  13  21  34
\`\`\`

Autrement dit, \`F(0) = 0\`, \`F(1) = 1\`, et pour un \`index\` supérieur ou égal à 2, \`F(index) = F(index - 1) + F(index - 2)\`. Cette fois, la fonction s'appelle deux fois, et il faut deux cas de base.

**Exercice ft_fibonacci.** Écrivez une fonction récursive qui renvoie le terme numéro \`index\` de la suite de Fibonacci. Pour un \`index\` négatif, elle renvoie -1.

\`\`\`c
int ft_fibonacci(int index);
\`\`\`

> Fonctions autorisées : aucune. La fonction doit être récursive : \`for\` et \`while\` sont interdits.`,
            exigences: 'Renvoyer `F(index)` par récursivité, sans boucle ; -1 si `index` est négatif.',
            codeDepart: departValeur('int ft_fibonacci(int index)', ['ft_fibonacci(9)', 'ft_fibonacci(0)', 'ft_fibonacci(-1)']),
            verifier: toutes(
              versionRecursive('ft_fibonacci'),
              rienAfficher('ft_fibonacci'),
              testsValeurs(
                'int ft_fibonacci(int index);',
                [
                  { appel: 'ft_fibonacci(0)', attendu: '0', note: 'Le premier terme, F(0), vaut 0.' },
                  { appel: 'ft_fibonacci(1)', attendu: '1', note: 'Le deuxième terme, F(1), vaut 1.' },
                  { appel: 'ft_fibonacci(2)', attendu: '1' },
                  { appel: 'ft_fibonacci(3)', attendu: '2' },
                  { appel: 'ft_fibonacci(4)', attendu: '3' },
                  { appel: 'ft_fibonacci(7)', attendu: '13' },
                  { appel: 'ft_fibonacci(10)', attendu: '55' },
                  { appel: 'ft_fibonacci(20)', attendu: '6765' },
                  { appel: 'ft_fibonacci(30)', attendu: '832040' },
                  { appel: 'ft_fibonacci(-1)', attendu: '-1', note: 'Pour un index négatif, la fonction renvoie -1.' },
                  { appel: 'ft_fibonacci(-42)', attendu: '-1', note: 'Pour un index négatif, la fonction renvoie -1.' },
                  { appel: 'ft_fibonacci(-2147483648)', attendu: '-1', note: 'Pour un index négatif, la fonction renvoie -1.' },
                ],
                { siPlantage: RECURSION_SANS_FIN },
              ),
            ),
            indices: [
              "Trois cas : si `index` est négatif, renvoyez -1 ; s'il vaut 0 ou 1, renvoyez `index` lui-même ; sinon, renvoyez la somme de deux appels récursifs.",
              '`return ft_fibonacci(index - 1) + ft_fibonacci(index - 2);`',
            ],
            solution: `int ft_fibonacci(int index)
{
    if (index < 0)
        return -1;
    if (index < 2)
        return index;
    return ft_fibonacci(index - 1) + ft_fibonacci(index - 2);
}`,
          },
          {
            texte: `Cette version est courte, mais elle refait beaucoup de calculs. Voici les appels déclenchés par \`ft_fibonacci(4)\`, notée ici \`fib(4)\` :

\`\`\`texte
fib(4)
├── fib(3)
│   ├── fib(2)
│   │   ├── fib(1)
│   │   └── fib(0)
│   └── fib(1)
└── fib(2)
    ├── fib(1)
    └── fib(0)
\`\`\`

Neuf appels en tout : \`fib(2)\` est calculé deux fois, \`fib(1)\` trois fois.`,
            qcm: {
              question:
                "Quand l'index augmente de 1, il faut à peu près autant d'appels que pour les deux index précédents réunis. Combien d'appels faut-il pour `ft_fibonacci(40)` ?",
              choix: ['Une quarantaine', 'Quelques milliers', 'Des centaines de millions'],
              bonne: 2,
              explication:
                "Le nombre d'appels grandit comme la suite elle-même : plus de 300 millions pour `ft_fibonacci(40)`. Une version avec une boucle, qui garde en mémoire les deux derniers termes, n'a besoin que de 40 tours. La récursivité donne un code court et proche de la définition mathématique, mais pas toujours le plus rapide.",
            },
          },
        ],
      },
      {
        id: 'ft-sqrt',
        titre: 'ft_sqrt',
        outil: 'editeur',
        etapes: [
          {
            texte: `La racine carrée de \`nb\` est le nombre positif \`r\` tel que \`r × r = nb\` : la racine carrée de 16 est 4, celle de 81 est 9. Ici, on ne s'intéresse qu'aux racines entières : 15 n'a pas de racine entière, et un nombre négatif n'a pas de racine du tout. Dans ces cas, la fonction renvoie 0.

Une méthode simple : essayer \`r = 1\`, \`2\`, \`3\`… tant que \`r × r\` ne dépasse pas \`nb\`, et regarder si \`r × r\` tombe exactement sur \`nb\`.

Attention au dépassement de capacité : \`46341 × 46341\` vaut 2 147 488 281, plus que le plus grand \`int\` (2 147 483 647). Pour un \`nb\` proche de cette limite, le calcul \`r * r\` donne alors un résultat faux, et votre boucle risque de ne jamais s'arrêter. Pour l'éviter, comparez \`r\` à \`nb / r\` plutôt que \`r * r\` à \`nb\` : pour \`r\` positif, \`r <= nb / r\` équivaut à \`r * r <= nb\`, sans aucun risque de dépassement.

**Exercice ft_sqrt.** Écrivez une fonction qui renvoie la racine carrée entière de \`nb\` si elle existe, et 0 sinon.

\`\`\`c
int ft_sqrt(int nb);
\`\`\`

> Fonctions autorisées : aucune. La moulinette teste aussi des nombres proches de 2 147 483 647.`,
            exigences: "Renvoyer `r` si `r × r = nb`, sinon 0 ; fonctionner jusqu'à 2 147 483 647.",
            codeDepart: departValeur('int ft_sqrt(int nb)', ['ft_sqrt(16)', 'ft_sqrt(15)', 'ft_sqrt(2147395600)']),
            verifier: toutes(
              rienAfficher('ft_sqrt'),
              testsValeurs(
                'int ft_sqrt(int nb);',
                [
                  { appel: 'ft_sqrt(0)', attendu: '0' },
                  { appel: 'ft_sqrt(1)', attendu: '1' },
                  { appel: 'ft_sqrt(2)', attendu: '0', note: "2 n'a pas de racine carrée entière : la fonction renvoie 0." },
                  { appel: 'ft_sqrt(4)', attendu: '2' },
                  { appel: 'ft_sqrt(9)', attendu: '3' },
                  { appel: 'ft_sqrt(10)', attendu: '0', note: "10 n'a pas de racine carrée entière : la fonction renvoie 0." },
                  { appel: 'ft_sqrt(16)', attendu: '4' },
                  { appel: 'ft_sqrt(25)', attendu: '5' },
                  { appel: 'ft_sqrt(99)', attendu: '0', note: "99 n'a pas de racine carrée entière : la fonction renvoie 0." },
                  { appel: 'ft_sqrt(100)', attendu: '10' },
                  { appel: 'ft_sqrt(1000000)', attendu: '1000' },
                  { appel: 'ft_sqrt(-4)', attendu: '0', note: "Un nombre négatif n'a pas de racine carrée : la fonction renvoie 0." },
                  { appel: 'ft_sqrt(-2147483648)', attendu: '0', note: "Un nombre négatif n'a pas de racine carrée : la fonction renvoie 0." },
                  { appel: 'ft_sqrt(2147302921)', attendu: '46339' },
                  { appel: 'ft_sqrt(2147395600)', attendu: '46340' },
                  { appel: 'ft_sqrt(2147483647)', attendu: '0', note: "2147483647 n'a pas de racine carrée entière." },
                ],
                {
                  siTropLong:
                    "Pour un nombre proche de 2 147 483 647, `r * r` dépasse la capacité d'un `int` et ne devient jamais plus grand que `nb` : comparez plutôt `r` à `nb / r`.",
                },
              ),
            ),
            indices: [
              'Partez de `r = 1` et augmentez `r` tant que `r <= nb / r`. Dans la boucle, si `r * r == nb`, renvoyez `r`.',
              "Si la boucle se termine sans avoir trouvé de racine, `nb` n'a pas de racine entière : renvoyez 0. Pour un `nb` négatif ou nul, la boucle ne fait aucun tour, et 0 est aussi la bonne réponse.",
              'Autre possibilité : déclarer `r` de type `long long`, un entier sur 64 bits ; `r * r` est alors calculé sur 64 bits, sans dépassement. Le type `long` ne suffit pas : ce site compile le C pour une machine 32 bits, où `long` fait 32 bits, comme `int`.',
            ],
            solution: `int ft_sqrt(int nb)
{
    int r;

    r = 1;
    while (r <= nb / r)
    {
        if (r * r == nb)
            return r;
        r++;
    }
    return 0;
}`,
          },
        ],
      },
      {
        id: 'ft-is-prime',
        titre: 'ft_is_prime',
        outil: 'editeur',
        etapes: [
          {
            texte: `Un nombre **premier** est un entier supérieur ou égal à 2 qui n'a que deux diviseurs : 1 et lui-même. 2, 3, 5, 7, 11 et 13 sont premiers ; 9 ne l'est pas, car il est divisible par 3. 0, 1 et les nombres négatifs ne sont pas premiers.

\`a\` est divisible par \`d\` quand le reste de la division est nul : \`a % d == 0\`.

Les fonctions de la piscine n'utilisent pas de type booléen : une fonction qui répond par oui ou par non renvoie un \`int\`, 1 pour oui et 0 pour non. C'est d'ailleurs ainsi que le C voit les conditions : 0 est faux, toute autre valeur est vraie. On peut donc écrire \`if (ft_is_prime(n))\`.

Tester tous les diviseurs de 2 à \`nb - 1\` fonctionne, mais c'est très lent : pour 2 147 483 647, qui est premier, cela fait plus de deux milliards de divisions, et la moulinette arrête votre fonction avant la fin. Or si \`nb = d × e\`, l'un des deux facteurs a un carré inférieur ou égal à \`nb\`. Il suffit donc de tester les diviseurs \`d\` tels que \`d × d <= nb\`, ce qui s'écrit sans risque de dépassement \`d <= nb / d\`, comme pour \`ft_sqrt\`.

**Exercice ft_is_prime.** Écrivez une fonction qui renvoie 1 si \`nb\` est premier, et 0 sinon.

\`\`\`c
int ft_is_prime(int nb);
\`\`\`

> Fonctions autorisées : aucune.`,
            exigences: "Renvoyer 1 si `nb` est premier, 0 sinon (0, 1 et les négatifs ne sont pas premiers) ; rester rapide jusqu'à 2 147 483 647.",
            codeDepart: departValeur('int ft_is_prime(int nb)', ['ft_is_prime(7)', 'ft_is_prime(9)', 'ft_is_prime(2147483647)']),
            verifier: toutes(
              rienAfficher('ft_is_prime'),
              testsValeurs(
                'int ft_is_prime(int nb);',
                [
                  { appel: 'ft_is_prime(0)', attendu: '0', note: '0 et 1 ne sont pas premiers.' },
                  { appel: 'ft_is_prime(1)', attendu: '0', note: '0 et 1 ne sont pas premiers.' },
                  { appel: 'ft_is_prime(2)', attendu: '1', note: '2 est premier : ses seuls diviseurs sont 1 et 2.' },
                  { appel: 'ft_is_prime(3)', attendu: '1' },
                  { appel: 'ft_is_prime(4)', attendu: '0', note: '4 est divisible par 2.' },
                  { appel: 'ft_is_prime(5)', attendu: '1' },
                  { appel: 'ft_is_prime(9)', attendu: '0', note: '9 est divisible par 3.' },
                  { appel: 'ft_is_prime(25)', attendu: '0', note: '25 est divisible par 5.' },
                  { appel: 'ft_is_prime(49)', attendu: '0', note: '49 est divisible par 7.' },
                  { appel: 'ft_is_prime(97)', attendu: '1' },
                  { appel: 'ft_is_prime(100)', attendu: '0' },
                  { appel: 'ft_is_prime(7919)', attendu: '1' },
                  { appel: 'ft_is_prime(-7)', attendu: '0', note: "Un nombre négatif n'est pas premier." },
                  { appel: 'ft_is_prime(-2147483648)', attendu: '0', note: "Un nombre négatif n'est pas premier." },
                  { appel: 'ft_is_prime(1000000007)', attendu: '1' },
                  { appel: 'ft_is_prime(2147483646)', attendu: '0' },
                  { appel: 'ft_is_prime(2147483647)', attendu: '1' },
                ],
                {
                  siTropLong:
                    "Pour un grand nombre premier, tester tous les diviseurs jusqu'à `nb` est trop long : arrêtez-vous dès que `d` dépasse `nb / d`. La condition `d * d <= nb` ne convient pas : près de 2 147 483 647, `d * d` dépasse la capacité d'un `int`.",
                },
              ),
            ),
            indices: [
              'Commencez par écarter les nombres inférieurs à 2 : `if (nb < 2) return 0;`.',
              "Testez ensuite les diviseurs `d` à partir de 2, tant que `d <= nb / d`. Dès que `nb % d == 0`, le nombre n'est pas premier : renvoyez 0.",
              'Si la boucle se termine sans avoir trouvé de diviseur, le nombre est premier : renvoyez 1.',
            ],
            solution: SOLUTION_IS_PRIME,
          },
        ],
      },
      {
        id: 'ft-find-next-prime',
        titre: 'ft_find_next_prime',
        outil: 'editeur',
        etapes: [
          {
            texte: `Une fonction peut en appeler une autre : inutile de tout réécrire. Une version de \`ft_is_prime\` est déjà dans l'éditeur, au-dessus de la nouvelle fonction. En C, une fonction doit être déclarée avant d'être utilisée : c'est pour cela qu'elle est placée en premier.

L'opérateur \`!\` inverse une condition : \`!ft_is_prime(nb)\` est vrai quand \`nb\` n'est **pas** premier.

**Exercice ft_find_next_prime.** Écrivez une fonction qui renvoie le plus petit nombre premier supérieur ou égal à \`nb\`. Si \`nb\` est lui-même premier, la fonction le renvoie tel quel.

\`\`\`c
int ft_find_next_prime(int nb);
\`\`\`

> Fonctions autorisées : aucune.`,
            exigences: 'Renvoyer le plus petit nombre premier supérieur ou égal à `nb` (2 pour tout nombre inférieur à 2).',
            codeDepart: departValeur(
              'int ft_find_next_prime(int nb)',
              ['ft_find_next_prime(14)', 'ft_find_next_prime(17)', 'ft_find_next_prime(-5)'],
              `${SOLUTION_IS_PRIME}\n\n`,
            ),
            verifier: toutes(
              rienAfficher('ft_find_next_prime'),
              testsValeurs(
                'int ft_find_next_prime(int nb);',
                [
                  { appel: 'ft_find_next_prime(-10)', attendu: '2', note: 'Le plus petit nombre premier est 2.' },
                  { appel: 'ft_find_next_prime(0)', attendu: '2', note: 'Le plus petit nombre premier est 2.' },
                  { appel: 'ft_find_next_prime(1)', attendu: '2', note: 'Le plus petit nombre premier est 2.' },
                  { appel: 'ft_find_next_prime(2)', attendu: '2', note: '2 est déjà premier : la fonction le renvoie tel quel.' },
                  { appel: 'ft_find_next_prime(3)', attendu: '3', note: '3 est déjà premier : la fonction le renvoie tel quel.' },
                  { appel: 'ft_find_next_prime(4)', attendu: '5' },
                  { appel: 'ft_find_next_prime(14)', attendu: '17' },
                  { appel: 'ft_find_next_prime(24)', attendu: '29' },
                  { appel: 'ft_find_next_prime(90)', attendu: '97' },
                  { appel: 'ft_find_next_prime(7918)', attendu: '7919' },
                  { appel: 'ft_find_next_prime(1000000000)', attendu: '1000000007' },
                  { appel: 'ft_find_next_prime(2147483630)', attendu: '2147483647' },
                  { appel: 'ft_find_next_prime(2147483647)', attendu: '2147483647', note: '2147483647 est premier.' },
                ],
                {
                  siTropLong:
                    "Vérifiez que votre boucle avance bien d'un nombre à chaque tour, et que `ft_is_prime` s'arrête dès que `d` dépasse `nb / d`.",
                },
              ),
            ),
            indices: [
              "Tant que `nb` n'est pas premier, passez au nombre suivant.",
              "Une boucle `while` dont la condition est `!ft_is_prime(nb)` suffit. Quand elle s'arrête, `nb` est premier : renvoyez-le.",
            ],
            solution: `int ft_find_next_prime(int nb)
{
    while (!ft_is_prime(nb))
        nb++;
    return nb;
}`,
          },
        ],
      },
    ],
  },
];

import type { Chapitre, Cours } from '../types';
import { chapitresConstruire0102 } from './construire-01-02';
import { chapitresConstruire0304 } from './construire-03-04';
import { chapitresConstruire0506 } from './construire-05-06';
import { chapitresConstruire0708 } from './construire-07-08';
import { chapitresJours0102 } from './jours-01-02';
import { chapitresJours0305 } from './jours-03-05';
import { codeUtilise, interdites, moulinette, regle, sansErreur, scenarios, sortieEgale, toutes } from '../verifs';

/**
 * Parcours C façon « piscine » : des exercices courts, une moulinette exigeante,
 * des fonctions interdites. On apprend à résoudre les problèmes avec très peu d'outils.
 */

const PROTOTYPES = `#include <unistd.h>
#include <stdio.h>
void ft_putchar(char c);
`;

const SEULEMENT_WRITE = interdites(['printf', 'puts', 'putchar', 'fputs', 'fprintf', 'putc'], 'write()');

const PISCINE = 'Entraînement piscine (facultatif)';

function enModule(module: string, chapitres: Chapitre[]): Chapitre[] {
  return chapitres.map((chapitre) => ({ ...chapitre, module }));
}

export const coursC: Cours = {
  ligne: 'c',
  langage: 'c',
  introduction:
    "Le C montre ce qui se passe au plus près de la machine : comment un programme est compilé, comment les données sont rangées en mémoire, ce qu'est un pointeur. Chaque chapitre explique une notion, puis vous la mettez en pratique dans un petit projet : convertisseur, nombre mystère, calculatrice, statistiques, carnet de contacts, liste de tâches, jeu de la vie.",
  chapitres: [
    ...chapitresConstruire0102,
    ...chapitresConstruire0304,
    ...chapitresConstruire0506,
    ...chapitresConstruire0708,
    // Module facultatif, à part du parcours principal : il s'ouvre sans avoir terminé les chapitres précédents.
    ...enModule(PISCINE, [
    {
      titre: 'Jour 00 : les bases du C',
      pages: [
        {
          id: 'premier-programme',
          titre: 'Votre premier programme en C',
          outil: 'editeur',
          etapes: [
            {
              texte: `Contrairement à Python, le C est un langage **compilé** : quand vous cliquez sur Exécuter, un compilateur (Clang) traduit d'abord votre code en langage machine, puis ce programme est exécuté.

Tout programme C commence par la fonction \`main\` :

\`\`\`c
#include <stdio.h>

int main(void)
{
    printf("Bonjour\\n");
    return 0;
}
\`\`\`

- \`#include <stdio.h>\` donne accès à \`printf\`.
- Chaque instruction se termine par un point-virgule \`;\`.
- \`\\n\` est le retour à la ligne : \`printf\` ne l'ajoute pas de lui-même.
- \`return 0;\` indique au système que le programme s'est terminé normalement.

Modifiez le programme pour qu'il affiche \`Bonjour\` puis, sur une deuxième ligne, \`Je code en C\`.`,
              exigences: 'Afficher exactement deux lignes : `Bonjour` et `Je code en C`.',
              codeDepart: '#include <stdio.h>\n\nint main(void)\n{\n    printf("Bonjour\\n");\n    return 0;\n}\n',
              verifier: toutes(sansErreur(), sortieEgale('Bonjour\nJe code en C')),
              indices: ['Ajoutez un deuxième `printf` en dessous du premier.', 'N’oubliez pas le `\\n` à la fin du texte, et le `;` à la fin de l’instruction.'],
              solution: '#include <stdio.h>\n\nint main(void)\n{\n    printf("Bonjour\\n");\n    printf("Je code en C\\n");\n    return 0;\n}',
            },
            {
              texte: `En C, chaque variable a un **type** fixé à sa création : \`int\` pour un entier, \`char\` pour un caractère, \`float\` pour un nombre à virgule.

\`\`\`c
int age = 20;
printf("J'ai %d ans\\n", age);
\`\`\`

Dans \`printf\`, \`%d\` est remplacé par la valeur entière donnée après la virgule.

Pour lire un entier tapé au clavier, on utilise \`scanf\` avec \`&\` devant le nom de la variable (vous verrez pourquoi avec les pointeurs) :

\`\`\`c
int n;
scanf("%d", &n);
\`\`\`

Écrivez un programme qui lit deux entiers et affiche leur somme au format \`3 + 4 = 7\`.`,
              exigences: 'Lire deux entiers `a` et `b`, puis afficher `a + b = somme` (par exemple `3 + 4 = 7`).',
              codeDepart: '#include <stdio.h>\n\nint main(void)\n{\n    int a;\n    int b;\n\n    printf("Premier nombre : ");\n    scanf("%d", &a);\n    printf("Second nombre : ");\n    scanf("%d", &b);\n\n    return 0;\n}\n',
              verifier: toutes(
                sansErreur(),
                scenarios([
                  { entrees: ['3', '4'], contient: ['3 + 4 = 7'] },
                  { entrees: ['-10', '25'], contient: ['-10 + 25 = 15'] },
                ]),
              ),
              indices: [
                'Un seul `printf` suffit, avec trois `%d` : un pour `a`, un pour `b`, un pour la somme.',
                'Après le texte, donnez les valeurs dans l’ordre des `%d`, séparées par des virgules ; la somme s’écrit directement `a + b`.',
              ],
              solution:
                '#include <stdio.h>\n\nint main(void)\n{\n    int a;\n    int b;\n\n    printf("Premier nombre : ");\n    scanf("%d", &a);\n    printf("Second nombre : ");\n    scanf("%d", &b);\n    printf("%d + %d = %d\\n", a, b, a + b);\n    return 0;\n}',
            },
          ],
        },
        {
          id: 'ft-putchar',
          titre: 'ft_putchar',
          outil: 'editeur',
          etapes: [
            {
              texte: `À la piscine, on commence sans \`printf\`. La seule fonction d'affichage autorisée est l'appel système \`write\` :

\`\`\`c
#include <unistd.h>

write(1, "Bonjour\\n", 8);
\`\`\`

- \`1\` : où écrire (1 = la sortie standard, l'écran) ;
- \`"Bonjour\\n"\` : l'adresse de ce qu'il faut écrire ;
- \`8\` : le nombre d'octets à écrire.

**Exercice ft_putchar.** Écrivez une fonction qui affiche le caractère passé en paramètre :

\`\`\`c
void ft_putchar(char c);
\`\`\`

> Fonction autorisée : \`write\`. La moulinette ignore votre \`main\` : elle appelle directement votre fonction avec ses propres tests.`,
              exigences: '`ft_putchar(\'a\')` affiche `a`. Seule `write` est autorisée.',
              codeDepart: '#include <unistd.h>\n\nvoid ft_putchar(char c)\n{\n    \n}\n\nint main(void)\n{\n    ft_putchar(\'4\');\n    ft_putchar(\'2\');\n    ft_putchar(\'\\n\');\n    return 0;\n}\n',
              verifier: toutes(
                SEULEMENT_WRITE,
                codeUtilise(/\bwrite\s*\(/, 'Utilisez `write` pour afficher le caractère.'),
                moulinette({
                  tests: `${PROTOTYPES}
int main(void)
{
    ft_putchar('a'); ft_putchar('\\n');
    ft_putchar('Z'); ft_putchar('\\n');
    ft_putchar('7'); ft_putchar('\\n');
    return 0;
}`,
                  attendu: ['a', 'Z', '7'],
                  cas: ["ft_putchar('a')", "ft_putchar('Z')", "ft_putchar('7')"],
                }),
              ),
              indices: [
                '`write` attend une **adresse** : l’adresse de la variable `c` s’écrit `&c`.',
                'Un caractère fait 1 octet.',
              ],
              solution: '#include <unistd.h>\n\nvoid ft_putchar(char c)\n{\n    write(1, &c, 1);\n}',
              puzzle: false,
            },
          ],
        },
        {
          id: 'ft-print-alphabet',
          titre: 'ft_print_alphabet',
          outil: 'editeur',
          etapes: [
            {
              texte: `En C, un \`char\` est en réalité un petit nombre : son code ASCII. \`'a'\` vaut 97, \`'b'\` vaut 98… On peut donc faire des calculs et des boucles sur les caractères :

\`\`\`c
char lettre = 'a';
lettre = lettre + 1;   /* lettre vaut maintenant 'b' */
\`\`\`

La boucle \`while\` du C :

\`\`\`c
int i = 0;
while (i < 3)
{
    ft_putchar('*');
    i = i + 1;
}
\`\`\`

**Exercice ft_print_alphabet.** Écrivez une fonction qui affiche l'alphabet en minuscules, de \`a\` à \`z\`, sur une seule ligne, sans retour à la ligne.

\`\`\`c
void ft_print_alphabet(void);
\`\`\`

> Fonction autorisée : \`write\` (gardez votre \`ft_putchar\`). Les 26 lettres ne doivent pas être écrites à la main.`,
              exigences: 'Afficher `abcdefghijklmnopqrstuvwxyz` avec une boucle.',
              codeDepart:
                '#include <unistd.h>\n\nvoid ft_putchar(char c)\n{\n    write(1, &c, 1);\n}\n\nvoid ft_print_alphabet(void)\n{\n    \n}\n\nint main(void)\n{\n    ft_print_alphabet();\n    ft_putchar(\'\\n\');\n    return 0;\n}\n',
              verifier: toutes(
                SEULEMENT_WRITE,
                regle((ctx) => (/abcdef/.test(ctx.code) ? 'L’alphabet doit être produit par une boucle, et non écrit lettre par lettre.' : null)),
                codeUtilise(/\bwhile\b|\bfor\b/, 'Utilisez une boucle (`while` ou `for`) qui passe d’une lettre à la suivante.'),
                moulinette({
                  tests: `${PROTOTYPES}void ft_print_alphabet(void);
int main(void)
{
    ft_print_alphabet(); write(1, "\\n", 1);
    return 0;
}`,
                  attendu: ['abcdefghijklmnopqrstuvwxyz'],
                  cas: ['ft_print_alphabet()'],
                }),
              ),
              indices: ['Partez d’une variable `char lettre = \'a\';`.', 'Tant que `lettre <= \'z\'` : affichez-la, puis passez à la suivante.'],
              solution:
                "void ft_print_alphabet(void)\n{\n    char lettre;\n\n    lettre = 'a';\n    while (lettre <= 'z')\n    {\n        ft_putchar(lettre);\n        lettre = lettre + 1;\n    }\n}",
            },
          ],
        },
        {
          id: 'ft-is-negative',
          titre: 'ft_is_negative',
          outil: 'editeur',
          etapes: [
            {
              texte: `Les conditions en C ressemblent à celles de Python, avec des parenthèses et des accolades :

\`\`\`c
if (n > 10)
{
    ft_putchar('G');
}
else
{
    ft_putchar('P');
}
\`\`\`

**Exercice ft_is_negative.** Écrivez une fonction qui affiche \`N\` si l'entier passé en paramètre est négatif, et \`P\` s'il est positif ou nul.

\`\`\`c
void ft_is_negative(int n);
\`\`\`

> Fonction autorisée : \`write\`.`,
              exigences: '`N` pour un nombre négatif, `P` pour un nombre positif ou nul.',
              codeDepart:
                '#include <unistd.h>\n\nvoid ft_putchar(char c)\n{\n    write(1, &c, 1);\n}\n\nvoid ft_is_negative(int n)\n{\n    \n}\n\nint main(void)\n{\n    ft_is_negative(-3);\n    ft_putchar(\'\\n\');\n    return 0;\n}\n',
              verifier: toutes(
                SEULEMENT_WRITE,
                moulinette({
                  tests: `${PROTOTYPES}void ft_is_negative(int n);
int main(void)
{
    ft_is_negative(-5); write(1, "\\n", 1);
    ft_is_negative(42); write(1, "\\n", 1);
    ft_is_negative(0); write(1, "\\n", 1);
    ft_is_negative(-2147483648); write(1, "\\n", 1);
    ft_is_negative(2147483647); write(1, "\\n", 1);
    return 0;
}`,
                  attendu: ['N', 'P', 'P', 'N', 'P'],
                  cas: ['ft_is_negative(-5)', 'ft_is_negative(42)', 'ft_is_negative(0)', 'ft_is_negative(-2147483648)', 'ft_is_negative(2147483647)'],
                }),
              ),
              indices: ['Zéro n’est pas négatif : il doit afficher `P`. Quelle comparaison utiliser ?'],
              solution: "void ft_is_negative(int n)\n{\n    if (n < 0)\n        ft_putchar('N');\n    else\n        ft_putchar('P');\n}",
            },
          ],
        },
        {
          id: 'ft-putnbr',
          titre: 'ft_putnbr',
          outil: 'editeur',
          etapes: [
            {
              texte: `Un exercice classique de la piscine. Avec seulement \`write\`, comment afficher un nombre comme \`-4096\` ?

**Exercice ft_putnbr.** Écrivez une fonction qui affiche l'entier passé en paramètre. Elle doit fonctionner pour **tous** les \`int\`, y compris \`0\`, les négatifs et les valeurs extrêmes \`2147483647\` et \`-2147483648\`.

\`\`\`c
void ft_putnbr(int nb);
\`\`\`

Quelques outils :

- \`nb % 10\` donne le dernier chiffre, \`nb / 10\` enlève le dernier chiffre ;
- le caractère du chiffre \`d\` s'obtient avec \`'0' + d\` ;
- une fonction peut s'appeler elle-même (on dit qu'elle est **récursive**).

> Fonction autorisée : \`write\`. Prenez le temps de réfléchir sur papier avant de coder.`,
              exigences: 'Afficher n’importe quel `int`, y compris `-2147483648`.',
              codeDepart:
                '#include <unistd.h>\n\nvoid ft_putchar(char c)\n{\n    write(1, &c, 1);\n}\n\nvoid ft_putnbr(int nb)\n{\n    \n}\n\nint main(void)\n{\n    ft_putnbr(-4096);\n    ft_putchar(\'\\n\');\n    return 0;\n}\n',
              verifier: toutes(
                SEULEMENT_WRITE,
                moulinette({
                  tests: `${PROTOTYPES}void ft_putnbr(int nb);
int main(void)
{
    ft_putnbr(0); write(1, "\\n", 1);
    ft_putnbr(7); write(1, "\\n", 1);
    ft_putnbr(42); write(1, "\\n", 1);
    ft_putnbr(-42); write(1, "\\n", 1);
    ft_putnbr(1000); write(1, "\\n", 1);
    ft_putnbr(2147483647); write(1, "\\n", 1);
    ft_putnbr(-2147483648); write(1, "\\n", 1);
    return 0;
}`,
                  attendu: ['0', '7', '42', '-42', '1000', '2147483647', '-2147483648'],
                  cas: ['ft_putnbr(0)', 'ft_putnbr(7)', 'ft_putnbr(42)', 'ft_putnbr(-42)', 'ft_putnbr(1000)', 'ft_putnbr(2147483647)', 'ft_putnbr(-2147483648)'],
                }),
              ),
              indices: [
                'Commencez par les nombres positifs à un seul chiffre : `ft_putchar(\'0\' + nb)`.',
                'Pour un nombre à plusieurs chiffres, affichez d’abord `nb / 10` (en rappelant `ft_putnbr`), puis le dernier chiffre `nb % 10`.',
                'Pour un nombre négatif : affichez `-`, puis le nombre opposé `-nb`.',
                '`-(-2147483648)` ne tient pas dans un `int`. Traitez ce cas à part, ou travaillez avec un `long long` (ici, un `long` ne fait que 32 bits).',
              ],
              solution:
                "void ft_putnbr(int nb)\n{\n    long long n;\n\n    n = nb;\n    if (n < 0)\n    {\n        ft_putchar('-');\n        n = -n;\n    }\n    if (n >= 10)\n        ft_putnbr(n / 10);\n    ft_putchar('0' + n % 10);\n}",
            },
          ],
        },
      ],
    },
      ...chapitresJours0102,
      ...chapitresJours0305,
    ]),
  ],
  modules: [
    {
      titre: PISCINE,
      description:
        "Des exercices courts dans l'esprit des piscines de 42 et d'Epitech : une moulinette teste chaque fonction, et la plupart des fonctions toutes prêtes sont interdites. Il permet de s'entraîner à résoudre un problème avec très peu d'outils, ou de préparer une piscine. Ce module suppose les bases vues dans le parcours (conditions, boucles, fonctions) ; l'appel système write y est présenté dès le deuxième exercice.",
    },
  ],
};

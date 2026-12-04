import type { Chapitre, Verificateur } from '../types';
import { codeEvite, codeUtile, codeUtilise, lignes, moulinette, regle, sansErreur, sortieEgale, toutes } from '../verifs';

/**
 * Piscine : jours 03 à 05 (pointeurs, chaînes, conversions).
 * Chaque exercice est une fonction au prototype imposé ; la moulinette l'appelle
 * sur de nombreux cas, y compris les cas limites, et compare chaque ligne affichée.
 */

/** Code C écrit tel quel : `\n` reste une séquence d'échappement du C. */
const C = String.raw;

// ——— Fonctions interdites ———

const AFFICHAGE = ['printf', 'puts', 'putchar', 'fputs', 'fputc', 'fprintf', 'putc', 'dprintf', 'fwrite', 'sprintf', 'snprintf'];
const BIBLIOTHEQUE = [
  'strlen', 'strcpy', 'strncpy', 'strcat', 'strncat', 'strcmp', 'strncmp', 'strstr', 'strchr', 'strrchr', 'strdup',
  'strlcpy', 'strlcat', 'memcpy', 'memmove', 'memset', 'memcmp', 'bzero', 'atoi', 'atol', 'atoll', 'strtol', 'strtoll',
  'strtoul', 'sscanf', 'isalpha', 'isdigit', 'isalnum', 'isspace', 'isupper', 'islower', 'isprint', 'toupper', 'tolower',
  'qsort', 'malloc',
];

/** Retire la fonction main : comme à la piscine, le main d'essai n'est pas rendu et peut tout utiliser. */
function sansMain(code: string): string {
  const debut = /\bint\s+main\s*\([^)]*\)\s*\{/.exec(code);
  if (!debut) return code;
  let profondeur = 1;
  let i = debut.index + debut[0].length;
  while (i < code.length && profondeur > 0) {
    if (code[i] === '{') profondeur++;
    else if (code[i] === '}') profondeur--;
    i++;
  }
  return code.slice(0, debut.index) + code.slice(i);
}

function interditesHorsMain(fonctions: string[], autorisees: string): Verificateur {
  return regle((ctx) => {
    const code = sansMain(codeUtile(ctx.code, ctx.langage));
    const trouvee = fonctions.find((f) => new RegExp(`\\b${f}\\s*\\(`).test(code));
    return trouvee
      ? `\`${trouvee}()\` est interdite dans vos fonctions : ${autorisees}. Seul votre \`main\` d’essai peut s’en servir.`
      : null;
  });
}

const SEULEMENT_WRITE = interditesHorsMain([...AFFICHAGE, ...BIBLIOTHEQUE], 'seule `write` est autorisée');
const AUCUNE_FONCTION = interditesHorsMain(['write', ...AFFICHAGE, ...BIBLIOTHEQUE], 'aucune fonction n’est autorisée');

// ——— Moulinette ———

interface Cas {
  /** Instructions C qui appellent la fonction testée et affichent exactement une ligne. */
  code: string;
  attendu: string;
  /** Description du cas, reprise dans le message d'échec. */
  cas: string;
}

/** Programme de test : chaque cas dans son propre bloc, une ligne affichée par cas. */
function moulinetteCas(entete: string, liste: Cas[]): Verificateur {
  const blocs = liste.map((x) => `    {\n        ${x.code}\n    }`).join('\n');
  return moulinette({
    tests: `#include <unistd.h>\n#include <stdio.h>\n\n${entete}\nint main(void)\n{\n${blocs}\n    return 0;\n}\n`,
    attendu: liste.map((x) => x.attendu),
    cas: liste.map((x) => x.cas),
  });
}

const ECHAPPEMENTS: Record<string, string> = { '\\': '\\\\', '"': '\\"', '\n': '\\n', '\t': '\\t', '\v': '\\v', '\f': '\\f', '\r': '\\r' };

/** Écrit une chaîne JavaScript sous forme de chaîne littérale C : "a\tb". */
function litteral(s: string): string {
  return `"${s.replace(/[\\"\n\t\v\f\r]/g, (x) => ECHAPPEMENTS[x])}"`;
}

/** Fonctions utilitaires du programme de test (préfixe ldc_ pour ne pas gêner celles de l'élève). */
const REMPLIR = C`static void ldc_remplir(char *t, int n)
{
    int i;

    i = 0;
    while (i < n - 1)
    {
        t[i] = 'X';
        i++;
    }
    t[n - 1] = '\0';
}
`;

const COPIER = C`static void ldc_copier(char *t, char *s)
{
    int i;

    i = 0;
    while (s[i] != '\0')
    {
        t[i] = s[i];
        i++;
    }
    t[i] = '\0';
}
`;

const RETOUR = C`static void ldc_retour(char *r, char *attendu, char *nom)
{
    if (r == attendu)
        printf("%s\n", nom);
    else if (r == NULL)
        printf("NULL\n");
    else
        printf("une autre adresse\n");
}
`;

const TABLEAU = C`static void ldc_tableau(int *t, int n)
{
    int i;

    i = 0;
    while (i < n)
    {
        if (i > 0)
            printf(" ");
        printf("%d", t[i]);
        i++;
    }
    printf("\n");
}
`;

const CASES = C`static void ldc_cases(char *t, int n)
{
    int i;

    i = 0;
    while (i < n)
    {
        if (t[i] == '\0')
            printf("\\0");
        else
            printf("%c", t[i]);
        i++;
    }
    printf("\n");
}
`;

// ——— Résultats attendus, calculés une fois pour toutes ———

function refStrcmp(a: string, b: string, n = Infinity): number {
  let i = 0;
  while (i < n && i < a.length && a[i] === b[i]) i++;
  if (i === n) return 0;
  return (a.charCodeAt(i) || 0) - (b.charCodeAt(i) || 0);
}

function estBlanc(x: string | undefined): boolean {
  return x !== undefined && (x === ' ' || (x >= '\t' && x <= '\r'));
}

/** atoi version piscine, dans une base quelconque (chaîne de symboles). */
function refAtoi(s: string, base = '0123456789'): number {
  let i = 0;
  while (estBlanc(s[i])) i++;
  let signe = 1;
  while (s[i] === '+' || s[i] === '-') {
    if (s[i] === '-') signe = -signe;
    i++;
  }
  let res = 0;
  while (i < s.length && base.includes(s[i])) {
    res = res * base.length + base.indexOf(s[i]);
    i++;
  }
  return res * signe;
}

function baseValide(base: string, blancsInterdits: boolean): boolean {
  if (base.length < 2) return false;
  for (let i = 0; i < base.length; i++) {
    if (base[i] === '+' || base[i] === '-') return false;
    if (blancsInterdits && estBlanc(base[i])) return false;
    if (base.indexOf(base[i], i + 1) !== -1) return false;
  }
  return true;
}

function refPutnbrBase(n: number, base: string): string {
  if (!baseValide(base, false)) return '';
  let x = Math.abs(n);
  let s = '';
  do {
    s = base[x % base.length] + s;
    x = Math.floor(x / base.length);
  } while (x > 0);
  return (n < 0 ? '-' : '') + s;
}

/** Les 10 premières cases d'un tableau rempli de X après strncpy, \0 écrit en toutes lettres. */
function refStrncpy(src: string, n: number): string {
  const cases = Array.from({ length: 10 }, () => 'X');
  for (let i = 0; i < n && i < 10; i++) cases[i] = i < src.length ? src[i] : C`\0`;
  return cases.join('');
}

// ——— Cas de test ———

const casStrlen: Cas[] = [
  ...['Bonjour', '', 'a', 'Hello, World!', '   '].map((s) => ({
    code: C`printf("%d\n", ft_strlen(${litteral(s)}));`,
    attendu: String(s.length),
    cas: `ft_strlen(${litteral(s)})`,
  })),
  {
    code: C`char s[6] = {'a', 'b', '\0', 'c', 'd', '\0'}; printf("%d\n", ft_strlen(s));`,
    attendu: '2',
    cas: C`ft_strlen("ab\0cd")`,
  },
  {
    code: C`char s[1001]; int k = 0; while (k < 1000) { s[k] = 'x'; k++; } s[1000] = '\0'; printf("%d\n", ft_strlen(s));`,
    attendu: '1000',
    cas: 'ft_strlen sur une chaîne de 1000 caractères',
  },
];

const casStrncpy: Cas[] = (
  [
    ['abc', 6],
    ['Bonjour', 3],
    ['abc', 3],
    ['abc', 4],
    ['', 2],
    ['abc', 0],
    ['Bonjour', 10],
  ] as [string, number][]
).map(([s, n]) => ({
  code: C`char d[12]; ldc_remplir(d, 12); ft_strncpy(d, ${litteral(s)}, ${n}); ldc_cases(d, 10);`,
  attendu: refStrncpy(s, n),
  cas: `ft_strncpy(dest, ${litteral(s)}, ${n})`,
}));

const casStrIsAlpha: Cas[] = ['Bonjour', 'ABCxyz', '', 'ZzAa', 'Bonjour !', 'abc1', '1abc', '@', '[', '_', '{', 'abc def'].map((s) => ({
  code: C`printf("%d\n", ft_str_is_alpha(${litteral(s)}));`,
  attendu: /^[A-Za-z]*$/.test(s) ? '1' : '0',
  cas: `ft_str_is_alpha(${litteral(s)})`,
}));

const casStrupcase: Cas[] = [
  ...['Bonjour', 'hello, world 42 !', 'DEJA', '', 'azAZ{@['].map((s) => ({
    code: C`char s[] = ${litteral(s)}; ft_strupcase(s); printf("\"%s\"\n", s);`,
    attendu: `"${s.replace(/[a-z]/g, (x) => x.toUpperCase())}"`,
    cas: `ft_strupcase(${litteral(s)})`,
  })),
  {
    code: C`char s[] = "abc"; ldc_retour(ft_strupcase(s), s, "str");`,
    attendu: 'str',
    cas: 'valeur renvoyée par ft_strupcase(str)',
  },
];

const casStrcmp: Cas[] = (
  [
    ['abc', 'abc'],
    ['abc', 'abd'],
    ['abd', 'abc'],
    ['abc', 'ab'],
    ['ab', 'abc'],
    ['', ''],
    ['', 'a'],
    ['Bonjour', 'bonjour'],
    ['abcdef', 'abcxyz'],
    ['Hello', 'Hello, World'],
  ] as [string, string][]
).map(([a, b]) => ({
  code: C`printf("%d\n", ft_strcmp(${litteral(a)}, ${litteral(b)}));`,
  attendu: String(refStrcmp(a, b)),
  cas: `ft_strcmp(${litteral(a)}, ${litteral(b)})`,
}));

const casStrncmp: Cas[] = (
  [
    ['abcdef', 'abcxyz', 3],
    ['abcdef', 'abcxyz', 4],
    ['abc', 'abc', 10],
    ['abc', 'xyz', 0],
    ['ab', 'abc', 3],
    ['ab', 'abc', 2],
    ['zebre', 'zebu', 5],
    ['', '', 1],
    ['Bonjour', 'Bonsoir', 3],
    ['Bonjour', 'Bonsoir', 4],
  ] as [string, string, number][]
).map(([a, b, n]) => ({
  code: C`printf("%d\n", ft_strncmp(${litteral(a)}, ${litteral(b)}, ${n}));`,
  attendu: String(refStrncmp(a, b, n)),
  cas: `ft_strncmp(${litteral(a)}, ${litteral(b)}, ${n})`,
}));

function refStrncmp(a: string, b: string, n: number): number {
  return refStrcmp(a, b, n);
}

const casStrcat: Cas[] = [
  ...(
    [
      ['Bonjour', ' le monde'],
      ['', 'abc'],
      ['abc', ''],
      ['', ''],
      ['42', ' Paris'],
    ] as [string, string][]
  ).map(([d, s]) => ({
    code: C`char d[40]; ldc_remplir(d, 40); ldc_copier(d, ${litteral(d)}); ft_strcat(d, ${litteral(s)}); printf("\"%s\"\n", d);`,
    attendu: `"${d}${s}"`,
    cas: `ft_strcat(dest, ${litteral(s)}) quand dest contient ${litteral(d)}`,
  })),
  {
    code: C`char d[40]; ldc_remplir(d, 40); ldc_copier(d, "ab"); ft_strcat(d, "cd"); ft_strcat(d, "ef"); printf("\"%s\"\n", d);`,
    attendu: '"abcdef"',
    cas: 'ft_strcat(dest, "cd") puis ft_strcat(dest, "ef") quand dest contient "ab"',
  },
  {
    code: C`char d[40]; ldc_remplir(d, 40); ldc_copier(d, "ab"); ldc_retour(ft_strcat(d, "cd"), d, "dest");`,
    attendu: 'dest',
    cas: 'valeur renvoyée par ft_strcat(dest, "cd")',
  },
];

const casStrstr: Cas[] = (
  [
    ['Bonjour le monde', 'le'],
    ['Bonjour le monde', 'Bonjour'],
    ['Bonjour le monde', 'monde'],
    ['Bonjour le monde', 'Monde'],
    ['le chat et le chien', 'le chien'],
    ['aaab', 'aab'],
    ['ababc', 'abc'],
    ['abc', 'abcd'],
    ['abc', ''],
    ['', ''],
    ['', 'a'],
  ] as [string, string][]
).map(([s, f]) => {
  const position = s.indexOf(f);
  return {
    code: C`char s[] = ${litteral(s)}; ldc_resultat(s, ft_strstr(s, ${litteral(f)}));`,
    attendu: position === -1 ? 'NULL' : `"${s.slice(position)}"`,
    cas: `ft_strstr(${litteral(s)}, ${litteral(f)})`,
  };
});

const casAtoiChiffres: Cas[] = ['1234', '0', '42abc', '7', 'abc', '', '0042', '12 34', '2147483647'].map((s) => ({
  code: C`printf("%d\n", ft_atoi(${litteral(s)}));`,
  attendu: String(/^\d*/.exec(s)![0] === '' ? 0 : Number(/^\d*/.exec(s)![0])),
  cas: `ft_atoi(${litteral(s)})`,
}));

const casAtoi: Cas[] = [
  '42',
  '   -42',
  ' ---+--+1234ab567',
  '-+-5',
  '\t\n\v\f\r 12',
  '+0',
  '- 5',
  'abc',
  '',
  '+',
  '5-3',
  '  +00123x',
  '2147483647',
  '-2147483648',
].map((s) => ({
  code: C`printf("%d\n", ft_atoi(${litteral(s)}));`,
  attendu: String(refAtoi(s)),
  cas: `ft_atoi(${litteral(s)})`,
}));

const DECIMALE = '0123456789';
const HEXA = '0123456789ABCDEF';
const HEXA_MIN = '0123456789abcdef';

function casPutnbrBase(liste: [number, string][]): Cas[] {
  return liste.map(([n, base]) => ({
    // Rien n'est affiché avant l'appel : si la fonction plante, la moulinette le signale clairement.
    code: C`ft_putnbr_base(${n}, ${litteral(base)}); printf("$\n");`,
    attendu: `${refPutnbrBase(n, base)}$`,
    cas: `ft_putnbr_base(${n}, ${litteral(base)})`,
  }));
}

const BASES_VALIDES: [number, string][] = [
  [42, DECIMALE],
  [-42, DECIMALE],
  [0, DECIMALE],
  [13, '01'],
  [42, '01'],
  [255, HEXA],
  [-255, HEXA_MIN],
  [42, 'poneyvif'],
  [5, 'ab'],
  [2147483647, HEXA],
  [-2147483648, '01'],
  [-2147483648, DECIMALE],
];

const BASES_INVALIDES: [number, string][] = [
  [42, ''],
  [42, '0'],
  [42, '0120'],
  [42, 'aa'],
  [42, '01+'],
  [42, '-01'],
  [-42, '0123456789-'],
];

const casAtoiBase: Cas[] = (
  [
    ['101010', '01'],
    ['  ---ff', HEXA_MIN],
    ['FF', HEXA_MIN],
    ['7fffffff', HEXA_MIN],
    ['-2147483648', DECIMALE],
    ['vn', 'poneyvif'],
    ['12xyz', DECIMALE],
    ['\t +-+1010', '01'],
    ['', '01'],
    ['42', '0'],
    ['42', ''],
    ['42', '0123456789+'],
    ['10', '0 1'],
    ['11', '\t01'],
    ['42', '01234567892'],
  ] as [string, string][]
).map(([s, base]) => ({
  code: C`printf("%d\n", ft_atoi_base(${litteral(s)}, ${litteral(base)}));`,
  attendu: String(baseValide(base, true) ? refAtoi(s, base) : 0),
  cas: `ft_atoi_base(${litteral(s)}, ${litteral(base)})`,
}));

// ——— Jour 03 : pointeurs ———

const jour03: Chapitre = {
  titre: 'Jour 03 : pointeurs',
  pages: [
    {
      id: 'ft-ft',
      titre: 'Adresses et pointeurs : ft_ft',
      outil: 'editeur',
      etapes: [
        {
          texte: `La mémoire de l'ordinateur est une longue suite de cases d'un octet, numérotées. Le numéro d'une case est son **adresse**.

Chaque variable occupe quelques cases : un \`char\` en occupe 1, un \`int\` en occupe 4. L'adresse d'une variable est celle de sa première case. On l'obtient avec l'opérateur \`&\` :

\`\`\`c
int n;

n = 42;
printf("%d\\n", n);    /* la valeur : 42 */
printf("%p\\n", &n);   /* l'adresse, par exemple 0xffff8 */
\`\`\`

Avec \`printf\`, \`%p\` affiche une adresse en hexadécimal (le préfixe \`0x\` l'annonce). Vous avez déjà rencontré \`&\` : \`write(1, &c, 1)\` donne à \`write\` l'adresse de \`c\`, et \`scanf("%d", &n)\` donne à \`scanf\` l'adresse de \`n\` pour qu'il puisse y ranger le nombre lu.

Complétez le programme pour qu'il affiche, sur une deuxième ligne, l'adresse de \`n\` au format \`Adresse : 0x…\`.`,
          exigences: 'Deux lignes : `Valeur : 42`, puis `Adresse : ` suivi de l’adresse de `n`, obtenue avec `&n` et affichée avec `%p`.',
          codeDepart: C`#include <stdio.h>

int main(void)
{
    int n;

    n = 42;
    printf("Valeur : %d\n", n);
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            codeUtilise(/&\s*n\b/, 'Obtenez l’adresse de `n` avec `&n`.'),
            regle((ctx) => {
              const l = lignes(ctx.sortie);
              if (l[0] !== 'Valeur : 42') return 'La première ligne doit rester `Valeur : 42`.';
              if (l[1] === undefined) return 'Il manque la deuxième ligne : `Adresse : ` suivi de l’adresse de `n`.';
              if (!/^Adresse : 0x[0-9a-f]+$/.test(l[1])) {
                return `La deuxième ligne doit être \`Adresse : \` suivi de l’adresse, affichée avec \`%p\`. Votre programme affiche « ${l[1]} ».`;
              }
              if (l.length > 2) return 'Affichez seulement deux lignes.';
              return null;
            }),
          ),
          indices: ['Ajoutez un deuxième `printf` juste avant `return 0;`.', 'Le format est `"Adresse : %p\\n"` et la valeur à afficher est `&n`.'],
          solution: C`#include <stdio.h>

int main(void)
{
    int n;

    n = 42;
    printf("Valeur : %d\n", n);
    printf("Adresse : %p\n", &n);
    return 0;
}`,
        },
        {
          texte: `Une adresse est une valeur comme une autre : on peut la ranger dans une variable. Une variable qui contient une adresse s'appelle un **pointeur**. Son type indique ce qui se trouve à cette adresse :

\`\`\`c
int n;
int *p;     /* p contiendra l'adresse d'un int */

n = 42;
p = &n;     /* p pointe sur n */
\`\`\`

L'étoile \`*\` placée devant un pointeur donne accès à la variable pointée. On dit qu'on **déréférence** le pointeur :

\`\`\`c
printf("%d\\n", *p);   /* lit n à travers p : affiche 42 */
*p = 7;               /* écrit dans n à travers p : n vaut maintenant 7 */
\`\`\`

L'étoile a donc deux rôles. Dans une déclaration (\`int *p;\`), elle indique que \`p\` est un pointeur. Dans une instruction (\`*p = 7;\`), elle désigne la variable pointée.

Complétez le programme : faites pointer \`p\` sur \`n\`, puis donnez la valeur 21 à \`n\` **en passant par \`p\`**, sans écrire \`n =\`.`,
          exigences: 'Faire pointer `p` sur `n`, puis modifier `n` à travers `*p`. Le programme affiche `n vaut 21`.',
          codeDepart: C`#include <stdio.h>

int main(void)
{
    int n;
    int *p;

    n = 10;
    /* Votre code ici */
    printf("n vaut %d\n", n);
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            codeUtilise(/\bp\s*=\s*&\s*n\b/, 'Faites d’abord pointer `p` sur `n` : rangez dans `p` l’adresse de `n`.'),
            regle((ctx) => {
              const affectations = codeUtile(ctx.code, ctx.langage).match(/\bn\s*[-+*/]?=(?!=)/g) ?? [];
              return affectations.length > 1 ? 'Ne modifiez pas `n` directement : passez par le pointeur, avec `*p`.' : null;
            }),
            codeUtilise(/\*\s*p\s*[-+*/]?=(?!=)/, 'Modifiez `n` à travers le pointeur : `*p = …;`.'),
            sortieEgale('n vaut 21'),
          ),
          indices: ['Pour faire pointer `p` sur `n`, rangez dans `p` l’adresse de `n`.', 'Deux lignes suffisent : `p = &n;` puis `*p = 21;`.'],
          solution: C`#include <stdio.h>

int main(void)
{
    int n;
    int *p;

    n = 10;
    p = &n;
    *p = 21;
    printf("n vaut %d\n", n);
    return 0;
}`,
        },
        {
          texte: `En C, quand on appelle une fonction, chaque paramètre reçoit une **copie** de la valeur passée. Observez ce programme :

\`\`\`c
void ajoute_un(int x)
{
    x = x + 1;
}

int main(void)
{
    int n;

    n = 5;
    ajoute_un(n);
    printf("%d\\n", n);
    return 0;
}
\`\`\``,
          qcm: {
            question: 'Qu’affiche ce programme ?',
            choix: ['`6`', '`5`', 'Rien : il ne compile pas.'],
            bonne: 1,
            explication:
              '`x` est une copie de `n`. La fonction augmente sa copie, puis cette copie disparaît à la fin de l’appel : `n` vaut toujours `5`.',
          },
        },
        {
          texte: `Pour qu'une fonction puisse modifier une variable de celui qui l'appelle, on lui passe l'**adresse** de cette variable. Le paramètre est alors un pointeur, et la fonction écrit à travers lui :

\`\`\`c
void ajoute_un(int *x)
{
    *x = *x + 1;
}

/* dans main : */
ajoute_un(&n);   /* n passe de 5 à 6 */
\`\`\`

La fonction reçoit toujours une copie, mais c'est une copie de l'adresse : elle désigne la même case mémoire que \`n\`. C'est pour cette raison que \`scanf\` a besoin de \`&n\`.

**Exercice ft_ft.** Écrivez une fonction qui reçoit l'adresse d'un entier et donne la valeur 42 à cet entier.

\`\`\`c
void ft_ft(int *nbr);
\`\`\`

> Fonctions autorisées : aucune. Comme à la piscine, votre \`main\` ne sert qu'à vos essais : vous pouvez y utiliser \`printf\`. La moulinette l'ignore et appelle directement votre fonction.`,
          exigences: 'Après `ft_ft(&n);`, `n` vaut 42. Aucune fonction n’est autorisée.',
          codeDepart: C`#include <stdio.h>

void ft_ft(int *nbr)
{

}

int main(void)
{
    int n;

    n = 0;
    ft_ft(&n);
    printf("%d\n", n);
    return 0;
}
`,
          verifier: toutes(
            AUCUNE_FONCTION,
            moulinetteCas('void ft_ft(int *nbr);\n', [
              { code: C`int n = 0; ft_ft(&n); printf("%d\n", n);`, attendu: '42', cas: 'n = 0 puis ft_ft(&n)' },
              { code: C`int n = -7; ft_ft(&n); printf("%d\n", n);`, attendu: '42', cas: 'n = -7 puis ft_ft(&n)' },
              {
                code: C`int a = 1; int n = 5; int b = 3; ft_ft(&n); printf("a = %d, n = %d, b = %d\n", a, n, b);`,
                attendu: 'a = 1, n = 42, b = 3',
                cas: 'a = 1, n = 5, b = 3 puis ft_ft(&n)',
              },
            ]),
          ),
          indices: ['`nbr` contient l’adresse de l’entier. Comment désigner l’entier lui-même ?', 'Écrivez dans la variable pointée : `*nbr = 42;`.'],
          solution: C`void ft_ft(int *nbr)
{
    *nbr = 42;
}`,
          puzzle: false,
        },
      ],
    },
    {
      id: 'ft-swap',
      titre: 'ft_swap',
      outil: 'editeur',
      etapes: [
        {
          texte: `Pour échanger le contenu de deux verres, il faut un troisième verre. En C, c'est la même chose : pour échanger deux variables, on passe par une variable temporaire.

\`\`\`c
tmp = a;
a = b;
b = tmp;
\`\`\`

Écrire \`a = b;\` puis \`b = a;\` ne fonctionne pas : après la première instruction, l'ancienne valeur de \`a\` est perdue.

**Exercice ft_swap.** Écrivez une fonction qui échange les valeurs de deux entiers dont elle reçoit les adresses.

\`\`\`c
void ft_swap(int *a, int *b);
\`\`\`

> Fonctions autorisées : aucune.`,
          exigences: 'Après `ft_swap(&x, &y);`, `x` contient l’ancienne valeur de `y`, et inversement.',
          codeDepart: C`#include <stdio.h>

void ft_swap(int *a, int *b)
{

}

int main(void)
{
    int x;
    int y;

    x = 1;
    y = 2;
    ft_swap(&x, &y);
    printf("x = %d, y = %d\n", x, y);
    return 0;
}
`,
          verifier: toutes(
            AUCUNE_FONCTION,
            moulinetteCas(
              'void ft_swap(int *a, int *b);\n',
              (
                [
                  [1, 2],
                  [-5, 42],
                  [7, 7],
                  [0, -1],
                  [2147483647, -2147483648],
                ] as [number, number][]
              ).map(([x, y]) => ({
                code: C`int x = ${x}; int y = ${y}; ft_swap(&x, &y); printf("x = %d, y = %d\n", x, y);`,
                attendu: `x = ${y}, y = ${x}`,
                cas: `x = ${x}, y = ${y} puis ft_swap(&x, &y)`,
              })),
            ),
          ),
          indices: [
            'Déclarez une variable `int tmp;` dans la fonction.',
            'Rangez `*a` dans `tmp`, copiez `*b` dans `*a`, puis `tmp` dans `*b`.',
          ],
          solution: C`void ft_swap(int *a, int *b)
{
    int tmp;

    tmp = *a;
    *a = *b;
    *b = tmp;
}`,
        },
      ],
    },
    {
      id: 'ft-div-mod',
      titre: 'ft_div_mod et ft_ultimate_div_mod',
      outil: 'editeur',
      etapes: [
        {
          texte: `Une fonction ne renvoie qu'une seule valeur avec \`return\`. Pour qu'elle en produise plusieurs, on lui donne des adresses où ranger ses résultats.

Rappel sur les entiers : \`a / b\` donne le quotient de la division entière (la partie décimale est supprimée) et \`a % b\` le reste. Par exemple, \`17 / 5\` vaut \`3\` et \`17 % 5\` vaut \`2\`. Avec un nombre négatif, le quotient est arrondi vers zéro : \`-7 / 2\` vaut \`-3\` et \`-7 % 2\` vaut \`-1\`.

**Exercice ft_div_mod.** Écrivez une fonction qui divise \`a\` par \`b\`, range le quotient à l'adresse \`div\` et le reste à l'adresse \`mod\`.

\`\`\`c
void ft_div_mod(int a, int b, int *div, int *mod);
\`\`\`

> Fonctions autorisées : aucune. La moulinette ne teste pas de division par zéro.`,
          exigences: 'Ranger `a / b` dans l’entier pointé par `div`, et `a % b` dans celui pointé par `mod`.',
          codeDepart: C`#include <stdio.h>

void ft_div_mod(int a, int b, int *div, int *mod)
{

}

int main(void)
{
    int d;
    int m;

    d = 0;
    m = 0;
    ft_div_mod(17, 5, &d, &m);
    printf("div = %d, mod = %d\n", d, m);
    return 0;
}
`,
          verifier: toutes(
            AUCUNE_FONCTION,
            moulinetteCas(
              'void ft_div_mod(int a, int b, int *div, int *mod);\n',
              (
                [
                  [42, 10],
                  [17, 5],
                  [7, 2],
                  [-7, 2],
                  [5, 7],
                  [0, 3],
                  [2147483647, 1000],
                  [-2147483648, 10],
                ] as [number, number][]
              ).map(([a, b]) => ({
                code: C`int d = 0; int m = 0; ft_div_mod(${a}, ${b}, &d, &m); printf("div = %d, mod = %d\n", d, m);`,
                attendu: `div = ${Math.trunc(a / b)}, mod = ${a % b}`,
                cas: `ft_div_mod(${a}, ${b}, &div, &mod)`,
              })),
            ),
          ),
          indices: ['Le quotient s’écrit `a / b` et le reste `a % b`.', 'Rangez-les à travers les pointeurs : `*div = a / b;`, puis la même chose pour `*mod`.'],
          solution: C`void ft_div_mod(int a, int b, int *div, int *mod)
{
    *div = a / b;
    *mod = a % b;
}`,
          puzzle: false,
        },
        {
          texte: `**Exercice ft_ultimate_div_mod.** Cette fois, la fonction reçoit les adresses de \`a\` et de \`b\`. Elle range le quotient de \`a\` par \`b\` dans \`a\`, et le reste dans \`b\`.

\`\`\`c
void ft_ultimate_div_mod(int *a, int *b);
\`\`\`

Réfléchissez à l'ordre des opérations : dès que \`*a\` reçoit le quotient, l'ancienne valeur de \`a\` n'est plus disponible pour calculer le reste.

> Fonctions autorisées : aucune.`,
          exigences: 'Après `ft_ultimate_div_mod(&a, &b);`, `a` contient l’ancien `a / b` et `b` l’ancien `a % b`.',
          codeDepart: C`#include <stdio.h>

void ft_ultimate_div_mod(int *a, int *b)
{

}

int main(void)
{
    int a;
    int b;

    a = 17;
    b = 5;
    ft_ultimate_div_mod(&a, &b);
    printf("a = %d, b = %d\n", a, b);
    return 0;
}
`,
          verifier: toutes(
            AUCUNE_FONCTION,
            moulinetteCas(
              'void ft_ultimate_div_mod(int *a, int *b);\n',
              (
                [
                  [42, 10],
                  [17, 5],
                  [-7, 2],
                  [5, 7],
                  [100, 1],
                  [9, 3],
                ] as [number, number][]
              ).map(([a, b]) => ({
                code: C`int a = ${a}; int b = ${b}; ft_ultimate_div_mod(&a, &b); printf("a = %d, b = %d\n", a, b);`,
                attendu: `a = ${Math.trunc(a / b)}, b = ${a % b}`,
                cas: `a = ${a}, b = ${b} puis ft_ultimate_div_mod(&a, &b)`,
              })),
            ),
          ),
          indices: [
            'Calculez d’abord le quotient et le reste dans deux variables locales.',
            'Ensuite seulement, rangez-les : `*a = div;` puis `*b = mod;`.',
          ],
          solution: C`void ft_ultimate_div_mod(int *a, int *b)
{
    int div;
    int mod;

    div = *a / *b;
    mod = *a % *b;
    *a = div;
    *b = mod;
}`,
        },
      ],
    },
    {
      id: 'ft-putstr',
      titre: 'Tableaux et chaînes : ft_putstr',
      outil: 'editeur',
      etapes: [
        {
          texte: `Un **tableau** regroupe plusieurs variables du même type, rangées côte à côte en mémoire :

\`\`\`c
int notes[4] = {12, 15, 9, 18};
\`\`\`

Les cases sont numérotées à partir de 0 : \`notes[0]\` vaut 12 et \`notes[3]\` vaut 18. La case \`notes[4]\` n'existe pas : la lire ou l'écrire est une erreur, que le C ne signale pas toujours.

On parcourt un tableau avec une boucle et un indice :

\`\`\`c
i = 0;
while (i < 4)
{
    printf("%d\\n", notes[i]);
    i++;
}
\`\`\`

\`i++\` est une écriture courte de \`i = i + 1\`.

Complétez le programme pour qu'il calcule, avec une boucle, la somme des cases du tableau \`notes\`.`,
          exigences: 'Calculer la somme avec une boucle qui lit `notes[i]`. Le programme affiche `Somme : 54`.',
          codeDepart: C`#include <stdio.h>

int main(void)
{
    int notes[4] = {12, 15, 9, 18};
    int somme;
    int i;

    somme = 0;
    i = 0;
    /* Votre boucle ici */
    printf("Somme : %d\n", somme);
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            codeUtilise(/\bwhile\b|\bfor\b/, 'Utilisez une boucle pour parcourir le tableau.'),
            codeUtilise(/notes\s*\[\s*[A-Za-z_]\w*\s*\]/, 'Dans la boucle, lisez la case `notes[i]`.'),
            codeEvite(/\b54\b/, 'La somme doit être calculée par le programme, et non écrite à la main.'),
            sortieEgale('Somme : 54'),
          ),
          indices: [
            'Tant que `i < 4` : ajoutez `notes[i]` à `somme`, puis passez à la case suivante.',
            'Dans la boucle : `somme = somme + notes[i];` puis `i++;`.',
          ],
          solution: C`#include <stdio.h>

int main(void)
{
    int notes[4] = {12, 15, 9, 18};
    int somme;
    int i;

    somme = 0;
    i = 0;
    while (i < 4)
    {
        somme = somme + notes[i];
        i++;
    }
    printf("Somme : %d\n", somme);
    return 0;
}`,
        },
        {
          texte: `Le nom d'un tableau, utilisé seul, donne l'adresse de sa première case. Et pour un pointeur \`p\`, \`p[i]\` désigne la variable située \`i\` cases plus loin. C'est ainsi qu'on passe un tableau à une fonction : on lui donne l'adresse de la première case.

\`\`\`c
void affiche_premiere(int *tab)
{
    printf("%d\\n", tab[0]);
}

/* dans main : */
affiche_premiere(notes);   /* même chose que affiche_premiere(&notes[0]) */
\`\`\`

Une **chaîne de caractères** est un tableau de \`char\` terminé par le caractère nul \`'\\0'\` (le caractère de code 0). La chaîne \`"Salut"\` occupe donc 6 cases :

\`\`\`texte
'S'  'a'  'l'  'u'  't'  '\\0'
\`\`\`

Une fonction qui reçoit une chaîne reçoit seulement l'adresse de son premier caractère : \`char *str\`. Elle ne connaît pas sa longueur ; elle avance jusqu'à rencontrer \`'\\0'\` :

\`\`\`c
i = 0;
while (str[i] != '\\0')
{
    /* str[i] est le caractère numéro i */
    i++;
}
\`\`\`

**Exercice ft_putstr.** Écrivez une fonction qui affiche, un par un, les caractères d'une chaîne.

\`\`\`c
void ft_putstr(char *str);
\`\`\`

> Fonction autorisée : \`write\`.`,
          exigences: '`ft_putstr("Bonjour")` affiche `Bonjour`, caractère par caractère. Seule `write` est autorisée.',
          codeDepart: C`#include <unistd.h>

void ft_putstr(char *str)
{

}

int main(void)
{
    ft_putstr("Bonjour\n");
    ft_putstr("Une seconde ligne\n");
    return 0;
}
`,
          verifier: toutes(
            SEULEMENT_WRITE,
            codeUtilise(/\bwrite\s*\(/, 'Utilisez `write` pour afficher les caractères.'),
            moulinetteCas('void ft_putstr(char *str);\n', [
              ...['Bonjour', '', 'a', 'Hello, World!', 'Trois mots ici'].map((s) => ({
                code: C`printf("\""); ft_putstr(${litteral(s)}); printf("\"\n");`,
                attendu: `"${s}"`,
                cas: `ft_putstr(${litteral(s)})`,
              })),
              {
                code: C`char s[6] = {'a', 'b', '\0', 'c', 'd', '\0'}; printf("\""); ft_putstr(s); printf("\"\n");`,
                attendu: '"ab"',
                cas: C`ft_putstr("ab\0cd")`,
              },
            ]),
          ),
          indices: [
            "Parcourez la chaîne avec un indice `i`, tant que `str[i]` n’est pas `'\\0'`.",
            'Pour afficher le caractère numéro `i` : `write(1, &str[i], 1);`.',
          ],
          solution: C`void ft_putstr(char *str)
{
    int i;

    i = 0;
    while (str[i] != '\0')
    {
        write(1, &str[i], 1);
        i++;
    }
}`,
        },
      ],
    },
    {
      id: 'ft-strlen',
      titre: 'ft_strlen',
      outil: 'editeur',
      etapes: [
        {
          texte: `La longueur d'une chaîne est le nombre de caractères situés avant le \`'\\0'\` final. La chaîne vide \`""\` a pour longueur 0 : elle ne contient que \`'\\0'\`.

Il existe une autre façon de parcourir une chaîne. \`str[i]\` et \`*(str + i)\` désignent la même case : on peut donc aussi faire avancer le pointeur lui-même.

\`\`\`c
while (*str != '\\0')
    str++;     /* str pointe maintenant sur le caractère suivant */
\`\`\`

Ajouter 1 à un pointeur le fait avancer d'une case du type pointé : d'un octet pour un \`char *\`, de quatre octets pour un \`int *\`. Les deux écritures sont correctes ; choisissez celle qui vous paraît la plus claire.

**Exercice ft_strlen.** Écrivez une fonction qui renvoie le nombre de caractères d'une chaîne.

\`\`\`c
int ft_strlen(char *str);
\`\`\`

> Fonctions autorisées : aucune. La fonction \`strlen\` de la bibliothèque standard est donc interdite.`,
          exigences: '`ft_strlen("Bonjour")` renvoie `7`, `ft_strlen("")` renvoie `0`. Aucune fonction n’est autorisée.',
          codeDepart: C`#include <stdio.h>

int ft_strlen(char *str)
{
    return (0);
}

int main(void)
{
    printf("%d\n", ft_strlen("Bonjour"));
    return 0;
}
`,
          verifier: toutes(AUCUNE_FONCTION, moulinetteCas('int ft_strlen(char *str);\n', casStrlen)),
          indices: [
            'Comptez les caractères avec un indice `i` qui avance tant que `str[i]` n’est pas le caractère nul.',
            'Quand la boucle s’arrête, `i` est exactement la longueur : `return (i);`.',
          ],
          solution: C`int ft_strlen(char *str)
{
    int i;

    i = 0;
    while (str[i] != '\0')
        i++;
    return (i);
}`,
        },
      ],
    },
    {
      id: 'ft-rev-int-tab',
      titre: 'ft_rev_int_tab',
      outil: 'editeur',
      etapes: [
        {
          texte: `Une fonction qui reçoit un tableau reçoit l'adresse de sa première case. Elle travaille donc directement sur le tableau de l'appelant, sans copie : ses modifications restent visibles après l'appel. En revanche, elle ne connaît pas la taille du tableau ; il faut la lui donner.

\`\`\`c
void mettre_a_zero(int *tab, int size)
{
    int i;

    i = 0;
    while (i < size)
    {
        tab[i] = 0;
        i++;
    }
}
\`\`\`

Pour inverser un tableau de taille \`size\`, on échange la première case avec la dernière, la deuxième avec l'avant-dernière, et ainsi de suite jusqu'au milieu. La case \`i\` est échangée avec la case \`size - 1 - i\`.

**Exercice ft_rev_int_tab.** Écrivez une fonction qui inverse l'ordre des \`size\` premiers éléments d'un tableau d'entiers.

\`\`\`c
void ft_rev_int_tab(int *tab, int size);
\`\`\`

> Fonctions autorisées : aucune. La moulinette affiche tout le tableau après l'appel.`,
          exigences: 'Après l’appel, `{1, 2, 3, 4, 5}` devient `{5, 4, 3, 2, 1}`. Seules les `size` premières cases sont concernées.',
          codeDepart: C`#include <stdio.h>

void ft_rev_int_tab(int *tab, int size)
{

}

int main(void)
{
    int tab[5] = {1, 2, 3, 4, 5};
    int i;

    ft_rev_int_tab(tab, 5);
    i = 0;
    while (i < 5)
    {
        printf("%d ", tab[i]);
        i++;
    }
    printf("\n");
    return 0;
}
`,
          verifier: toutes(
            AUCUNE_FONCTION,
            moulinetteCas(
              `void ft_rev_int_tab(int *tab, int size);\n${TABLEAU}`,
              (
                [
                  [[1, 2, 3, 4, 5], 5],
                  [[1, 2, 3, 4], 4],
                  [[42], 1],
                  [[7, -3], 2],
                  [[1, 2, 3, 4, 5, 6], 3],
                  [[1, 2, 3], 0],
                ] as [number[], number][]
              ).map(([t, size]) => ({
                code: C`int t[${t.length}] = {${t.join(', ')}}; ft_rev_int_tab(t, ${size}); ldc_tableau(t, ${t.length});`,
                attendu: [...t.slice(0, size).reverse(), ...t.slice(size)].join(' '),
                cas: `ft_rev_int_tab({${t.join(', ')}}, ${size})`,
              })),
            ),
          ),
          indices: [
            'Une boucle avec `i` allant de `0` à `size / 2` (exclu) suffit : au-delà, vous remettriez les cases à leur place.',
            'Dans la boucle, échangez `tab[i]` et `tab[size - 1 - i]` en passant par une variable `tmp`.',
          ],
          solution: C`void ft_rev_int_tab(int *tab, int size)
{
    int i;
    int tmp;

    i = 0;
    while (i < size / 2)
    {
        tmp = tab[i];
        tab[i] = tab[size - 1 - i];
        tab[size - 1 - i] = tmp;
        i++;
    }
}`,
        },
      ],
    },
    {
      id: 'ft-sort-int-tab',
      titre: 'ft_sort_int_tab',
      outil: 'editeur',
      etapes: [
        {
          texte: `Trier un tableau, c'est ranger ses éléments du plus petit au plus grand. Voici une méthode simple :

1. Parcourez le tableau en comparant chaque case avec sa voisine de droite.
2. Si deux voisines sont dans le mauvais ordre, échangez-les et recommencez le parcours depuis le début.
3. Si vous arrivez au bout sans aucun échange, le tableau est trié.

Avec \`{5, 2, 4, 1}\` : on échange 5 et 2, ce qui donne \`{2, 5, 4, 1}\` ; on recommence et on échange 5 et 4 : \`{2, 4, 5, 1}\` ; puis 5 et 1 : \`{2, 4, 1, 5}\` ; puis 4 et 1 : \`{2, 1, 4, 5}\` ; puis 2 et 1 : \`{1, 2, 4, 5}\`. Le dernier parcours ne trouve plus rien à échanger.

Votre \`ft_swap\` sert ici : \`ft_swap(&tab[i], &tab[i + 1])\` échange deux cases voisines. Il est déjà écrit dans l'éditeur.

**Exercice ft_sort_int_tab.** Écrivez une fonction qui trie les \`size\` premiers éléments d'un tableau d'entiers par ordre croissant.

\`\`\`c
void ft_sort_int_tab(int *tab, int size);
\`\`\`

> Fonctions autorisées : aucune, en dehors de celles que vous écrivez vous-même, comme \`ft_swap\`.`,
          exigences: 'Après l’appel, les `size` premières cases sont rangées par ordre croissant.',
          codeDepart: C`#include <stdio.h>

void ft_swap(int *a, int *b)
{
    int tmp;

    tmp = *a;
    *a = *b;
    *b = tmp;
}

void ft_sort_int_tab(int *tab, int size)
{

}

int main(void)
{
    int tab[4] = {5, 2, 4, 1};
    int i;

    ft_sort_int_tab(tab, 4);
    i = 0;
    while (i < 4)
    {
        printf("%d ", tab[i]);
        i++;
    }
    printf("\n");
    return 0;
}
`,
          verifier: toutes(
            AUCUNE_FONCTION,
            moulinetteCas(
              `void ft_sort_int_tab(int *tab, int size);\n${TABLEAU}`,
              (
                [
                  [[5, 2, 4, 1], 4],
                  [[1, 2, 3], 3],
                  [[3, 2, 1], 3],
                  [[42], 1],
                  [[4, 4, 2, 2, 9], 5],
                  [[0, -1, 2147483647, -2147483648, 0], 5],
                  [[9, 8, 7, 1], 2],
                  [[3, 1, 2], 0],
                  [[12, -7, 33, 0, 5, 5, -20, 18, 1, 99, -3, 7, 64, -50, 2, 11, 8, -1, 40, 3], 20],
                ] as [number[], number][]
              ).map(([t, size]) => ({
                // -2147483648 s'écrit -2147483647 - 1 pour rester un int en C.
                code: C`int t[${t.length}] = {${t.map((v) => (v === -2147483648 ? '-2147483647 - 1' : String(v))).join(', ')}}; ft_sort_int_tab(t, ${size}); ldc_tableau(t, ${t.length});`,
                attendu: [...t.slice(0, size).sort((x, y) => x - y), ...t.slice(size)].join(' '),
                cas: `ft_sort_int_tab({${t.join(', ')}}, ${size})`,
              })),
            ),
          ),
          indices: [
            'Utilisez un indice `i` : la case `i` est comparée à la case `i + 1`, tant que `i + 1 < size`.',
            'Si `tab[i] > tab[i + 1]`, échangez-les avec `ft_swap(&tab[i], &tab[i + 1])` et remettez `i` à `0` ; sinon, passez à la case suivante.',
          ],
          solution: C`void ft_sort_int_tab(int *tab, int size)
{
    int i;

    i = 0;
    while (i + 1 < size)
    {
        if (tab[i] > tab[i + 1])
        {
            ft_swap(&tab[i], &tab[i + 1]);
            i = 0;
        }
        else
            i++;
    }
}`,
        },
      ],
    },
  ],
};

// ——— Jour 04 : chaînes de caractères ———

const jour04: Chapitre = {
  titre: 'Jour 04 : chaînes de caractères',
  pages: [
    {
      id: 'ft-strcpy',
      titre: 'ft_strcpy et ft_strncpy',
      outil: 'editeur',
      etapes: [
        {
          texte: `Une fonction peut renvoyer une adresse : son type de retour est alors un pointeur, par exemple \`char *\`.

Pour copier une chaîne, il faut une **destination** assez grande, réservée par l'appelant, par exemple un tableau :

\`\`\`c
char dest[20];

ft_strcpy(dest, "Bonjour");   /* dest contient maintenant "Bonjour" */
printf("%s\\n", dest);         /* %s affiche une chaîne */
\`\`\`

La copie doit inclure le \`'\\0'\` final : sans lui, \`dest\` n'est pas une chaîne valide, et rien n'indique où elle s'arrête.

**Exercice ft_strcpy.** Écrivez une fonction qui copie la chaîne \`src\` dans \`dest\`, \`'\\0'\` compris, et qui renvoie \`dest\`.

\`\`\`c
char *ft_strcpy(char *dest, char *src);
\`\`\`

> Fonctions autorisées : aucune. On suppose que \`dest\` est assez grand. Dans le \`main\` proposé, \`dest\` est rempli de \`X\` au départ : un \`'\\0'\` oublié s'y voit tout de suite.`,
          exigences: 'Copier `src` dans `dest`, `\'\\0\'` compris, puis renvoyer `dest`.',
          codeDepart: C`#include <stdio.h>

char *ft_strcpy(char *dest, char *src)
{
    return (dest);
}

int main(void)
{
    char dest[20] = "XXXXXXXXXXXXXXXXXXX";

    ft_strcpy(dest, "Bonjour");
    printf("%s\n", dest);
    return 0;
}
`,
          verifier: toutes(
            AUCUNE_FONCTION,
            moulinetteCas(`char *ft_strcpy(char *dest, char *src);\n${REMPLIR}${RETOUR}`, [
              ...['Bonjour', '', 'Hello, World!'].map((s) => ({
                code: C`char d[32]; ldc_remplir(d, 32); ft_strcpy(d, ${litteral(s)}); printf("\"%s\"\n", d);`,
                attendu: `"${s}"`,
                cas: `ft_strcpy(dest, ${litteral(s)})`,
              })),
              {
                code: C`char d[32]; ldc_remplir(d, 32); ft_strcpy(d, "Bonjour"); ft_strcpy(d, "abc"); printf("\"%s\"\n", d);`,
                attendu: '"abc"',
                cas: 'ft_strcpy(dest, "abc") quand dest contient déjà "Bonjour"',
              },
              {
                code: C`char d[32]; ldc_remplir(d, 32); ldc_retour(ft_strcpy(d, "42"), d, "dest");`,
                attendu: 'dest',
                cas: 'valeur renvoyée par ft_strcpy(dest, "42")',
              },
            ]),
          ),
          indices: [
            "Recopiez `src[i]` dans `dest[i]` tant que `src[i]` n’est pas `'\\0'`.",
            "Après la boucle, `i` est la position du `'\\0'` : écrivez `dest[i] = '\\0';`, puis `return (dest);`.",
          ],
          solution: C`char *ft_strcpy(char *dest, char *src)
{
    int i;

    i = 0;
    while (src[i] != '\0')
    {
        dest[i] = src[i];
        i++;
    }
    dest[i] = '\0';
    return (dest);
}`,
        },
        {
          texte: `\`strncpy\` est la version limitée de \`strcpy\` : elle n'écrit que dans les \`n\` premières cases de \`dest\`. Son comportement exact mérite d'être lu attentivement :

- si \`src\` compte moins de \`n\` caractères, elle copie \`src\`, puis écrit des \`'\\0'\` jusqu'à avoir rempli exactement \`n\` cases ;
- si \`src\` compte \`n\` caractères ou plus, elle copie les \`n\` premiers et **n'ajoute pas** de \`'\\0'\`.

Par exemple, si \`dest\` contient \`XXXXXXXX\` :

\`\`\`texte
ft_strncpy(dest, "abc", 6)      →  a b c \\0 \\0 \\0 X X
ft_strncpy(dest, "Bonjour", 3)  →  B o n X X X X X
\`\`\`

**Exercice ft_strncpy.** Écrivez une fonction qui reproduit exactement ce comportement et renvoie \`dest\`.

\`\`\`c
char *ft_strncpy(char *dest, char *src, unsigned int n);
\`\`\`

\`unsigned int\` est un entier qui ne peut pas être négatif. Déclarez aussi votre indice en \`unsigned int\` : comparer un \`int\` à un \`unsigned int\` provoque un avertissement du compilateur.

> Fonctions autorisées : aucune. La moulinette affiche les 10 premières cases de \`dest\`, qui contenait au départ des \`X\` ; \`\\0\` y représente le caractère nul. Le \`main\` proposé fait de même.`,
          exigences: 'Écrire exactement `n` cases de `dest` : les caractères de `src`, puis des `\'\\0\'` s’il en manque. Pas de `\'\\0\'` ajouté si `src` est trop long. Renvoyer `dest`.',
          codeDepart: C`#include <stdio.h>

char *ft_strncpy(char *dest, char *src, unsigned int n)
{
    return (dest);
}

int main(void)
{
    char dest[12] = "XXXXXXXXXXX";
    int i;

    ft_strncpy(dest, "abc", 6);
    i = 0;
    while (i < 10)
    {
        if (dest[i] == '\0')
            printf("\\0");
        else
            printf("%c", dest[i]);
        i++;
    }
    printf("\n");
    return 0;
}
`,
          verifier: toutes(
            AUCUNE_FONCTION,
            moulinetteCas(`char *ft_strncpy(char *dest, char *src, unsigned int n);\n${REMPLIR}${CASES}${RETOUR}`, [
              ...casStrncpy,
              {
                code: C`char d[12]; ldc_remplir(d, 12); ldc_retour(ft_strncpy(d, "42", 5), d, "dest");`,
                attendu: 'dest',
                cas: 'valeur renvoyée par ft_strncpy(dest, "42", 5)',
              },
            ]),
          ),
          indices: [
            "Copiez caractère par caractère tant que `i < n` et que `src[i]` n’est pas `'\\0'`.",
            "Puis, tant que `i < n`, écrivez `'\\0'` dans `dest[i]`. N’ajoutez rien d’autre, et terminez par `return (dest);`.",
          ],
          solution: C`char *ft_strncpy(char *dest, char *src, unsigned int n)
{
    unsigned int i;

    i = 0;
    while (i < n && src[i] != '\0')
    {
        dest[i] = src[i];
        i++;
    }
    while (i < n)
    {
        dest[i] = '\0';
        i++;
    }
    return (dest);
}`,
        },
      ],
    },
    {
      id: 'ft-str-is-alpha',
      titre: 'ft_str_is_alpha',
      outil: 'editeur',
      etapes: [
        {
          texte: `Les caractères sont des nombres, attribués par la **table ASCII**. Dans cette table, les chiffres se suivent, les majuscules se suivent et les minuscules se suivent :

\`\`\`texte
'0' à '9' : codes 48 à 57
'A' à 'Z' : codes 65 à 90
'a' à 'z' : codes 97 à 122
\`\`\`

Pour savoir si \`c\` est une minuscule, il suffit donc de vérifier qu'il est compris entre \`'a'\` et \`'z'\` : \`c >= 'a' && c <= 'z'\`. Inutile de retenir les codes : \`'a'\` est plus lisible que \`97\`.

Rappel : \`&&\` signifie « et », \`||\` signifie « ou ». Entre \`'Z'\` et \`'a'\` se trouvent six caractères qui ne sont pas des lettres, comme \`[\` ou \`_\` : le test \`c >= 'A' && c <= 'z'\` ne suffit donc pas.

**Exercice ft_str_is_alpha.** Écrivez une fonction qui renvoie \`1\` si la chaîne ne contient que des lettres, minuscules ou majuscules, et \`0\` sinon. La chaîne vide renvoie \`1\`.

\`\`\`c
int ft_str_is_alpha(char *str);
\`\`\`

> Fonctions autorisées : aucune (pas de \`isalpha\`).`,
          exigences: 'Renvoyer `1` si tous les caractères sont des lettres (ou si la chaîne est vide), `0` sinon.',
          codeDepart: C`#include <stdio.h>

int ft_str_is_alpha(char *str)
{
    return (0);
}

int main(void)
{
    printf("%d\n", ft_str_is_alpha("Bonjour"));
    printf("%d\n", ft_str_is_alpha("Bonjour !"));
    return 0;
}
`,
          verifier: toutes(AUCUNE_FONCTION, moulinetteCas('int ft_str_is_alpha(char *str);\n', casStrIsAlpha)),
          indices: [
            'Parcourez la chaîne. Dès qu’un caractère n’est pas une lettre, renvoyez `0`. Si la boucle arrive au bout, renvoyez `1`.',
            "Un caractère n’est pas une lettre s’il est en dehors de `'a'`…`'z'` **et** en dehors de `'A'`…`'Z'` : `(str[i] < 'a' || str[i] > 'z') && (str[i] < 'A' || str[i] > 'Z')`.",
          ],
          solution: C`int ft_str_is_alpha(char *str)
{
    int i;

    i = 0;
    while (str[i] != '\0')
    {
        if ((str[i] < 'a' || str[i] > 'z') && (str[i] < 'A' || str[i] > 'Z'))
            return (0);
        i++;
    }
    return (1);
}`,
        },
      ],
    },
    {
      id: 'ft-strupcase',
      titre: 'ft_strupcase',
      outil: 'editeur',
      etapes: [
        {
          texte: `Dans la table ASCII, chaque minuscule est placée 32 rangs après sa majuscule : \`'a'\` vaut 97 et \`'A'\` vaut 65. Pour passer d'une minuscule à la majuscule correspondante, on retire cet écart :

\`\`\`c
c = c - ('a' - 'A');   /* 'g' devient 'G' */
\`\`\`

Cette fois, la fonction **modifie** la chaîne qu'on lui donne. Une chaîne écrite directement dans le code, comme \`"bonjour"\`, ne doit pas être modifiée : le résultat n'est pas défini par le langage, et le programme peut planter. Pour obtenir une chaîne modifiable, on la recopie dans un tableau :

\`\`\`c
char mot[] = "bonjour";   /* tableau de 8 cases, modifiable */
\`\`\`

**Exercice ft_strupcase.** Écrivez une fonction qui transforme chaque minuscule de la chaîne en majuscule. Les autres caractères ne changent pas. La fonction renvoie \`str\`.

\`\`\`c
char *ft_strupcase(char *str);
\`\`\`

> Fonctions autorisées : aucune (pas de \`toupper\`).`,
          exigences: 'Remplacer chaque lettre de `a` à `z` par sa majuscule, sans toucher aux autres caractères, puis renvoyer `str`.',
          codeDepart: C`#include <stdio.h>

char *ft_strupcase(char *str)
{
    return (str);
}

int main(void)
{
    char mot[] = "Bonjour, le monde !";

    ft_strupcase(mot);
    printf("%s\n", mot);
    return 0;
}
`,
          verifier: toutes(AUCUNE_FONCTION, moulinetteCas(`char *ft_strupcase(char *str);\n${RETOUR}`, casStrupcase)),
          indices: [
            "Parcourez la chaîne ; seuls les caractères compris entre `'a'` et `'z'` sont à modifier.",
            "Pour ceux-là : `str[i] = str[i] - ('a' - 'A');`. Terminez par `return (str);`.",
          ],
          solution: C`char *ft_strupcase(char *str)
{
    int i;

    i = 0;
    while (str[i] != '\0')
    {
        if (str[i] >= 'a' && str[i] <= 'z')
            str[i] = str[i] - ('a' - 'A');
        i++;
    }
    return (str);
}`,
        },
      ],
    },
    {
      id: 'ft-strcmp',
      titre: 'ft_strcmp et ft_strncmp',
      outil: 'editeur',
      etapes: [
        {
          texte: `Comparer deux chaînes avec \`==\` compare leurs **adresses**, pas leur contenu. Pour comparer le contenu, il faut avancer caractère par caractère.

\`strcmp\` compare deux chaînes dans l'ordre de la table ASCII (les majuscules passent donc avant les minuscules). Elle avance tant que les caractères sont égaux, et s'arrête au premier caractère différent ou à la fin des chaînes. Elle renvoie alors la différence entre les deux caractères :

\`\`\`texte
"abc" et "abd"  →  'c' - 'd'  = 99 - 100 = -1   négatif : "abc" vient avant
"abc" et "abc"  →  0                            identiques
"abc" et "ab"   →  'c' - '\\0' = 99 - 0   = 99   positif : "abc" vient après
\`\`\`

**Exercice ft_strcmp.** Écrivez une fonction qui renvoie \`0\` si les deux chaînes sont identiques, et sinon la différence \`s1[i] - s2[i]\` entre les deux premiers caractères qui diffèrent.

\`\`\`c
int ft_strcmp(char *s1, char *s2);
\`\`\`

> Fonctions autorisées : aucune.`,
          exigences: 'Renvoyer `s1[i] - s2[i]` pour le premier indice `i` où les chaînes diffèrent, ou `0` si elles sont identiques.',
          codeDepart: C`#include <stdio.h>

int ft_strcmp(char *s1, char *s2)
{
    return (0);
}

int main(void)
{
    printf("%d\n", ft_strcmp("abc", "abd"));
    printf("%d\n", ft_strcmp("abc", "abc"));
    return 0;
}
`,
          verifier: toutes(AUCUNE_FONCTION, moulinetteCas('int ft_strcmp(char *s1, char *s2);\n', casStrcmp)),
          indices: [
            "Avancez un indice `i` tant que `s1[i]` et `s2[i]` sont égaux et que `s1[i]` n’est pas `'\\0'`.",
            'Après la boucle, renvoyez simplement `s1[i] - s2[i]` : cela donne `0` si les deux chaînes se terminent en même temps.',
          ],
          solution: C`int ft_strcmp(char *s1, char *s2)
{
    int i;

    i = 0;
    while (s1[i] != '\0' && s1[i] == s2[i])
        i++;
    return (s1[i] - s2[i]);
}`,
        },
        {
          texte: `**Exercice ft_strncmp.** Même travail, mais en comparant au plus les \`n\` premiers caractères. Si ces \`n\` caractères sont identiques, la fonction renvoie \`0\`, même si la suite diffère. Avec \`n\` égal à 0, elle renvoie toujours \`0\`.

\`\`\`c
int ft_strncmp(char *s1, char *s2, unsigned int n);
\`\`\`

> Fonctions autorisées : aucune.`,
          exigences: 'Comme `ft_strcmp`, mais en s’arrêtant après `n` caractères : renvoyer `0` si les `n` premiers sont identiques.',
          codeDepart: C`#include <stdio.h>

int ft_strncmp(char *s1, char *s2, unsigned int n)
{
    return (0);
}

int main(void)
{
    printf("%d\n", ft_strncmp("Bonjour", "Bonsoir", 3));
    printf("%d\n", ft_strncmp("Bonjour", "Bonsoir", 4));
    return 0;
}
`,
          verifier: toutes(AUCUNE_FONCTION, moulinetteCas('int ft_strncmp(char *s1, char *s2, unsigned int n);\n', casStrncmp)),
          indices: [
            'Reprenez votre `ft_strcmp` et ajoutez une condition à la boucle : `i < n`. Déclarez `i` en `unsigned int`.',
            'Si la boucle s’est arrêtée parce que `i` a atteint `n`, renvoyez `0`. Sinon, renvoyez `s1[i] - s2[i]`.',
          ],
          solution: C`int ft_strncmp(char *s1, char *s2, unsigned int n)
{
    unsigned int i;

    i = 0;
    while (i < n && s1[i] != '\0' && s1[i] == s2[i])
        i++;
    if (i == n)
        return (0);
    return (s1[i] - s2[i]);
}`,
        },
      ],
    },
    {
      id: 'ft-strcat',
      titre: 'ft_strcat',
      outil: 'editeur',
      etapes: [
        {
          texte: `\`strcat\` ajoute une chaîne à la fin d'une autre. Elle cherche d'abord la fin de \`dest\`, c'est-à-dire son \`'\\0'\`, puis y recopie \`src\`, \`'\\0'\` compris :

\`\`\`texte
avant : dest = "Bonjour"            src = " le monde"
après : dest = "Bonjour le monde"
\`\`\`

Le premier caractère de \`src\` prend la place du \`'\\0'\` de \`dest\`. Comme pour \`ft_strcpy\`, c'est à l'appelant de prévoir un \`dest\` assez grand.

**Exercice ft_strcat.** Écrivez une fonction qui ajoute \`src\` à la fin de \`dest\` et renvoie \`dest\`.

\`\`\`c
char *ft_strcat(char *dest, char *src);
\`\`\`

> Fonctions autorisées : aucune.`,
          exigences: 'Recopier `src` à partir du `\'\\0\'` de `dest`, terminer par `\'\\0\'`, puis renvoyer `dest`.',
          codeDepart: C`#include <stdio.h>

char *ft_strcat(char *dest, char *src)
{
    return (dest);
}

int main(void)
{
    char phrase[40] = "Bonjour";

    ft_strcat(phrase, " le monde");
    printf("%s\n", phrase);
    return 0;
}
`,
          verifier: toutes(AUCUNE_FONCTION, moulinetteCas(`char *ft_strcat(char *dest, char *src);\n${REMPLIR}${COPIER}${RETOUR}`, casStrcat)),
          indices: [
            "Avancez un premier indice `i` jusqu’au `'\\0'` de `dest`.",
            "Recopiez ensuite chaque `src[j]` dans `dest[i + j]`, puis terminez par `dest[i + j] = '\\0';` et `return (dest);`.",
          ],
          solution: C`char *ft_strcat(char *dest, char *src)
{
    int i;
    int j;

    i = 0;
    while (dest[i] != '\0')
        i++;
    j = 0;
    while (src[j] != '\0')
    {
        dest[i + j] = src[j];
        j++;
    }
    dest[i + j] = '\0';
    return (dest);
}`,
        },
      ],
    },
    {
      id: 'ft-strstr',
      titre: 'ft_strstr',
      outil: 'editeur',
      etapes: [
        {
          texte: `\`strstr\` cherche une chaîne à l'intérieur d'une autre. Elle renvoie l'adresse du début de la première occurrence, c'est-à-dire un pointeur vers une case de \`str\` :

\`\`\`c
char *p;

p = ft_strstr("Bonjour le monde", "le");
printf("%s\\n", p);   /* affiche « le monde » */
\`\`\`

Si \`to_find\` n'apparaît pas, elle renvoie \`NULL\`. \`NULL\` est une adresse spéciale qui signifie « aucune case » : on peut la renvoyer et la comparer (\`if (p == NULL)\`), mais jamais la déréférencer.

Méthode : pour chaque position \`i\` de \`str\`, regardez si \`to_find\` commence là, en comparant \`str[i + j]\` et \`to_find[j]\` pour \`j\` égal à 0, 1, 2… jusqu'à la fin de \`to_find\`.

**Exercice ft_strstr.** Écrivez une fonction qui renvoie l'adresse de la première occurrence de \`to_find\` dans \`str\`, ou \`NULL\` si elle n'y apparaît pas. Si \`to_find\` est la chaîne vide, la fonction renvoie \`str\`.

\`\`\`c
char *ft_strstr(char *str, char *to_find);
\`\`\`

> Fonctions autorisées : aucune. La moulinette affiche la chaîne à partir de l'adresse renvoyée, ou \`NULL\`.`,
          exigences: 'Renvoyer `&str[i]` pour la première position `i` où `to_find` apparaît, `NULL` sinon, et `str` si `to_find` est vide.',
          codeDepart: C`#include <stdio.h>

char *ft_strstr(char *str, char *to_find)
{
    return (NULL);
}

int main(void)
{
    char *p;

    p = ft_strstr("Bonjour le monde", "le");
    if (p == NULL)
        printf("NULL\n");
    else
        printf("%s\n", p);
    return 0;
}
`,
          verifier: toutes(
            AUCUNE_FONCTION,
            moulinetteCas(
              C`char *ft_strstr(char *str, char *to_find);
static void ldc_resultat(char *str, char *r)
{
    int n;

    n = 0;
    while (str[n] != '\0')
        n++;
    if (r == NULL)
        printf("NULL\n");
    else if (r < str || r > str + n)
        printf("une adresse en dehors de str\n");
    else
        printf("\"%s\"\n", r);
}
`,
              casStrstr,
            ),
          ),
          indices: [
            "Pour chaque position `i` de `str`, avancez `j` tant que `to_find[j]` n’est pas `'\\0'` et que `str[i + j] == to_find[j]`.",
            "Si `j` a atteint le `'\\0'` de `to_find`, l’occurrence commence en `i` : renvoyez `&str[i]`. Traitez à part, au début, le cas où `to_find` est vide.",
          ],
          solution: C`char *ft_strstr(char *str, char *to_find)
{
    int i;
    int j;

    if (to_find[0] == '\0')
        return (str);
    i = 0;
    while (str[i] != '\0')
    {
        j = 0;
        while (to_find[j] != '\0' && str[i + j] == to_find[j])
            j++;
        if (to_find[j] == '\0')
            return (&str[i]);
        i++;
    }
    return (NULL);
}`,
          puzzle: false,
        },
      ],
    },
  ],
};

// ——— Jour 05 : conversions ———

const PUTNBR_BASE_DEPART = C`#include <unistd.h>

int ft_strlen(char *str)
{
    int i;

    i = 0;
    while (str[i] != '\0')
        i++;
    return (i);
}

void ft_putnbr_base(int nbr, char *base)
{

}

int main(void)
{
    ft_putnbr_base(42, "01");
    write(1, "\n", 1);
    ft_putnbr_base(-255, "0123456789ABCDEF");
    write(1, "\n", 1);
    return 0;
}
`;

const jour05: Chapitre = {
  titre: 'Jour 05 : conversions',
  pages: [
    {
      id: 'ft-atoi',
      titre: 'ft_atoi',
      outil: 'editeur',
      etapes: [
        {
          texte: `Le texte \`"1234"\` et le nombre \`1234\` sont deux choses différentes. Le premier est une suite de caractères (\`'1'\`, \`'2'\`, \`'3'\`, \`'4'\`, \`'\\0'\`) ; le second est un \`int\`, avec lequel on peut calculer. \`atoi\` (pour *ASCII to integer*) passe de l'un à l'autre.

La valeur d'un chiffre s'obtient en retirant \`'0'\` à son caractère : \`'7' - '0'\` vaut \`7\`, car les chiffres se suivent dans la table ASCII.

On lit ensuite les chiffres de gauche à droite. À chaque nouveau chiffre, on multiplie le résultat par 10 et on ajoute le chiffre :

\`\`\`texte
'1'  →  0 × 10 + 1    = 1
'2'  →  1 × 10 + 2    = 12
'3'  →  12 × 10 + 3   = 123
'4'  →  123 × 10 + 4  = 1234
\`\`\`

**Exercice ft_atoi, première partie.** Écrivez une fonction qui convertit en \`int\` les chiffres situés au début de la chaîne. La lecture s'arrête au premier caractère qui n'est pas un chiffre. S'il n'y a aucun chiffre, la fonction renvoie \`0\`.

\`\`\`c
int ft_atoi(char *str);
\`\`\`

> Fonctions autorisées : aucune (pas d'\`atoi\`). Les espaces et les signes viendront à l'étape suivante.`,
          exigences: '`ft_atoi("1234")` renvoie `1234`, `ft_atoi("42abc")` renvoie `42`, `ft_atoi("abc")` renvoie `0`.',
          codeDepart: C`#include <stdio.h>

int ft_atoi(char *str)
{
    return (0);
}

int main(void)
{
    printf("%d\n", ft_atoi("1234"));
    printf("%d\n", ft_atoi("42abc"));
    return 0;
}
`,
          verifier: toutes(AUCUNE_FONCTION, moulinetteCas('int ft_atoi(char *str);\n', casAtoiChiffres)),
          indices: [
            "Partez de `res = 0` et avancez dans la chaîne tant que `str[i]` est compris entre `'0'` et `'9'`.",
            "Dans la boucle : `res = res * 10 + (str[i] - '0');`.",
          ],
          solution: C`int ft_atoi(char *str)
{
    int i;
    int res;

    i = 0;
    res = 0;
    while (str[i] >= '0' && str[i] <= '9')
    {
        res = res * 10 + (str[i] - '0');
        i++;
    }
    return (res);
}`,
        },
        {
          texte: `La version de la piscine accepte aussi, avant les chiffres :

1. des **espaces blancs**, à ignorer : l'espace \`' '\` et les caractères \`'\\t'\`, \`'\\n'\`, \`'\\v'\`, \`'\\f'\`, \`'\\r'\` (codes ASCII 9 à 13) ;
2. puis un nombre quelconque de signes \`+\` et \`-\` : si le nombre de \`-\` est impair, le résultat est négatif.

\`\`\`texte
"   42"              →  42
" ---+--+1234ab567"  →  -1234   trois signes -, donc négatif
"-+-5"               →  5       deux signes -, donc positif
"- 5"                →  0       l'espace après le signe arrête la lecture
\`\`\`

**Exercice ft_atoi, version complète.** Complétez votre fonction pour gérer les espaces blancs et les signes.

> Fonctions autorisées : aucune. La moulinette teste aussi les valeurs extrêmes \`2147483647\` et \`-2147483648\`.`,
          exigences: 'Ignorer les espaces blancs du début, lire tous les signes `+` et `-`, puis les chiffres. Un nombre impair de `-` rend le résultat négatif.',
          verifier: toutes(AUCUNE_FONCTION, moulinetteCas('int ft_atoi(char *str);\n', casAtoi)),
          indices: [
            "Avant la boucle des chiffres, ajoutez une boucle qui saute les espaces blancs : `str[i] == ' '`, ou `str[i]` compris entre `'\\t'` et `'\\r'`.",
            'Ajoutez ensuite une boucle sur les signes, avec une variable `signe` qui vaut `1` au départ et change à chaque `-` : `signe = -signe;`.',
            'À la fin, renvoyez `res * signe`.',
          ],
          solution: C`int ft_atoi(char *str)
{
    int i;
    int signe;
    int res;

    i = 0;
    while (str[i] == ' ' || (str[i] >= '\t' && str[i] <= '\r'))
        i++;
    signe = 1;
    while (str[i] == '+' || str[i] == '-')
    {
        if (str[i] == '-')
            signe = -signe;
        i++;
    }
    res = 0;
    while (str[i] >= '0' && str[i] <= '9')
    {
        res = res * 10 + (str[i] - '0');
        i++;
    }
    return (res * signe);
}`,
          puzzle: false,
        },
      ],
    },
    {
      id: 'ft-putnbr-base',
      titre: 'ft_putnbr_base',
      outil: 'editeur',
      etapes: [
        {
          texte: `Nous écrivons les nombres en **base 10** : dix symboles, de \`0\` à \`9\`, et chaque position vaut dix fois plus que celle de droite. Rien n'oblige à utiliser dix symboles :

- en **base 2** (binaire), avec les symboles \`01\` : \`1101\` vaut 1 × 8 + 1 × 4 + 0 × 2 + 1 × 1 = 13 ;
- en **base 16** (hexadécimal), avec les symboles \`0123456789ABCDEF\` : \`FF\` vaut 15 × 16 + 15 = 255. Les adresses affichées par \`%p\` sont écrites ainsi.

Pour écrire un nombre dans une base de taille \`b\`, on procède comme dans \`ft_putnbr\`, en remplaçant 10 par \`b\` : le dernier chiffre est \`nb % b\`, et \`nb / b\` donne les chiffres qui le précèdent. Pour 13 en base 2 :

\`\`\`texte
13 / 2 = 6, reste 1
 6 / 2 = 3, reste 0
 3 / 2 = 1, reste 1
 1 / 2 = 0, reste 1
\`\`\`

Les restes, lus de bas en haut, donnent \`1101\`.`,
          qcm: {
            question: 'Avec les symboles `01`, comment s’écrit le nombre 42 ?',
            choix: ['`101010`', '`010101`', '`110010`'],
            bonne: 0,
            explication:
              '42 = 32 + 8 + 2, soit 1 × 32 + 0 × 16 + 1 × 8 + 0 × 4 + 1 × 2 + 0 × 1. Par divisions successives, les restes sont 0, 1, 0, 1, 0, 1 ; lus de bas en haut, ils donnent `101010`.',
          },
        },
        {
          texte: `Le symbole du chiffre \`d\` est simplement \`base[d]\` : dans la base \`"0123456789ABCDEF"\`, le chiffre 11 s'écrit \`base[11]\`, c'est-à-dire \`B\`. La taille de la base est la longueur de la chaîne \`base\` : votre \`ft_strlen\` est déjà dans l'éditeur.

Pour \`-2147483648\`, la difficulté de \`ft_putnbr\` revient : l'opposé de ce nombre ne tient pas dans un \`int\`. Ici, le programme est compilé en WebAssembly 32 bits, où \`long\` a la même taille qu'\`int\`. Utilisez \`long long\`, qui occupe 64 bits :

\`\`\`c
long long n;

n = nbr;
if (n < 0)
    n = -n;   /* aucun dépassement, même pour -2147483648 */
\`\`\`

**Exercice ft_putnbr_base, première partie.** Écrivez une fonction qui affiche \`nbr\` dans la base donnée. Un nombre négatif est précédé de \`-\`.

\`\`\`c
void ft_putnbr_base(int nbr, char *base);
\`\`\`

> Fonction autorisée : \`write\`. Dans cette première partie, la base est toujours valide. La moulinette affiche \`$\` juste après ce qu'affiche votre fonction : pour 42 en base 10, elle attend \`42$\`.`,
          exigences: 'Afficher `nbr` avec les symboles de `base` ; `-` devant un nombre négatif. Tous les `int` doivent fonctionner.',
          codeDepart: PUTNBR_BASE_DEPART,
          verifier: toutes(SEULEMENT_WRITE, moulinetteCas('void ft_putnbr_base(int nbr, char *base);\n', casPutnbrBase(BASES_VALIDES))),
          indices: [
            'Reprenez la structure de `ft_putnbr` : traitez le signe, puis, si `n >= taille`, affichez d’abord `n / taille` en rappelant la fonction.',
            'Le dernier chiffre s’affiche avec `write(1, &base[n % taille], 1);`, où `taille` vaut `ft_strlen(base)`.',
          ],
          solution: C`void ft_putnbr_base(int nbr, char *base)
{
    long long n;
    int taille;

    taille = ft_strlen(base);
    n = nbr;
    if (n < 0)
    {
        write(1, "-", 1);
        n = -n;
    }
    if (n >= taille)
        ft_putnbr_base(n / taille, base);
    write(1, &base[n % taille], 1);
}`,
        },
        {
          texte: `Certaines bases n'ont pas de sens. La fonction ne doit alors **rien afficher** si :

- la base est vide ou ne contient qu'un seul symbole ;
- la base contient deux fois le même symbole (dans \`"0120"\`, que vaudrait \`0\` ?) ;
- la base contient \`+\` ou \`-\` (on ne distinguerait plus le signe d'un chiffre).

Une bonne façon de procéder : écrire une fonction séparée, par exemple \`int ft_base_valide(char *base)\`, qui renvoie \`1\` si la base est utilisable et \`0\` sinon. Pour repérer un symbole en double, comparez chaque symbole à tous ceux qui le suivent, avec deux boucles imbriquées.

**Exercice ft_putnbr_base, version complète.** Ajoutez ces vérifications à votre fonction.

> Fonction autorisée : \`write\`. Pour une base invalide, la moulinette attend donc \`$\` seul. Elle reprend aussi tous les tests de l'étape précédente.`,
          exigences: 'Ne rien afficher si la base a moins de 2 symboles, contient un symbole en double, ou contient `+` ou `-`.',
          verifier: toutes(
            SEULEMENT_WRITE,
            moulinetteCas('void ft_putnbr_base(int nbr, char *base);\n', casPutnbrBase([...BASES_VALIDES, ...BASES_INVALIDES])),
          ),
          indices: [
            'Dans `ft_base_valide`, vérifiez d’abord la taille avec `ft_strlen(base) < 2`.',
            'Parcourez ensuite la base avec `i` : si `base[i]` est `+` ou `-`, renvoyez `0`. Puis, avec `j` allant de `i + 1` à la fin, renvoyez `0` si `base[i] == base[j]`.',
            'Au début de `ft_putnbr_base` : `if (ft_base_valide(base) == 0) return ;`.',
          ],
          solution: C`int ft_base_valide(char *base)
{
    int i;
    int j;

    if (ft_strlen(base) < 2)
        return (0);
    i = 0;
    while (base[i] != '\0')
    {
        if (base[i] == '+' || base[i] == '-')
            return (0);
        j = i + 1;
        while (base[j] != '\0')
        {
            if (base[i] == base[j])
                return (0);
            j++;
        }
        i++;
    }
    return (1);
}

void ft_putnbr_base(int nbr, char *base)
{
    long long n;
    int taille;

    if (ft_base_valide(base) == 0)
        return ;
    taille = ft_strlen(base);
    n = nbr;
    if (n < 0)
    {
        write(1, "-", 1);
        n = -n;
    }
    if (n >= taille)
        ft_putnbr_base(n / taille, base);
    write(1, &base[n % taille], 1);
}`,
          puzzle: false,
        },
      ],
    },
    {
      id: 'ft-atoi-base',
      titre: 'ft_atoi_base',
      outil: 'editeur',
      etapes: [
        {
          texte: `Dernier exercice de conversion : l'inverse de \`ft_putnbr_base\`. Il réunit \`ft_atoi\` et les bases.

La valeur d'un symbole est sa **position** dans la base : dans \`"0123456789abcdef"\`, \`'c'\` est à la position 12, il vaut donc 12. On lit les symboles de gauche à droite comme dans \`ft_atoi\`, en multipliant par la taille de la base au lieu de 10 :

\`\`\`texte
"ff" en base "0123456789abcdef"  →  15 × 16 + 15 = 255
"101010" en base "01"            →  42
\`\`\`

**Exercice ft_atoi_base.** Écrivez une fonction qui convertit en \`int\` la chaîne \`str\`, écrite dans la base \`base\`. Comme \`ft_atoi\`, elle ignore les espaces blancs du début, lit un nombre quelconque de \`+\` et de \`-\`, puis les symboles de la base. Elle s'arrête au premier caractère qui n'appartient pas à la base.

\`\`\`c
int ft_atoi_base(char *str, char *base);
\`\`\`

Si la base n'est pas valide, la fonction renvoie \`0\`. Les règles sont celles de \`ft_putnbr_base\`, avec une de plus : la base ne doit contenir aucun espace blanc.

> Fonctions autorisées : aucune. Découpez le travail en petites fonctions : une qui vérifie la base, une qui renvoie la position d'un caractère dans la base (ou \`-1\` s'il n'y figure pas).`,
          exigences: 'Convertir `str` écrit dans `base`, avec espaces blancs et signes comme `ft_atoi`. Renvoyer `0` si la base est invalide.',
          codeDepart: C`#include <stdio.h>

int ft_atoi_base(char *str, char *base)
{
    return (0);
}

int main(void)
{
    printf("%d\n", ft_atoi_base("101010", "01"));
    printf("%d\n", ft_atoi_base("  -ff", "0123456789abcdef"));
    return 0;
}
`,
          verifier: toutes(AUCUNE_FONCTION, moulinetteCas('int ft_atoi_base(char *str, char *base);\n', casAtoiBase)),
          indices: [
            'Commencez par `int ft_position(char c, char *base)` : elle parcourt `base` et renvoie l’indice où se trouve `c`, ou `-1`.',
            'Reprenez ensuite votre `ft_atoi` : la boucle de lecture continue tant que `ft_position(str[i], base)` est positive ou nulle, et calcule `res = res * taille + ft_position(str[i], base);`.',
            "Pour la base : au moins 2 symboles, pas de `+`, de `-` ni d’espace blanc, pas de symbole en double. Si elle n’est pas valide, renvoyez `0` immédiatement.",
          ],
          solution: C`int ft_taille_base(char *base)
{
    int i;
    int j;

    i = 0;
    while (base[i] != '\0')
    {
        if (base[i] == '+' || base[i] == '-' || base[i] == ' '
            || (base[i] >= '\t' && base[i] <= '\r'))
            return (0);
        j = i + 1;
        while (base[j] != '\0')
        {
            if (base[i] == base[j])
                return (0);
            j++;
        }
        i++;
    }
    if (i < 2)
        return (0);
    return (i);
}

int ft_position(char c, char *base)
{
    int i;

    i = 0;
    while (base[i] != '\0')
    {
        if (base[i] == c)
            return (i);
        i++;
    }
    return (-1);
}

int ft_atoi_base(char *str, char *base)
{
    int i;
    int signe;
    int taille;
    int res;

    taille = ft_taille_base(base);
    if (taille == 0)
        return (0);
    i = 0;
    while (str[i] == ' ' || (str[i] >= '\t' && str[i] <= '\r'))
        i++;
    signe = 1;
    while (str[i] == '+' || str[i] == '-')
    {
        if (str[i] == '-')
            signe = -signe;
        i++;
    }
    res = 0;
    while (ft_position(str[i], base) >= 0)
    {
        res = res * taille + ft_position(str[i], base);
        i++;
    }
    return (res * signe);
}`,
          puzzle: false,
        },
      ],
    },
  ],
};

export const chapitresJours0305: Chapitre[] = [jour03, jour04, jour05];

import type { Chapitre, Verificateur } from '../types';
import { codeEvite, codeUtile, codeUtilise, echec, lignes, moulinette, premiereErreurCompilation, regle, reussi, sansErreur, sortieEgale, toutes } from '../verifs';

/** Comprendre et construire : chapitres 5 et 6 (pointeurs et mémoire ; structures). */

/** Code C écrit tel quel : `\n` reste une séquence d'échappement du C. */
const C = String.raw;

const g = (t: string) => `« ${t} »`;

// ——— Outils de vérification propres à ces chapitres ———

/** Le programme visible doit compiler ; les autres vérifications relancent le programme elles-mêmes. */
const compile = (): Verificateur =>
  regle((ctx) =>
    ctx.issue?.statut === 'erreur-compilation'
      ? `Votre programme ne compile pas. Lisez la première erreur dans la console : ${g(premiereErreurCompilation(ctx.erreur))}`
      : null,
  );

/** Corps d'une fonction (entre ses accolades), cherché dans du code déjà débarrassé des commentaires et des chaînes. */
function corpsFonction(code: string, nom: string): string | null {
  const m = new RegExp(`\\b${nom}\\s*\\([^)]*\\)\\s*\\{`).exec(code);
  if (!m) return null;
  let profondeur = 0;
  for (let i = m.index + m[0].length - 1; i < code.length; i++) {
    if (code[i] === '{') profondeur++;
    else if (code[i] === '}' && --profondeur === 0) return code.slice(m.index + m[0].length, i);
  }
  return code.slice(m.index + m[0].length);
}

/** Un cas de test d'une fonction : des instructions C qui l'appellent et affichent une ou plusieurs lignes. */
interface Cas {
  code: string;
  attendu: string | string[];
  /** Description du cas, reprise dans le message d'échec (« Test … : on attend … »). */
  cas: string;
}

/** Programme de test : chaque cas dans son propre bloc. Le main de l'élève est mis de côté. */
function banc(entete: string, liste: Cas[]): Verificateur {
  const blocs = liste.map((x) => `    {\n        ${x.code}\n    }`).join('\n');
  const attendu: string[] = [];
  const cas: string[] = [];
  for (const x of liste) {
    for (const ligne of [x.attendu].flat()) {
      attendu.push(ligne);
      cas.push(x.cas);
    }
  }
  return toutes(
    compile(),
    moulinette({
      tests: `#include <stdio.h>\n#include <string.h>\n\n${entete}\nint main(void)\n{\n${blocs}\n    return 0;\n}\n`,
      attendu,
      cas,
    }),
  );
}

/** Affiche les n premières cases d'un tableau d'int : [1 2 3]. */
const TABLEAU = C`static void ldc_tableau(int *t, int n)
{
    int i;

    printf("[");
    for (i = 0; i < n; i++)
        printf(i == 0 ? "%d" : " %d", t[i]);
    printf("]\n");
}
`;

/** Un essai caché d'un programme complet, avec des saisies prévues. */
interface Essai {
  entrees: string[];
  /** Lignes qui doivent apparaître, dans cet ordre (les questions et les saisies recopiées peuvent s'intercaler). */
  lignes: string[];
  /** Lignes qui ne doivent pas apparaître. */
  absentes?: (string | RegExp)[];
}

function apercu(sortie: string): string {
  const l = lignes(sortie).map((x) => x.trim());
  if (l.length === 0) return 'rien';
  return (l.length > 12 ? ['…', ...l.slice(-12)] : l).join(' / ');
}

function essais(liste: Essai[]): Verificateur {
  return async (ctx) => {
    for (const e of liste) {
      const r = await ctx.executer(ctx.code, e.entrees);
      const quand = e.entrees.length ? `avec les saisies ${e.entrees.map(g).join(', ')}` : 'sans saisie';
      if (r.issue.statut === 'erreur-compilation') {
        return echec(`Votre programme ne compile pas. Lisez la première erreur dans la console : ${g(premiereErreurCompilation(r.erreur))}`);
      }
      if (r.tropLong) return echec(`Essai ${quand} : votre programme ne s'arrête pas. Y aurait-il une boucle infinie ?`);
      if (r.saisiesEpuisees) {
        return echec(`Essai ${quand} : votre programme demande encore une saisie après celles-ci. Il affiche : ${g(apercu(r.sortie))}`);
      }
      if (r.issue.statut === 'erreur') {
        return echec(`Essai ${quand} : votre programme s'arrête sur une erreur${r.issue.message ? ` : ${r.issue.message}` : '.'}`);
      }
      const obtenues = lignes(r.sortie).map((x) => x.trim());
      let k = 0;
      for (const attendue of e.lignes) {
        const j = obtenues.indexOf(attendue, k);
        if (j === -1) {
          const suite = obtenues.slice(k);
          const affiche = suite.length === 0 ? 'rien' : (suite.length > 12 ? [...suite.slice(0, 12), '…'] : suite).join(' / ');
          const apres = k > 0 ? `après la ligne ${g(obtenues[k - 1])}, ` : '';
          return echec(`Essai ${quand} : on attend la ligne ${g(attendue)}, mais ${apres}votre programme affiche ${g(affiche)}.`);
        }
        k = j + 1;
      }
      for (const motif of e.absentes ?? []) {
        const trouvee = obtenues.find((l) => (typeof motif === 'string' ? l === motif : motif.test(l)));
        if (trouvee !== undefined) return echec(`Essai ${quand} : la ligne ${g(trouvee)} ne devrait pas être affichée.`);
      }
    }
    return reussi;
  };
}

/** Dans le code (hors commentaires et chaînes), une affectation directe à l'une des variables. */
function affecteDirectement(code: string, noms: string): boolean {
  return new RegExp(`(?<![\\w*.>&])\\b(${noms})\\s*[-+*/]?=(?!=)`).test(code);
}

const SANS_STRING_H = codeEvite(
  /\b(strlen|strnlen|strcpy|strncpy|strlcpy|strcat|strncat|memcpy|memmove|strdup)\s*\(/,
  'Dans cet exercice, le but est d’écrire vous-même ce que font les fonctions de `<string.h>` : n’utilisez ni `strlen`, ni `strcpy`, ni aucune autre fonction de cette bibliothèque.',
);

// ——— Codes réutilisés d'une étape à l'autre ———

const ECHANGER = C`void echanger(int *a, int *b)
{
    int tmp;

    tmp = *a;
    *a = *b;
    *b = tmp;
}`;

const TRIER = C`void trier(int *t, int n)
{
    int i;
    int j;
    int imin;

    for (i = 0; i < n - 1; i++)
    {
        imin = i;
        for (j = i + 1; j < n; j++)
            if (t[j] < t[imin])
                imin = j;
        echanger(&t[i], &t[imin]);
    }
}`;

const FILTRER = C`int filtrer(int *t, int n, int seuil)
{
    int i;
    int k;

    k = 0;
    for (i = 0; i < n; i++)
    {
        if (t[i] >= seuil)
        {
            t[k] = t[i];
            k++;
        }
    }
    return k;
}`;

const MAIN_NOTES_DEBUT = C`int main(void)
{
    int notes[50];
    int n;
    int seuil;
    int i;

    printf("Nombre de notes : ");
    scanf("%d", &n);
    if (n < 1 || n > 50)
    {
        printf("Le nombre de notes doit être compris entre 1 et 50.\n");
        return 1;
    }
    for (i = 0; i < n; i++)
    {
        printf("Note %d : ", i + 1);
        scanf("%d", &notes[i]);
    }
    printf("Seuil : ");
    scanf("%d", &seuil);
`;

const DUREE = C`typedef struct
{
    int heures;
    int minutes;
} Duree;`;

const STATUT = C`typedef enum
{
    A_FAIRE,
    EN_COURS,
    TERMINEE
} Statut;`;

const NOM_STATUT = C`const char *nom_statut(Statut s)
{
    switch (s)
    {
    case A_FAIRE:
        return "à faire";
    case EN_COURS:
        return "en cours";
    case TERMINEE:
        return "terminée";
    default:
        return "inconnu";
    }
}`;

const TACHE = C`typedef struct
{
    char titre[40];
    Statut statut;
} Tache;`;

const CARNET = C`#include <stdio.h>
#include <string.h>

#define MAX_CONTACTS 5

typedef struct
{
    char nom[32];
    char telephone[16];
} Contact;

typedef struct
{
    Contact contacts[MAX_CONTACTS];
    int nombre;
} Carnet;`;

const AJOUTER = C`int ajouter(Carnet *carnet, const char *nom, const char *telephone)
{
    if (carnet->nombre == MAX_CONTACTS)
        return 0;
    strcpy(carnet->contacts[carnet->nombre].nom, nom);
    strcpy(carnet->contacts[carnet->nombre].telephone, telephone);
    carnet->nombre++;
    return 1;
}`;

const LISTER = C`void lister(const Carnet *carnet)
{
    int i;

    if (carnet->nombre == 0)
        printf("Carnet vide.\n");
    for (i = 0; i < carnet->nombre; i++)
        printf("%d. %s : %s\n", i + 1, carnet->contacts[i].nom, carnet->contacts[i].telephone);
}`;

const CHERCHER_CONTACT = C`int chercher(const Carnet *carnet, const char *nom)
{
    int i;

    for (i = 0; i < carnet->nombre; i++)
    {
        if (strcmp(carnet->contacts[i].nom, nom) == 0)
            return i;
    }
    return -1;
}`;

const LECTURE = C`/* Lit une ligne entière (espaces compris) et retire le '\n' final. */
void lire_ligne(char *texte, int taille)
{
    if (fgets(texte, taille, stdin) == NULL)
        texte[0] = '\0';
    texte[strcspn(texte, "\n")] = '\0';    /* strcspn : position du premier '\n' */
}

/* Lit une ligne et la convertit en entier. */
int lire_entier(void)
{
    char ligne[16];

    lire_ligne(ligne, sizeof(ligne));
    return atoi(ligne);
}`;

/** Le carnet complet, avec les fonctions des étapes précédentes. */
const CARNET_COMPLET = `${CARNET.replace('#include <string.h>', '#include <stdlib.h>\n#include <string.h>')}

${AJOUTER}

${LISTER}

${CHERCHER_CONTACT}

${LECTURE}`;

/** Remplit un carnet sans passer par les fonctions de l'élève. */
const CARNET_TEST = C`static void ldc_contact(Carnet *c, const char *nom, const char *telephone)
{
    strcpy(c->contacts[c->nombre].nom, nom);
    strcpy(c->contacts[c->nombre].telephone, telephone);
    c->nombre++;
}

static void ldc_carnet(Carnet *c)
{
    c->nombre = 0;
    ldc_contact(c, "Alice Martin", "0601020304");
    ldc_contact(c, "Bruno", "0611223344");
    ldc_contact(c, "Chloé", "0700000000");
}
`;

// ——— Chapitre 5 : pointeurs et mémoire ———

const chapitrePointeurs: Chapitre = {
  titre: 'Pointeurs et mémoire',
  pages: [
    {
      id: 'c-memoire-adresses',
      titre: 'La mémoire, des cases numérotées',
      outil: 'editeur',
      etapes: [
        {
          texte: `Pour comprendre les pointeurs, il faut d'abord se représenter la mémoire de l'ordinateur. C'est une très longue suite de **cases** d'un **octet** chacune (un octet vaut 8 bits). Chaque case porte un numéro : son **adresse**.

Quand vous déclarez une variable, le compilateur lui réserve quelques cases consécutives. Après \`char c = 'A';\` et \`int n = 7;\`, la mémoire pourrait ressembler à ceci :

\`\`\`texte
adresse :  1000  1001  1002  1003  1004  1005  1006  1007
contenu :  'A'    ?     ?     ?    [-------- 7 ---------]
           c                       n
\`\`\`

Un \`char\` occupe 1 case, un \`int\` en occupe 4. L'opérateur \`sizeof\`, vu au chapitre 1, donne la taille d'un type ou d'une variable, en octets :

\`\`\`c
printf("%zu\\n", sizeof(int));    /* affiche 4 */
printf("%zu\\n", sizeof(c));      /* affiche 1 */
\`\`\`

\`sizeof\` produit un entier positif de type \`size_t\`, que l'on affiche avec \`%zu\`.

> Les tailles dépendent de la machine. Ici, vos programmes sont compilés pour WebAssembly 32 bits : un \`long\` y occupe 4 octets, alors qu'il en occupe 8 sur un ordinateur 64 bits sous Linux ou macOS (et 4 sous Windows). Quand vous avez besoin d'un entier de 64 bits, utilisez \`long long\`.

Complétez le programme pour qu'il affiche la taille de \`char\`, \`int\`, \`long\`, \`long long\` et \`double\`, une par ligne, dans cet ordre et au format de la première ligne.`,
          exigences: 'Cinq lignes, de `char : 1` à `double : 8`, chaque taille étant obtenue avec `sizeof`.',
          codeDepart: C`#include <stdio.h>

int main(void)
{
    printf("char : %zu\n", sizeof(char));
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            regle((ctx) => {
              const code = codeUtile(ctx.code, ctx.langage);
              const types: [string, RegExp][] = [
                ['int', /sizeof\s*\(\s*int\s*\)/],
                ['long', /sizeof\s*\(\s*long\s*\)/],
                ['long long', /sizeof\s*\(\s*long\s+long\s*\)/],
                ['double', /sizeof\s*\(\s*double\s*\)/],
              ];
              const manquant = types.find(([, motif]) => !motif.test(code));
              return manquant ? `Obtenez la taille de \`${manquant[0]}\` avec \`sizeof(${manquant[0]})\`, sans écrire le nombre vous-même.` : null;
            }),
            sortieEgale('char : 1\nint : 4\nlong : 4\nlong long : 8\ndouble : 8'),
          ),
          indices: [
            'Recopiez la ligne du `printf` pour chaque type, en changeant le nom affiché et le type écrit entre les parenthèses de `sizeof`.',
            'Par exemple : `printf("long long : %zu\\n", sizeof(long long));`',
          ],
          solution: C`#include <stdio.h>

int main(void)
{
    printf("char : %zu\n", sizeof(char));
    printf("int : %zu\n", sizeof(int));
    printf("long : %zu\n", sizeof(long));
    printf("long long : %zu\n", sizeof(long long));
    printf("double : %zu\n", sizeof(double));
    return 0;
}`,
        },
        {
          texte: `Bravo ! Une variable a donc une taille, mais aussi une position : l'adresse de sa première case. L'opérateur \`&\` placé devant une variable donne son adresse : \`&n\` se lit « adresse de \`n\` ». Avec \`printf\`, on affiche une adresse avec \`%p\` :

\`\`\`c
int n = 7;

printf("%p\\n", &n);    /* par exemple 0x1fff8 */
\`\`\`

Les adresses s'affichent en **hexadécimal** (en base 16), ce qu'annonce le préfixe \`0x\`. Après les chiffres de 0 à 9 viennent les lettres \`a\` (10) à \`f\` (15) : \`0xc\` vaut 12, \`0x10\` vaut 16.

Les cases d'un tableau sont rangées les unes à la suite des autres. Vérifiez-le : modifiez le \`printf\` de la boucle pour qu'il affiche aussi l'adresse de chaque case, au format suivant (vos adresses seront sans doute différentes) :

\`\`\`texte
t[0] : 10, adresse 0x1ffe0
\`\`\``,
          exigences: 'Quatre lignes `t[i] : valeur, adresse 0x…`, où l’adresse est celle de la case `t[i]`, affichée avec `%p`.',
          codeDepart: C`#include <stdio.h>

int main(void)
{
    int t[4] = {10, 20, 30, 40};
    int i;

    for (i = 0; i < 4; i++)
    {
        printf("t[%d] : %d\n", i, t[i]);
    }
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            regle((ctx) => {
              const l = lignes(ctx.sortie);
              const adresses: number[] = [];
              for (let i = 0; i < 4; i++) {
                if (l[i] === undefined) return `Il manque des lignes : on attend une ligne par case, soit 4 lignes. Votre programme en affiche ${l.length}.`;
                const m = /^t\[(\d+)\] : (-?\d+), adresse 0x([0-9a-fA-F]+)$/.exec(l[i]);
                if (!m || Number(m[1]) !== i || Number(m[2]) !== (i + 1) * 10) {
                  return `Ligne ${i + 1} : on attend une ligne de la forme ${g(`t[${i}] : ${(i + 1) * 10}, adresse 0x…`)}, votre programme affiche ${g(l[i])}.`;
                }
                adresses.push(parseInt(m[3], 16));
              }
              if (l.length > 4) return `Affichez seulement 4 lignes, une par case. La ligne ${g(l[4])} est en trop.`;
              if (adresses.every((a) => a === adresses[0])) {
                return 'Les quatre adresses affichées sont identiques : vous affichez sans doute l’adresse du tableau ou celle de `i`. Affichez l’adresse de la case : `&t[i]`.';
              }
              for (let i = 1; i < 4; i++) {
                if (adresses[i] - adresses[i - 1] !== 4) {
                  return 'Deux cases voisines devraient être séparées de 4 octets, la taille d’un `int`. Vérifiez que vous affichez bien l’adresse de la case : `&t[i]`.';
                }
              }
              return null;
            }),
          ),
          indices: [
            'Ajoutez `, adresse %p` à la fin du texte du `printf` (avant le `\\n`), et une troisième valeur à afficher.',
            'La valeur à ajouter est l’adresse de la case : `&t[i]`.',
          ],
          solution: C`#include <stdio.h>

int main(void)
{
    int t[4] = {10, 20, 30, 40};
    int i;

    for (i = 0; i < 4; i++)
    {
        printf("t[%d] : %d, adresse %p\n", i, t[i], &t[i]);
    }
    return 0;
}`,
        },
        {
          texte: `Regardez les adresses affichées : elles augmentent de 4 en 4, car chaque \`int\` occupe 4 octets. En hexadécimal, après une adresse terminée par \`8\` vient une adresse terminée par \`c\` (8 + 4 = 12), puis une adresse terminée par \`0\`, avec une retenue sur le chiffre précédent (12 + 4 = 16, qui s'écrit \`10\` en base 16) : par exemple \`0x1ffe8\`, \`0x1ffec\`, \`0x1fff0\`.

Retenez la règle : l'adresse d'une case de tableau est l'adresse du début, plus l'indice multiplié par la taille d'un élément.`,
          qcm: {
            question: 'Un tableau `double m[5]` commence à l’adresse 2000, et un `double` occupe 8 octets. À quelle adresse commence `m[3]` ?',
            choix: ['2003', '2024', '2032'],
            bonne: 1,
            explication:
              '`m[3]` vient après `m[0]`, `m[1]` et `m[2]`, soit 3 éléments de 8 octets : 2000 + 3 × 8 = 2024. L’adresse 2032 serait celle de `m[4]`.',
          },
        },
      ],
    },
    {
      id: 'c-pointeurs',
      titre: 'Les pointeurs : & et *',
      outil: 'editeur',
      etapes: [
        {
          texte: `Une adresse est un nombre : on peut la ranger dans une variable. Une variable qui contient une adresse s'appelle un **pointeur**. On la déclare avec une étoile, précédée du type de la variable pointée :

\`\`\`c
int n = 42;
int *p = &n;    /* p contient l'adresse de n : on dit que p pointe sur n */
\`\`\`

\`\`\`texte
        n                       p
   +---------+             +---------+
   |   42    |  <--------  |  1004   |
   +---------+             +---------+
   adresse 1004            adresse 1020
\`\`\`

Placée devant un pointeur, l'étoile désigne la variable pointée : \`*p\` se lit « la variable sur laquelle pointe \`p\` ». On peut la lire et la modifier :

\`\`\`c
printf("%d\\n", *p);    /* affiche 42, la valeur de n */
*p = 10;               /* n vaut maintenant 10 */
\`\`\`

L'étoile a donc deux rôles : dans une déclaration (\`int *p\`), elle indique que \`p\` est un pointeur ; dans une instruction (\`*p = 10\`), elle donne accès à la variable pointée.

Complétez le programme : faites pointer \`p\` sur \`n\`, puis multipliez \`n\` par 3 **en passant par \`p\`**, sans écrire \`n =\`.`,
          exigences: 'Faire pointer `p` sur `n`, puis tripler `n` à travers `*p`. Avec la saisie 5, le programme affiche `n vaut maintenant 15`.',
          codeDepart: C`#include <stdio.h>

int main(void)
{
    int n;
    int *p;

    printf("Entrez un nombre : ");
    scanf("%d", &n);

    /* 1. Faites pointer p sur n. */
    /* 2. Multipliez n par 3 en passant par p. */

    printf("n vaut maintenant %d\n", n);
    return 0;
}
`,
          verifier: toutes(
            compile(),
            codeUtilise(/\bp\s*=\s*&\s*n\b/, 'Faites d’abord pointer `p` sur `n` : rangez dans `p` l’adresse de `n`.'),
            regle((ctx) =>
              affecteDirectement(codeUtile(ctx.code, ctx.langage), 'n') ? 'Ne modifiez pas `n` directement : passez par le pointeur, avec `*p`.' : null,
            ),
            codeUtilise(/\*\s*p\s*[-+*/]?=(?!=)/, 'Modifiez `n` à travers le pointeur, avec une instruction de la forme `*p = …;`.'),
            essais([
              { entrees: ['5'], lignes: ['n vaut maintenant 15'] },
              { entrees: ['-4'], lignes: ['n vaut maintenant -12'] },
              { entrees: ['0'], lignes: ['n vaut maintenant 0'] },
            ]),
          ),
          indices: [
            'Pour faire pointer `p` sur `n`, rangez dans `p` l’adresse de `n` : `p = &n;`.',
            'Ensuite, `*p` désigne `n` : `*p = *p * 3;`.',
          ],
          solution: C`#include <stdio.h>

int main(void)
{
    int n;
    int *p;

    printf("Entrez un nombre : ");
    scanf("%d", &n);
    p = &n;
    *p = *p * 3;
    printf("n vaut maintenant %d\n", n);
    return 0;
}`,
        },
        {
          texte: `Un pointeur n'est pas attaché pour toujours à la même variable : on peut lui donner une autre adresse à tout moment. Lisez attentivement ce programme :

\`\`\`c
int a = 3;
int b = 8;
int *p = &a;

*p = 5;
p = &b;
*p = *p + 1;
printf("%d %d\\n", a, b);
\`\`\``,
          qcm: {
            question: 'Qu’affiche ce programme ?',
            choix: ['`3 9`', '`5 9`', '`5 8`', '`6 8`'],
            bonne: 1,
            explication:
              '`*p = 5` modifie `a`, sur laquelle `p` pointe à ce moment-là. Ensuite, `p = &b` (sans étoile) change l’adresse rangée dans `p` : à partir de là, `*p` désigne `b`, qui passe de 8 à 9.',
          },
        },
        {
          texte: `Un pointeur permet de choisir **quelle** variable modifier, puis de la modifier plus loin sans avoir à savoir de laquelle il s'agit.

Dans le programme ci-dessous, le pointeur \`grand\` vaut d'abord \`NULL\`. \`NULL\` est une adresse spéciale, définie dans \`<stdio.h>\`, qui signifie « ne pointe sur rien ». Un pointeur qui vaut \`NULL\` ne doit jamais être utilisé avec \`*\`.

> Sur un ordinateur classique, écrire à travers un pointeur \`NULL\` arrête le programme avec l'erreur « Segmentation fault ». Ici, dans le navigateur, l'erreur peut passer inaperçue : raison de plus pour vérifier vos pointeurs avant de les utiliser.

Ajoutez une condition qui fait pointer \`grand\` sur la plus grande des deux variables \`a\` et \`b\` (sur \`a\` si elles sont égales). La ligne \`*grand = 0;\` remettra alors cette variable à zéro.`,
          exigences: '`grand` pointe sur la plus grande des deux variables (sur `a` en cas d’égalité). Avec 3 et 8, le programme affiche `a = 3, b = 0`.',
          codeDepart: C`#include <stdio.h>

int main(void)
{
    int a;
    int b;
    int *grand;

    printf("a = ");
    scanf("%d", &a);
    printf("b = ");
    scanf("%d", &b);

    grand = NULL;
    /* Faites pointer grand sur la plus grande des deux variables. */

    *grand = 0;
    printf("a = %d, b = %d\n", a, b);
    return 0;
}
`,
          verifier: toutes(
            compile(),
            codeUtilise(/\bgrand\s*=\s*&\s*[ab]\b/, 'Faites pointer `grand` sur l’une des deux variables : `grand = &a;` ou `grand = &b;`.'),
            regle((ctx) =>
              affecteDirectement(codeUtile(ctx.code, ctx.langage), 'a|b')
                ? 'Ne modifiez pas `a` ou `b` directement : c’est la ligne `*grand = 0;` qui s’en charge, à travers le pointeur.'
                : null,
            ),
            essais([
              { entrees: ['3', '8'], lignes: ['a = 3, b = 0'] },
              { entrees: ['9', '2'], lignes: ['a = 0, b = 2'] },
              { entrees: ['5', '5'], lignes: ['a = 0, b = 5'] },
              { entrees: ['-1', '-7'], lignes: ['a = 0, b = -7'] },
            ]),
          ),
          indices: [
            'Utilisez un `if … else` qui compare `a` et `b`, juste après `grand = NULL;`.',
            'Dans un cas, `grand = &a;` ; dans l’autre, `grand = &b;`. En cas d’égalité, `grand` doit pointer sur `a` : la condition est donc `a >= b`.',
          ],
          solution: C`#include <stdio.h>

int main(void)
{
    int a;
    int b;
    int *grand;

    printf("a = ");
    scanf("%d", &a);
    printf("b = ");
    scanf("%d", &b);
    grand = NULL;
    if (a >= b)
        grand = &a;
    else
        grand = &b;
    *grand = 0;
    printf("a = %d, b = %d\n", a, b);
    return 0;
}`,
          puzzle: false,
        },
      ],
    },
    {
      id: 'c-pointeurs-fonctions',
      titre: 'Modifier une variable depuis une fonction',
      outil: 'editeur',
      etapes: [
        {
          texte: `Au chapitre 3, vous avez vu qu'une fonction reçoit une **copie** de chaque valeur qu'on lui passe. Par exemple :

\`\`\`c
void doubler(int x)
{
    x = x * 2;
}

int main(void)
{
    int n = 5;

    doubler(n);
    printf("%d\\n", n);
    return 0;
}
\`\`\``,
          qcm: {
            question: 'Qu’affiche ce programme ?',
            choix: ['`10`', '`5`', 'Rien : il ne compile pas.'],
            bonne: 1,
            explication:
              '`x` est une variable de `doubler`, créée au moment de l’appel avec une copie de la valeur de `n`. La fonction double sa copie, qui disparaît à la fin de l’appel : `n` vaut toujours 5.',
          },
        },
        {
          texte: `Avec les pointeurs, on peut enfin lever cette limite : au lieu de passer la valeur de \`n\`, on passe son **adresse**. La fonction reçoit toujours une copie, mais une copie de l'adresse : elle désigne les mêmes cases mémoire que \`n\`, et la fonction peut y écrire avec \`*\`.

\`\`\`c
void doubler(int *x)
{
    *x = *x * 2;
}

/* dans main : */
doubler(&n);    /* n passe de 5 à 10 */
\`\`\`

\`\`\`texte
main     :  n [    5 ]   adresse 1004
                 ^
doubler  :  x [ 1004 ]   *x désigne n
\`\`\`

Écrivez la fonction \`echanger\`, qui échange les valeurs de deux entiers dont elle reçoit les adresses. Il faut une variable temporaire, comme il faut un troisième verre pour échanger le contenu de deux verres : écrire \`*a = *b;\` puis \`*b = *a;\` perdrait l'ancienne valeur de \`*a\`.

\`\`\`c
void echanger(int *a, int *b);
\`\`\`

> La vérification ne lance pas votre \`main\` : elle appelle directement \`echanger\` avec ses propres valeurs. Votre \`main\` sert à vos essais.`,
          exigences: 'Après `echanger(&x, &y);`, `x` contient l’ancienne valeur de `y`, et `y` celle de `x`.',
          codeDepart: C`#include <stdio.h>

void echanger(int *a, int *b)
{

}

int main(void)
{
    int x = 1;
    int y = 2;

    echanger(&x, &y);
    printf("x = %d, y = %d\n", x, y);
    return 0;
}
`,
          verifier: banc('void echanger(int *a, int *b);\n', [
            ...(
              [
                [1, 2],
                [-5, 42],
                [7, 7],
                [0, -1],
              ] as [number, number][]
            ).map(([x, y]) => ({
              code: C`int x = ${x}; int y = ${y}; echanger(&x, &y); printf("x = %d, y = %d\n", x, y);`,
              attendu: `x = ${y}, y = ${x}`,
              cas: `echanger(&x, &y) avec x = ${x} et y = ${y}`,
            })),
            {
              code: C`int t[3] = {10, 20, 30}; echanger(&t[0], &t[2]); printf("%d %d %d\n", t[0], t[1], t[2]);`,
              attendu: '30 20 10',
              cas: 'echanger(&t[0], &t[2]) avec t = {10, 20, 30}',
            },
          ]),
          indices: [
            'Déclarez une variable `int tmp;` dans la fonction.',
            'Mettez d’abord `*a` de côté dans `tmp` : vous pouvez ensuite copier `*b` dans `*a` sans rien perdre. Où faut-il alors ranger `tmp` ?',
          ],
          solution: ECHANGER,
        },
        {
          texte: `Vous pouvez maintenant comprendre le \`&\` de \`scanf\`, que vous utilisez depuis le premier chapitre :

\`\`\`c
int age;

scanf("%d", &age);
\`\`\`

\`scanf\` doit ranger le nombre lu dans \`age\`, une variable de \`main\`. Comme \`echanger\`, elle a donc besoin de son adresse.

Sans le \`&\`, \`scanf\` recevrait la valeur de \`age\` (un nombre quelconque, puisque la variable n'a pas encore de valeur) et s'en servirait comme d'une adresse : le nombre lu serait écrit n'importe où en mémoire. Le compilateur signale cette erreur par un avertissement.`,
          qcm: {
            question: 'Que transmet `scanf("%d", &age)` à `scanf` ?',
            choix: [
              'La valeur de `age`, que `scanf` remplace',
              'L’adresse de `age`, pour que `scanf` puisse écrire dans cette variable',
              'Le texte tapé, que `&` convertit en nombre',
            ],
            bonne: 1,
            explication:
              '`&age` est l’adresse de `age`. `scanf` convertit le texte tapé en nombre, puis le range à cette adresse, exactement comme `echanger` écrit à travers `a` et `b`.',
          },
        },
        {
          texte: `Une fonction ne renvoie qu'une seule valeur avec \`return\`. Pour qu'elle produise plusieurs résultats, on lui donne des adresses où les ranger :

\`\`\`c
void division(int a, int b, int *quotient, int *reste)
{
    *quotient = a / b;
    *reste = a % b;
}

/* dans main : */
int q;
int r;

division(17, 5, &q, &r);    /* q vaut 3, r vaut 2 */
\`\`\`

Écrivez la fonction \`min_max\`, qui cherche, en un seul parcours, la plus petite et la plus grande des \`n\` premières valeurs du tableau \`t\`, et les range aux adresses \`min\` et \`max\` :

\`\`\`c
void min_max(int t[], int n, int *min, int *max);
\`\`\`

Le tableau contient toujours au moins une valeur. Pensez aux tableaux dont toutes les valeurs sont négatives, ou toutes très grandes : par quelle valeur faut-il commencer ?`,
          exigences: 'Ranger dans `*min` la plus petite et dans `*max` la plus grande des `n` premières valeurs de `t` (avec `n` au moins égal à 1).',
          codeDepart: C`#include <stdio.h>

void min_max(int t[], int n, int *min, int *max)
{

}

int main(void)
{
    int notes[5] = {12, 8, 15, 10, 17};
    int petite;
    int grande;

    min_max(notes, 5, &petite, &grande);
    printf("min = %d, max = %d\n", petite, grande);
    return 0;
}
`,
          verifier: banc(
            'void min_max(int t[], int n, int *min, int *max);\n',
            (
              [
                ['12, 8, 15, 10, 17', 5, 8, 17],
                ['4', 1, 4, 4],
                ['-3, -8, -1', 3, -8, -1],
                ['30, 20, 10', 3, 10, 30],
                ['7, 7, 7, 7', 4, 7, 7],
                ['1, 2, 100', 2, 1, 2],
              ] as [string, number, number, number][]
            ).map(([valeurs, n, mi, ma]) => ({
              code: C`int t[] = {${valeurs}}; int mi = 12345; int ma = 12345; min_max(t, ${n}, &mi, &ma); printf("min = %d, max = %d\n", mi, ma);`,
              attendu: `min = ${mi}, max = ${ma}`,
              cas: `min_max(t, ${n}, &mi, &ma) avec t = {${valeurs}}, mi et ma valant 12345 avant l’appel`,
            })),
          ),
          indices: [
            'Commencez par ranger la première valeur, `t[0]`, à la fois dans `*min` et dans `*max`.',
            'Parcourez ensuite les cases 1 à `n - 1` : si `t[i] < *min`, mettez à jour `*min` ; si `t[i] > *max`, mettez à jour `*max`.',
          ],
          solution: C`void min_max(int t[], int n, int *min, int *max)
{
    int i;

    *min = t[0];
    *max = t[0];
    for (i = 1; i < n; i++)
    {
        if (t[i] < *min)
            *min = t[i];
        if (t[i] > *max)
            *max = t[i];
    }
}`,
        },
      ],
    },
    {
      id: 'c-pointeurs-tableaux',
      titre: 'Tableaux et pointeurs',
      outil: 'editeur',
      etapes: [
        {
          texte: `Le nom d'un tableau, utilisé dans une expression, devient l'adresse de sa première case : \`notes\` vaut \`&notes[0]\`. On peut donc le ranger dans un pointeur :

\`\`\`c
int notes[4] = {12, 8, 15, 10};
int *p = notes;    /* même chose que p = &notes[0] */
\`\`\`

On peut aussi ajouter un entier à un pointeur. \`p + 1\` n'est pas l'octet suivant, mais l'adresse de l'**élément** suivant : comme \`p\` pointe sur des \`int\`, \`p + 1\` avance de 4 octets. C'est l'**arithmétique des pointeurs**.

\`\`\`texte
adresse :    1000      1004      1008      1012
contenu :  [  12  ]  [   8  ]  [  15  ]  [  10  ]
           notes[0]  notes[1]  notes[2]  notes[3]
             *p      *(p + 1)  *(p + 2)  *(p + 3)
\`\`\`

En fait, \`t[i]\` n'est qu'une autre écriture de \`*(t + i)\` : « la case située \`i\` éléments après le début de \`t\` ».

Écrivez la fonction \`afficher\`, qui affiche les \`n\` premières valeurs du tableau, séparées par une espace, puis un retour à la ligne. Pour vous exercer, n'utilisez pas de crochets dans cette fonction : écrivez \`*(t + i)\`.

\`\`\`c
void afficher(int *t, int n);
\`\`\``,
          exigences: '`afficher(t, n)` affiche les `n` premières valeurs, séparées par une espace, puis un retour à la ligne. La fonction n’utilise pas de crochets.',
          codeDepart: C`#include <stdio.h>

void afficher(int *t, int n)
{

}

int main(void)
{
    int notes[4] = {12, 8, 15, 10};

    afficher(notes, 4);
    return 0;
}
`,
          verifier: toutes(
            compile(),
            regle((ctx) => {
              const corps = corpsFonction(codeUtile(ctx.code, ctx.langage), 'afficher');
              if (corps === null) return 'Gardez la fonction `afficher`, déclarée ainsi : `void afficher(int *t, int n)`.';
              return corps.includes('[') ? 'Dans `afficher`, n’utilisez pas de crochets : la case d’indice `i` s’écrit `*(t + i)`.' : null;
            }),
            banc(
              'void afficher(int *t, int n);\n',
              (
                [
                  ['12, 8, 15, 10', 4, '12 8 15 10'],
                  ['42', 1, '42'],
                  ['-5, 0, 5, 10', 2, '-5 0'],
                  ['3, 1, 4, 1, 5, 9', 6, '3 1 4 1 5 9'],
                ] as [string, number, string][]
              ).map(([valeurs, n, attendu]) => ({
                code: C`int t[] = {${valeurs}}; afficher(t, ${n});`,
                attendu,
                cas: `afficher(t, ${n}) avec t = {${valeurs}}`,
              })),
            ),
          ),
          indices: [
            'Une boucle `for (i = 0; i < n; i++)` affiche `*(t + i)` à chaque tour.',
            'Affichez une espace avant chaque valeur sauf la première (`if (i > 0)`), puis `printf("\\n");` après la boucle. Une espace en fin de ligne est aussi acceptée.',
          ],
          solution: C`void afficher(int *t, int n)
{
    int i;

    for (i = 0; i < n; i++)
    {
        if (i > 0)
            printf(" ");
        printf("%d", *(t + i));
    }
    printf("\n");
}`,
        },
        {
          texte: `Vous comprenez maintenant ce qui se passait au chapitre 4. Quand vous écrivez \`afficher(notes, 4)\`, ce n'est pas le tableau qui est copié, mais son adresse. Un paramètre écrit \`int t[]\` est en réalité un pointeur \`int *t\` : la fonction travaille directement sur les cases du tableau de l'appelant. Voilà pourquoi une fonction qui trie un tableau le modifie pour de bon.

C'est aussi pour cela que \`scanf("%s", mot)\` s'écrit sans \`&\` quand \`mot\` est un tableau de \`char\` : \`mot\` est déjà une adresse.

Conséquence importante : une fonction ne connaît pas la taille du tableau qu'elle reçoit. Observez ce programme :

\`\`\`c
void taille(int t[])
{
    printf("%zu\\n", sizeof(t));
}

int main(void)
{
    int notes[5] = {12, 8, 15, 10, 17};

    printf("%zu\\n", sizeof(notes));
    taille(notes);
    return 0;
}
\`\`\``,
          qcm: {
            question: 'Qu’affiche ce programme, compilé pour ce site ?',
            choix: ['`20` puis `20`', '`20` puis `4`', '`5` puis `5`'],
            bonne: 1,
            explication:
              'Dans `main`, `notes` est un vrai tableau de 5 `int`, soit 5 × 4 = 20 octets. Dans la fonction, `t` est un pointeur : il occupe 4 octets en WebAssembly 32 bits (8 sur la plupart des ordinateurs 64 bits). Le compilateur le signale d’ailleurs par un avertissement. C’est pourquoi on passe toujours la taille du tableau en paramètre, à côté du tableau.',
          },
        },
        {
          texte: `Une fonction peut aussi **renvoyer** une adresse. Une fonction de recherche, par exemple, peut renvoyer l'adresse de la case trouvée, ce qui permet ensuite de la lire ou de la modifier. Et si la valeur est absente ? La fonction renvoie \`NULL\`, et l'appelant vérifie ce cas avant d'utiliser le pointeur :

\`\`\`c
int *case_note = chercher(notes, 5, 8);

if (case_note == NULL)
    printf("Aucune note 8.\\n");
else
{
    printf("Trouvée à l'indice %d\\n", (int)(case_note - notes));
    *case_note = 10;    /* corrige la note dans le tableau */
}
\`\`\`

La différence entre deux pointeurs sur le même tableau donne le nombre d'éléments qui les séparent : \`case_note - notes\` est donc l'indice de la case. Cette différence est convertie en \`int\` pour être affichée avec \`%d\`.

Écrivez \`chercher\`, qui renvoie l'adresse de la **première** case, parmi les \`n\` premières, qui contient \`valeur\`, ou \`NULL\` si aucune ne la contient.

\`\`\`c
int *chercher(int *t, int n, int valeur);
\`\`\``,
          exigences: 'Renvoyer l’adresse de la première case égale à `valeur` parmi les `n` premières, ou `NULL` si elle n’y est pas.',
          codeDepart: C`#include <stdio.h>

int *chercher(int *t, int n, int valeur)
{
    return NULL;
}

int main(void)
{
    int notes[5] = {12, 8, 15, 8, 17};
    int *case_note;

    case_note = chercher(notes, 5, 8);
    if (case_note == NULL)
        printf("Aucune note 8.\n");
    else
    {
        printf("Trouvée à l'indice %d\n", (int)(case_note - notes));
        *case_note = 10;
    }
    return 0;
}
`,
          verifier: banc(
            `int *chercher(int *t, int n, int valeur);\n${TABLEAU}${C`static void ldc_resultat(int *r, int *t)
{
    if (r == NULL)
        printf("NULL\n");
    else
        printf("indice %d\n", (int)(r - t));
}
`}`,
            [
              ...(
                [
                  [5, 4, 'indice 0', 'chercher(t, 5, 4)'],
                  [5, 8, 'indice 1', 'chercher(t, 5, 8), où 8 apparaît deux fois,'],
                  [5, 23, 'indice 4', 'chercher(t, 5, 23)'],
                  [5, 16, 'NULL', 'chercher(t, 5, 16)'],
                  [3, 23, 'NULL', 'chercher(t, 3, 23), où 23 est au-delà des 3 premières cases,'],
                ] as [number, number, string, string][]
              ).map(([n, v, attendu, appel]) => ({
                code: C`int t[5] = {4, 8, 15, 8, 23}; ldc_resultat(chercher(t, ${n}, ${v}), t);`,
                attendu,
                cas: `${appel} avec t = {4, 8, 15, 8, 23}`,
              })),
              {
                code: C`int t[5] = {4, 8, 15, 8, 23}; int *p = chercher(t, 5, 15); if (p != NULL) *p = 0; ldc_tableau(t, 5);`,
                attendu: '[4 8 0 8 23]',
                cas: 'p = chercher(t, 5, 15) puis *p = 0, avec t = {4, 8, 15, 8, 23}',
              },
            ],
          ),
          indices: [
            'Parcourez les `n` premières cases ; dès que `t[i] == valeur`, renvoyez l’adresse de la case : `&t[i]` (ou `t + i`).',
            'Si la boucle se termine sans rien trouver, renvoyez `NULL`, après la boucle.',
          ],
          solution: C`int *chercher(int *t, int n, int valeur)
{
    int i;

    for (i = 0; i < n; i++)
    {
        if (t[i] == valeur)
            return &t[i];
    }
    return NULL;
}`,
        },
      ],
    },
    {
      id: 'c-pointeurs-chaines',
      titre: 'Chaînes et pointeurs',
      outil: 'editeur',
      etapes: [
        {
          texte: `Au chapitre 4, vous avez rangé des chaînes dans des tableaux de \`char\`, terminés par le caractère nul \`'\\0'\`. Avec ce que vous savez maintenant, deux écritures se distinguent :

\`\`\`c
char mot[] = "chat";          /* un tableau de 5 cases, rempli avec "chat" */
const char *nom = "chien";    /* un pointeur sur une chaîne littérale */
\`\`\`

\`\`\`texte
mot :  [ 'c' ][ 'h' ][ 'a' ][ 't' ][ '\\0' ]           5 cases, modifiables

nom :  [ adresse ] ---> [ 'c' ][ 'h' ][ 'i' ][ 'e' ][ 'n' ][ '\\0' ]
                        chaîne littérale, en lecture seule
\`\`\`

- \`mot\` est un tableau : ses cases appartiennent au programme, et \`mot[0] = 'C';\` est permis.
- \`nom\` contient seulement l'adresse de la chaîne \`"chien"\`, que le compilateur range dans une zone que le programme ne doit pas modifier.

Le mot-clé \`const\` rend cette règle visible : \`const char *nom\` se lit « pointeur sur des caractères qu'on ne modifiera pas », et le compilateur refuse alors \`nom[0] = 'C';\`. Dans un paramètre de fonction, \`const\` annonce de la même façon que la fonction ne modifiera pas la chaîne qu'elle reçoit.

Une chaîne littérale existe pendant toute l'exécution du programme : une fonction peut donc renvoyer \`"bonjour"\` sans risque.`,
          qcm: {
            question: 'Lequel de ces deux fragments est incorrect ?',
            choix: ['`char a[] = "lune"; a[0] = \'L\';`', '`char *b = "lune"; b[0] = \'L\';`', 'Aucun des deux'],
            bonne: 1,
            explication:
              '`b` pointe sur une chaîne littérale, qui ne doit pas être modifiée : sur un ordinateur classique, le programme s’arrête avec « Segmentation fault ». Sans `const`, le compilateur ne dit rien, d’où l’intérêt d’écrire `const char *b`. `a`, en revanche, est un tableau qui contient sa propre copie de `"lune"`.',
          },
        },
        {
          texte: `Pour bien comprendre les fonctions de \`<string.h>\`, rien ne vaut de les écrire soi-même. Commençons par \`strlen\`, qui compte les caractères situés avant le \`'\\0'\`.

On peut parcourir une chaîne avec un indice, comme au chapitre 4, ou avec un pointeur qui avance de case en case :

\`\`\`c
const char *p = s;

while (*p != '\\0')
    p++;    /* p pointe maintenant sur le caractère suivant */
\`\`\`

À la fin de la boucle, \`p\` pointe sur le \`'\\0'\`, et \`p - s\` est le nombre de cases parcourues.

Écrivez la fonction \`longueur\`, qui renvoie le nombre de caractères de la chaîne \`s\`, sans utiliser les fonctions de \`<string.h>\` :

\`\`\`c
int longueur(const char *s);
\`\`\``,
          exigences: '`longueur("Bonjour")` renvoie 7 et `longueur("")` renvoie 0, sans les fonctions de `<string.h>`.',
          codeDepart: C`#include <stdio.h>

int longueur(const char *s)
{
    return 0;
}

int main(void)
{
    printf("%d\n", longueur("Bonjour"));
    return 0;
}
`,
          verifier: toutes(
            SANS_STRING_H,
            banc('int longueur(const char *s);\n', [
              { code: C`printf("%d\n", longueur("Bonjour"));`, attendu: '7', cas: 'longueur("Bonjour")' },
              { code: C`printf("%d\n", longueur(""));`, attendu: '0', cas: 'longueur("")' },
              { code: C`printf("%d\n", longueur("a"));`, attendu: '1', cas: 'longueur("a")' },
              { code: C`printf("%d\n", longueur("deux mots"));`, attendu: '9', cas: 'longueur("deux mots")' },
              { code: C`char mot[20] = "chat"; printf("%d\n", longueur(mot));`, attendu: '4', cas: 'longueur(mot), où mot est un tableau de 20 cases contenant "chat"' },
              { code: C`printf("%d\n", longueur("abc\0def"));`, attendu: '3', cas: C`longueur("abc\0def"), où la chaîne s’arrête au premier '\0'` },
            ]),
          ),
          indices: [
            'Faites avancer un pointeur `p` (ou un indice `i`) tant que le caractère courant n’est pas `\'\\0\'`.',
            'Avec un pointeur : après la boucle, renvoyez `p - s`. Avec un indice : `while (s[i] != \'\\0\') i++;` puis `return i;`.',
          ],
          solution: C`int longueur(const char *s)
{
    const char *p;

    p = s;
    while (*p != '\0')
        p++;
    return p - s;
}`,
        },
        {
          texte: `Passons à \`strcpy\`. Copier une chaîne, c'est copier chacun de ses caractères dans la destination, **y compris** le \`'\\0'\` final : sans lui, la destination ne serait pas une chaîne terminée, et \`printf\` continuerait à lire les cases suivantes.

\`\`\`texte
src  :  [ 'o' ][ 'u' ][ 'i' ][ '\\0' ]
           |      |      |      |
dest :  [ 'o' ][ 'u' ][ 'i' ][ '\\0' ][  ?  ][  ?  ] ...
\`\`\`

C'est à l'appelant de prévoir une destination assez grande.

Écrivez la fonction \`copier\`, qui copie la chaîne \`src\` dans le tableau \`dest\`, toujours sans les fonctions de \`<string.h>\` :

\`\`\`c
void copier(char *dest, const char *src);
\`\`\`

> Pour vérifier que le \`'\\0'\` est bien copié, les tests remplissent d'abord \`dest\` avec des \`X\`. Ils vérifient aussi que les cases situées après le \`'\\0'\` ne sont pas modifiées.`,
          exigences: 'Après `copier(dest, "oui")`, `dest` contient la chaîne `"oui"`, terminée par `\'\\0\'`. Les fonctions de `<string.h>` ne sont pas utilisées.',
          codeDepart: C`#include <stdio.h>

void copier(char *dest, const char *src)
{

}

int main(void)
{
    char copie[20] = "";

    copier(copie, "Bonjour");
    printf("%s\n", copie);
    return 0;
}
`,
          verifier: toutes(
            SANS_STRING_H,
            banc(
              `void copier(char *dest, const char *src);\n${C`static void ldc_remplir(char *t, int n)
{
    int i;

    for (i = 0; i < n - 1; i++)
        t[i] = 'X';
    t[n - 1] = '\0';
}
`}`,
              [
                ...['oui', '', 'Bonjour', 'a b c', 'abcdefghij'].map((s) => ({
                  code: C`char dest[12]; ldc_remplir(dest, 12); copier(dest, "${s}"); printf("[%s]\n", dest);`,
                  attendu: `[${s}]`,
                  cas: `copier(dest, "${s}") puis affichage de dest entre crochets`,
                })),
                {
                  code: C`char dest[12]; ldc_remplir(dest, 12); copier(dest, "ab"); printf("%c\n", dest[3]);`,
                  attendu: 'X',
                  cas: C`copier(dest, "ab") puis affichage de dest[3], la case qui suit le '\0'`,
                },
              ],
            ),
          ),
          indices: [
            'Copiez `src[i]` dans `dest[i]` tant que `src[i]` n’est pas `\'\\0\'`.',
            'Après la boucle, `i` est l’indice du `\'\\0\'` de `src` : écrivez `dest[i] = \'\\0\';`.',
          ],
          solution: C`void copier(char *dest, const char *src)
{
    int i;

    i = 0;
    while (src[i] != '\0')
    {
        dest[i] = src[i];
        i++;
    }
    dest[i] = '\0';
}`,
        },
      ],
    },
    {
      id: 'c-projet-notes',
      titre: 'Projet : trier et filtrer des notes',
      outil: 'editeur',
      etapes: [
        {
          texte: `Pour terminer ce chapitre, vous allez écrire un petit programme de traitement de notes. Il lit une série de notes et un seuil, écarte les notes inférieures au seuil, puis affiche les autres dans l'ordre croissant :

\`\`\`texte
Nombre de notes : 5
Note 1 : 12
Note 2 : 8
Note 3 : 15
Note 4 : 9
Note 5 : 10
Seuil : 10
Notes retenues (3) : 10 12 15
\`\`\`

Tout se fait **en place** : grâce à l'adresse du tableau, les fonctions modifient directement le tableau de \`main\`, sans tableau supplémentaire.

Première pièce : le tri. Vous avez écrit le **tri par sélection** au chapitre 4 ; rappelons son principe : pour chaque position \`i\`, on cherche la plus petite valeur parmi les cases \`i\` à \`n - 1\`, et on l'échange avec la case \`i\`.

\`\`\`texte
[12  8 15  9]   la plus petite valeur (8) va en position 0
[ 8 12 15  9]   la plus petite du reste (9) va en position 1
[ 8  9 15 12]   la plus petite du reste (12) va en position 2
[ 8  9 12 15]   trié
\`\`\`

Écrivez \`trier\`, qui trie les \`n\` premières cases de \`t\` par ordre croissant. Utilisez la fonction \`echanger\` fournie : \`echanger(&t[i], &t[j])\` échange deux cases du tableau.

\`\`\`c
void trier(int *t, int n);
\`\`\``,
          exigences: '`trier(t, n)` range les `n` premières valeurs de `t` par ordre croissant, en échangeant les cases avec `echanger`.',
          codeDepart: C`#include <stdio.h>

${ECHANGER}

void trier(int *t, int n)
{

}

int main(void)
{
    int notes[5] = {12, 8, 15, 9, 10};
    int i;

    trier(notes, 5);
    for (i = 0; i < 5; i++)
        printf("%d ", notes[i]);
    printf("\n");
    return 0;
}
`,
          verifier: toutes(
            compile(),
            regle((ctx) => {
              const corps = corpsFonction(codeUtile(ctx.code, ctx.langage), 'trier');
              if (corps === null) return 'Gardez la fonction `trier`, déclarée ainsi : `void trier(int *t, int n)`.';
              return /\bechanger\s*\(/.test(corps) ? null : 'Dans `trier`, échangez les cases avec la fonction `echanger` : `echanger(&t[i], &t[imin]);`.';
            }),
            banc(
              `void trier(int *t, int n);\n${TABLEAU}`,
              (
                [
                  ['12, 8, 15, 9, 10', 5, '[8 9 10 12 15]'],
                  ['3', 1, '[3]'],
                  ['4, 4, 1, 4', 4, '[1 4 4 4]'],
                  ['-1, -5, 10, 0, 3', 5, '[-5 -1 0 3 10]'],
                  ['1, 2, 3', 3, '[1 2 3]'],
                  ['9, 7, 5, 3, 1', 5, '[1 3 5 7 9]'],
                  ['9, 8, 7, 1', 3, '[7 8 9 1]'],
                ] as [string, number, string][]
              ).map(([valeurs, n, attendu]) => {
                const taille = valeurs.split(',').length;
                return {
                  code: C`int t[] = {${valeurs}}; trier(t, ${n}); ldc_tableau(t, ${taille});`,
                  attendu,
                  cas: `trier(t, ${n}) avec t = {${valeurs}}`,
                };
              }),
            ),
          ),
          indices: [
            'Deux boucles imbriquées : pour chaque `i`, cherchez l’indice `imin` de la plus petite valeur parmi les cases `i` à `n - 1`.',
            'Après la boucle intérieure, échangez `t[i]` et `t[imin]` : `echanger(&t[i], &t[imin]);`.',
          ],
          solution: TRIER,
        },
        {
          texte: `Deuxième pièce : écarter les notes inférieures au seuil, toujours dans le même tableau. On le parcourt avec deux indices :

- \`i\` lit chaque case, de la première à la dernière ;
- \`k\` indique où écrire la prochaine note gardée.

Chaque note supérieure ou égale au seuil est recopiée en position \`k\`, puis \`k\` avance. À la fin, les notes gardées occupent les cases \`0\` à \`k - 1\`, dans leur ordre d'origine, et \`k\` est leur nombre.

\`\`\`texte
seuil 10            t = [12  8 15  9 10]
i = 0 : 12 gardée   t[0] = 12, k = 1
i = 1 :  8 écartée
i = 2 : 15 gardée   t[1] = 15, k = 2
i = 3 :  9 écartée
i = 4 : 10 gardée   t[2] = 10, k = 3
résultat :          t = [12 15 10  9 10], nouvelle longueur 3
\`\`\`

Les cases situées après la nouvelle longueur ne comptent plus : leur contenu n'a pas d'importance.

Écrivez \`filtrer\`, qui garde au début du tableau les notes supérieures ou égales à \`seuil\`, et renvoie leur nombre :

\`\`\`c
int filtrer(int *t, int n, int seuil);
\`\`\``,
          exigences: 'Garder au début de `t`, dans leur ordre, les valeurs supérieures ou égales à `seuil`, et renvoyer leur nombre.',
          codeDepart: C`#include <stdio.h>

${ECHANGER}

${TRIER}

int filtrer(int *t, int n, int seuil)
{
    return n;
}

int main(void)
{
    int notes[5] = {12, 8, 15, 9, 10};
    int nombre;
    int i;

    nombre = filtrer(notes, 5, 10);
    for (i = 0; i < nombre; i++)
        printf("%d ", notes[i]);
    printf("\n");
    return 0;
}
`,
          verifier: banc(
            `int filtrer(int *t, int n, int seuil);\n${TABLEAU}`,
            (
              [
                ['12, 8, 15, 9, 10', 5, 10, '3 gardées : [12 15 10]'],
                ['12, 8, 15, 9, 10', 5, 0, '5 gardées : [12 8 15 9 10]'],
                ['12, 8, 15, 9, 10', 5, 16, '0 gardées : []'],
                ['10, 10, 10', 3, 10, '3 gardées : [10 10 10]'],
                ['7, 14, 3, 18', 4, 10, '2 gardées : [14 18]'],
                ['20, 3, 20, 1', 2, 10, '1 gardées : [20]'],
              ] as [string, number, number, string][]
            ).map(([valeurs, n, seuil, attendu]) => ({
              code: C`int t[] = {${valeurs}}; int k = filtrer(t, ${n}, ${seuil}); printf("%d gardées : ", k); ldc_tableau(t, k);`,
              attendu,
              cas: `filtrer(t, ${n}, ${seuil}) avec t = {${valeurs}}`,
            })),
          ),
          indices: [
            'Déclarez `int k = 0;`, puis parcourez les `n` cases avec `i`. Chaque note gardée (`t[i] >= seuil`) est recopiée en position `k`, puis `k` avance de 1.',
            'La recopie s’écrit `t[k] = t[i];`. Après la boucle, `k` est le nombre de notes gardées : c’est la valeur à renvoyer.',
          ],
          solution: FILTRER,
        },
        {
          texte: `Il reste à assembler le programme. Le code ci-dessous contient vos fonctions et la lecture des notes. Complétez la fin de \`main\` :

1. écartez les notes inférieures au seuil avec \`filtrer\`, en gardant la nouvelle longueur dans une variable ;
2. triez les notes restantes avec \`trier\` ;
3. affichez les notes retenues sur une ligne, au format \`Notes retenues (3) : 10 12 15\` (leur nombre entre parenthèses, puis les notes), ou \`Aucune note retenue.\` s'il n'en reste aucune.`,
          exigences: 'Avec les notes 12, 8, 15, 9, 10 et le seuil 10, afficher `Notes retenues (3) : 10 12 15`. S’il ne reste aucune note : `Aucune note retenue.`',
          codeDepart: C`#include <stdio.h>

${ECHANGER}

${TRIER}

${FILTRER}

${MAIN_NOTES_DEBUT}
    /* À compléter : filtrer, trier, afficher. */

    return 0;
}
`,
          verifier: toutes(
            compile(),
            essais([
              { entrees: ['5', '12', '8', '15', '9', '10', '10'], lignes: ['Notes retenues (3) : 10 12 15'], absentes: ['Aucune note retenue.'] },
              { entrees: ['3', '4', '6', '2', '10'], lignes: ['Aucune note retenue.'], absentes: [/^Notes retenues/] },
              { entrees: ['4', '20', '0', '20', '11', '0'], lignes: ['Notes retenues (4) : 0 11 20 20'], absentes: ['Aucune note retenue.'] },
              { entrees: ['1', '10', '10'], lignes: ['Notes retenues (1) : 10'], absentes: ['Aucune note retenue.'] },
            ]),
          ),
          indices: [
            '`int nombre = filtrer(notes, n, seuil);` puis `trier(notes, nombre);`.',
            'Si `nombre` vaut 0, affichez `Aucune note retenue.` ; sinon, affichez `Notes retenues (…) :`, puis chaque note précédée d’une espace dans une boucle, puis `\\n`.',
          ],
          solution: C`#include <stdio.h>

${ECHANGER}

${TRIER}

${FILTRER}

${MAIN_NOTES_DEBUT}    int nombre;

    nombre = filtrer(notes, n, seuil);
    trier(notes, nombre);
    if (nombre == 0)
        printf("Aucune note retenue.\n");
    else
    {
        printf("Notes retenues (%d) :", nombre);
        for (i = 0; i < nombre; i++)
            printf(" %d", notes[i]);
        printf("\n");
    }
    return 0;
}`,
          puzzle: false,
        },
        {
          texte: `Bravo ! Votre programme trie et filtre des données sans jamais copier le tableau : chaque fonction reçoit son adresse et travaille directement sur ses cases.

Ce chapitre vous a montré ce qui se cache derrière plusieurs notions des chapitres précédents :

- une variable occupe des cases mémoire, à une adresse que donne \`&\` ;
- un pointeur range une adresse, et \`*\` donne accès à la variable pointée ;
- passer une adresse permet à une fonction de modifier les variables de l'appelant, et de renvoyer plusieurs résultats ;
- le nom d'un tableau est l'adresse de sa première case, et \`t[i]\` équivaut à \`*(t + i)\` ;
- \`NULL\` signifie « aucune adresse », et se vérifie avant d'utiliser un pointeur.

Au chapitre suivant, vous regrouperez plusieurs données dans un seul type, avec les structures.`,
        },
      ],
    },
  ],
};

// ——— Chapitre 6 : les structures ———

const chapitreStructures: Chapitre = {
  titre: 'Les structures',
  pages: [
    {
      id: 'c-structures',
      titre: 'Regrouper des données : les structures',
      outil: 'editeur',
      etapes: [
        {
          texte: `Une durée, ce sont deux nombres : des heures et des minutes. Un contact, c'est un nom et un numéro de téléphone. Plutôt que de manipuler des variables séparées, le C permet de les regrouper dans une **structure** :

\`\`\`c
struct Point
{
    int x;
    int y;
};    /* notez le point-virgule final */
\`\`\`

Cette déclaration crée un nouveau type, \`struct Point\`, formé de deux **champs**. On déclare ensuite des variables de ce type, et on accède à leurs champs avec un point :

\`\`\`c
struct Point a;
struct Point b = {3, 4};    /* x = 3, y = 4, dans l'ordre des champs */

a.x = 10;
a.y = b.y + 1;
printf("(%d, %d)\\n", a.x, a.y);    /* affiche (10, 5) */
\`\`\`

En mémoire, les champs sont rangés les uns après les autres, comme les cases d'un tableau, mais ils peuvent être de types différents. Pour lire un champ avec \`scanf\`, on donne son adresse : \`&a.x\` est l'adresse du champ \`x\` de \`a\`.

Le programme ci-dessous lit deux durées. Calculez leur somme dans \`total\`, en heures et en minutes : les minutes du résultat doivent être comprises entre 0 et 59.`,
          exigences: 'Avec les durées `1 50` et `1 25`, afficher `Total : 3 h 15 min`. Les minutes affichées sont toujours comprises entre 0 et 59.',
          codeDepart: C`#include <stdio.h>

struct Duree
{
    int heures;
    int minutes;
};

int main(void)
{
    struct Duree a;
    struct Duree b;
    struct Duree total;

    printf("Première durée (heures minutes) : ");
    scanf("%d %d", &a.heures, &a.minutes);
    printf("Deuxième durée (heures minutes) : ");
    scanf("%d %d", &b.heures, &b.minutes);

    /* Calculez total ici. */

    printf("Total : %d h %d min\n", total.heures, total.minutes);
    return 0;
}
`,
          verifier: toutes(
            compile(),
            essais([
              { entrees: ['1 50', '1 25'], lignes: ['Total : 3 h 15 min'] },
              { entrees: ['2 30', '0 30'], lignes: ['Total : 3 h 0 min'] },
              { entrees: ['0 5', '0 10'], lignes: ['Total : 0 h 15 min'] },
              { entrees: ['10 59', '5 59'], lignes: ['Total : 16 h 58 min'] },
            ]),
          ),
          indices: [
            'Additionnez d’abord les champs un à un : `total.heures = a.heures + b.heures;`, et de même pour les minutes.',
            'Faites ensuite passer les minutes en trop dans les heures : `total.minutes / 60` donne le nombre d’heures complètes contenues dans les minutes, et `total.minutes % 60` les minutes qui restent. Ajoutez ces heures complètes à `total.heures` avant de réduire les minutes.',
          ],
          solution: C`#include <stdio.h>

struct Duree
{
    int heures;
    int minutes;
};

int main(void)
{
    struct Duree a;
    struct Duree b;
    struct Duree total;

    printf("Première durée (heures minutes) : ");
    scanf("%d %d", &a.heures, &a.minutes);
    printf("Deuxième durée (heures minutes) : ");
    scanf("%d %d", &b.heures, &b.minutes);
    total.heures = a.heures + b.heures;
    total.minutes = a.minutes + b.minutes;
    total.heures = total.heures + total.minutes / 60;
    total.minutes = total.minutes % 60;
    printf("Total : %d h %d min\n", total.heures, total.minutes);
    return 0;
}`,
          puzzle: false,
        },
        {
          texte: `Écrire \`struct Duree\` à chaque déclaration est un peu long. Le mot-clé \`typedef\` donne un nom plus court à un type :

\`\`\`c
typedef struct
{
    char nom[20];
    int age;
} Personne;

Personne p = {"Alice", 34};
printf("%s a %d ans\\n", p.nom, p.age);
\`\`\`

\`Personne\` s'utilise désormais comme \`int\` ou \`char\`. Un champ peut être un tableau, comme \`nom\` ici, ou même une autre structure.

Comme pour les autres types, \`sizeof\` donne la taille d'une structure, en octets.`,
          qcm: {
            question: 'Que vaut `sizeof(Personne)` ?',
            choix: ['`2` : la structure a deux champs', '`24`', '`8`'],
            bonne: 1,
            explication:
              'Les champs sont rangés côte à côte : 20 octets pour `nom` et 4 pour `age`, soit 24. Le compilateur ajoute parfois quelques octets de remplissage entre les champs, pour que chaque `int` commence à une adresse multiple de 4 ; ici, ce n’est pas nécessaire. Dans tous les cas, `sizeof` donne la taille exacte.',
          },
        },
        {
          texte: `Les structures se rangent aussi dans des tableaux. Chaque case contient alors une structure complète, et l'on combine les crochets et le point :

\`\`\`c
Personne equipe[3] = {
    {"Alice", 34},
    {"Bruno", 27},
    {"Chloé", 41},
};

printf("%s\\n", equipe[1].nom);    /* affiche Bruno */
\`\`\`

\`equipe[1].nom\` se lit de gauche à droite : la case 1 du tableau, puis son champ \`nom\`.

Le programme ci-dessous contient un petit catalogue. Complétez-le pour qu'il affiche, dans l'ordre du catalogue, les produits dont le prix est **inférieur ou égal** au budget saisi, un par ligne, au format \`cahier : 3 €\`. La dernière ligne indique combien de produits ont été affichés.`,
          exigences: 'Avec un budget de 3 : afficher `cahier : 3 €`, `stylo : 2 €` et `gomme : 1 €`, puis `3 produit(s) dans votre budget`.',
          codeDepart: C`#include <stdio.h>

typedef struct
{
    char nom[20];
    int prix;
} Produit;

int main(void)
{
    Produit catalogue[5] = {
        {"cahier", 3},
        {"stylo", 2},
        {"sac", 25},
        {"agenda", 12},
        {"gomme", 1},
    };
    int budget;
    int nombre;

    printf("Budget : ");
    scanf("%d", &budget);
    nombre = 0;

    /* Parcourez le catalogue ici. */

    printf("%d produit(s) dans votre budget\n", nombre);
    return 0;
}
`,
          verifier: toutes(
            compile(),
            essais([
              {
                entrees: ['3'],
                lignes: ['cahier : 3 €', 'stylo : 2 €', 'gomme : 1 €', '3 produit(s) dans votre budget'],
                absentes: ['sac : 25 €', 'agenda : 12 €'],
              },
              {
                entrees: ['12'],
                lignes: ['cahier : 3 €', 'stylo : 2 €', 'agenda : 12 €', 'gomme : 1 €', '4 produit(s) dans votre budget'],
                absentes: ['sac : 25 €'],
              },
              {
                entrees: ['0'],
                lignes: ['0 produit(s) dans votre budget'],
                absentes: [/ : \d+ €$/],
              },
              {
                entrees: ['100'],
                lignes: ['cahier : 3 €', 'stylo : 2 €', 'sac : 25 €', 'agenda : 12 €', 'gomme : 1 €', '5 produit(s) dans votre budget'],
              },
            ]),
          ),
          indices: [
            'Parcourez les 5 cases avec une boucle `for`. Le prix de la case `i` s’écrit `catalogue[i].prix`.',
            'Si `catalogue[i].prix <= budget`, affichez la ligne avec `printf("%s : %d €\\n", catalogue[i].nom, catalogue[i].prix);`, puis augmentez `nombre`.',
          ],
          solution: C`#include <stdio.h>

typedef struct
{
    char nom[20];
    int prix;
} Produit;

int main(void)
{
    Produit catalogue[5] = {
        {"cahier", 3},
        {"stylo", 2},
        {"sac", 25},
        {"agenda", 12},
        {"gomme", 1},
    };
    int budget;
    int nombre;
    int i;

    printf("Budget : ");
    scanf("%d", &budget);
    nombre = 0;
    for (i = 0; i < 5; i++)
    {
        if (catalogue[i].prix <= budget)
        {
            printf("%s : %d €\n", catalogue[i].nom, catalogue[i].prix);
            nombre++;
        }
    }
    printf("%d produit(s) dans votre budget\n", nombre);
    return 0;
}`,
          puzzle: false,
        },
      ],
    },
    {
      id: 'c-structures-pointeurs',
      titre: 'Structures, fonctions et pointeurs',
      outil: 'editeur',
      etapes: [
        {
          texte: `Une structure se passe à une fonction comme n'importe quelle variable, et elle est donc **copiée**. Une fonction qui reçoit \`Duree d\` travaille sur sa copie : elle peut lire les champs, mais ses modifications sont perdues à la fin de l'appel.

Pour modifier la structure de l'appelant, on passe son adresse, comme au chapitre précédent :

\`\`\`c
void remettre_a_zero(Duree *d)
{
    (*d).heures = 0;    /* les parenthèses sont nécessaires */
    d->minutes = 0;     /* même chose, en plus lisible */
}

/* dans main : */
remettre_a_zero(&pause);
\`\`\`

\`d->minutes\` est une abréviation de \`(*d).minutes\` : « le champ \`minutes\` de la structure sur laquelle pointe \`d\` ». C'est l'écriture habituelle.

Passer l'adresse a un autre avantage : seuls les octets de l'adresse sont copiés (4 sur ce site), au lieu de la structure entière. Pour une grande structure, c'est plus rapide.

Écrivez \`ajouter_minutes\`, qui ajoute des minutes à une durée, en gardant ses minutes entre 0 et 59 :

\`\`\`c
void ajouter_minutes(Duree *d, int minutes);
\`\`\``,
          exigences: 'Après `ajouter_minutes(&d, 25)` avec `d` valant 1 h 50, `d` vaut 2 h 15. Les minutes restent comprises entre 0 et 59.',
          codeDepart: C`#include <stdio.h>

${DUREE}

void ajouter_minutes(Duree *d, int minutes)
{

}

int main(void)
{
    Duree film = {1, 50};

    ajouter_minutes(&film, 25);
    printf("%d h %d min\n", film.heures, film.minutes);
    return 0;
}
`,
          verifier: banc(
            'void ajouter_minutes(Duree *d, int minutes);\n',
            (
              [
                [1, 50, 25, '2 h 15 min'],
                [0, 0, 0, '0 h 0 min'],
                [3, 10, 125, '5 h 15 min'],
                [0, 59, 1, '1 h 0 min'],
                [2, 0, 60, '3 h 0 min'],
                [0, 0, 600, '10 h 0 min'],
              ] as [number, number, number, string][]
            ).map(([h, m, ajout, attendu]) => ({
              code: C`Duree d = {${h}, ${m}}; ajouter_minutes(&d, ${ajout}); printf("%d h %d min\n", d.heures, d.minutes);`,
              attendu,
              cas: `ajouter_minutes(&d, ${ajout}) avec d = ${h} h ${m} min`,
            })),
          ),
          indices: [
            'Ajoutez d’abord les minutes : `d->minutes = d->minutes + minutes;`.',
            'Faites ensuite passer les minutes en trop dans les heures, comme à la page précédente, avec `d->minutes / 60` et `d->minutes % 60`. Mettez les heures à jour avant de réduire les minutes.',
          ],
          solution: C`void ajouter_minutes(Duree *d, int minutes)
{
    d->minutes = d->minutes + minutes;
    d->heures = d->heures + d->minutes / 60;
    d->minutes = d->minutes % 60;
}`,
        },
        {
          texte: `Une précision sur l'écriture \`(*d).heures\` : en C, le point s'applique avant l'étoile. Sans parenthèses, \`*d.heures\` signifierait « la variable pointée par \`d.heures\` », ce qui n'a pas de sens ici, puisque \`d\` est un pointeur et non une structure. La flèche \`->\` évite ces parenthèses.`,
          qcm: {
            question: 'Avec `Personne *p = &equipe[0];`, quelle écriture désigne l’âge de la personne pointée ?',
            choix: ['`*p.age`', '`p->age`', '`&p.age`', '`p.age`'],
            bonne: 1,
            explication:
              '`p->age` équivaut à `(*p).age`. Les trois autres écritures appliquent le point directement à `p` : le compilateur les refuse, car `p` est un pointeur et non une structure.',
          },
        },
        {
          texte: `Un dernier outil pour décrire des données : l'**énumération**. Elle donne des noms à une petite liste de valeurs possibles, comme l'état d'une tâche :

\`\`\`c
typedef enum
{
    A_FAIRE,     /* vaut 0 */
    EN_COURS,    /* vaut 1 */
    TERMINEE     /* vaut 2 */
} Statut;

Statut s = EN_COURS;
\`\`\`

Derrière chaque nom se cache un entier, numéroté à partir de 0. Mais \`s = EN_COURS\` est bien plus clair que \`s = 1\`. Le \`switch\` du chapitre 2 convient bien aux énumérations :

\`\`\`c
switch (s)
{
case A_FAIRE:
    printf("Pas encore commencée\\n");
    break;
case EN_COURS:
    printf("Commencée\\n");
    break;
default:
    printf("Finie\\n");
}
\`\`\`

Écrivez \`nom_statut\`, qui renvoie le texte correspondant à un statut : \`"à faire"\`, \`"en cours"\` ou \`"terminée"\`, et \`"inconnu"\` pour toute autre valeur.

\`\`\`c
const char *nom_statut(Statut s);
\`\`\`

Renvoyer une chaîne littérale est sans risque : comme vous l'avez vu au chapitre 5, elle existe pendant toute l'exécution du programme.`,
          exigences: '`nom_statut(EN_COURS)` renvoie `"en cours"`, et une valeur hors de la liste donne `"inconnu"`.',
          codeDepart: C`#include <stdio.h>

${STATUT}

const char *nom_statut(Statut s)
{
    return "";
}

int main(void)
{
    printf("%s\n", nom_statut(EN_COURS));
    return 0;
}
`,
          verifier: banc('const char *nom_statut(Statut s);\n', [
            { code: C`printf("%s\n", nom_statut(A_FAIRE));`, attendu: 'à faire', cas: 'nom_statut(A_FAIRE)' },
            { code: C`printf("%s\n", nom_statut(EN_COURS));`, attendu: 'en cours', cas: 'nom_statut(EN_COURS)' },
            { code: C`printf("%s\n", nom_statut(TERMINEE));`, attendu: 'terminée', cas: 'nom_statut(TERMINEE)' },
            { code: C`printf("%s\n", nom_statut((Statut)7));`, attendu: 'inconnu', cas: 'nom_statut(7)' },
          ]),
          indices: [
            'Un `switch (s)` avec un `case` par valeur : `case A_FAIRE: return "à faire";`.',
            'Ajoutez `default: return "inconnu";` pour toutes les autres valeurs.',
          ],
          solution: NOM_STATUT,
        },
        {
          texte: `Une structure peut contenir un champ de type énumération. Voici une tâche :

\`\`\`c
typedef struct
{
    char titre[40];
    Statut statut;
} Tache;

Tache t = {"Réviser les pointeurs", A_FAIRE};
\`\`\`

Écrivez \`avancer\`, qui fait passer une tâche à l'étape suivante : \`A_FAIRE\` devient \`EN_COURS\`, \`EN_COURS\` devient \`TERMINEE\`, et une tâche \`TERMINEE\` le reste. Le titre ne change pas.

\`\`\`c
void avancer(Tache *t);
\`\`\``,
          exigences: 'Après `avancer(&t)`, une tâche `A_FAIRE` passe à `EN_COURS`, une tâche `EN_COURS` passe à `TERMINEE`, et une tâche `TERMINEE` le reste.',
          codeDepart: C`#include <stdio.h>

${STATUT}

${TACHE}

${NOM_STATUT}

void avancer(Tache *t)
{

}

int main(void)
{
    Tache t = {"Réviser les pointeurs", A_FAIRE};

    avancer(&t);
    printf("%s : %s\n", t.titre, nom_statut(t.statut));
    return 0;
}
`,
          verifier: banc(
            'void avancer(Tache *t);\n',
            (
              [
                ['A_FAIRE', 1, 'en cours'],
                ['EN_COURS', 1, 'terminée'],
                ['TERMINEE', 1, 'terminée'],
                ['A_FAIRE', 2, 'terminée'],
                ['A_FAIRE', 3, 'terminée'],
              ] as [string, number, string][]
            ).map(([depart, fois, attendu]) => ({
              code: C`Tache t = {"Lire", ${depart}}; int i; for (i = 0; i < ${fois}; i++) avancer(&t); printf("%s : %s\n", t.titre, nom_statut(t.statut));`,
              attendu: `Lire : ${attendu}`,
              cas: fois === 1 ? `avancer(&t) sur une tâche ${depart}` : `${fois} appels à avancer(&t) sur une tâche ${depart}`,
            })),
          ),
          indices: [
            'Si `t->statut` vaut `A_FAIRE`, il devient `EN_COURS` ; sinon, s’il vaut `EN_COURS`, il devient `TERMINEE`.',
            'Une tâche `TERMINEE` ne change pas : il n’y a rien à faire dans ce cas.',
          ],
          solution: C`void avancer(Tache *t)
{
    if (t->statut == A_FAIRE)
        t->statut = EN_COURS;
    else if (t->statut == EN_COURS)
        t->statut = TERMINEE;
}`,
        },
      ],
    },
    {
      id: 'c-projet-contacts',
      titre: 'Projet : un carnet de contacts',
      outil: 'editeur',
      etapes: [
        {
          texte: `Pour terminer ce chapitre, vous allez construire un carnet de contacts, qu'on utilise avec un menu :

\`\`\`texte
1. Ajouter  2. Lister  3. Chercher  0. Quitter
Votre choix : 1
Nom : Alice Martin
Téléphone : 0601020304
Contact ajouté.
\`\`\`

Les données tiennent dans deux structures : un \`Contact\`, et un \`Carnet\` qui contient un tableau de contacts et leur nombre.

\`\`\`c
#define MAX_CONTACTS 5

typedef struct
{
    char nom[32];
    char telephone[16];
} Contact;

typedef struct
{
    Contact contacts[MAX_CONTACTS];
    int nombre;
} Carnet;
\`\`\`

\`#define MAX_CONTACTS 5\` donne un nom à la constante 5 : avant la compilation, \`MAX_CONTACTS\` est remplacé par 5 partout dans le programme. Pour un carnet plus grand, il suffit de changer cette ligne.

Les contacts occupent les cases \`0\` à \`nombre - 1\` du tableau. Ajouter un contact, c'est remplir la case \`nombre\`, puis augmenter \`nombre\`.

Première fonction : \`ajouter\`. Elle reçoit l'adresse du carnet, puisqu'elle le modifie, copie le nom et le téléphone dans la case libre, et renvoie 1. Si le carnet est plein, elle ne change rien et renvoie 0.

\`\`\`c
int ajouter(Carnet *carnet, const char *nom, const char *telephone);
\`\`\`

Un champ de type tableau ne se remplit pas avec \`=\` : il faut copier la chaîne. Vous savez maintenant ce que fait \`strcpy\` ; utilisez-la, elle est déclarée dans \`<string.h>\`. On suppose que les noms font moins de 32 caractères et les numéros moins de 16.`,
          exigences: 'Copier le contact dans la case `carnet->nombre`, augmenter `nombre` et renvoyer 1. Si le carnet est plein, renvoyer 0 sans rien changer.',
          codeDepart: C`${CARNET}

int ajouter(Carnet *carnet, const char *nom, const char *telephone)
{
    return 0;
}

int main(void)
{
    Carnet carnet;

    carnet.nombre = 0;
    ajouter(&carnet, "Alice Martin", "0601020304");
    printf("%d contact(s)\n", carnet.nombre);
    return 0;
}
`,
          verifier: banc(`int ajouter(Carnet *carnet, const char *nom, const char *telephone);\n`, [
            {
              code: C`Carnet c; int r; c.nombre = 0; r = ajouter(&c, "Alice Martin", "0601020304"); printf("renvoie %d, nombre = %d, contacts[0] = %s / %s\n", r, c.nombre, c.contacts[0].nom, c.contacts[0].telephone);`,
              attendu: 'renvoie 1, nombre = 1, contacts[0] = Alice Martin / 0601020304',
              cas: 'ajouter(&c, "Alice Martin", "0601020304") dans un carnet vide',
            },
            {
              code: C`Carnet c; int r; c.nombre = 0; ajouter(&c, "Alice Martin", "0601020304"); r = ajouter(&c, "Bruno", "0611223344"); printf("renvoie %d, nombre = %d, contacts[0] = %s, contacts[1] = %s / %s\n", r, c.nombre, c.contacts[0].nom, c.contacts[1].nom, c.contacts[1].telephone);`,
              attendu: 'renvoie 1, nombre = 2, contacts[0] = Alice Martin, contacts[1] = Bruno / 0611223344',
              cas: 'ajout de "Alice Martin" puis de "Bruno"',
            },
            {
              code: C`Carnet c; int r; c.nombre = 0; ajouter(&c, "A", "01"); ajouter(&c, "B", "02"); ajouter(&c, "C", "03"); ajouter(&c, "D", "04"); ajouter(&c, "E", "05"); r = ajouter(&c, "F", "06"); printf("renvoie %d, nombre = %d, contacts[4] = %s\n", r, c.nombre, c.contacts[4].nom);`,
              attendu: 'renvoie 0, nombre = 5, contacts[4] = E',
              cas: 'ajout d’un sixième contact dans un carnet plein (5 contacts)',
            },
          ]),
          indices: [
            'Si `carnet->nombre` vaut déjà `MAX_CONTACTS`, renvoyez 0 tout de suite.',
            'Sinon, copiez le nom dans la case libre : `strcpy(carnet->contacts[carnet->nombre].nom, nom);` (la case `nombre` du tableau `contacts`, puis son champ `nom`). Faites de même pour le téléphone, puis comptez le nouveau contact avant de renvoyer 1.',
          ],
          solution: AJOUTER,
        },
        {
          texte: `Deuxième fonction : \`lister\` affiche tous les contacts, numérotés à partir de 1 :

\`\`\`texte
1. Alice Martin : 0601020304
2. Bruno : 0611223344
\`\`\`

Si le carnet est vide, elle affiche \`Carnet vide.\`

\`lister\` ne modifie pas le carnet. On lui passe quand même son adresse, pour ne pas copier toute la structure (ici 244 octets) ; le mot-clé \`const\` indique que la fonction s'en sert seulement pour lire.

\`\`\`c
void lister(const Carnet *carnet);
\`\`\``,
          exigences: 'Afficher `numéro. nom : téléphone` pour chaque contact, en numérotant à partir de 1, ou `Carnet vide.` si le carnet est vide.',
          codeDepart: C`${CARNET}

${AJOUTER}

void lister(const Carnet *carnet)
{

}

int main(void)
{
    Carnet carnet;

    carnet.nombre = 0;
    ajouter(&carnet, "Alice Martin", "0601020304");
    ajouter(&carnet, "Bruno", "0611223344");
    lister(&carnet);
    return 0;
}
`,
          verifier: banc(`void lister(const Carnet *carnet);\n${CARNET_TEST}`, [
            { code: C`Carnet c; c.nombre = 0; lister(&c);`, attendu: 'Carnet vide.', cas: 'lister(&c) avec un carnet vide' },
            {
              code: C`Carnet c; c.nombre = 0; ldc_contact(&c, "Alice Martin", "0601020304"); lister(&c);`,
              attendu: '1. Alice Martin : 0601020304',
              cas: 'lister(&c) avec un seul contact',
            },
            {
              code: C`Carnet c; ldc_carnet(&c); lister(&c);`,
              attendu: ['1. Alice Martin : 0601020304', '2. Bruno : 0611223344', '3. Chloé : 0700000000'],
              cas: 'lister(&c) avec trois contacts',
            },
          ]),
          indices: [
            'Une boucle `for (i = 0; i < carnet->nombre; i++)` affiche chaque contact ; le numéro affiché est `i + 1`.',
            'Le nom du contact `i` s’écrit `carnet->contacts[i].nom`. Traitez le carnet vide avant la boucle, avec `if (carnet->nombre == 0)`.',
          ],
          solution: LISTER,
        },
        {
          texte: `Troisième fonction : \`chercher\` renvoie l'indice du contact qui porte exactement le nom donné, ou -1 s'il n'y en a aucun.

Pour comparer deux chaînes, \`==\` ne convient pas : il comparerait deux adresses, et non les caractères. On utilise \`strcmp(a, b)\`, de \`<string.h>\`, qui renvoie 0 quand les deux chaînes sont identiques.

\`\`\`c
int chercher(const Carnet *carnet, const char *nom);
\`\`\``,
          exigences: 'Renvoyer l’indice du premier contact dont le nom est exactement `nom`, ou -1 s’il n’y en a aucun.',
          codeDepart: C`${CARNET}

${AJOUTER}

${LISTER}

int chercher(const Carnet *carnet, const char *nom)
{
    return -1;
}

int main(void)
{
    Carnet carnet;

    carnet.nombre = 0;
    ajouter(&carnet, "Alice Martin", "0601020304");
    ajouter(&carnet, "Bruno", "0611223344");
    printf("%d\n", chercher(&carnet, "Bruno"));
    return 0;
}
`,
          verifier: banc(`int chercher(const Carnet *carnet, const char *nom);\n${CARNET_TEST}`, [
            ...(
              [
                ['Alice Martin', '0'],
                ['Chloé', '2'],
                ['Bruno', '1'],
                ['Alice', '-1'],
                ['bruno', '-1'],
                ['Bruno Petit', '-1'],
              ] as [string, string][]
            ).map(([nom, attendu]) => ({
              code: C`Carnet c; ldc_carnet(&c); printf("%d\n", chercher(&c, "${nom}"));`,
              attendu,
              cas: `chercher(&c, "${nom}") dans le carnet Alice Martin, Bruno, Chloé`,
            })),
            { code: C`Carnet c; c.nombre = 0; printf("%d\n", chercher(&c, "Alice"));`, attendu: '-1', cas: 'chercher(&c, "Alice") dans un carnet vide' },
          ]),
          indices: [
            'Parcourez les contacts ; si `strcmp(carnet->contacts[i].nom, nom) == 0`, renvoyez `i`.',
            'Après la boucle, renvoyez -1 : aucun contact ne porte ce nom.',
          ],
          solution: CHERCHER_CONTACT,
        },
        {
          texte: `Il reste le menu. Le code ci-dessous contient vos trois fonctions et deux fonctions de lecture :

- \`lire_ligne\` lit une ligne entière avec \`fgets\`, espaces compris, puis retire le \`'\\n'\` final ;
- \`lire_entier\` lit une ligne et la convertit en entier avec \`atoi\`, de \`<stdlib.h>\`.

Pourquoi ne pas lire le choix avec \`scanf\` ? \`scanf("%d", …)\` laisse le retour à la ligne de la saisie en attente, et le \`fgets\` suivant le lirait comme une ligne vide. En lisant toujours des lignes entières, on évite ce problème.

Complétez les cas 1 et 3 du \`switch\` :

- **1** : après le nom, demandez \`Téléphone : \`, ajoutez le contact, puis affichez \`Contact ajouté.\` ou \`Carnet plein.\` ;
- **3** : après le nom, affichez le contact au format \`nom : téléphone\` (par exemple \`Alice Martin : 0601020304\`) s'il existe, ou \`Aucun contact à ce nom.\` sinon.

Essayez ensuite votre carnet : ajoutez quelques contacts (dont un nom avec une espace), listez-les, cherchez-en un, puis quittez avec 0.`,
          exigences: 'Le choix 1 ajoute un contact et affiche `Contact ajouté.` ou `Carnet plein.` ; le choix 3 affiche `nom : téléphone` ou `Aucun contact à ce nom.`',
          codeDepart: C`${CARNET_COMPLET}

int main(void)
{
    Carnet carnet;
    int choix;
    char nom[32];

    carnet.nombre = 0;
    choix = -1;
    while (choix != 0)
    {
        printf("1. Ajouter  2. Lister  3. Chercher  0. Quitter\n");
        printf("Votre choix : ");
        choix = lire_entier();
        switch (choix)
        {
        case 1:
            printf("Nom : ");
            lire_ligne(nom, sizeof(nom));
            /* À compléter : demander le téléphone, ajouter, afficher le résultat. */
            break;
        case 2:
            lister(&carnet);
            break;
        case 3:
            printf("Nom : ");
            lire_ligne(nom, sizeof(nom));
            /* À compléter : chercher le contact, afficher le résultat. */
            break;
        case 0:
            printf("Au revoir.\n");
            break;
        default:
            printf("Choix inconnu.\n");
        }
    }
    return 0;
}
`,
          verifier: toutes(
            compile(),
            essais([
              {
                entrees: ['1', 'Alice Martin', '0601020304', '1', 'Bruno', '0611223344', '2', '3', 'Bruno', '3', 'Alice Martin', '0'],
                lignes: [
                  'Contact ajouté.',
                  'Contact ajouté.',
                  '1. Alice Martin : 0601020304',
                  '2. Bruno : 0611223344',
                  'Bruno : 0611223344',
                  'Alice Martin : 0601020304',
                  'Au revoir.',
                ],
                absentes: ['Aucun contact à ce nom.', 'Carnet plein.'],
              },
              { entrees: ['3', 'Alice', '0'], lignes: ['Aucun contact à ce nom.', 'Au revoir.'] },
              {
                entrees: ['1', 'Alice Martin', '0601020304', '3', 'Alice', '0'],
                lignes: ['Contact ajouté.', 'Aucun contact à ce nom.', 'Au revoir.'],
              },
              {
                entrees: ['1', 'A', '01', '1', 'B', '02', '1', 'C', '03', '1', 'D', '04', '1', 'E', '05', '1', 'F', '06', '0'],
                lignes: ['Contact ajouté.', 'Contact ajouté.', 'Contact ajouté.', 'Contact ajouté.', 'Contact ajouté.', 'Carnet plein.', 'Au revoir.'],
              },
            ]),
          ),
          indices: [
            'Déclarez `char telephone[16];` et `int i;` au début de `main`.',
            'Cas 1 : lisez le téléphone comme le nom, avec `lire_ligne(telephone, sizeof(telephone));`. `ajouter` renvoie 1 si le contact a été ajouté, 0 si le carnet est plein : testez sa valeur avec un `if`.',
            'Cas 3 : `i = chercher(&carnet, nom);`. Si `i` vaut -1, le contact n’existe pas ; sinon, ses champs sont `carnet.contacts[i].nom` et `carnet.contacts[i].telephone`.',
          ],
          solution: C`${CARNET_COMPLET}

int main(void)
{
    Carnet carnet;
    int choix;
    char nom[32];
    char telephone[16];
    int i;

    carnet.nombre = 0;
    choix = -1;
    while (choix != 0)
    {
        printf("1. Ajouter  2. Lister  3. Chercher  0. Quitter\n");
        printf("Votre choix : ");
        choix = lire_entier();
        switch (choix)
        {
        case 1:
            printf("Nom : ");
            lire_ligne(nom, sizeof(nom));
            printf("Téléphone : ");
            lire_ligne(telephone, sizeof(telephone));
            if (ajouter(&carnet, nom, telephone))
                printf("Contact ajouté.\n");
            else
                printf("Carnet plein.\n");
            break;
        case 2:
            lister(&carnet);
            break;
        case 3:
            printf("Nom : ");
            lire_ligne(nom, sizeof(nom));
            i = chercher(&carnet, nom);
            if (i == -1)
                printf("Aucun contact à ce nom.\n");
            else
                printf("%s : %s\n", carnet.contacts[i].nom, carnet.contacts[i].telephone);
            break;
        case 0:
            printf("Au revoir.\n");
            break;
        default:
            printf("Choix inconnu.\n");
        }
    }
    return 0;
}`,
          puzzle: false,
        },
        {
          texte: `Bravo ! Votre carnet fonctionne : un tableau de structures, des fonctions qui reçoivent l'adresse du carnet, et une boucle de menu qui lit des lignes entières.

Ce chapitre vous a appris à :

- définir une structure et accéder à ses champs avec \`.\` ;
- nommer un type avec \`typedef\` ;
- ranger des structures dans un tableau ;
- passer une structure par adresse, et lire ses champs avec \`->\` ;
- décrire une liste de valeurs possibles avec \`enum\`.

Une limite demeure : le carnet ne peut pas dépasser \`MAX_CONTACTS\` contacts, fixé avant la compilation. Au chapitre suivant, la mémoire dynamique vous permettra de réserver la place nécessaire pendant l'exécution, et de faire grandir vos données à la demande.`,
        },
      ],
    },
  ],
};

export const chapitresConstruire0506: Chapitre[] = [chapitrePointeurs, chapitreStructures];

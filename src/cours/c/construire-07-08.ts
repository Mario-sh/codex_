import type { Chapitre, ContexteVerification, Verificateur } from '../types';
import {
  codeUtilise,
  decrireDifference,
  echec,
  lignes,
  moulinette,
  normaliser,
  premiereErreurCompilation,
  reussi,
  sansErreur,
  toutes,
} from '../verifs';

/** Comprendre et construire : chapitres 7 et 8 (mémoire dynamique ; projet final). */

/** Code C écrit tel quel : `\n` reste une séquence d'échappement du C. */
const C = String.raw;

// ——— Suivi des blocs réservés ———

/**
 * Placé devant le code de l'élève : malloc, calloc, realloc, free et strdup passent par
 * des fonctions qui tiennent la liste des blocs réservés. Les tests peuvent ainsi vérifier
 * la taille d'un bloc, ce qui reste réservé, ou provoquer un échec de malloc (ldc_refus_au).
 */
const SUIVI_DEBUT = C`#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define LDC_MAX 4096
static void *ldc_adresses[LDC_MAX];
static size_t ldc_tailles[LDC_MAX];
static int ldc_blocs;
static int ldc_reservations;
static int ldc_invalides;
static size_t ldc_plus_grand;
static int ldc_refus_au;

static int ldc_chercher(const void *p)
{
    for (int i = 0; i < ldc_blocs; i++) {
        if (ldc_adresses[i] == p) {
            return i;
        }
    }
    return -1;
}

static int ldc_refuser(void)
{
    if (ldc_refus_au > 0) {
        ldc_refus_au--;
        return ldc_refus_au == 0;
    }
    return 0;
}

static void *ldc_malloc(size_t n)
{
    void *p;

    if (ldc_refuser()) {
        return NULL;
    }
    p = malloc(n);
    if (n > ldc_plus_grand) {
        ldc_plus_grand = n;
    }
    if (p != NULL && ldc_blocs < LDC_MAX) {
        ldc_adresses[ldc_blocs] = p;
        ldc_tailles[ldc_blocs] = n;
        ldc_blocs++;
        ldc_reservations++;
    }
    return p;
}

static void *ldc_calloc(size_t n, size_t t)
{
    void *p = ldc_malloc(n * t);

    if (p != NULL) {
        memset(p, 0, n * t);
    }
    return p;
}

static void ldc_free(void *p)
{
    int i;

    if (p == NULL) {
        return;
    }
    i = ldc_chercher(p);
    if (i < 0) {
        ldc_invalides++;
        return;
    }
    /* Le bloc rendu est brouillé : le relire ensuite donne des valeurs absurdes, comme une adresse hors de la mémoire. */
    memset(p, 0xDD, ldc_tailles[i]);
    free(p);
    ldc_blocs--;
    ldc_adresses[i] = ldc_adresses[ldc_blocs];
    ldc_tailles[i] = ldc_tailles[ldc_blocs];
}

static void *ldc_realloc(void *p, size_t n)
{
    int i;
    void *q;

    if (p == NULL) {
        return ldc_malloc(n);
    }
    i = ldc_chercher(p);
    if (i < 0) {
        ldc_invalides++;
        return NULL;
    }
    if (ldc_refuser()) {
        return NULL;
    }
    q = realloc(p, n);
    if (q != NULL) {
        ldc_adresses[i] = q;
        ldc_tailles[i] = n;
        if (n > ldc_plus_grand) {
            ldc_plus_grand = n;
        }
    }
    return q;
}

static char *ldc_strdup(const char *s)
{
    size_t n = strlen(s) + 1;
    char *p = ldc_malloc(n);

    if (p != NULL) {
        memcpy(p, s, n);
    }
    return p;
}

static void ldc_decrire_bloc(const void *p)
{
    int i = ldc_chercher(p);

    if (i < 0) {
        printf("aucun bloc réservé avec malloc à cette adresse\n");
    } else {
        printf("bloc de %ld octet(s)\n", (long)ldc_tailles[i]);
    }
}
`;

/** Bilan affiché à la fin d'un programme complet : blocs restants, free invalides, réservations, plus gros bloc. */
const BILAN = C`
static void ldc_bilan(void)
{
    printf("\n@@LDC@@ %d %d %d %ld\n", ldc_blocs, ldc_invalides, ldc_reservations, (long)ldc_plus_grand);
}

__attribute__((constructor)) static void ldc_inscrire_bilan(void)
{
    atexit(ldc_bilan);
}
`;

const SUIVI_FIN = C`
#define malloc(n) ldc_malloc(n)
#define calloc(n, t) ldc_calloc(n, t)
#define realloc(p, n) ldc_realloc(p, n)
#define free(p) ldc_free(p)
#define strdup(s) ldc_strdup(s)
#line 1 "main.c"
`;

const SUIVI = SUIVI_DEBUT + SUIVI_FIN;
const SUIVI_PROGRAMME = SUIVI_DEBUT + BILAN + SUIVI_FIN;

// ——— Tests de fonctions (moulinette avec suivi des blocs) ———

interface CasTest {
  /** Instructions C qui appellent les fonctions de l'élève et affichent une ou plusieurs lignes. */
  code: string;
  attendu: string | string[];
  /** Description du cas, reprise dans le message d'échec. */
  cas: string;
}

/** Chaque cas dans son propre bloc ; les lignes affichées sont comparées une à une. */
function verifierFonctions(entete: string, liste: CasTest[]): Verificateur {
  const blocs = liste.map((x) => `    {\n${x.code.split('\n').map((l) => `        ${l}`).join('\n')}\n    }`).join('\n');
  const attendu: string[] = [];
  const cas: string[] = [];
  for (const x of liste) {
    const a = typeof x.attendu === 'string' ? [x.attendu] : x.attendu;
    a.forEach((l, i) => {
      attendu.push(l);
      cas.push(a.length > 1 ? `${x.cas} (ligne ${i + 1} sur ${a.length})` : x.cas);
    });
  }
  const v = moulinette({ tests: `${entete}\nint main(void)\n{\n${blocs}\n    return 0;\n}\n`, attendu, cas });
  return (ctx) => v({ ...ctx, code: SUIVI + ctx.code });
}

// ——— Essais de programmes complets ———

interface Bilan {
  restants: number;
  invalides: number;
  reservations: number;
  plusGrand: number;
}

interface EssaiProgramme {
  entrees: string[];
  /** Sortie exacte attendue, saisies recopiées comme dans la console. */
  attendu: string;
  /** Contrôle supplémentaire sur les blocs réservés : renvoie un message en cas d'échec. */
  controle?: (b: Bilan) => string | null;
}

const g = (t: string) => `« ${t} »`;

function quand(entrees: string[]): string {
  return entrees.length ? ` quand on saisit ${entrees.map(g).join(' puis ')}` : '';
}

/**
 * Comme decrireDifference, avec deux précisions : quand l'affichage s'arrête trop tôt, on cite
 * la première ligne non vide qui manque ; pour le jeu de la vie, on dit dans quelle génération
 * se trouve la ligne différente.
 */
function decrire(sortie: string, attendu: string): string {
  const a = lignes(attendu);
  const o = lignes(sortie);
  if (o.length > 0 && o.length < a.length && o.every((x, i) => x === a[i])) {
    const suite = a.slice(o.length).find((x) => x.trim() !== '');
    if (suite) return `l’affichage s’arrête trop tôt : on attend encore ${g(suite)}.`;
  }
  const i = a.findIndex((x, k) => x !== o[k]);
  const titre = a
    .slice(0, i + 1)
    .reverse()
    .find((x) => /^Génération \d+ :$/.test(x));
  // Le message suit « Test … : » : il commence donc par une minuscule.
  const difference = decrireDifference(sortie, attendu);
  return difference.charAt(0).toLowerCase() + difference.slice(1) + (titre && i !== -1 ? ` Cette ligne fait partie de ${g(titre)}.` : '');
}

/**
 * Relance le programme avec des saisies prévues, compare la sortie, puis vérifie
 * qu'à la fin tous les blocs réservés ont été libérés, une seule fois chacun.
 */
function verifierProgramme(liste: EssaiProgramme[]): Verificateur {
  return async (ctx: ContexteVerification) => {
    for (const e of liste) {
      const r = await ctx.executer(SUIVI_PROGRAMME + ctx.code, e.entrees);
      const q = quand(e.entrees);
      if (r.tropLong) return echec(`Votre programme ne s'arrête pas${q}. Y aurait-il une boucle infinie ?`);
      if (r.saisiesEpuisees) {
        return echec(`Votre programme demande trop de saisies${q} : il ne devrait en demander que ${e.entrees.length}.`);
      }
      if (r.issue.statut === 'erreur-compilation') {
        return echec(`Votre programme ne compile pas : ${g(premiereErreurCompilation(r.erreur))}`);
      }
      if (r.issue.statut === 'erreur') {
        return echec(`Votre programme s'arrête sur une erreur${q}${r.issue.message ? ` : ${g(r.issue.message)}` : '.'}`);
      }
      const i = r.sortie.lastIndexOf('\n@@LDC@@');
      const sortie = i === -1 ? r.sortie : r.sortie.slice(0, i);
      if (normaliser(sortie) !== normaliser(e.attendu)) return echec(`Test${q} : ${decrire(sortie, e.attendu)}`);
      if (i === -1) continue;
      const [restants, invalides, reservations, plusGrand] = r.sortie
        .slice(i + 9)
        .trim()
        .split(/\s+/)
        .map(Number);
      if (invalides > 0) {
        return echec(
          `Test${q} : \`free\` a reçu une adresse qui n'est pas celle d'un bloc réservé (bloc déjà libéré, ou adresse qui ne vient pas de \`malloc\`).`,
        );
      }
      const message = e.controle?.({ restants, invalides, reservations, plusGrand });
      if (message) return echec(`Test${q} : ${message}`);
      if (restants > 0) {
        const s = restants > 1 ? 's' : '';
        return echec(
          `Test${q} : à la fin du programme, ${restants} bloc${s} réservé${s} avec \`malloc\` ${restants > 1 ? "n'ont" : "n'a"} pas été libéré${s}. Chaque bloc doit être rendu avec \`free\`.`,
        );
      }
    }
    return reussi;
  };
}

// ——— Le jeu de la vie : grilles de référence ———

const LIGNES = 8;
const COLONNES = 10;
type Motif = string[];

function voisins(m: Motif, l: number, c: number): number {
  let n = 0;
  for (let dl = -1; dl <= 1; dl++) {
    for (let dc = -1; dc <= 1; dc++) {
      if ((dl !== 0 || dc !== 0) && m[l + dl]?.[c + dc] === '#') n++;
    }
  }
  return n;
}

function vieSuivante(m: Motif): Motif {
  return m.map((ligne, l) =>
    [...ligne].map((x, c) => (voisins(m, l, c) === 3 || (x === '#' && voisins(m, l, c) === 2) ? '#' : '.')).join(''),
  );
}

/** Tableau de chaînes C : {"..#...", "...#..", …} */
function motifC(m: Motif): string {
  return `{${m.map((l) => `"${l}"`).join(', ')}}`;
}

const VIDE: Motif = Array.from({ length: LIGNES }, () => '.'.repeat(COLONNES));
const PLEINE: Motif = Array.from({ length: LIGNES }, () => '#'.repeat(COLONNES));

const PLANEUR: Motif = [
  '..........',
  '..#.......',
  '...#......',
  '.###......',
  '..........',
  '..........',
  '..........',
  '..........',
];

const CLIGNOTANT: Motif = [
  '..........',
  '..........',
  '..........',
  '...###....',
  '..........',
  '..........',
  '..........',
  '..........',
];

const BLOC: Motif = [
  '..........',
  '..........',
  '..........',
  '....##....',
  '....##....',
  '..........',
  '..........',
  '..........',
];

const BORDS: Motif = [
  '#.........',
  '#.........',
  '#.........',
  '..........',
  '..........',
  '..........',
  '........##',
  '........##',
];

const MIXTE: Motif = [
  '#........#',
  '.#......#.',
  '..........',
  '....#.....',
  '...###....',
  '..........',
  '#.........',
  '##.......#',
];

const ISOLEE: Motif = [
  '..........',
  '..........',
  '....#.....',
  '..........',
  '..........',
  '..........',
  '..........',
  '..........',
];

/** Fonctions du programme de test pour les grilles (préfixe ldc_ pour ne pas gêner celles de l'élève). */
const GRILLES_TEST = C`static void ldc_charger(int g[LIGNES][COLONNES], const char *m[LIGNES])
{
    for (int l = 0; l < LIGNES; l++) {
        for (int c = 0; c < COLONNES; c++) {
            g[l][c] = m[l][c] == '#';
        }
    }
}

static void ldc_afficher(int g[LIGNES][COLONNES])
{
    for (int l = 0; l < LIGNES; l++) {
        for (int c = 0; c < COLONNES; c++) {
            printf("%c", g[l][c] == 1 ? '#' : g[l][c] == 0 ? '.' : '?');
        }
        printf("\n");
    }
}
`;

/** Le programme complet du jeu de la vie, génération par génération, tel qu'il doit s'afficher. */
function sortieVie(n: number): string {
  let m = PLANEUR;
  let texte = `Nombre de générations : ${n}\n`;
  for (let k = 0; k <= n; k++) {
    texte += `Génération ${k} :\n${m.join('\n')}\n\n`;
    m = vieSuivante(m);
  }
  return texte;
}

// ——— Codes de départ partagés ———

const TABLEAU = C`typedef struct {
    int *valeurs;
    int taille;
    int capacite;
} Tableau;

int initialiser(Tableau *t)
{
    t->valeurs = malloc(2 * sizeof(int));
    t->taille = 0;
    t->capacite = 2;
    return t->valeurs != NULL;
}

void liberer(Tableau *t)
{
    free(t->valeurs);
    t->valeurs = NULL;
    t->taille = 0;
    t->capacite = 0;
}
`;

const AJOUTER = C`int ajouter(Tableau *t, int valeur)
{
    if (t->taille == t->capacite) {
        int *nouveau = realloc(t->valeurs, 2 * t->capacite * sizeof(int));

        if (nouveau == NULL) {
            return 0;
        }
        t->valeurs = nouveau;
        t->capacite = 2 * t->capacite;
    }
    t->valeurs[t->taille] = valeur;
    t->taille++;
    return 1;
}`;

const COPIER_CHAINE = C`char *copier_chaine(const char *source)
{
    char *copie = malloc(strlen(source) + 1);

    if (copie == NULL) {
        return NULL;
    }
    strcpy(copie, source);
    return copie;
}`;

const MAILLON = C`typedef struct Maillon {
    int valeur;
    struct Maillon *suivant;
} Maillon;
`;

const AFFICHER_LISTE = C`void afficher_liste(const Maillon *tete)
{
    for (const Maillon *m = tete; m != NULL; m = m->suivant) {
        printf("%d -> ", m->valeur);
    }
    printf("NULL\n");
}`;

const AJOUTER_DEBUT = C`Maillon *ajouter_debut(Maillon *tete, int valeur)
{
    Maillon *nouveau = malloc(sizeof(Maillon));

    if (nouveau == NULL) {
        return tete;
    }
    nouveau->valeur = valeur;
    nouveau->suivant = tete;
    return nouveau;
}`;

const LONGUEUR = C`int longueur(const Maillon *tete)
{
    int n = 0;

    for (const Maillon *m = tete; m != NULL; m = m->suivant) {
        n++;
    }
    return n;
}`;

const AJOUTER_FIN = C`Maillon *ajouter_fin(Maillon *tete, int valeur)
{
    Maillon *nouveau = malloc(sizeof(Maillon));

    if (nouveau == NULL) {
        return tete;
    }
    nouveau->valeur = valeur;
    nouveau->suivant = NULL;
    if (tete == NULL) {
        return nouveau;
    }
    Maillon *m = tete;
    while (m->suivant != NULL) {
        m = m->suivant;
    }
    m->suivant = nouveau;
    return tete;
}`;

const RETIRER = C`Maillon *retirer(Maillon *tete, int valeur)
{
    Maillon *precedent = NULL;
    Maillon *m = tete;

    while (m != NULL && m->valeur != valeur) {
        precedent = m;
        m = m->suivant;
    }
    if (m == NULL) {
        return tete;
    }
    if (precedent == NULL) {
        tete = m->suivant;
    } else {
        precedent->suivant = m->suivant;
    }
    free(m);
    return tete;
}`;

/** Fonctions du programme de test pour les listes. */
const LISTES_TEST = C`static Maillon *ldc_liste(const int *valeurs, int n)
{
    Maillon *tete = NULL;

    for (int i = n - 1; i >= 0; i--) {
        Maillon *m = malloc(sizeof(Maillon));
        m->valeur = valeurs[i];
        m->suivant = tete;
        tete = m;
    }
    return tete;
}

static void ldc_afficher(const Maillon *m)
{
    int n = 0;

    while (m != NULL && n < 30) {
        printf("%d -> ", m->valeur);
        m = m->suivant;
        n++;
    }
    printf(m == NULL ? "NULL\n" : "...\n");
}

static void ldc_vider(Maillon *m)
{
    for (int n = 0; m != NULL && n < 1000; n++) {
        Maillon *s = m->suivant;
        free(m);
        m = s;
    }
}
`;

const TACHE = C`typedef struct Tache {
    char *texte;
    int faite;
    struct Tache *suivante;
} Tache;
`;

const NOUVELLE_TACHE = C`Tache *nouvelle_tache(const char *texte)
{
    Tache *t = malloc(sizeof(Tache));

    if (t == NULL) {
        return NULL;
    }
    t->texte = copier_chaine(texte);
    if (t->texte == NULL) {
        free(t);
        return NULL;
    }
    t->faite = 0;
    t->suivante = NULL;
    return t;
}`;

const AJOUTER_TACHE = C`Tache *ajouter_tache(Tache *liste, const char *texte)
{
    Tache *nouvelle = nouvelle_tache(texte);

    if (nouvelle == NULL) {
        return liste;
    }
    if (liste == NULL) {
        return nouvelle;
    }
    Tache *t = liste;
    while (t->suivante != NULL) {
        t = t->suivante;
    }
    t->suivante = nouvelle;
    return liste;
}`;

const AFFICHER_TACHES = C`void afficher_taches(const Tache *liste)
{
    int numero = 1;

    if (liste == NULL) {
        printf("Aucune tâche.\n");
    }
    for (const Tache *t = liste; t != NULL; t = t->suivante) {
        printf("%d. [%c] %s\n", numero, t->faite ? 'x' : ' ', t->texte);
        numero++;
    }
}`;

const MARQUER_FAITE = C`int marquer_faite(Tache *liste, int numero)
{
    int i = 1;

    for (Tache *t = liste; t != NULL; t = t->suivante) {
        if (i == numero) {
            t->faite = 1;
            return 1;
        }
        i++;
    }
    return 0;
}`;

const SUPPRIMER_TACHE = C`Tache *supprimer_tache(Tache *liste, int numero)
{
    Tache *precedente = NULL;
    Tache *t = liste;

    for (int i = 1; t != NULL && i < numero; i++) {
        precedente = t;
        t = t->suivante;
    }
    if (t == NULL || numero < 1) {
        return liste;
    }
    if (precedente == NULL) {
        liste = t->suivante;
    } else {
        precedente->suivante = t->suivante;
    }
    free(t->texte);
    free(t);
    return liste;
}`;

const LIBERER_TACHES = C`void liberer_taches(Tache *liste)
{
    Tache *t = liste;

    while (t != NULL) {
        Tache *suivante = t->suivante;
        free(t->texte);
        free(t);
        t = suivante;
    }
}`;

const NOMBRE_TACHES = C`int nombre_taches(const Tache *liste)
{
    int n = 0;

    for (const Tache *t = liste; t != NULL; t = t->suivante) {
        n++;
    }
    return n;
}`;

const LECTURE = C`/* Lit une ligne entière et retire le retour à la ligne final. */
void lire_ligne(char *tampon, int taille)
{
    if (fgets(tampon, taille, stdin) == NULL) {
        tampon[0] = '\0';
        return;
    }
    tampon[strcspn(tampon, "\n")] = '\0';
}

/* Lit une ligne et la convertit en nombre entier. */
int lire_entier(void)
{
    char tampon[32];

    lire_ligne(tampon, sizeof tampon);
    return atoi(tampon);
}`;

/** Fonctions du programme de test pour les tâches. */
const TACHES_TEST = C`static Tache *ldc_taches(const char **textes, int n)
{
    Tache *tete = NULL;

    for (int i = n - 1; i >= 0; i--) {
        Tache *t = malloc(sizeof(Tache));
        t->texte = strdup(textes[i]);
        t->faite = 0;
        t->suivante = tete;
        tete = t;
    }
    return tete;
}

static void ldc_resumer(const Tache *t)
{
    int n = 0;

    if (t == NULL) {
        printf("(liste vide)");
    }
    while (t != NULL && n < 30) {
        printf("[%s%s] ", t->texte, t->faite ? " : faite" : "");
        t = t->suivante;
        n++;
    }
    printf("\n");
}

static void ldc_vider(Tache *t)
{
    for (int n = 0; t != NULL && n < 1000; n++) {
        Tache *s = t->suivante;
        free(t->texte);
        free(t);
        t = s;
    }
}
`;

const MENU = C`int main(void)
{
    Tache *liste = NULL;
    char tampon[100];
    int choix;
    int numero;

    printf("1 Ajouter  2 Afficher  3 Marquer faite  4 Supprimer  0 Quitter\n");
    do {
        printf("Choix : ");
        choix = lire_entier();
        switch (choix) {
        case 1:
            printf("Tâche : ");
            lire_ligne(tampon, sizeof tampon);
            liste = ajouter_tache(liste, tampon);
            break;
        case 2:
            afficher_taches(liste);
            break;
        case 3:
            printf("Numéro : ");
            numero = lire_entier();
            if (!marquer_faite(liste, numero)) {
                printf("Numéro inconnu.\n");
            }
            break;
        case 4:
            printf("Numéro : ");
            numero = lire_entier();
            if (numero < 1 || numero > nombre_taches(liste)) {
                printf("Numéro inconnu.\n");
            } else {
                liste = supprimer_tache(liste, numero);
            }
            break;
        case 0:
            printf("Au revoir.\n");
            break;
        default:
            printf("Choix inconnu.\n");
        }
    } while (choix != 0);

    liberer_taches(liste);
    return 0;
}`;

const AFFICHER_GRILLE = C`void afficher_grille(int grille[LIGNES][COLONNES])
{
    for (int l = 0; l < LIGNES; l++) {
        for (int c = 0; c < COLONNES; c++) {
            if (grille[l][c] == 1) {
                printf("#");
            } else {
                printf(".");
            }
        }
        printf("\n");
    }
}`;

const PLANEUR_C = C`const char *PLANEUR[LIGNES] = {
    "..........",
    "..#.......",
    "...#......",
    ".###......",
    "..........",
    "..........",
    "..........",
    "..........",
};
`;

const CHARGER_MOTIF = C`void charger_motif(int grille[LIGNES][COLONNES], const char *motif[LIGNES])
{
    for (int l = 0; l < LIGNES; l++) {
        for (int c = 0; c < COLONNES; c++) {
            if (motif[l][c] == '#') {
                grille[l][c] = 1;
            } else {
                grille[l][c] = 0;
            }
        }
    }
}`;

const COMPTER_VOISINS = C`int compter_voisins(int grille[LIGNES][COLONNES], int l, int c)
{
    int n = 0;

    for (int dl = -1; dl <= 1; dl++) {
        for (int dc = -1; dc <= 1; dc++) {
            int vl = l + dl;
            int vc = c + dc;
            if ((dl != 0 || dc != 0) && vl >= 0 && vl < LIGNES && vc >= 0 && vc < COLONNES) {
                n += grille[vl][vc];
            }
        }
    }
    return n;
}`;

const GENERATION_SUIVANTE = C`void generation_suivante(int actuelle[LIGNES][COLONNES], int suivante[LIGNES][COLONNES])
{
    for (int l = 0; l < LIGNES; l++) {
        for (int c = 0; c < COLONNES; c++) {
            int n = compter_voisins(actuelle, l, c);
            if (actuelle[l][c] == 1) {
                suivante[l][c] = (n == 2 || n == 3);
            } else {
                suivante[l][c] = (n == 3);
            }
        }
    }
}`;

const COPIER_GRILLE = C`void copier_grille(int source[LIGNES][COLONNES], int destination[LIGNES][COLONNES])
{
    for (int l = 0; l < LIGNES; l++) {
        for (int c = 0; c < COLONNES; c++) {
            destination[l][c] = source[l][c];
        }
    }
}

void afficher_generation(int numero, int grille[LIGNES][COLONNES])
{
    printf("Génération %d :\n", numero);
    afficher_grille(grille);
    printf("\n");
}`;

const ENTETE_VIE = C`#include <stdio.h>

#define LIGNES 8
#define COLONNES 10
`;

// ——— Cas de test des grilles ———

/** Charge un motif dans une grille de test, appelle generation_suivante et affiche le résultat. */
function casGeneration(nom: string, m: Motif): CasTest {
  return {
    code: C`const char *m[LIGNES] = ` + motifC(m) + C`;
int a[LIGNES][COLONNES];
int s[LIGNES][COLONNES];
ldc_charger(a, m);
for (int l = 0; l < LIGNES; l++) {
    for (int c = 0; c < COLONNES; c++) {
        s[l][c] = 1;
    }
}
generation_suivante(a, s);
ldc_afficher(s);`,
    attendu: vieSuivante(m),
    cas: `generation_suivante sur ${nom}, avec une grille suivante remplie de 1 avant l’appel`,
  };
}

function casVoisins(nom: string, m: Motif, positions: [number, number][]): CasTest[] {
  return positions.map(([l, c]) => ({
    code: C`const char *m[LIGNES] = ` + motifC(m) + C`;
int g[LIGNES][COLONNES];
ldc_charger(g, m);
printf("%d\n", compter_voisins(g, ` + `${l}, ${c}));`,
    attendu: String(voisins(m, l, c)),
    cas: `compter_voisins(grille, ${l}, ${c}) sur ${nom}`,
  }));
}

// ——— Chapitre 7 : la mémoire dynamique ———

const memoireDynamique: Chapitre = {
  titre: 'La mémoire dynamique',
  pages: [
    {
      id: 'c-malloc',
      titre: 'Réserver de la mémoire : malloc et free',
      outil: 'editeur',
      etapes: [
        {
          texte: `Jusqu'ici, la taille de chaque variable était fixée au moment où vous écriviez le programme. Un tableau déclaré \`int notes[100];\` a toujours 100 cases : trop peu s'il faut ranger 150 notes, beaucoup trop s'il n'y en a que 3.

Il y a une seconde limite. Les variables locales d'une fonction sont rangées dans une zone de la mémoire appelée la **pile**. Chaque appel de fonction y reçoit sa place, et cette place est rendue dès que la fonction se termine :

\`\`\`c
int *creer(void)
{
    int t[3] = {1, 2, 3};

    return t;    /* t disparaît dès que creer se termine */
}
\`\`\`

L'adresse renvoyée désigne une zone qui n'appartient plus à personne. Le prochain appel de fonction s'y installera et écrasera les valeurs. Le compilateur le signale d'ailleurs par un avertissement (*address of stack memory associated with local variable 't' returned*).

\`\`\`texte
pendant l'appel de creer        après le retour dans main
┌───────────────────┐           ┌───────────────────┐
│ main  : p         │           │ main  : p ──► ?   │
├───────────────────┤           ├───────────────────┤
│ creer : t[3]      │           │ (zone rendue)     │
└───────────────────┘           └───────────────────┘
\`\`\`

Le C propose une autre zone de mémoire, qui règle ces deux problèmes : le **tas**. Le programme y demande un bloc de la taille de son choix, calculée pendant l'exécution. Ce bloc reste réservé jusqu'à ce que le programme le rende lui-même, quelle que soit la fonction qui l'a demandé.`,
        },
        {
          texte: `Vérifions ce point avant d'aller plus loin.`,
          qcm: {
            question: `La fonction \`creer\` ci-dessus renvoie l'adresse de son tableau local \`t\`. Que peut-on dire de cette adresse, une fois de retour dans \`main\` ?`,
            choix: [
              'Elle désigne toujours les valeurs 1, 2, 3, qui restent en place jusqu’à la fin du programme.',
              'Elle désigne une zone de la pile rendue à la fin de l’appel : la lire ou y écrire est une erreur.',
              '`return` a copié le tableau dans `main` : l’adresse désigne cette copie.',
            ],
            bonne: 1,
            explication:
              'Un tableau n’est jamais copié par `return` : seule son adresse est renvoyée. La zone correspondante a été rendue, et le prochain appel de fonction la réutilisera.',
          },
        },
        {
          texte: `Les fonctions du tas sont déclarées dans \`<stdlib.h>\`. \`malloc\` reçoit un nombre d'**octets** et renvoie l'adresse du premier octet du bloc réservé :

\`\`\`c
int *p = malloc(sizeof(int));    /* un bloc assez grand pour un int */

if (p == NULL) {                 /* plus de place : rien n'a été réservé */
    printf("Mémoire insuffisante\\n");
    return 1;
}
*p = 42;
free(p);                         /* le bloc est rendu */
\`\`\`

- \`sizeof(int)\` donne la taille d'un \`int\` en octets. L'écrire plutôt qu'un nombre rend le programme juste sur toutes les machines.
- \`malloc\` renvoie \`NULL\` s'il ne trouve pas assez de place. Vérifiez-le toujours avant de vous servir du bloc.
- \`free\` rend le bloc. Ensuite, \`p\` contient toujours l'ancienne adresse, mais le bloc ne vous appartient plus.

Pour un tableau de \`n\` cases, on demande \`n\` fois la taille d'une case. Le bloc s'utilise ensuite exactement comme un tableau :

\`\`\`c
int *t = malloc(n * sizeof(int));
t[0] = 5;    /* première case du bloc */
\`\`\`

Le programme ci-dessous lit \`n\`, puis range les carrés 0, 1, 4, 9… dans un tableau de \`n\` cases. Il manque la réservation et la libération. Remplacez \`carres = NULL;\` par un appel à \`malloc\` qui réserve \`n\` int, et libérez le tableau juste avant \`return 0;\`.`,
          exigences:
            '`carres` reçoit un bloc de `n` int réservé avec `malloc(n * sizeof(int))`, rendu avec `free` avant la fin du programme. Pour 5, le programme affiche `0 1 4 9 16`.',
          codeDepart: C`#include <stdio.h>
#include <stdlib.h>

int main(void)
{
    int n;
    int *carres;

    printf("Combien de cases ? ");
    scanf("%d", &n);

    /* Remplacez la ligne suivante : réservez n int sur le tas. */
    carres = NULL;

    if (carres == NULL) {
        printf("Mémoire insuffisante\n");
        return 1;
    }
    for (int i = 0; i < n; i++) {
        carres[i] = i * i;
    }
    for (int i = 0; i < n; i++) {
        printf("%d ", carres[i]);
    }
    printf("\n");

    /* Libérez le tableau ici. */
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            codeUtilise(/\bmalloc\s*\(/, 'Réservez le tableau avec `malloc`.'),
            verifierProgramme(
              [
                ['5', '0 1 4 9 16'],
                ['12', '0 1 4 9 16 25 36 49 64 81 100 121'],
                ['1', '0'],
              ].map(([n, carres]) => ({
                entrees: [n],
                attendu: `Combien de cases ? ${n}\n${carres}`,
                controle: (b: Bilan) =>
                  b.plusGrand < Number(n) * 4
                    ? `votre bloc ne fait que ${b.plusGrand} octet(s). Pour ${n} int, il en faut ${Number(n) * 4} : réservez \`n * sizeof(int)\` octets.`
                    : null,
              })),
            ),
          ),
          indices: [
            '`malloc` attend un nombre d’octets : le nombre de cases multiplié par la taille d’une case.',
            'La réservation s’écrit `carres = malloc(n * sizeof(int));`. Pour la libération, passez à `free` l’adresse du bloc, juste avant `return 0;`.',
          ],
          solution: C`#include <stdio.h>
#include <stdlib.h>

int main(void)
{
    int n;
    int *carres;

    printf("Combien de cases ? ");
    scanf("%d", &n);

    carres = malloc(n * sizeof(int));

    if (carres == NULL) {
        printf("Mémoire insuffisante\n");
        return 1;
    }
    for (int i = 0; i < n; i++) {
        carres[i] = i * i;
    }
    for (int i = 0; i < n; i++) {
        printf("%d ", carres[i]);
    }
    printf("\n");

    free(carres);
    return 0;
}`,
          puzzle: false,
        },
        {
          texte: `Une erreur fréquente consiste à oublier que \`malloc\` compte en octets.`,
          qcm: {
            question:
              'Sur la machine qui exécute vos programmes, un `int` occupe 4 octets. Combien de `int` peut-on ranger dans le bloc renvoyé par `malloc(10)` ?',
            choix: ['10', '2', '40'],
            bonne: 1,
            explication:
              '10 octets contiennent deux `int` complets (8 octets) ; les 2 octets restants ne suffisent pas pour un troisième. Pour 10 `int`, il faut écrire `malloc(10 * sizeof(int))`, soit 40 octets.',
          },
        },
        {
          texte: `Le tas règle aussi le second problème : un bloc réservé dans une fonction reste valable après la fin de cette fonction. Une fonction peut donc fabriquer un tableau et renvoyer son adresse :

\`\`\`c
int *t = creer_tableau(5, 8);    /* t pointe sur 8 8 8 8 8, sur le tas */
/* ... */
free(t);                         /* c'est l'appelant qui libère */
\`\`\`

Celui qui reçoit le bloc devient responsable de sa libération : ici, c'est \`main\` qui appelle \`free\`, une fois qu'il n'a plus besoin du tableau.

Écrivez la fonction \`creer_tableau(n, valeur)\` : elle réserve un tableau de \`n\` int sur le tas, met \`valeur\` dans chaque case et renvoie l'adresse du bloc. Si \`malloc\` échoue, elle renvoie \`NULL\`.`,
          exigences:
            '`creer_tableau(n, valeur)` renvoie un bloc de `n` int réservé avec `malloc`, dont toutes les cases valent `valeur`, ou `NULL` si la réservation échoue. Elle ne libère pas le bloc.',
          codeDepart: C`#include <stdio.h>
#include <stdlib.h>

int *creer_tableau(int n, int valeur)
{
    /* À compléter */
    return NULL;
}

int main(void)
{
    int *t = creer_tableau(5, 8);

    if (t == NULL) {
        printf("Échec de la réservation\n");
        return 1;
    }
    for (int i = 0; i < 5; i++) {
        printf("%d ", t[i]);
    }
    printf("\n");
    free(t);
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            verifierFonctions(
              C`static void ldc_afficher(const int *t, int n)
{
    if (t == NULL) {
        printf("NULL\n");
        return;
    }
    for (int i = 0; i < n; i++) {
        printf(i == 0 ? "%d" : " %d", t[i]);
    }
    printf("\n");
}
`,
              [
                { code: C`int *t = creer_tableau(4, 7);
ldc_decrire_bloc(t);
ldc_afficher(t, 4);
free(t);`, attendu: ['bloc de 16 octet(s)', '7 7 7 7'], cas: 'creer_tableau(4, 7)' },
                { code: C`int *t = creer_tableau(1, -3);
ldc_decrire_bloc(t);
ldc_afficher(t, 1);
free(t);`, attendu: ['bloc de 4 octet(s)', '-3'], cas: 'creer_tableau(1, -3)' },
                { code: C`int *t = creer_tableau(6, 0);
ldc_decrire_bloc(t);
ldc_afficher(t, 6);
free(t);`, attendu: ['bloc de 24 octet(s)', '0 0 0 0 0 0'], cas: 'creer_tableau(6, 0)' },
                { code: C`ldc_refus_au = 1;
int *t = creer_tableau(3, 1);
printf(t == NULL ? "NULL\n" : "adresse non nulle\n");
ldc_refus_au = 0;`, attendu: 'NULL', cas: 'creer_tableau(3, 1) quand malloc renvoie NULL' },
              ],
            ),
          ),
          indices: [
            'Commencez comme à l’étape précédente : `int *t = malloc(n * sizeof(int));`, puis vérifiez que `t` ne vaut pas `NULL`.',
            'Remplissez ensuite chaque case avec `valeur`, dans une boucle `for`, puis renvoyez `t`, sans appeler `free` : c’est l’appelant qui libérera le bloc.',
          ],
          solution: C`int *creer_tableau(int n, int valeur)
{
    int *t = malloc(n * sizeof(int));

    if (t == NULL) {
        return NULL;
    }
    for (int i = 0; i < n; i++) {
        t[i] = valeur;
    }
    return t;
}`,
        },
      ],
    },
    {
      id: 'c-realloc',
      titre: 'Un tableau qui s’agrandit : realloc',
      outil: 'editeur',
      etapes: [
        {
          texte: `Avec \`malloc\`, la taille d'un tableau peut être choisie pendant l'exécution. Il faut cependant la connaître au moment de la réservation. Comment ranger des nombres saisis un par un, sans savoir combien il y en aura ?

La fonction \`realloc\` change la taille d'un bloc déjà réservé :

\`\`\`c
int *nouveau = realloc(ancien, nouvelle_taille_en_octets);
\`\`\`

Le contenu du bloc est conservé. S'il n'y a pas de place libre juste après le bloc, \`realloc\` en réserve un autre ailleurs, y recopie le contenu et libère l'ancien. L'adresse peut donc changer : seule celle que renvoie \`realloc\` est valable ensuite.

Recopier tout le tableau à chaque ajout serait coûteux. On réserve donc plus de cases que nécessaire, et l'on distingue deux nombres :

- la **taille** : le nombre de cases utilisées ;
- la **capacité** : le nombre de cases réservées.

Quand le tableau est plein (la taille est égale à la capacité), on **double** la capacité. Les recopies deviennent rares : pour passer de 2 cases à plus de 1000, il suffit de 9 agrandissements.

\`\`\`texte
capacité 2   [5][8]                      taille 2 : plein, on double
capacité 4   [5][8][3][ ]                taille 3
capacité 4   [5][8][3][9]                taille 4 : plein, on double
capacité 8   [5][8][3][9][1][ ][ ][ ]    taille 5
\`\`\`

Les trois informations voyagent ensemble dans une structure :

\`\`\`c
typedef struct {
    int *valeurs;    /* bloc réservé sur le tas */
    int taille;      /* cases utilisées */
    int capacite;    /* cases réservées */
} Tableau;
\`\`\``,
        },
        {
          texte: `Voici comment appeler \`realloc\` sans rien perdre si la réservation échoue :

\`\`\`c
int *nouveau = realloc(t->valeurs, 2 * t->capacite * sizeof(int));

if (nouveau == NULL) {
    return 0;            /* échec : t->valeurs est toujours valable */
}
t->valeurs = nouveau;
t->capacite = 2 * t->capacite;
\`\`\`

Le programme contient déjà \`initialiser\`, qui réserve 2 cases, et \`liberer\`. Écrivez \`ajouter(t, valeur)\` :

1. si le tableau est plein, doublez sa capacité avec \`realloc\` (renvoyez 0 si c'est impossible) ;
2. rangez \`valeur\` dans la première case libre, \`t->valeurs[t->taille]\`, et augmentez la taille de 1 ;
3. renvoyez 1.`,
          exigences:
            '`ajouter(t, valeur)` range `valeur` après les autres et renvoie 1. Quand le tableau est plein, sa capacité double grâce à `realloc` ; si `realloc` échoue, la fonction renvoie 0 et le tableau reste intact.',
          codeDepart: C`#include <stdio.h>
#include <stdlib.h>

${TABLEAU}
int ajouter(Tableau *t, int valeur)
{
    /* À compléter */
    return 0;
}

int main(void)
{
    Tableau nombres;

    if (!initialiser(&nombres)) {
        return 1;
    }
    for (int i = 1; i <= 5; i++) {
        ajouter(&nombres, i * 10);
        printf("taille %d, capacité %d\n", nombres.taille, nombres.capacite);
    }
    liberer(&nombres);
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            verifierFonctions(
              C`static void ldc_contenu(const Tableau *t)
{
    for (int i = 0; i < t->taille; i++) {
        printf(i == 0 ? "%d" : " %d", t->valeurs[i]);
    }
    printf("\n");
}
`,
              [
                {
                  code: C`Tableau t;
int valeurs[5] = {5, 8, 3, 9, 1};
initialiser(&t);
for (int i = 0; i < 5; i++) {
    int r = ajouter(&t, valeurs[i]);
    printf("renvoie %d, taille %d, capacité %d\n", r, t.taille, t.capacite);
}
ldc_contenu(&t);
ldc_decrire_bloc(t.valeurs);
liberer(&t);`,
                  attendu: [
                    'renvoie 1, taille 1, capacité 2',
                    'renvoie 1, taille 2, capacité 2',
                    'renvoie 1, taille 3, capacité 4',
                    'renvoie 1, taille 4, capacité 4',
                    'renvoie 1, taille 5, capacité 8',
                    '5 8 3 9 1',
                    'bloc de 32 octet(s)',
                  ],
                  cas: 'ajout de 5, 8, 3, 9 et 1 dans un tableau vide de capacité 2',
                },
                {
                  code: C`Tableau t;
int somme = 0;
initialiser(&t);
for (int i = 0; i < 100; i++) {
    ajouter(&t, i);
}
for (int i = 0; i < t.taille; i++) {
    somme += t.valeurs[i];
}
printf("taille %d, capacité %d, somme %d\n", t.taille, t.capacite, somme);
ldc_decrire_bloc(t.valeurs);
liberer(&t);`,
                  attendu: ['taille 100, capacité 128, somme 4950', 'bloc de 512 octet(s)'],
                  cas: 'ajout des nombres de 0 à 99',
                },
                {
                  code: C`Tableau t;
initialiser(&t);
ajouter(&t, 1);
ajouter(&t, 2);
ldc_refus_au = 1;
int r = ajouter(&t, 3);
ldc_refus_au = 0;
printf("renvoie %d, taille %d, capacité %d\n", r, t.taille, t.capacite);
ldc_contenu(&t);
ldc_decrire_bloc(t.valeurs);
liberer(&t);`,
                  attendu: ['renvoie 0, taille 2, capacité 2', '1 2', 'bloc de 8 octet(s)'],
                  cas: 'ajout dans un tableau plein quand realloc renvoie NULL',
                },
              ],
            ),
          ),
          indices: [
            'Le tableau est plein quand `t->taille == t->capacite`. C’est seulement dans ce cas qu’il faut appeler `realloc`.',
            'Placez le code de l’exemple dans un `if (t->taille == t->capacite) { … }`. Après ce `if`, il y a forcément une case libre : rangez-y `valeur` et augmentez la taille (étape 2), puis renvoyez 1.',
          ],
          solution: AJOUTER,
        },
        {
          texte: `Bravo ! Revenons sur la variable intermédiaire \`nouveau\`.`,
          qcm: {
            question:
              'Pourquoi ne pas écrire directement `t->valeurs = realloc(t->valeurs, ...);` ?',
            choix: [
              '`realloc` ne peut pas recevoir et renvoyer la même variable.',
              'En cas d’échec, `realloc` renvoie `NULL` : `t->valeurs` serait écrasé, et l’ancien bloc, toujours réservé, ne pourrait plus jamais être libéré.',
              'Pour que le programme soit plus rapide.',
            ],
            bonne: 1,
            explication:
              'Un bloc dont on a perdu l’adresse ne peut plus être rendu : c’est une **fuite de mémoire**. Nous y reviendrons à la page suivante.',
          },
        },
        {
          texte: `Votre tableau peut maintenant grandir sans limite fixée à l'avance. Servez-vous-en dans \`main\` :

1. demandez des nombres avec le message \`Nombre (0 pour finir) : \` et ajoutez-les au tableau, jusqu'à ce que l'utilisateur saisisse 0 (le 0 n'est pas rangé) ;
2. affichez \`Nombres saisis : \` suivi de la taille du tableau ;
3. affichez \`À l'envers :\` suivi des nombres, du dernier au premier, chacun précédé d'une espace.

Exemple d'exécution :

\`\`\`texte
Nombre (0 pour finir) : 4
Nombre (0 pour finir) : 8
Nombre (0 pour finir) : 15
Nombre (0 pour finir) : 0
Nombres saisis : 3
À l'envers : 15 8 4
\`\`\`

La libération est déjà en place à la fin de \`main\`.`,
          exigences:
            'Le programme lit des nombres jusqu’à 0, les range avec `ajouter`, puis affiche leur nombre et la liste du dernier au premier, au format de l’exemple.',
          codeDepart: C`#include <stdio.h>
#include <stdlib.h>

${TABLEAU}
${AJOUTER}

int main(void)
{
    Tableau nombres;
    int n;

    if (!initialiser(&nombres)) {
        return 1;
    }

    /* 1. Lisez des nombres jusqu'à 0 et ajoutez-les au tableau. */

    /* 2. Affichez combien de nombres ont été saisis. */

    /* 3. Affichez les nombres du dernier au premier. */

    liberer(&nombres);
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            verifierProgramme(
              [
                ['4', '8', '15'],
                [],
                ['3', '1', '4', '1', '5', '9', '2', '6', '5', '3', '5', '8'],
              ].map((nombres) => ({
                entrees: [...nombres, '0'],
                attendu: `${[...nombres, '0'].map((x) => `Nombre (0 pour finir) : ${x}\n`).join('')}Nombres saisis : ${nombres.length}\nÀ l'envers :${[...nombres]
                  .reverse()
                  .map((x) => ` ${x}`)
                  .join('')}`,
              })),
            ),
          ),
          indices: [
            'Lisez un premier nombre avant la boucle, puis `while (n != 0) { … }` : dans la boucle, ajoutez `n` au tableau et lisez le nombre suivant.',
            'La taille est dans `nombres.taille`. Pour l’affichage à l’envers : `for (int i = nombres.taille - 1; i >= 0; i--)` et `printf(" %d", nombres.valeurs[i]);`.',
          ],
          solution: C`int main(void)
{
    Tableau nombres;
    int n;

    if (!initialiser(&nombres)) {
        return 1;
    }
    printf("Nombre (0 pour finir) : ");
    scanf("%d", &n);
    while (n != 0) {
        ajouter(&nombres, n);
        printf("Nombre (0 pour finir) : ");
        scanf("%d", &n);
    }
    printf("Nombres saisis : %d\n", nombres.taille);
    printf("À l'envers :");
    for (int i = nombres.taille - 1; i >= 0; i--) {
        printf(" %d", nombres.valeurs[i]);
    }
    printf("\n");
    liberer(&nombres);
    return 0;
}`,
          puzzle: false,
        },
      ],
    },
    {
      id: 'c-chaines-tas',
      titre: 'Des chaînes sur le tas',
      outil: 'editeur',
      etapes: [
        {
          texte: `Pour lire un mot, on utilise un tableau de caractères qui sert de **tampon** : \`char tampon[100];\`. Pour garder plusieurs mots, conserver l'adresse du tampon ne suffit pas :

\`\`\`c
char tampon[100];
char *noms[3];

for (int i = 0; i < 3; i++) {
    scanf("%99s", tampon);
    noms[i] = tampon;      /* les trois cases reçoivent la même adresse */
}
\`\`\`

\`\`\`texte
noms[0] ──┐
noms[1] ──┼──► tampon : "Chloé"   (le dernier mot lu)
noms[2] ──┘
\`\`\`

Les trois pointeurs désignent le même tampon, qui ne contient plus que le dernier mot lu. Il faut copier chaque mot dans un bloc à lui, réservé sur le tas.

Combien d'octets réserver ? \`strlen\` compte les caractères **sans** le \`'\\0'\` final, qui occupe pourtant un octet. Pour \`"Ada"\`, il faut donc 4 octets :

\`\`\`texte
[ 'A' ][ 'd' ][ 'a' ][ '\\0' ]     strlen("Ada") vaut 3, le bloc fait 4 octets
\`\`\``,
        },
        {
          texte: `Écrivez \`copier_chaine(source)\` : elle réserve un bloc de la bonne taille, y recopie la chaîne (avec \`strcpy\`, par exemple) et renvoie l'adresse de la copie, ou \`NULL\` si \`malloc\` échoue.

Beaucoup de systèmes fournissent une fonction semblable, \`strdup\`, mais elle ne fait pas partie de la norme C17 que nous utilisons. L'écrire vous-même montre exactement ce qu'elle fait.

Le \`main\` fourni lit trois noms dans le même tampon et garde une copie de chacun.`,
          exigences:
            '`copier_chaine(source)` renvoie une copie de `source` dans un bloc de `strlen(source) + 1` octets réservé avec `malloc`, ou `NULL` si la réservation échoue.',
          codeDepart: C`#include <stdio.h>
#include <stdlib.h>
#include <string.h>

char *copier_chaine(const char *source)
{
    /* À compléter */
    return NULL;
}

int main(void)
{
    char tampon[100];
    char *noms[3];

    for (int i = 0; i < 3; i++) {
        printf("Nom %d : ", i + 1);
        scanf("%99s", tampon);
        noms[i] = copier_chaine(tampon);
    }
    for (int i = 0; i < 3; i++) {
        if (noms[i] != NULL) {
            printf("%s\n", noms[i]);
        }
        free(noms[i]);
    }
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            verifierFonctions('', [
              {
                code: C`char s[] = "Bonjour";
char *c = copier_chaine(s);
ldc_decrire_bloc(c);
printf("[%s]\n", c == NULL ? "NULL" : c);
s[0] = 'X';
printf("[%s]\n", c == NULL ? "NULL" : c);
free(c);`,
                attendu: ['bloc de 8 octet(s)', '[Bonjour]', '[Bonjour]'],
                cas: 'copier_chaine("Bonjour"), puis modification de la source',
              },
              {
                code: C`char *c = copier_chaine("Une phrase avec des espaces");
ldc_decrire_bloc(c);
printf("[%s]\n", c == NULL ? "NULL" : c);
free(c);`,
                attendu: ['bloc de 28 octet(s)', '[Une phrase avec des espaces]'],
                cas: 'copier_chaine("Une phrase avec des espaces")',
              },
              {
                code: C`char *c = copier_chaine("");
ldc_decrire_bloc(c);
printf("[%s]\n", c == NULL ? "NULL" : c);
free(c);`,
                attendu: ['bloc de 1 octet(s)', '[]'],
                cas: 'copier_chaine("") (chaîne vide)',
              },
              {
                code: C`ldc_refus_au = 1;
char *c = copier_chaine("abc");
ldc_refus_au = 0;
printf(c == NULL ? "NULL\n" : "adresse non nulle\n");`,
                attendu: 'NULL',
                cas: 'copier_chaine("abc") quand malloc renvoie NULL',
              },
            ]),
          ),
          indices: [
            'La taille du bloc est `strlen(source) + 1` : un octet de plus pour le `\'\\0\'`.',
            'Rangez l’adresse du bloc dans une variable `char *copie` et vérifiez qu’elle ne vaut pas `NULL`. Recopiez ensuite la chaîne avec `strcpy(copie, source);`, puis renvoyez `copie`.',
          ],
          solution: COPIER_CHAINE,
        },
        {
          texte: `Avec le tas vient une règle : chaque bloc réservé doit être rendu une fois, et une seule. Deux erreurs sont fréquentes. Elles ne provoquent souvent aucun message, ce qui les rend difficiles à repérer.

### La fuite de mémoire

Un bloc dont plus aucune variable ne contient l'adresse ne peut plus être libéré :

\`\`\`c
char *jour = copier_chaine("lundi");
jour = copier_chaine("mardi");    /* l'adresse du bloc "lundi" est perdue */
free(jour);                       /* seul "mardi" est rendu */
\`\`\`

Le bloc \`"lundi"\` reste réservé jusqu'à la fin du programme. Une fois, c'est peu de chose. Mais un programme qui perd un bloc à chaque tour de boucle, et qui tourne longtemps (un serveur, un jeu), finit par épuiser la mémoire.

### L'utilisation après libération

Après \`free(p)\`, la variable \`p\` contient toujours l'ancienne adresse. Le bloc, lui, a pu être donné à un autre \`malloc\`. Lire ou écrire à travers \`p\` est alors une erreur, même si le programme semble fonctionner : il risque de modifier sans bruit les données d'une autre partie du programme.

\`\`\`c
free(p);
p = NULL;    /* l'ancienne adresse ne peut plus servir par mégarde */
\`\`\`

En résumé :

- chaque \`malloc\` a exactement un \`free\` ;
- on ne se sert plus d'un bloc après l'avoir libéré ;
- on ne passe à \`free\` que des adresses renvoyées par \`malloc\` ou \`realloc\`, jamais l'adresse d'une variable locale.`,
        },
        {
          texte: `Voyons si vous savez reconnaître ces deux erreurs.`,
          qcm: {
            question: `Quelle erreur contient ce code ?

\`\`\`c
char *a = copier_chaine("jeudi");
char *b = a;
free(a);
printf("%s\\n", b);
\`\`\``,
            choix: [
              'Une fuite de mémoire : le bloc `"jeudi"` n’est jamais libéré.',
              'Une utilisation après libération : `b` contient l’adresse du bloc déjà rendu par `free(a)`.',
              'Aucune : `b` est une copie de la chaîne, indépendante de `a`.',
            ],
            bonne: 1,
            explication:
              '`b = a` copie l’adresse, pas la chaîne. Après `free(a)`, `a` et `b` désignent tous deux un bloc rendu.',
          },
        },
        {
          texte: `Et dans ce cas-ci ?`,
          qcm: {
            question: `Quelle erreur contient ce code ?

\`\`\`c
for (int i = 0; i < 3; i++) {
    char *mot = copier_chaine("essai");
    printf("%s\\n", mot);
}
\`\`\``,
            choix: [
              'Une fuite de mémoire : trois blocs sont réservés et aucun n’est libéré.',
              'Une utilisation après libération.',
              'Aucune : `mot` est une variable locale, son bloc est rendu à la fin de chaque tour.',
            ],
            bonne: 0,
            explication:
              'La variable `mot` disparaît à chaque tour, mais pas le bloc qu’elle désignait. Il faudrait écrire `free(mot);` à la fin de la boucle.',
          },
        },
      ],
    },
    {
      id: 'c-listes-chainees',
      titre: 'Les listes chaînées',
      outil: 'editeur',
      etapes: [
        {
          texte: `Le tableau qui s'agrandit range ses valeurs côte à côte. C'est efficace pour lire la case \`i\`, mais insérer une valeur au début oblige à décaler toutes les autres, et chaque agrandissement recopie le tableau entier.

Une **liste chaînée** range chaque valeur dans son propre bloc, appelé **maillon**. Chaque maillon contient aussi l'adresse du maillon suivant :

\`\`\`c
typedef struct Maillon {
    int valeur;
    struct Maillon *suivant;    /* NULL pour le dernier maillon */
} Maillon;
\`\`\`

Le nom \`Maillon\` n'existe qu'à la fin du \`typedef\` : à l'intérieur de la structure, il faut donc écrire \`struct Maillon\`.

Une liste est désignée par l'adresse de son premier maillon, sa **tête**. La liste vide est simplement \`NULL\` :

\`\`\`texte
tete
 │
 ▼
┌───┬───┐    ┌───┬───┐    ┌───┬──────┐
│ 3 │ ●─┼───►│ 7 │ ●─┼───►│ 1 │ NULL │
└───┴───┘    └───┴───┘    └───┴──────┘
\`\`\`

Les maillons peuvent se trouver n'importe où sur le tas : c'est le pointeur \`suivant\` qui les relie, pas leur position en mémoire.`,
        },
        {
          texte: `Pour ajouter une valeur au début, on crée un maillon qui pointe sur l'ancienne tête. Il devient la nouvelle tête :

\`\`\`texte
avant :             tete ──► [7] ──► [1] ──► NULL
après ajout de 3 :  tete ──► [3] ──► [7] ──► [1] ──► NULL
\`\`\`

La fonction reçoit une **copie** du pointeur \`tete\` : elle ne peut pas modifier la variable de l'appelant. Elle renvoie donc la nouvelle tête, que l'appelant range lui-même :

\`\`\`c
liste = ajouter_debut(liste, 3);
\`\`\`

Écrivez \`ajouter_debut(tete, valeur)\` : réservez un maillon avec \`malloc(sizeof(Maillon))\`, remplissez ses deux champs et renvoyez son adresse. Si \`malloc\` échoue, renvoyez \`tete\` sans rien changer.

La fonction \`afficher_liste\` est déjà écrite ; vous l'étudierez à l'étape suivante. Pour l'instant, le programme ne libère pas ses maillons : vous écrirez la fonction qui s'en charge à la page suivante.`,
          exigences:
            '`ajouter_debut(tete, valeur)` réserve un maillon avec `malloc`, y range `valeur`, le fait pointer sur `tete` et renvoie son adresse. Si `malloc` échoue, elle renvoie `tete`.',
          codeDepart: C`#include <stdio.h>
#include <stdlib.h>

${MAILLON}
${AFFICHER_LISTE}

Maillon *ajouter_debut(Maillon *tete, int valeur)
{
    /* À compléter */
    return tete;
}

int main(void)
{
    Maillon *liste = NULL;

    liste = ajouter_debut(liste, 1);
    liste = ajouter_debut(liste, 7);
    liste = ajouter_debut(liste, 3);
    afficher_liste(liste);
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            verifierFonctions(LISTES_TEST, [
              {
                code: C`Maillon *l = ajouter_debut(NULL, 42);
ldc_decrire_bloc(l);
ldc_afficher(l);
ldc_vider(l);`,
                attendu: ['bloc de 8 octet(s)', '42 -> NULL'],
                cas: 'ajouter_debut(NULL, 42)',
              },
              {
                code: C`Maillon *l = NULL;
l = ajouter_debut(l, 1);
l = ajouter_debut(l, 7);
l = ajouter_debut(l, 3);
ldc_afficher(l);
printf("%d maillons réservés\n", ldc_blocs);
ldc_vider(l);`,
                attendu: ['3 -> 7 -> 1 -> NULL', '3 maillons réservés'],
                cas: 'ajout de 1, puis 7, puis 3 au début d’une liste vide',
              },
              {
                code: C`Maillon *l = ajouter_debut(ajouter_debut(NULL, 1), 2);
ldc_refus_au = 1;
Maillon *r = ajouter_debut(l, 9);
ldc_refus_au = 0;
printf(r == l ? "tête inchangée\n" : "tête modifiée\n");
ldc_afficher(l);
ldc_vider(l);`,
                attendu: ['tête inchangée', '2 -> 1 -> NULL'],
                cas: 'ajouter_debut(liste, 9) quand malloc renvoie NULL',
              },
            ]),
          ),
          indices: [
            'Commencez par `Maillon *nouveau = malloc(sizeof(Maillon));` et vérifiez qu’il ne vaut pas `NULL`.',
            'Remplissez ensuite les deux champs : `nouveau->valeur` reçoit `valeur`, et `nouveau->suivant` l’ancienne tête. Le nouveau maillon devient la tête de la liste : renvoyez son adresse.',
          ],
          solution: AJOUTER_DEBUT,
        },
        {
          texte: `Regardez maintenant \`afficher_liste\`. Pour parcourir une liste, un pointeur \`m\` part de la tête et passe de maillon en maillon en suivant les flèches, jusqu'à \`NULL\` :

\`\`\`c
for (const Maillon *m = tete; m != NULL; m = m->suivant) {
    /* m->valeur est la valeur du maillon courant */
}
\`\`\`

Le mot \`const\` indique que la boucle lit les maillons sans les modifier.

Écrivez \`longueur(tete)\`, qui renvoie le nombre de maillons de la liste (0 pour la liste vide).`,
          exigences: '`longueur(tete)` renvoie le nombre de maillons de la liste, 0 si `tete` vaut `NULL`.',
          codeDepart: C`#include <stdio.h>
#include <stdlib.h>

${MAILLON}
${AFFICHER_LISTE}

${AJOUTER_DEBUT}

int longueur(const Maillon *tete)
{
    /* À compléter */
    return 0;
}

int main(void)
{
    Maillon *liste = NULL;

    liste = ajouter_debut(liste, 1);
    liste = ajouter_debut(liste, 7);
    liste = ajouter_debut(liste, 3);
    afficher_liste(liste);
    printf("Longueur : %d\n", longueur(liste));
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            verifierFonctions(LISTES_TEST, [
              { code: C`printf("%d\n", longueur(NULL));`, attendu: '0', cas: 'longueur(NULL) (liste vide)' },
              {
                code: C`int v[1] = {8};
Maillon *l = ldc_liste(v, 1);
printf("%d\n", longueur(l));
ldc_vider(l);`,
                attendu: '1',
                cas: 'longueur de la liste 8 -> NULL',
              },
              {
                code: C`int v[5] = {4, 4, 0, -2, 9};
Maillon *l = ldc_liste(v, 5);
printf("%d\n", longueur(l));
ldc_afficher(l);
ldc_vider(l);`,
                attendu: ['5', '4 -> 4 -> 0 -> -2 -> 9 -> NULL'],
                cas: 'longueur de la liste 4 -> 4 -> 0 -> -2 -> 9 -> NULL',
              },
            ]),
          ),
          indices: [
            'Prenez un compteur `n` qui vaut 0 au départ, et reprenez la boucle `for` de `afficher_liste`.',
            'Le corps de la boucle se contente d’augmenter le compteur. Après la boucle, renvoyez-le.',
          ],
          solution: LONGUEUR,
        },
        {
          texte: `Pour ajouter une valeur à la fin, il faut trouver le dernier maillon, celui dont \`suivant\` vaut \`NULL\`, puis l'accrocher au nouveau maillon :

\`\`\`c
Maillon *m = tete;
while (m->suivant != NULL) {
    m = m->suivant;
}
m->suivant = nouveau;    /* m est le dernier maillon */
\`\`\`

Cette boucle suppose que la liste n'est pas vide. Si \`tete\` vaut \`NULL\`, il n'y a pas de dernier maillon : le nouveau maillon devient alors la tête.

Écrivez \`ajouter_fin(tete, valeur)\`. Le nouveau maillon n'a pas de suivant. La fonction renvoie la tête de la liste, inchangée sauf si la liste était vide. Si \`malloc\` échoue, elle renvoie \`tete\`.`,
          exigences:
            '`ajouter_fin(tete, valeur)` accroche un nouveau maillon (réservé avec `malloc`, suivant `NULL`) après le dernier, et renvoie la tête. Pour une liste vide, elle renvoie le nouveau maillon.',
          codeDepart: C`#include <stdio.h>
#include <stdlib.h>

${MAILLON}
${AFFICHER_LISTE}

Maillon *ajouter_fin(Maillon *tete, int valeur)
{
    /* À compléter */
    return tete;
}

int main(void)
{
    Maillon *liste = NULL;

    liste = ajouter_fin(liste, 3);
    liste = ajouter_fin(liste, 7);
    liste = ajouter_fin(liste, 1);
    afficher_liste(liste);
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            verifierFonctions(LISTES_TEST, [
              {
                code: C`Maillon *l = ajouter_fin(NULL, 5);
ldc_decrire_bloc(l);
ldc_afficher(l);
ldc_vider(l);`,
                attendu: ['bloc de 8 octet(s)', '5 -> NULL'],
                cas: 'ajouter_fin(NULL, 5) (liste vide)',
              },
              {
                code: C`Maillon *l = NULL;
l = ajouter_fin(l, 3);
Maillon *tete = l;
l = ajouter_fin(l, 7);
l = ajouter_fin(l, 1);
printf(l == tete ? "même tête\n" : "tête modifiée\n");
ldc_afficher(l);
ldc_vider(l);`,
                attendu: ['même tête', '3 -> 7 -> 1 -> NULL'],
                cas: 'ajout de 3, puis 7, puis 1 à la fin d’une liste vide',
              },
              {
                code: C`int v[4] = {1, 2, 3, 4};
Maillon *l = ldc_liste(v, 4);
l = ajouter_fin(l, 5);
ldc_afficher(l);
ldc_vider(l);`,
                attendu: '1 -> 2 -> 3 -> 4 -> 5 -> NULL',
                cas: 'ajouter_fin(liste, 5) sur 1 -> 2 -> 3 -> 4 -> NULL',
              },
              {
                code: C`int v[2] = {1, 2};
Maillon *l = ldc_liste(v, 2);
ldc_refus_au = 1;
Maillon *r = ajouter_fin(l, 9);
ldc_refus_au = 0;
printf(r == l ? "tête inchangée\n" : "tête modifiée\n");
ldc_afficher(l);
ldc_vider(l);`,
                attendu: ['tête inchangée', '1 -> 2 -> NULL'],
                cas: 'ajouter_fin(liste, 9) quand malloc renvoie NULL',
              },
            ]),
          ),
          indices: [
            'Créez et remplissez le maillon comme dans `ajouter_debut`, mais avec `nouveau->suivant = NULL;`.',
            'Puis : `if (tete == NULL) { return nouveau; }`. Sinon, cherchez le dernier maillon avec la boucle `while` de l’exemple, accrochez-y `nouveau` et renvoyez `tete`.',
          ],
          solution: AJOUTER_FIN,
          puzzle: false,
        },
      ],
    },
    {
      id: 'c-listes-retirer',
      titre: 'Retirer des maillons et libérer une liste',
      outil: 'editeur',
      etapes: [
        {
          texte: `Pour retirer un maillon, on relie son prédécesseur à son successeur, puis on libère le maillon :

\`\`\`texte
avant :       tete ──► [3] ──► [7] ──► [1] ──► NULL
retirer 7 :   le suivant de [3] devient [1], puis free([7])
après :       tete ──► [3] ──► [1] ──► NULL
\`\`\`

On parcourt donc la liste en retenant le maillon précédent :

\`\`\`c
Maillon *precedent = NULL;
Maillon *m = tete;

while (m != NULL && m->valeur != valeur) {
    precedent = m;
    m = m->suivant;
}
\`\`\`

À la sortie de la boucle, trois situations sont possibles :

- \`m\` vaut \`NULL\` : la valeur n'est pas dans la liste, rien ne change ;
- \`precedent\` vaut \`NULL\` : c'est la tête qu'on retire, et la nouvelle tête est \`m->suivant\` ;
- sinon, \`precedent->suivant\` prend la valeur \`m->suivant\`.

Dans les deux derniers cas, terminez par \`free(m)\`.

Écrivez \`retirer(tete, valeur)\` : elle retire et libère le premier maillon qui contient \`valeur\`, et renvoie la tête de la liste.`,
          exigences:
            '`retirer(tete, valeur)` libère le premier maillon contenant `valeur`, relie ses voisins et renvoie la tête (la nouvelle tête si c’est elle qui est retirée). Si `valeur` est absente, la liste est inchangée.',
          codeDepart: C`#include <stdio.h>
#include <stdlib.h>

${MAILLON}
${AFFICHER_LISTE}

${AJOUTER_FIN}

Maillon *retirer(Maillon *tete, int valeur)
{
    /* À compléter */
    return tete;
}

int main(void)
{
    Maillon *liste = NULL;

    liste = ajouter_fin(liste, 3);
    liste = ajouter_fin(liste, 7);
    liste = ajouter_fin(liste, 1);
    liste = retirer(liste, 7);
    afficher_liste(liste);
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            verifierFonctions(
              LISTES_TEST,
              [
                [[3, 7, 1], 7],
                [[3, 7, 1], 3],
                [[3, 7, 1], 1],
                [[3, 7, 1], 5],
                [[2, 5, 2], 2],
                [[9], 9],
                [[], 4],
              ].map(([v, x]) => {
                const valeurs = v as number[];
                const restes = [...valeurs];
                const i = restes.indexOf(x as number);
                if (i !== -1) restes.splice(i, 1);
                const liste = `${[...valeurs.map(String), 'NULL'].join(' -> ')}`;
                return {
                  code:
                    C`int v[] = {` +
                    `${valeurs.length ? valeurs.join(', ') : '0'}};\nMaillon *l = ldc_liste(v, ${valeurs.length});\nl = retirer(l, ${x});\n` +
                    C`ldc_afficher(l);
printf("%d maillon(s) encore réservé(s), %d free invalide(s)\n", ldc_blocs, ldc_invalides);
ldc_vider(l);`,
                  attendu: [
                    [...restes.map(String), 'NULL'].join(' -> '),
                    `${restes.length} maillon(s) encore réservé(s), 0 free invalide(s)`,
                  ],
                  cas: `retirer(liste, ${x}) sur ${liste}`,
                };
              }),
            ),
          ),
          indices: [
            'Après la boucle de l’exemple, commencez par le cas `m == NULL` : renvoyez `tete` tout de suite.',
            'Ensuite, si `precedent` vaut `NULL`, la tête change : `tete = m->suivant;`. Sinon, reliez `precedent` au maillon qui suit `m`. Dans les deux cas, libérez `m` avant de renvoyer la tête.',
          ],
          solution: RETIRER,
          puzzle: false,
        },
        {
          texte: `Pour libérer toute une liste, il faut libérer chacun de ses maillons. L'ordre des instructions a ici son importance.`,
          qcm: {
            question: `Lequel de ces deux parcours libère correctement tous les maillons ?

Parcours A :

\`\`\`c
while (m != NULL) {
    free(m);
    m = m->suivant;
}
\`\`\`

Parcours B :

\`\`\`c
while (m != NULL) {
    Maillon *suivant = m->suivant;
    free(m);
    m = suivant;
}
\`\`\``,
            choix: [
              'A, car il est plus court.',
              'B : A lit `m->suivant` après `free(m)`, c’est une utilisation après libération.',
              'Les deux sont corrects.',
            ],
            bonne: 1,
            explication:
              'Une fois `m` libéré, son champ `suivant` ne doit plus être lu : le bloc a pu être réutilisé. B met l’adresse du maillon suivant de côté avant de libérer le maillon courant.',
          },
        },
        {
          texte: `Écrivez \`liberer_liste(tete)\`, qui libère tous les maillons de la liste en suivant le parcours B. Elle ne renvoie rien : après l'appel, l'appelant ne doit plus se servir de la liste, et écrit généralement \`liste = NULL;\`.`,
          exigences:
            '`liberer_liste(tete)` libère chaque maillon exactement une fois, sans lire un maillon déjà libéré. Elle accepte la liste vide.',
          codeDepart: C`#include <stdio.h>
#include <stdlib.h>

${MAILLON}
${AFFICHER_LISTE}

${AJOUTER_FIN}

void liberer_liste(Maillon *tete)
{
    /* À compléter */
}

int main(void)
{
    Maillon *liste = NULL;

    for (int i = 1; i <= 5; i++) {
        liste = ajouter_fin(liste, i * i);
    }
    afficher_liste(liste);
    liberer_liste(liste);
    liste = NULL;
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            verifierFonctions(
              LISTES_TEST,
              [5, 1, 0].map((n) => ({
                code: C`int v[5] = {10, 20, 30, 40, 50};
Maillon *l = ldc_liste(v, ` + `${n});\nliberer_liste(l);\n` + C`printf("%d maillon(s) encore réservé(s), %d free invalide(s)\n", ldc_blocs, ldc_invalides);`,
                attendu: '0 maillon(s) encore réservé(s), 0 free invalide(s)',
                cas: n === 0 ? 'liberer_liste(NULL) (liste vide)' : `liberer_liste sur une liste de ${n} maillon(s)`,
              })),
            ),
          ),
          indices: [
            'Partez de `Maillon *m = tete;` et bouclez tant que `m != NULL`.',
            'Dans la boucle, appliquez le parcours B : mettez de côté l’adresse du maillon suivant avant `free(m);`, puis avancez sur ce maillon.',
          ],
          solution: C`void liberer_liste(Maillon *tete)
{
    Maillon *m = tete;

    while (m != NULL) {
        Maillon *suivant = m->suivant;
        free(m);
        m = suivant;
    }
}`,
        },
      ],
    },
    {
      id: 'c-taches-creer',
      titre: 'Projet : une liste de tâches (1)',
      outil: 'editeur',
      etapes: [
        {
          texte: `Pour terminer ce chapitre, vous allez construire une liste de tâches qui grandit selon les besoins. Voici une session du programme terminé :

\`\`\`texte
1 Ajouter  2 Afficher  3 Marquer faite  4 Supprimer  0 Quitter
Choix : 1
Tâche : Acheter du pain
Choix : 1
Tâche : Réviser le chapitre 7
Choix : 3
Numéro : 1
Choix : 2
1. [x] Acheter du pain
2. [ ] Réviser le chapitre 7
Choix : 0
Au revoir.
\`\`\`

Les tâches sont rangées dans une liste chaînée. Chaque tâche garde son texte dans une chaîne copiée sur le tas, puisque le tampon de lecture est réutilisé à chaque saisie :

\`\`\`c
typedef struct Tache {
    char *texte;               /* copie sur le tas */
    int faite;                 /* 0 : à faire, 1 : faite */
    struct Tache *suivante;
} Tache;
\`\`\`

\`\`\`texte
liste ──► ┌───────┬───┬───┐    ┌───────┬───┬──────┐
          │ texte │ 1 │ ●─┼───►│ texte │ 0 │ NULL │
          └───┼───┴───┴───┘    └───┼───┴───┴──────┘
              ▼                    ▼
      "Acheter du pain"    "Réviser le chapitre 7"
\`\`\`

Une tâche occupe donc **deux** blocs : le maillon et son texte. Il faudra libérer les deux.

Le projet se construit en six fonctions, une par étape, puis le menu qui les relie.`,
        },
        {
          texte: `Commencez par \`nouvelle_tache(texte)\`. Elle réserve un maillon et y range une copie du texte, faite par \`copier_chaine\` (votre fonction de la page « Des chaînes sur le tas », déjà présente dans le programme). La tâche n'est pas encore faite et n'a pas de suivante. La fonction renvoie l'adresse du maillon.

Si l'une des deux réservations échoue, la fonction renvoie \`NULL\`. Si c'est la copie du texte qui échoue, libérez d'abord le maillon déjà réservé : sinon, il serait perdu.`,
          exigences:
            '`nouvelle_tache(texte)` renvoie un maillon réservé avec `malloc`, contenant une copie de `texte` sur le tas, `faite` à 0 et `suivante` à `NULL`. En cas d’échec, elle renvoie `NULL` sans laisser de bloc réservé.',
          codeDepart: C`#include <stdio.h>
#include <stdlib.h>
#include <string.h>

${TACHE}
${COPIER_CHAINE}

Tache *nouvelle_tache(const char *texte)
{
    /* À compléter */
    return NULL;
}

int main(void)
{
    Tache *t = nouvelle_tache("Acheter du pain");

    if (t != NULL) {
        printf("%s (faite : %d)\n", t->texte, t->faite);
        free(t->texte);
        free(t);
    }
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            verifierFonctions(TACHES_TEST, [
              {
                code: C`char s[] = "Acheter du pain";
Tache *t = nouvelle_tache(s);
if (t == NULL) {
    printf("NULL\n");
} else {
    s[0] = 'X';
    printf("[%s] faite=%d suivante=%s\n", t->texte, t->faite, t->suivante == NULL ? "NULL" : "?");
    ldc_decrire_bloc(t);
    ldc_decrire_bloc(t->texte);
    printf("%d blocs réservés\n", ldc_blocs);
}
ldc_vider(t);`,
                attendu: [
                  '[Acheter du pain] faite=0 suivante=NULL',
                  'bloc de 12 octet(s)',
                  'bloc de 16 octet(s)',
                  '2 blocs réservés',
                ],
                cas: 'nouvelle_tache("Acheter du pain"), suivi de l’affichage des champs, de la taille du maillon, de celle de la copie du texte et du nombre de blocs réservés',
              },
              {
                code: C`ldc_refus_au = 1;
Tache *t = nouvelle_tache("abc");
ldc_refus_au = 0;
printf("%s, %d bloc(s) réservé(s)\n", t == NULL ? "NULL" : "adresse non nulle", ldc_blocs);`,
                attendu: 'NULL, 0 bloc(s) réservé(s)',
                cas: 'nouvelle_tache("abc") quand la première réservation échoue',
              },
              {
                code: C`ldc_refus_au = 2;
Tache *t = nouvelle_tache("abc");
ldc_refus_au = 0;
printf("%s, %d bloc(s) réservé(s)\n", t == NULL ? "NULL" : "adresse non nulle", ldc_blocs);`,
                attendu: 'NULL, 0 bloc(s) réservé(s)',
                cas: 'nouvelle_tache("abc") quand la seconde réservation échoue',
              },
            ]),
          ),
          indices: [
            'Réservez le maillon avec `malloc(sizeof(Tache))` et vérifiez-le, puis copiez le texte avec `t->texte = copier_chaine(texte);`.',
            'Si la copie a échoué (`t->texte` vaut `NULL`), rendez le maillon avec `free(t);` avant de renvoyer `NULL`. Sinon, donnez leur valeur aux deux autres champs et renvoyez `t`.',
          ],
          solution: NOUVELLE_TACHE,
        },
        {
          texte: `Les tâches s'affichent dans l'ordre où on les a saisies : une nouvelle tâche s'ajoute donc **à la fin** de la liste, comme avec \`ajouter_fin\`.

Écrivez \`ajouter_tache(liste, texte)\` : elle crée la tâche avec \`nouvelle_tache\`, l'accroche après la dernière et renvoie la tête de la liste. Si la création échoue, la liste est renvoyée inchangée.`,
          exigences:
            '`ajouter_tache(liste, texte)` crée une tâche avec `nouvelle_tache`, l’accroche en fin de liste et renvoie la tête. Si la création échoue, elle renvoie `liste`.',
          codeDepart: C`#include <stdio.h>
#include <stdlib.h>
#include <string.h>

${TACHE}
${COPIER_CHAINE}

${NOUVELLE_TACHE}

Tache *ajouter_tache(Tache *liste, const char *texte)
{
    /* À compléter */
    return liste;
}

int main(void)
{
    Tache *liste = NULL;

    liste = ajouter_tache(liste, "Acheter du pain");
    liste = ajouter_tache(liste, "Réviser le chapitre 7");
    liste = ajouter_tache(liste, "Appeler Léa");
    for (Tache *t = liste; t != NULL; t = t->suivante) {
        printf("%s\n", t->texte);
    }
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            verifierFonctions(TACHES_TEST, [
              {
                code: C`Tache *l = ajouter_tache(NULL, "Pain");
ldc_resumer(l);
ldc_vider(l);`,
                attendu: '[Pain]',
                cas: 'ajouter_tache(NULL, "Pain") (liste vide)',
              },
              {
                code: C`Tache *l = NULL;
l = ajouter_tache(l, "Pain");
Tache *tete = l;
l = ajouter_tache(l, "Lait");
l = ajouter_tache(l, "Café");
printf(l == tete ? "même tête\n" : "tête modifiée\n");
ldc_resumer(l);
printf("%d blocs réservés\n", ldc_blocs);
ldc_vider(l);`,
                attendu: ['même tête', '[Pain] [Lait] [Café]', '6 blocs réservés'],
                cas: 'ajout de "Pain", "Lait" puis "Café" à une liste vide',
              },
              {
                code: C`Tache *l = ajouter_tache(NULL, "Pain");
ldc_refus_au = 1;
Tache *r = ajouter_tache(l, "Lait");
ldc_refus_au = 0;
printf(r == l ? "tête inchangée\n" : "tête modifiée\n");
ldc_resumer(l);
ldc_vider(l);`,
                attendu: ['tête inchangée', '[Pain]'],
                cas: 'ajouter_tache(liste, "Lait") quand malloc renvoie NULL',
              },
            ]),
          ),
          indices: [
            'Commencez par `Tache *nouvelle = nouvelle_tache(texte);` : si elle vaut `NULL`, renvoyez `liste`. Si `liste` vaut `NULL`, renvoyez `nouvelle`.',
            'Sinon, avancez jusqu’à la dernière tâche avec une boucle `while`, comme dans `ajouter_fin`, accrochez-y `nouvelle` et renvoyez `liste`.',
          ],
          solution: AJOUTER_TACHE,
        },
        {
          texte: `Écrivez \`afficher_taches(liste)\`. Elle affiche une ligne par tâche, numérotée à partir de 1, avec \`[x]\` pour une tâche faite et \`[ ]\` pour une tâche à faire. Si la liste est vide, elle affiche \`Aucune tâche.\`

\`\`\`texte
1. [x] Acheter du pain
2. [ ] Réviser le chapitre 7
\`\`\``,
          exigences:
            '`afficher_taches(liste)` affiche `numéro. [x] texte` ou `numéro. [ ] texte` pour chaque tâche, en numérotant à partir de 1, ou `Aucune tâche.` si la liste est vide.',
          codeDepart: C`#include <stdio.h>
#include <stdlib.h>
#include <string.h>

${TACHE}
${COPIER_CHAINE}

${NOUVELLE_TACHE}

${AJOUTER_TACHE}

void afficher_taches(const Tache *liste)
{
    /* À compléter */
}

int main(void)
{
    Tache *liste = NULL;

    afficher_taches(liste);
    liste = ajouter_tache(liste, "Acheter du pain");
    liste = ajouter_tache(liste, "Réviser le chapitre 7");
    liste->faite = 1;
    afficher_taches(liste);
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            verifierFonctions(TACHES_TEST, [
              { code: C`afficher_taches(NULL);`, attendu: 'Aucune tâche.', cas: 'afficher_taches(NULL) (liste vide)' },
              {
                code: C`const char *textes[2] = {"Acheter du pain", "Réviser le chapitre 7"};
Tache *l = ldc_taches(textes, 2);
l->faite = 1;
afficher_taches(l);
ldc_vider(l);`,
                attendu: ['1. [x] Acheter du pain', '2. [ ] Réviser le chapitre 7'],
                cas: 'deux tâches, la première faite',
              },
              {
                code: C`const char *textes[3] = {"Pain", "Lait", "Café"};
Tache *l = ldc_taches(textes, 3);
l->suivante->suivante->faite = 1;
afficher_taches(l);
ldc_vider(l);`,
                attendu: ['1. [ ] Pain', '2. [ ] Lait', '3. [x] Café'],
                cas: 'trois tâches, la dernière faite',
              },
            ]),
          ),
          indices: [
            'Traitez d’abord la liste vide avec `if (liste == NULL)`. Puis parcourez la liste avec une boucle `for`, en comptant les tâches dans une variable `numero` qui commence à 1.',
            'Pour chaque tâche : `printf("%d. [%c] %s\\n", numero, t->faite ? \'x\' : \' \', t->texte);`, puis `numero++;`.',
          ],
          solution: AFFICHER_TACHES,
        },
      ],
    },
    {
      id: 'c-taches-menu',
      titre: 'Projet : une liste de tâches (2)',
      outil: 'editeur',
      etapes: [
        {
          texte: `Les tâches sont désignées par leur numéro, celui qu'affiche \`afficher_taches\`.

Écrivez \`marquer_faite(liste, numero)\` : elle met à 1 le champ \`faite\` de la tâche numéro \`numero\` et renvoie 1. Si aucune tâche ne porte ce numéro (0, nombre négatif ou trop grand), elle ne change rien et renvoie 0.`,
          exigences:
            '`marquer_faite(liste, numero)` marque la tâche numéro `numero` (en comptant à partir de 1) et renvoie 1, ou renvoie 0 sans rien changer si ce numéro n’existe pas.',
          codeDepart: C`#include <stdio.h>
#include <stdlib.h>
#include <string.h>

${TACHE}
${COPIER_CHAINE}

${NOUVELLE_TACHE}

${AJOUTER_TACHE}

${AFFICHER_TACHES}

int marquer_faite(Tache *liste, int numero)
{
    /* À compléter */
    return 0;
}

int main(void)
{
    Tache *liste = NULL;

    liste = ajouter_tache(liste, "Acheter du pain");
    liste = ajouter_tache(liste, "Réviser le chapitre 7");
    printf("%d\n", marquer_faite(liste, 2));
    printf("%d\n", marquer_faite(liste, 5));
    afficher_taches(liste);
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            verifierFonctions(
              TACHES_TEST,
              [2, 1, 3, 0, 4, -1].map((n): CasTest => ({
                code: C`const char *textes[3] = {"a", "b", "c"};
Tache *l = ldc_taches(textes, 3);
printf("renvoie %d : ", ` + `marquer_faite(l, ${n}));\n` + C`ldc_resumer(l);
ldc_vider(l);`,
                attendu: `renvoie ${n >= 1 && n <= 3 ? 1 : 0} : ${['a', 'b', 'c'].map((x, i) => `[${x}${i + 1 === n ? ' : faite' : ''}]`).join(' ')}`,
                cas: `marquer_faite(liste, ${n}) sur les tâches a, b, c`,
              })).concat([
                {
                  code: C`printf("renvoie %d\n", marquer_faite(NULL, 1));`,
                  attendu: 'renvoie 0',
                  cas: 'marquer_faite(NULL, 1) (liste vide)',
                },
              ]),
            ),
          ),
          indices: [
            'Parcourez la liste avec une boucle `for` en comptant les tâches dans une variable `i` qui commence à 1.',
            'Quand `i` vaut `numero`, marquez la tâche et renvoyez 1 ; sinon, augmentez `i`. Si la boucle se termine sans avoir trouvé ce numéro, renvoyez 0.',
          ],
          solution: MARQUER_FAITE,
        },
        {
          texte: `Écrivez \`supprimer_tache(liste, numero)\`. Elle retire de la liste la tâche numéro \`numero\`, libère **son texte puis son maillon**, et renvoie la tête de la liste. Si le numéro ne correspond à aucune tâche, la liste est renvoyée inchangée.

Le principe est celui de \`retirer\` : on avance en retenant la tâche précédente. Mais on s'arrête cette fois sur un numéro, et non sur une valeur :

\`\`\`c
Tache *precedente = NULL;
Tache *t = liste;

for (int i = 1; t != NULL && i < numero; i++) {
    precedente = t;
    t = t->suivante;
}
\`\`\`

Pourquoi le texte d'abord ? Après \`free(t)\`, il serait trop tard pour lire \`t->texte\`.`,
          exigences:
            '`supprimer_tache(liste, numero)` retire la tâche numéro `numero`, libère son texte et son maillon, et renvoie la tête de la liste. Pour un numéro qui n’existe pas, la liste ne change pas.',
          codeDepart: C`#include <stdio.h>
#include <stdlib.h>
#include <string.h>

${TACHE}
${COPIER_CHAINE}

${NOUVELLE_TACHE}

${AJOUTER_TACHE}

${AFFICHER_TACHES}

Tache *supprimer_tache(Tache *liste, int numero)
{
    /* À compléter */
    return liste;
}

int main(void)
{
    Tache *liste = NULL;

    liste = ajouter_tache(liste, "Pain");
    liste = ajouter_tache(liste, "Lait");
    liste = ajouter_tache(liste, "Café");
    liste = supprimer_tache(liste, 2);
    afficher_taches(liste);
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            verifierFonctions(
              TACHES_TEST,
              [2, 1, 3, 4, 0, -2].map((n): CasTest => {
                const restes = ['a', 'b', 'c'].filter((_, i) => i + 1 !== n);
                return {
                  code: C`const char *textes[3] = {"a", "b", "c"};
Tache *l = ldc_taches(textes, 3);
` + `l = supprimer_tache(l, ${n});\n` + C`ldc_resumer(l);
printf("%d bloc(s) encore réservé(s), %d free invalide(s)\n", ldc_blocs, ldc_invalides);
ldc_vider(l);`,
                  attendu: [restes.map((x) => `[${x}]`).join(' '), `${restes.length * 2} bloc(s) encore réservé(s), 0 free invalide(s)`],
                  cas: `supprimer_tache(liste, ${n}) sur les tâches a, b, c`,
                };
              }).concat([
                {
                  code: C`const char *textes[1] = {"seule"};
Tache *l = ldc_taches(textes, 1);
l = supprimer_tache(l, 1);
ldc_resumer(l);
printf("%d bloc(s) encore réservé(s), %d free invalide(s)\n", ldc_blocs, ldc_invalides);
ldc_vider(l);`,
                  attendu: ['(liste vide)', '0 bloc(s) encore réservé(s), 0 free invalide(s)'],
                  cas: 'supprimer_tache(liste, 1) sur une liste d’une seule tâche',
                },
                {
                  code: C`Tache *l = supprimer_tache(NULL, 1);
ldc_resumer(l);`,
                  attendu: '(liste vide)',
                  cas: 'supprimer_tache(NULL, 1) (liste vide)',
                },
              ]),
            ),
          ),
          indices: [
            'Après la boucle de l’exemple, si `t == NULL || numero < 1`, le numéro n’existe pas : renvoyez `liste`.',
            'Sinon, reliez les voisins comme dans `retirer` : si `precedente` vaut `NULL`, c’est la tête de la liste qui change. Libérez ensuite le texte, puis le maillon, et renvoyez `liste`.',
          ],
          solution: SUPPRIMER_TACHE,
          puzzle: false,
        },
        {
          texte: `Écrivez maintenant \`liberer_taches(liste)\`, qui libère toutes les tâches : pour chacune, son texte puis son maillon. Comme pour \`liberer_liste\`, gardez l'adresse de la tâche suivante avant de libérer la tâche courante.`,
          exigences: '`liberer_taches(liste)` libère, pour chaque tâche, son texte et son maillon, une seule fois chacun. Elle accepte la liste vide.',
          codeDepart: C`#include <stdio.h>
#include <stdlib.h>
#include <string.h>

${TACHE}
${COPIER_CHAINE}

${NOUVELLE_TACHE}

${AJOUTER_TACHE}

void liberer_taches(Tache *liste)
{
    /* À compléter */
}

int main(void)
{
    Tache *liste = NULL;

    liste = ajouter_tache(liste, "Pain");
    liste = ajouter_tache(liste, "Lait");
    liberer_taches(liste);
    liste = NULL;
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            verifierFonctions(
              TACHES_TEST,
              [3, 1, 0].map((n) => ({
                code: C`const char *textes[3] = {"Pain", "Lait", "Café"};
Tache *l = ldc_taches(textes, ` + `${n});\nliberer_taches(l);\n` + C`printf("%d bloc(s) encore réservé(s), %d free invalide(s)\n", ldc_blocs, ldc_invalides);`,
                attendu: '0 bloc(s) encore réservé(s), 0 free invalide(s)',
                cas: n === 0 ? 'liberer_taches(NULL) (liste vide)' : `liberer_taches sur une liste de ${n} tâche(s)`,
              })),
            ),
          ),
          indices: [
            'Reprenez la boucle de `liberer_liste` : `Tache *suivante = t->suivante;` avant toute libération.',
            'Dans la boucle, libérez le texte de la tâche avant son maillon, puis passez à la tâche suivante.',
          ],
          solution: LIBERER_TACHES,
        },
        {
          texte: `Toutes les pièces sont prêtes. Il reste à les relier dans \`main\`.

Pour lire les saisies, le programme contient deux fonctions toutes faites :

- \`lire_ligne(tampon, taille)\` lit une ligne entière, espaces compris, et retire le retour à la ligne final ;
- \`lire_entier()\` lit une ligne et la convertit en nombre entier.

La fonction \`nombre_taches(liste)\`, elle aussi fournie, renvoie le nombre de tâches : elle permet de vérifier un numéro avant de supprimer. Le choix 1 est déjà écrit. Complétez les autres :

- **2** : afficher les tâches ;
- **3** : demander \`Numéro : \`, puis marquer la tâche comme faite ; si ce numéro n'existe pas, afficher \`Numéro inconnu.\` ;
- **4** : demander \`Numéro : \`, puis supprimer la tâche ; si ce numéro n'existe pas, afficher \`Numéro inconnu.\` ;
- **0** : afficher \`Au revoir.\` ; la boucle s'arrête alors.

Après la boucle, libérez toute la liste. La vérification relance votre programme avec plusieurs suites de saisies, et contrôle qu'aucun bloc ne reste réservé à la fin.`,
          exigences:
            'Le menu traite les choix 1 à 4 et 0 comme dans la session d’exemple, affiche `Numéro inconnu.` pour un numéro qui n’existe pas, et libère toutes les tâches avant la fin du programme.',
          codeDepart: C`#include <stdio.h>
#include <stdlib.h>
#include <string.h>

${TACHE}
${COPIER_CHAINE}

${NOUVELLE_TACHE}

${AJOUTER_TACHE}

${AFFICHER_TACHES}

${MARQUER_FAITE}

${SUPPRIMER_TACHE}

${LIBERER_TACHES}

${NOMBRE_TACHES}

${LECTURE}

int main(void)
{
    Tache *liste = NULL;
    char tampon[100];
    int choix;

    printf("1 Ajouter  2 Afficher  3 Marquer faite  4 Supprimer  0 Quitter\n");
    do {
        printf("Choix : ");
        choix = lire_entier();
        switch (choix) {
        case 1:
            printf("Tâche : ");
            lire_ligne(tampon, sizeof tampon);
            liste = ajouter_tache(liste, tampon);
            break;
        /* Ajoutez ici les choix 2, 3, 4 et 0. */
        default:
            printf("Choix inconnu.\n");
        }
    } while (choix != 0);

    /* Libérez la liste ici. */
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            verifierProgramme([
              {
                entrees: ['1', 'Acheter du pain', '1', 'Réviser le chapitre 7', '3', '1', '2', '0'],
                attendu: `1 Ajouter  2 Afficher  3 Marquer faite  4 Supprimer  0 Quitter
Choix : 1
Tâche : Acheter du pain
Choix : 1
Tâche : Réviser le chapitre 7
Choix : 3
Numéro : 1
Choix : 2
1. [x] Acheter du pain
2. [ ] Réviser le chapitre 7
Choix : 0
Au revoir.`,
              },
              {
                entrees: ['2', '1', 'Pain', '1', 'Lait', '1', 'Café', '4', '2', '2', '3', '5', '4', '7', '0'],
                attendu: `1 Ajouter  2 Afficher  3 Marquer faite  4 Supprimer  0 Quitter
Choix : 2
Aucune tâche.
Choix : 1
Tâche : Pain
Choix : 1
Tâche : Lait
Choix : 1
Tâche : Café
Choix : 4
Numéro : 2
Choix : 2
1. [ ] Pain
2. [ ] Café
Choix : 3
Numéro : 5
Numéro inconnu.
Choix : 4
Numéro : 7
Numéro inconnu.
Choix : 0
Au revoir.`,
              },
              {
                entrees: ['1', 'Une seule tâche', '4', '1', '2', '0'],
                attendu: `1 Ajouter  2 Afficher  3 Marquer faite  4 Supprimer  0 Quitter
Choix : 1
Tâche : Une seule tâche
Choix : 4
Numéro : 1
Choix : 2
Aucune tâche.
Choix : 0
Au revoir.`,
              },
            ]),
          ),
          indices: [
            'Déclarez `int numero;` au début de `main`. Chaque choix devient un `case` terminé par `break;`. Pour le choix 3, lisez le numéro avec `lire_entier()` ; `if (!marquer_faite(liste, numero))` permet ensuite d’afficher `Numéro inconnu.`.',
            'Pour le choix 4, vérifiez d’abord `numero < 1 || numero > nombre_taches(liste)` avant d’appeler `liste = supprimer_tache(liste, numero);`. Après la boucle, appelez `liberer_taches(liste);`.',
          ],
          solution: MENU,
          puzzle: false,
        },
      ],
    },
  ],
};

// ——— Chapitre 8 : projet final, le jeu de la vie ———

const jeuDeLaVie: Chapitre = {
  titre: 'Projet final : le jeu de la vie',
  pages: [
    {
      id: 'c-vie-grille',
      titre: 'Une grille en deux dimensions',
      outil: 'editeur',
      etapes: [
        {
          texte: `Le **jeu de la vie** a été imaginé par le mathématicien John Conway en 1970. Ce n'est pas un jeu au sens habituel : c'est une grille de cellules, vivantes ou mortes, qui évolue toute seule, de génération en génération, selon quelques règles très simples. De ces règles naissent des formes étonnantes : certaines clignotent, d'autres se déplacent à travers la grille.

\`\`\`texte
Génération 0        Génération 1
..........          ..........
..#.......          ..........
...#......          .#.#......
.###......          ..##......
..........          ..#.......
\`\`\`

Dans ce chapitre, vous allez le programmer en entier, une fonction par étape.

La grille est un **tableau à deux dimensions** : un tableau de lignes, chaque ligne étant un tableau de cases.

\`\`\`c
#define LIGNES 8
#define COLONNES 10

int grille[LIGNES][COLONNES];    /* 8 lignes de 10 cases */

grille[2][5] = 1;                /* ligne 2, colonne 5 */
\`\`\`

\`#define\` donne un nom à une constante : partout où le programme écrit \`LIGNES\`, le compilateur lit \`8\`. Pour changer la taille de la grille, une seule ligne est à modifier.

En mémoire, les lignes sont rangées les unes après les autres, sans espace entre elles :

\`\`\`texte
grille[0][0] … grille[0][9]   grille[1][0] … grille[1][9]   grille[2][0] …
└────────── ligne 0 ───────┘   └────────── ligne 1 ───────┘
\`\`\`

La case \`grille[l][c]\` se trouve donc à \`l * COLONNES + c\` cases du début du tableau. C'est pour faire ce calcul que le compilateur doit connaître le nombre de colonnes, y compris quand la grille est passée à une fonction :

\`\`\`c
void afficher_grille(int grille[LIGNES][COLONNES]);
\`\`\``,
        },
        {
          texte: `Vérifions ce calcul.`,
          qcm: {
            question: 'Avec `#define COLONNES 10`, combien de cases précèdent `grille[2][3]` en mémoire ?',
            choix: ['5', '23', '32'],
            bonne: 1,
            explication: 'Deux lignes complètes de 10 cases (20 cases), puis 3 cases dans la ligne 2 : 2 × 10 + 3 = 23.',
          },
        },
        {
          texte: `Dans le jeu, une case vaut 1 si la cellule est vivante et 0 si elle est morte. Pour parcourir toute la grille, on imbrique deux boucles : l'une sur les lignes, l'autre sur les colonnes.

\`\`\`c
for (int l = 0; l < LIGNES; l++) {
    for (int c = 0; c < COLONNES; c++) {
        /* grille[l][c] */
    }
}
\`\`\`

Écrivez \`afficher_grille(grille)\` : elle affiche la grille ligne par ligne, avec \`#\` pour une cellule vivante et \`.\` pour une cellule morte, et passe à la ligne à la fin de chaque ligne de la grille.`,
          exigences: '`afficher_grille(grille)` affiche `LIGNES` lignes de `COLONNES` caractères : `#` pour une case qui vaut 1, `.` pour une case qui vaut 0.',
          codeDepart: C`${ENTETE_VIE}
void afficher_grille(int grille[LIGNES][COLONNES])
{
    /* À compléter */
}

int main(void)
{
    int grille[LIGNES][COLONNES] = {0};

    grille[0][0] = 1;
    grille[2][3] = 1;
    grille[7][9] = 1;
    afficher_grille(grille);
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            verifierFonctions(GRILLES_TEST, [
              {
                code: C`const char *m[LIGNES] = ` + motifC(MIXTE) + C`;
int g[LIGNES][COLONNES];
ldc_charger(g, m);
afficher_grille(g);`,
                attendu: MIXTE,
                cas: 'une grille avec des cellules dans les quatre coins',
              },
              {
                code: C`const char *m[LIGNES] = ` + motifC(VIDE) + C`;
int g[LIGNES][COLONNES];
ldc_charger(g, m);
afficher_grille(g);`,
                attendu: VIDE,
                cas: 'une grille vide',
              },
            ]),
          ),
          indices: [
            'Reprenez les deux boucles de l’exemple. Dans la boucle intérieure, affichez `#` si `grille[l][c] == 1`, et `.` sinon.',
            'Le `printf("\\n");` se place après la boucle intérieure, mais dans la boucle extérieure : une fois par ligne de la grille.',
          ],
          solution: AFFICHER_GRILLE,
        },
        {
          texte: `Plutôt que de remplir la grille case par case, on peut la dessiner avec des chaînes, une par ligne :

\`\`\`c
${PLANEUR_C}\`\`\`

\`PLANEUR\` est un tableau de 8 chaînes (plus exactement, de 8 pointeurs sur des chaînes littérales). \`PLANEUR[l]\` est la chaîne de la ligne \`l\`, et \`PLANEUR[l][c]\` le caractère de la colonne \`c\`.

Écrivez \`charger_motif(grille, motif)\` : chaque case de la grille reçoit 1 si le caractère correspondant du motif est \`'#'\`, et 0 sinon. Toutes les cases doivent être écrites, y compris celles qui contenaient déjà une valeur.`,
          exigences:
            '`charger_motif(grille, motif)` met dans chaque case `grille[l][c]` la valeur 1 si `motif[l][c]` vaut `\'#\'`, et 0 sinon.',
          codeDepart: C`${ENTETE_VIE}
${PLANEUR_C}
${AFFICHER_GRILLE}

void charger_motif(int grille[LIGNES][COLONNES], const char *motif[LIGNES])
{
    /* À compléter */
}

int main(void)
{
    int grille[LIGNES][COLONNES] = {0};

    charger_motif(grille, PLANEUR);
    afficher_grille(grille);
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            verifierFonctions(
              GRILLES_TEST,
              [
                ['le planeur', PLANEUR],
                ['une grille avec des cellules dans les quatre coins', MIXTE],
                ['un motif vide', VIDE],
              ].map(([nom, m]) => ({
                code: C`const char *m[LIGNES] = ` + motifC(m as Motif) + C`;
int g[LIGNES][COLONNES];
for (int l = 0; l < LIGNES; l++) {
    for (int c = 0; c < COLONNES; c++) {
        g[l][c] = 7;
    }
}
charger_motif(g, m);
ldc_afficher(g);`,
                attendu: m as Motif,
                cas: `charger_motif avec ${nom as string}, sur une grille qui contenait d’autres valeurs (une case mal écrite s’affiche « ? »)`,
              })),
            ),
          ),
          indices: [
            'Reprenez les deux boucles imbriquées. Le caractère à examiner est `motif[l][c]`.',
            'Dans la boucle intérieure, un `if … else` qui teste `motif[l][c] == \'#\'` écrit 1 ou 0 dans `grille[l][c]`.',
          ],
          solution: CHARGER_MOTIF,
        },
      ],
    },
    {
      id: 'c-vie-regles',
      titre: 'Voisines et génération suivante',
      outil: 'editeur',
      etapes: [
        {
          texte: `À chaque génération, toutes les cellules évoluent en même temps, selon le nombre de leurs **voisines vivantes**. Les voisines d'une case sont les 8 cases qui l'entourent :

\`\`\`texte
(l-1, c-1)   (l-1, c)   (l-1, c+1)
(l,   c-1)   (l,   c)   (l,   c+1)
(l+1, c-1)   (l+1, c)   (l+1, c+1)
\`\`\`

Les règles sont les suivantes :

1. une cellule vivante qui a 2 ou 3 voisines vivantes reste en vie ;
2. une cellule vivante qui en a moins de 2 meurt d'isolement ; avec plus de 3, elle meurt d'étouffement ;
3. une cellule morte qui a exactement 3 voisines vivantes naît.

Au bord de la grille, certaines voisines n'existent pas : on les considère comme mortes. Il ne faut pas essayer de les lire. D'après la disposition en mémoire vue à la page précédente, \`grille[l][COLONNES]\` est en réalité la première case de la ligne suivante, et \`grille[-1][c]\` se trouve avant le début du tableau.`,
        },
        {
          texte: `Une question sur les bords.`,
          qcm: {
            question: 'Combien de voisines possède la case du coin en haut à gauche, `grille[0][0]` ?',
            choix: ['8', '5', '3'],
            bonne: 2,
            explication:
              'Seules `grille[0][1]`, `grille[1][0]` et `grille[1][1]` existent. Une case du bord, hors des coins, en a 5.',
          },
        },
        {
          texte: `Écrivez \`compter_voisins(grille, l, c)\`, qui renvoie le nombre de voisines vivantes de la case \`(l, c)\`. Deux boucles de -1 à 1 parcourent le carré de 3 × 3 cases centré sur elle :

\`\`\`c
for (int dl = -1; dl <= 1; dl++) {
    for (int dc = -1; dc <= 1; dc++) {
        /* la case examinée est (l + dl, c + dc) */
    }
}
\`\`\`

Deux sortes de cases de ce carré ne doivent pas être comptées : la case elle-même (\`dl\` et \`dc\` tous deux nuls), et celles qui sortent de la grille.`,
          exigences:
            '`compter_voisins(grille, l, c)` renvoie le nombre de cellules vivantes parmi les voisines de `(l, c)` qui existent dans la grille, sans compter la case elle-même.',
          codeDepart: C`${ENTETE_VIE}
${PLANEUR_C}
${AFFICHER_GRILLE}

${CHARGER_MOTIF}

int compter_voisins(int grille[LIGNES][COLONNES], int l, int c)
{
    /* À compléter */
    return 0;
}

int main(void)
{
    int grille[LIGNES][COLONNES];

    charger_motif(grille, PLANEUR);
    afficher_grille(grille);
    printf("Voisines de (2, 2) : %d\n", compter_voisins(grille, 2, 2));
    printf("Voisines de (0, 0) : %d\n", compter_voisins(grille, 0, 0));
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            verifierFonctions(GRILLES_TEST, [
              ...casVoisins('une grille pleine', PLEINE, [
                [4, 5],
                [0, 0],
                [0, 9],
                [7, 0],
                [7, 9],
                [0, 4],
                [5, 0],
                [3, 9],
                [7, 5],
              ]),
              ...casVoisins('le planeur', PLANEUR, [
                [2, 2],
                [3, 2],
                [4, 2],
                [0, 0],
              ]),
              ...casVoisins('une grille avec des cellules dans les quatre coins', MIXTE, [
                [0, 0],
                [0, 9],
                [7, 9],
                [7, 0],
                [4, 4],
                [1, 0],
                [6, 9],
              ]),
            ]),
          ),
          indices: [
            'Calculez la case examinée : `int vl = l + dl;` et `int vc = c + dc;`. Elle existe si `vl >= 0 && vl < LIGNES && vc >= 0 && vc < COLONNES`.',
            'Ajoutez `grille[vl][vc]` au compteur seulement si la case existe et si ce n’est pas la case `(l, c)` elle-même, c’est-à-dire si `dl` et `dc` ne sont pas tous deux nuls. Renvoyez le compteur après les deux boucles.',
          ],
          solution: COMPTER_VOISINS,
        },
        {
          texte: `Avant d'écrire la génération suivante, une remarque importante : toutes les cellules changent **en même temps**. Si l'on modifiait la grille au fur et à mesure du parcours, les cases déjà modifiées fausseraient le compte des suivantes.

Prenons trois cellules alignées, le « clignotant » :

\`\`\`texte
.....        .....
.....        ..#..
.###.  ──►   ..#..
.....        ..#..
.....        .....
\`\`\`

La cellule du centre a 2 voisines et survit ; celles des extrémités n'en ont qu'une et meurent ; au-dessus et au-dessous du centre, deux cases mortes ont 3 voisines et naissent.

Si l'on parcourait la grille ligne par ligne en la modifiant directement, la case au-dessus du centre naîtrait en premier. Juste après, sa voisine de droite compterait cette nouvelle cellule : 3 voisines au lieu de 2, et elle naîtrait à tort. Les erreurs s'enchaînent ensuite, et le résultat n'a plus rien d'un clignotant.

On calcule donc la nouvelle génération dans une **seconde grille**, en lisant uniquement l'ancienne.`,
        },
        {
          texte: `Écrivez \`generation_suivante(actuelle, suivante)\`. Pour chaque case, elle compte les voisines dans \`actuelle\` avec \`compter_voisins\`, applique les règles et écrit le résultat, 1 ou 0, dans \`suivante\`. La grille \`actuelle\` n'est pas modifiée.

Rappel des règles : une cellule vivante survit avec 2 ou 3 voisines ; une cellule morte naît avec exactement 3 voisines ; dans tous les autres cas, la case vaut 0.`,
          exigences:
            '`generation_suivante(actuelle, suivante)` écrit chaque case de `suivante` d’après les règles du jeu, en ne lisant que `actuelle`, qui reste inchangée.',
          codeDepart: C`${ENTETE_VIE}
${PLANEUR_C}
${AFFICHER_GRILLE}

${CHARGER_MOTIF}

${COMPTER_VOISINS}

void generation_suivante(int actuelle[LIGNES][COLONNES], int suivante[LIGNES][COLONNES])
{
    /* À compléter */
}

int main(void)
{
    int actuelle[LIGNES][COLONNES];
    int suivante[LIGNES][COLONNES] = {0};

    charger_motif(actuelle, PLANEUR);
    afficher_grille(actuelle);
    printf("\n");
    generation_suivante(actuelle, suivante);
    afficher_grille(suivante);
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            verifierFonctions(GRILLES_TEST, [
              casGeneration('le clignotant', CLIGNOTANT),
              casGeneration('le carré de 4 cellules (il ne change pas)', BLOC),
              casGeneration('le planeur', PLANEUR),
              casGeneration('une cellule isolée (elle meurt)', ISOLEE),
              casGeneration('des cellules contre les bords', BORDS),
              {
                code: C`const char *m[LIGNES] = ` + motifC(CLIGNOTANT) + C`;
int a[LIGNES][COLONNES];
int s[LIGNES][COLONNES];
ldc_charger(a, m);
generation_suivante(a, s);
ldc_afficher(a);`,
                attendu: CLIGNOTANT,
                cas: 'la grille actuelle après l’appel, qui doit rester inchangée',
              },
            ]),
          ),
          indices: [
            'Deux boucles imbriquées parcourent toutes les cases. Pour chacune, `int n = compter_voisins(actuelle, l, c);`.',
            'Appliquez ensuite les règles selon que `actuelle[l][c]` vaut 1 ou 0, et écrivez toujours le résultat dans `suivante[l][c]`. Une comparaison comme `(n == 3)` vaut directement 1 si elle est vraie, 0 sinon.',
          ],
          solution: GENERATION_SUIVANTE,
        },
      ],
    },
    {
      id: 'c-vie-programme',
      titre: 'Projet final : le programme complet',
      outil: 'editeur',
      etapes: [
        {
          texte: `Toutes les pièces sont là : \`charger_motif\`, \`compter_voisins\`, \`generation_suivante\`, ainsi que deux nouvelles fonctions toutes faites :

- \`copier_grille(source, destination)\` recopie une grille dans une autre ;
- \`afficher_generation(numero, grille)\` affiche \`Génération numero :\`, puis la grille, puis une ligne vide.

Écrivez \`main\` :

1. déclarez deux grilles, \`actuelle\` et \`suivante\`, et chargez le planeur dans \`actuelle\` ;
2. affichez \`Nombre de générations : \` et lisez un entier \`n\` ;
3. affichez la génération 0 ;
4. répétez \`n\` fois : calculez la génération suivante dans \`suivante\`, recopiez-la dans \`actuelle\`, puis affichez-la avec son numéro.`,
          exigences:
            'Le programme lit `n`, puis affiche avec `afficher_generation` les générations 0 à `n` du planeur, chacune calculée à partir de la précédente.',
          codeDepart: C`${ENTETE_VIE}
${PLANEUR_C}
${AFFICHER_GRILLE}

${CHARGER_MOTIF}

${COMPTER_VOISINS}

${GENERATION_SUIVANTE}

${COPIER_GRILLE}

int main(void)
{
    /* À compléter */
    return 0;
}
`,
          verifier: toutes(
            sansErreur(),
            verifierProgramme([4, 0, 1, 24].map((n) => ({ entrees: [String(n)], attendu: sortieVie(n) }))),
          ),
          indices: [
            'Après `charger_motif(actuelle, PLANEUR);`, lisez `n` avec `scanf`, puis appelez `afficher_generation(0, actuelle);`.',
            'Une boucle `for (int k = 1; k <= n; k++)` enchaîne les trois opérations de l’étape 4 : `generation_suivante`, `copier_grille`, puis `afficher_generation` avec le numéro `k`. Attention à l’ordre des grilles : `copier_grille(source, destination)`.',
          ],
          solution: C`int main(void)
{
    int actuelle[LIGNES][COLONNES];
    int suivante[LIGNES][COLONNES];
    int n;

    charger_motif(actuelle, PLANEUR);
    printf("Nombre de générations : ");
    scanf("%d", &n);
    afficher_generation(0, actuelle);
    for (int k = 1; k <= n; k++) {
        generation_suivante(actuelle, suivante);
        copier_grille(suivante, actuelle);
        afficher_generation(k, actuelle);
    }
    return 0;
}`,
        },
        {
          texte: `Bravo, votre jeu de la vie fonctionne ! Lancez-le avec 4 générations et observez le planeur.`,
          qcm: {
            question: 'Comparez les générations 0 et 4. Qu’est-il arrivé au planeur ?',
            choix: [
              'Il a disparu.',
              'Il a retrouvé sa forme de départ, décalé d’une case vers le bas et d’une case vers la droite.',
              'Il est revenu exactement à sa position de départ.',
            ],
            bonne: 1,
            explication:
              'Toutes les 4 générations, le planeur reprend sa forme en avançant d’une case en diagonale. Lancez le programme avec une vingtaine de générations : arrivé au bord, il ne peut plus avancer, car les cases hors de la grille comptent comme mortes, et il se fige en un carré de 4 cellules.',
          },
        },
        {
          texte: `Vous avez construit un programme complet, fonction par fonction, en vérifiant chaque pièce avant de l'assembler. C'est ainsi que l'on construit aussi les programmes plus grands.

Pour aller plus loin, en reprenant votre programme :

- **une grille sans bords** : la ligne au-dessus de la première est la dernière, et la colonne à gauche de la première est la dernière. L'opérateur \`%\` fait ce calcul : \`(l + dl + LIGNES) % LIGNES\`. Le planeur traverse alors la grille indéfiniment ;
- **d'autres motifs** : ajoutez un tableau de chaînes pour le clignotant, ou cherchez le « canon à planeurs » de Gosper, qui fabrique des planeurs sans fin (il demande une grille plus grande) ;
- **une taille choisie à l'exécution** : réservez la grille avec \`malloc(lignes * colonnes * sizeof(int))\` et accédez à la case \`(l, c)\` par \`grille[l * colonnes + c]\`, exactement comme le fait le compilateur pour un tableau à deux dimensions ;
- **un arrêt automatique** : comparez \`actuelle\` et \`suivante\`, et arrêtez la simulation quand plus rien ne change.`,
        },
      ],
    },
  ],
};

export const chapitresConstruire0708: Chapitre[] = [memoireDynamique, jeuDeLaVie];

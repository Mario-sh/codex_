import type { ContexteVerification, LangageCours, Scenario, Verdict, Verificateur } from './types';

/**
 * Briques de vérification réutilisées par toutes les leçons.
 * Chaque message d'échec doit dire précisément quoi regarder, sans donner la réponse.
 */

export const reussi: Verdict = { ok: true };
export const echec = (message?: string): Verdict => ({ ok: false, message });

/** Comparaison tolérante : fins de ligne Windows, espaces en fin de ligne, lignes vides au début et à la fin. */
export function normaliser(texte: string): string {
  return texte
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.trimEnd())
    .join('\n')
    .replace(/^\n+|\n+$/g, '');
}

export function lignes(texte: string): string[] {
  const n = normaliser(texte);
  return n === '' ? [] : n.split('\n');
}

function guillemets(texte: string): string {
  return `« ${texte} »`;
}

/** Explique la première différence entre ce qui est affiché et ce qui est attendu. */
export function decrireDifference(obtenu: string, attendu: string): string {
  const a = lignes(attendu);
  const o = lignes(obtenu);
  if (o.length === 0) return "Votre programme n'a rien affiché.";
  for (let i = 0; i < Math.max(a.length, o.length); i++) {
    if (a[i] === o[i]) continue;
    if (a[i] === undefined) return `Votre programme affiche une ligne en trop : ${guillemets(o[i])}.`;
    if (o[i] === undefined) return `Il manque une ligne à la fin : on attend encore ${guillemets(a[i])}.`;
    const prefixe = a.length > 1 ? `Ligne ${i + 1} : ` : '';
    if (a[i].toLowerCase() === o[i].toLowerCase()) {
      return `${prefixe}attention aux majuscules. On attend ${guillemets(a[i])}, vous affichez ${guillemets(o[i])}.`;
    }
    if (a[i].replace(/\s+/g, '') === o[i].replace(/\s+/g, '')) {
      return `${prefixe}les espaces ne correspondent pas. On attend ${guillemets(a[i])}, vous affichez ${guillemets(o[i])}.`;
    }
    return `${prefixe}on attend ${guillemets(a[i])}, votre programme affiche ${guillemets(o[i])}.`;
  }
  return '';
}

/**
 * Retire les commentaires et le contenu des chaînes de caractères,
 * pour chercher une instruction dans le code sans être trompé par un commentaire.
 */
export function codeUtile(code: string, langage: LangageCours): string {
  const python = langage === 'python';
  let resultat = '';
  let i = 0;
  while (i < code.length) {
    const c = code[i];
    const deux = code.slice(i, i + 2);
    if ((python && c === '#') || (!python && deux === '//') || (langage === 'php' && c === '#' && code[i + 1] !== '[')) {
      while (i < code.length && code[i] !== '\n') i++;
      continue;
    }
    if (!python && deux === '/*') {
      const fin = code.indexOf('*/', i + 2);
      i = fin === -1 ? code.length : fin + 2;
      resultat += ' ';
      continue;
    }
    if (c === '"' || c === "'" || (python && c === '`')) {
      const triple = python && code.slice(i, i + 3) === c.repeat(3);
      const fermeture = triple ? c.repeat(3) : c;
      i += fermeture.length;
      while (i < code.length && code.slice(i, i + fermeture.length) !== fermeture) {
        if (code[i] === '\\') i++;
        if (!triple && code[i] === '\n') break;
        i++;
      }
      i += fermeture.length;
      resultat += `${c}${c}`;
      continue;
    }
    resultat += c;
    i++;
  }
  return resultat;
}

export function derniereLigne(texte: string): string {
  const l = lignes(texte);
  return l[l.length - 1] ?? '';
}

/** Première erreur de compilation, sans le bruit (avertissements, notes). */
export function premiereErreurCompilation(diagnostics: string): string {
  const l = lignes(diagnostics);
  return l.find((x) => /\berror\b|erreur/i.test(x)) ?? l[0] ?? '';
}

// ——— Combinaisons ———

/** Toutes les vérifications, dans l'ordre : la première qui échoue donne son message. */
export function toutes(...verifs: Verificateur[]): Verificateur {
  return async (ctx) => {
    for (const v of verifs) {
      const r = await v(ctx);
      if (!r.ok) return r;
    }
    return reussi;
  };
}

/**
 * Vérification écrite à la main. La fonction renvoie :
 * - un message : échec, avec ce message ;
 * - false : échec silencieux (ex. l'élève a tapé une étape intermédiaire) ;
 * - null, undefined ou true : réussi.
 */
type Reponse = string | boolean | null | undefined;
export function regle(f: (ctx: ContexteVerification) => Reponse | Promise<Reponse>): Verificateur {
  return async (ctx) => {
    const r = await f(ctx);
    if (typeof r === 'string') return echec(r);
    return r === false ? echec() : reussi;
  };
}

// ——— Exécution ———

export const sansErreur =
  (message?: string): Verificateur =>
  (ctx) => {
    const issue = ctx.issue;
    if (!issue) return echec();
    if (issue.statut === 'arrete') {
      return echec(
        "Votre programme a été arrêté avant la fin. Exécutez-le jusqu'au bout (s'il attend une saisie, répondez dans la console) pour qu'il soit vérifié.",
      );
    }
    if (issue.statut === 'erreur-compilation') {
      return echec(
        message ??
          `Votre programme ne compile pas. Lisez la première erreur dans la console : ${guillemets(premiereErreurCompilation(ctx.erreur))}`,
      );
    }
    if (issue.statut === 'erreur') {
      return echec(
        message ??
          (ctx.langage === 'python'
            ? `Votre programme s'est arrêté sur une erreur. La dernière ligne en rouge dit ce qui ne va pas : ${guillemets(derniereLigne(ctx.erreur))}`
            : `Votre programme s'est arrêté sur une erreur${issue.message ? ` : ${issue.message}` : '.'}`),
      );
    }
    return reussi;
  };

export const sortieEgale =
  (attendu: string): Verificateur =>
  (ctx) =>
    normaliser(ctx.sortie) === normaliser(attendu) ? reussi : echec(decrireDifference(ctx.sortie, attendu));

export const sortieContient =
  (motif: string | RegExp, message: string): Verificateur =>
  (ctx) =>
    (typeof motif === 'string' ? ctx.sortie.includes(motif) : motif.test(ctx.sortie)) ? reussi : echec(message);

/** Cherche une instruction dans le code (hors commentaires et chaînes). */
export const codeUtilise =
  (motif: RegExp, message: string): Verificateur =>
  (ctx) =>
    motif.test(codeUtile(ctx.code, ctx.langage)) ? reussi : echec(message);

export const codeEvite =
  (motif: RegExp, message: string): Verificateur =>
  (ctx) =>
    motif.test(codeUtile(ctx.code, ctx.langage)) ? echec(message) : reussi;

/** Cherche dans le code brut (chaînes comprises). */
export const codeContient =
  (motif: RegExp, message: string): Verificateur =>
  (ctx) =>
    motif.test(ctx.code) ? reussi : echec(message);

// ——— Tests cachés ———

function correspond(texte: string, motif: string | RegExp): boolean {
  return typeof motif === 'string' ? texte.includes(motif) : motif.test(texte);
}

function decrireEntrees(entrees: string[] | undefined): string {
  if (!entrees?.length) return '';
  return ` quand on saisit ${entrees.map(guillemets).join(' puis ')}`;
}

/**
 * Relance le programme de l'élève, sans l'afficher, avec des saisies prédéfinies.
 * La sortie capturée ressemble à la console : chaque saisie y est recopiée, suivie d'un retour à la ligne.
 */
export function scenarios(liste: Scenario[]): Verificateur {
  return async (ctx) => {
    for (const s of liste) {
      const r = await ctx.executer(ctx.code, s.entrees ?? []);
      const quand = decrireEntrees(s.entrees);
      if (r.tropLong) return echec(`Votre programme ne s'arrête pas${quand}. Y aurait-il une boucle infinie ?`);
      if (r.saisiesEpuisees) {
        return echec(`Votre programme demande trop de saisies${quand} : il ne devrait en demander que ${s.entrees?.length ?? 0}.`);
      }
      if (r.issue.statut === 'erreur' || r.issue.statut === 'erreur-compilation') {
        const detail = ctx.langage === 'python' ? derniereLigne(r.erreur) : r.issue.statut === 'erreur' ? r.issue.message : '';
        return echec(`Votre programme s'arrête sur une erreur${quand}${detail ? ` : ${guillemets(detail)}` : '.'}`);
      }
      if (s.attendu !== undefined && normaliser(r.sortie) !== normaliser(s.attendu)) {
        return echec(`Test${quand} : ${decrireDifference(r.sortie, s.attendu)}`);
      }
      for (const motif of s.contient ?? []) {
        if (!correspond(r.sortie, motif)) {
          return echec(
            s.message ??
              `Test${quand} : votre programme devrait afficher ${guillemets(String(motif))}, mais il affiche ${guillemets(lignes(r.sortie).join(' / ') || 'rien')}.`,
          );
        }
      }
      for (const motif of s.evite ?? []) {
        if (correspond(r.sortie, motif)) {
          return echec(s.message ?? `Test${quand} : votre programme ne devrait pas afficher ${guillemets(String(motif))}.`);
        }
      }
    }
    return reussi;
  };
}

/**
 * Python : appelle les fonctions de l'élève et compare les valeurs renvoyées.
 * `attendu` est écrit comme Python l'afficherait avec repr() : 'Bonjour', 42, [1, 2], True…
 */
export function testsFonction(nom: string, cas: { appel: string; attendu: string }[]): Verificateur {
  return async (ctx) => {
    const harnais = `${ctx.code}

import json as __ldc_json
__ldc_resultats = []
for __ldc_appel in ${JSON.stringify(cas.map((c) => c.appel))}:
    try:
        __ldc_resultats.append(["ok", repr(eval(__ldc_appel))])
    except Exception as __ldc_e:
        __ldc_resultats.append([type(__ldc_e).__name__, str(__ldc_e)])
print("\\n@@LDC@@" + __ldc_json.dumps(__ldc_resultats))
`;
    const r = await ctx.executer(harnais, []);
    if (r.tropLong) return echec('Votre programme ne s\'arrête pas. Y aurait-il une boucle infinie ?');
    const repere = r.sortie.lastIndexOf('@@LDC@@');
    if (repere === -1) {
      return echec(`Votre programme s'arrête sur une erreur avant que ${nom}() puisse être testée : ${guillemets(derniereLigne(r.erreur))}`);
    }
    const resultats = JSON.parse(r.sortie.slice(repere + 7).trim()) as [string, string][];
    for (let i = 0; i < cas.length; i++) {
      const [statut, valeur] = resultats[i];
      const { appel, attendu } = cas[i];
      if (statut === 'NameError' && valeur.includes(`'${nom}'`)) {
        return echec(`Aucune fonction ${nom} n'a été trouvée. Vérifiez son nom (majuscules comprises) après def.`);
      }
      if (statut !== 'ok') return echec(`${appel} provoque une erreur : ${statut}: ${valeur}`);
      if (valeur !== attendu) {
        const oubliReturn = valeur === 'None' ? ' Avez-vous oublié return ?' : '';
        return echec(`${appel} devrait renvoyer ${attendu}, mais votre fonction renvoie ${valeur}.${oubliReturn}`);
      }
    }
    return reussi;
  };
}

/**
 * C : la « moulinette ». Le main de l'élève est mis de côté, un programme de test
 * appelle ses fonctions, et chaque ligne affichée est comparée à celle attendue.
 */
export function moulinette(options: { tests: string; attendu: string[]; cas: string[] }): Verificateur {
  return async (ctx) => {
    const source = `#define main ldc_main_eleve\n#line 1 "main.c"\n${ctx.code}\n#undef main\n${options.tests}`;
    const r = await ctx.executer(source, []);
    if (r.tropLong) return echec('Votre fonction ne se termine pas : il y a probablement une boucle infinie.');
    if (r.issue.statut === 'erreur-compilation') {
      return echec(`La moulinette ne parvient pas à compiler votre code : ${guillemets(premiereErreurCompilation(r.erreur))}`);
    }
    const obtenu = lignes(r.sortie);
    for (let i = 0; i < options.attendu.length; i++) {
      if (obtenu[i] !== options.attendu[i]) {
        const cas = options.cas[i] ?? `test ${i + 1}`;
        if (r.issue.statut === 'erreur' && obtenu[i] === undefined) {
          return echec(`Votre fonction provoque une erreur pendant le test ${cas}${r.issue.message ? ` : ${r.issue.message}` : '.'}`);
        }
        return echec(`Test ${cas} : on attend ${guillemets(options.attendu[i])}, votre fonction donne ${guillemets(obtenu[i] ?? 'rien')}.`);
      }
    }
    return reussi;
  };
}

/** C : fonctions interdites dans l'exercice (comme à la piscine). */
export function interdites(fonctions: string[], autorisees: string): Verificateur {
  return (ctx) => {
    const code = codeUtile(ctx.code, ctx.langage);
    const trouvee = fonctions.find((f) => new RegExp(`\\b${f}\\s*\\(`).test(code));
    return trouvee ? echec(`${trouvee}() est interdite dans cet exercice. Vous n'avez droit qu'à ${autorisees}.`) : reussi;
  };
}

// ——— PHP ———

/** Le texte visible d'une page HTML, espaces regroupés. */
export function texteDeHtml(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return (doc.body?.textContent ?? '').replace(/\s+/g, ' ').trim();
}

export const sansErreurPhp: Verificateur = (ctx) => {
  const erreur = ctx.erreur.trim() || (/<b>(Fatal error|Parse error|Warning)<\/b>/.test(ctx.sortie) ? texteDeHtml(ctx.sortie) : '');
  if (!erreur) return reussi;
  return echec(`PHP signale un problème : ${guillemets(lignes(erreur)[0] ?? erreur)}. Lisez le message : il indique la ligne concernée.`);
};

export const pageContient =
  (motif: string | RegExp, message: string): Verificateur =>
  (ctx) =>
    correspond(texteDeHtml(ctx.sortie), motif) ? reussi : echec(message);

export const htmlContient =
  (motif: RegExp, message: string): Verificateur =>
  (ctx) =>
    motif.test(ctx.sortie) ? reussi : echec(message);

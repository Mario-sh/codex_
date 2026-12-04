import { PHP, PHPRequestHandler } from '@php-wasm/universal';
import { loadWebRuntime } from '@php-wasm/web';
import type { MessageWorker } from '../types';
import { porteeWorker } from '../worker-scope';
import simulateurMysql from './mysql-simule.php?raw';

/**
 * Un vrai PHP 8.4 (compilé en WebAssembly) qui joue le rôle de serveur web :
 * les fichiers du projet de l'élève sont servis depuis /www, les formulaires,
 * $_GET / $_POST, les cookies et les sessions fonctionnent.
 */

const RACINE = '/www';
const DOSSIER_BASES = '/data/mysql';
// PHP-wasm inclut automatiquement tout fichier de ce dossier avant chaque script.
const PRECHARGEMENT = '/internal/shared/preload/mysql-simule.php';

export type Fichiers = Record<string, string>;
export type Bases = Record<string, Uint8Array>;

export interface ReponseHttp {
  statut: number;
  typeContenu: string;
  corps: string;
  erreurs: string;
  /** URL finale, après d'éventuelles redirections (header('Location: …')). */
  url: string;
  /** Le script a dépassé le délai maximal et a été arrêté (boucle infinie probable). */
  tropLong?: boolean;
}

type MessageEntrant =
  | { type: 'init'; bases: Bases }
  | { type: 'requete'; id: number; fichiers: Fichiers; methode: 'GET' | 'POST'; url: string; corps?: string }
  | { type: 'apercu-bases'; id: number }
  | { type: 'sql'; id: number; base: string | null; sql: string }
  | { type: 'nouvelle-session' };

export type MessagePhp =
  | MessageWorker
  | { type: 'reponse'; id: number; reponse: ReponseHttp }
  | { type: 'resultat'; id: number; json: string }
  | { type: 'bases'; bases: Bases };

const portee = porteeWorker<MessageEntrant, MessagePhp>();
const envoyer = (m: MessagePhp) => portee.postMessage(m);

let php: PHP;
let serveur: PHPRequestHandler;
let fichiersEcrits = new Set<string>();
let empreinteBases = '';

/**
 * L'élève écrit `new PDO('mysql:…')` : on le redirige vers la simulation MySQL.
 * En PHP, les noms de classes ignorent la casse : `new pdo(` et `NEW \Pdo (` sont aussi concernés.
 */
function brancherSimulation(source: string): string {
  return source.replace(/\bnew\s+\\?PDO\s*\(/gi, 'new \\MySQL_Simule\\PDO(');
}

function creerServeur() {
  serveur = new PHPRequestHandler({ php, documentRoot: RACINE, absoluteUrl: 'http://localhost' });
}

async function initialiser(bases: Bases) {
  envoyer({ type: 'progression', etape: 'Démarrage de PHP 8.4…', progression: null });
  php = new PHP(await loadWebRuntime('8.4'));
  php.mkdirTree(RACINE);
  php.mkdirTree(DOSSIER_BASES);
  php.mkdirTree('/internal/shared/preload');
  php.writeFile(PRECHARGEMENT, simulateurMysql);
  for (const [nom, contenu] of Object.entries(bases)) php.writeFile(`${DOSSIER_BASES}/${nom}`, contenu);
  empreinteBases = calculerEmpreinte();
  creerServeur();
  envoyer({ type: 'pret' });
}

function synchroniserFichiers(fichiers: Fichiers) {
  const nouveaux = new Set<string>();
  for (const [chemin, contenu] of Object.entries(fichiers)) {
    const complet = `${RACINE}/${chemin.replace(/^\/+/, '')}`;
    const dossier = complet.slice(0, complet.lastIndexOf('/'));
    if (dossier && !php.isDir(dossier)) php.mkdirTree(dossier);
    php.writeFile(complet, chemin.endsWith('.php') ? brancherSimulation(contenu) : contenu);
    nouveaux.add(complet);
  }
  for (const ancien of fichiersEcrits) if (!nouveaux.has(ancien) && php.fileExists(ancien)) php.unlink(ancien);
  fichiersEcrits = nouveaux;
}

function entete(entetes: Record<string, string[]>, nom: string): string | undefined {
  const cle = Object.keys(entetes).find((k) => k.toLowerCase() === nom);
  return cle ? entetes[cle][0] : undefined;
}

async function traiterRequete(m: Extract<MessageEntrant, { type: 'requete' }>): Promise<ReponseHttp> {
  synchroniserFichiers(m.fichiers);
  let url = m.url;
  // Le corps d'un formulaire arrive déjà encodé (a=1&b=2), ce qui garde les champs répétés (cases[]).
  let reponse = await serveur.request(
    m.methode === 'POST'
      ? { method: 'POST', url, body: m.corps ?? '', headers: { 'content-type': 'application/x-www-form-urlencoded' } }
      : { method: 'GET', url },
  );
  // Suivre les redirections, comme le ferait un navigateur.
  for (let i = 0; i < 10; i++) {
    const destination = entete(reponse.headers, 'location');
    if (!destination || reponse.httpStatusCode < 300 || reponse.httpStatusCode >= 400) break;
    const cible = new URL(destination, `http://localhost${url}`);
    url = cible.pathname + cible.search;
    reponse = await serveur.request({ method: 'GET', url });
  }
  return {
    statut: reponse.httpStatusCode,
    typeContenu: entete(reponse.headers, 'content-type') ?? 'text/html',
    corps: reponse.text,
    erreurs: reponse.errors,
    url,
  };
}

async function executerInterne(code: string): Promise<string> {
  const r = await php.run({ code });
  if (r.errors) console.warn('[PHP interne]', r.errors);
  return r.text;
}

function calculerEmpreinte(): string {
  if (!php.isDir(DOSSIER_BASES)) return '';
  return php
    .listFiles(DOSSIER_BASES)
    .map((nom) => {
      const octets = php.readFileAsBuffer(`${DOSSIER_BASES}/${nom}`);
      let h = 2166136261;
      for (let i = 0; i < octets.length; i++) h = Math.imul(h ^ octets[i], 16777619);
      return `${nom}:${octets.length}:${h >>> 0}`;
    })
    .join('|');
}

/** Après chaque exécution : si les bases ont changé, la page les sauvegarde (IndexedDB). */
function publierBasesSiModifiees() {
  const empreinte = calculerEmpreinte();
  if (empreinte === empreinteBases) return;
  empreinteBases = empreinte;
  const bases: Bases = {};
  for (const nom of php.listFiles(DOSSIER_BASES)) bases[nom] = php.readFileAsBuffer(`${DOSSIER_BASES}/${nom}`).slice();
  envoyer({ type: 'bases', bases });
}

portee.onmessage = async (event) => {
  const m = event.data;
  try {
    switch (m.type) {
      case 'init':
        await initialiser(m.bases);
        break;
      case 'requete':
        envoyer({ type: 'reponse', id: m.id, reponse: await traiterRequete(m) });
        publierBasesSiModifiees();
        break;
      case 'apercu-bases':
        envoyer({
          type: 'resultat',
          id: m.id,
          json: await executerInterne('<?php echo json_encode(\\MySQL_Simule\\panneauApercu(), JSON_INVALID_UTF8_SUBSTITUTE);'),
        });
        break;
      case 'sql': {
        const code = `<?php echo json_encode(\\MySQL_Simule\\panneauSql(${JSON.stringify(m.base)}, ${phpChaine(m.sql)}), JSON_INVALID_UTF8_SUBSTITUTE);`;
        envoyer({ type: 'resultat', id: m.id, json: await executerInterne(code) });
        publierBasesSiModifiees();
        break;
      }
      case 'nouvelle-session':
        creerServeur();
        break;
    }
  } catch (e) {
    if (m.type === 'init') envoyer({ type: 'echec-chargement', message: String(e) });
    else if (m.type === 'requete')
      envoyer({
        type: 'reponse',
        id: m.id,
        reponse: { statut: 500, typeContenu: 'text/plain', corps: '', erreurs: String(e), url: m.url },
      });
    else if (m.type === 'apercu-bases' || m.type === 'sql')
      envoyer({ type: 'resultat', id: m.id, json: JSON.stringify({ erreurInterne: String(e) }) });
  }
};

/** Chaîne PHP littérale sûre (syntaxe nowdoc, aucun caractère interprété). */
function phpChaine(texte: string): string {
  let marqueur = 'SQL_LDC';
  while (texte.includes(marqueur)) marqueur += '_';
  return `<<<'${marqueur}'\n${texte}\n${marqueur}\n`;
}

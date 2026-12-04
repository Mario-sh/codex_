import type { Chapitre, ContexteVerification, Verificateur } from '../types';
import { codeUtile, codeUtilise, regle, sansErreurPhp, texteDeHtml, toutes } from '../verifs';

/** Suite du parcours PHP : formulaires POST, sessions, requêtes préparées, application CRUD. */

// ——— Outils de vérification propres à ces chapitres ———

type ReponseHttp = Awaited<ReturnType<ContexteVerification['requete']>>;
type Ligne = Record<string, unknown>;

/** Interrompt une vérification : son message est montré à l'élève. */
class Echec extends Error {}

/**
 * Vérification en plusieurs requêtes cachées. La fonction renvoie un message (échec),
 * false (échec silencieux) ou null (réussi) ; les outils ci-dessous peuvent aussi lever un Echec.
 */
function scenario(f: (ctx: ContexteVerification) => Promise<string | false | null>): Verificateur {
  return regle(async (ctx) => {
    try {
      return await f(ctx);
    } catch (e) {
      if (e instanceof Echec) return e.message;
      throw e;
    }
  });
}

const g = (t: string) => `« ${t} »`;
const court = (t: string, max = 180) => (t.length > max ? `${t.slice(0, max)}…` : t);
const apostrophes = (t: string) => t.replace(/[’‘]/g, "'");

/** Ce que la page affiche, pour le citer dans un message. */
function affiche(r: ReponseHttp): string {
  const t = texteDeHtml(r.corps);
  return t ? g(court(t)) : 'une page vide';
}

const contient = (r: ReponseHttp, morceau: string) => apostrophes(texteDeHtml(r.corps)).includes(apostrophes(morceau));
const chemin = (r: ReponseHttp) => r.url.split('?')[0];
const nomPage = (r: ReponseHttp) => chemin(r).replace(/^\//, '');
const adresse = (page: string, params: Record<string, string>) => `${page}?${new URLSearchParams(params).toString()}`;

function decrireChamps(champs: Record<string, string>): string {
  return Object.entries(champs)
    .map(([nom, valeur]) => `${nom} ${valeur === '' ? 'vide' : valeur.trim() === '' ? "fait seulement d'espaces" : `= ${g(valeur)}`}`)
    .join(', ');
}

/** Premier message d'erreur de PHP dans une réponse (avertissement, erreur fatale…). */
function problemePhp(r: ReponseHttp): string | null {
  const m = /<b>(Warning|Fatal error|Parse error|Deprecated|Notice)<\/b>:([\s\S]*?)(?:<br\s*\/?>|$)/.exec(r.corps);
  if (m) return `${m[1]}: ${texteDeHtml(m[2])}`;
  const erreurs = r.erreurs.trim();
  return erreurs ? (erreurs.split('\n').find((l) => l.trim()) ?? erreurs).trim() : null;
}

function controler(r: ReponseHttp, quand: string): ReponseHttp {
  const p = problemePhp(r);
  if (p && /headers already sent|Cannot modify header|Session cannot be started after headers/i.test(p)) {
    throw new Echec(
      `${quand}, PHP refuse d'envoyer l'en-tête : ${g(court(p))}. \`header()\` et \`session_start()\` doivent être appelés avant tout affichage, même une ligne vide ou un espace placé avant \`<?php\`.`,
    );
  }
  if (p) throw new Echec(`${quand}, PHP signale un problème : ${g(court(p))}. Le message indique la ligne concernée.`);
  if (r.statut === 404) throw new Echec(`${quand}, le serveur répond que la page \`${nomPage(r)}\` est introuvable (erreur 404).`);
  return r;
}

const obtenir = async (ctx: ContexteVerification, url: string, quand: string) => controler(await ctx.requete('GET', url), quand);
const envoyer = async (ctx: ContexteVerification, url: string, champs: Record<string, string>, quand: string) =>
  controler(await ctx.requete('POST', url, new URLSearchParams(champs).toString()), quand);

const analyser = (html: string) => new DOMParser().parseFromString(html, 'text/html');
const texteElement = (e: Element) => (e.textContent ?? '').replace(/\s+/g, ' ').trim();

/** Valeur d'un champ de formulaire (attribut value, ou contenu d'un textarea) ; null s'il est absent. */
function valeurChamp(html: string, nom: string): string | null {
  const champ = analyser(html).querySelector(`[name="${nom}"]`);
  if (!champ) return null;
  return champ.tagName.toLowerCase() === 'textarea' ? (champ.textContent ?? '') : (champ.getAttribute('value') ?? '');
}

/** Cherche une instruction dans un fichier du projet (hors commentaires et chaînes). */
const fichierUtilise = (nom: string, motif: RegExp, message: string): Verificateur =>
  regle((ctx) => (motif.test(codeUtile(ctx.fichiers[nom] ?? '', 'php')) ? null : message));

/** Après header('Location: …'), le script doit s'arrêter. */
const exitApresRedirection = (nom: string): Verificateur =>
  regle((ctx) => {
    const code = ctx.fichiers[nom] ?? '';
    if (!/\bheader\s*\(\s*['"]\s*Location\s*:/i.test(code)) return `Aucune redirection trouvée dans \`${nom}\` : utilisez \`header('Location: …')\`.`;
    return /\bheader\s*\(\s*['"]\s*Location\s*:[^;]*;\s*(?:exit|die)\b/i.test(code)
      ? null
      : `Dans \`${nom}\`, ajoutez \`exit;\` juste après \`header('Location: …');\` : sans lui, le script continue de s'exécuter après la redirection.`;
  });

// ——— Base de données ———

/** Littéral SQL sûr pour la base simulée (qui lit les antislashs comme MySQL). */
const litteral = (v: string) => `'${v.replace(/\\/g, '\\\\').replace(/'/g, "''")}'`;

async function sql(ctx: ContexteVerification, base: string, requete: string): Promise<Ligne[]> {
  const r = await ctx.sql(base, requete);
  const erreur = r.resultats.find((x) => x.erreur)?.erreur;
  if (erreur) throw new Echec(`La base \`${base}\` ne répond pas comme prévu : ${g(court(erreur))}.`);
  return r.resultats[r.resultats.length - 1]?.lignes ?? [];
}

interface Contact {
  id: string;
  nom: string;
  telephone: string;
}

async function contacts(ctx: ContexteVerification, ordre = 'id'): Promise<Contact[]> {
  return (await sql(ctx, 'carnet', `SELECT id, nom, telephone FROM contacts ORDER BY ${ordre}`)).map((l) => ({
    id: String(l.id),
    nom: String(l.nom),
    telephone: String(l.telephone),
  }));
}

/** Affiche index.php (qui crée la base au premier lancement), puis vérifie que la table existe. */
async function preparerCarnet(ctx: ContexteVerification): Promise<void> {
  await obtenir(ctx, '/index.php', "À l'affichage de `index.php`");
  const r = await ctx.sql('carnet', 'SELECT COUNT(*) AS n FROM contacts');
  if (r.resultats[0]?.erreur) {
    throw new Echec("La table `contacts` de la base `carnet` est introuvable. `index.php` doit commencer par `require 'bdd.php';`, qui la crée au premier lancement.");
  }
}

async function ajouterContact(ctx: ContexteVerification, nom: string, telephone: string): Promise<string> {
  await sql(ctx, 'carnet', `INSERT INTO contacts (nom, telephone) VALUES (${litteral(nom)}, ${litteral(telephone)})`);
  const l = await sql(ctx, 'carnet', `SELECT id FROM contacts WHERE nom = ${litteral(nom)} ORDER BY id DESC LIMIT 1`);
  return String(l[0]?.id);
}

/** Les contacts de test ont tous un identifiant supérieur à ce repère. */
async function dernierId(ctx: ContexteVerification): Promise<number> {
  const l = await sql(ctx, 'carnet', 'SELECT MAX(id) AS m FROM contacts');
  return Number(l[0]?.m ?? 0);
}

async function effacerDepuis(ctx: ContexteVerification, repere: number): Promise<void> {
  await sql(ctx, 'carnet', `DELETE FROM contacts WHERE id > ${repere}`);
}

/** Remet les contacts de l'élève dans l'état noté avant le test. Renvoie true si quelque chose avait changé. */
async function restaurer(ctx: ContexteVerification, avant: Contact[]): Promise<boolean> {
  const actuels = new Map((await contacts(ctx)).map((c) => [c.id, c]));
  const corrections: string[] = [];
  for (const c of avant) {
    const a = actuels.get(c.id);
    if (!a) {
      corrections.push(`INSERT INTO contacts (id, nom, telephone) VALUES (${Number(c.id)}, ${litteral(c.nom)}, ${litteral(c.telephone)})`);
    } else if (a.nom !== c.nom || a.telephone !== c.telephone) {
      corrections.push(`UPDATE contacts SET nom = ${litteral(c.nom)}, telephone = ${litteral(c.telephone)} WHERE id = ${Number(c.id)}`);
    }
  }
  if (corrections.length) await sql(ctx, 'carnet', corrections.join(';\n'));
  return corrections.length > 0;
}

/** Les lignes d'un tableau HTML qui ont au moins deux cellules <td> : nom, puis téléphone. */
function lignesTableau(html: string): { nom: string; telephone: string }[] {
  return [...analyser(html).querySelectorAll('tr')]
    .map((tr) => [...tr.querySelectorAll('td')].map(texteElement))
    .filter((cellules) => cellules.length >= 2)
    .map(([nom, telephone]) => ({ nom, telephone }));
}

// ——— Fichiers de départ et solutions ———

const LIVRE_DEPART = `<h1>Livre d'or</h1>
<form method="get">
    <p><label>Pseudo : <input name="pseudo"></label></p>
    <p><label>Message : <textarea name="message"></textarea></label></p>
    <button>Envoyer</button>
</form>

<?php

?>
`;

const LIVRE_SOLUTION_1 = `<h1>Livre d'or</h1>
<form method="post">
    <p><label>Pseudo : <input name="pseudo"></label></p>
    <p><label>Message : <textarea name="message"></textarea></label></p>
    <button>Envoyer</button>
</form>

<?php
if (isset($_POST['pseudo'])) {
    echo 'Merci pour votre message, ' . htmlspecialchars($_POST['pseudo']);
}
?>
`;

const LIVRE_SOLUTION_2 = `<h1>Livre d'or</h1>
<?php if ($_SERVER['REQUEST_METHOD'] === 'POST'): ?>
    <p>Merci pour votre message, <?php echo htmlspecialchars($_POST['pseudo']); ?></p>
    <p><?php echo htmlspecialchars($_POST['message']); ?></p>
<?php else: ?>
    <form method="post">
        <p><label>Pseudo : <input name="pseudo"></label></p>
        <p><label>Message : <textarea name="message"></textarea></label></p>
        <button>Envoyer</button>
    </form>
<?php endif; ?>
`;

const INSCRIPTION_HAUT = `<?php
$nom = '';
$email = '';
$erreurs = [];
$inscrit = false;

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $nom = trim($_POST['nom'] ?? '');
    $email = trim($_POST['email'] ?? '');
`;

const INSCRIPTION_VERIFICATIONS = `    if ($nom === '') {
        $erreurs[] = 'Le nom est obligatoire.';
    }
    if ($email === '') {
        $erreurs[] = "L'adresse e-mail est obligatoire.";
    } elseif (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        $erreurs[] = "L'adresse e-mail n'est pas valide.";
    }
`;

const inscriptionBas = (valeurs: boolean) => `
    if (count($erreurs) === 0) {
        $inscrit = true;
    }
}
?>
<h1>Lettre d'information</h1>

<?php if ($inscrit): ?>
    <p>Merci <?php echo htmlspecialchars($nom); ?>, votre inscription est enregistrée.</p>
<?php else: ?>
    <?php foreach ($erreurs as $erreur): ?>
        <p class="erreur"><?php echo $erreur; ?></p>
    <?php endforeach; ?>

    <form method="post">
        <p><label>Nom : <input name="nom"${valeurs ? ' value="<?= htmlspecialchars($nom) ?>"' : ''}></label></p>
        <p><label>E-mail : <input name="email"${valeurs ? ' value="<?= htmlspecialchars($email) ?>"' : ''}></label></p>
        <button>S'inscrire</button>
    </form>
<?php endif; ?>
`;

const INSCRIPTION_DEPART = `${INSCRIPTION_HAUT}
    // Vérifiez les deux champs ici

${inscriptionBas(false)}`;
const INSCRIPTION_SOLUTION_1 = `${INSCRIPTION_HAUT}
${INSCRIPTION_VERIFICATIONS}${inscriptionBas(false)}`;
const INSCRIPTION_SOLUTION_2 = `${INSCRIPTION_HAUT}
${INSCRIPTION_VERIFICATIONS}${inscriptionBas(true)}`;

const redirectionIndex = (traitement: string) => `<?php
$nom = '';
$email = '';
$erreurs = [];

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $nom = trim($_POST['nom'] ?? '');
    $email = trim($_POST['email'] ?? '');

${INSCRIPTION_VERIFICATIONS}
    if (count($erreurs) === 0) {
${traitement}
    }
}
?>
<h1>Lettre d'information</h1>

<?php foreach ($erreurs as $erreur): ?>
    <p class="erreur"><?= $erreur ?></p>
<?php endforeach; ?>

<form method="post">
    <p><label>Nom : <input name="nom" value="<?= htmlspecialchars($nom) ?>"></label></p>
    <p><label>E-mail : <input name="email" value="<?= htmlspecialchars($email) ?>"></label></p>
    <button>S'inscrire</button>
</form>
`;

const MERCI = `<?php
$nom = $_GET['nom'] ?? '';
?>
<h1>Lettre d'information</h1>
<p>Merci <?= htmlspecialchars($nom) ?>, votre inscription est enregistrée.</p>
<p><a href="index.php">Inscrire une autre personne</a></p>
`;

const COMPTEUR_DEPART = `<?php
session_start();

?>
<h1>Compteur de visites</h1>
<p>Vous avez vu cette page … fois.</p>
`;

const COMPTEUR_SOLUTION_1 = `<?php
session_start();
$_SESSION['visites'] = ($_SESSION['visites'] ?? 0) + 1;
?>
<h1>Compteur de visites</h1>
<p>Vous avez vu cette page <?= $_SESSION['visites'] ?> fois.</p>
`;

const COMPTEUR_SOLUTION_2 = `<?php
session_start();
if (isset($_GET['raz'])) {
    unset($_SESSION['visites']);
}
$_SESSION['visites'] = ($_SESSION['visites'] ?? 0) + 1;
?>
<h1>Compteur de visites</h1>
<p>Vous avez vu cette page <?= $_SESSION['visites'] ?> fois.</p>
<p><a href="index.php?raz=1">Remettre à zéro</a></p>
`;

const panier = (ajout: string, affichage: string) => `<?php
session_start();
$catalogue = ['Pomme', 'Kiwi', 'Banane', 'Fraise'];
$_SESSION['panier'] = $_SESSION['panier'] ?? [];

if (isset($_GET['vider'])) {
    $_SESSION['panier'] = [];
}

${ajout}
?>
<h1>Primeur</h1>

<h2>Catalogue</h2>
<ul>
<?php foreach ($catalogue as $produit): ?>
    <li><?= $produit ?> : <a href="index.php?ajouter=<?= urlencode($produit) ?>">ajouter</a></li>
<?php endforeach; ?>
</ul>

<h2>Votre panier</h2>
<ul id="panier">
<?php
${affichage}
?>
</ul>
<p><a href="index.php?vider=1">Vider le panier</a></p>
`;

const PANIER_AFFICHAGE = `foreach ($_SESSION['panier'] as $article) {
    echo '<li>' . htmlspecialchars($article) . '</li>';
}`;
const PANIER_DEPART = panier("// 1. Ajoutez au panier le produit demandé dans $_GET['ajouter']\n", '// 2. Affichez un <li> par article du panier\n');
const PANIER_SOLUTION_1 = panier("if (isset($_GET['ajouter'])) {\n    $_SESSION['panier'][] = $_GET['ajouter'];\n}", PANIER_AFFICHAGE);
const PANIER_SOLUTION_2 = panier(
  "if (isset($_GET['ajouter']) && in_array($_GET['ajouter'], $catalogue)) {\n    $_SESSION['panier'][] = $_GET['ajouter'];\n}",
  PANIER_AFFICHAGE,
);

const ACCUEIL_MEMBRES = `<?php
session_start();
$utilisateur = $_SESSION['utilisateur'] ?? null;
?>
<h1>Accueil</h1>
<?php if ($utilisateur === null): ?>
    <p>Vous n'êtes pas connecté.</p>
    <p><a href="connexion.php">Se connecter</a></p>
<?php else: ?>
    <p>Connecté en tant que <?= htmlspecialchars($utilisateur) ?>.</p>
    <p><a href="compte.php">Mon compte</a> · <a href="deconnexion.php">Se déconnecter</a></p>
<?php endif; ?>
`;

const connexion = (traitement: string) => `<?php
session_start();

// Compte de démonstration : l'identifiant « demo » et l'empreinte du mot de passe « demo-1234 »
$comptes = [
    'demo' => '$2y$10$DheAB25GpjrAyvCbLV7Ldu5OG.JUWj8KduTKv2loGMIr1GAbkK7Ny',
];
$erreur = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $identifiant = $_POST['identifiant'] ?? '';
    $motDePasse = $_POST['mot_de_passe'] ?? '';

${traitement}
}
?>
<h1>Connexion</h1>
<?php if ($erreur !== ''): ?>
    <p class="erreur"><?= $erreur ?></p>
<?php endif; ?>
<form method="post">
    <p><label>Identifiant : <input name="identifiant"></label></p>
    <p><label>Mot de passe : <input type="password" name="mot_de_passe"></label></p>
    <button>Se connecter</button>
</form>
<p><a href="index.php">Retour à l'accueil</a></p>
`;

const CONNEXION_SOLUTION = connexion(`    if (isset($comptes[$identifiant]) && password_verify($motDePasse, $comptes[$identifiant])) {
        $_SESSION['utilisateur'] = $identifiant;
        header('Location: index.php');
        exit;
    }
    $erreur = 'Identifiant ou mot de passe incorrect.';`);

const DECONNEXION_SOLUTION = `<?php
session_start();
$_SESSION = [];
session_destroy();
header('Location: index.php');
exit;
`;

const compte = (protection: string) => `<?php
session_start();

${protection}
?>
<h1>Mon compte</h1>
<p>Bienvenue dans votre espace, <?= htmlspecialchars($_SESSION['utilisateur'] ?? '') ?>.</p>
<p>Numéro d'adhérent : 000123</p>
<p><a href="index.php">Accueil</a> · <a href="deconnexion.php">Se déconnecter</a></p>
`;

const COMPTE_SOLUTION = compte(`if (!isset($_SESSION['utilisateur'])) {
    header('Location: connexion.php');
    exit;
}`);

const JOURNAL_BDD = `<?php
// Connexion à la base « journal », créée et remplie au premier lancement.
// Vous n'avez pas besoin de modifier ce fichier.
$pdo = new PDO('mysql:host=localhost;charset=utf8mb4', 'root', '');
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$pdo->exec('CREATE DATABASE IF NOT EXISTS journal');

$pdo = new PDO('mysql:host=localhost;dbname=journal;charset=utf8mb4', 'root', '');
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

$tables = $pdo->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN);
if (!in_array('articles', $tables)) {
    $pdo->exec('CREATE TABLE articles (
        id INT AUTO_INCREMENT PRIMARY KEY,
        titre VARCHAR(200) NOT NULL,
        publie TINYINT NOT NULL
    )');
    $pdo->exec("INSERT INTO articles (titre, publie) VALUES
        ('Débuter avec PHP', 1),
        ('Les formulaires en PHP', 1),
        ('Recettes de l''été', 1),
        ('Les sessions expliquées', 1),
        ('Brouillon : refonte du site', 0),
        ('Brouillon : tarifs de l''an prochain', 0)");
}
`;

const INJECTION_INDEX = `<?php
require 'bdd.php';
$recherche = $_GET['recherche'] ?? '';
?>
<h1>Le journal</h1>
<form method="get">
    <input name="recherche" value="<?= htmlspecialchars($recherche) ?>">
    <button>Rechercher</button>
</form>

<?php
// La recherche tapée est collée dans le texte de la requête.
$sql = "SELECT titre FROM articles WHERE publie = 1 AND titre LIKE '%" . $recherche . "%'";
echo '<p>Requête envoyée :</p><pre>' . htmlspecialchars($sql) . '</pre>';

$articles = $pdo->query($sql)->fetchAll(PDO::FETCH_ASSOC);
?>
<ul>
<?php foreach ($articles as $article): ?>
    <li><?= htmlspecialchars($article['titre']) ?></li>
<?php endforeach; ?>
</ul>
`;

const rechercheIndex = (requete: string) => `<?php
require 'bdd.php';
$recherche = $_GET['recherche'] ?? '';

${requete}
?>
<h1>Le journal</h1>
<form method="get">
    <input name="recherche" value="<?= htmlspecialchars($recherche) ?>">
    <button>Rechercher</button>
</form>
<ul>
<?php foreach ($articles as $article): ?>
    <li><a href="article.php?id=<?= $article['id'] ?>"><?= htmlspecialchars($article['titre']) ?></a></li>
<?php endforeach; ?>
</ul>
`;

const RECHERCHE_DEPART = rechercheIndex(`// Requête vulnérable : remplacez-la par une requête préparée.
$sql = "SELECT id, titre FROM articles WHERE publie = 1 AND titre LIKE '%" . $recherche . "%'";
$articles = $pdo->query($sql)->fetchAll(PDO::FETCH_ASSOC);`);

const RECHERCHE_SOLUTION = rechercheIndex(`$requete = $pdo->prepare('SELECT id, titre FROM articles WHERE publie = 1 AND titre LIKE ?');
$requete->execute(['%' . $recherche . '%']);
$articles = $requete->fetchAll(PDO::FETCH_ASSOC);`);

const ARTICLE_DEPART = `<?php
require 'bdd.php';
$id = $_GET['id'] ?? 0;

// 1. Récupérez dans $article l'article publié qui a cet id.

?>
<p><a href="index.php">Tous les articles</a></p>
<?php
// 2. Affichez son titre dans un <h1>, ou « Article introuvable. »

?>
`;

const ARTICLE_SOLUTION = `<?php
require 'bdd.php';
$id = $_GET['id'] ?? 0;

$requete = $pdo->prepare('SELECT titre FROM articles WHERE id = :id AND publie = 1');
$requete->execute(['id' => $id]);
$article = $requete->fetch(PDO::FETCH_ASSOC);
?>
<p><a href="index.php">Tous les articles</a></p>
<?php if ($article): ?>
    <h1><?= htmlspecialchars($article['titre']) ?></h1>
<?php else: ?>
    <p>Article introuvable.</p>
<?php endif; ?>
`;

const CARNET_BDD = `<?php
// Connexion à la base « carnet », créée et remplie au premier lancement.
// Vous n'avez pas besoin de modifier ce fichier.
$pdo = new PDO('mysql:host=localhost;charset=utf8mb4', 'root', '');
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$pdo->exec('CREATE DATABASE IF NOT EXISTS carnet');

$pdo = new PDO('mysql:host=localhost;dbname=carnet;charset=utf8mb4', 'root', '');
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

$tables = $pdo->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN);
if (!in_array('contacts', $tables)) {
    $pdo->exec('CREATE TABLE contacts (
        id INT AUTO_INCREMENT PRIMARY KEY,
        nom VARCHAR(100) NOT NULL,
        telephone VARCHAR(20) NOT NULL
    )');
    $pdo->exec("INSERT INTO contacts (nom, telephone) VALUES
        ('Alice Martin', '06 12 34 56 78'),
        ('Bruno Petit', '07 98 76 54 32'),
        ('Chloé Durand', '01 23 45 67 89')");
}
`;

const LISTE_DEPART = `<?php
require 'bdd.php';

// Récupérez tous les contacts dans $contacts

?>
<h1>Carnet d'adresses</h1>
<table>
    <tr><th>Nom</th><th>Téléphone</th></tr>
<?php
// Une ligne <tr> par contact : le nom, puis le téléphone

?>
</table>
`;

/** La liste des contacts, avec les cellules supplémentaires de chaque étape du chapitre. */
const liste = (options: { ordre: boolean; ajout?: boolean; colonnes?: string[]; enTetes?: string }) => `<?php
require 'bdd.php';

$contacts = $pdo->query('SELECT id, nom, telephone FROM contacts${options.ordre ? ' ORDER BY nom' : ''}')->fetchAll(PDO::FETCH_ASSOC);
?>
<h1>Carnet d'adresses</h1>
${options.ajout ? '<p><a href="ajouter.php">Ajouter un contact</a></p>\n' : ''}<table>
    <tr><th>Nom</th><th>Téléphone</th>${options.enTetes ?? ''}</tr>
<?php foreach ($contacts as $contact): ?>
    <tr>
        <td><?= htmlspecialchars($contact['nom']) ?></td>
        <td><?= htmlspecialchars($contact['telephone']) ?></td>
${(options.colonnes ?? []).map((c) => `        ${c}\n`).join('')}    </tr>
<?php endforeach; ?>
</table>
`;

const LIEN_MODIFIER = `<td><a href="modifier.php?id=<?= $contact['id'] ?>">Modifier</a></td>`;
const FORMULAIRE_SUPPRIMER = `<td>
            <form method="post" action="supprimer.php">
                <input type="hidden" name="id" value="<?= $contact['id'] ?>">
                <button>Supprimer</button>
            </form>
        </td>`;

const LISTE_SOLUTION_1 = liste({ ordre: false });
const LISTE_SOLUTION_2 = liste({ ordre: true });
const LISTE_AJOUT = liste({ ordre: true, ajout: true });
const LISTE_MODIFIER = liste({ ordre: true, ajout: true, colonnes: [LIEN_MODIFIER], enTetes: '<th></th>' });
const LISTE_SUPPRIMER = liste({ ordre: true, ajout: true, colonnes: [LIEN_MODIFIER, FORMULAIRE_SUPPRIMER], enTetes: '<th></th><th></th>' });

const ajouter = (traitement: string) => `<?php
require 'bdd.php';

$nom = '';
$telephone = '';
$erreur = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $nom = trim($_POST['nom'] ?? '');
    $telephone = trim($_POST['telephone'] ?? '');

${traitement}
}
?>
<h1>Nouveau contact</h1>
<?php if ($erreur !== ''): ?>
    <p class="erreur"><?= $erreur ?></p>
<?php endif; ?>
<form method="post">
    <p><label>Nom : <input name="nom" value="<?= htmlspecialchars($nom) ?>"></label></p>
    <p><label>Téléphone : <input name="telephone" value="<?= htmlspecialchars($telephone) ?>"></label></p>
    <button>Ajouter</button>
</form>
<p><a href="index.php">Retour à la liste</a></p>
`;

const AJOUTER_DEPART = ajouter('    // Insérez le contact, puis redirigez vers index.php\n');
const AJOUTER_SOLUTION_1 = ajouter(`    $requete = $pdo->prepare('INSERT INTO contacts (nom, telephone) VALUES (?, ?)');
    $requete->execute([$nom, $telephone]);
    header('Location: index.php');
    exit;`);
const AJOUTER_SOLUTION_2 = ajouter(`    if ($nom === '' || $telephone === '') {
        $erreur = 'Le nom et le téléphone sont obligatoires.';
    } else {
        $requete = $pdo->prepare('INSERT INTO contacts (nom, telephone) VALUES (?, ?)');
        $requete->execute([$nom, $telephone]);
        header('Location: index.php');
        exit;
    }`);

const modifier = (chargement: string, enregistrement: string) => `<?php
require 'bdd.php';

$id = $_GET['id'] ?? 0;
$nom = '';
$telephone = '';
$erreur = '';

${chargement}
${enregistrement}
?>
<h1>Modifier un contact</h1>
<?php if ($erreur !== ''): ?>
    <p class="erreur"><?= $erreur ?></p>
<?php endif; ?>
<form method="post">
    <p><label>Nom : <input name="nom" value="<?= htmlspecialchars($nom) ?>"></label></p>
    <p><label>Téléphone : <input name="telephone" value="<?= htmlspecialchars($telephone) ?>"></label></p>
    <button>Enregistrer</button>
</form>
<p><a href="index.php">Retour à la liste</a></p>
`;

const MODIFIER_CHARGEMENT = `$requete = $pdo->prepare('SELECT nom, telephone FROM contacts WHERE id = ?');
$requete->execute([$id]);
$contact = $requete->fetch(PDO::FETCH_ASSOC);
if (!$contact) {
    exit('Contact introuvable.');
}
$nom = $contact['nom'];
$telephone = $contact['telephone'];
`;

const MODIFIER_DEPART = modifier(
  `// Récupérez le contact qui a cet id.
// S'il n'existe pas : « Contact introuvable. », puis exit.
// Sinon : rangez ses valeurs dans $nom et $telephone.
`,
  '',
);
const MODIFIER_SOLUTION_1 = modifier(MODIFIER_CHARGEMENT, '');
const MODIFIER_SOLUTION_2 = modifier(
  MODIFIER_CHARGEMENT,
  `if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $nom = trim($_POST['nom'] ?? '');
    $telephone = trim($_POST['telephone'] ?? '');
    if ($nom === '' || $telephone === '') {
        $erreur = 'Le nom et le téléphone sont obligatoires.';
    } else {
        $requete = $pdo->prepare('UPDATE contacts SET nom = ?, telephone = ? WHERE id = ?');
        $requete->execute([$nom, $telephone, $id]);
        header('Location: index.php');
        exit;
    }
}
`,
);

const SUPPRIMER_DEPART = `<?php
require 'bdd.php';

// Supprimez le contact, seulement si la requête est un POST.


// Puis, dans tous les cas, redirigez vers index.php.

`;

const SUPPRIMER_SOLUTION = `<?php
require 'bdd.php';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $requete = $pdo->prepare('DELETE FROM contacts WHERE id = ?');
    $requete->execute([$_POST['id'] ?? 0]);
}

header('Location: index.php');
exit;
`;

// ——— Vérifications réutilisées ———

const CAS_INSCRIPTION: { champs: Record<string, string>; attendus: string[]; absents: string[] }[] = [
  {
    champs: { nom: '', email: '' },
    attendus: ['Le nom est obligatoire.', "L'adresse e-mail est obligatoire."],
    absents: ["L'adresse e-mail n'est pas valide.", 'votre inscription est enregistrée'],
  },
  {
    champs: { nom: '   ', email: 'lea@exemple.fr' },
    attendus: ['Le nom est obligatoire.'],
    absents: ["L'adresse e-mail est obligatoire.", "L'adresse e-mail n'est pas valide.", 'votre inscription est enregistrée'],
  },
  {
    champs: { nom: 'Léa', email: 'lea.exemple.fr' },
    attendus: ["L'adresse e-mail n'est pas valide."],
    absents: ['Le nom est obligatoire.', "L'adresse e-mail est obligatoire.", 'votre inscription est enregistrée'],
  },
  {
    champs: { nom: 'Léa', email: 'lea@exemple.fr' },
    attendus: ['Merci Léa, votre inscription est enregistrée.'],
    absents: ['Le nom est obligatoire.', "L'adresse e-mail est obligatoire.", "L'adresse e-mail n'est pas valide."],
  },
];

const MOTIF_COMPTEUR = /Vous avez vu cette page (\d+) fois/;
function compteur(html: string): number | null {
  const m = MOTIF_COMPTEUR.exec(texteDeHtml(html));
  return m ? Number(m[1]) : null;
}

function articlesPanier(html: string): string[] | null {
  const liste = analyser(html).querySelector('#panier');
  return liste ? [...liste.querySelectorAll('li')].map(texteElement) : null;
}

async function remplirPanier(ctx: ContexteVerification, produits: string[]): Promise<string[]> {
  let r = await obtenir(ctx, '/index.php?vider=1', 'Au moment de vider le panier');
  for (const p of produits) r = await obtenir(ctx, adresse('/index.php', { ajouter: p }), `Lors de l'ajout de ${g(p)}`);
  const articles = articlesPanier(r.corps);
  if (articles === null) throw new Echec('La liste `<ul id="panier">` est introuvable dans la page.');
  return articles;
}

const DEMO = { identifiant: 'demo', mot_de_passe: 'demo-1234' };

async function seConnecter(ctx: ContexteVerification): Promise<void> {
  const r = await envoyer(ctx, '/connexion.php', DEMO, 'Lors de la connexion avec `demo` / `demo-1234`');
  if (chemin(r) !== '/index.php' || !contient(r, 'Connecté en tant que demo')) {
    throw new Echec(
      `Test de connexion avec l'identifiant « demo » et le mot de passe « demo-1234 » : la page attendue est l'accueil, avec « Connecté en tant que demo. ». La page obtenue est \`${nomPage(r)}\`, qui affiche ${affiche(r)}.`,
    );
  }
}

/** Les titres d'articles et leur état, pour comparer avec la page. */
async function articlesJournal(ctx: ContexteVerification): Promise<{ titre: string; publie: boolean }[]> {
  return (await sql(ctx, 'journal', 'SELECT titre, publie FROM articles')).map((l) => ({ titre: String(l.titre), publie: Number(l.publie) === 1 }));
}

function rechercheVisible(ctx: ContexteVerification): string | null {
  return new URL(ctx.url || '/', 'http://localhost').searchParams.get('recherche');
}

// ——— Les chapitres ———

export const chapitresPhpSuite: Chapitre[] = [
  {
    titre: 'Formulaires POST et validation',
    pages: [
      {
        id: 'formulaire-post',
        titre: 'Envoyer un formulaire en POST',
        outil: 'web',
        etapes: [
          {
            texte: `Jusqu'ici, vous avez utilisé la méthode \`get\` : les champs apparaissent dans l'adresse, comme \`index.php?pseudo=Sam\`. C'est pratique pour une recherche, dont l'adresse peut être gardée en favori ou partagée.

Pour un formulaire qui **envoie des données à enregistrer** (un message, une inscription, un mot de passe), on utilise la méthode \`post\`. Les champs voyagent alors dans le corps de la requête, et non dans l'adresse. PHP les range dans le tableau \`$_POST\` :

\`\`\`php
<form method="post">
    <input name="pseudo">
    <button>Envoyer</button>
</form>

<?php
if (isset($_POST['pseudo'])) {
    echo 'Bienvenue ' . htmlspecialchars($_POST['pseudo']);
}
?>
\`\`\`

Sans attribut \`action\`, le formulaire est envoyé à la page qui l'affiche.

Le livre d'or de \`index.php\` utilise encore \`get\`. Passez-le en \`post\`, puis complétez le bloc PHP du bas : quand un pseudo a été envoyé, affichez \`Merci pour votre message, \` suivi du pseudo, échappé avec \`htmlspecialchars()\`.`,
            exigences:
              'Le formulaire utilise `method="post"`. Après l\'envoi du pseudo « Sam », la page affiche « Merci pour votre message, Sam », avec le pseudo échappé.',
            fichiersDepart: { 'index.php': LIVRE_DEPART },
            verifier: toutes(
              sansErreurPhp,
              scenario(async (ctx) => {
                const accueil = await obtenir(ctx, '/index.php', "À l'affichage de la page, sans envoi");
                const form = analyser(accueil.corps).querySelector('form');
                if (!form) return 'La page ne contient plus de balise `<form>`.';
                if ((form.getAttribute('method') ?? '').toLowerCase() !== 'post') {
                  return 'Le formulaire est encore envoyé en GET : écrivez `method="post"` dans la balise `<form>`.';
                }
                if (contient(accueil, 'Merci pour votre message')) {
                  return "À la première visite, rien n'a encore été envoyé : la page ne devrait pas afficher « Merci pour votre message ». Vérifiez d'abord qu'un pseudo a été envoyé, avec `isset($_POST['pseudo'])`.";
                }
                const envoi = await envoyer(ctx, '/index.php', { pseudo: 'Sam', message: 'Bonjour' }, "Lors de l'envoi du pseudo « Sam »");
                if (!contient(envoi, 'Merci pour votre message, Sam')) {
                  return `Envoi du formulaire en POST avec le pseudo « Sam » : la page devrait afficher « Merci pour votre message, Sam », mais elle affiche ${affiche(envoi)}.`;
                }
                const parAdresse = await obtenir(ctx, '/index.php?pseudo=Sam', "À l'ouverture de `index.php?pseudo=Sam`");
                if (contient(parAdresse, 'Merci pour votre message')) {
                  return "Ouverture de `index.php?pseudo=Sam`, sans envoi du formulaire : la page ne devrait pas afficher « Merci pour votre message ». Lisez le pseudo dans `$_POST`, pas dans `$_GET`.";
                }
                const html = await envoyer(ctx, '/index.php', { pseudo: '<b>Sam</b>', message: 'Bonjour' }, "Lors de l'envoi du pseudo `<b>Sam</b>`");
                if (html.corps.includes('<b>Sam</b>')) {
                  return "Envoi du pseudo `<b>Sam</b>` : il s'affiche en gras, le HTML a été interprété. Échappez le pseudo avec `htmlspecialchars()`.";
                }
                return null;
              }),
            ),
            indices: [
              'Dans la balise `<form>`, remplacez `get` par `post`. Le champ se lit ensuite dans `$_POST`, et non plus dans `$_GET`.',
              "Le code PHP ressemble à l'exemple : `if (isset($_POST['pseudo'])) { … }`.",
              "Dans le `if` : `echo 'Merci pour votre message, ' . htmlspecialchars($_POST['pseudo']);`",
            ],
            fichier: 'index.php',
            solution: LIVRE_SOLUTION_1,
          },
          {
            texte: `La page reçoit maintenant deux sortes de requêtes : la première visite, en GET, et l'envoi du formulaire, en POST. La variable \`$_SERVER['REQUEST_METHOD']\` indique la méthode de la requête en cours, \`'GET'\` ou \`'POST'\` :

\`\`\`php
<?php if ($_SERVER['REQUEST_METHOD'] === 'POST'): ?>
    <p>Formulaire bien reçu.</p>
<?php else: ?>
    <form method="post">…</form>
<?php endif; ?>
\`\`\`

Cette écriture du \`if\`, avec \`:\`, \`else:\` et \`endif;\`, est pratique pour alterner entre PHP et HTML : chaque morceau de HTML reste lisible. Les boucles s'écrivent de la même façon : \`foreach (…): … endforeach;\`.

Modifiez la page : après l'envoi, le formulaire disparaît. À sa place, la page affiche \`Merci pour votre message, \` suivi du pseudo, puis le message dans un second paragraphe. Échappez le pseudo et le message.`,
            exigences:
              'En GET : le formulaire seul. En POST : « Merci pour votre message, Sam », puis le message envoyé, sans le formulaire. Pseudo et message sont échappés.',
            verifier: toutes(
              sansErreurPhp,
              scenario(async (ctx) => {
                const accueil = await obtenir(ctx, '/index.php', "À l'affichage de la page, sans envoi");
                if (!analyser(accueil.corps).querySelector('form')) return 'À la première visite (GET), la page doit afficher le formulaire, mais il est absent.';
                if (contient(accueil, 'Merci pour votre message')) {
                  return 'À la première visite (GET), la page ne doit afficher que le formulaire, pas encore « Merci pour votre message ».';
                }
                const champs = { pseudo: 'Sam', message: 'Très bon site' };
                const envoi = await envoyer(ctx, '/index.php', champs, "Lors de l'envoi du formulaire");
                if (!contient(envoi, 'Merci pour votre message, Sam')) {
                  return `Envoi du formulaire (${decrireChamps(champs)}) : la page devrait afficher « Merci pour votre message, Sam », mais elle affiche ${affiche(envoi)}.`;
                }
                if (!contient(envoi, 'Très bon site')) {
                  return `Envoi du formulaire (${decrireChamps(champs)}) : la page devrait aussi afficher le message « Très bon site ». Elle affiche ${affiche(envoi)}.`;
                }
                if (analyser(envoi.corps).querySelector('form')) {
                  return "Après l'envoi, le formulaire devrait disparaître : placez-le dans la partie `else:` du `if`.";
                }
                const html = await envoyer(ctx, '/index.php', { pseudo: 'Sam', message: '<i>Bravo</i>' }, "Lors de l'envoi du message `<i>Bravo</i>`");
                if (html.corps.includes('<i>Bravo</i>')) {
                  return "Envoi du message `<i>Bravo</i>` : il s'affiche en italique, le HTML a été interprété. Échappez aussi le message avec `htmlspecialchars()`.";
                }
                return null;
              }),
            ),
            indices: [
              "Placez tout ce qui suit le titre dans un `if (…): … else: … endif;` qui teste `$_SERVER['REQUEST_METHOD'] === 'POST'`.",
              'Le formulaire va dans la partie `else:`. Dans la partie POST, deux paragraphes `<p>`.',
              "Premier paragraphe : `<p>Merci pour votre message, <?php echo htmlspecialchars($_POST['pseudo']); ?></p>`. Le second affiche `$_POST['message']` de la même façon.",
            ],
            fichier: 'index.php',
            solution: LIVRE_SOLUTION_2,
          },
          {
            texte: `Une dernière question avant de passer à la vérification des champs.`,
            qcm: {
              question: 'Un formulaire est envoyé en POST. Que peut-on dire des valeurs reçues dans `$_POST` ?',
              choix: [
                "Elles sont sûres : elles n'apparaissent pas dans l'adresse, donc le visiteur ne peut pas les modifier.",
                "Elles viennent du navigateur, comme celles de `$_GET` : n'importe qui peut envoyer les valeurs de son choix, il faut les vérifier et les échapper.",
                "PHP les vérifie automatiquement avant qu'elles arrivent dans le script.",
              ],
              bonne: 1,
              explication:
                "POST évite seulement d'afficher les données dans l'adresse. Une requête POST se fabrique aussi facilement qu'une adresse : le serveur doit traiter `$_POST` avec la même méfiance que `$_GET`. C'est l'objet de la page suivante.",
            },
          },
        ],
      },
      {
        id: 'validation-formulaire',
        titre: "Valider les champs d'un formulaire",
        outil: 'web',
        etapes: [
          {
            texte: `Un formulaire peut arriver incomplet ou incorrect : un champ oublié, une adresse mal tapée, ou une requête envoyée sans passer par votre page. Avant d'utiliser les données, le serveur **vérifie chaque champ**.

Dans \`index.php\`, les deux champs sont déjà lus en haut du fichier, avec deux outils :

- \`$_POST['nom'] ?? ''\` donne le champ s'il existe, sinon une chaîne vide : pas d'avertissement si le champ manque ;
- \`trim()\` retire les espaces au début et à la fin : un nom fait seulement d'espaces devient vide.

La méthode habituelle : on range chaque problème dans un tableau \`$erreurs\`, et l'envoi n'est accepté que si ce tableau reste vide. \`$erreurs[] = …\` ajoute un élément à la fin du tableau. Quand deux cas s'excluent, on les enchaîne avec \`elseif\` :

\`\`\`php
if ($motDePasse === '') {
    $erreurs[] = 'Le mot de passe est obligatoire.';
} elseif (strlen($motDePasse) < 8) {
    $erreurs[] = 'Le mot de passe doit faire au moins 8 caractères.';
}
\`\`\`

Pour une adresse e-mail, PHP fournit un test tout prêt : \`filter_var($email, FILTER_VALIDATE_EMAIL)\` renvoie \`false\` si l'adresse n'est pas valide.

Complétez la vérification, à l'endroit du commentaire. Le formulaire doit produire exactement ces messages :

1. nom vide : \`Le nom est obligatoire.\`
2. e-mail vide : \`L'adresse e-mail est obligatoire.\`
3. e-mail rempli mais invalide : \`L'adresse e-mail n'est pas valide.\`

L'affichage des erreurs et du remerciement est déjà écrit en bas du fichier. Essayez votre formulaire avec des champs vides, puis avec des valeurs correctes.

> Les attributs HTML \`required\` ou \`type="email"\` font vérifier les champs par le navigateur avant l'envoi. C'est confortable pour le visiteur, mais cela ne remplace jamais la vérification par le serveur : une requête peut être envoyée sans passer par votre formulaire.`,
            exigences:
              'Les trois messages s\'affichent exactement dans les cas décrits, et seulement dans ces cas. Un envoi correct affiche « Merci …, votre inscription est enregistrée. »',
            fichiersDepart: { 'index.php': INSCRIPTION_DEPART },
            verifier: toutes(
              sansErreurPhp,
              scenario(async (ctx) => {
                for (const { champs, attendus, absents } of CAS_INSCRIPTION) {
                  const r = await envoyer(ctx, '/index.php', champs, `Lors de l'envoi du formulaire avec ${decrireChamps(champs)}`);
                  for (const attendu of attendus) {
                    if (!contient(r, attendu)) {
                      return `Envoi du formulaire avec ${decrireChamps(champs)} : la page devrait afficher ${g(attendu)}, mais elle affiche ${affiche(r)}.`;
                    }
                  }
                  for (const absent of absents) {
                    if (contient(r, absent)) return `Envoi du formulaire avec ${decrireChamps(champs)} : la page ne devrait pas afficher ${g(absent)}.`;
                  }
                }
                return null;
              }),
            ),
            indices: [
              "Un `if` par règle. Chacun ajoute son message au tableau : `$erreurs[] = 'Le nom est obligatoire.';`",
              "Pour l'e-mail : `if ($email === '') { … } elseif (!filter_var($email, FILTER_VALIDATE_EMAIL)) { … }`. Le `!` inverse le résultat : « si l'adresse n'est pas valide ».",
              'Les messages qui contiennent une apostrophe s\'écrivent entre guillemets doubles : `"L\'adresse e-mail est obligatoire."`.',
            ],
            fichier: 'index.php',
            solution: INSCRIPTION_SOLUTION_1,
            puzzle: false,
          },
          {
            texte: `Quand une erreur est signalée, le formulaire réapparaît… vide. Le visiteur doit tout retaper, même ce qui était correct.

Pour le préremplir, on remet la valeur reçue dans l'attribut \`value\` de chaque champ :

\`\`\`php
<input name="ville" value="<?= htmlspecialchars($ville) ?>">
\`\`\`

\`<?= … ?>\` est un raccourci pour \`<?php echo …; ?>\`, très pratique au milieu du HTML.

L'échappement est indispensable ici aussi : un nom qui contient un guillemet \`"\` fermerait l'attribut \`value\` avant la fin, et le reste du nom serait lu comme du HTML.

À la première visite, \`$nom\` et \`$email\` valent \`''\` (ce sont les premières lignes du fichier) : les champs sont donc vides.

Préremplissez les champs \`nom\` et \`email\` du formulaire.`,
            exigences: 'Après un envoi refusé, les champs `nom` et `email` contiennent ce qui avait été tapé, échappé avec `htmlspecialchars()`.',
            verifier: toutes(
              sansErreurPhp,
              scenario(async (ctx) => {
                const accueil = await obtenir(ctx, '/index.php', 'À la première visite');
                for (const champ of ['nom', 'email']) {
                  const v = valeurChamp(accueil.corps, champ);
                  if (v === null) return `Le champ \`${champ}\` est introuvable dans le formulaire.`;
                  if (v !== '') return `À la première visite, le champ \`${champ}\` devrait être vide. Il contient ${g(v)}.`;
                }
                const envoi = { nom: 'Léa "L." Martin', email: 'lea.exemple.fr' };
                const r = await envoyer(ctx, '/index.php', envoi, `Lors de l'envoi du nom ${g(envoi.nom)} avec une adresse invalide`);
                for (const [champ, attendu] of Object.entries(envoi)) {
                  const v = valeurChamp(r.corps, champ);
                  if (v === null) {
                    return `Envoi du formulaire avec une adresse invalide : il devrait réapparaître, mais le champ \`${champ}\` est introuvable.`;
                  }
                  if (v !== attendu) {
                    const coupe = v !== '' && attendu.startsWith(v);
                    return `Envoi du formulaire avec ${decrireChamps(envoi)} : le champ \`${champ}\` devrait contenir ${g(attendu)}, mais il ${v === '' ? 'est vide' : `contient ${g(v)}`}.${coupe ? " Le guillemet a fermé l'attribut `value` : échappez la valeur avec `htmlspecialchars()`." : ''}`;
                  }
                }
                return null;
              }),
            ),
            indices: [
              'Ajoutez un attribut `value="…"` à chacune des deux balises `<input>`.',
              '`<input name="nom" value="<?= htmlspecialchars($nom) ?>">`, et de même pour `email`.',
            ],
            fichier: 'index.php',
            solution: INSCRIPTION_SOLUTION_2,
            puzzle: false,
          },
        ],
      },
      {
        id: 'redirection-post',
        titre: 'Rediriger après un envoi',
        outil: 'web',
        etapes: [
          {
            texte: `Après un envoi en POST, la page affichée est la réponse à cette requête POST. Si le visiteur actualise la page, le navigateur propose de **renvoyer le formulaire** : l'inscription ou la commande serait enregistrée une seconde fois.

La solution habituelle s'appelle *Post/Redirect/Get*. Une fois l'envoi traité, le serveur ne renvoie pas de page, mais une **redirection** vers une autre adresse. Le navigateur charge alors cette adresse en GET : une actualisation recharge simplement cette page, sans renvoyer le formulaire.

En PHP, une redirection s'écrit avec \`header()\` :

\`\`\`php
header('Location: merci.php');
exit;
\`\`\`

- \`header()\` ajoute une ligne à l'en-tête de la réponse HTTP ; la ligne \`Location\` indique au navigateur où aller ;
- \`exit\` arrête le script tout de suite : la suite du fichier n'est pas exécutée.

> L'en-tête de la réponse est envoyé avant le contenu de la page. \`header()\` doit donc être appelé **avant tout affichage** : avant le moindre \`echo\`, et même avant une ligne vide ou un espace placé avant \`<?php\`. Sinon, PHP refuse avec l'avertissement *Cannot modify header information - headers already sent*. C'est pour cela que le traitement d'un formulaire se place tout en haut du fichier.

Le projet contient maintenant deux fichiers : \`index.php\`, le formulaire d'inscription de la page précédente, et \`merci.php\`, la page de remerciement.`,
            fichiersDepart: {
              'index.php': redirectionIndex('        // Redirigez vers merci.php ici\n'),
              'merci.php': MERCI,
            },
          },
          {
            texte: `Le nom du visiteur doit voyager dans l'adresse de \`merci.php\`. Or certains caractères y ont un sens particulier : \`&\` sépare deux paramètres, \`#\` introduit une ancre, que le navigateur n'envoie pas au serveur… \`urlencode()\` les transforme pour qu'ils soient transmis tels quels :

\`\`\`php
echo urlencode('Marc & Julie');   // Marc+%26+Julie
\`\`\`

\`merci.php\` est déjà écrite : elle lit \`$_GET['nom']\` et affiche le remerciement.

Dans \`index.php\`, quand il n'y a aucune erreur, redirigez vers \`merci.php?nom=…\` avec le nom encodé, puis arrêtez le script. Essayez avec le nom \`Marc & Julie\`.`,
            exigences:
              "Un envoi correct redirige vers `merci.php?nom=…`, avec le nom encodé par `urlencode()`, et `exit` suit la redirection. Un envoi avec une erreur reste sur `index.php`.",
            verifier: toutes(
              sansErreurPhp,
              scenario(async (ctx) => {
                const champs = { nom: 'Marc & Julie', email: 'marc.julie@exemple.fr' };
                const r = await envoyer(ctx, '/index.php', champs, "Lors de l'envoi d'un formulaire correct");
                if (chemin(r) !== '/merci.php') {
                  return `Envoi d'un formulaire correct (${decrireChamps(champs)}) : le navigateur devrait être redirigé vers \`merci.php\`, mais il est resté sur \`${nomPage(r)}\`, qui affiche ${affiche(r)}.`;
                }
                const attendu = 'Merci Marc & Julie, votre inscription est enregistrée.';
                if (!contient(r, attendu)) {
                  const coupe = /Merci Marc ?,/.test(texteDeHtml(r.corps));
                  return `Après la redirection, \`merci.php\` devrait afficher ${g(attendu)}, mais elle affiche ${affiche(r)}.${coupe ? ' Le nom a été coupé au `&` : encodez-le avec `urlencode()`.' : " Vérifiez que le nom est transmis dans l'adresse : `merci.php?nom=…`."}`;
                }
                const vide = await envoyer(ctx, '/index.php', { nom: '', email: '' }, "Lors de l'envoi du formulaire vide");
                if (chemin(vide) !== '/index.php') {
                  return "Envoi du formulaire vide : il ne devrait pas y avoir de redirection, `index.php` doit afficher les erreurs.";
                }
                if (!contient(vide, 'Le nom est obligatoire.')) {
                  return `Envoi du formulaire vide : la page devrait afficher « Le nom est obligatoire. », mais elle affiche ${affiche(vide)}.`;
                }
                return null;
              }),
              exitApresRedirection('index.php'),
            ),
            indices: [
              'La redirection se place à l\'endroit du commentaire, dans le `if` qui vérifie qu\'il n\'y a aucune erreur.',
              "L'adresse se construit par concaténation : `'merci.php?nom=' . urlencode($nom)`.",
              "Passez cette adresse à `header()`, après `Location: `, puis arrêtez le script avec `exit;`.",
            ],
            fichier: 'index.php',
            solution: redirectionIndex("        header('Location: merci.php?nom=' . urlencode($nom));\n        exit;"),
            puzzle: false,
          },
          {
            texte: 'Une question pour finir.',
            qcm: {
              question: "Pourquoi écrire `exit;` juste après `header('Location: …');` ?",
              choix: [
                'Sans `exit`, le navigateur ignore la redirection.',
                "`header()` n'arrête pas le script : sans `exit`, la suite du code s'exécute quand même, alors que le visiteur est redirigé.",
                '`exit` efface les données du formulaire.',
              ],
              bonne: 1,
              explication:
                "La redirection n'est qu'une ligne d'en-tête : PHP continue ensuite le script normalement. Sur une page réservée aux membres, oublier `exit` laisserait le script produire le contenu protégé, envoyé avec la redirection et lisible par qui ne la suit pas.",
            },
          },
        ],
      },
    ],
  },
  {
    titre: 'Les sessions',
    pages: [
      {
        id: 'sessions',
        titre: "Se souvenir d'un visiteur",
        outil: 'web',
        etapes: [
          {
            texte: `Chaque requête HTTP est indépendante : quand une page a fini de s'exécuter, PHP oublie tout. Pour reconnaître un visiteur d'une page à l'autre, on utilise une **session**.

\`\`\`php
<?php
session_start();
$_SESSION['prenom'] = 'Lina';
\`\`\`

- \`session_start()\` ouvre la session du visiteur, ou en crée une à sa première visite ;
- \`$_SESSION\` est un tableau conservé d'une requête à l'autre : ce qu'on y range sera encore là à la page suivante.

Les données restent sur le serveur. Le navigateur ne garde qu'un **identifiant de session**, dans un cookie nommé \`PHPSESSID\`, et le renvoie à chaque requête : c'est ainsi que PHP retrouve la bonne session.

> Comme \`header()\`, \`session_start()\` doit être appelé avant tout affichage, car il envoie ce cookie dans l'en-tête de la réponse. Placez-le tout en haut du fichier.

Écrivez un compteur de visites : à chaque affichage, \`$_SESSION['visites']\` augmente de 1, et la page affiche \`Vous avez vu cette page N fois.\`, avec le nombre à la place de N. Au tout premier affichage, \`$_SESSION['visites']\` n'existe pas encore : partez de 0 grâce à l'opérateur \`??\`, déjà utilisé pour lire les champs d'un formulaire.

Exécutez, puis actualisez plusieurs fois la page dans le navigateur simulé.

> La vérification affiche aussi la page en coulisse, dans la même session : le compteur peut donc avancer de plus d'une unité entre deux de vos actualisations.`,
            exigences: 'La page affiche « Vous avez vu cette page N fois. », et N augmente de 1 à chaque affichage.',
            fichiersDepart: { 'index.php': COMPTEUR_DEPART },
            verifier: toutes(
              sansErreurPhp,
              codeUtilise(/\bsession_start\s*\(/, 'Ouvrez la session avec `session_start()`, tout en haut du fichier.'),
              scenario(async (ctx) => {
                let premier = ctx.url === '/index.php' ? compteur(ctx.sortie) : null;
                if (premier === null) {
                  const r = await obtenir(ctx, '/index.php', "À l'affichage de la page");
                  premier = compteur(r.corps);
                  if (premier === null) {
                    return `La page devrait afficher « Vous avez vu cette page N fois. », avec un nombre à la place de N. Elle affiche ${affiche(r)}.`;
                  }
                }
                const r = await obtenir(ctx, '/index.php', "Au deuxième affichage de la page");
                const second = compteur(r.corps);
                if (second === null) {
                  return `La page devrait afficher « Vous avez vu cette page N fois. », avec un nombre à la place de N. Elle affiche ${affiche(r)}.`;
                }
                if (second !== premier + 1) {
                  return `Test avec deux affichages de la page à la suite : le compteur est passé de ${premier} à ${second}. Il devrait augmenter de 1 à chaque affichage.`;
                }
                return null;
              }),
            ),
            indices: [
              "Pour compter, une seule ligne suffit, juste après `session_start()` : elle ajoute 1 à `$_SESSION['visites']`.",
              "`$_SESSION['visites'] = ($_SESSION['visites'] ?? 0) + 1;`",
              "Dans le paragraphe, remplacez `…` par `<?= $_SESSION['visites'] ?>`.",
            ],
            fichier: 'index.php',
            solution: COMPTEUR_SOLUTION_1,
          },
          {
            texte: `Pour oublier une valeur de la session, on la supprime avec \`unset()\` :

\`\`\`php
unset($_SESSION['prenom']);
\`\`\`

Ajoutez sous le compteur un lien \`Remettre à zéro\` qui mène à \`index.php?raz=1\`. Quand la page reçoit ce paramètre, elle supprime le compteur **avant** de compter : elle affiche alors \`Vous avez vu cette page 1 fois.\``,
            exigences: '`index.php?raz=1` remet le compteur à zéro (la page affiche alors 1), et la page contient un lien vers cette adresse.',
            verifier: toutes(
              sansErreurPhp,
              scenario(async (ctx) => {
                const raz = await obtenir(ctx, '/index.php?raz=1', "À l'ouverture de `index.php?raz=1`");
                if (compteur(raz.corps) !== 1) {
                  return `Ouverture de \`index.php?raz=1\` : le compteur devrait repartir de zéro, et la page afficher « Vous avez vu cette page 1 fois. ». Elle affiche ${affiche(raz)}.`;
                }
                const suite = await obtenir(ctx, '/index.php', "À l'affichage suivant de `index.php`");
                if (compteur(suite.corps) !== 2) {
                  return `Affichage de \`index.php\` après la remise à zéro : le compteur devrait valoir 2. La page affiche ${affiche(suite)}.`;
                }
                const liens = [...analyser(suite.corps).querySelectorAll('a')].map((a) => a.getAttribute('href') ?? '');
                if (!liens.some((h) => /\?(?:.*&)?raz=1(?:&|$)/.test(h))) {
                  return 'La remise à zéro fonctionne. Ajoutez maintenant sous le compteur le lien `<a href="index.php?raz=1">Remettre à zéro</a>`.';
                }
                return null;
              }),
            ),
            indices: [
              "Testez le paramètre avec `isset($_GET['raz'])`, entre `session_start()` et la ligne qui compte.",
              "Si le paramètre est présent, supprimez le compteur avec `unset()`, comme dans l'exemple.",
              'Le lien se place dans le HTML, sous le paragraphe du compteur : `<a href="index.php?raz=1">Remettre à zéro</a>`.',
            ],
            fichier: 'index.php',
            solution: COMPTEUR_SOLUTION_2,
          },
          {
            texte: 'Une question sur le fonctionnement des sessions.',
            qcm: {
              question: 'Où sont conservées les valeurs rangées dans `$_SESSION` ?',
              choix: [
                'Dans un cookie, chez le visiteur.',
                "Sur le serveur. Le navigateur ne garde que l'identifiant de la session.",
                'Dans la base de données MySQL.',
              ],
              bonne: 1,
              explication:
                "Le visiteur ne peut donc pas modifier lui-même le contenu de sa session. C'est ce qui permet d'y ranger, par exemple, le nom de l'utilisateur connecté.",
            },
          },
        ],
      },
      {
        id: 'panier',
        titre: 'Un panier en session',
        outil: 'web',
        etapes: [
          {
            texte: `Une session peut contenir n'importe quelle valeur PHP, y compris un tableau. C'est ainsi que fonctionne un panier d'achat : la liste des articles choisis suit le visiteur de page en page.

\`\`\`php
$_SESSION['panier'] = $_SESSION['panier'] ?? [];   // panier vide au départ
$_SESSION['panier'][] = 'Pomme';                    // ajoute un article
echo count($_SESSION['panier']);                    // 1
\`\`\`

La boutique de \`index.php\` affiche un catalogue. Chaque lien « ajouter » envoie le produit choisi dans l'adresse, par exemple \`index.php?ajouter=Kiwi\`. Le lien « Vider le panier » fonctionne déjà.

Complétez le fichier :

1. si \`$_GET['ajouter']\` existe, ajoutez ce produit à la fin de \`$_SESSION['panier']\` ;
2. affichez le panier dans la liste \`<ul id="panier">\`, un \`<li>\` par article, avec son nom échappé.

> Ici, actualiser la page juste après un ajout ajoute de nouveau le produit, car l'adresse contient toujours \`?ajouter=…\`. Un vrai site utiliserait un formulaire POST suivi d'une redirection, comme au chapitre précédent.`,
            exigences:
              '`index.php?ajouter=Kiwi` ajoute « Kiwi » à la fin du panier. La liste `<ul id="panier">` contient un `<li>` par article, avec son nom seul, dans l\'ordre d\'ajout.',
            fichiersDepart: { 'index.php': PANIER_DEPART },
            verifier: toutes(
              sansErreurPhp,
              scenario(async (ctx) => {
                const produits = ['Pomme', 'Kiwi', 'Pomme'];
                const articles = await remplirPanier(ctx, produits);
                if (articles.join('|') !== produits.join('|')) {
                  return `Panier vidé, puis ouverture de \`index.php?ajouter=Pomme\`, \`index.php?ajouter=Kiwi\` et \`index.php?ajouter=Pomme\` : la liste du panier devrait contenir Pomme, Kiwi, Pomme. ${articles.length ? `Elle contient : ${articles.map(g).join(', ')}.` : 'Elle est vide.'}`;
                }
                return null;
              }),
            ),
            indices: [
              "Pour l'ajout : `if (isset($_GET['ajouter'])) { … }`, avec dans le `if` la ligne de l'exemple `$_SESSION['panier'][] = …;`.",
              "Pour l'affichage : `foreach ($_SESSION['panier'] as $article) { … }`, avec un `echo` qui produit `<li>…</li>`.",
              "`echo '<li>' . htmlspecialchars($article) . '</li>';` Le nom vient de l'adresse : il doit être échappé.",
            ],
            fichier: 'index.php',
            solution: PANIER_SOLUTION_1,
            puzzle: false,
          },
          {
            texte: `Les liens du catalogue ne proposent que quatre fruits… mais une adresse se modifie à la main. Essayez : tapez \`index.php?ajouter=Ordinateur\` dans la barre d'adresse du navigateur simulé, et un ordinateur entre dans votre panier de fruits.

Une donnée qui arrive du navigateur n'est jamais sûre, même quand elle provient d'un lien que vous avez écrit vous-même. Vérifiez-la avec \`in_array()\`, qui indique si une valeur figure dans un tableau :

\`\`\`php
in_array('Kiwi', $catalogue)         // true
in_array('Ordinateur', $catalogue)   // false
\`\`\`

N'ajoutez le produit au panier que s'il fait partie de \`$catalogue\`.`,
            exigences: 'Seuls les produits de `$catalogue` peuvent entrer dans le panier : `index.php?ajouter=Ordinateur` ne change rien.',
            verifier: toutes(
              sansErreurPhp,
              scenario(async (ctx) => {
                const articles = await remplirPanier(ctx, ['Ordinateur', 'Banane']);
                if (articles.includes('Ordinateur')) {
                  return "Ouverture de `index.php?ajouter=Ordinateur` : « Ordinateur » est entré dans le panier alors qu'il ne fait pas partie de `$catalogue`. Vérifiez le produit avec `in_array()`.";
                }
                if (articles.join('|') !== 'Banane') {
                  return `Panier vidé, puis ajout demandé pour « Ordinateur » et « Banane » : le panier devrait contenir seulement Banane. ${articles.length ? `Il contient : ${articles.map(g).join(', ')}.` : 'Il est vide.'}`;
                }
                return null;
              }),
            ),
            indices: [
              "Ajoutez une seconde condition au `if` de l'ajout, avec `&&`.",
              "`in_array()` reçoit d'abord la valeur cherchée, ici `$_GET['ajouter']`, puis le tableau dans lequel chercher, `$catalogue`.",
            ],
            fichier: 'index.php',
            solution: PANIER_SOLUTION_2,
            puzzle: false,
          },
        ],
      },
      {
        id: 'connexion',
        titre: 'Connexion et déconnexion',
        outil: 'web',
        etapes: [
          {
            texte: `Un site qui gère des comptes ne doit jamais stocker les mots de passe tels quels : si la base de données fuitait, tous les comptes seraient exposés. On stocke à la place une **empreinte** du mot de passe (un *hash*), calculée par \`password_hash()\` :

\`\`\`php
echo password_hash('demo-1234', PASSWORD_DEFAULT);
// $2y$… : une soixantaine de caractères, différents à chaque appel
\`\`\`

L'empreinte ne permet pas de retrouver le mot de passe. Pour vérifier un mot de passe tapé par l'utilisateur, on utilise \`password_verify()\` :

\`\`\`php
password_verify('demo-1234', $empreinte)   // true
password_verify('autre', $empreinte)       // false
\`\`\`

Dans ce projet, le site n'a qu'un compte de démonstration, rangé directement dans \`connexion.php\` : l'identifiant \`demo\`, avec l'empreinte du mot de passe \`demo-1234\`. Dans un vrai site, les comptes seraient dans une table de la base de données.

Le projet contient quatre fichiers :

- \`index.php\` : l'accueil, qui indique si vous êtes connecté ;
- \`connexion.php\` : le formulaire de connexion, à compléter ;
- \`deconnexion.php\` et \`compte.php\` : pour les étapes suivantes.`,
            fichiersDepart: {
              'index.php': ACCUEIL_MEMBRES,
              'connexion.php': connexion("    // Vérifiez l'identifiant et le mot de passe ici\n"),
              'deconnexion.php': '<?php\n// Déconnexion : à écrire dans une prochaine étape\n',
              'compte.php': compte('// Protection de la page : à écrire dans une prochaine étape\n'),
            },
          },
          {
            texte: `Pour savoir si une clé existe dans un tableau, utilisez \`isset()\` :

\`\`\`php
isset($comptes['demo'])      // true
isset($comptes['inconnu'])   // false
\`\`\`

Dans \`connexion.php\`, les champs envoyés sont déjà lus dans \`$identifiant\` et \`$motDePasse\`. Complétez le fichier :

1. si l'identifiant existe dans \`$comptes\` **et** que \`password_verify()\` accepte le mot de passe, rangez l'identifiant dans \`$_SESSION['utilisateur']\`, puis redirigez vers \`index.php\`, sans oublier \`exit\` ;
2. sinon, mettez dans \`$erreur\` le message \`Identifiant ou mot de passe incorrect.\`

Testez avec l'identifiant \`demo\` et le mot de passe \`demo-1234\`, puis avec un mauvais mot de passe.

> Le message d'erreur reste volontairement vague : en précisant « cet identifiant n'existe pas », le site aiderait quelqu'un à deviner les comptes existants.`,
            exigences:
              "Avec `demo` / `demo-1234` : `$_SESSION['utilisateur']` vaut `demo` et le navigateur est redirigé vers `index.php`. Sinon, la page affiche « Identifiant ou mot de passe incorrect. »",
            verifier: toutes(
              sansErreurPhp,
              fichierUtilise('connexion.php', /\bpassword_verify\s*\(/, 'Dans `connexion.php`, vérifiez le mot de passe avec `password_verify()`.'),
              scenario(async (ctx) => {
                const essais: [Record<string, string>, string][] = [
                  [{ identifiant: 'demo', mot_de_passe: 'mauvais' }, "l'identifiant « demo » et un mauvais mot de passe"],
                  [{ identifiant: 'inconnu', mot_de_passe: 'demo-1234' }, "un identifiant qui n'existe pas (« inconnu »)"],
                ];
                for (const [champs, cas] of essais) {
                  const r = await envoyer(ctx, '/connexion.php', champs, `Lors d'un test de connexion avec ${cas}`);
                  if (chemin(r) !== '/connexion.php') {
                    return `Test de connexion avec ${cas} : la connexion devrait échouer et rester sur \`connexion.php\`, mais le navigateur a été redirigé vers \`${nomPage(r)}\`.`;
                  }
                  if (!contient(r, 'Identifiant ou mot de passe incorrect.')) {
                    return `Test de connexion avec ${cas} : la page devrait afficher « Identifiant ou mot de passe incorrect. », mais elle affiche ${affiche(r)}.`;
                  }
                }
                const ok = await envoyer(ctx, '/connexion.php', DEMO, 'Lors de la connexion avec `demo` / `demo-1234`');
                if (chemin(ok) !== '/index.php') {
                  return `Test de connexion avec l'identifiant « demo » et le mot de passe « demo-1234 » : la connexion devrait réussir et rediriger vers \`index.php\`. La page est restée sur \`${nomPage(ok)}\` et affiche ${affiche(ok)}.`;
                }
                if (!contient(ok, 'Connecté en tant que demo')) {
                  return "La redirection fonctionne, mais l'accueil ne vous reconnaît pas : avant de rediriger, rangez l'identifiant dans `$_SESSION['utilisateur']`.";
                }
                return null;
              }),
              exitApresRedirection('connexion.php'),
            ),
            indices: [
              'La condition de réussite combine deux tests avec `&&` : l\'identifiant existe dans `$comptes`, et `password_verify()` accepte le mot de passe.',
              '`if (isset($comptes[$identifiant]) && password_verify($motDePasse, $comptes[$identifiant])) { … }`',
              "Dans le `if` : rangez `$identifiant` dans `$_SESSION['utilisateur']`, puis redirigez avec `header()` et `exit;`. Après le `if`, que l'on n'atteint qu'en cas d'échec grâce à `exit`, remplissez `$erreur`.",
            ],
            fichier: 'connexion.php',
            solution: CONNEXION_SOLUTION,
            puzzle: false,
          },
          {
            texte: `Pour déconnecter l'utilisateur, on vide sa session, puis on la détruit :

\`\`\`php
session_start();
$_SESSION = [];
session_destroy();
\`\`\`

\`session_start()\` reste nécessaire : on ne peut détruire que la session qu'on a ouverte.

Complétez \`deconnexion.php\` : videz et détruisez la session, puis redirigez vers \`index.php\`, sans oublier \`exit\`. Testez en vous connectant, puis en cliquant sur « Se déconnecter ».`,
            exigences: "Ouvrir `deconnexion.php` déconnecte l'utilisateur et redirige vers `index.php`, qui affiche « Vous n'êtes pas connecté. »",
            verifier: toutes(
              sansErreurPhp,
              scenario(async (ctx) => {
                await seConnecter(ctx);
                const r = await obtenir(ctx, '/deconnexion.php', "À l'ouverture de `deconnexion.php`");
                if (chemin(r) !== '/index.php') {
                  return `Connexion, puis ouverture de \`deconnexion.php\` : le navigateur devrait être redirigé vers \`index.php\`. Il est resté sur \`${nomPage(r)}\`.`;
                }
                if (!contient(r, "Vous n'êtes pas connecté.")) {
                  return `Après la déconnexion, l'accueil devrait afficher « Vous n'êtes pas connecté. », mais il affiche ${affiche(r)}. Videz \`$_SESSION\` et détruisez la session.`;
                }
                return null;
              }),
              exitApresRedirection('deconnexion.php'),
            ),
            indices: [
              'Le fichier commence par `session_start();`.',
              "Viennent ensuite les deux lignes de l'exemple, qui vident puis détruisent la session, et enfin la redirection vers `index.php`, suivie de `exit;`.",
            ],
            fichier: 'deconnexion.php',
            solution: DECONNEXION_SOLUTION,
          },
          {
            texte: `Dernière pièce : une page réservée aux membres. Au début de \`compte.php\`, si personne n'est connecté, on redirige vers le formulaire de connexion :

\`\`\`php
if (!isset($_SESSION['utilisateur'])) {
    header('Location: connexion.php');
    exit;
}
\`\`\`

Ici, \`exit\` est indispensable : sans lui, PHP continuerait le script et produirait quand même le contenu réservé.

Protégez \`compte.php\`. Vérifiez en vous déconnectant, puis en tapant \`compte.php\` dans la barre d'adresse du navigateur simulé.`,
            exigences: 'Sans connexion, `compte.php` redirige vers `connexion.php`. Une fois connecté, la page s\'affiche normalement.',
            verifier: toutes(
              sansErreurPhp,
              scenario(async (ctx) => {
                await obtenir(ctx, '/deconnexion.php', 'Lors de la déconnexion');
                const r = await obtenir(ctx, '/compte.php', "À l'ouverture de `compte.php` sans connexion");
                if (chemin(r) !== '/connexion.php') {
                  return `Déconnexion, puis ouverture de \`compte.php\` : le navigateur devrait être redirigé vers \`connexion.php\`. Il est resté sur \`${nomPage(r)}\`, qui affiche ${affiche(r)}.`;
                }
                await seConnecter(ctx);
                const c = await obtenir(ctx, '/compte.php', "À l'ouverture de `compte.php` après la connexion");
                if (chemin(c) !== '/compte.php' || !contient(c, 'Bienvenue dans votre espace, demo')) {
                  return `Ouverture de \`compte.php\` après la connexion : la page devrait afficher « Bienvenue dans votre espace, demo. ». La page obtenue est \`${nomPage(c)}\`, qui affiche ${affiche(c)}.`;
                }
                return null;
              }),
              exitApresRedirection('compte.php'),
            ),
            indices: [
              "Le test se place juste après `session_start()`, à l'endroit du commentaire.",
              "Recopiez tel quel le bloc `if` de l'exemple : `!isset(…)` est vrai quand personne n'est connecté.",
            ],
            fichier: 'compte.php',
            solution: COMPTE_SOLUTION,
          },
        ],
      },
    ],
  },
  {
    titre: 'Requêtes préparées et injection SQL',
    pages: [
      {
        id: 'injection-sql',
        titre: "L'injection SQL",
        outil: 'web',
        etapes: [
          {
            texte: `Ce journal en ligne affiche ses articles et propose une recherche. La table \`articles\` contient aussi des **brouillons**, que les visiteurs ne doivent pas voir : la requête ne garde que les articles où \`publie = 1\`. Le fichier \`bdd.php\` crée la base et ses articles au premier lancement.

Regardez dans \`index.php\` comment la requête est construite : le texte tapé par le visiteur est **collé** au milieu du SQL, par concaténation. Pour que vous puissiez l'observer, la page affiche la requête envoyée.

Exécutez la page, cherchez \`PHP\` et regardez la requête affichée. Cherchez ensuite \`l'été\`.`,
            exigences: 'Lancer la recherche `l\'été` dans la page.',
            fichiersDepart: { 'index.php': INJECTION_INDEX, 'bdd.php': JOURNAL_BDD },
            verifier: scenario(async (ctx) => {
              if (/SQLSTATE/.test(ctx.sortie + ctx.erreur)) return null;
              const recherche = rechercheVisible(ctx) ?? '';
              if (recherche.trim() === '') {
                return "La page est affichée, mais aucune recherche n'a encore été lancée. Dans le navigateur simulé, en bas, tapez `PHP` dans le champ, puis cliquez sur « Rechercher ». Cherchez ensuite `l'été`.";
              }
              if (/^php$/i.test(recherche.trim())) {
                return "Regardez la requête affichée sous le formulaire : le texte cherché s'y retrouve. Cherchez maintenant `l'été`.";
              }
              if (!recherche.includes("'")) {
                return `Vous avez cherché ${g(recherche)}. Pour la suite, la recherche doit contenir une apostrophe droite \`'\` : cherchez \`l'été\`.`;
              }
              return `La recherche ${g(recherche)} n'a pas provoqué d'erreur. Cherchez exactement \`l'été\`.`;
            }),
            indices: [
              'Tapez `l\'été` dans le champ de recherche de la page, puis cliquez sur « Rechercher ».',
              "L'apostrophe compte : utilisez l'apostrophe droite `'` du clavier.",
            ],
            solution: "l'été",
          },
          {
            texte: `La recherche provoque une erreur de syntaxe SQL. Voici la requête envoyée :

\`\`\`sql
SELECT titre FROM articles WHERE publie = 1 AND titre LIKE '%l'été%'
\`\`\`

L'apostrophe de \`l'été\` a **fermé la chaîne** SQL trop tôt. MySQL a ensuite tenté de lire \`été%'\` comme la suite de la requête, ce qui n'a aucun sens en SQL.

Si une apostrophe peut fermer la chaîne, le visiteur peut aussi écrire la suite de la requête à votre place. Cherchez exactement ce texte :

\`\`\`texte
' OR 1=1 #
\`\`\`

Regardez la requête obtenue, puis la liste des articles.`,
            exigences: "Lancer la recherche `' OR 1=1 #` et constater que les brouillons s'affichent.",
            verifier: scenario(async (ctx) => {
              const brouillons = (await articlesJournal(ctx)).filter((a) => !a.publie);
              if (brouillons.length === 0) {
                return "La table `articles` ne contient plus aucun brouillon (`publie = 0`). Ajoutez-en un depuis l'onglet **Base de données** pour voir l'effet de l'injection.";
              }
              const page = texteDeHtml(ctx.sortie);
              if (brouillons.some((a) => page.includes(a.titre))) return null;
              const recherche = rechercheVisible(ctx) ?? '';
              if (recherche.trim() === '') {
                return "La page est affichée, mais aucune recherche n'a encore été lancée. Dans le navigateur simulé, en bas, tapez exactement `' OR 1=1 #` dans le champ, puis cliquez sur « Rechercher ».";
              }
              return `La recherche ${g(recherche)} n'affiche aucun brouillon. Tapez exactement \`' OR 1=1 #\` : une apostrophe, puis \`OR 1=1\`, puis \`#\`.`;
            }),
            indices: [
              'Copiez le texte tel quel dans le champ de recherche : il commence par une apostrophe.',
              'Le `#` final compte : en MySQL, il commence un commentaire, et la fin de la requête est ignorée.',
            ],
            solution: "' OR 1=1 #",
          },
          {
            texte: 'Observez la requête affichée, puis répondez.',
            qcm: {
              question: 'Pourquoi les brouillons sont-ils apparus ?',
              choix: [
                'Le champ de recherche donne accès à toute la base de données.',
                'Le texte tapé a été collé dans la requête : l\'apostrophe a fermé la chaîne, et `OR 1=1` a rendu la condition toujours vraie.',
                'MySQL ignore la condition `publie = 1` quand la recherche contient des espaces.',
              ],
              bonne: 1,
              explication:
                "La requête est devenue `… WHERE publie = 1 AND titre LIKE '%' OR 1=1`, et `#` a mis la fin en commentaire. `AND` étant évalué avant `OR`, la condition se lit `(publie = 1 AND titre LIKE '%') OR 1=1` : comme `1=1` est toujours vrai, toutes les lignes sont renvoyées. C'est une **injection SQL**. Ici, elle révèle des brouillons ; ailleurs, la même faille permet de contourner une connexion, de lire des tables entières ou de modifier des données. La page suivante montre comment s'en protéger.",
            },
          },
        ],
      },
      {
        id: 'requetes-preparees',
        titre: 'Les requêtes préparées',
        outil: 'web',
        etapes: [
          {
            texte: `La protection consiste à ne **jamais** coller une donnée dans le texte d'une requête. Avec une **requête préparée**, on envoie d'abord la requête avec des emplacements vides, marqués par \`?\`, puis les valeurs à part :

\`\`\`php
$requete = $pdo->prepare('SELECT titre FROM articles WHERE id = ?');
$requete->execute([3]);
$articles = $requete->fetchAll(PDO::FETCH_ASSOC);
\`\`\`

- \`prepare()\` reçoit la requête, avec un \`?\` à la place de chaque valeur ;
- \`execute()\` reçoit un tableau avec les valeurs, dans l'ordre des \`?\`.

La base de données reçoit la valeur séparément : une apostrophe ou un \`#\` qu'elle contient restent de simples caractères, jamais du SQL. Ne mettez pas d'apostrophes autour du \`?\` : la base s'en occupe.

Réécrivez la recherche de \`index.php\` avec une requête préparée. Les \`%\` du \`LIKE\` font partie de la valeur : passez \`'%' . $recherche . '%'\` à \`execute()\`. Essayez ensuite les recherches \`l'été\` et \`' OR 1=1 #\`.`,
            exigences:
              "La recherche utilise `prepare()` puis `execute()`. Chercher `l'été` affiche « Recettes de l'été », et chercher `' OR 1=1 #` n'affiche aucun brouillon.",
            fichiersDepart: { 'index.php': RECHERCHE_DEPART, 'article.php': ARTICLE_DEPART, 'bdd.php': JOURNAL_BDD },
            verifier: toutes(
              sansErreurPhp,
              codeUtilise(/->\s*prepare\s*\(/, 'Préparez la requête avec `$pdo->prepare(…)`, au lieu de `query()`.'),
              codeUtilise(/->\s*execute\s*\(/, 'Envoyez la valeur de la recherche avec `->execute([…])`.'),
              scenario(async (ctx) => {
                await obtenir(ctx, '/index.php', "À l'affichage de la page");
                const tous = await articlesJournal(ctx);
                for (const recherche of ['PHP', "l'été", "' OR 1=1 #"]) {
                  const r = await obtenir(ctx, adresse('/index.php', { recherche }), `Lors de la recherche ${g(recherche)}`);
                  const attendus = (
                    await sql(ctx, 'journal', `SELECT titre FROM articles WHERE publie = 1 AND titre LIKE ${litteral(`%${recherche}%`)}`)
                  ).map((l) => String(l.titre));
                  const page = apostrophes(texteDeHtml(r.corps));
                  for (const { titre, publie } of tous) {
                    const present = page.includes(apostrophes(titre));
                    if (attendus.includes(titre) && !present) {
                      return `Recherche ${g(recherche)} : l'article ${g(titre)} devrait apparaître, mais la page affiche ${affiche(r)}.`;
                    }
                    if (!attendus.includes(titre) && present) {
                      return `Recherche ${g(recherche)} : l'article ${g(titre)} ne devrait pas apparaître${publie ? '' : ", c'est un brouillon"}.`;
                    }
                  }
                }
                return null;
              }),
            ),
            indices: [
              'Dans le texte de la requête, tout ce qui suit `LIKE` est remplacé par un seul `?`, sans apostrophes.',
              "`$requete = $pdo->prepare('SELECT id, titre FROM articles WHERE publie = 1 AND titre LIKE ?');`",
              "Exécutez-la avec `$requete->execute([…])`, en passant `'%' . $recherche . '%'`, puis rangez les lignes dans `$articles` avec `fetchAll()`, comme dans l'exemple.",
            ],
            fichier: 'index.php',
            solution: RECHERCHE_SOLUTION,
            puzzle: false,
          },
          {
            texte: `Les emplacements peuvent aussi porter un nom, précédé de \`:\`. Le tableau passé à \`execute()\` associe alors chaque nom à sa valeur :

\`\`\`php
$requete = $pdo->prepare('SELECT titre FROM articles WHERE id = :id');
$requete->execute(['id' => 3]);
$article = $requete->fetch(PDO::FETCH_ASSOC);
\`\`\`

Pour une seule ligne, \`fetch()\` remplace \`fetchAll()\` : il renvoie la ligne sous forme de tableau, ou \`false\` si la requête n'a rien trouvé.

Les titres de la liste sont des liens vers \`article.php?id=…\`. Complétez \`article.php\` :

1. récupérez l'article **publié** qui a cet \`id\`, avec une requête préparée ;
2. s'il existe, affichez son titre dans un \`<h1>\` ;
3. sinon, affichez \`Article introuvable.\`

Les valeurs fixes, écrites par vous, peuvent rester dans le texte de la requête (comme \`publie = 1\`) : seules les données venues de l'extérieur passent par des emplacements.`,
            exigences:
              '`article.php?id=…` affiche le titre d\'un article publié dans un `<h1>`. Pour un brouillon, un identifiant inconnu ou absent, la page affiche « Article introuvable. »',
            verifier: toutes(
              sansErreurPhp,
              fichierUtilise('article.php', /->\s*prepare\s*\(/, 'Dans `article.php`, récupérez l\'article avec une requête préparée : `prepare()` puis `execute()`.'),
              scenario(async (ctx) => {
                await obtenir(ctx, '/index.php', "À l'affichage de la liste des articles");
                const publies = await sql(ctx, 'journal', 'SELECT id, titre FROM articles WHERE publie = 1 ORDER BY id LIMIT 1');
                if (!publies.length) return "La table `articles` ne contient plus d'article publié : ajoutez-en un depuis l'onglet **Base de données**.";
                const id = String(publies[0].id);
                const titre = String(publies[0].titre);
                const r = await obtenir(ctx, `/article.php?id=${id}`, `À l'ouverture de \`article.php?id=${id}\``);
                const h1 = analyser(r.corps).querySelector('h1');
                if (!h1 || apostrophes(texteElement(h1)) !== apostrophes(titre)) {
                  return `Ouverture de \`article.php?id=${id}\` : la page devrait afficher le titre ${g(titre)} dans un \`<h1>\`. Elle affiche ${affiche(r)}.`;
                }
                if (contient(r, 'Article introuvable')) {
                  return `Ouverture de \`article.php?id=${id}\`, un article publié : la page ne devrait pas afficher « Article introuvable. ».`;
                }
                const essais: [string, string][] = [
                  ['/article.php?id=999999', "avec un identifiant qui n'existe pas"],
                  [adresse('/article.php', { id: "' OR 1=1 #" }), 'avec un identifiant qui contient du SQL'],
                  ['/article.php', 'sans identifiant'],
                ];
                const brouillons = await sql(ctx, 'journal', 'SELECT id, titre FROM articles WHERE publie = 0 ORDER BY id LIMIT 1');
                if (brouillons.length) {
                  essais.unshift([`/article.php?id=${String(brouillons[0].id)}`, `avec l'identifiant d'un brouillon (${g(String(brouillons[0].titre))})`]);
                }
                for (const [url, description] of essais) {
                  const x = await obtenir(ctx, url, `À l'ouverture de \`article.php\` ${description}`);
                  if (!contient(x, 'Article introuvable.')) {
                    return `Ouverture de \`article.php\` ${description} : la page devrait afficher « Article introuvable. », mais elle affiche ${affiche(x)}.`;
                  }
                }
                return null;
              }),
            ),
            indices: [
              'La requête : `SELECT titre FROM articles WHERE id = :id AND publie = 1`, préparée avec `prepare()`.',
              "`$requete->execute(['id' => $id]);` puis `$article = $requete->fetch(PDO::FETCH_ASSOC);`",
              "En bas, la structure `<?php if ($article): ?> … <?php else: ?> … <?php endif; ?>` : le `<h1>` avec `htmlspecialchars($article['titre'])` dans la première partie, le message dans la seconde.",
            ],
            fichier: 'article.php',
            solution: ARTICLE_SOLUTION,
          },
          {
            texte: 'Une question pour vérifier que la règle est claire.',
            qcm: {
              question: "Laquelle de ces lignes est protégée contre l'injection SQL ?",
              choix: [
                "`$pdo->query(\"SELECT * FROM membres WHERE nom = '$nom'\")`",
                "`$pdo->prepare(\"SELECT * FROM membres WHERE nom = '$nom'\")->execute()`",
                "`$pdo->prepare('SELECT * FROM membres WHERE nom = ?')->execute([$nom])`",
              ],
              bonne: 2,
              explication:
                "`prepare()` ne protège que si la donnée passe par un emplacement. Une variable glissée dans le texte de la requête reste injectable, que la requête soit préparée ou non.",
            },
          },
        ],
      },
    ],
  },
  {
    titre: 'Une application CRUD',
    pages: [
      {
        id: 'crud-liste',
        titre: "Un carnet d'adresses : la liste",
        outil: 'web',
        etapes: [
          {
            texte: `Dans ce chapitre, vous construisez un carnet d'adresses complet. Presque toutes les applications web reposent sur quatre opérations, désignées par le sigle **CRUD** :

- *Create*, ajouter un contact : \`INSERT\` ;
- *Read*, afficher les contacts : \`SELECT\` ;
- *Update*, modifier un contact : \`UPDATE\` ;
- *Delete*, supprimer un contact : \`DELETE\`.

Chaque opération aura sa page. La connexion à la base est commune à toutes : elle est rangée dans \`bdd.php\`, que chaque page charge avec \`require\`. Au premier lancement, ce fichier crée aussi la base \`carnet\` et sa table \`contacts\` (colonnes \`id\`, \`nom\` et \`telephone\`), avec trois contacts d'exemple.

\`\`\`php
require 'bdd.php';   // $pdo est maintenant disponible
\`\`\`

Commencez par la liste. Dans \`index.php\`, récupérez tous les contacts, puis affichez une ligne \`<tr>\` par contact : son nom dans une première cellule \`<td>\`, son téléphone dans une deuxième. Comme toujours, échappez ce que vous affichez.

Cette requête ne contient aucune donnée venue du visiteur : \`query()\` suffit.`,
            exigences:
              'Le tableau contient une ligne `<tr>` par contact de la table : le nom dans la première cellule `<td>`, le téléphone dans la deuxième, tous deux échappés.',
            fichiersDepart: { 'index.php': LISTE_DEPART, 'bdd.php': CARNET_BDD },
            verifier: toutes(
              sansErreurPhp,
              scenario(async (ctx) => {
                await preparerCarnet(ctx);
                const repere = await dernierId(ctx);
                const test = 'Test <b>Vérification</b>';
                await ajouterContact(ctx, test, '00 00 00 00 00');
                try {
                  const r = await obtenir(ctx, '/index.php', "À l'affichage de la liste");
                  if (r.corps.includes('<b>Vérification</b>')) {
                    return `Test avec un contact ajouté à la table sous le nom ${g(test)} : son nom s'affiche en gras, le HTML a été interprété. Échappez le nom et le téléphone avec \`htmlspecialchars()\`.`;
                  }
                  const lignes = lignesTableau(r.corps);
                  const attendus = await contacts(ctx);
                  for (const c of attendus) {
                    if (!lignes.some((l) => l.nom === c.nom && l.telephone === c.telephone)) {
                      return `Le contact ${g(c.nom)} (${c.telephone})${c.nom === test ? ', ajouté pour la vérification,' : ''} n'apparaît pas dans le tableau. Chaque contact doit avoir sa ligne \`<tr>\`, avec le nom dans la première cellule \`<td>\` et le téléphone dans la deuxième.${lignes.length === 0 ? " Pour l'instant, le tableau ne contient aucune ligne de contact." : ''}`;
                    }
                  }
                  if (lignes.length !== attendus.length) {
                    return `La table contient ${attendus.length} contacts, mais le tableau affiche ${lignes.length} lignes de contact.`;
                  }
                  return null;
                } finally {
                  await effacerDepuis(ctx, repere);
                }
              }),
            ),
            indices: [
              "En haut : `$contacts = $pdo->query('SELECT id, nom, telephone FROM contacts')->fetchAll(PDO::FETCH_ASSOC);`",
              'Dans le tableau, une boucle `foreach ($contacts as $contact): … endforeach;` produit une ligne `<tr>` à chaque tour.',
              "Chaque ligne : `<tr><td><?= htmlspecialchars($contact['nom']) ?></td><td><?= htmlspecialchars($contact['telephone']) ?></td></tr>`",
            ],
            fichier: 'index.php',
            solution: LISTE_SOLUTION_1,
          },
          {
            texte: `Les contacts s'affichent dans l'ordre où ils ont été ajoutés. Pour un carnet, l'ordre alphabétique est plus pratique. En SQL, \`ORDER BY\` trie le résultat :

\`\`\`sql
SELECT nom FROM contacts ORDER BY nom          -- de A à Z
SELECT nom FROM contacts ORDER BY nom DESC     -- de Z à A
\`\`\`

Triez la liste par nom, de A à Z, dans la requête.`,
            exigences: 'Les contacts sont affichés dans l\'ordre alphabétique des noms, triés par la requête SQL (`ORDER BY nom`).',
            verifier: toutes(
              sansErreurPhp,
              regle((ctx) => (/ORDER\s+BY\s+`?nom\b/i.test(ctx.code) ? null : 'Faites le tri dans la requête SQL, avec `ORDER BY nom`.')),
              scenario(async (ctx) => {
                await preparerCarnet(ctx);
                const repere = await dernierId(ctx);
                const test = 'Aaron Test';
                await ajouterContact(ctx, test, '00 00 00 00 01');
                try {
                  const r = await obtenir(ctx, '/index.php', "À l'affichage de la liste");
                  const noms = lignesTableau(r.corps).map((l) => l.nom);
                  const attendus = (await contacts(ctx, 'nom')).map((c) => c.nom);
                  for (let i = 0; i < attendus.length; i++) {
                    if (noms[i] !== attendus[i]) {
                      return `Test du tri avec un contact ajouté à la table, ${g(test)}. Dans l'ordre alphabétique, la ligne ${i + 1} du tableau devrait être ${g(attendus[i])}, mais c'est ${noms[i] === undefined ? 'la fin du tableau' : g(noms[i])}.`;
                    }
                  }
                  return noms.length === attendus.length ? null : `Le tableau affiche ${noms.length} lignes de contact, pour ${attendus.length} contacts dans la table.`;
                } finally {
                  await effacerDepuis(ctx, repere);
                }
              }),
            ),
            indices: ['Le tri se fait dans la requête : ajoutez `ORDER BY` à la fin du `SELECT`.', 'Le texte de la requête se termine alors par `FROM contacts ORDER BY nom`.'],
            fichier: 'index.php',
            solution: LISTE_SOLUTION_2,
          },
        ],
      },
      {
        id: 'crud-ajouter',
        titre: 'Ajouter un contact',
        outil: 'web',
        etapes: [
          {
            texte: `La liste a maintenant un lien « Ajouter un contact », qui mène à \`ajouter.php\`. Le formulaire de cette page est prêt, et les champs envoyés sont déjà lus dans \`$nom\` et \`$telephone\` : il reste à enregistrer le contact.

Pour ajouter une ligne, on utilise \`INSERT INTO\`, avec une requête préparée puisque les valeurs viennent du formulaire :

\`\`\`php
$requete = $pdo->prepare('INSERT INTO contacts (nom, telephone) VALUES (?, ?)');
$requete->execute([$nom, $telephone]);
\`\`\`

La colonne \`id\` n'est pas indiquée : la base lui donne automatiquement le numéro suivant, grâce à \`AUTO_INCREMENT\`.

Complétez \`ajouter.php\` : quand le formulaire est envoyé, insérez le contact, puis redirigez vers \`index.php\`, sans oublier \`exit\`. Essayez en ajoutant un contact dans le navigateur simulé.`,
            exigences: "L'envoi du formulaire ajoute le contact avec une requête préparée, puis redirige vers `index.php`, avec `exit` après la redirection.",
            fichiersDepart: { 'index.php': LISTE_AJOUT, 'ajouter.php': AJOUTER_DEPART, 'bdd.php': CARNET_BDD },
            verifier: toutes(
              sansErreurPhp,
              fichierUtilise('ajouter.php', /->\s*prepare\s*\(/, 'Dans `ajouter.php`, insérez le contact avec une requête préparée : `prepare()` puis `execute()`.'),
              scenario(async (ctx) => {
                await preparerCarnet(ctx);
                const repere = await dernierId(ctx);
                const champs = { nom: "Test d'ajout", telephone: '05 55 55 55 55' };
                try {
                  const r = await envoyer(ctx, '/ajouter.php', champs, `Lors de l'envoi du formulaire (${decrireChamps(champs)})`);
                  const lignes = await sql(ctx, 'carnet', `SELECT telephone FROM contacts WHERE id > ${repere} AND nom = ${litteral(champs.nom)}`);
                  if (lignes.length === 0) return `Envoi du formulaire (${decrireChamps(champs)}) : aucun contact de ce nom n'a été ajouté à la table.`;
                  if (lignes.length > 1) return `Envoi du formulaire une seule fois (${decrireChamps(champs)}) : le contact a été ajouté ${lignes.length} fois.`;
                  if (String(lignes[0].telephone) !== champs.telephone) {
                    return `Envoi du formulaire (${decrireChamps(champs)}) : le contact a été ajouté avec le téléphone ${g(String(lignes[0].telephone))}.`;
                  }
                  if (chemin(r) !== '/index.php') {
                    return `Le contact a bien été ajouté, mais le navigateur devrait ensuite être redirigé vers \`index.php\`. Il est resté sur \`${nomPage(r)}\`.`;
                  }
                  if (!contient(r, champs.nom)) return `Après la redirection, la liste devrait afficher le nouveau contact ${g(champs.nom)}.`;
                  return null;
                } finally {
                  await effacerDepuis(ctx, repere);
                }
              }),
              exitApresRedirection('ajouter.php'),
            ),
            indices: [
              "Le traitement va à l'endroit du commentaire, dans le `if` qui teste la méthode POST.",
              "`$requete = $pdo->prepare('INSERT INTO contacts (nom, telephone) VALUES (?, ?)');` puis `$requete->execute([$nom, $telephone]);`",
              "Terminez par la redirection : `header('Location: index.php');` puis `exit;`.",
            ],
            fichier: 'ajouter.php',
            solution: AJOUTER_SOLUTION_1,
            puzzle: false,
          },
          {
            texte: `Pour l'instant, un formulaire vide ajoute un contact… sans nom ni téléphone. L'opérateur \`||\` (« ou ») permet de tester les deux champs dans une seule condition :

\`\`\`php
if ($ville === '' || $codePostal === '') {
    // au moins un des deux champs est vide
}
\`\`\`

Ajoutez la vérification : si l'un des deux champs est vide, rangez le message \`Le nom et le téléphone sont obligatoires.\` dans \`$erreur\`, et n'insérez rien. Le formulaire réapparaît alors avec le message, et les champs restent remplis.`,
            exigences:
              'Si le nom ou le téléphone est vide, la page affiche « Le nom et le téléphone sont obligatoires. » et la table ne change pas. Sinon, le contact est ajouté comme avant.',
            verifier: toutes(
              sansErreurPhp,
              scenario(async (ctx) => {
                await preparerCarnet(ctx);
                const repere = await dernierId(ctx);
                try {
                  for (const champs of [
                    { nom: '', telephone: '06 00 00 00 00' },
                    { nom: 'Test sans téléphone', telephone: '   ' },
                  ]) {
                    const r = await envoyer(ctx, '/ajouter.php', champs, `Lors de l'envoi du formulaire avec ${decrireChamps(champs)}`);
                    if ((await dernierId(ctx)) !== repere) {
                      return `Envoi du formulaire avec ${decrireChamps(champs)} : rien ne devrait être ajouté, mais un contact a été inséré dans la table.`;
                    }
                    if (chemin(r) !== '/ajouter.php') {
                      return `Envoi du formulaire avec ${decrireChamps(champs)} : la page devrait rester sur \`ajouter.php\` pour afficher l'erreur, mais le navigateur a été redirigé vers \`${nomPage(r)}\`.`;
                    }
                    if (!contient(r, 'Le nom et le téléphone sont obligatoires.')) {
                      return `Envoi du formulaire avec ${decrireChamps(champs)} : la page devrait afficher « Le nom et le téléphone sont obligatoires. », mais elle affiche ${affiche(r)}.`;
                    }
                  }
                  const complet = { nom: "Test d'ajout", telephone: '05 55 55 55 55' };
                  const r = await envoyer(ctx, '/ajouter.php', complet, `Lors de l'envoi d'un formulaire complet (${decrireChamps(complet)})`);
                  const ajoutes = await sql(ctx, 'carnet', `SELECT id FROM contacts WHERE id > ${repere} AND nom = ${litteral(complet.nom)}`);
                  if (ajoutes.length !== 1 || chemin(r) !== '/index.php') {
                    return `Un formulaire complet (${decrireChamps(complet)}) devrait toujours ajouter le contact, puis rediriger vers \`index.php\`.`;
                  }
                  return null;
                } finally {
                  await effacerDepuis(ctx, repere);
                }
              }),
            ),
            indices: [
              "Entourez l'insertion et la redirection d'un `if … else`.",
              "La condition du `if` : `$nom === '' || $telephone === ''`. Dans le `if`, rangez le message dans `$erreur` ; dans le `else`, placez l'insertion et la redirection.",
            ],
            fichier: 'ajouter.php',
            solution: AJOUTER_SOLUTION_2,
            puzzle: false,
          },
        ],
      },
      {
        id: 'crud-modifier',
        titre: 'Modifier un contact',
        outil: 'web',
        etapes: [
          {
            texte: `Chaque ligne de la liste a maintenant un lien « Modifier », qui mène à \`modifier.php\` avec l'identifiant du contact dans l'adresse : \`modifier.php?id=2\`, par exemple. C'est la colonne \`id\` qui désigne un contact précis, même si deux contacts portent le même nom.

Première tâche : retrouver le contact et préremplir le formulaire. Vous connaissez déjà les outils : une requête préparée avec \`WHERE id = ?\`, puis \`fetch()\`, qui renvoie \`false\` si aucun contact n'a cet identifiant.

Pour afficher un message puis arrêter le script, \`exit\` accepte un texte :

\`\`\`php
exit('Page introuvable.');
\`\`\`

Complétez le haut de \`modifier.php\` :

1. récupérez le contact dont l'identifiant est dans \`$id\` ;
2. s'il n'existe pas, affichez \`Contact introuvable.\` et arrêtez le script ;
3. sinon, rangez son nom et son téléphone dans \`$nom\` et \`$telephone\` : le formulaire les affiche déjà.`,
            exigences:
              '`modifier.php?id=…` affiche le formulaire prérempli avec le nom et le téléphone du contact. Pour un identifiant inconnu ou absent, la page affiche seulement « Contact introuvable. »',
            fichiersDepart: { 'index.php': LISTE_MODIFIER, 'ajouter.php': AJOUTER_SOLUTION_2, 'modifier.php': MODIFIER_DEPART, 'bdd.php': CARNET_BDD },
            verifier: toutes(
              sansErreurPhp,
              fichierUtilise('modifier.php', /->\s*prepare\s*\(/, 'Dans `modifier.php`, récupérez le contact avec une requête préparée : `prepare()` puis `execute()`.'),
              scenario(async (ctx) => {
                await preparerCarnet(ctx);
                const repere = await dernierId(ctx);
                const contact = { nom: 'Test Modif "Avant"', telephone: '04 44 44 44 44' };
                const id = await ajouterContact(ctx, contact.nom, contact.telephone);
                try {
                  const r = await obtenir(ctx, `/modifier.php?id=${id}`, `À l'ouverture de \`modifier.php?id=${id}\``);
                  for (const [champ, attendu] of Object.entries(contact)) {
                    const v = valeurChamp(r.corps, champ);
                    if (v !== attendu) {
                      return `Test avec le contact ${g(contact.nom)} (identifiant ${id}), ajouté à la table, puis ouverture de \`modifier.php?id=${id}\` : le champ \`${champ}\` devrait contenir ${g(attendu)}, mais ${v === null ? 'ce champ est introuvable' : v === '' ? 'il est vide' : `il contient ${g(v)}`}.`;
                    }
                  }
                  for (const [url, description] of [
                    ['/modifier.php?id=999999', "avec un identifiant qui n'existe pas"],
                    ['/modifier.php', 'sans identifiant'],
                  ]) {
                    const x = await obtenir(ctx, url, `À l'ouverture de \`modifier.php\` ${description}`);
                    if (!contient(x, 'Contact introuvable.')) {
                      return `Ouverture de \`modifier.php\` ${description} : la page devrait afficher « Contact introuvable. », mais elle affiche ${affiche(x)}.`;
                    }
                    if (analyser(x.corps).querySelector('form')) {
                      return `Ouverture de \`modifier.php\` ${description} : la page affiche bien « Contact introuvable. », mais aussi le formulaire. Arrêtez le script avec \`exit\`.`;
                    }
                  }
                  return null;
                } finally {
                  await effacerDepuis(ctx, repere);
                }
              }),
            ),
            indices: [
              "Préparez `SELECT nom, telephone FROM contacts WHERE id = ?`, exécutez-la avec `[$id]`, puis récupérez la ligne avec `$contact = $requete->fetch(PDO::FETCH_ASSOC);`.",
              "`if (!$contact) { exit('Contact introuvable.'); }`",
              "Enfin : `$nom = $contact['nom'];` et `$telephone = $contact['telephone'];`",
            ],
            fichier: 'modifier.php',
            solution: MODIFIER_SOLUTION_1,
            puzzle: false,
          },
          {
            texte: `Reste à enregistrer les changements. \`UPDATE\` modifie des lignes existantes :

\`\`\`php
$requete = $pdo->prepare('UPDATE contacts SET nom = ?, telephone = ? WHERE id = ?');
$requete->execute([$nom, $telephone, $id]);
\`\`\`

> N'oubliez jamais le \`WHERE\` : sans lui, \`UPDATE\` modifie **toutes** les lignes de la table.

Le formulaire n'a pas d'attribut \`action\` : il est envoyé à l'adresse actuelle, \`modifier.php?id=…\`. L'identifiant reste donc disponible dans \`$id\` pendant l'envoi.

Complétez \`modifier.php\`, après le chargement du contact : quand le formulaire est envoyé en POST, relisez les deux champs avec \`trim()\`. S'ils sont remplis, mettez le contact à jour, puis redirigez vers \`index.php\`, sans oublier \`exit\`. Si l'un d'eux est vide, rangez \`Le nom et le téléphone sont obligatoires.\` dans \`$erreur\`, comme dans \`ajouter.php\`.`,
            exigences:
              "L'envoi du formulaire met à jour ce contact, et lui seul, puis redirige vers `index.php`. Un champ vide affiche « Le nom et le téléphone sont obligatoires. » sans rien modifier.",
            verifier: toutes(
              sansErreurPhp,
              regle((ctx) =>
                /UPDATE[\s\S]*\bWHERE\b/i.test(ctx.fichiers['modifier.php'] ?? '') ? null : 'Dans `modifier.php`, mettez le contact à jour avec `UPDATE … WHERE id = ?`.',
              ),
              scenario(async (ctx) => {
                await preparerCarnet(ctx);
                const repere = await dernierId(ctx);
                const avant = await contacts(ctx);
                const idA = await ajouterContact(ctx, 'Test Modif A', '04 00 00 00 01');
                const idB = await ajouterContact(ctx, 'Test Modif B', '04 00 00 00 02');
                try {
                  const nouveau = { nom: 'Test Modif A (corrigé)', telephone: '04 00 00 00 09' };
                  const r = await envoyer(ctx, `/modifier.php?id=${idA}`, { id: idA, ...nouveau }, `Lors de l'envoi du formulaire de \`modifier.php?id=${idA}\``);
                  const restaures = await restaurer(ctx, avant);
                  const apres = await contacts(ctx);
                  const a = apres.find((c) => c.id === idA);
                  const b = apres.find((c) => c.id === idB);
                  if (restaures || !b || b.nom !== 'Test Modif B' || b.telephone !== '04 00 00 00 02') {
                    return `Après la modification d'un seul contact, d'autres lignes de la table ont aussi changé : il manque probablement \`WHERE id = ?\` dans votre \`UPDATE\`.${restaures ? " Vos contacts ont été remis dans leur état d'origine." : ''}`;
                  }
                  if (!a || a.nom !== nouveau.nom || a.telephone !== nouveau.telephone) {
                    return `Test avec un contact ajouté à la table (identifiant ${idA}), puis envoi du formulaire de \`modifier.php?id=${idA}\` avec ${decrireChamps(nouveau)} : le contact devrait être modifié dans la table. ${a ? `Il contient encore ${g(a.nom)}, ${g(a.telephone)}.` : 'Il a disparu de la table.'}`;
                  }
                  if (chemin(r) !== '/index.php') {
                    return `Le contact a bien été modifié, mais le navigateur devrait ensuite être redirigé vers \`index.php\`. Il est resté sur \`${nomPage(r)}\`.`;
                  }
                  const champsVides = { id: idB, nom: '', telephone: '04 00 00 00 08' };
                  const vide = await envoyer(ctx, `/modifier.php?id=${idB}`, champsVides, `Lors de l'envoi du formulaire de \`modifier.php?id=${idB}\` avec un nom vide`);
                  const b2 = (await contacts(ctx)).find((c) => c.id === idB);
                  if (!b2 || b2.nom !== 'Test Modif B' || b2.telephone !== '04 00 00 00 02') {
                    return `Envoi du formulaire de \`modifier.php?id=${idB}\` avec un nom vide : le contact ne devrait pas changer, mais la table a été modifiée.`;
                  }
                  if (chemin(vide) !== '/modifier.php' || !contient(vide, 'Le nom et le téléphone sont obligatoires.')) {
                    return `Envoi du formulaire de \`modifier.php?id=${idB}\` avec un nom vide : la page devrait rester sur \`modifier.php\` et afficher « Le nom et le téléphone sont obligatoires. ». La page obtenue est \`${nomPage(vide)}\`, qui affiche ${affiche(vide)}.`;
                  }
                  return null;
                } finally {
                  await restaurer(ctx, avant);
                  await effacerDepuis(ctx, repere);
                }
              }),
              exitApresRedirection('modifier.php'),
            ),
            indices: [
              "Après le chargement du contact, ajoutez un `if ($_SERVER['REQUEST_METHOD'] === 'POST') { … }` qui relit les champs avec `trim($_POST['nom'] ?? '')`, comme dans `ajouter.php`.",
              "Dans ce `if`, la même vérification que dans `ajouter.php`. Dans le `else` : `$requete = $pdo->prepare('UPDATE contacts SET nom = ?, telephone = ? WHERE id = ?');`",
              "`$requete->execute([$nom, $telephone, $id]);`, puis `header('Location: index.php');` et `exit;`.",
            ],
            fichier: 'modifier.php',
            solution: MODIFIER_SOLUTION_2,
            puzzle: false,
          },
        ],
      },
      {
        id: 'crud-supprimer',
        titre: 'Supprimer un contact',
        outil: 'web',
        etapes: [
          {
            texte: `Dernière opération : la suppression, avec \`DELETE FROM\` :

\`\`\`php
$requete = $pdo->prepare('DELETE FROM contacts WHERE id = ?');
$requete->execute([$id]);
\`\`\`

Comme pour \`UPDATE\`, le \`WHERE\` est indispensable : \`DELETE FROM contacts\` seul vide toute la table.

Une suppression modifie les données : elle doit passer par une requête **POST**, jamais par un simple lien. Un lien peut être suivi sans que personne ait cliqué dessus : par un navigateur qui précharge les pages, par un robot d'indexation, ou par une page malveillante qui contient une image pointant vers cette adresse.

Complétez \`supprimer.php\` : si la requête est un POST, supprimez le contact dont l'identifiant est dans \`$_POST['id']\`. Dans tous les cas, terminez par une redirection vers \`index.php\`, suivie de \`exit\`.`,
            exigences:
              "Une requête POST vers `supprimer.php` avec `id=…` supprime ce contact, et lui seul, puis redirige vers `index.php`. Une requête GET ne supprime rien et redirige aussi vers `index.php`.",
            fichiersDepart: {
              'index.php': LISTE_MODIFIER,
              'ajouter.php': AJOUTER_SOLUTION_2,
              'modifier.php': MODIFIER_SOLUTION_2,
              'supprimer.php': SUPPRIMER_DEPART,
              'bdd.php': CARNET_BDD,
            },
            verifier: toutes(
              sansErreurPhp,
              fichierUtilise('supprimer.php', /->\s*prepare\s*\(/, 'Dans `supprimer.php`, supprimez le contact avec une requête préparée : `prepare()` puis `execute()`.'),
              scenario(async (ctx) => {
                await preparerCarnet(ctx);
                const repere = await dernierId(ctx);
                const avant = await contacts(ctx);
                const idC = await ajouterContact(ctx, 'Test Suppression 1', '03 00 00 00 01');
                const idD = await ajouterContact(ctx, 'Test Suppression 2', '03 00 00 00 02');
                try {
                  const viaLien = await obtenir(ctx, `/supprimer.php?id=${idD}`, `À l'ouverture de \`supprimer.php?id=${idD}\` par un lien`);
                  let restaures = await restaurer(ctx, avant);
                  if (restaures || !(await contacts(ctx)).some((c) => c.id === idD)) {
                    return `Ouverture de \`supprimer.php?id=${idD}\` par un simple lien (GET) : des contacts ont été supprimés. La suppression ne doit avoir lieu que pour une requête POST : testez \`$_SERVER['REQUEST_METHOD']\`.${restaures ? " Vos contacts ont été remis dans la table." : ''}`;
                  }
                  if (chemin(viaLien) !== '/index.php') {
                    return `Ouverture de \`supprimer.php\` par un lien (GET) : rien ne doit être supprimé, mais la page doit tout de même rediriger vers \`index.php\`. Elle est restée sur \`${nomPage(viaLien)}\`.`;
                  }
                  const r = await envoyer(ctx, '/supprimer.php', { id: idC }, `Lors de l'envoi de \`id=${idC}\` en POST à \`supprimer.php\``);
                  restaures = await restaurer(ctx, avant);
                  const apres = await contacts(ctx);
                  if (restaures || !apres.some((c) => c.id === idD)) {
                    return `Après la suppression demandée pour un seul contact, d'autres ont aussi disparu : il manque probablement \`WHERE id = ?\` dans votre \`DELETE\`.${restaures ? " Vos contacts ont été remis dans la table." : ''}`;
                  }
                  if (apres.some((c) => c.id === idC)) {
                    return `Test avec un contact ajouté à la table (identifiant ${idC}), puis envoi de \`id=${idC}\` en POST à \`supprimer.php\` : il devrait être supprimé, mais il est toujours dans la table.`;
                  }
                  if (chemin(r) !== '/index.php') {
                    return `Le contact a bien été supprimé, mais le navigateur devrait ensuite être redirigé vers \`index.php\`. Il est resté sur \`${nomPage(r)}\`.`;
                  }
                  return null;
                } finally {
                  await restaurer(ctx, avant);
                  await effacerDepuis(ctx, repere);
                }
              }),
              exitApresRedirection('supprimer.php'),
            ),
            indices: [
              "Le traitement de la suppression va dans un `if ($_SERVER['REQUEST_METHOD'] === 'POST') { … }`.",
              "Dans le `if` : `$requete = $pdo->prepare('DELETE FROM contacts WHERE id = ?');` puis `$requete->execute([$_POST['id'] ?? 0]);`",
              "Après le `if`, pour tous les cas : `header('Location: index.php');` puis `exit;`.",
            ],
            fichier: 'supprimer.php',
            solution: SUPPRIMER_SOLUTION,
          },
          {
            texte: `Il ne reste qu'à proposer la suppression dans la liste. Pour chaque contact, ajoutez un petit formulaire qui envoie son identifiant à \`supprimer.php\` :

\`\`\`php
<form method="post" action="supprimer.php">
    <input type="hidden" name="id" value="<?= $contact['id'] ?>">
    <button>Supprimer</button>
</form>
\`\`\`

Un champ \`type="hidden"\` n'est pas affiché, mais il est envoyé avec le formulaire, comme les autres.

Dans \`index.php\`, placez ce formulaire dans une nouvelle cellule \`<td>\` de chaque ligne (et une cellule \`<th>\` vide dans l'en-tête), puis essayez de supprimer un contact.`,
            exigences:
              'Chaque ligne du tableau contient un formulaire POST vers `supprimer.php`, avec un champ caché `id` qui vaut l\'identifiant du contact.',
            verifier: toutes(
              sansErreurPhp,
              scenario(async (ctx) => {
                await preparerCarnet(ctx);
                const repere = await dernierId(ctx);
                const test = 'Test Suppression (liste)';
                const idE = await ajouterContact(ctx, test, '03 00 00 00 03');
                try {
                  const r = await obtenir(ctx, '/index.php', "À l'affichage de la liste");
                  const formulaires = [...analyser(r.corps).querySelectorAll('form')].filter(
                    (f) =>
                      (f.getAttribute('method') ?? '').toLowerCase() === 'post' &&
                      new URL(f.getAttribute('action') ?? '', 'http://localhost/index.php').pathname === '/supprimer.php',
                  );
                  if (formulaires.length === 0) return 'La liste ne contient aucun formulaire `<form method="post" action="supprimer.php">`.';
                  const parId = new Map<string, Element>();
                  for (const f of formulaires) {
                    const champ = [...f.querySelectorAll('input')].find((i) => i.getAttribute('name') === 'id');
                    if (champ) parId.set(champ.getAttribute('value') ?? '', f);
                  }
                  for (const c of await contacts(ctx)) {
                    if (!parId.has(c.id)) {
                      return `Le contact ${g(c.nom)} (identifiant ${c.id}) n'a pas de formulaire de suppression : chaque ligne doit contenir un formulaire avec un champ caché \`id\` qui vaut ${c.id}.`;
                    }
                  }
                  const formulaire = parId.get(idE)!;
                  const champs: Record<string, string> = {};
                  for (const i of formulaire.querySelectorAll('input')) {
                    const nom = i.getAttribute('name');
                    if (nom) champs[nom] = i.getAttribute('value') ?? '';
                  }
                  await envoyer(ctx, '/supprimer.php', champs, `Lors du clic sur « Supprimer » pour le contact ${g(test)}`);
                  if ((await contacts(ctx)).some((c) => c.id === idE)) {
                    return `Test avec le contact ${g(test)}, ajouté à la table, puis un clic sur son bouton « Supprimer » : il est toujours dans la table.`;
                  }
                  return null;
                } finally {
                  await effacerDepuis(ctx, repere);
                }
              }),
            ),
            indices: [
              "Ajoutez une cellule à l'en-tête et à chaque ligne du tableau : `<th></th>` et `<td>…</td>`.",
              "Dans la nouvelle cellule, recopiez le formulaire de l'exemple. Il est dans la boucle : `$contact['id']` est celui du contact de la ligne.",
            ],
            fichier: 'index.php',
            solution: LISTE_SUPPRIMER,
            puzzle: false,
          },
          {
            texte: `Votre carnet d'adresses est complet. En quelques pages, vous avez utilisé les briques de la plupart des applications web :

- \`SELECT\` pour afficher, \`INSERT\` pour ajouter, \`UPDATE\` pour modifier, \`DELETE\` pour supprimer ;
- des requêtes préparées dès qu'une valeur vient du visiteur ;
- \`htmlspecialchars()\` pour tout ce qui est affiché ;
- la vérification des champs par le serveur ;
- une redirection après chaque envoi réussi ;
- POST pour toute action qui modifie les données.

Pour aller plus loin, vous pouvez ajouter une colonne \`email\` à la table, une recherche par nom, ou réserver le carnet aux utilisateurs connectés, comme dans le chapitre sur les sessions.`,
          },
        ],
      },
    ],
  },
];

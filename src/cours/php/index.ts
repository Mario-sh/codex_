import type { Cours } from '../types';
import { chapitresPhpSuite } from './suite';
import { codeContient, codeUtilise, htmlContient, pageContient, regle, sansErreurPhp, texteDeHtml, toutes } from '../verifs';

/**
 * Parcours PHP orienté web : chaque exercice est un petit site.
 * Le navigateur et la base MySQL sont simulés dans la page.
 */

export const coursPhp: Cours = {
  ligne: 'php',
  langage: 'php',
  introduction:
    "Ici, vous construisez des sites. PHP s'exécute « côté serveur » : il fabrique la page HTML que le navigateur affiche. Le serveur, le navigateur et la base de données MySQL sont simulés dans cette page : il n'y a rien à installer.",
  chapitres: [
    {
      titre: 'PHP fabrique des pages',
      pages: [
        {
          id: 'echo',
          titre: 'Afficher avec echo',
          outil: 'web',
          etapes: [
            {
              texte: `Un fichier PHP est une page web qui contient des morceaux de code entre \`<?php\` et \`?>\`. Le serveur exécute ce code, et **le résultat** est envoyé au navigateur.

\`\`\`php
<h1>Mon site</h1>
<p><?php echo 'Bonjour le web'; ?></p>
\`\`\`

\`echo\` écrit du texte dans la page. Chaque instruction PHP se termine par un point-virgule \`;\`.

Cliquez sur **Exécuter** : la page s'affiche dans le navigateur simulé, en bas. Modifiez ensuite le code pour que le paragraphe affiche \`Bonjour le web\` au lieu de \`…\`.`,
              exigences: 'La page doit afficher « Bonjour le web », écrit avec `echo`.',
              solution: `<h1>Mon site</h1>
<p><?php echo 'Bonjour le web'; ?></p>`,
              fichiersDepart: {
                'index.php': "<h1>Mon site</h1>\n<p><?php echo '…'; ?></p>\n",
              },
              verifier: toutes(
                sansErreurPhp,
                codeUtilise(/\becho\b/, 'Utilisez `echo` pour écrire le texte.'),
                pageContient('Bonjour le web', 'La page doit afficher « Bonjour le web ». Remplacez les points de suspension dans le `echo`.'),
              ),
            },
            {
              texte: `En PHP, le nom d'une variable commence toujours par \`$\`. Pour mettre des chaînes bout à bout (les **concaténer**), PHP utilise le **point** \`.\`, et non \`+\` :

\`\`\`php
<?php
$prenom = 'Lina';
echo 'Bienvenue ' . $prenom;
?>
\`\`\`

Entre guillemets doubles, PHP remplace aussi directement les variables par leur valeur : \`"Bienvenue $prenom"\` donne le même résultat. Entre apostrophes, en revanche, \`$prenom\` reste écrit tel quel.

Créez une variable \`$ville\` qui contient \`Marseille\`, puis affichez \`Vous venez de Marseille\` dans un paragraphe, en utilisant la variable.`,
              exigences: 'Afficher « Vous venez de Marseille » à partir de `$ville`.',
              solution: `<?php
$ville = 'Marseille';
?>
<p><?php echo 'Vous venez de ' . $ville; ?></p>`,
              verifier: toutes(
                sansErreurPhp,
                codeUtilise(/\$ville\s*=/, 'Créez la variable `$ville`.'),
                pageContient('Vous venez de Marseille', 'La page doit afficher « Vous venez de Marseille ».'),
                regle((ctx) =>
                  /echo[^;]*\$ville|\{\$ville\}|<\?=\s*\$ville/.test(ctx.fichiers['index.php'] ?? '')
                    ? null
                    : 'Le texte est correct, mais affichez la ville avec la variable `$ville` au lieu de l’écrire directement.',
                ),
              ),
              indices: ["`echo 'Vous venez de ' . $ville;`"],
            },
          ],
        },
        {
          id: 'boucles-php',
          titre: 'Générer du HTML avec une boucle',
          outil: 'web',
          etapes: [
            {
              texte: `PHP sert notamment à produire automatiquement du HTML répétitif, par exemple avec une boucle \`for\` :

\`\`\`php
<ul>
<?php for ($i = 1; $i <= 3; $i++) { ?>
    <li>Article <?php echo $i; ?></li>
<?php } ?>
</ul>
\`\`\`

La boucle part de \`$i = 1\` et continue tant que \`$i <= 3\` ; \`$i++\` ajoute 1 à \`$i\` après chaque tour. Le HTML placé entre \`{ ?>\` et \`<?php }\` est répété à chaque tour.

Un tableau PHP s'écrit entre crochets, et \`foreach\` le parcourt :

\`\`\`php
$fruits = ['pomme', 'kiwi'];
foreach ($fruits as $fruit) {
    echo "<li>$fruit</li>";
}
\`\`\`

À chaque tour, \`$fruit\` prend la valeur de l'élément suivant du tableau.

Complétez la page pour afficher le menu sous forme de liste \`<ul>\`, avec un \`<li>\` par plat du tableau \`$menu\`.`,
              exigences: 'Une liste `<ul>` avec un `<li>` par plat, générée avec `foreach`.',
              fichiersDepart: {
                'index.php':
                  "<?php\n$menu = ['Pizza', 'Tacos', 'Salade', 'Couscous'];\n?>\n<h1>Menu du jour</h1>\n<ul>\n\n</ul>\n",
              },
              verifier: toutes(
                sansErreurPhp,
                codeUtilise(/\bforeach\b/, 'Utilisez `foreach` pour parcourir le tableau `$menu`.'),
                regle((ctx) => {
                  const doc = new DOMParser().parseFromString(ctx.sortie, 'text/html');
                  const items = [...doc.querySelectorAll('ul li')].map((li) => li.textContent?.trim());
                  const attendus = ['Pizza', 'Tacos', 'Salade', 'Couscous'];
                  if (items.length !== attendus.length) return `La liste devrait contenir ${attendus.length} éléments \`<li>\`, mais elle en contient ${items.length}.`;
                  if (items.some((t, i) => t !== attendus[i])) return 'Chaque `<li>` doit contenir exactement le nom d’un plat, dans l’ordre du tableau.';
                  return null;
                }),
              ),
              indices: [
                'Entre `<ul>` et `</ul>`, ouvrez un bloc `<?php … ?>`.',
                'Dans ce bloc, `foreach ($menu as $plat) { … }` : à chaque tour, `$plat` contient un plat. Dans la boucle, un `echo` produit son `<li>`, comme dans l’exemple des fruits.',
              ],
              solution:
                "<?php\n$menu = ['Pizza', 'Tacos', 'Salade', 'Couscous'];\n?>\n<h1>Menu du jour</h1>\n<ul>\n<?php foreach ($menu as $plat) {\n    echo \"<li>$plat</li>\";\n} ?>\n</ul>",
            },
          ],
        },
      ],
    },
    {
      titre: 'Formulaires',
      pages: [
        {
          id: 'formulaire-get',
          titre: 'Recevoir un formulaire',
          outil: 'web',
          etapes: [
            {
              texte: `Quand un visiteur envoie un formulaire, le navigateur transmet les champs au serveur. Avec la méthode \`get\`, ils apparaissent dans l'adresse : \`index.php?prenom=Sam\`.

PHP les range dans le tableau \`$_GET\` : \`$_GET['prenom']\` contient la valeur du champ dont l'attribut \`name\` vaut \`prenom\`. À la première visite, rien n'a encore été envoyé et ce champ est absent : on vérifie donc d'abord qu'il existe, avec \`isset()\` :

\`\`\`php
if (isset($_GET['prenom'])) {
    echo 'Bonjour ' . $_GET['prenom'];
}
\`\`\`

Le formulaire est déjà là. Ajoutez le code PHP qui affiche \`Bonjour\` suivi du prénom envoyé. Exécutez, remplissez le formulaire dans le navigateur simulé, et envoyez-le.`,
              exigences: 'Après envoi du prénom « Sam », la page affiche « Bonjour Sam ».',
              solution: `<h1>Accueil</h1>
<form method="get" action="index.php">
    <label>Votre prénom : <input name="prenom"></label>
    <button>Envoyer</button>
</form>

<?php
if (isset($_GET['prenom'])) {
    echo 'Bonjour ' . $_GET['prenom'];
}
?>`,
              fichiersDepart: {
                'index.php':
                  '<h1>Accueil</h1>\n<form method="get" action="index.php">\n    <label>Votre prénom : <input name="prenom"></label>\n    <button>Envoyer</button>\n</form>\n\n<?php\n\n?>\n',
              },
              verifier: toutes(
                sansErreurPhp,
                codeUtilise(/\$_GET/, 'Lisez le prénom envoyé dans `$_GET[\'prenom\']`.'),
                regle(async (ctx) => {
                  const r = await ctx.requete('GET', '/index.php?prenom=Sam');
                  if (!texteDeHtml(r.corps).includes('Bonjour Sam')) return 'Avec le prénom « Sam », la page devrait afficher « Bonjour Sam ».';
                  const vide = await ctx.requete('GET', '/index.php');
                  if (/Warning|Undefined/.test(vide.corps + vide.erreurs)) {
                    return 'Sans prénom envoyé (première visite), PHP affiche un avertissement. Utilisez `isset()` pour vérifier que le champ existe.';
                  }
                  return null;
                }),
              ),
              indices: ['Le code va dans le bloc `<?php ?>` vide en bas.', 'Reprenez l’exemple avec `isset($_GET[\'prenom\'])`.'],
            },
            {
              texte: `Ce code fonctionne, mais il contient une **faille de sécurité**. Essayez d'envoyer ce prénom dans le formulaire :

\`\`\`texte
<b>Sam</b>
\`\`\`

Le texte s'affiche en gras : le navigateur a interprété le HTML envoyé par l'utilisateur. Un attaquant pourrait de la même façon injecter du JavaScript dans votre page. C'est la faille **XSS** (*cross-site scripting*), l'une des plus courantes du web.

La règle à retenir : **tout ce qui vient de l'utilisateur doit être échappé avant d'être affiché**, avec \`htmlspecialchars()\` :

\`\`\`php
echo 'Bonjour ' . htmlspecialchars($_GET['prenom']);
\`\`\`

« Échapper » signifie ici remplacer les caractères spéciaux du HTML, comme \`<\` et \`>\`, par des codes (\`&lt;\`, \`&gt;\`) que le navigateur affiche tels quels au lieu de les interpréter.

Corrigez votre code.`,
              exigences: 'Le prénom est affiché avec `htmlspecialchars()`.',
              solution: `<h1>Accueil</h1>
<form method="get" action="index.php">
    <label>Votre prénom : <input name="prenom"></label>
    <button>Envoyer</button>
</form>

<?php
if (isset($_GET['prenom'])) {
    echo 'Bonjour ' . htmlspecialchars($_GET['prenom']);
}
?>`,
              verifier: toutes(
                sansErreurPhp,
                regle(async (ctx) => {
                  const r = await ctx.requete('GET', `/index.php?prenom=${encodeURIComponent('<b>Sam</b>')}`);
                  if (/<b>Sam<\/b>/.test(r.corps)) return 'Avec le prénom `<b>Sam</b>`, le HTML est encore interprété. Utilisez `htmlspecialchars()`.';
                  if (!r.corps.includes('&lt;b&gt;Sam')) return 'Avec le prénom `<b>Sam</b>`, la page doit toujours afficher « Bonjour » suivi du prénom, échappé avec `htmlspecialchars()`.';
                  return null;
                }),
              ),
              indices: ['Entourez `$_GET[\'prenom\']` avec `htmlspecialchars( … )`.'],
            },
          ],
        },
      ],
    },
    {
      titre: 'Base de données MySQL',
      pages: [
        {
          id: 'pdo',
          titre: 'Se connecter à MySQL avec PDO',
          outil: 'web',
          etapes: [
            {
              texte: `Pour stocker des données durablement (comptes, messages, produits…), un site utilise une base de données. Ici, un serveur **MySQL simulé** fonctionne dans la page :

- hôte : \`localhost\`
- utilisateur : \`root\`
- mot de passe : vide

En PHP, on s'y connecte avec **PDO** :

\`\`\`php
$pdo = new PDO('mysql:host=localhost;charset=utf8mb4', 'root', '');
$pdo->exec('CREATE DATABASE IF NOT EXISTS boutique');
\`\`\`

\`new PDO(…)\` reçoit l'adresse du serveur, l'utilisateur et le mot de passe ; la variable \`$pdo\` représente ensuite la connexion. La flèche \`->\` appelle une de ses fonctions : \`exec()\` envoie une instruction SQL au serveur. \`IF NOT EXISTS\` évite une erreur si la base existe déjà, par exemple quand vous exécutez le code une seconde fois.

Le code de connexion est prêt ; sa ligne \`$pdo->setAttribute(…)\` demande à PDO de signaler clairement les erreurs SQL. Ajoutez l'instruction qui crée la base \`boutique\`, puis exécutez. Vous pouvez vérifier dans l'onglet **Base de données**.`,
              exigences: 'Créer la base `boutique`.',
              fichiersDepart: {
                'index.php':
                  "<?php\n$pdo = new PDO('mysql:host=localhost;charset=utf8mb4', 'root', '');\n$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);\n\n\necho 'Connexion réussie';\n",
              },
              verifier: toutes(
                sansErreurPhp,
                regle(async (ctx) => {
                  const r = await ctx.sql(null, 'SHOW DATABASES');
                  const bases = r.resultats[0]?.lignes.map((l) => String(Object.values(l)[0])) ?? [];
                  return bases.includes('boutique')
                    ? null
                    : 'La base `boutique` n’existe pas encore. Ajoutez l’instruction `CREATE DATABASE` de l’exemple, envoyée avec `$pdo->exec(…)`, avant le `echo`.';
                }),
              ),
              solution:
                "<?php\n$pdo = new PDO('mysql:host=localhost;charset=utf8mb4', 'root', '');\n$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);\n$pdo->exec('CREATE DATABASE IF NOT EXISTS boutique');\necho 'Connexion réussie';",
              puzzle: false,
            },
            {
              texte: `Le code se connecte maintenant directement à la base \`boutique\` (avec \`dbname=\` dans l'adresse). Il reste à créer une **table** : un tableau dont chaque colonne a un nom et un type de données.

\`\`\`sql
CREATE TABLE produits (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nom VARCHAR(100) NOT NULL,
    prix DECIMAL(6, 2) NOT NULL
)
\`\`\`

- \`id\` : un numéro unique qui identifie chaque ligne (\`PRIMARY KEY\`), attribué automatiquement (\`AUTO_INCREMENT\`) ;
- \`VARCHAR(100)\` : un texte de 100 caractères maximum ;
- \`DECIMAL(6, 2)\` : un nombre de 6 chiffres au plus, dont 2 après la virgule ;
- \`NOT NULL\` : la colonne doit toujours avoir une valeur.

La base est conservée d'une exécution à l'autre. Le code commence donc par \`DROP TABLE IF EXISTS produits\`, qui supprime la table si elle existe : chaque exécution repart d'une table vide, sans produits en double.

Ajoutez la création de la table \`produits\` avec ces trois colonnes, puis insérez au moins deux produits avec \`INSERT INTO produits (nom, prix) VALUES ('Clavier', 29.90)\`. En SQL, comme en PHP, un nombre à virgule s'écrit avec un point : \`29.90\`.

Chaque instruction s'envoie avec \`$pdo->exec(…)\`, comme à l'étape précédente. L'instruction \`INSERT\` contient des apostrophes : écrivez-la entre guillemets doubles en PHP.`,
              exigences: 'La table `produits` existe et contient au moins 2 lignes. Une nouvelle exécution ne les ajoute pas en double.',
              solution: `<?php
$pdo = new PDO('mysql:host=localhost;dbname=boutique;charset=utf8mb4', 'root', '');
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

// Chaque exécution repart d'une table vide
$pdo->exec('DROP TABLE IF EXISTS produits');

$pdo->exec('CREATE TABLE produits (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nom VARCHAR(100) NOT NULL,
    prix DECIMAL(6, 2) NOT NULL
)');
$pdo->exec("INSERT INTO produits (nom, prix) VALUES ('Clavier', 29.90)");
$pdo->exec("INSERT INTO produits (nom, prix) VALUES ('Souris', 14.50)");

echo 'Table prête';`,
              fichiersDepart: {
                'index.php':
                  "<?php\n$pdo = new PDO('mysql:host=localhost;dbname=boutique;charset=utf8mb4', 'root', '');\n$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);\n\n// Chaque exécution repart d'une table vide\n$pdo->exec('DROP TABLE IF EXISTS produits');\n\n// 1. Créez la table produits\n\n// 2. Insérez deux produits\n\necho 'Table prête';\n",
              },
              verifier: toutes(
                sansErreurPhp,
                regle(async (ctx) => {
                  /** Nombre de produits, ou null si la table n'existe pas. */
                  const compter = async () => {
                    const res = (await ctx.sql('boutique', 'SELECT COUNT(*) AS n FROM produits')).resultats[0];
                    return !res || res.erreur ? null : Number(res.lignes[0]?.n ?? 0);
                  };
                  const n = await compter();
                  if (n === null) return 'La table `produits` n’existe pas encore dans la base `boutique` : créez-la avec `$pdo->exec(\'CREATE TABLE produits (…)\');`.';
                  if (n < 2) return `La table contient ${n} produit${n > 1 ? 's' : ''} : il en faut au moins 2.`;
                  // La base est conservée : une nouvelle exécution ne doit ni échouer, ni ajouter les produits en double.
                  const r = await ctx.requete('GET', '/index.php');
                  const erreur = r.erreurs.trim() || (/<b>(Fatal error|Parse error|Warning)<\/b>/.test(r.corps) ? texteDeHtml(r.corps) : '');
                  if (erreur) {
                    return `Test avec une seconde exécution de la page : PHP signale un problème, « ${erreur.split('\n')[0]} ». Gardez la ligne \`DROP TABLE IF EXISTS produits\` au début du script.`;
                  }
                  const apres = await compter();
                  if (apres !== n) {
                    return `Test avec une seconde exécution de la page : la table passe de ${n} à ${apres ?? 0} produits, les produits sont ajoutés une nouvelle fois. Gardez la ligne \`DROP TABLE IF EXISTS produits\` au début du script.`;
                  }
                  return null;
                }),
              ),
              indices: [
                "Sous le commentaire 1, créez la table : `$pdo->exec('CREATE TABLE produits (…)');`, avec les trois colonnes de l’exemple entre les parenthèses.",
                "Puis deux insertions sur ce modèle : `$pdo->exec(\"INSERT INTO produits (nom, prix) VALUES ('Clavier', 29.90)\");`",
              ],
            },
            {
              texte: `Dernière étape : lire les données et les afficher. \`query()\` envoie une requête \`SELECT\`, et \`fetchAll()\` renvoie toutes les lignes sous forme de tableau :

\`\`\`php
$produits = $pdo->query('SELECT nom, prix FROM produits')->fetchAll(PDO::FETCH_ASSOC);
foreach ($produits as $p) {
    echo '<li>' . htmlspecialchars($p['nom']) . ' : ' . $p['prix'] . ' €</li>';
}
\`\`\`

Avec \`PDO::FETCH_ASSOC\`, chaque ligne est un tableau dont les clés sont les noms des colonnes : \`$p['nom']\`, \`$p['prix']\`.

Affichez tous les produits de la table dans une liste \`<ul>\`, un \`<li>\` par produit, avec son nom et son prix.`,
              exigences: 'Une liste `<ul>` avec un `<li>` par produit de la table.',
              solution: `<?php
$pdo = new PDO('mysql:host=localhost;dbname=boutique;charset=utf8mb4', 'root', '');
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
?>
<h1>Nos produits</h1>
<ul>
<?php
$produits = $pdo->query('SELECT nom, prix FROM produits')->fetchAll(PDO::FETCH_ASSOC);
foreach ($produits as $p) {
    echo '<li>' . htmlspecialchars($p['nom']) . ' : ' . $p['prix'] . ' €</li>';
}
?>
</ul>`,
              fichiersDepart: {
                'index.php':
                  "<?php\n$pdo = new PDO('mysql:host=localhost;dbname=boutique;charset=utf8mb4', 'root', '');\n$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);\n?>\n<h1>Nos produits</h1>\n<ul>\n<?php\n\n?>\n</ul>\n",
              },
              verifier: toutes(
                sansErreurPhp,
                codeContient(/\bSELECT\b/i, 'Récupérez les produits avec une requête `SELECT`.'),
                htmlContient(/<li[\s>]/i, 'Chaque produit doit être affiché dans un `<li>`.'),
                regle(async (ctx) => {
                  const r = await ctx.sql('boutique', 'SELECT nom FROM produits');
                  const noms = r.resultats[0]?.lignes.map((l) => String(l.nom)) ?? [];
                  const texte = texteDeHtml(ctx.sortie);
                  const manquant = noms.find((nom) => !texte.includes(nom));
                  return manquant ? `Le produit « ${manquant} » est dans la table, mais pas sur la page.` : null;
                }),
              ),
            },
          ],
        },
      ],
    },
    ...chapitresPhpSuite,
  ],
};

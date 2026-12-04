<div align="center">

# Codex_

**Learn to code by doing.**

Une plateforme gratuite et open source pour apprendre à programmer en écrivant du vrai code,
étape par étape, directement dans le navigateur. Python, C/C++ et PHP + MySQL.

**[apprendre-codex.pages.dev](https://apprendre-codex.pages.dev)**

[![Vérification](https://github.com/Mario-sh/codex_/actions/workflows/verification.yml/badge.svg)](https://github.com/Mario-sh/codex_/actions/workflows/verification.yml)
[![Licence MIT](https://img.shields.io/badge/licence-MIT-green.svg)](LICENSE)
![Python](https://img.shields.io/badge/Python-Pyodide-3776AB?logo=python&logoColor=white)
![C/C++](https://img.shields.io/badge/C%2FC%2B%2B-Clang%20WebAssembly-00599C?logo=c&logoColor=white)
![PHP](https://img.shields.io/badge/PHP%208.4-php--wasm-777BB4?logo=php&logoColor=white)
![Statut](https://img.shields.io/badge/statut-en%20construction-orange)

<img src="docs/captures/demo.gif" alt="Démonstration : on écrit un programme C dans une leçon, on l'exécute, on répond à sa question dans la console, et l'exercice est validé" width="860">

</div>

---

## L'idée

On apprend à programmer en programmant, pas en lisant. Codex_ reprend la méthode qui a fait le succès de
[futurecoder](https://futurecoder.io) et l'étend à d'autres langages :

- **Des leçons courtes, découpées en étapes.** Chaque étape explique une notion, puis vous demande de l'utiliser tout de suite.
- **Une vérification automatique.** Votre code est exécuté et testé dès que vous cliquez sur « Exécuter ». Si quelque chose ne va pas, un message vous dit précisément quoi.
- **Des indices progressifs, jamais de solution toute faite.** Bloqué ? Les indices arrivent un par un. En dernier recours, les lignes qu'il reste à écrire sont proposées dans le désordre : à vous de les remettre dans l'ordre.
- **Rien à installer, rien à payer, pas de compte.** Tout s'exécute dans le navigateur grâce à WebAssembly. La progression est enregistrée localement ; on peut l'exporter dans un fichier pour la retrouver sur un autre appareil.
- **Vos solutions vous appartiennent.** « Télécharger mes solutions » donne un dossier rangé par parcours et par chapitre, avec un README qui explique comment le publier sur GitHub avec git.

## Les parcours

| Parcours | Pour qui | Ce que vous apprenez |
| --- | --- | --- |
| **Python** | Débutants complets | Les bases de la programmation, puis trois spécialités : génie logiciel, IA, cybersécurité. |
| **C / C++** | Ceux qui veulent comprendre la machine | Comprendre et construire : compilation, mémoire, pointeurs, structures, allocation dynamique, avec un mini-projet par chapitre (calculatrice, carnet de contacts, liste de tâches, jeu de la vie). En option, un entraînement façon « piscine » de 42 et d'Epitech. |
| **PHP + MySQL** | Futurs développeurs web | Pages dynamiques, formulaires, sessions, sécurité (XSS, injection SQL), base de données avec PDO, application CRUD. |

Chaque parcours propose aussi un **éditeur libre** pour expérimenter sans consigne.

<table>
  <tr>
    <td><img src="docs/captures/lecon-python.png" alt="Leçon Python avec éditeur"></td>
    <td><img src="docs/captures/lecon-c.png" alt="Exercice C"></td>
  </tr>
  <tr>
    <td><img src="docs/captures/lecon-php.png" alt="Leçon PHP avec navigateur simulé"></td>
    <td><img src="docs/captures/table-des-matieres.png" alt="Table des matières du parcours C"></td>
  </tr>
</table>

## Comment ça marche

Il n'y a **pas de serveur** : le site est un ensemble de fichiers statiques. Les langages tournent dans le navigateur, chacun dans un *Web Worker* pour ne pas bloquer la page.

| Langage | Moteur | Détails |
| --- | --- | --- |
| Python | [Pyodide](https://pyodide.org) | Console interactive `>>>`, `input()` qui attend vraiment la saisie, bouton Arrêter. |
| C / C++ | [Clang (YoWASP)](https://yowasp.org) + [browser_wasi_shim](https://github.com/bjorn3/browser_wasi_shim) | Compilation en WebAssembly, puis exécution. Le C est compilé sans optimisation pour que les comportements indéfinis ne soient pas masqués. |
| PHP | [php-wasm](https://github.com/WordPress/wordpress-playground) (PHP 8.4) | Serveur, navigateur et base **MySQL simulés** (SQLite sous le capot), avec un panneau façon phpMyAdmin. |

`input()` en Python et `scanf()` en C ont besoin de `SharedArrayBuffer`, qui exige l'**isolation cross-origin** :
le site doit être servi avec les en-têtes `Cross-Origin-Opener-Policy: same-origin` et
`Cross-Origin-Embedder-Policy: require-corp` (déjà configurés pour le serveur de développement et dans `public/_headers`).

## Lancer le projet en local

Prérequis : [Node.js](https://nodejs.org) 20 ou plus récent.

```bash
git clone https://github.com/Mario-sh/codex_.git
cd codex_
npm install
npm run dev
```

Ouvrez ensuite <http://localhost:5173>. Au premier lancement, Python et le compilateur C sont téléchargés depuis un CDN (quelques dizaines de Mo), puis mis en cache par le navigateur.

| Commande | Rôle |
| --- | --- |
| `npm run dev` | Serveur de développement avec rechargement à chaud |
| `npm run typecheck` | Vérification des types TypeScript |
| `npm run build` | Version de production dans `dist/` |
| `npm run preview` | Sert la version de production en local |

## Organisation du code

```
src/
├── cours/                 Le moteur de cours et le contenu des leçons
│   ├── types.ts           Étapes, pages, chapitres, contexte de vérification
│   ├── verifs.ts          Les vérificateurs : scénarios, tests de fonctions, moulinette…
│   ├── progression.ts     Progression enregistrée dans le navigateur
│   ├── outils/            Console, éditeur et navigateur simulé affichés à droite
│   ├── python/            Leçons Python
│   ├── c/                 Leçons C (parcours principal et entraînement piscine)
│   └── php/               Leçons PHP
├── runtimes/              Les moteurs d'exécution (Python, Clang, PHP) et leurs workers
├── composants/            Éditeur de code, console, puzzle, rendu du texte des leçons…
├── pages/                 Accueil, table des matières, leçon, éditeurs libres
└── content/parcours.ts    Description des parcours et de leur programme
```

## Écrire une leçon

Une leçon est un simple objet TypeScript. Chaque étape a un texte (Markdown simplifié), éventuellement un code de départ,
des indices, une solution et un **vérificateur** qui teste le comportement du programme :

```ts
{
  texte: `Écrivez un programme qui demande un nombre et affiche \`Pair\` s'il est pair, \`Impair\` sinon.`,
  exigences: 'Demander un nombre, afficher `Pair` ou `Impair`.',
  codeDepart: "nombre = int(input('Un nombre ? '))\n",
  verifier: toutes(
    sansErreur(),
    scenarios([
      { entrees: ['4'], contient: ['Pair'], evite: ['Impair'] },
      { entrees: ['7'], contient: ['Impair'] },
    ]),
  ),
  indices: ['Un nombre est pair si le reste de sa division par 2 vaut 0.', 'La condition s’écrit `if nombre % 2 == 0:`'],
  solution: "nombre = int(input('Un nombre ? '))\nif nombre % 2 == 0:\n    print('Pair')\nelse:\n    print('Impair')",
}
```

Le vérificateur relance le programme en coulisse avec plusieurs saisies : toute solution correcte est acceptée, et une sortie
écrite « en dur » est refusée. Pour le C, `moulinette()` compile la fonction de l'élève avec un programme de test ;
pour PHP, `ctx.requete()` et `ctx.sql()` interrogent le serveur et la base simulés.

**Style d'écriture :** vouvoiement, phrases courtes, une notion à la fois, toujours un petit exemple avant l'exercice.

## Mettre le site en ligne gratuitement

Le site est 100 % statique. Il est publié sur [Cloudflare Pages](https://pages.cloudflare.com), dont l'offre gratuite suffit :
<https://apprendre-codex.pages.dev>.

1. Connectez-vous une fois avec `npx wrangler@4 login`.
2. Publiez avec `npm run deploy` : construction, puis envoi du dossier `dist` vers le projet Cloudflare Pages `apprendre-codex` (réglages dans `wrangler.jsonc`).
3. Le fichier `public/_headers` active l'isolation cross-origin, nécessaire pour que `input()` et `scanf` attendent la saisie.

Sur un hébergeur qui ne permet pas de régler les en-têtes (GitHub Pages…), `public/isolation-sw.js` les ajoute : la page se recharge une fois à la première visite. Pour publier dans un sous-dossier, construisez avec `CODEX_BASE=/nom-du-dossier/ npm run build`.

## Contribuer

Les contributions sont les bienvenues, en particulier de nouvelles leçons et des corrections de texte.

1. Créez une branche à partir de `main`.
2. Ajoutez ou modifiez une leçon dans `src/cours/<langage>/`.
3. Vérifiez que `npm run typecheck` passe et testez votre leçon dans le navigateur : la solution doit être acceptée, une réponse fausse refusée avec un message clair.
4. Ouvrez une *pull request* en décrivant ce que vous avez ajouté.

Vous avez trouvé une erreur dans une leçon ou un bug ? Ouvrez une *issue*, ou écrivez à
[dylanlokossou@gmail.com](mailto:dylanlokossou@gmail.com). Pour discuter du projet : Discord `mvrio_h4ck`.

Le guide de contribution est dans [CONTRIBUTING.md](CONTRIBUTING.md), et le fonctionnement technique détaillé dans
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Chacun s'engage à respecter le [code de conduite](CODE_OF_CONDUCT.md).
Une faille de sécurité se signale en privé : voir [SECURITY.md](SECURITY.md).

## Feuille de route

- [x] Moteurs Python, C/C++ et PHP + MySQL dans le navigateur
- [x] Moteur de leçons : étapes, vérification, indices, puzzle des lignes à écrire, progression
- [x] Python : bases, listes, texte, dictionnaires, erreurs, modules, fichiers, objets, mini-projets
- [x] C : « Comprendre et construire » en 8 chapitres, plus l'entraînement piscine
- [x] PHP : formulaires POST, sessions, connexion, requêtes préparées, application CRUD
- [x] Export et import de la progression, téléchargement des solutions
- [x] Mise en ligne
- [ ] C++ : classes, références, bibliothèque standard
- [ ] Spécialités Python : génie logiciel, IA, cybersécurité
- [ ] Connexion à GitHub : publier ses solutions et synchroniser sa progression

## Remerciements

- [futurecoder](https://futurecoder.io), dont la pédagogie a inspiré ce projet (aucun texte n'en est repris).
- [Pyodide](https://pyodide.org), [YoWASP](https://yowasp.org), [WordPress Playground / php-wasm](https://github.com/WordPress/wordpress-playground) et [CodeMirror](https://codemirror.net), qui rendent tout cela possible dans un navigateur.

## Licence

Le code et les leçons de Codex_ sont publiés sous [licence MIT](LICENSE).

La version compilée du site embarque php-wasm, distribué sous licence GPL-2.0-or-later, et télécharge Pyodide (MPL-2.0)
et Clang (YoWASP, ISC ; LLVM sous Apache-2.0 avec exception LLVM) : chaque dépendance reste soumise à sa propre licence.

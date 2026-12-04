# Architecture de Codex_

Ce guide explique comment le code de Codex_ est organisé et comment le modifier sans rien casser.
Il complète le [README](../README.md), qui présente le projet et les commandes de base.
Chaque affirmation renvoie à un fichier : en cas de doute, le code fait foi.

## Sommaire

1. [Vue d'ensemble](#1-vue-densemble)
2. [Du chargement de la page à l'écran](#2-du-chargement-de-la-page-à-lécran)
3. [Le moteur de cours](#3-le-moteur-de-cours)
4. [Les moteurs d'exécution](#4-les-moteurs-dexécution)
5. [Les données dans le navigateur](#5-les-données-dans-le-navigateur)
6. [L'interface](#6-linterface)
7. [Le banc d'essai automatique](#7-le-banc-dessai-automatique)
8. [Recettes](#8-recettes)
9. [Conventions](#9-conventions)
10. [Déploiement](#10-déploiement)

## 1. Vue d'ensemble

Codex_ est un site statique : React 19 et TypeScript, construit par Vite 8. Il n'y a aucun serveur à nous.
Le code de l'élève s'exécute dans le navigateur, dans des *Web Workers*.

Le code se répartit en quatre couches :

- **le contenu** : les leçons (`src/cours/python|c|php/`) et la description des parcours (`src/content/`) ;
- **le moteur de cours** : types, ordre d'ouverture, progression, vérificateurs (`src/cours/*.ts`, `src/cours/outils/`) ;
- **les moteurs d'exécution** : Python, C/C++ et PHP, chacun dans son worker (`src/runtimes/`) ;
- **l'interface** : pages, composants et feuille de style (`src/pages/`, `src/composants/`, `src/styles.css`).

Le trajet d'une exécution, de la page au worker :

```text
index.html ─► src/main.tsx ─► src/App.tsx ─► useRoute() (src/routeur.ts)
                                  │
     ┌──────────────┬─────────────┼────────────────┬──────────────────┐
  Accueil       PageLigne    CoursOuVerrou    PageProgression   EditeurLibre*
                                  │
                              PageCours ──► OutilConsole | OutilEditeur | OutilWeb
                                  │                        │ « Exécuter »
                                  ▼                        ▼
                     étape.verifier(ctx)          src/runtimes/moteurs.ts
                     (src/cours/verifs.ts)                 │
                                  │ ctx.executer()         ▼
                                  └──────────► python.worker | clang.worker + wasi.worker | php.worker
```

Fichiers utiles que le README ne mentionne pas :

```text
autotest.html, src/autotest/   Banc d'essai des leçons (développement seulement)
src/cours/index.ts             Plans des parcours, chargement d'un parcours, localisation d'une page
src/cours/plan.ts, contenu.ts  Plan d'un cours ; tout le contenu d'un bloc (banc d'essai, construction)
src/composants/Chargement.tsx  Écrans de chargement et d'erreur des pages téléchargées à la demande
src/cours/acces.ts             Ouverture des pages dans l'ordre
src/cours/execution.ts         Exécution cachée, chargement d'un moteur
src/profil.ts, src/stockage.ts Nom d'utilisateur ; localStorage, export et import
src/solutions.ts, src/zip.ts   « Télécharger mes solutions »
public/_headers, isolation-sw.js  En-têtes COOP/COEP (voir 4.7)
```

## 2. Du chargement de la page à l'écran

1. `index.html` contient un petit script : si la page n'est pas isolée (`crossOriginIsolated`), il enregistre
   `public/isolation-sw.js` et recharge la page une fois (garde-fou : clé `codex-isolation` en `sessionStorage`).
   Voir [4.7](#47-isolation-cross-origin).
2. `src/main.tsx` monte `<App />` en `StrictMode` et importe `src/styles.css`.
3. `src/App.tsx` lit la route, met à jour `document.title`, affiche l'en-tête (sauf sur une page de cours,
   qui a sa propre barre) puis la page. Sans profil, il ouvre la fenêtre `Bienvenue`.
4. `src/routeur.ts` lit le fragment d'URL (`#/…`) avec `useSyncExternalStore` sur `hashchange`,
   et remonte en haut de la page à chaque changement.

| Fragment | Page affichée |
| --- | --- |
| `#/` | `pages/Accueil.tsx` |
| `#/ligne/<parcours>` | `pages/PageLigne.tsx` (table des matières) ; `<parcours>` vaut `python`, `c` ou `php` |
| `#/cours/<parcours>/<page>` | `CoursOuVerrou` (dans `App.tsx`), puis `pages/PageCours.tsx` si la page est ouverte |
| `#/editeur/<langage>` | `EditeurLibreConsole` (`python`, `c`, `cpp`) ou `EditeurLibrePhp` (`php`) |
| `#/progression` | `pages/PageProgression.tsx` (tableau de bord) |
| autre | `Introuvable` (dans `App.tsx`) |

L'ancienne adresse `#/bac-a-sable/<langage>` mène toujours à l'éditeur libre.
Pour écrire un lien, utilisez l'objet `liens` de `routeur.ts` (`liens.cours('c', 'c-pointeurs')`) plutôt qu'une chaîne.

**Téléchargement à la demande.** Le fichier principal contient React, l'accueil, la table des matières et le plan
des cours (voir [3.2](#32-registre-accès-et-progression)). `App.tsx` charge avec `React.lazy` la page de cours,
les éditeurs libres et le tableau de bord : CodeMirror et les moteurs ne sont téléchargés qu'avec eux.
Le contenu d'un parcours (`src/cours/python|c|php/`) arrive à l'ouverture d'une de ses pages, en même temps que
le code de `PageCours`. Pendant ce temps, `composants/Chargement.tsx` affiche la mise en page qui va suivre
(barre, chapitre et titre de la leçon) ; si le téléchargement échoue, il propose de réessayer.
Une nouvelle page lourde se branche de la même façon : `lazy()` dans `App.tsx`, avec un écran de chargement.

## 3. Le moteur de cours

### 3.1 Les types (`src/cours/types.ts`)

- `Cours` : `ligne` (identifiant du parcours), `langage`, `introduction`, `chapitres`, et `modules` facultatifs.
- `Chapitre` : `titre`, `pages`, et `module` s'il appartient à un module facultatif. La valeur de `module`
  doit être le `titre` d'une entrée de `Cours.modules`.
- `PageCours` : `id`, `titre`, `outil` (`'console'`, `'editeur'` ou `'web'`), `langage` (pour mêler C et C++), `etapes`.
- `Etape` : `texte` (Markdown simplifié), `exigences` (volet « Ce qui est attendu »), `verifier` ou `qcm`,
  `indices`, `solution`, `codeDepart` ou `fichiersDepart` (PHP), `fichier`, `outil`.
  Une étape sans `verifier` ni `qcm` est une étape de lecture, validée par « Continuer ».
  Le champ `puzzle` est un ancien réglage, sans effet.
- `ContexteVerification` : ce que reçoit un vérificateur (code, sortie, erreurs, issue, saisies, fichiers et URL
  pour PHP) et trois fonctions : `executer()` (Python et C), `requete()` et `sql()` (PHP).
- `Verificateur` renvoie un `Verdict` : `{ ok: true }` ou `{ ok: false, message? }`.

### 3.2 Registre, accès et progression

- `src/cours/index.ts` : `PLANS` donne le plan de chaque parcours (chapitres, modules, titre, outil et nombre
  d'étapes des pages), sans le texte ni les vérificateurs. Il vient du module `virtual:plans-des-cours` :
  à la construction, le plugin `plansDesCours` de `vite.config.ts` exécute `src/cours/contenu.ts` et n'écrit que
  le plan (`planDuCours()`, `src/cours/plan.ts`) ; en développement, le plan est calculé dans le navigateur.
  Il suit donc tout seul les leçons ajoutées ou modifiées. L'accueil, la table des matières, le tableau de bord,
  les pages verrouillées et « Télécharger mes solutions » n'utilisent que lui.
  `chargerCours(parcours)` télécharge le contenu complet d'un parcours, une seule fois.
  `src/cours/contenu.ts` (`COURS`, tout le contenu d'un bloc) ne sert qu'au banc d'essai et à la construction.
- `localiserPage(cours, id)` (dans `index.ts`) trouve une page dans un plan ou un contenu complet,
  avec sa précédente, sa suivante et son numéro. La numérotation (« Page 3 sur 40 ») reste dans la suite de la page :
  le parcours principal ou un module.
- `src/cours/acces.ts` : une page s'ouvre quand la précédente **de la même suite** est terminée.
  Un module facultatif s'ouvre dès le départ. Une page terminée reste ouverte. `pageDeReprise()` choisit la page
  du bouton « Continuer ».
- `src/cours/progression.ts` : un objet `{ "<parcours>/<page>": { etapes, terminee, fin? } }` en localStorage,
  partagé par `useProgression()`. `validerEtape()` avance d'une étape. Un événement `storage` synchronise les onglets.

### 3.3 Une étape, de l'exécution au verdict (`src/pages/PageCours.tsx`)

1. Le code de l'éditeur (ou les fichiers PHP) est mémorisé par page. Une étape sans `codeDepart`
   reprend le code de l'étape précédente.
2. L'outil affiché à droite lance le programme et transmet un `DonneesExecution` (`src/cours/outils/commun.ts`).
3. `surExecution()` construit le `ContexteVerification` et appelle `etape.verifier(ctx)`.
4. Réussite : `validerEtape()`, puis le code de départ de l'étape suivante s'il y en a un.
   Échec : le message s'affiche dans une bulle (zone `aria-live`). Une exception devient un message, sans planter la page.

Les indices s'affichent un par un. Après le dernier, `lignesDuPuzzle()` propose les lignes de la solution
absentes du code déjà fourni, dans le désordre (`composants/Puzzle.tsx`). En dessous de trois lignes, pas de puzzle.

`src/cours/execution.ts` fournit `executerEnCoulisse()` : il relance un programme sans l'afficher, envoie les saisies
une à une et les recopie dans la sortie. Il s'arrête après 6 secondes d'exécution (`tropLong`, `DELAI_EXECUTION_MS`
dans `runtimes/types.ts`) ou quand les saisies prévues sont épuisées (`saisiesEpuisees`). Les 6 secondes partent de
`debutExecution()`, que le moteur appelle quand le programme démarre : le chargement et la compilation C n'en font pas
partie. La compilation est bornée à part (30 s) ; au-delà, l'issue est `erreur-compilation`.
`useChargement()` charge un moteur et affiche son état.

### 3.4 Les vérificateurs (`src/cours/verifs.ts`)

| Famille | Briques |
| --- | --- |
| Combinaisons | `toutes(...)` (la première qui échoue donne son message), `regle(f)` (vérification écrite à la main) |
| Exécution visible | `sansErreur()`, `sortieEgale()`, `sortieContient()` |
| Code source | `codeUtilise()`, `codeEvite()` (hors commentaires et chaînes, grâce à `codeUtile()`), `codeContient()` (code brut) |
| Tests cachés | `scenarios([...])` (saisies, sortie exacte, `contient`, `evite`), `testsFonction()` (Python, valeurs comparées avec `repr()`) |
| C | `moulinette({ tests, attendu, cas })`, `interdites()`, `interditesHorsMain()`, `sansMain()` |
| PHP | `sansErreurPhp`, `pageContient()`, `htmlContient()`, `texteDeHtml()` ; dans `regle()`, `ctx.requete()` et `ctx.sql()` |
| Explications | `decrireDifference()`, `expliquerErreurPython()`, `expliquerErreurC()` |

La moulinette ajoute `#define main ldc_main_eleve` avant le code de l'élève : son `main` est mis de côté,
et le programme de test (`tests`) appelle ses fonctions. Chaque ligne affichée est comparée à `attendu`.

Les erreurs fréquentes sont expliquées en une phrase par deux tables, `ERREURS_PYTHON` et `ERREURS_C`.
La première expression qui correspond l'emporte : gardez les motifs généraux en dernier.

Certains fichiers de contenu définissent leurs propres outils : `testsPython()` et `parties()`
dans `python/approfondir.ts`, `essais()` et `deroulement()` dans `c/construire-01-02.ts`,
`scenario()` et la remise en état de la base (`restaurer()`, `effacerDepuis()`) dans `php/suite.ts`.

### 3.5 Les outils et le contenu

- `src/cours/outils/OutilConsole.tsx` : console Python `>>>`. Chaque ligne est exécutée et vérifiée ; un bloc
  incomplet (`for …:`) attend la suite.
- `src/cours/outils/OutilEditeur.tsx` : éditeur et console (Python, C, C++).
- `src/cours/outils/OutilWeb.tsx` : fichiers du projet, navigateur simulé et base de données (PHP).
- `src/cours/python/index.ts` assemble les chapitres de `bases.ts`, `logique.ts`, `donnees.ts` et `approfondir.ts`.
- `src/cours/c/index.ts` assemble les chapitres `construire-*.ts`, puis le module « Entraînement piscine (facultatif) »
  (jour 00 écrit sur place, puis `jours-01-02.ts` et `jours-03-05.ts`) grâce à `enModule()`.
- `src/cours/php/index.ts` contient les premiers chapitres et ajoute ceux de `suite.ts`.
- `src/content/parcours.ts` décrit les parcours pour l'interface (couleurs, objectifs, stations à venir).
  Ce n'est pas le contenu des leçons. `src/content/exemples.ts` contient le code de départ des éditeurs libres.

## 4. Les moteurs d'exécution

### 4.1 Principe commun

- `src/runtimes/types.ts` définit l'interface `MoteurConsole` (`charger`, `executer`, `envoyerSaisie`, `arreter`),
  l'`IssueExecution` (`termine`, `erreur`, `erreur-compilation`, `arrete`) et les messages communs des workers.
- `src/runtimes/moteurs.ts` garde **un seul moteur par langage** pour toute la visite : Python n'est chargé qu'une fois.
- Les workers sont importés avec le suffixe Vite `?worker` (format ES, voir `worker` dans `vite.config.ts`).
  `charger()` crée le worker au premier besoin et envoie `init`. Le worker répond par des messages `progression`,
  puis `pret` ou `echec-chargement`. Si le fichier du worker manque (onglet resté ouvert pendant une nouvelle
  publication), `onerror` arrive sans message : `demarrageImpossible()` demande alors de recharger la page.
- `src/runtimes/worker-scope.ts` type la portée du worker sans la bibliothèque `webworker` de TypeScript.

### 4.2 Attendre la saisie : `input()` et `scanf()`

Le code de l'élève lit l'entrée standard de façon **synchrone**. `src/runtimes/stdin-channel.ts` partage un
`SharedArrayBuffer` entre la page et le worker : `[état][longueur][octets UTF-8]`, 64 Kio de données.
Le worker publie `demande-saisie`, puis se bloque avec `Atomics.wait()`. La page écrit la ligne avec `ecrireStdin()`
et le réveille avec `Atomics.notify()`. Une valeur `null` ferme l'entrée.

### 4.3 Python

- `src/runtimes/python/python.worker.ts` charge Pyodide depuis jsDelivr (`PYODIDE_VERSION`), branche stdout,
  stderr et stdin, puis exécute `executer.py`.
- `src/runtimes/python/executer.py` exécute le code comme un fichier `main.py` (`_ldc_executer`) ou une ligne de console
  (`_ldc_console`, variables conservées) et retire les lignes internes des traces d'erreur.
  Codes renvoyés : de 0 à 255 sortie normale, `-1` exception, `-2` arrêt, `-3` instruction incomplète.
  Comme pour un vrai processus, `sys.exit(n)` est ramené entre 0 et 255 (`sys.exit(-1)` donne 255) : il ne se confond
  pas avec les codes internes. `sys.exit("message")` affiche le message sur la sortie d'erreur et donne 1.
- « Arrêter » écrit 2 (SIGINT) dans un second tampon partagé : Python lève `KeyboardInterrupt`.
  Sans réponse après 1,5 s, `moteur-python.ts` détruit le worker ; il sera recréé au prochain lancement.

### 4.4 C et C++

- `src/runtimes/clang/moteur-c.ts` : un `ServiceClang` unique compile pour C et C++.
- `src/runtimes/clang/clang.worker.ts` charge Clang (YoWASP) depuis jsDelivr (`CLANG_VERSION`), télécharge ses fichiers
  avec `runLLVM(null, {}, { fetchProgress })` (environ 20 Mo compressés ; la taille vient de `Content-Length`), puis fait
  une compilation à blanc pour tout préparer. Options : `-std=c17` ou `-std=c++17`, `-Wall -Wextra`, `-O0` en C (pour ne pas masquer
  les comportements indéfinis), `-O1` et `-fno-exceptions` en C++, pile de 1 Mio placée en début de mémoire.
  Un petit fichier ajouté (`RUNTIME_LDC`) désactive le tampon de stdout.
- `src/runtimes/clang/wasi.worker.ts` exécute le `.wasm` avec `@bjorn3/browser_wasi_shim`. **Un worker par exécution** :
  « Arrêter » le détruit. Les plantages WebAssembly sont traduits en français (`expliquerPlantage()`).
  Il envoie `debut` juste avant de lancer le programme (voir `debutExecution()` en 3.3).
- « Arrêter » pendant la compilation rend la main tout de suite ; le résultat de cette compilation est ignoré.

### 4.5 PHP

- `src/runtimes/php/php.worker.ts` démarre PHP 8.4 (`@php-wasm/web`). Les fichiers de l'élève sont écrits dans `/www`,
  servis par `PHPRequestHandler`. Formulaires, cookies et sessions fonctionnent ; les redirections sont suivies (10 au plus).
- `MoteurPhp` envoie les demandes une à une (requêtes, SQL du panneau) : chacune a 6 secondes (`DELAI_EXECUTION_MS`).
  PHP ne peut pas être interrompu de l'intérieur : au-delà, le worker est remplacé et relancé sans bruit.
  « Arrêter » fait de même (`MoteurPhp.redemarrer()`).
- Une requête trop longue donne, avec l'option `{ visible: true }` (navigateur simulé), une réponse 500 marquée `tropLong`
  et expliquée par `MESSAGE_TROP_LONG` ; `OutilWeb` la transmet comme une issue `arrete`, que `sansErreurPhp` explique.
  Sans l'option (`ctx.requete()` des vérifications), elle lève `ScriptTropLong` : le message arrive à l'élève quel que
  soit le vérificateur.
- Après un redémarrage, la session et les cookies sont perdus. Les bases sont rechargées depuis IndexedDB : les
  modifications faites par le script coupé sont perdues.
- `vite.config.ts` remplace les autres versions de PHP par `version-stub.ts`, retire l'extension `intl`
  (fichier de 30 Mo) et importe les `.wasm` de php-wasm comme des URL.

### 4.6 La base MySQL simulée

`src/runtimes/php/mysql-simule.php` est préchargé avant chaque script (dossier `/internal/shared/preload/`).
Avant l'écriture des fichiers, `php.worker.ts` remplace `new PDO(` par `new \MySQL_Simule\PDO(`, sans tenir compte
de la casse (`new pdo(` aussi), comme PHP pour les noms de classes.

- Chaque base est un fichier SQLite : `/data/mysql/<nom>.sqlite`.
- Le SQL « façon MySQL » est traduit (`AUTO_INCREMENT`, `ENGINE=…`, `SHOW TABLES`, `DESCRIBE`…).
  Les erreurs reprennent les codes MySQL (1045, 1049, 1146…).
- Connexion comme avec XAMPP : hôte `localhost`, utilisateur `root`, mot de passe vide, port 3306.
- Seul PDO est simulé (pas `mysqli`). `USE` ne change pas la base d'une connexion déjà ouverte.
- Après chaque requête, le worker compare une empreinte des fichiers. Si elle a changé, la page enregistre
  les bases dans IndexedDB (clé `mysql-simule/bases`, via `idb-keyval`).
- Le panneau façon phpMyAdmin (`composants/PanneauBases.tsx`) appelle `panneauApercu()` et `panneauSql()`.

### 4.7 Isolation cross-origin

`SharedArrayBuffer` n'existe que si la page est « isolée » : en-têtes `Cross-Origin-Opener-Policy: same-origin`
et `Cross-Origin-Embedder-Policy: require-corp`. Ils viennent de trois endroits :

- en développement : `server.headers` et `preview.headers` dans `vite.config.ts` ;
- en production : `public/_headers` (Cloudflare, Netlify) ;
- ailleurs : `public/isolation-sw.js` les ajoute à chaque réponse, enregistré par le script de `index.html`.

`isolationActive()` (`moteurs.ts`) vérifie l'isolation. Sans elle, `useChargement()` et `EditeurLibreConsole`
affichent un message au lieu de charger le moteur.

### 4.8 D'où viennent les fichiers téléchargés

| Moteur | Source | Version |
| --- | --- | --- |
| Pyodide | CDN jsDelivr, au premier chargement | `PYODIDE_VERSION` dans `python.worker.ts` |
| Clang (YoWASP) | CDN jsDelivr, au premier chargement | `CLANG_VERSION` dans `clang.worker.ts` |
| PHP 8.4 (php-wasm) | Paquet npm, copié par Vite dans `dist/assets/` (environ 20 Mo par `.wasm`) | `package.json` |
| browser_wasi_shim | Paquet npm, intégré au code | `package.json` |

Les paquets npm `pyodide` et `@yowasp/clang` ne servent qu'aux types et à noter la version :
pour changer de version, modifiez la constante **et** `package.json`.

Le dossier `public/runtimes/` figure dans `.gitignore`, mais aucun code ni script ne le lit ou ne le remplit.
C'est un reste ; vous n'avez rien à y mettre.

## 5. Les données dans le navigateur

Tout passe par `src/stockage.ts`, qui ajoute le préfixe `codex:` et ignore les erreurs (navigation privée, stockage plein).

| Clé (après `codex:`) | Contenu | Écrite par |
| --- | --- | --- |
| `progression` | État de chaque page : `{ "<parcours>/<page>": … }` | `cours/progression.ts` |
| `profil` | `{ nom, depuis }` | `profil.ts` |
| `derniere-page/<parcours>` | Dernière page ouverte, pour « Continuer » | `cours/progression.ts` |
| `cours/<parcours>/<page>/code` | Code de l'éditeur d'une page | `pages/PageCours.tsx` |
| `cours/<parcours>/<page>/fichiers` | Fichiers PHP d'une page | `pages/PageCours.tsx` |
| `bac-a-sable/python`, `/c`, `/cpp` | Code des éditeurs libres | `pages/EditeurLibreConsole.tsx` |
| `bac-a-sable/php/fichiers` | Fichiers de l'éditeur libre PHP | `pages/EditeurLibrePhp.tsx` |
| `bac-a-sable/php/sql` | Dernier script SQL du panneau | `composants/PanneauBases.tsx` |

Hors localStorage : les bases MySQL simulées (IndexedDB, clé `mysql-simule/bases`) et `codex-isolation` (`sessionStorage`).

- **Profil** : `src/profil.ts` garde le nom (2 à 30 caractères : lettres, chiffres, espaces, `.`, `_`, `'`, `-`).
  `src/composants/Bienvenue.tsx` le demande dans un `<dialog>` modal qu'Échap ne ferme pas.
  Le même `FormulaireNom` sert à le modifier dans le tableau de bord.
- **Export et import** (`composants/SauvegardeProgression.tsx`) : un fichier JSON
  `{ application: 'Codex_', format: 1, date, donnees, bases }`. `donnees` contient toutes les clés `codex:` ;
  `bases`, les bases MySQL simulées d'IndexedDB (nom du fichier → contenu en base64). `exporterSauvegarde()` et
  `restaurerSauvegarde()` (`src/stockage.ts`) s'en chargent. L'import remplace tout, puis recharge la page.
  Les anciens fichiers n'ont pas de `bases` : leur import laisse les bases du navigateur intactes.
  Le `progression.json` de l'archive des solutions est le même fichier.
- **Solutions** : `src/solutions.ts`, chargé au clic, range le code dans
  `parcours-codex_/<parcours>/<NN>-<chapitre>/<NN>-<page>.<ext>` (un dossier par page PHP),
  ajoute un `README.md` et `progression.json`. `src/zip.ts` crée l'archive, sans compression.
- **Remise à zéro** : `effacerProgression()` efface un parcours ou tout, et les bases PHP si besoin ; la page se recharge.

Pour une nouvelle donnée, passez par `lire`, `ecrire` ou `useEtatMemorise` : export, import et remise à zéro la prendront en compte.

## 6. L'interface

- `src/pages/` : une page par route (voir [2](#2-du-chargement-de-la-page-à-lécran)).
- `src/composants/Commun.tsx` : en-tête du site, logo, `IndicateurMoteur`, `BoutonConfirme` (confirmation au second clic).
- `EditeurCode.tsx` : CodeMirror 6, indentation de 4 espaces, Ctrl+Entrée ou Cmd+Entrée pour exécuter.
- `Console.tsx` : sortie (`role="log"`), champ de saisie et historique.
- `Texte.tsx` : le Markdown simplifié des leçons (paragraphes, `code`, gras, italique, liens, listes, `> ` encadré,
  `### ` titre, blocs de code `python`, `c`, `cpp`, `php` ou `texte`).
- `NavigateurPhp.tsx` : la page produite par PHP dans une iframe `sandbox`. Un script injecté intercepte liens
  et formulaires et les renvoie au serveur simulé par `postMessage`.
- **Accueil** : `Constellations.tsx` dessine le ciel dans un `<canvas>` fixe (`aria-hidden`), en pause quand l'onglet
  est caché. `TerminalAnime.tsx` tape, exécute et « vérifie » trois petits programmes ; il attend quand il sort de l'écran.

`src/styles.css` est une seule feuille, découpée en sections par des commentaires `/* ---- Nom */` : base, boutons,
en-tête, accueil, table des matières, page de cours, espace de code, console, PHP, bac à sable, tableau de bord,
responsive, accueil (terminal, sections, pied de page). Les classes suivent la forme `bloc__element` et `bloc--variante`,
en français. Les états passent par des attributs `data-` (`data-etat`, `data-outil`, `data-phase`, `data-menu`).

Variables principales (`:root`) : couleurs de texte (`--texte`, `--texte-doux`, `--muet`), filets (`--filet`),
actions (`--bleu`, `--vert`, `--rouge`), fonds sombres (`--nuit*`, `--ardoise*`), thème du code (`--monokai-*`, `--console-*`),
polices (`--police`, `--police-code`), mesures (`--rayon`, `--gouttiere`, `--hauteur-entete`) et focus (`--anneau`).
La couleur d'un parcours arrive par `--couleur`, posée par `couleurDe()` à partir de `COULEURS` (`content/parcours.ts`).

Accessibilité :

- `:focus-visible` dessine un anneau partout ; les zones sombres passent à `--anneau-sombre`.
- `prefers-reduced-motion: reduce` coupe animations et transitions en CSS. En JavaScript, `PageCours` défile sans
  animation, le terminal montre directement le premier programme vérifié, et le ciel reste fixe.
- Retour du vérificateur en `aria-live="polite"`, `aria-current` dans les navigations, icônes en `aria-hidden`.

### Éditeurs des cours : collage refusé, Annuler et Rétablir

- **Collage refusé** : dans les cours, le code se tape au clavier. Avec la prop `collageInterdit`, `EditeurCode` refuse
  le texte collé ou déposé venu d'ailleurs (gestionnaires `paste` et `drop`) et affiche quelques secondes `.editeur__refus`.
  Ce qui a été copié ou coupé dans un éditeur du site reste recollable (liste `copiesInternes`, en mémoire, 30 textes au plus).
- `Console` reçoit la même prop : coller une instruction dans la console Python des cours est refusé (`.console__refus`),
  mais répondre à `input()` reste libre, et un texte copié dans un éditeur du site y est accepté (`estCopieInterne`).
- `OutilEditeur`, `OutilWeb` et `OutilConsole` l'activent ; les éditeurs libres autorisent le collage.
  Un nouvel outil de cours doit l'activer aussi. C'est une barrière pédagogique, pas une sécurité : elle se contourne.
- **Annuler / Rétablir** : `useHistorique()` relie un éditeur (prop `historique`) à `<BoutonsHistorique>`, tous deux dans
  `EditeurCode.tsx`. Les boutons appellent `undo` et `redo` de `@codemirror/commands` ; `undoDepth` et `redoDepth`
  disent s'ils sont actifs. Ils sont dans la barre de `OutilEditeur`, `OutilWeb` et des deux éditeurs libres.

## 7. Le banc d'essai automatique

Le banc rejoue les solutions de toutes les étapes. Il n'existe qu'en développement : `autotest.html` n'est pas une
entrée de la construction Vite.

Avec `npm run dev` en marche, ouvrez par exemple `http://localhost:5173/autotest.html?ligne=c&page=c-projet-,c-pointeurs`.
`ligne` vaut `python`, `c` ou `php`. `page` contient un ou plusieurs **préfixes** d'identifiant, séparés par des virgules.
Sans paramètre, tout est testé, ce qui est long.

Pour chaque étape qui a un vérificateur (`src/autotest/main.ts`) :

1. **Le code de départ** (outils éditeur et web) est exécuté et vérifié : il devrait être refusé.
   Sinon, la colonne affiche « acceptée (à vérifier) » : l'étape se validerait sans rien faire.
2. **La solution** doit être acceptée. En console, ses lignes sont tapées une à une. Dans l'éditeur, le programme
   reçoit les saisies `SAISIES_PAR_DEFAUT` (`4`, `7`, `2`, `1`, `0`…). En C, `completerSolutionC()` insère la fonction
   de la solution dans le code de départ. En PHP, la solution remplace le fichier indiqué par `etape.fichier`, ou le plus
   ressemblant ; une solution d'une ligne sans `<` est tapée dans le formulaire GET de `index.php`.

Le code et les fichiers passent d'une étape à l'autre, comme dans la page.
**Attention** : au démarrage, le banc vide les bases MySQL simulées de ce navigateur (`viderBases()`).

Où lire les résultats :

- le tableau (la colonne « Étape » commence à 1) et la ligne d'état ;
- le titre de l'onglet devient `FINI <n> KO` à la fin ;
- dans la console du navigateur, `window.__resultats` (même tableau que `window.__autotest`).
  Chaque entrée : `ligne`, `page`, `etape` (commence à **0**), `solution`, `message`, `depart`, `messageDepart`, `duree`.

```js
__resultats.filter((r) => r.solution === 'ko').map((r) => `${r.page}#${r.etape + 1} : ${r.message}`)
```

Deux échecs sont connus et normaux (numéros de la colonne « Étape ») :

- `hasard#3` (pierre-feuille-ciseaux) : la première saisie par défaut, `4`, n'est pas un coup valable.
  `bat['4']` lève `KeyError`, et `sansErreur()` refuse l'exécution visible. Les essais cachés, eux, réussissent.
- `c-projet-nombre-mystere#2` (boucle sans limite d'essais) : avec le secret `4`, les saisies par défaut ne le trouvent
  jamais. Elles s'épuisent, l'exécution est arrêtée et `sansErreur()` refuse.

Après la modification d'une leçon, rechargez la page du banc : le rechargement à chaud ne relance pas les tests.

## 8. Recettes

### 8.1 Ajouter une page de cours

1. Ouvrez le fichier du chapitre dans `src/cours/<langage>/` et ajoutez un objet `PageCours` dans `pages`.
   L'`id` doit être unique dans le parcours : il sert dans l'URL et dans la progression.
   Ne renommez pas l'`id` d'une page publiée : les élèves perdraient leur progression.
2. Pour un nouveau chapitre, exportez-le et ajoutez-le à `chapitres` dans `src/cours/<langage>/index.ts`.
   L'ordre du tableau est l'ordre d'ouverture. Pour un module facultatif, voir `enModule()` dans `c/index.ts`.
   Le plan (accueil, table des matières) se met à jour tout seul : il est tiré du contenu.
3. Écrivez les étapes : une explication avec un petit exemple, puis la consigne.

```ts
{
  id: 'moyenne',
  titre: 'Calculer une moyenne',
  outil: 'editeur',
  etapes: [
    {
      texte: `… un exemple, puis la consigne …`,
      exigences: 'Afficher la moyenne des deux nombres saisis.',
      codeDepart: "a = int(input('Premier nombre ? '))\nb = int(input('Second nombre ? '))\n",
      verifier: toutes(
        sansErreur(),
        scenarios([
          { entrees: ['4', '6'], contient: ['5'] },
          { entrees: ['3', '4'], contient: ['3.5'] },
        ]),
      ),
      indices: ['La moyenne de deux nombres est leur somme divisée par 2.', 'Les parenthèses comptent : `(a + b) / 2`.'],
      solution: "a = int(input('Premier nombre ? '))\nb = int(input('Second nombre ? '))\nprint((a + b) / 2)",
    },
  ],
},
```

4. **Vérificateur** : commencez par `sansErreur()` (ou `sansErreurPhp`), puis testez le comportement
   (`scenarios`, `testsFonction`, `moulinette`, `ctx.requete`) avec plusieurs saisies. Ne lisez le code source
   (`codeUtilise`) que pour exiger une notion précise.
5. **Indices** : du plus général au plus précis. Le dernier peut donner une ligne, jamais tout le programme.
6. **Solution** : le code complet attendu à la fin de l'étape. En C, la fonction seule suffit pour le banc.
   Le puzzle est calculé à partir d'elle.
7. **Test** : `npm run typecheck`, puis le banc (`?ligne=<parcours>&page=<id>`), puis le navigateur.
   La solution doit passer, une réponse fausse doit être refusée avec un message clair.

### 8.2 Ajouter un vérificateur

- Utile à plusieurs parcours : ajoutez-le à `src/cours/verifs.ts`, avec un commentaire `/** … */`.
  Propre à un chapitre : une fonction locale dans le fichier de contenu, comme `testsPython()`.
- Il renvoie un `Verificateur`. Pour un test ponctuel, `regle()` suffit : renvoyer un texte signale un échec.
- Pour relancer le programme, utilisez `ctx.executer(code, saisies)` et traitez `tropLong`, `saisiesEpuisees`
  et `issue` avant de lire la sortie (voir `scenarios()`).
- En PHP, `ctx.requete()` lève `ScriptTropLong` si la page dépasse 6 secondes : rien à traiter, le message parvient
  à l'élève.
- En PHP, une vérification qui écrit dans la base doit la remettre en état (voir `restaurer()` dans `php/suite.ts`).
- Pour expliquer une nouvelle erreur, ajoutez un couple `[motif, explication]` à `ERREURS_PYTHON` ou `ERREURS_C`,
  avant les motifs plus généraux.

### 8.3 Modifier un moteur

- Gardez l'interface `MoteurConsole`. Un nouveau message entre la page et le worker se déclare dans le type
  exporté par le worker (`MessagePython`, `MessageClang`, `MessagePhp`) et se traite des deux côtés.
- Changement de version : constante du worker et `package.json` (voir [4.8](#48-doù-viennent-les-fichiers-téléchargés)).
  Après une mise à jour de php-wasm, vérifiez `vite.config.ts` (versions remplacées, extension `intl`).
- Testez dans l'éditeur libre (`#/editeur/python`, `#/editeur/c`, `#/editeur/php`) : saisie, « Arrêter »,
  boucle infinie, erreur. Puis passez le banc sur quelques pages de chaque outil.

## 9. Conventions

- **Noms en français** : variables, fonctions, types, classes CSS, messages de commit.
  Les préfixes `ldc`, `_ldc_` et `__ligneDeCode` viennent de l'ancien nom du projet, « Ligne de code » :
  ils évitent les collisions avec le code de l'élève, gardez-les.
- **Messages des vérificateurs** : impersonnels, jamais « je » (« Votre programme affiche… », « On attend… »).
  Ils disent précisément quoi regarder, sans donner la réponse.
- **Leçons** : vouvoiement, phrases courtes, une notion à la fois, un petit exemple avant chaque exercice.
  « Bravo » avec modération. Guillemets français « » et espace avant les deux-points.
- **Code** : TypeScript strict (`noUnusedLocals`, `noUnusedParameters`), fichiers en UTF-8 avec fins de ligne LF
  (`.gitattributes`). Lancez `npm run typecheck` avant chaque commit.

## 10. Déploiement

- `npm run build` vérifie les types puis construit le site dans `dist/`. La construction exécute le contenu des
  cours pour en tirer le plan (voir [3.2](#32-registre-accès-et-progression)) : une leçon qui lève une erreur à
  son chargement arrête la construction.
- `npm run deploy` construit, puis envoie `dist/` vers le projet Cloudflare Pages `apprendre-codex`
  (`npx --yes wrangler@4 pages deploy dist --project-name apprendre-codex --branch main`). Adresse : <https://apprendre-codex.pages.dev>.
  `wrangler.jsonc` décrit le projet : des fichiers statiques seulement, sans code serveur. `public/404.html` fait répondre 404
  aux fichiers manquants : sans lui, Pages renverrait `index.html`, et un onglet resté ouvert après une publication
  recevrait une page HTML à la place d'un ancien script.
  Si l'envoi échoue avec « Failed to upload files » alors que les deux fichiers `php_8_4-*.wasm` (20 Mo chacun) ont
  changé, la connexion a lâché sur un envoi groupé trop gros : publiez d'abord une copie de `dist/` sans l'un des deux
  (`--branch essai`), puis `dist/` en entier. Cloudflare garde les fichiers déjà reçus.
- L'ancienne adresse, <https://codex.dylanelokossousoton.workers.dev>, est un petit Worker Cloudflare nommé `codex` qui
  renvoie (302) chaque demande vers la même page de <https://apprendre-codex.pages.dev>. Le navigateur garde la partie
  après « # », donc la leçon ouverte.
  Connectez-vous une fois avec `npx wrangler@4 login`. `public/_headers`, copié dans `dist/`, active l'isolation.
- Pour publier dans un sous-dossier : `CODEX_BASE=/nom-du-dossier/ npm run build` (option `base` de `vite.config.ts`).
  Le service worker est enregistré par rapport à `document.baseURI`, et les images de l'accueil utilisent
  `import.meta.env.BASE_URL`.
- Les hébergeurs gratuits limitent la taille d'un fichier (25 Mo sur Cloudflare) : c'est pourquoi `vite.config.ts`
  retire l'extension `intl` de PHP. Vérifiez cette limite si vous ajoutez un gros fichier.

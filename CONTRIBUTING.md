# Contribuer à Codex_

Merci de votre intérêt pour Codex_. Les contributions sont les bienvenues, surtout de nouvelles leçons
et des corrections de texte. Pour le fonctionnement interne, lisez [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
En participant, vous acceptez le [code de conduite](CODE_OF_CONDUCT.md).

## Préparer l'environnement

Il vous faut [Node.js](https://nodejs.org) 22 (ou 20.19 au minimum), et git.

```bash
git clone https://github.com/<votre-identifiant>/codex_.git
cd codex_
npm install
npm run dev
```

Ouvrez <http://localhost:5173>. Au premier lancement, Python et le compilateur C sont téléchargés depuis un CDN.

## Proposer une modification

1. Créez un *fork* du dépôt sur GitHub, puis clonez-le.
2. Créez une branche à partir de `main`, avec un nom parlant : `lecon-python-tuples`, `correction-pointeurs`…
3. Faites vos modifications, en petits commits. Les messages de commit sont en français.
4. Ouvrez une *pull request* vers `main` : décrivez ce que vous avez changé et pourquoi.

Seul le mainteneur fusionne les *pull requests*. Il peut vous demander des retouches avant.
À chaque *pull request*, GitHub vérifie automatiquement que le site se construit (TypeScript compris) :
la vérification doit être verte.

## Avant d'ouvrir une pull request

- `npm run typecheck` passe sans erreur.
- Le banc d'essai passe sur les pages touchées :
  `http://localhost:5173/autotest.html?ligne=<python|c|php>&page=<début de l'identifiant>`.
  Chaque solution doit être acceptée, et le code de départ refusé.
  Deux échecs sont connus et normaux : `hasard#3` et `c-projet-nombre-mystere#2`.
- Vous avez testé dans le navigateur : la solution est acceptée, une réponse fausse est refusée avec un message clair.
- Si l'interface change, ajoutez des captures d'écran (avant et après) à la *pull request*.

## Écrire une leçon

- Vouvoiement, phrases courtes, une notion à la fois.
- Toujours un petit exemple avant l'exercice.
- Les messages des vérificateurs sont impersonnels (jamais « je ») : ils disent quoi regarder, sans donner la réponse.
- « Bravo » avec modération.
- Les indices vont du plus général au plus précis ; aucun ne donne la solution complète.
- Les noms dans le code sont en français.

La recette complète (fichier, chapitre, vérificateur, indices, solution, test) est dans
[docs/ARCHITECTURE.md, section 8](docs/ARCHITECTURE.md#8-recettes).

## Signaler un bug

Signalez les bugs par *issue* GitHub (un formulaire vous guide) ou par e-mail à `dylanlokossou@gmail.com` ; pour discuter, Discord `mvrio_h4ck`.

Dans votre signalement, précisez :

- la page concernée (son adresse) ;
- ce que vous avez fait, ce que vous attendiez et ce qui s'est passé ;
- votre navigateur ;
- pour un exercice, le code qui pose problème.

Une faille de sécurité ne se signale pas dans une *issue* publique : suivez [SECURITY.md](SECURITY.md).

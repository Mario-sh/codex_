# Sécurité

## Ce que fait le site

Codex_ est un site entièrement statique : il n'a ni serveur d'application, ni base de données en ligne, ni comptes.
Le code des élèves s'exécute dans leur navigateur (WebAssembly, dans des *Web Workers*), et la progression reste
dans le navigateur (`localStorage` et IndexedDB). Le « MySQL » des leçons PHP est une simulation locale.

## Signaler une faille

Si vous trouvez une faille, ne la publiez pas dans une *issue* : prévenez d'abord le mainteneur en privé.

- De préférence, avec le bouton **Report a vulnerability** de l'onglet
  [Security](https://github.com/Mario-sh/codex_/security) du dépôt.
- Ou par e-mail : [dylanlokossou@gmail.com](mailto:dylanlokossou@gmail.com).

Décrivez la faille, la façon de la reproduire et ce qu'elle permet. Vous recevrez une réponse dès que possible ;
une fois la faille corrigée, vous pourrez la rendre publique, et votre nom sera cité si vous le souhaitez.

## Exemples de ce qui nous intéresse

- Du code d'élève, une leçon ou une page PHP qui sortirait de son bac à sable et agirait sur le site lui-même.
- Un fichier de progression importé qui exécuterait du code ou écrirait en dehors de ce qui est prévu.
- Une fuite des données d'un élève vers un autre site.

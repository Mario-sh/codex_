/**
 * Les parcours (« lignes ») de Codex_.
 * Chaque ligne est une suite de stations (modules). La ligne Python se divise en branches.
 * Les leçons de chaque station seront ajoutées ici au fur et à mesure.
 */

export type IdLigne = 'python' | 'c' | 'php';
export type LangageLibre = 'python' | 'c' | 'cpp' | 'php';

export interface Station {
  id: string;
  /** Repère affiché avant le titre (ex. « Jour 04 »), si la station en a un. */
  repere?: string;
  titre: string;
  resume: string;
}

export interface Branche {
  id: string;
  nom: string;
  couleur: string;
  resume: string;
  stations: Station[];
}

export interface Ligne {
  id: IdLigne;
  nom: string;
  /** Texte court affiché dans la pastille de la ligne. */
  pastille: string;
  couleur: string;
  accroche: string;
  public: string;
  objectifs: string[];
  stations: Station[];
  branches?: Branche[];
  regles?: { titre: string; texte: string }[];
  editeursLibres: { langage: LangageLibre; libelle: string }[];
}

export const COULEURS = {
  python: '#2D6BD6',
  ia: '#D18F00',
  cyber: '#C2307A',
  c: '#0F8468',
  php: '#6A4FC8',
} as const;

export const LIGNES: Ligne[] = [
  {
    id: 'python',
    nom: 'Python',
    pastille: 'Python',
    couleur: COULEURS.python,
    accroche: 'Le point de départ recommandé. Apprenez à raisonner comme un programmeur, puis choisissez une spécialité.',
    public: "Pour les personnes qui n'ont jamais programmé. Aucun prérequis.",
    objectifs: [
      'Écrire des programmes qui lisent, calculent et décident',
      "Découper un problème en fonctions et organiser ses données",
      "Lire un message d'erreur et corriger un bug en autonomie",
    ],
    stations: [
      { id: 'premiers-pas', titre: 'Premiers pas', resume: 'Écrire et lancer vos premières lignes, afficher du texte, faire des calculs.' },
      { id: 'variables', titre: 'Variables et types', resume: "Ranger des valeurs : nombres, textes, booléens. Passer d'un type à l'autre." },
      { id: 'conditions', titre: 'Conditions', resume: 'Faire des choix avec if, elif et else, et combiner plusieurs tests.' },
      { id: 'boucles', titre: 'Boucles', resume: 'Répéter avec for et while : compter, accumuler, chercher.' },
      { id: 'listes', titre: 'Listes', resume: 'Stocker plusieurs valeurs, les parcourir, les trier, les filtrer.' },
      { id: 'fonctions', titre: 'Fonctions', resume: 'Découper un problème en petits morceaux réutilisables.' },
      { id: 'dictionnaires', titre: 'Dictionnaires', resume: 'Associer des clés à des valeurs, combiner listes et dictionnaires.' },
      { id: 'erreurs', titre: 'Lire les erreurs et déboguer', resume: "Comprendre un message d'erreur, suivre votre programme pas à pas." },
      { id: 'fichiers-modules', titre: 'Fichiers et modules', resume: 'Lire et écrire des fichiers, utiliser la bibliothèque standard.' },
      { id: 'objets', titre: 'Objets et classes', resume: 'Modéliser avec des classes : attributs, méthodes, héritage.' },
      { id: 'problemes', titre: 'Résolution de problèmes', resume: 'Des mini-projets qui réunissent toutes les notions : pendu, morpion, carnet de notes.' },
    ],
    branches: [
      {
        id: 'genie-logiciel',
        nom: 'Génie logiciel',
        couleur: COULEURS.python,
        resume: 'Écrire du code durable et facile à maintenir, comme au sein d\'une équipe de développement.',
        stations: [
          { id: 'tests', titre: 'Tests automatisés', resume: 'Vérifier son code avec des tests, avant même de l\'écrire.' },
          { id: 'organiser', titre: 'Organiser un projet', resume: 'Modules, paquets, dépendances : structurer un projet complet.' },
          { id: 'qualite', titre: 'Qualité du code', resume: 'Conventions, typage, relecture : du code lisible par les autres.' },
          { id: 'conception', titre: 'Conception objet', resume: 'Patrons de conception et principes pour un code facile à faire évoluer.' },
          { id: 'algorithmes', titre: 'Algorithmes et complexité', resume: 'Mesurer la vitesse d\'un programme et choisir la bonne structure.' },
          { id: 'projet-gl', titre: 'Projet : outil en ligne de commande', resume: 'Une application complète, testée et documentée.' },
        ],
      },
      {
        id: 'ia',
        nom: 'Intelligence artificielle',
        couleur: COULEURS.ia,
        resume: 'Manipuler des données et entraîner vos premiers modèles.',
        stations: [
          { id: 'numpy', titre: 'Calcul avec NumPy', resume: 'Tableaux, vecteurs et matrices : les mathématiques de l\'IA en pratique.' },
          { id: 'pandas', titre: 'Données avec pandas', resume: 'Charger, nettoyer et interroger un jeu de données.' },
          { id: 'visualiser', titre: 'Visualiser', resume: 'Tracer des graphiques pour comprendre vos données.' },
          { id: 'apprentissage', titre: 'Apprentissage automatique', resume: 'Entraîner et évaluer un modèle avec scikit-learn.' },
          { id: 'neurones', titre: 'Réseau de neurones à la main', resume: 'Construire un petit réseau de neurones pour comprendre comment il apprend.' },
          { id: 'projet-ia', titre: 'Projet : classifieur', resume: 'Reconnaître des chiffres écrits à la main ou trier des messages.' },
        ],
      },
      {
        id: 'cybersecurite',
        nom: 'Cybersécurité',
        couleur: COULEURS.cyber,
        resume: 'Comprendre les attaques et les protections, en écrivant vos propres outils.',
        stations: [
          { id: 'encodages', titre: 'Bits, octets et encodages', resume: 'Binaire, hexadécimal, base64 : lire les données comme une machine.' },
          { id: 'chiffrements', titre: 'Chiffrements classiques', resume: 'César, Vigenère, XOR : chiffrer des messages, puis casser ces chiffrements.' },
          { id: 'hachage', titre: 'Hachage et mots de passe', resume: 'Empreintes, salage, attaques par dictionnaire.' },
          { id: 'logs', titre: 'Analyse de journaux', resume: 'Repérer une attaque dans des logs avec les expressions régulières.' },
          { id: 'reseau', titre: 'Le réseau et HTTP', resume: 'Requêtes, en-têtes, cookies : ce qui circule réellement sur le réseau.' },
          { id: 'ctf', titre: 'Défis de type CTF', resume: 'Des énigmes de sécurité à résoudre avec votre code.' },
        ],
      },
    ],
    editeursLibres: [{ langage: 'python', libelle: 'Python' }],
  },
  {
    id: 'c',
    nom: 'C / C++',
    pastille: 'C / C++',
    couleur: COULEURS.c,
    accroche: "Développez votre logique. Des exercices courts et exigeants, corrigés par une moulinette, dans l'esprit des piscines des écoles de code.",
    public: 'Pour progresser en résolution de problèmes et comprendre ce qui se passe dans la machine.',
    objectifs: [
      'Résoudre un problème avec très peu d\'outils, en partant de zéro',
      'Maîtriser la mémoire : pointeurs, tableaux, allocation',
      'Passer au C++ : classes, références et bibliothèque standard',
    ],
    stations: [
      { id: 'j00', repere: 'Jour 00', titre: 'Premiers programmes', resume: 'La fonction main, write(), compiler et lire les erreurs du compilateur.' },
      { id: 'j01', repere: 'Jour 01', titre: 'Variables et opérateurs', resume: 'Entiers, caractères, opérations. Afficher un caractère, puis un nombre.' },
      { id: 'j02', repere: 'Jour 02', titre: 'Conditions et boucles', resume: "Afficher l'alphabet, des combinaisons, des motifs." },
      { id: 'j03', repere: 'Jour 03', titre: 'Fonctions et récursivité', resume: 'Factorielle, puissance, Fibonacci : en boucle puis en récursif.' },
      { id: 'j04', repere: 'Jour 04', titre: 'Pointeurs', resume: 'Adresses et pointeurs : échanger deux variables, renvoyer deux résultats.' },
      { id: 'j05', repere: 'Jour 05', titre: 'Chaînes de caractères', resume: 'Recoder strlen, strcpy, strcmp à la main.' },
      { id: 'j06', repere: 'Jour 06', titre: 'Conversions', resume: 'Transformer du texte en nombre et inversement, changer de base.' },
      { id: 'j07', repere: 'Jour 07', titre: 'Mémoire dynamique', resume: 'malloc et free : dupliquer une chaîne, découper un texte.' },
      { id: 'j08', repere: 'Jour 08', titre: 'Structures et listes chaînées', resume: 'Créer vos propres types et des structures de taille variable.' },
      { id: 'j09', repere: 'Jour 09', titre: 'Algorithmes', resume: 'Tris, recherche, complexité : choisir la bonne méthode.' },
      { id: 'rush', repere: 'Rush', titre: 'Problèmes en temps limité', resume: 'Résoudre un sudoku ou dessiner des figures dans un temps imparti.' },
      { id: 'cpp-bases', repere: 'C++', titre: 'Passage au C++', resume: 'Classes, références, std::string, std::vector, surcharge.' },
      { id: 'cpp-avance', repere: 'C++', titre: 'C++ moderne', resume: 'Templates, algorithmes de la STL, gestion automatique des ressources.' },
    ],
    regles: [
      { titre: 'La moulinette', texte: 'Votre code est testé automatiquement sur des dizaines de cas, y compris les cas limites.' },
      { titre: 'Fonctions interdites', texte: "Au début, la fonction printf est interdite : tout s'affiche avec write(). Chaque exercice précise les fonctions autorisées." },
      { titre: 'Solutions progressives', texte: 'Les indices vous guident pas à pas. La solution complète n\'est proposée qu\'après le dernier indice.' },
    ],
    editeursLibres: [
      { langage: 'c', libelle: 'C' },
      { langage: 'cpp', libelle: 'C++' },
    ],
  },
  {
    id: 'php',
    nom: 'PHP et MySQL',
    pastille: 'PHP',
    couleur: COULEURS.php,
    accroche: "Construisez des sites dynamiques : formulaires, sessions, base de données, jusqu'à une application complète.",
    public: 'Pour apprendre le développement web côté serveur. Connaître les bases de la programmation (parcours Python) est recommandé.',
    objectifs: [
      'Traiter des formulaires et maintenir la connexion d\'un visiteur',
      'Créer et interroger une base de données MySQL avec PDO',
      'Livrer une application complète : créer, lire, modifier, supprimer',
    ],
    stations: [
      { id: 'bases', titre: 'Bases de PHP', resume: 'echo, variables, tableaux, et PHP intégré au HTML.' },
      { id: 'logique', titre: 'Conditions, boucles, fonctions', resume: 'Générer des pages qui changent selon les données.' },
      { id: 'http', titre: 'Le web et HTTP', resume: 'Requêtes et réponses, liens avec paramètres, $_GET.' },
      { id: 'formulaires', titre: 'Formulaires', resume: '$_POST, validation des champs, messages d\'erreur.' },
      { id: 'securite', titre: 'Sécurité des entrées', resume: 'Failles XSS, htmlspecialchars, filtrer et valider.' },
      { id: 'sessions', titre: 'Sessions et cookies', resume: 'Mémoriser des informations sur un visiteur : panier, préférences, connexion.' },
      { id: 'sql', titre: 'SQL avec MySQL', resume: 'Créer des tables, INSERT, SELECT, UPDATE, DELETE, jointures.' },
      { id: 'pdo', titre: 'PHP et MySQL avec PDO', resume: 'Se connecter, requêtes préparées, injection SQL.' },
      { id: 'crud', titre: 'Application CRUD', resume: 'Lister, créer, modifier et supprimer des enregistrements.' },
      { id: 'auth', titre: 'Authentification', resume: 'Inscription, password_hash, connexion, pages protégées.' },
      { id: 'architecture', titre: 'Organiser son code', resume: 'include, fonctions, un MVC simple, les objets.' },
      { id: 'projet', titre: 'Projet final', resume: 'Un petit blog complet, avec son espace d\'administration.' },
      { id: 'vrai-serveur', titre: 'Passer à un serveur réel', resume: 'Installer Laragon ou XAMPP, qui fournissent un serveur MySQL réel, puis mettre un site en ligne.' },
    ],
    editeursLibres: [{ langage: 'php', libelle: 'PHP' }],
  },
];

export function trouverLigne(id: string): Ligne | undefined {
  return LIGNES.find((l) => l.id === id);
}

/** Parcours auquel appartient un éditeur libre (C et C++ partagent le parcours C). */
export function ligneDuLangage(langage: LangageLibre): Ligne {
  const id: IdLigne = langage === 'cpp' ? 'c' : langage;
  return trouverLigne(id)!;
}

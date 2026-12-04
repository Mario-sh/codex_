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
    // Le tronc commun est écrit : il ne reste à venir que les spécialités (branches).
    stations: [],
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
    accroche: 'Comprenez comment fonctionne un programme, puis construisez avec : chaque chapitre se termine par un petit projet.',
    public: 'Pour comprendre ce qui se passe dans la machine : compilation, mémoire, pointeurs. Aucun prérequis.',
    objectifs: [
      'Écrire, compiler et corriger vos propres programmes en C',
      'Comprendre la mémoire : tableaux, pointeurs, allocation dynamique',
      'Construire des programmes complets : calculatrice, carnet de contacts, jeu de la vie',
    ],
    stations: [
      { id: 'cpp-bases', repere: 'C++', titre: 'Passage au C++', resume: 'Classes, références, std::string, std::vector, surcharge.' },
      { id: 'cpp-avance', repere: 'C++', titre: 'C++ moderne', resume: 'Templates, algorithmes de la STL, gestion automatique des ressources.' },
    ],
    regles: [
      { titre: 'Un projet par chapitre', texte: "Chaque chapitre se termine par un petit programme complet, qui réutilise ce que vous venez d'apprendre." },
      { titre: 'Vérification automatique', texte: 'Votre code est compilé puis testé sur de nombreux cas, y compris les cas limites.' },
      { titre: 'Des indices, pas de solution toute faite', texte: "Les indices vous guident pas à pas. En dernier recours, les lignes à écrire vous sont proposées dans le désordre : à vous de les remettre dans l'ordre." },
      { titre: 'Entraînement piscine', texte: "Un module facultatif, à part : des exercices courts dans l'esprit des piscines de 42 et d'Epitech, avec moulinette et fonctions interdites." },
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

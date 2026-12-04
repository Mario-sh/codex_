import { PLANS } from './cours';
import { etatDePage, type Progression } from './cours/progression';
import type { PlanPage } from './cours/types';
import { LIGNES } from './content/parcours';
import { lireProfil } from './profil';
import { exporterDonnees, exporterSauvegarde, lire, type Sauvegarde } from './stockage';
import { creerZip } from './zip';

/**
 * « Télécharger mes solutions » : le code écrit par l'élève, rangé par parcours et par chapitre,
 * avec un README qui explique comment le publier sur GitHub. Chargé seulement au clic.
 */

const DOSSIER = 'parcours-codex_';
const EXTENSIONS = { python: 'py', c: 'c', cpp: 'cpp', php: 'php' } as const;

function enSlug(texte: string): string {
  return texte
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

const deux = (n: number) => String(n).padStart(2, '0');

interface PageExportee {
  titre: string;
  chemin: string;
  terminee: boolean;
}

export function fichiersDesSolutions(date = new Date(), sauvegarde: Sauvegarde = exporterDonnees()): Record<string, string> {
  const progression = lire<Progression>('progression', {});
  const fichiers: Record<string, string> = {};
  const sommaire: { nom: string; pages: PageExportee[] }[] = [];

  for (const ligne of LIGNES) {
    const cours = PLANS[ligne.id];
    const exportees: PageExportee[] = [];
    let numero = 0;
    cours.chapitres.forEach((chapitre, c) => {
      const dossierChapitre = `${ligne.id}/${deux(c + 1)}-${enSlug(chapitre.titre)}`;
      chapitre.pages.forEach((page: PlanPage) => {
        numero++;
        const etat = etatDePage(progression, ligne.id, page.id);
        const nom = `${deux(numero)}-${page.id}`;
        const code = lire<string | null>(`cours/${ligne.id}/${page.id}/code`, null);
        const projet = lire<Record<string, string> | null>(`cours/${ligne.id}/${page.id}/fichiers`, null);
        if (projet && Object.keys(projet).length > 0) {
          for (const [fichier, contenu] of Object.entries(projet)) fichiers[`${DOSSIER}/${dossierChapitre}/${nom}/${fichier}`] = contenu;
          exportees.push({ titre: page.titre, chemin: `${dossierChapitre}/${nom}/`, terminee: etat.terminee });
        } else if (code && code.trim()) {
          const extension = EXTENSIONS[page.langage ?? cours.langage];
          const chemin = `${dossierChapitre}/${nom}.${extension}`;
          fichiers[`${DOSSIER}/${chemin}`] = code.endsWith('\n') ? code : `${code}\n`;
          exportees.push({ titre: page.titre, chemin, terminee: etat.terminee });
        }
      });
    });
    if (exportees.length > 0) sommaire.push({ nom: ligne.nom, pages: exportees });
  }

  fichiers[`${DOSSIER}/README.md`] = readme(sommaire, date);
  // La progression voyage avec les solutions : « Importer une progression » la restaure.
  fichiers[`${DOSSIER}/progression.json`] = `${JSON.stringify(sauvegarde, null, 2)}\n`;
  return fichiers;
}

function readme(sommaire: { nom: string; pages: PageExportee[] }[], date: Date): string {
  const jour = date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  const nom = lireProfil()?.nom;
  const lignes = [
    nom ? `# Parcours Codex_ de ${nom}` : '# Parcours Codex_',
    '',
    `Mes solutions aux exercices de Codex_, un site pour apprendre à programmer en écrivant du code (https://github.com/Mario-sh/codex_).`,
    '',
    `Dernière mise à jour : ${jour}.`,
    '',
  ];
  if (sommaire.length === 0) {
    lignes.push("Aucun exercice pour l'instant.", '');
  }
  for (const parcours of sommaire) {
    lignes.push(`## ${parcours.nom}`, '');
    for (const p of parcours.pages) lignes.push(`- [${p.terminee ? 'x' : ' '}] ${p.titre} : \`${p.chemin}\``);
    lignes.push('');
  }
  lignes.push(
    '## Publier ce dossier sur GitHub',
    '',
    'La première fois :',
    '',
    '1. Sur GitHub, créez un dépôt vide nommé `parcours-codex_` (sans README ni licence).',
    '2. Ouvrez un terminal dans ce dossier, puis tapez :',
    '',
    '```sh',
    'git init',
    'git add .',
    'git commit -m "Mes premières solutions"',
    'git branch -M main',
    'git remote add origin https://github.com/VOTRE-IDENTIFIANT/parcours-codex_.git',
    'git push -u origin main',
    '```',
    '',
    'Les jours suivants :',
    '',
    '1. Sur Codex_, cliquez de nouveau sur « Télécharger mes solutions ».',
    "2. Copiez le contenu de la nouvelle archive dans ce dossier, en remplaçant les anciens fichiers (le dossier caché `.git` reste en place).",
    '3. Puis :',
    '',
    '```sh',
    'git add .',
    'git commit -m "Solutions du jour"',
    'git push',
    '```',
    '',
    '## Retrouver sa progression',
    '',
    'Le fichier `progression.json` contient votre progression sur Codex_. Sur un autre appareil, choisissez « Importer une progression » et sélectionnez ce fichier.',
    '',
  );
  return lignes.join('\n');
}

export async function telechargerSolutions(): Promise<number> {
  const date = new Date();
  // Avec les bases PHP : « Importer une progression » les restaure aussi.
  const fichiers = fichiersDesSolutions(date, await exporterSauvegarde());
  const exercices = Object.keys(fichiers).filter((f) => !f.endsWith('/README.md') && !f.endsWith('/progression.json')).length;
  if (exercices === 0) return 0;
  const url = URL.createObjectURL(creerZip(fichiers, date));
  const lien = document.createElement('a');
  lien.href = url;
  lien.download = `${DOSSIER}-${date.toISOString().slice(0, 10)}.zip`;
  document.body.append(lien);
  lien.click();
  lien.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return exercices;
}

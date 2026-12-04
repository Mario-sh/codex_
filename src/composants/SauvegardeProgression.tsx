import { useRef, useState, type ChangeEvent } from 'react';
import { exporterSauvegarde, lireSauvegarde, restaurerSauvegarde, type Sauvegarde } from '../stockage';

function pagesTerminees(sauvegarde: Sauvegarde): number {
  const progression = sauvegarde.donnees['progression'];
  if (!progression || typeof progression !== 'object') return 0;
  return Object.values(progression as Record<string, { terminee?: boolean } | null>).filter((e) => e?.terminee).length;
}

/** Ce que l'import remplace : les bases PHP seulement si la sauvegarde en contient (les plus anciennes n'en ont pas). */
function contenuRemplace(sauvegarde: Sauvegarde): string {
  return sauvegarde.bases
    ? 'Elle remplacera la progression, le code et les bases de données PHP enregistrés dans ce navigateur.'
    : "Elle remplacera la progression et le code enregistrés dans ce navigateur. Vos bases de données PHP ne changeront pas : ce fichier n'en contient pas.";
}

function dateLisible(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? 'une date inconnue'
    : date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}

/**
 * Exporter / importer la progression dans un fichier, pour la retrouver sur un autre appareil.
 * Aucun compte ni serveur : le fichier reste entre les mains de l'élève.
 */
export function SauvegardeProgression() {
  const champ = useRef<HTMLInputElement>(null);
  const [lue, setLue] = useState<Sauvegarde | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function exporter() {
    const sauvegarde = await exporterSauvegarde();
    const url = URL.createObjectURL(new Blob([JSON.stringify(sauvegarde, null, 2)], { type: 'application/json' }));
    const lien = document.createElement('a');
    lien.href = url;
    lien.download = `codex-progression-${sauvegarde.date.slice(0, 10)}.json`;
    document.body.append(lien);
    lien.click();
    lien.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setLue(null);
    setMessage(
      'Le fichier de sauvegarde est téléchargé. Il contient votre progression, votre code et vos bases de données PHP. Sur un autre appareil, ouvrez le site et choisissez « Importer une progression ».',
    );
  }

  async function choisir(e: ChangeEvent<HTMLInputElement>) {
    const fichier = e.target.files?.[0];
    e.target.value = '';
    if (!fichier) return;
    const sauvegarde = lireSauvegarde(await fichier.text());
    setLue(sauvegarde);
    setMessage(sauvegarde ? null : "Ce fichier n'est pas une sauvegarde de progression de ce site.");
  }

  async function telecharger() {
    setLue(null);
    try {
      // Chargé seulement au clic : rien de plus à télécharger pour les autres visiteurs.
      const { telechargerSolutions } = await import('../solutions');
      const n = await telechargerSolutions();
      setMessage(
        n === 0
          ? "Vous n'avez pas encore écrit de code dans les exercices : il n'y a rien à télécharger."
          : `Archive téléchargée (${n} fichier${n > 1 ? 's' : ''} de code). Son fichier README.md explique comment la publier sur GitHub avec git.`,
      );
    } catch {
      setMessage("L'archive n'a pas pu être créée. Rechargez la page, puis réessayez.");
    }
  }

  async function remplacer() {
    if (!lue) return;
    if (await restaurerSauvegarde(lue)) {
      window.location.reload();
    } else {
      setLue(null);
      setMessage("La progression n'a pas pu être enregistrée : le stockage de ce navigateur est indisponible ou plein.");
    }
  }

  const n = lue ? pagesTerminees(lue) : 0;
  return (
    <div className="sauvegarde">
      <div className="sauvegarde__boutons">
        <button type="button" className="bouton bouton--clair" onClick={exporter}>
          Exporter ma progression
        </button>
        <button type="button" className="bouton bouton--clair" onClick={() => champ.current?.click()}>
          Importer une progression
        </button>
        <button type="button" className="bouton bouton--clair" onClick={telecharger}>
          Télécharger mes solutions
        </button>
        <input ref={champ} type="file" accept=".json,application/json" hidden onChange={choisir} />
      </div>
      {lue && (
        <div className="sauvegarde__confirmation" role="alert">
          <p>
            Sauvegarde du {dateLisible(lue.date)} : {n} page{n > 1 ? 's' : ''} terminée{n > 1 ? 's' : ''}. {contenuRemplace(lue)}
          </p>
          <button type="button" className="bouton bouton--danger" onClick={remplacer}>
            Remplacer ma progression
          </button>
          <button type="button" className="bouton bouton--clair" onClick={() => setLue(null)}>
            Annuler
          </button>
        </div>
      )}
      {message && (
        <p className="sauvegarde__message" role="status">
          {message}
        </p>
      )}
    </div>
  );
}

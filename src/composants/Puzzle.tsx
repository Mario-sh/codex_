import { useMemo, useState } from 'react';
import { CodeColore } from './Texte';

/** Mélange déterministe : le puzzle garde le même désordre d'un affichage à l'autre. */
function melanger<T>(elements: T[], graine: number): T[] {
  const copie = elements.slice();
  let etat = graine || 1;
  for (let i = copie.length - 1; i > 0; i--) {
    etat = (etat * 1103515245 + 12345) & 0x7fffffff;
    const j = etat % (i + 1);
    [copie[i], copie[j]] = [copie[j], copie[i]];
  }
  return copie;
}

function graineDe(texte: string): number {
  let h = 0;
  for (let i = 0; i < texte.length; i++) h = (h * 31 + texte.charCodeAt(i)) | 0;
  return Math.abs(h);
}

interface Props {
  /** Les lignes à remettre dans l'ordre (toute la solution, ou seulement ce qu'il reste à écrire). */
  solution: string;
  langage: string;
  /** true : seules les lignes à ajouter sont proposées, le reste est déjà dans l'éditeur. */
  partielle?: boolean;
}

/**
 * La solution en morceaux : l'élève remet les lignes dans l'ordre.
 * On réfléchit encore un peu au lieu de recopier.
 */
export function Puzzle({ solution, langage, partielle = false }: Props) {
  const lignesSolution = useMemo(() => solution.split('\n').filter((l) => l.trim() !== ''), [solution]);
  const [ordre, setOrdre] = useState(() => {
    const indices = lignesSolution.map((_, i) => i);
    let melange = melanger(indices, graineDe(solution));
    // Jamais déjà dans le bon ordre.
    if (melange.every((v, i) => v === i) && melange.length > 1) melange = [...melange.slice(1), melange[0]];
    return melange;
  });
  const [selection, setSelection] = useState<number | null>(null);
  const resolu = ordre.every((v, i) => lignesSolution[v] === lignesSolution[i]);

  function deplacer(position: number, decalage: number) {
    const cible = position + decalage;
    if (cible < 0 || cible >= ordre.length) return;
    const suivant = ordre.slice();
    [suivant[position], suivant[cible]] = [suivant[cible], suivant[position]];
    setOrdre(suivant);
    setSelection(cible);
  }

  return (
    <div className="puzzle">
      <p className="puzzle__consigne">
        {resolu
          ? partielle
            ? 'Bravo, les lignes sont dans le bon ordre. Écrivez-les à leur place dans l’éditeur, puis exécutez votre code.'
            : 'Bravo, les lignes sont dans le bon ordre. Recopiez-les dans l’éditeur, puis exécutez votre code.'
          : partielle
            ? 'Voici, dans le désordre, les lignes qu’il vous reste à écrire. Remettez-les dans l’ordre : cliquez sur une ligne puis déplacez-la avec les flèches (ou les touches ↑ et ↓).'
            : 'Remettez les lignes dans le bon ordre. Cliquez sur une ligne puis déplacez-la avec les flèches (ou les touches ↑ et ↓).'}
      </p>
      <ol className="puzzle__lignes" data-resolu={resolu}>
        {ordre.map((indice, position) => (
          <li key={indice} data-choisie={selection === position}>
            <button
              type="button"
              className="puzzle__ligne"
              onClick={() => setSelection(position)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  deplacer(position, -1);
                } else if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  deplacer(position, 1);
                }
              }}
              disabled={resolu}
              aria-label={`Ligne ${position + 1} : ${lignesSolution[indice].trim()}`}
            >
              <pre>
                <CodeColore code={lignesSolution[indice]} langage={langage} />
              </pre>
            </button>
            {!resolu && (
              <span className="puzzle__fleches">
                <button type="button" onClick={() => deplacer(position, -1)} disabled={position === 0} aria-label="Monter la ligne">
                  ↑
                </button>
                <button
                  type="button"
                  onClick={() => deplacer(position, 1)}
                  disabled={position === ordre.length - 1}
                  aria-label="Descendre la ligne"
                >
                  ↓
                </button>
              </span>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

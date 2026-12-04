import { useCallback, useEffect, useRef, useState, type FormEvent, type ClipboardEvent, type DragEvent, type KeyboardEvent } from 'react';
import { estCopieInterne } from './EditeurCode';

export type TypeSegment = 'sortie' | 'erreur' | 'systeme' | 'saisie';

export interface Segment {
  type: TypeSegment;
  texte: string;
}

/** Au-delà, les plus anciennes lignes sont retirées pour garder la page fluide. */
const LIMITE_CARACTERES = 200_000;

function fusionner(existants: Segment[], nouveaux: Segment[]): Segment[] {
  const resultat = existants.slice();
  for (const s of nouveaux) {
    const dernier = resultat[resultat.length - 1];
    if (dernier && dernier.type === s.type && s.type !== 'systeme') {
      resultat[resultat.length - 1] = { type: s.type, texte: dernier.texte + s.texte };
    } else {
      resultat.push(s);
    }
  }
  let total = resultat.reduce((n, s) => n + s.texte.length, 0);
  while (total > LIMITE_CARACTERES && resultat.length > 1) {
    total -= resultat.shift()!.texte.length;
  }
  if (total > LIMITE_CARACTERES) {
    resultat[0] = { ...resultat[0], texte: resultat[0].texte.slice(-LIMITE_CARACTERES) };
  }
  return resultat;
}

/**
 * Sortie de console regroupée par image (requestAnimationFrame) :
 * un programme qui affiche 100 000 lignes ne bloque pas la page.
 */
export function useConsole() {
  const [segments, setSegments] = useState<Segment[]>([]);
  const tampon = useRef<Segment[]>([]);
  const image = useRef(0);

  const vider = useCallback(() => {
    image.current = 0;
    const nouveaux = tampon.current;
    tampon.current = [];
    if (nouveaux.length) setSegments((precedents) => fusionner(precedents, nouveaux));
  }, []);

  const ajouter = useCallback(
    (type: TypeSegment, texte: string) => {
      tampon.current.push({ type, texte });
      if (!image.current) image.current = requestAnimationFrame(vider);
    },
    [vider],
  );

  const effacer = useCallback(() => {
    tampon.current = [];
    if (image.current) cancelAnimationFrame(image.current);
    image.current = 0;
    setSegments([]);
  }, []);

  useEffect(() => () => cancelAnimationFrame(image.current), []);

  return { segments, ajouter, effacer };
}

interface Props {
  segments: Segment[];
  /** Le programme attend une saisie (input(), scanf()…). */
  attenteSaisie: boolean;
  surSaisie: (ligne: string) => void;
  /** Cours : coller une instruction est refusé. */
  collageInterdit?: boolean;
  /** Texte affiché quand la console est vide. */
  vide?: string;
  /**
   * Console interactive : invite affichée devant le champ (« >>> », « ... »),
   * ou null quand une ligne est en cours d'exécution.
   */
  invite?: string | null;
}

export function Console({ segments, attenteSaisie, surSaisie, vide, invite, collageInterdit = false }: Props) {
  const zone = useRef<HTMLDivElement>(null);
  const champ = useRef<HTMLInputElement>(null);
  const [saisie, setSaisie] = useState('');
  const historique = useRef<string[]>([]);
  const position = useRef(0);
  const interactive = invite !== undefined;
  // En mode interactif, le champ reste en place pendant l'exécution (il garde le focus).
  const champVisible = attenteSaisie || interactive;
  const occupe = interactive && !attenteSaisie && invite === null;
  const [refus, setRefus] = useState(false);

  useEffect(() => {
    if (!refus) return;
    const minuteur = setTimeout(() => setRefus(false), 4500);
    return () => clearTimeout(minuteur);
  }, [refus]);

  // Cours : les instructions se tapent au clavier (répondre à input() reste libre).
  function refuserCollage(e: ClipboardEvent<HTMLInputElement> | DragEvent<HTMLInputElement>) {
    if (!collageInterdit || attenteSaisie) return;
    if ('clipboardData' in e && estCopieInterne(e.clipboardData.getData('text/plain'))) return;
    e.preventDefault();
    setRefus(true);
  }

  useEffect(() => {
    const el = zone.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [segments, champVisible]);

  useEffect(() => {
    if (attenteSaisie) champ.current?.focus();
  }, [attenteSaisie]);

  function valider(e: FormEvent) {
    e.preventDefault();
    // Pendant l'exécution, on peut déjà taper la ligne suivante ; Entrée attend la fin.
    if (occupe) return;
    if (interactive && !attenteSaisie && saisie.trim() !== '') {
      historique.current.push(saisie);
    }
    position.current = historique.current.length;
    surSaisie(saisie);
    setSaisie('');
  }

  // Flèches haut / bas : retrouver les lignes déjà tapées, comme dans un vrai terminal.
  function parcourirHistorique(e: KeyboardEvent<HTMLInputElement>) {
    if (!interactive || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    const h = historique.current;
    position.current = Math.max(0, Math.min(h.length, position.current + (e.key === 'ArrowUp' ? -1 : 1)));
    setSaisie(h[position.current] ?? '');
  }

  return (
    <div
      className="console"
      ref={zone}
      role="log"
      aria-live="polite"
      aria-label="Console"
      data-interactive={interactive}
      onClick={() => {
        if (champVisible && !window.getSelection()?.toString()) champ.current?.focus();
      }}
    >
      {segments.length === 0 && !champVisible && vide ? (
        <p className="console__vide">{vide}</p>
      ) : (
        <pre>
          {segments.map((s, i) => (
            <span key={i} className={`seg--${s.type}`}>
              {s.texte}
            </span>
          ))}
        </pre>
      )}
      {champVisible && (
        <form className="console__saisie" onSubmit={valider}>
          {interactive && !attenteSaisie && <span className="console__prompt">{invite ?? ''}</span>}
          <input
            ref={champ}
            aria-busy={occupe}
            value={saisie}
            onChange={(e) => setSaisie(e.target.value)}
            onKeyDown={parcourirHistorique}
            onPaste={refuserCollage}
            onDrop={refuserCollage}
            aria-label={attenteSaisie ? 'Votre réponse au programme' : 'Instruction Python'}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
          />
          {attenteSaisie && <span className="console__invite">Entrée pour envoyer</span>}
          {refus && (
            <span className="console__refus" role="status">
              Dans les cours, le code s'écrit au clavier : coller est désactivé.
            </span>
          )}
        </form>
      )}
    </div>
  );
}

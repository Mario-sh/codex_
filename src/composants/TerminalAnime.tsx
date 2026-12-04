import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { COULEURS } from '../content/parcours';

/** Une ligne de la console : du texte affiché, éventuellement suivi de ce que l'élève a tapé. */
interface LigneSortie {
  texte: string;
  saisie?: string;
}

interface Programme {
  fichier: string;
  couleur: string;
  code: string;
  sortie: LigneSortie[];
}

/** Trois petits programmes, un par parcours : ils s'écrivent, s'exécutent et sont vérifiés tour à tour. */
const PROGRAMMES: Programme[] = [
  {
    fichier: 'main.py',
    couleur: COULEURS.python,
    code: 'prenom = input("Votre prénom ? ")\nprint("Bonjour", prenom, "!")',
    sortie: [{ texte: 'Votre prénom ? ', saisie: 'Lina' }, { texte: 'Bonjour Lina !' }],
  },
  {
    fichier: 'main.c',
    couleur: COULEURS.c,
    code: '#include <stdio.h>\n\nint main(void)\n{\n    printf("6 x 7 = %d\\n", 6 * 7);\n    return 0;\n}',
    sortie: [{ texte: '6 x 7 = 42' }],
  },
  {
    fichier: 'index.php',
    couleur: COULEURS.php,
    code: '<?php\n$prenom = "Sam";\necho "Bienvenue, $prenom !";',
    sortie: [{ texte: 'Bienvenue, Sam !' }],
  },
];

type Phase = 'frappe' | 'execution' | 'verifie';

interface Etat {
  programme: number;
  caracteres: number;
  phase: Phase;
}

const pause = (ms: number) => new Promise<void>((fin) => setTimeout(fin, ms));

/** Décor de l'accueil : un mini-éditeur qui écrit un programme, l'exécute et le fait vérifier. */
export function TerminalAnime() {
  const racine = useRef<HTMLDivElement>(null);
  const [etat, setEtat] = useState<Etat>({ programme: 0, caracteres: 0, phase: 'frappe' });

  useEffect(() => {
    // Moins d'animations demandées : le premier programme, déjà écrit et vérifié.
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setEtat({ programme: 0, caracteres: PROGRAMMES[0].code.length, phase: 'verifie' });
      return;
    }
    let actif = true;
    let visible = true;
    const observateur = new IntersectionObserver(([entree]) => {
      visible = entree.isIntersecting;
    });
    if (racine.current) observateur.observe(racine.current);
    // Hors de l'écran ou onglet caché : l'animation attend.
    const attendre = async (ms: number) => {
      await pause(ms);
      while (actif && (!visible || document.hidden)) await pause(400);
    };

    void (async () => {
      await attendre(600);
      for (let p = 0; actif; p = (p + 1) % PROGRAMMES.length) {
        const code = PROGRAMMES[p].code;
        for (let n = 0; n <= code.length && actif; n++) {
          setEtat({ programme: p, caracteres: n, phase: 'frappe' });
          await attendre(code[n - 1] === '\n' ? 160 : 26 + Math.random() * 44);
        }
        if (!actif) break;
        await attendre(450);
        setEtat({ programme: p, caracteres: code.length, phase: 'execution' });
        await attendre(750);
        setEtat({ programme: p, caracteres: code.length, phase: 'verifie' });
        await attendre(3200);
      }
    })();

    return () => {
      actif = false;
      observateur.disconnect();
    };
  }, []);

  const programme = PROGRAMMES[etat.programme];
  const execute = etat.phase === 'verifie';

  return (
    <div
      ref={racine}
      className="terminal"
      data-phase={etat.phase}
      style={{ '--couleur': programme.couleur } as CSSProperties}
      aria-hidden="true"
    >
      <div className="terminal__barre">
        <span className="terminal__onglet">
          <span className="point" />
          {programme.fichier}
        </span>
        <span className="terminal__executer">
          <svg viewBox="0 0 12 12">
            <path d="M3 1.8v8.4L10 6z" />
          </svg>
          Exécuter
        </span>
      </div>
      <pre className="terminal__code">
        {programme.code.slice(0, etat.caracteres)}
        {etat.phase === 'frappe' && <span className="terminal__curseur" />}
      </pre>
      <div className="terminal__console">
        {etat.phase === 'execution' && <p className="terminal__systeme">Exécution…</p>}
        {execute &&
          programme.sortie.map((ligne) => (
            <p key={ligne.texte}>
              {ligne.texte}
              {ligne.saisie && <span className="terminal__saisie">{ligne.saisie}</span>}
            </p>
          ))}
        {execute && (
          <p className="terminal__verdict">
            <svg viewBox="0 0 16 16">
              <path d="M3 8.5l3.2 3.2L13 4.8" />
            </svg>
            Code vérifié
          </p>
        )}
      </div>
    </div>
  );
}

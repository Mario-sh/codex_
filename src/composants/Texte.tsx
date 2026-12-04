import { cpp } from '@codemirror/lang-cpp';
import { php } from '@codemirror/lang-php';
import { python } from '@codemirror/lang-python';
import type { Parser } from '@lezer/common';
import { classHighlighter, highlightCode } from '@lezer/highlight';
import { Fragment, useMemo, type ReactNode } from 'react';

/**
 * Markdown simplifié pour écrire les leçons :
 *
 *   Paragraphes séparés par une ligne vide.
 *   `code`, **gras**, *italique*, [lien](https://…)
 *   - liste à puces        1. liste numérotée
 *   > encadré (remarque)
 *   ```python               (ou c, cpp, php, texte)
 *   print("bloc de code coloré")
 *   ```
 */

const PARSEURS: Record<string, () => Parser> = {
  python: () => python().language.parser,
  c: () => cpp().language.parser,
  cpp: () => cpp().language.parser,
  php: () => php().language.parser,
};

export function CodeColore({ code, langage }: { code: string; langage: string }) {
  const morceaux = useMemo(() => {
    const parseur = PARSEURS[langage]?.();
    if (!parseur) return [code];
    const resultat: ReactNode[] = [];
    highlightCode(
      code,
      parseur.parse(code),
      classHighlighter,
      (texte, classes) => resultat.push(classes ? <span className={classes}>{texte}</span> : texte),
      () => resultat.push('\n'),
    );
    return resultat;
  }, [code, langage]);
  return (
    <code>
      {morceaux.map((m, i) => (
        <Fragment key={i}>{m}</Fragment>
      ))}
    </code>
  );
}

const MOTIF_EN_LIGNE = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*\s][^*]*\*|\[[^\]]+\]\([^)\s]+\))/g;

function enLigne(texte: string): ReactNode[] {
  return texte.split(MOTIF_EN_LIGNE).map((morceau, i) => {
    if (i % 2 === 0) return morceau;
    if (morceau.startsWith('`')) return <code key={i}>{morceau.slice(1, -1)}</code>;
    if (morceau.startsWith('**')) return <strong key={i}>{enLigne(morceau.slice(2, -2))}</strong>;
    if (morceau.startsWith('*')) return <em key={i}>{enLigne(morceau.slice(1, -1))}</em>;
    const [, libelle, url] = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(morceau)!;
    const externe = /^https?:/.test(url);
    return (
      <a key={i} href={url} {...(externe ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
        {enLigne(libelle)}
      </a>
    );
  });
}

type Bloc =
  | { type: 'code'; langage: string; code: string }
  | { type: 'paragraphe'; texte: string }
  | { type: 'liste'; ordonnee: boolean; elements: string[] }
  | { type: 'note'; texte: string }
  | { type: 'titre'; texte: string };

function decouper(source: string): Bloc[] {
  const blocs: Bloc[] = [];
  const lignesSource = source.replace(/\r\n?/g, '\n').split('\n');
  let tampon: string[] = [];

  const fermerParagraphe = () => {
    if (tampon.length === 0) return;
    const premier = tampon[0];
    if (tampon.every((l) => /^\s*[-*] /.test(l))) {
      blocs.push({ type: 'liste', ordonnee: false, elements: tampon.map((l) => l.replace(/^\s*[-*] /, '')) });
    } else if (tampon.every((l) => /^\s*\d+[.)] /.test(l))) {
      blocs.push({ type: 'liste', ordonnee: true, elements: tampon.map((l) => l.replace(/^\s*\d+[.)] /, '')) });
    } else if (premier.startsWith('> ')) {
      blocs.push({ type: 'note', texte: tampon.map((l) => l.replace(/^>\s?/, '')).join(' ') });
    } else if (premier.startsWith('### ')) {
      blocs.push({ type: 'titre', texte: premier.slice(4) });
      if (tampon.length > 1) blocs.push({ type: 'paragraphe', texte: tampon.slice(1).join(' ') });
    } else {
      blocs.push({ type: 'paragraphe', texte: tampon.join(' ') });
    }
    tampon = [];
  };

  for (let i = 0; i < lignesSource.length; i++) {
    const ligne = lignesSource[i];
    const cloture = /^```(\w*)\s*$/.exec(ligne);
    if (cloture) {
      fermerParagraphe();
      const code: string[] = [];
      i++;
      while (i < lignesSource.length && !/^```\s*$/.test(lignesSource[i])) code.push(lignesSource[i++]);
      blocs.push({ type: 'code', langage: cloture[1] || 'texte', code: code.join('\n') });
      continue;
    }
    if (ligne.trim() === '') fermerParagraphe();
    else tampon.push(ligne);
  }
  fermerParagraphe();
  return blocs;
}

export function Texte({ source }: { source: string }) {
  const blocs = useMemo(() => decouper(source), [source]);
  return (
    <div className="texte">
      {blocs.map((b, i) => {
        switch (b.type) {
          case 'code':
            return (
              <pre key={i} className="bloc-code">
                <CodeColore code={b.code} langage={b.langage} />
              </pre>
            );
          case 'liste': {
            const Balise = b.ordonnee ? 'ol' : 'ul';
            return (
              <Balise key={i}>
                {b.elements.map((e, j) => (
                  <li key={j}>{enLigne(e)}</li>
                ))}
              </Balise>
            );
          }
          case 'note':
            return (
              <aside key={i} className="texte__note">
                {enLigne(b.texte)}
              </aside>
            );
          case 'titre':
            return <h3 key={i}>{enLigne(b.texte)}</h3>;
          default:
            return <p key={i}>{enLigne(b.texte)}</p>;
        }
      })}
    </div>
  );
}

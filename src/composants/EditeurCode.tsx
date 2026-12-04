import { defaultKeymap, history, historyKeymap, indentWithTab, redo, redoDepth, undo, undoDepth } from '@codemirror/commands';
import { cpp } from '@codemirror/lang-cpp';
import { css } from '@codemirror/lang-css';
import { javascript } from '@codemirror/lang-javascript';
import { php } from '@codemirror/lang-php';
import { python } from '@codemirror/lang-python';
import { bracketMatching, HighlightStyle, indentOnInput, indentUnit, syntaxHighlighting } from '@codemirror/language';
import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
import { Compartment, EditorState, type Extension } from '@codemirror/state';
import {
  drawSelection,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from '@codemirror/view';
import { tags as t } from '@lezer/highlight';
import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';

export type LangageEditeur = 'python' | 'c' | 'cpp' | 'php' | 'css' | 'javascript' | 'texte';

interface Props {
  valeur: string;
  langage: LangageEditeur;
  etiquette: string;
  surChangement: (valeur: string) => void;
  surExecuter?: () => void;
  /** Cours : coller du texte venu d'ailleurs est refusé (le code se tape au clavier). */
  collageInterdit?: boolean;
  /** Relie l'éditeur aux boutons Annuler / Rétablir (voir useHistorique). */
  historique?: Historique;
}

/** Ce qui permet aux boutons Annuler / Rétablir de piloter l'éditeur. */
export interface Historique {
  vue: MutableRefObject<EditorView | null>;
  possible: { annuler: boolean; retablir: boolean };
  signaler: (possible: { annuler: boolean; retablir: boolean }) => void;
}

export function useHistorique(): Historique {
  const vue = useRef<EditorView | null>(null);
  const [possible, signaler] = useState({ annuler: false, retablir: false });
  return useMemo(() => ({ vue, possible, signaler }), [possible]);
}

const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

/** Les équivalents de Ctrl+Z et Ctrl+Y, pour revenir en arrière ou en avant, y compris sur téléphone. */
export function BoutonsHistorique({ historique }: { historique: Historique }) {
  const agir = (commande: typeof undo) => {
    const vue = historique.vue.current;
    if (!vue) return;
    commande(vue);
    vue.focus();
  };
  return (
    <div className="historique" role="group" aria-label="Historique des modifications">
      <button
        type="button"
        className="historique__bouton"
        onClick={() => agir(undo)}
        disabled={!historique.possible.annuler}
        aria-label="Annuler"
        title={MAC ? 'Annuler (Cmd+Z)' : 'Annuler (Ctrl+Z)'}
      >
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <path d="M7.5 4.5L3.5 8.5l4 4" />
          <path d="M3.5 8.5h8.5a4.5 4.5 0 010 9H9" />
        </svg>
      </button>
      <button
        type="button"
        className="historique__bouton"
        onClick={() => agir(redo)}
        disabled={!historique.possible.retablir}
        aria-label="Rétablir"
        title={MAC ? 'Rétablir (Cmd+Maj+Z)' : 'Rétablir (Ctrl+Y)'}
      >
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <path d="M12.5 4.5l4 4-4 4" />
          <path d="M16.5 8.5H8a4.5 4.5 0 000 9h3" />
        </svg>
      </button>
    </div>
  );
}

/**
 * Textes copiés ou coupés dans un éditeur du site : on peut toujours les recoller.
 * Seul le texte venu d'ailleurs (une autre page, un autre logiciel) est refusé dans les cours.
 */
const copiesInternes: string[] = [];
const normaliser = (texte: string) => texte.replace(/\r\n?/g, '\n').replace(/\s+$/, '');

/** Vrai si ce texte a été copié ou coupé dans un éditeur du site (la console des cours l'accepte aussi). */
export const estCopieInterne = (texte: string) => copiesInternes.includes(normaliser(texte));

function retenirCopie(texte: string) {
  const t = normaliser(texte);
  if (!t) return;
  copiesInternes.push(t);
  if (copiesInternes.length > 30) copiesInternes.shift();
}

/** Le texte que CodeMirror place dans le presse-papiers : la sélection, ou les lignes entières sans sélection. */
function texteSelectionne(vue: EditorView): string {
  const { state } = vue;
  const plages = state.selection.ranges;
  if (plages.every((p) => p.empty)) {
    const lignes = new Set(plages.map((p) => state.doc.lineAt(p.head).number));
    return [...lignes].map((n) => state.doc.line(n).text).join('\n');
  }
  return plages
    .filter((p) => !p.empty)
    .map((p) => state.sliceDoc(p.from, p.to))
    .join('\n');
}

// Palette Monokai (commentaires légèrement éclaircis pour rester lisibles sur #272822).
const coloration = HighlightStyle.define([
  {
    tag: [t.keyword, t.controlKeyword, t.moduleKeyword, t.operatorKeyword, t.definitionKeyword, t.modifier],
    color: '#f92672',
  },
  {
    tag: [
      t.operator,
      t.arithmeticOperator,
      t.logicOperator,
      t.compareOperator,
      t.definitionOperator,
      t.updateOperator,
      t.bitwiseOperator,
      t.controlOperator,
    ],
    color: '#f92672',
  },
  { tag: [t.string, t.special(t.string), t.character, t.docString, t.attributeValue], color: '#e6db74' },
  { tag: [t.escape, t.regexp], color: '#ae81ff' },
  { tag: [t.number, t.integer, t.float, t.bool, t.null, t.atom, t.literal, t.color], color: '#ae81ff' },
  { tag: [t.comment, t.lineComment, t.blockComment, t.docComment], color: '#959079', fontStyle: 'italic' },
  {
    tag: [t.function(t.variableName), t.function(t.propertyName), t.function(t.definition(t.variableName))],
    color: '#a6e22e',
  },
  { tag: [t.definition(t.variableName), t.definition(t.propertyName), t.definition(t.className)], color: '#a6e22e' },
  { tag: [t.typeName, t.standard(t.typeName), t.className, t.namespace], color: '#66d9ef', fontStyle: 'italic' },
  { tag: [t.processingInstruction, t.meta, t.macroName, t.special(t.name)], color: '#f92672' },
  { tag: t.tagName, color: '#f92672' },
  { tag: t.angleBracket, color: '#f8f8f2' },
  { tag: t.attributeName, color: '#a6e22e' },
  { tag: [t.self, t.special(t.variableName)], color: '#fd971f', fontStyle: 'italic' },
  { tag: t.labelName, color: '#fd971f' },
  { tag: t.unit, color: '#f92672' },
  { tag: t.invalid, color: '#ff5c57' },
]);

const theme = EditorView.theme(
  {
    '&': {
      height: '100%',
      fontSize: '15px',
      backgroundColor: '#272822',
      color: '#f8f8f2',
    },
    '.cm-scroller': {
      fontFamily: 'SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
      lineHeight: '1.6',
    },
    '.cm-content': { padding: '10px 0', caretColor: '#f8f8f0' },
    '.cm-line': { padding: '0 16px 0 10px' },
    '.cm-cursor, .cm-dropCursor': { borderLeftColor: '#f8f8f0', borderLeftWidth: '2px' },
    '.cm-gutters': {
      backgroundColor: '#2f3129',
      color: '#90918b',
      border: 'none',
    },
    '.cm-lineNumbers .cm-gutterElement': { padding: '0 10px 0 14px', minWidth: '44px' },
    // Semi-transparent pour laisser voir la sélection sur la ligne active.
    '.cm-activeLine': { backgroundColor: '#3e3d3280' },
    '.cm-activeLineGutter': { backgroundColor: '#3e3d32', color: '#e6e6dc' },
    '&.cm-focused': { outline: 'none' },
    '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground': {
      background: '#49483e',
    },
    '.cm-matchingBracket, &.cm-focused .cm-matchingBracket': {
      backgroundColor: 'transparent',
      color: 'inherit',
      outline: '1px solid #a6a69c',
    },
    '.cm-nonmatchingBracket, &.cm-focused .cm-nonmatchingBracket': {
      backgroundColor: 'transparent',
      outline: '1px solid #ff5c57',
    },
  },
  { dark: true },
);

function extensionLangage(langage: LangageEditeur): Extension {
  switch (langage) {
    case 'python':
      return python();
    case 'c':
    case 'cpp':
      return cpp();
    case 'php':
      return php();
    case 'css':
      return css();
    case 'javascript':
      return javascript();
    default:
      return [];
  }
}

/** Éditeur de code (CodeMirror 6). Ctrl+Entrée (ou Cmd+Entrée) lance l'exécution. */
export function EditeurCode({ valeur, langage, etiquette, surChangement, surExecuter, collageInterdit = false, historique }: Props) {
  const hote = useRef<HTMLDivElement>(null);
  const vue = useRef<EditorView | null>(null);
  const rappels = useRef({ surChangement, surExecuter, collageInterdit, historique });
  rappels.current = { surChangement, surExecuter, collageInterdit, historique };
  const compartimentLangage = useRef(new Compartment());
  const [refus, setRefus] = useState(0);

  // Le message « collage désactivé » s'efface tout seul.
  useEffect(() => {
    if (!refus) return;
    const minuteur = setTimeout(() => setRefus(0), 4500);
    return () => clearTimeout(minuteur);
  }, [refus]);

  useEffect(() => {
    let glisseInterne = false;
    let possible = { annuler: false, retablir: false };
    const refuser = (e: Event) => {
      e.preventDefault();
      setRefus(Date.now());
      return true;
    };
    const view = new EditorView({
      parent: hote.current!,
      state: EditorState.create({
        doc: valeur,
        extensions: [
          lineNumbers(),
          highlightActiveLineGutter(),
          highlightActiveLine(),
          drawSelection(),
          history(),
          indentOnInput(),
          bracketMatching(),
          closeBrackets(),
          indentUnit.of('    '),
          EditorState.tabSize.of(4),
          syntaxHighlighting(coloration),
          theme,
          compartimentLangage.current.of(extensionLangage(langage)),
          keymap.of([
            {
              key: 'Mod-Enter',
              preventDefault: true,
              run: () => {
                rappels.current.surExecuter?.();
                return true;
              },
            },
            ...closeBracketsKeymap,
            ...defaultKeymap,
            ...historyKeymap,
            indentWithTab,
          ]),
          EditorView.contentAttributes.of({ 'aria-label': etiquette }),
          EditorView.domEventHandlers({
            paste(e) {
              if (!rappels.current.collageInterdit) return false;
              const texte = normaliser(e.clipboardData?.getData('text/plain') ?? '');
              if (!texte || copiesInternes.includes(texte)) return false;
              return refuser(e);
            },
            drop(e) {
              if (!rappels.current.collageInterdit || glisseInterne) return false;
              return refuser(e);
            },
            dragstart() {
              glisseInterne = true;
              return false;
            },
            dragend() {
              glisseInterne = false;
              return false;
            },
          }),
          EditorView.updateListener.of((maj) => {
            if (maj.docChanged) rappels.current.surChangement(maj.state.doc.toString());
            const nouveau = { annuler: undoDepth(maj.state) > 0, retablir: redoDepth(maj.state) > 0 };
            if (nouveau.annuler !== possible.annuler || nouveau.retablir !== possible.retablir) {
              possible = nouveau;
              rappels.current.historique?.signaler(nouveau);
            }
          }),
        ],
      }),
    });
    vue.current = view;
    if (rappels.current.historique) {
      rappels.current.historique.vue.current = view;
      rappels.current.historique.signaler(possible);
    }
    // Après le gestionnaire de CodeMirror : on retient ce qu'il vient de placer dans le presse-papiers.
    const surCopie = (e: ClipboardEvent) => retenirCopie(e.clipboardData?.getData('text/plain') || texteSelectionne(view));
    view.contentDOM.addEventListener('copy', surCopie);
    view.contentDOM.addEventListener('cut', surCopie);
    return () => {
      view.contentDOM.removeEventListener('copy', surCopie);
      view.contentDOM.removeEventListener('cut', surCopie);
      if (rappels.current.historique?.vue.current === view) rappels.current.historique.vue.current = null;
      view.destroy();
      vue.current = null;
    };
    // L'éditeur est créé une seule fois ; les changements passent par les effets ci-dessous.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    vue.current?.dispatch({ effects: compartimentLangage.current.reconfigure(extensionLangage(langage)) });
  }, [langage]);

  // Valeur remplacée de l'extérieur (réinitialisation, changement de fichier…).
  useEffect(() => {
    const view = vue.current;
    if (view && view.state.doc.toString() !== valeur) {
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: valeur } });
    }
  }, [valeur]);

  return (
    <div className="editeur-cadre">
      <div className="editeur" ref={hote} />
      <p className="editeur__refus" role="status" data-visible={refus ? 'oui' : undefined}>
        {refus ? "Dans les cours, le code s'écrit au clavier : coller du code venu d'ailleurs est désactivé." : ''}
      </p>
    </div>
  );
}

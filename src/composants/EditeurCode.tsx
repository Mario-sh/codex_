import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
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
import { useEffect, useRef } from 'react';

export type LangageEditeur = 'python' | 'c' | 'cpp' | 'php' | 'css' | 'javascript' | 'texte';

interface Props {
  valeur: string;
  langage: LangageEditeur;
  etiquette: string;
  surChangement: (valeur: string) => void;
  surExecuter?: () => void;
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
export function EditeurCode({ valeur, langage, etiquette, surChangement, surExecuter }: Props) {
  const hote = useRef<HTMLDivElement>(null);
  const vue = useRef<EditorView | null>(null);
  const rappels = useRef({ surChangement, surExecuter });
  rappels.current = { surChangement, surExecuter };
  const compartimentLangage = useRef(new Compartment());

  useEffect(() => {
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
          EditorView.updateListener.of((maj) => {
            if (maj.docChanged) rappels.current.surChangement(maj.state.doc.toString());
          }),
        ],
      }),
    });
    vue.current = view;
    return () => {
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

  return <div className="editeur" ref={hote} />;
}

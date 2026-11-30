import * as monaco from 'monaco-editor/editor/editor.api.js';
import 'monaco-editor/editor/browser/widget/diffEditor/diffEditor.contribution.js';
import 'monaco-editor/features/find/register.js';
import 'monaco-editor/editor/contrib/folding/browser/folding.js';
import 'monaco-editor/languages/definitions/register.all.js';

export { monaco };

if (!monaco.languages.getLanguages().some(language => language.id === 'json')) {
  monaco.languages.register({ id: 'json', extensions: ['.json', '.jsonc'], aliases: ['JSON', 'json'], mimetypes: ['application/json'] });
  monaco.languages.setMonarchTokensProvider('json', {
    defaultToken: '',
    tokenizer: {
      root: [
        [/\s+/, ''],
        [/\/\/.*$/, 'comment'],
        [/\/\*/, 'comment', '@comment'],
        [/"(?:[^"\\]|\\.)*"(?=\s*:)/, 'type'],
        [/"(?:[^"\\]|\\.)*"/, 'string'],
        [/"[^"]*$/, 'string'],
        [/-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/, 'number'],
        [/\b(?:true|false|null)\b/, 'keyword'],
        [/[{}[\],:]/, 'delimiter'],
        [/[^\s"{}[\],:]+/, 'identifier'],
      ],
      comment: [[/[^*]+/, 'comment'], [/\*\//, 'comment', '@pop'], [/\*/, 'comment']],
    },
  });
}

// Mismos colores que declara .rp-preview en src/repository.css (--code-*).
const PALETTES = {
  dark: { base: 'vs-dark', bg: '#1e1e1e', fg: '#d4d4d4', muted: '#a0a0a0', border: '#454545', keyword: '#c586c0', string: '#ce9178', comment: '#8cb878', number: '#b5cea8', tag: '#81baff', selection: '#264f78' },
  light: { base: 'vs', bg: '#ffffff', fg: '#202020', muted: '#595959', border: '#c7c7c7', keyword: '#793380', string: '#a31515', comment: '#326b28', number: '#275f27', tag: '#004f9e', selection: '#add6ff' },
  contrast: { base: 'hc-black', bg: '#000000', fg: '#ffffff', muted: '#dddddd', border: '#ffffff', keyword: '#ff9dff', string: '#ffbd91', comment: '#9fe59f', number: '#b5f6b5', tag: '#80d4ff', selection: '#174d82' },
};
const themeName = theme => `phantom-${PALETTES[theme] ? theme : 'dark'}`;
for (const [name, p] of Object.entries(PALETTES)) {
  const hex = value => value.slice(1);
  monaco.editor.defineTheme(themeName(name), {
    base: p.base,
    inherit: true,
    rules: [
      { token: '', foreground: hex(p.fg) },
      { token: 'keyword', foreground: hex(p.keyword) },
      { token: 'string', foreground: hex(p.string) },
      { token: 'regexp', foreground: hex(p.string) },
      { token: 'comment', foreground: hex(p.comment) },
      { token: 'number', foreground: hex(p.number) },
      { token: 'tag', foreground: hex(p.tag) },
      { token: 'metatag', foreground: hex(p.tag) },
      { token: 'type', foreground: hex(p.tag) },
      { token: 'attribute.name', foreground: hex(p.number) },
      { token: 'attribute.value', foreground: hex(p.string) },
      { token: 'delimiter', foreground: hex(p.fg) },
    ],
    colors: {
      'editor.background': p.bg,
      'editor.foreground': p.fg,
      'editorGutter.background': p.bg,
      'editorLineNumber.foreground': p.muted,
      'editorLineNumber.activeForeground': p.fg,
      'editor.selectionBackground': p.selection,
      'editorIndentGuide.background1': p.border,
      'editorWidget.border': p.border,
      'editorCursor.foreground': p.fg,
    },
  });
}

export function applyTheme(theme) {
  monaco.editor.setTheme(themeName(theme));
}

export function useWorker(Worker) {
  if (typeof Worker === 'function') self.MonacoEnvironment = { getWorker: () => new Worker() };
}

export function languageIdForPath(path = '') {
  const name = String(path || '').split('/').pop().toLowerCase(), dot = name.lastIndexOf('.');
  const ext = dot >= 0 ? name.slice(dot) : '';
  const languages = monaco.languages.getLanguages();
  return (ext && languages.find(language => language.extensions?.some(item => item.toLowerCase() === ext))?.id)
    || languages.find(language => language.filenames?.some(item => item.toLowerCase() === name))?.id
    || 'plaintext';
}

export async function tokenizeLines(text = '', path = '') {
  const source = String(text ?? ''), lines = source.split('\n');
  const plain = () => lines.map(line => [{ text: line, type: 'plain' }]);
  const id = languageIdForPath(path);
  if (source.length > 200000 || id === 'plaintext') return plain();
  await monaco.editor.colorize('', id, {});
  const rows = monaco.editor.tokenize(source, id);
  return lines.map((line, index) => {
    const row = rows[index] || [], out = [];
    row.forEach((token, at) => {
      const piece = line.slice(token.offset, at + 1 < row.length ? row[at + 1].offset : line.length);
      if (!piece) return;
      const type = token.type.split('.')[0] || 'plain';
      if (out.at(-1)?.type === type) out.at(-1).text += piece;
      else out.push({ text: piece, type });
    });
    return out.length ? out : [{ text: line, type: 'plain' }];
  });
}

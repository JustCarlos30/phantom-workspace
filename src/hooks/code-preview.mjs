export const THEME_KEY = 'phantom.code-preview.theme';
export const normalizeTheme = value => ['dark', 'light', 'contrast'].includes(value) ? value : 'dark';

const LANGUAGES = { js: 'JavaScript', mjs: 'JavaScript', cjs: 'JavaScript', jsx: 'JSX', ts: 'TypeScript', mts: 'TypeScript', tsx: 'TSX', json: 'JSON', css: 'CSS', html: 'HTML', htm: 'HTML' };
// Lenguajes reconocidos por nombre que el resaltado por expresión regular no sabe colorear: quedan en texto plano.
const NAMED = { cts: 'TypeScript', jsonc: 'JSON', scss: 'SCSS', less: 'Less', py: 'Python', rs: 'Rust', go: 'Go', yaml: 'YAML', yml: 'YAML', toml: 'TOML', ini: 'INI', env: 'Entorno', md: 'Markdown', markdown: 'Markdown', mdx: 'Markdown', sh: 'Shell', bash: 'Shell', zsh: 'Shell', sql: 'SQL', java: 'Java', kt: 'Kotlin', swift: 'Swift', c: 'C', h: 'C', cpp: 'C++', cc: 'C++', hpp: 'C++', cs: 'C#', rb: 'Ruby', php: 'PHP', lua: 'Lua', xml: 'XML', svg: 'XML', dockerfile: 'Dockerfile' };
const PLAIN = new Set(['Texto', ...Object.values(NAMED).filter(name => !Object.values(LANGUAGES).includes(name))]);

const fileName = path => String(path || '').split('/').pop().toLowerCase();
const extension = path => { const name = fileName(path), dot = name.lastIndexOf('.'); return dot >= 0 ? name.slice(dot + 1) : name; };

export function languageForPath(path = '') {
  const ext = extension(path);
  return LANGUAGES[ext] || NAMED[ext] || (fileName(path).startsWith('.env') ? 'Entorno' : 'Texto');
}

export function readingKind(path = '') {
  const ext = extension(path);
  if (['md', 'markdown', 'mdx'].includes(ext)) return 'markdown';
  if (ext === 'json') return 'json';
  if (['yaml', 'yml', 'toml', 'ini', 'env'].includes(ext) || fileName(path).startsWith('.env')) return 'config';
  return 'code';
}

export function prettyJson(text) {
  try { return JSON.stringify(JSON.parse(text), null, 2); } catch { return null; }
}

function parseHunks(diffText) {
  const rows = String(diffText ?? '').split('\n'), hunks = [];
  for (let i = 0; i < rows.length; i++) {
    const match = rows[i].match(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/);
    if (!match) continue;
    const hunk = { oldStart: +match[1], oldCount: match[2] == null ? 1 : +match[2], newStart: +match[3], newCount: match[4] == null ? 1 : +match[4], lines: [], oldNoEol: false, newNoEol: false };
    let old = hunk.oldCount, next = hunk.newCount;
    while (i + 1 < rows.length && (old > 0 || next > 0 || rows[i + 1].startsWith('\\'))) {
      const row = rows[++i];
      if (row.startsWith('\\')) {
        const last = hunk.lines.at(-1)?.kind;
        if (last !== '+') hunk.oldNoEol = true;
        if (last !== '-') hunk.newNoEol = true;
        continue;
      }
      const kind = row[0] === '+' || row[0] === '-' ? row[0] : ' ';
      if ((kind !== '+' && old <= 0) || (kind !== '-' && next <= 0)) { i--; break; }
      hunk.lines.push({ kind, text: row.slice(1) });
      if (kind !== '+') old--;
      if (kind !== '-') next--;
    }
    hunks.push(hunk);
  }
  return hunks;
}

const splitLines = text => { const lines = text.split('\n'), eol = lines.at(-1) === ''; if (eol) lines.pop(); return { lines, eol }; };
const joinLines = (lines, eol) => lines.join('\n') + (eol && lines.length ? '\n' : '');
const counting = length => Array.from({ length }, (_, index) => index + 1);

function revert(hunks, currentContent) {
  const current = splitLines(currentContent), out = [];
  let position = 0, oldNoEol = false, newNoEol = false;
  for (const hunk of hunks) {
    const start = hunk.newCount === 0 ? hunk.newStart : hunk.newStart - 1;
    const oldStart = hunk.oldCount === 0 ? hunk.oldStart : hunk.oldStart - 1;
    if (start < position || start > current.lines.length) return null;
    out.push(...current.lines.slice(position, start));
    if (out.length !== oldStart) return null;
    const after = hunk.lines.filter(line => line.kind !== '-').map(line => line.text);
    if (after.some((text, index) => current.lines[start + index] !== text)) return null;
    out.push(...hunk.lines.filter(line => line.kind !== '+').map(line => line.text));
    position = start + after.length;
    oldNoEol ||= hunk.oldNoEol; newNoEol ||= hunk.newNoEol;
  }
  const last = hunks.at(-1);
  if (newNoEol && current.eol) return null;
  if (!newNoEol && !current.eol && current.lines.length && position === current.lines.length && last.lines.some(line => line.kind !== '-')) return null;
  out.push(...current.lines.slice(position));
  const eol = oldNoEol ? false : newNoEol ? true : current.eol;
  return { original: joinLines(out, eol), modified: currentContent, originalLineNumbers: counting(out.length), modifiedLineNumbers: counting(current.lines.length), full: true };
}

export function diffSides(diffText, currentContent) {
  const hunks = parseHunks(diffText);
  if (hunks.length && typeof currentContent === 'string') {
    const full = revert(hunks, currentContent);
    if (full) return full;
  }
  const original = [], modified = [], originalLineNumbers = [], modifiedLineNumbers = [];
  hunks.forEach((hunk, index) => {
    if (index) { original.push(''); modified.push(''); originalLineNumbers.push(null); modifiedLineNumbers.push(null); }
    let old = hunk.oldCount === 0 ? hunk.oldStart + 1 : hunk.oldStart, next = hunk.newCount === 0 ? hunk.newStart + 1 : hunk.newStart;
    for (const line of hunk.lines) {
      if (line.kind !== '+') { original.push(line.text); originalLineNumbers.push(old++); }
      if (line.kind !== '-') { modified.push(line.text); modifiedLineNumbers.push(next++); }
    }
  });
  return { original: original.join('\n'), modified: modified.join('\n'), originalLineNumbers, modifiedLineNumbers, full: false };
}

export function tokenize(text, language) {
  if (text.length > 200000 || PLAIN.has(language)) return [{ text, type: 'plain' }];
  const pattern = /(\/\*[\s\S]*?(?:\*\/|$)|<!--[\s\S]*?(?:-->|$)|\/\/[^\n]*|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|`(?:\\[\s\S]|[^`\\])*`|<\/?[A-Za-z][\w:.-]*|\b(?:const|let|var|function|return|if|else|class|import|export|from|default|new|async|await|interface|type|extends|true|false|null|undefined)\b|\b\d+(?:\.\d+)?\b)/g;
  const tokens = []; let last = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index > last) tokens.push({ text: text.slice(last, match.index), type: 'plain' });
    const value = match[0];
    const type = /^(\/\*|\/\/|<!--)/.test(value) ? 'comment' : /^["'`]/.test(value) ? 'string' : /^</.test(value) ? 'tag' : /^\d/.test(value) ? 'number' : 'keyword';
    tokens.push({ text: value, type }); last = match.index + value.length;
  }
  if (last < text.length || !tokens.length) tokens.push({ text: text.slice(last), type: 'plain' });
  return tokens;
}

export function positionAt(text, offset) {
  const before = text.slice(0, offset), line = before.split('\n');
  return { line: line.length, column: line.at(-1).length + 1 };
}

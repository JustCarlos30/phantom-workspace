export const THEME_KEY = 'phantom.code-preview.theme';
export const normalizeTheme = value => ['dark', 'light', 'contrast'].includes(value) ? value : 'dark';

export function languageForPath(path = '') {
  const ext = path.split('.').pop().toLowerCase();
  return ({ js: 'JavaScript', mjs: 'JavaScript', cjs: 'JavaScript', jsx: 'JSX', ts: 'TypeScript', mts: 'TypeScript', tsx: 'TSX', json: 'JSON', css: 'CSS', html: 'HTML', htm: 'HTML' })[ext] || 'Texto';
}

export function tokenize(text, language) {
  if (text.length > 200000 || language === 'Texto') return [{ text, type: 'plain' }];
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

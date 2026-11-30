import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diffSides, languageForPath, normalizeTheme, positionAt, prettyJson, readingKind, tokenize } from '../src/hooks/code-preview.mjs';

test('preserva espacios, tabs, líneas vacías y final', () => {
  const text = 'const x = "hola";\n\t\n// fin\n';
  assert.equal(tokenize(text, 'JavaScript').map(token => token.text).join(''), text);
});
test('HTML adversarial permanece como texto', () => {
  const text = '<img src=x onerror="alert(1)"><script>bad()</script>';
  assert.equal(tokenize(text, 'HTML').map(token => token.text).join(''), text);
});
test('fallback para desconocidos', () => {
  assert.equal(languageForPath('archivo.xyz'), 'Texto');
  assert.deepEqual(tokenize('const x', 'Texto'), [{ text: 'const x', type: 'plain' }]);
});
test('fallback para archivos grandes', () => {
  const large = 'x'.repeat(200001);
  assert.deepEqual(tokenize(large, 'JavaScript'), [{ text: large, type: 'plain' }]);
});
test('normaliza preferencias sin valores arbitrarios', () => {
  assert.equal(normalizeTheme('light'), 'light');
  assert.equal(normalizeTheme('contrast'), 'contrast');
  assert.equal(normalizeTheme(null), 'dark');
  assert.equal(normalizeTheme('other'), 'dark');
});
test('detecta lenguajes y posición de cursor', () => {
  for (const ext of ['js', 'ts', 'jsx', 'tsx', 'json', 'css', 'html']) assert.notEqual(languageForPath(`a.${ext}`), 'Texto');
  assert.deepEqual(positionAt('a\n\tb', 3), { line: 2, column: 2 });
});

const current = ['uno', 'dos', 'TRES', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'NUEVE', 'diez', ''].join('\n');
const patch = [
  'diff --git a/n.txt b/n.txt', '--- a/n.txt', '+++ b/n.txt',
  '@@ -2,3 +2,3 @@', ' dos', '-tres', '+TRES', ' cuatro',
  '@@ -8,3 +8,3 @@', ' ocho', '-nueve', '+NUEVE', ' diez', '',
].join('\n');

test('diffSides reconstruye archivos completos cuando el parche se revierte limpio', () => {
  const sides = diffSides(patch, current);
  assert.equal(sides.full, true);
  assert.equal(sides.modified, current);
  assert.equal(sides.original, current.replace('TRES', 'tres').replace('NUEVE', 'nueve'));
  assert.deepEqual(sides.originalLineNumbers, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(sides.modifiedLineNumbers, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
});

test('diffSides cae a los hunks con números reales cuando el parche no aplica', () => {
  for (const content of [current.replace('cuatro', 'otra cosa'), undefined]) {
    const sides = diffSides(patch, content);
    assert.equal(sides.full, false);
    assert.equal(sides.original, ['dos', 'tres', 'cuatro', '', 'ocho', 'nueve', 'diez'].join('\n'));
    assert.equal(sides.modified, ['dos', 'TRES', 'cuatro', '', 'ocho', 'NUEVE', 'diez'].join('\n'));
    assert.deepEqual(sides.originalLineNumbers, [2, 3, 4, null, 8, 9, 10]);
    assert.deepEqual(sides.modifiedLineNumbers, [2, 3, 4, null, 8, 9, 10]);
  }
});

test('diffSides trata archivos nuevos y eliminados', () => {
  const created = diffSides('--- /dev/null\n+++ b/n.js\n@@ -0,0 +1,2 @@\n+const a = 1;\n+export default a;\n', 'const a = 1;\nexport default a;\n');
  assert.deepEqual(created, { original: '', modified: 'const a = 1;\nexport default a;\n', originalLineNumbers: [], modifiedLineNumbers: [1, 2], full: true });
  const createdHunks = diffSides('--- /dev/null\n+++ b/n.js\n@@ -0,0 +1,2 @@\n+const a = 1;\n+export default a;\n');
  assert.deepEqual(createdHunks, { original: '', modified: 'const a = 1;\nexport default a;', originalLineNumbers: [], modifiedLineNumbers: [1, 2], full: false });
  const removed = '--- a/v.js\n+++ /dev/null\n@@ -1,2 +0,0 @@\n-uno\n-dos\n';
  assert.deepEqual(diffSides(removed), { original: 'uno\ndos', modified: '', originalLineNumbers: [1, 2], modifiedLineNumbers: [], full: false });
  assert.deepEqual(diffSides(removed, ''), { original: 'uno\ndos\n', modified: '', originalLineNumbers: [1, 2], modifiedLineNumbers: [], full: true });
});

test('diffSides respeta la marca de archivo sin salto final', () => {
  const added = '@@ -1,2 +1,2 @@\n uno\n-dos\n\\ No newline at end of file\n+dos\n';
  const sides = diffSides(added, 'uno\ndos\n');
  assert.equal(sides.full, true);
  assert.equal(sides.original, 'uno\ndos');
  assert.equal(sides.modified, 'uno\ndos\n');
  assert.equal(diffSides(added, 'uno\ndos').full, false, 'el disco sin salto final no coincide con el parche');
  const kept = diffSides('@@ -1,2 +1,2 @@\n uno\n-dos\n+DOS\n\\ No newline at end of file\n', 'uno\nDOS');
  assert.equal(kept.full, true);
  assert.equal(kept.original, 'uno\ndos\n');
  assert.equal(kept.modified, 'uno\nDOS');
});

test('prettyJson reindenta JSON válido y devuelve null para JSON inválido', () => {
  assert.equal(prettyJson('{"a":1,"b":[true,null]}'), '{\n  "a": 1,\n  "b": [\n    true,\n    null\n  ]\n}');
  for (const bad of ['{"a":', '', "{'a': 1}", '{"a": 1,}']) assert.equal(prettyJson(bad), null);
});

test('readingKind y languageForPath ampliado', () => {
  assert.equal(readingKind('docs/README.md'), 'markdown');
  assert.equal(readingKind('package.json'), 'json');
  for (const path of ['a.yaml', 'b.yml', 'c.toml', 'd.ini', 'e.env', '.env', '.env.local']) assert.equal(readingKind(path), 'config', path);
  assert.equal(readingKind('src/main.jsx'), 'code');
  for (const [path, name] of [['a.py', 'Python'], ['a.rs', 'Rust'], ['a.go', 'Go'], ['a.yml', 'YAML'], ['a.md', 'Markdown'], ['a.sh', 'Shell'], ['a.sql', 'SQL'], ['a.mjs', 'JavaScript'], ['a.tsx', 'TSX'], ['dir.v2/archivo', 'Texto']]) assert.equal(languageForPath(path), name, path);
  const markdown = "Isn't it 'quoted'";
  assert.deepEqual(tokenize(markdown, languageForPath('a.md')), [{ text: markdown, type: 'plain' }]);
});

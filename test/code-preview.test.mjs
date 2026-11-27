import { test } from 'node:test';
import assert from 'node:assert/strict';
import { languageForPath, normalizeTheme, positionAt, tokenize } from '../src/hooks/code-preview.mjs';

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

import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { build } from 'esbuild';
import { chromium } from 'playwright';

let browser, bundle;

before(async () => {
  bundle = await build({ entryPoints: ['test/fixtures/code-engine.jsx'], bundle: true, write: false, outdir: '/out', format: 'iife', platform: 'browser', jsx: 'automatic', loader: { '.ttf': 'dataurl' }, define: { 'process.env.NODE_ENV': '"test"' }, logLevel: 'silent' });
  let executablePath = chromium.executablePath();
  if (!existsSync(executablePath) && existsSync('/ms-playwright')) {
    const installed = readdirSync('/ms-playwright').filter(name => name.startsWith('chromium-'));
    executablePath = installed.flatMap(name => ['chrome-linux', 'chrome-linux64'].map(dir => `/ms-playwright/${name}/${dir}/chrome`)).find(path => existsSync(path));
    assert.ok(executablePath, 'Chromium preinstalado en la imagen declarada');
  }
  browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox'] });
});
after(async () => { await browser?.close(); });

async function render(options) {
  const page = await browser.newPage({ viewport: { width: 1400, height: 800 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(20000);
  await page.route('**/*', route => route.abort());
  await page.setContent('<!doctype html><html lang="es"><head><meta charset="utf-8"></head><body><div id="fixture"></div></body></html>');
  const css = bundle.outputFiles.find(file => file.path.endsWith('.css'));
  if (css) await page.addStyleTag({ content: css.text });
  await page.addScriptTag({ content: bundle.outputFiles.find(file => file.path.endsWith('.js')).text });
  if (options) await page.evaluate(options => window.mountFixture(options), options);
  return page;
}

const spanColor = (page, text) => page.evaluate(text => {
  const span = [...document.querySelectorAll('.code-editor .view-lines span[class^="mtk"]')].find(el => el.textContent.replace(/ /g, ' ').replace(/ /g, ' ').trim() === text || el.textContent.replace(/\s/g, ' ').trim() === text);
  return span ? { color: getComputedStyle(span).color, className: span.className } : null;
}, text);

test('CodeEditor con Monaco colorea tokens, entrega ediciones, guarda con Ctrl+S y cambia de tema', async t => {
  const page = await render({ path: 'demo.js', initial: 'const answer = 42;\n// nota\n' });
  t.after(() => page.close());
  await page.locator('.code-editor[data-engine="monaco"] .monaco-editor .view-lines').waitFor();
  await page.waitForFunction(() => [...document.querySelectorAll('.code-editor .view-lines span[class^="mtk"]')].some(el => el.textContent === 'const'));
  const keyword = await spanColor(page, 'const'), number = await spanColor(page, '42'), comment = await spanColor(page, '// nota');
  assert.match(keyword.className, /^mtk\d+/);
  assert.equal(keyword.color, 'rgb(197, 134, 192)');
  assert.equal(number.color, 'rgb(181, 206, 168)');
  assert.equal(comment.color, 'rgb(140, 184, 120)');
  assert.ok(await page.locator('.code-editor .monaco-editor [aria-label^="Editor de prueba"]').count() > 0);
  assert.ok(await page.locator('.code-editor .minimap').count() > 0);
  await page.locator('.code-editor .view-lines').click();
  await page.keyboard.press('Control+End');
  await page.keyboard.type('x');
  await page.waitForFunction(() => window.events.some(([kind, value]) => kind === 'change' && value === 'const answer = 42;\n// nota\nx'));
  assert.deepEqual(await page.evaluate(() => window.cursor), { line: 3, column: 2 });
  await page.keyboard.press('Control+s');
  await page.waitForFunction(() => window.events.some(([kind]) => kind === 'save'));
  assert.deepEqual(await page.evaluate(() => window.events.filter(([kind]) => kind === 'save')), [['save', 'const answer = 42;\n// nota\nx']]);
  await page.evaluate(() => window.setValue('let otro = 1;\n'));
  await page.waitForFunction(() => [...document.querySelectorAll('.code-editor .view-lines span')].some(el => el.textContent === 'let'));
  assert.equal(await page.evaluate(() => window.events.filter(([kind]) => kind === 'change').length), 1, 'sincronizar value no reemite onChange');
  const background = () => page.locator('.code-editor .monaco-editor-background').first().evaluate(el => getComputedStyle(el).backgroundColor);
  assert.equal(await background(), 'rgb(30, 30, 30)');
  await page.evaluate(() => window.setTheme('light'));
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.code-editor .monaco-editor-background')).backgroundColor === 'rgb(255, 255, 255)');
  const letColor = color => page.waitForFunction(color => [...document.querySelectorAll('.code-editor .view-lines span[class^="mtk"]')].some(el => el.textContent.replace(/\s/g, ' ').trim() === 'let' && getComputedStyle(el).color === color), color);
  await letColor('rgb(121, 51, 128)');
  await page.evaluate(() => window.setTheme('contrast'));
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.code-editor .monaco-editor-background')).backgroundColor === 'rgb(0, 0, 0)');
  await letColor('rgb(255, 157, 255)');
});

const lineNumbers = (page, side) => page.locator(`.code-diff .editor.${side} .line-numbers`).evaluateAll(nodes => nodes.map(node => node.textContent.trim()).filter(Boolean));

test('CodeDiff muestra inserciones y eliminaciones lado a lado e inline con números de línea reales', async t => {
  const page = await render({ view: 'diff', path: 'notas.txt', original: 'uno\ndos\ntres', modified: 'uno\nDOS cambiado\ntres\ncuatro', originalLineNumbers: [40, 41, 42], modifiedLineNumbers: [40, 41, 42, 43] });
  t.after(() => page.close());
  await page.locator('.code-diff[data-engine="monaco"] .monaco-diff-editor').waitFor();
  await page.waitForFunction(() => document.querySelectorAll('.code-diff :is(.line-insert, .char-insert)').length > 0 && document.querySelectorAll('.code-diff :is(.line-delete, .char-delete)').length > 0);
  await page.waitForFunction(() => [...document.querySelectorAll('.code-diff .editor.modified .line-numbers')].some(node => node.textContent.trim() === '43'));
  const width = side => page.locator(`.code-diff .editor.${side}`).evaluate(el => el.getBoundingClientRect().width);
  assert.ok(await width('original') > 400, 'lado a lado: el original ocupa su columna');
  assert.match(await page.locator('.code-diff .editor.original .view-lines').innerText(), /dos/);
  assert.match((await page.locator('.code-diff .editor.modified .view-lines').innerText()).replace(/ /g, ' '), /DOS\s+cambiado[\s\S]*cuatro/);
  assert.deepEqual(await lineNumbers(page, 'original'), ['40', '41', '42']);
  assert.deepEqual(await lineNumbers(page, 'modified'), ['40', '41', '42', '43']);
  await page.evaluate(() => window.setSideBySide(false));
  await page.waitForFunction(() => document.querySelector('.code-diff .editor.original').getBoundingClientRect().width < 200);
  await page.waitForFunction(() => document.querySelector('.code-diff .editor.modified').textContent.includes('dos'));
  assert.ok(await page.locator('.code-diff :is(.line-insert, .char-insert)').count() > 0);
  assert.ok((await lineNumbers(page, 'modified')).includes('43'));
  assert.equal((await lineNumbers(page, 'modified')).includes('1'), false);
});

test('tokenizeLines clasifica js y json y deja en texto plano un lenguaje desconocido', async t => {
  const page = await render();
  t.after(() => page.close());
  const js = await page.evaluate(() => window.tokenizeLines('const x = 1; // hola\nreturn "s";', 'src/a.mjs'));
  assert.equal(js.length, 2);
  assert.equal(js.map(line => line.map(token => token.text).join('')).join('\n'), 'const x = 1; // hola\nreturn "s";');
  const types = line => Object.fromEntries(line.filter(token => token.text.trim()).map(token => [token.text.trim(), token.type]));
  assert.equal(types(js[0]).const, 'keyword');
  assert.equal(types(js[0])['1'], 'number');
  assert.equal(types(js[0])['// hola'], 'comment');
  assert.equal(types(js[1])['"s"'], 'string');
  const json = await page.evaluate(() => window.tokenizeLines('{\n  "a": 1,\n  "b": "x",\n  "c": true\n}', 'config.json'));
  assert.equal(json.length, 5);
  assert.equal(types(json[1])['1'], 'number');
  assert.equal(types(json[2])['"x"'], 'string');
  assert.equal(types(json[3]).true, 'keyword');
  assert.notEqual(types(json[1])['"a"'], 'string', 'las claves se distinguen de los valores');
  const unknown = await page.evaluate(() => window.tokenizeLines('const x = 1;\nfin', 'archivo.xyz'));
  assert.deepEqual(unknown, [[{ text: 'const x = 1;', type: 'plain' }], [{ text: 'fin', type: 'plain' }]]);
});

test('sin motor registrado CodeEditor usa un textarea funcional y CodeDiff su fallback', async t => {
  const page = await render({ engine: false, path: 'demo.js', initial: 'hola' });
  t.after(() => page.close());
  const textarea = page.locator('.code-editor[data-engine="fallback"] textarea');
  await textarea.waitFor();
  assert.equal(await textarea.getAttribute('aria-label'), 'Editor de prueba');
  await textarea.click();
  await page.keyboard.press('Control+End');
  await page.keyboard.type('!');
  await page.waitForFunction(() => window.events.some(([kind, value]) => kind === 'change' && value === 'hola!'));
  assert.deepEqual(await page.evaluate(() => window.cursor), { line: 1, column: 6 });
  await page.keyboard.press('Control+s');
  assert.deepEqual(await page.evaluate(() => window.events.filter(([kind]) => kind === 'save')), [['save', 'hola!']]);
  await page.evaluate(() => window.mountFixture({ engine: false, view: 'diff', original: 'a', modified: 'b' }));
  await page.locator('.code-diff[data-engine="fallback"] .fixture-fallback').waitFor();
  assert.equal(await page.locator('.monaco-editor, .monaco-diff-editor').count(), 0);
});

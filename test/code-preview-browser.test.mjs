import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { existsSync, readdirSync } from 'node:fs';
import { build } from 'esbuild';
import { chromium } from 'playwright';

let browser, bundle, css;

before(async () => {
  bundle = await build({ entryPoints: ['test/fixtures/code-preview.jsx'], bundle: true, write: false, outdir: '/out', format: 'iife', platform: 'browser', jsx: 'automatic', loader: { '.ttf': 'dataurl', '.woff2': 'dataurl', '.woff': 'dataurl', '.png': 'dataurl', '.svg': 'dataurl' }, define: { 'process.env.NODE_ENV': '"test"' }, logLevel: 'silent' });
  css = await readFile('src/repository.css', 'utf8');
  let executablePath = chromium.executablePath();
  if (!existsSync(executablePath) && existsSync('/ms-playwright')) {
    const installed = readdirSync('/ms-playwright').filter(name => name.startsWith('chromium-'));
    executablePath = installed.flatMap(name => ['chrome-linux', 'chrome-linux64'].map(dir => `/ms-playwright/${name}/${dir}/chrome`)).find(path => existsSync(path));
    assert.ok(executablePath, 'Chromium preinstalado en la imagen declarada');
  }
  browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox'] });
});
after(async () => { await browser?.close(); });

const VARS = '.rp-root{--mono:monospace;--rp-mono:monospace;--sans:system-ui;--ink:#ddd;--muted:#aaa;--surface:#222;--surface-2:#2a2a2a;--surface-3:#333;--bg:#111;--accent:#69f;--hairline:#555;--on:#444;--on-ink:#fff;--warning:#fc0;--success:#4b6;--danger:#f77;--r-ctl:6px}';

async function render(view, path) {
  const page = await browser.newPage({ viewport: { width: 1400, height: 800 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(20000);
  await page.route('**/*', route => route.abort());
  await page.route('http://preview.test/', route => route.fulfill({ contentType: 'text/html; charset=utf-8', body: '<!doctype html><html lang="es"><head><meta charset="utf-8"></head><body><div class="rp-root"><div id="root"></div></div></body></html>' }));
  await page.goto('http://preview.test/');
  await page.addStyleTag({ content: `html,body{margin:0} #root{position:relative;width:1200px;height:600px} ${VARS} ${css}` });
  const styles = bundle.outputFiles.find(file => file.path.endsWith('.css'));
  if (styles) await page.addStyleTag({ content: styles.text });
  await page.addScriptTag({ content: bundle.outputFiles.find(file => file.path.endsWith('.js')).text });
  await page.evaluate(([v, p]) => window.mountPreview(v, p), [view, path]);
  return page;
}

const editorText = page => page.evaluate(() => (document.querySelector('.code-editor[data-engine="monaco"] .view-lines')?.textContent || '').replace(/ /g, ' '));
const waitEditorText = (page, text) => page.waitForFunction(text => (document.querySelector('.code-editor[data-engine="monaco"] .view-lines')?.textContent || '').replace(/ /g, ' ').includes(text), text);
const lineNumbers = (page, side) => page.locator(`.code-diff .editor.${side} .line-numbers`).evaluateAll(nodes => nodes.map(node => node.textContent.trim()).filter(Boolean));
const hasLineNumber = (page, side, number) => page.waitForFunction(([side, number]) => [...document.querySelectorAll(`.code-diff .editor.${side} .line-numbers`)].some(node => node.textContent.trim() === number), [side, number]);
const writes = page => page.evaluate(() => window.previewWrites);

test('editor Monaco edita, informa línea y columna, guarda con Ctrl+S conservando el hash y recarga con confirmación', async t => {
  const page = await render('editor', 'src/sample.js');
  t.after(() => page.close());
  const lines = page.locator('.rp-preview .code-editor[data-engine="monaco"] .view-lines');
  await lines.waitFor();
  await waitEditorText(page, 'console.log');
  assert.equal(await page.locator('.rp-textarea, .rp-highlight, .rp-gutter').count(), 0, 'sin el textarea superpuesto anterior');
  assert.ok(await page.locator('.code-editor .monaco-editor [aria-label^="Editar src/sample.js"]').count() > 0);
  await lines.click();
  await page.keyboard.press('Control+End');
  await page.keyboard.type('x');
  await page.waitForFunction(() => document.querySelector('.rp-editor-status').textContent.includes('Línea 3, columna 2'));
  assert.match(await page.locator('.rp-editor-status').textContent(), /JavaScript/);
  await page.locator('.rp-dirty-dot').waitFor();
  await page.keyboard.press('Control+s');
  await page.waitForFunction(() => window.previewWrites.length === 1);
  assert.deepEqual((await writes(page)).map(({ path, content, hash }) => ({ path, content, hash })), [{ path: 'src/sample.js', content: 'const answer = 1;\nconsole.log(answer);\nx', hash: 'original-hash' }]);
  await page.locator('.rp-dirty-dot').waitFor({ state: 'detached' });
  await page.keyboard.type('y');
  await page.locator('.rp-dirty-dot').waitFor();
  await page.keyboard.press('Control+s');
  await page.waitForFunction(() => window.previewWrites.length === 2);
  const second = (await writes(page))[1];
  assert.equal(second.hash, 'hash-1', 'el segundo guardado usa el hash devuelto por el primero');
  assert.equal(second.content, 'const answer = 1;\nconsole.log(answer);\nxy');
  await page.locator('.rp-dirty-dot').waitFor({ state: 'detached' });

  const wrap = page.getByRole('button', { name: 'Ajuste de línea' }), minimap = page.getByRole('button', { name: 'Minimapa' });
  assert.equal(await wrap.getAttribute('aria-pressed'), 'false');
  assert.equal(await minimap.getAttribute('aria-pressed'), 'true');
  assert.ok(await page.locator('.code-editor .minimap').count() > 0);
  await wrap.click();
  assert.equal(await wrap.getAttribute('aria-pressed'), 'true');
  await minimap.click();
  assert.equal(await minimap.getAttribute('aria-pressed'), 'false');

  await lines.click();
  await page.keyboard.type('z');
  await page.locator('.rp-dirty-dot').waitFor();
  const reload = page.getByRole('button', { name: 'Recargar desde disco' });
  page.once('dialog', dialog => dialog.dismiss());
  await reload.click();
  assert.equal(await page.locator('.rp-dirty-dot').count(), 1, 'cancelar conserva los cambios');
  page.once('dialog', dialog => dialog.accept());
  await reload.click();
  await page.locator('.rp-dirty-dot').waitFor({ state: 'detached' });
  assert.ok(!(await editorText(page)).includes('z'));
});

test('el tema elegido se aplica a Monaco en editor y diff y queda persistido', async t => {
  const page = await render('editor', 'src/sample.js');
  t.after(() => page.close());
  await page.locator('.code-editor[data-engine="monaco"] .view-lines').waitFor();
  const selector = page.getByLabel('Tema del código');
  const background = color => page.waitForFunction(color => {
    const el = document.querySelector('.rp-preview .monaco-editor-background');
    return el && getComputedStyle(el).backgroundColor === color;
  }, color);
  const labels = { dark: 'Oscuro', light: 'Claro', contrast: 'Alto contraste' };
  const choose = async theme => { await selector.click(); await page.getByRole('option', { name: labels[theme] }).click(); };
  for (const [theme, color] of [['light', 'rgb(255, 255, 255)'], ['contrast', 'rgb(0, 0, 0)'], ['dark', 'rgb(30, 30, 30)']]) {
    await choose(theme);
    assert.equal(await page.locator('.rp-preview').getAttribute('data-theme'), theme);
    assert.equal(await page.evaluate(() => localStorage.getItem('phantom.code-preview.theme')), theme);
    await background(color);
  }
  await choose('light');
  await page.evaluate(() => window.mountPreview('diff', 'src/long.js'));
  await page.locator('.code-diff[data-engine="monaco"] .monaco-diff-editor').waitFor();
  assert.equal(await page.locator('.rp-preview').getAttribute('data-theme'), 'light');
  await background('rgb(255, 255, 255)');
  await page.evaluate(() => window.mountPreview('editor', 'src/sample.js'));
  await page.locator('.code-editor[data-engine="monaco"] .view-lines').waitFor();
  assert.equal(await page.locator('.rp-preview').getAttribute('data-theme'), 'light');
  assert.equal(await selector.innerText(), 'Claro');
});

test('Markdown abre renderizado y conmuta a código y de vuelta', async t => {
  const page = await render('editor', 'docs/README.md');
  t.after(() => page.close());
  const doc = page.locator('.rp-document .md');
  await doc.waitFor();
  assert.equal((await doc.locator('.md-h').first().textContent()).trim(), 'Título');
  assert.equal(await doc.locator('strong').textContent(), 'negrita');
  assert.equal(await page.locator('.code-editor').count(), 0);
  assert.equal(await page.getByRole('button', { name: 'Documento' }).getAttribute('aria-pressed'), 'true');
  assert.match(await page.locator('.rp-editor-status').textContent(), /Markdown/);
  await page.getByRole('button', { name: 'Código', exact: true }).click();
  await waitEditorText(page, '# Título');
  assert.equal(await page.locator('.rp-document').count(), 0);
  assert.equal(await page.getByRole('button', { name: 'Código', exact: true }).getAttribute('aria-pressed'), 'true');
  await page.getByRole('button', { name: 'Documento' }).click();
  await doc.waitFor();
  assert.equal(await page.locator('.code-editor').count(), 0);
});

test('JSON abre con ajuste de línea, se formatea dejando el editor sucio, pliega y se guarda', async t => {
  const page = await render('editor', 'config/data.json');
  t.after(() => page.close());
  await page.locator('.code-editor[data-engine="monaco"] .view-lines').waitFor();
  await waitEditorText(page, '"b"');
  assert.equal(await page.getByRole('button', { name: 'Ajuste de línea' }).getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('.rp-dirty-dot').count(), 0);
  await page.getByRole('button', { name: 'Formatear' }).click();
  await page.locator('.rp-dirty-dot').waitFor();
  await waitEditorText(page, '"a": 1,');
  await page.locator('.code-editor .margin').first().hover();
  await page.waitForFunction(() => document.querySelectorAll('.code-editor [class*="codicon-folding-"]').length > 0);
  assert.equal(await page.evaluate(() => window.previewWrites.length), 0, 'formatear no guarda por sí solo');
  await page.getByRole('button', { name: /^Guardar/ }).click();
  await page.waitForFunction(() => window.previewWrites.length === 1);
  const [saved] = await writes(page);
  assert.equal(saved.hash, 'original-hash');
  assert.equal(saved.content, '{\n  "a": 1,\n  "b": [\n    true,\n    null\n  ]\n}\n');
  await page.locator('.rp-dirty-dot').waitFor({ state: 'detached' });
});

test('diff con Monaco lado a lado y en línea, con números reales y sin metadatos de Git', async t => {
  const page = await render('diff', 'src/long.js');
  t.after(() => page.close());
  await page.locator('.code-diff[data-engine="monaco"] .monaco-diff-editor').waitFor();
  const calls = await page.evaluate(() => window.previewCalls.map(([method, payload]) => `${method}:${payload.path}`));
  assert.ok(calls.includes('repo.diff:src/long.js') && calls.includes('repo.file.read:src/long.js'), calls.join(', '));
  await page.waitForFunction(() => document.querySelectorAll('.code-diff :is(.line-insert, .char-insert)').length > 0 && document.querySelectorAll('.code-diff :is(.line-delete, .char-delete)').length > 0);
  await hasLineNumber(page, 'modified', '20');
  await hasLineNumber(page, 'original', '20');
  assert.equal(await page.locator('.rp-stat.is-add').textContent(), '+1');
  assert.equal(await page.locator('.rp-stat.is-del').textContent(), '−1');
  assert.equal(await page.locator('.rp-diff-row').count(), 0, 'con motor no se usan las filas de respaldo');
  const text = await page.locator('.code-diff').textContent();
  for (const meta of ['@@', 'diff --git', 'index 1111111', '+++ b/']) assert.ok(!text.includes(meta), `sin ${meta}`);
  const width = side => page.locator(`.code-diff .editor.${side}`).evaluate(el => el.getBoundingClientRect().width);
  assert.ok(await width('original') > 400, 'lado a lado: el original ocupa su columna');
  assert.equal(await page.getByRole('button', { name: 'Lado a lado' }).getAttribute('aria-pressed'), 'true');
  assert.equal(await page.getByRole('button', { name: 'Solo cambios' }).getAttribute('aria-pressed'), 'true');
  await page.waitForFunction(() => ![...document.querySelectorAll('.code-diff .editor.modified .line-numbers')].some(node => node.textContent.trim() === '1'));
  await page.getByRole('button', { name: 'Archivo completo' }).click();
  await hasLineNumber(page, 'modified', '1');
  await page.getByRole('button', { name: 'En línea' }).click();
  await page.waitForFunction(() => document.querySelector('.code-diff .editor.original').getBoundingClientRect().width < 200);
  assert.ok((await lineNumbers(page, 'modified')).includes('20'));
  assert.ok(await page.locator('.code-diff :is(.line-insert, .char-insert)').count() > 0);
  await page.getByRole('button', { name: 'Lado a lado' }).click();
  await page.waitForFunction(() => document.querySelector('.code-diff .editor.original').getBoundingClientRect().width > 400);
});

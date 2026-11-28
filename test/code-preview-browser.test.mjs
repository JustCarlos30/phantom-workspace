import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { existsSync, readdirSync } from 'node:fs';
import { build } from 'esbuild';
import { chromium } from 'playwright';

test('editor renderizado conserva geometría, selección, edición, guardado y temas', async () => {
  const bundle = await build({ entryPoints: ['test/fixtures/code-preview.jsx'], bundle: true, write: false, format: 'iife', platform: 'browser', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"test"' } });
  const css = await readFile('src/repository.css', 'utf8');
  let executablePath = chromium.executablePath();
  if (!existsSync(executablePath) && existsSync('/ms-playwright')) {
    const installed = readdirSync('/ms-playwright').filter(name => name.startsWith('chromium-'));
    executablePath = installed.flatMap(name => ['chrome-linux', 'chrome-linux64'].map(dir => `/ms-playwright/${name}/${dir}/chrome`)).find(path => existsSync(path));
    assert.ok(executablePath, 'Chromium preinstalado en la imagen declarada');
  }
  const browser = await chromium.launch({ executablePath, headless: true, ignoreDefaultArgs: ['--hide-scrollbars'], args: ['--no-sandbox', '--disable-overlay-scrollbar'] });
  try {
    const page = await browser.newPage({ viewport: { width: 900, height: 650 } });
    await page.route('http://preview.test/', route => route.fulfill({ contentType: 'text/html', body: '<html></html>' }));
    await page.goto('http://preview.test/');
    await page.setContent(`<style>html,body{margin:0} #root{position:relative;width:700px;height:400px} .rp-root{--mono:monospace;--sans:system-ui;--ink:#ddd;--muted:#aaa;--surface:#222;--bg:#111;--accent:#69f;--hairline:#555;--on:#444;--on-ink:#fff;--warning:#fc0;--success:#4b6;--danger:#f77}${css}</style><div class="rp-root"><div id="root"></div></div>`);
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    const area = page.locator('textarea');
    await area.waitFor();
    await page.evaluate(() => document.fonts.ready);
    const measure = async (x, y) => {
      await area.evaluate((el, [sx, sy]) => { el.scrollLeft = (el.scrollWidth - el.clientWidth) * sx; el.scrollTop = (el.scrollHeight - el.clientHeight) * sy; el.dispatchEvent(new Event('scroll')); }, [x, y]);
      const metrics = await page.evaluate(() => {
        const el = document.querySelector('textarea'), viewport = document.querySelector('.rp-highlight-viewport'), pre = document.querySelector('.rp-highlight'), gutter = document.querySelector('.rp-gutter');
        const style = getComputedStyle(el), mirror = document.createElement('pre');
        Object.assign(mirror.style, { position: 'fixed', left: `${el.getBoundingClientRect().left - el.scrollLeft}px`, top: `${el.getBoundingClientRect().top - el.scrollTop}px`, boxSizing: style.boxSizing, margin: '0', padding: style.padding, border: '0', font: style.font, letterSpacing: style.letterSpacing, wordSpacing: style.wordSpacing, tabSize: style.tabSize, whiteSpace: 'pre', width: 'max-content' });
        mirror.textContent = el.value + '\n'; document.body.append(mirror);
        const offset = Math.min(el.value.length - 1, Math.max(0, Math.floor(el.scrollTop / 20) * 280 + Math.floor(el.scrollLeft / 8)));
        function rectAt(node, at) {
          const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT); let text;
          while ((text = walker.nextNode())) { if (at < text.length) { const range = document.createRange(); range.setStart(text, at); range.setEnd(text, at + 1); return range.getBoundingClientRect(); } at -= text.length; }
        }
        const a = rectAt(pre, offset), b = rectAt(mirror, offset), vp = viewport.getBoundingClientRect(), ar = el.getBoundingClientRect();
        const result = { dx: a.left - b.left, dy: a.top - b.top, width: vp.width - el.clientWidth, height: vp.height - el.clientHeight, top: vp.top - ar.top, gutter: gutter.getBoundingClientRect().top - (ar.top - el.scrollTop), maxX: el.scrollWidth - el.clientWidth, maxY: el.scrollHeight - el.clientHeight };
        mirror.remove(); return result;
      });
      assert.ok(metrics.maxX > 0 && metrics.maxY > 0, JSON.stringify(metrics));
      for (const key of ['dx', 'dy', 'width', 'height', 'top', 'gutter']) assert.ok(Math.abs(metrics[key]) < 1.1, `${key}: ${JSON.stringify(metrics)}`);
    };
    for (const classic of [false, true]) {
      if (classic) await page.addStyleTag({ content: 'textarea::-webkit-scrollbar{width:18px;height:18px} textarea::-webkit-scrollbar-thumb{background:#777} textarea::-webkit-scrollbar-track{background:#333}' });
      for (const width of [700, 300]) {
        await page.locator('#root').evaluate((el, value) => { el.style.width = `${value}px`; }, width);
        await page.waitForTimeout(100);
        if (classic) assert.ok(await area.evaluate(el => el.offsetWidth - el.clientWidth >= 18 && el.offsetHeight - el.clientHeight >= 18), 'barras clásicas visibles');
        for (const fraction of [0, 0.5, 1]) await measure(fraction, fraction);
      }
    }
    await area.focus();
    const status = page.locator('.rp-editor-status');
    const select = async (start, end, direction) => area.evaluate((el, args) => { el.setSelectionRange(...args); el.dispatchEvent(new Event('select', { bubbles: true })); }, [start, end, direction]);
    const expectPosition = async (line, column) => {
      try { await page.waitForFunction(([l, c]) => document.querySelector('.rp-editor-status').textContent.includes(`Línea ${l}, columna ${c}`), [line, column], { timeout: 5000 }); }
      catch (error) {
        const actual = await area.evaluate(el => ({ start: el.selectionStart, end: el.selectionEnd, direction: el.selectionDirection, status: document.querySelector('.rp-editor-status').textContent }));
        throw new Error(`Posición esperada ${line}:${column}, actual ${JSON.stringify(actual)}`, { cause: error });
      }
    };
    await select(0, 5, 'forward'); await expectPosition(1, 6);
    await select(0, 5, 'backward'); await expectPosition(1, 1);
    const secondLine = await area.evaluate(el => el.value.indexOf('\n') + 1);
    await select(2, secondLine + 3, 'forward'); await expectPosition(2, 4);
    await select(2, secondLine + 3, 'backward'); await expectPosition(1, 3);
    await select(3, 3, 'none'); await expectPosition(1, 4);
    await page.keyboard.press('Shift+ArrowRight'); await expectPosition(1, 5);
    await page.keyboard.press('Shift+ArrowLeft'); await expectPosition(1, 4);
    await page.keyboard.press('Shift+ArrowLeft'); await expectPosition(1, 3);
    await page.keyboard.press('Tab'); await expectPosition(1, 5);
    await measure(1, 1);
    await measure(0, 0);
    const box = await area.boundingBox();
    await page.mouse.move(box.x + 15, box.y + 20);
    await page.mouse.down();
    await page.mouse.move(box.x + 55, box.y + 20, { steps: 5 });
    await page.mouse.up();
    const mouseSelection = await area.evaluate(el => ({ start: el.selectionStart, end: el.selectionEnd, direction: el.selectionDirection }));
    assert.ok(mouseSelection.end > mouseSelection.start, JSON.stringify(mouseSelection));
    assert.equal(mouseSelection.direction, 'forward');
    await expectPosition(1, mouseSelection.end + 1);
    await select(0, 5, 'forward'); await expectPosition(1, 6);
    await page.keyboard.insertText('let');
    await measure(1, 1);
    await page.keyboard.press('Control+s');
    await page.waitForFunction(() => window.previewWrites.length === 1, null, { timeout: 5000 }).catch(error => { throw new Error('Ctrl+S no produjo una escritura', { cause: error }); });
    const writes = await page.evaluate(() => window.previewWrites);
    assert.equal(writes[0].hash, 'original-hash');
    assert.ok(writes[0].content.startsWith('let'));
    const selector = page.getByLabel('Tema del código');
    for (const theme of ['light', 'contrast', 'dark']) {
      await selector.selectOption(theme);
      assert.equal(await page.locator('.rp-preview').getAttribute('data-theme'), theme);
      assert.equal(await page.evaluate(() => localStorage.getItem('phantom.code-preview.theme')), theme);
    }
    await selector.selectOption('light');
    await page.evaluate(() => window.mountPreview('diff'));
    await page.locator('.rp-diff-row').first().waitFor();
    assert.equal(await page.locator('.rp-preview').getAttribute('data-theme'), 'light');
    await page.evaluate(() => window.mountPreview());
    await area.waitFor();
    assert.equal(await page.locator('.rp-preview').getAttribute('data-theme'), 'light');
    assert.ok(await status.isVisible());
    await mkdir('/tmp/phantom-preview-evidence', { recursive: true });
    await page.screenshot({ path: '/tmp/phantom-preview-evidence/editor.png' });
  } finally { await browser.close(); }
});

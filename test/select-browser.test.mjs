import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { existsSync, readdirSync } from 'node:fs';
import { build } from 'esbuild';
import { chromium } from 'playwright';

let browser, bundle;
const artifacts = '.test-artifacts';

before(async () => {
  await mkdir(artifacts, { recursive: true });
  bundle = await build({ entryPoints: ['test/fixtures/select.jsx'], bundle: true, write: false, outdir: '.test-artifacts/select-bundle', format: 'iife', platform: 'browser', define: { 'process.env.NODE_ENV': '"test"' }, loader: { '.woff2': 'dataurl', '.woff': 'dataurl', '.png': 'dataurl', '.svg': 'dataurl' } });
  let executablePath = chromium.executablePath();
  if (!existsSync(executablePath) && existsSync('/ms-playwright')) {
    const installed = readdirSync('/ms-playwright').filter(name => name.startsWith('chromium-'));
    executablePath = installed.flatMap(name => ['chrome-linux', 'chrome-linux64'].map(dir => `/ms-playwright/${name}/${dir}/chrome`)).find(path => existsSync(path));
    assert.ok(executablePath, 'Chromium preinstalado en la imagen declarada');
  }
  browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox'] });
});

after(async () => { await browser?.close(); });

async function render(t, scenario) {
  const page = await browser.newPage({ viewport: { width: 800, height: 600 }, reducedMotion: 'reduce' });
  t.after(() => page.close());
  page.setDefaultTimeout(7000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => route.abort());
  await page.setContent('<!doctype html><html lang="es"><head><meta charset="utf-8"></head><body style="margin:0"><div id="fixture"></div></body></html>');
  await page.addStyleTag({ content: bundle.outputFiles.find(file => file.path.endsWith('.css')).text });
  await page.addScriptTag({ content: bundle.outputFiles.find(file => file.path.endsWith('.js')).text });
  await page.evaluate(scenario => window.mountSelect(scenario), scenario);
  await page.locator('.ds-select-trigger').waitFor();
  return { page, errors };
}

async function open(page) {
  await page.locator('.ds-select-trigger').click();
  await page.locator('.ds-select-menu').waitFor();
  return page.evaluate(() => {
    const menu = document.querySelector('.ds-select-menu'), trigger = document.querySelector('.ds-select-trigger');
    return {
      topLayer: menu.matches(':popover-open'), position: getComputedStyle(menu).position, placement: menu.dataset.placement,
      menu: menu.getBoundingClientRect().toJSON(), trigger: trigger.getBoundingClientRect().toJSON(),
      option: menu.querySelector('[role="option"]').getBoundingClientRect().toJSON(),
      viewport: { width: document.documentElement.clientWidth, height: document.documentElement.clientHeight },
    };
  });
}

const inside = (rect, viewport) => rect.left >= 0 && rect.top >= 0 && rect.right <= viewport.width && rect.bottom <= viewport.height;

test('dentro de un contenedor con overflow: hidden la última opción es visible y se elige con un clic real', async t => {
  const { page, errors } = await render(t, 'clip');
  const geometry = await open(page);
  assert.equal(geometry.topLayer, true, 'el menú está en la capa superior');
  assert.equal(geometry.position, 'fixed');
  assert.ok(geometry.menu.height > 60, `el menú es más alto que el contenedor: ${JSON.stringify(geometry.menu)}`);
  const last = page.getByRole('option', { name: 'Opción 6', exact: true });
  const hit = await last.evaluate(el => {
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const target = document.elementFromPoint(x, y);
    return { x, y, hit: target === el || el.contains(target) };
  });
  assert.equal(hit.hit, true, 'elementFromPoint devuelve la última opción');
  await page.mouse.click(hit.x, hit.y);
  await page.locator('.ds-select-menu').waitFor({ state: 'detached' });
  assert.deepEqual(await page.evaluate(() => window.fixture.changes), ['v6']);
  assert.match(await page.locator('.ds-select-trigger').innerText(), /Opción 6/);
  assert.deepEqual(errors, []);
});

test('pegado al borde inferior abre hacia arriba y no se sale de la ventana', async t => {
  const { page, errors } = await render(t, 'bottom');
  const geometry = await open(page);
  assert.equal(geometry.topLayer, true);
  assert.equal(geometry.placement, 'top');
  assert.ok(inside(geometry.menu, geometry.viewport), JSON.stringify(geometry));
  assert.ok(geometry.menu.bottom <= geometry.trigger.top, `el menú queda encima del disparador: ${JSON.stringify(geometry)}`);
  assert.ok(Math.abs(geometry.menu.left - geometry.trigger.left) < 1, JSON.stringify(geometry));
  await page.screenshot({ path: `${artifacts}/select-bottom.png` });
  assert.deepEqual(errors, []);
});

test('bajo transform: scale(.5) el menú conserva el tamaño de pantalla y queda pegado al disparador', async t => {
  const { page, errors } = await render(t, 'scaled');
  const geometry = await open(page);
  assert.equal(geometry.topLayer, true);
  assert.ok(Math.abs(geometry.trigger.height - 16) < 1, `el disparador sí se escala: ${JSON.stringify(geometry.trigger)}`);
  assert.ok(Math.abs(geometry.option.height - 32) < 1, `la opción no se escala: ${JSON.stringify(geometry.option)}`);
  assert.ok(Math.abs(geometry.menu.left - geometry.trigger.left) < 1, `alineado a la izquierda: ${JSON.stringify(geometry)}`);
  assert.ok(Math.abs(geometry.menu.top - (geometry.trigger.bottom + 4)) < 1, `pegado debajo: ${JSON.stringify(geometry)}`);
  assert.ok(geometry.menu.width >= geometry.trigger.width - 0.5, JSON.stringify(geometry));
  assert.ok(inside(geometry.menu, geometry.viewport), JSON.stringify(geometry));
  await page.screenshot({ path: `${artifacts}/select-scaled.png` });
  assert.deepEqual(errors, []);
});

test('Esc cierra y devuelve el foco; elegir llama a onChange con el valor', async t => {
  const { page, errors } = await render(t, 'plain');
  const trigger = page.locator('.ds-select-trigger');
  await trigger.focus();
  await page.keyboard.press('Enter');
  await page.locator('.ds-select-menu').waitFor();
  assert.equal(await trigger.getAttribute('aria-expanded'), 'true');
  await page.keyboard.press('Escape');
  await page.locator('.ds-select-menu').waitFor({ state: 'detached' });
  assert.equal(await trigger.evaluate(el => el === document.activeElement), true, 'el foco vuelve al disparador');
  assert.equal(await trigger.getAttribute('aria-expanded'), 'false');
  await open(page);
  await page.getByRole('option', { name: 'Opción 3', exact: true }).click();
  await page.locator('.ds-select-menu').waitFor({ state: 'detached' });
  assert.deepEqual(await page.evaluate(() => window.fixture.changes), ['v3']);
  assert.equal(await trigger.evaluate(el => el === document.activeElement), true);
  assert.deepEqual(errors, []);
});

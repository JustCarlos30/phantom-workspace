import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { existsSync, readdirSync } from 'node:fs';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { validateSessionDefaults } from '../host/store.mjs';

let browser, bundle;
const measurements = [];
const results = [];
const artifacts = '.test-artifacts';
const checkboxName = 'Usar estos permisos en nuevas conversaciones de este proyecto';
const barPermission = '.pc-selectors > .pc-permission';
// The card has one «Opus 5.5 · alto» selector (model and effort in one panel); the dock keeps model and effort apart.
const BAR = {
  card: { model: '.pc-selectors > .pc-me > .pc-me-trigger', models: '.pc-selectors > .pc-me > .pc-me-panel', list: '.pc-me-models' },
  dock: { model: '.pc-selectors > .pc-model-picker > .pc-model', models: '.pc-selectors > .pc-model-picker > .pc-models', list: '.pc-models-list', reasoning: '.pc-selectors > .pc-effort > .pc-reasoning', effortMenu: '.pc-selectors > .pc-effort > .pc-effort-menu' },
};
const BAR_TARGETS = '.pc-selectors > .pc-session-settings > summary, .pc-selectors > .pc-permission, .pc-selectors > .pc-me > button, .pc-selectors > .pc-model-picker > button, .pc-selectors > .pc-effort > button, .pc-controls > .pc-context-wrap > button, .pc-composer-send button';

before(async () => {
  await mkdir(artifacts, { recursive: true });
  bundle = await build({ entryPoints: ['test/fixtures/composer-ux.jsx'], bundle: true, write: false, outdir: '.test-artifacts/composer-bundle', format: 'iife', platform: 'browser', define: { 'process.env.NODE_ENV': '"test"' }, loader: { '.woff2': 'dataurl', '.woff': 'dataurl', '.png': 'dataurl', '.svg': 'dataurl' } });
  let executablePath = chromium.executablePath();
  if (!existsSync(executablePath) && existsSync('/ms-playwright')) {
    const installed = readdirSync('/ms-playwright').filter(name => name.startsWith('chromium-'));
    executablePath = installed.flatMap(name => ['chrome-linux', 'chrome-linux64'].map(dir => `/ms-playwright/${name}/${dir}/chrome`)).find(path => existsSync(path));
    assert.ok(executablePath, 'Chromium preinstalado en la imagen declarada');
  }
  browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
});

after(async () => {
  await browser?.close();
  await mkdir(artifacts, { recursive: true });
  await writeFile(`${artifacts}/composer-geometry.json`, JSON.stringify(measurements, null, 2));
  const rows = measurements.map(m => `| ${m.surface} | ${m.width} | ${m.state} | ${m.controls.length} | ${m.overflow.toFixed(2)} | ${m.overlaps.length} | ${m.occluded.length} |`);
  await writeFile(`${artifacts}/composer-ux-verification.md`, [
    '# Verificación renderizada del compositor', '',
    `Generado por \`node --test test/composer-ux.test.mjs\` el ${new Date().toISOString()}.`,
    'React productivo: ChatCard y PhantomChat completos, con sus estilos reales. Chromium headless, bundle local esbuild y page.setContent; sin servidor HTTP ni agentes/PTY.',
    'Audio: MediaStream generado, sin micrófono físico ni altavoz; ASR sintético. Esto verifica la UI y el recorder, no reconocimiento nativo ni aprobación visual humana.', '',
    '## Aceptaciones observadas',
    ...(results.length ? results.map(result => `- ${result}`) : ['Ninguna aceptación completada. Este informe no acredita éxito.']), '',
    '## Mediciones DOM reales',
    'Overflow horizontal en px; solapes entre controles hermanos y oclusiones en el centro (hit-test). Un check fallido conserva sus mediciones, no acredita aceptación.',
    '| Superficie | Ancho | Estado | Controles | Overflow px | Solapes | Oclusiones |',
    '| --- | ---: | --- | ---: | ---: | ---: | ---: |', ...rows, '',
    'Rectángulos completos, límites y hit-tests: `.test-artifacts/composer-geometry.json`. Capturas PNG: `.test-artifacts/composer-*.png`.',
    'Build frontend y revisión del servicio compose Storybook: los informa el controlador por separado.', '',
  ].join('\n'));
});

async function render(options = {}) {
  const height = options.height || 900;
  const page = await browser.newPage({ viewport: { width: options.width || 480, height }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(7000);
  const errors = [], requests = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => { requests.push(route.request().url()); return route.abort(); });
  await page.exposeFunction('validateProjectUpdate', payload => {
    assert.equal(payload.id, 'storybook-project');
    assert.deepEqual(Object.keys(payload.patch), ['sessionDefaults']);
    if (payload.patch.sessionDefaults !== null) validateSessionDefaults(payload.patch.sessionDefaults);
    return true;
  });
  await page.setContent('<!doctype html><html lang="es"><head><meta charset="utf-8"></head><body class="app-shell"><div id="fixture"></div></body></html>');
  await page.addStyleTag({ content: bundle.outputFiles.find(file => file.path.endsWith('.css')).text });
  await page.addStyleTag({ content: `body.app-shell { margin: 0; min-width: 0; display: block; } #fixture { height: ${options.fixtureHeight || height - 50}px; position: relative; container-type: inline-size; } #fixture > .phantom-chat { position: relative; inset: auto; width: 100%; height: 100%; }` });
  await page.addScriptTag({ content: bundle.outputFiles.find(file => file.path.endsWith('.js')).text });
  await page.evaluate(options => window.mountComposer(options), options);
  await page.locator(options.surface === 'dock' ? BAR.dock.model : BAR.card.model).waitFor();
  page.checkFixture = async () => {
    assert.deepEqual(errors, []);
    assert.deepEqual(requests, [], 'Render estrictamente offline');
    assert.deepEqual(await page.evaluate(() => window.fixture.unknown), []);
  };
  return page;
}

async function close(page) { await page.evaluate(() => window.disposeComposer()); await page.checkFixture(); await page.close(); }
async function openContext(page) { await page.locator('.pc-session-chip').click(); await page.getByRole('checkbox', { name: checkboxName }).waitFor(); }
async function saved(page, text) { await page.locator('.pc-project-permissions [role=status]').filter({ hasText: text }).waitFor(); }

async function focusAt(page, selector, surface, width, step, visible = false) {
  const context = `${surface}/${width}px/${step}`;
  assert.equal(await page.locator(selector).count(), 1, `${context}: destino de foco único: ${selector}`);
  try {
    await page.waitForFunction(({ selector, visible }) => {
      const elements = document.querySelectorAll(selector);
      return elements.length === 1 && elements[0] === document.activeElement && (!visible || elements[0].matches(':focus-visible'));
    }, { selector, visible }, { timeout: 2000 });
  } catch (error) {
    const diagnostic = await page.evaluate(selector => {
      const describe = el => el && ({ tag: el.tagName, class: el.className, label: el.getAttribute('aria-label'), disabled: el.disabled, visible: el.checkVisibility(), focusVisible: el.matches(':focus-visible') });
      return { active: describe(document.activeElement), targets: [...document.querySelectorAll(selector)].map(describe), contextOpen: document.querySelector('.pc-session-settings')?.open };
    }, selector);
    assert.fail(`${context}: foco esperado en ${selector}; ${JSON.stringify(diagnostic)}; ${error.message}`);
  }
  assert.equal(await page.locator(selector).evaluate((el, visible) => el === document.activeElement && (!visible || el.matches(':focus-visible')), visible), true, `${context}: foco en ${selector}`);
}

async function geometry(page, surface, width, state, menu = null) {
  const data = await page.evaluate(({ surface, width, state, menu, targetsSelector }) => {
    const rect = el => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height, right: r.right, bottom: r.bottom }; };
    const visible = el => el.checkVisibility() && el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0;
    const field = document.querySelector('.pc-field'), bounds = rect(field);
    const targets = [...field.querySelectorAll(targetsSelector)].filter(visible);
    const controls = targets.map(el => ({ name: el.getAttribute('aria-label') || el.title || el.textContent, ...rect(el), disabled: el.disabled }));
    const overlaps = [];
    for (let i = 0; i < controls.length; i++) for (let j = i + 1; j < controls.length; j++) {
      const a = controls[i], b = controls[j];
      if (Math.min(a.right, b.right) - Math.max(a.x, b.x) > .5 && Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y) > .5) overlaps.push([a.name, b.name]);
    }
    const occluded = targets.filter(el => {
      const r = el.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return !el.contains(hit) && el !== hit;
    }).map(el => el.getAttribute('aria-label') || el.title);
    const outside = controls.filter(r => r.x < bounds.x - .5 || r.right > bounds.right + .5 || r.y < bounds.y - .5 || r.bottom > bounds.bottom + .5);
    const overflow = Math.max(0, field.scrollWidth - field.clientWidth, document.documentElement.scrollWidth - innerWidth);
    let popup = null;
    if (menu) {
      const el = document.querySelector(menu), r = rect(el);
      const points = [[r.x + 16, r.y + 16], [r.right - 16, r.y + 16], [r.x + 16, r.bottom - 16], [r.right - 16, r.bottom - 16]];
      popup = { rect: r, clipped: points.some(([x, y]) => !el.contains(document.elementFromPoint(x, y))), overflow: el.scrollWidth - el.clientWidth };
    }
    return { surface, width, state, bounds, controls, overlaps, occluded, outside, overflow, popup };
  }, { surface, width, state, menu, targetsSelector: BAR_TARGETS });
  measurements.push(data);
  await page.screenshot({ path: `${artifacts}/composer-${surface}-${width}-${state}.png` });
  // The card folds model and effort into one selector: one control fewer than the dock.
  assert.ok(data.controls.length >= (surface === 'card' ? 4 : 5), 'Controles productivos visibles');
  assert.equal(data.overflow, 0, JSON.stringify(data));
  assert.deepEqual(data.overlaps, [], JSON.stringify(data));
  // An open menu deliberately covers the controls behind it; test the menu hit targets instead.
  if (!menu) assert.deepEqual(data.occluded, [], JSON.stringify(data));
  assert.deepEqual(data.outside, [], JSON.stringify(data));
  if (menu) {
    assert.equal(data.popup.clipped, false, JSON.stringify(data));
    assert.ok(data.popup.overflow <= 1, JSON.stringify(data));
  }
  return data;
}

test('Permisos: guardar/quitar explícitos contra el validador productivo, sin cambiar sesiones existentes', async () => {
  assert.throws(() => validateSessionDefaults({ permissionMode: null }));
  for (const surface of ['card', 'dock']) {
    const page = await render({ surface, width: 480 });
    try {
      await openContext(page);
      const checkbox = page.getByRole('checkbox', { name: checkboxName });
      assert.equal(await checkbox.isChecked(), false);
      await checkbox.click();
      await saved(page, 'Guardado para nuevas conversaciones: Pregunta todo.');
      await page.locator('.pc-selectors > .pc-permission').click();
      await openContext(page);
      await page.getByRole('button', { name: 'Guardar permisos actuales: Autónomo' }).waitFor();
      let calls = await page.evaluate(() => window.fixture.calls.filter(call => call.method === 'workspace.update'));
      assert.equal(calls.length, 1, 'Cambiar permisos actuales no guarda defaults');
      await page.getByRole('button', { name: 'Guardar permisos actuales: Autónomo' }).click();
      await saved(page, 'Guardado para nuevas conversaciones: Autónomo.');
      await checkbox.click();
      await saved(page, 'Sin permisos recordados');
      calls = await page.evaluate(() => window.fixture.calls.filter(call => call.method === 'workspace.update'));
      assert.deepEqual(calls.map(call => call.payload.patch), [{ sessionDefaults: { permissionMode: 'ask' } }, { sessionDefaults: { permissionMode: 'auto' } }, { sessionDefaults: null }]);
      assert.equal(await checkbox.isChecked(), false);
      const configure = await page.evaluate(() => window.fixture.calls.filter(call => call.method === 'chat.configure'));
      assert.equal(configure.length, 1, 'Solo la acción explícita de permiso modifica la sesión');
      await page.screenshot({ path: `${artifacts}/composer-${surface}-permissions.png` });
      results.push(`${surface}: guardar ask, cambiar permiso actual sin guardar implícitamente, guardar auto y quitar con sessionDefaults:null; validador host real.`);
    } finally { await close(page); }
  }
});

test('Permisos: fallo visible, estado conservado y reintento desde checkbox real', async () => {
  for (const surface of ['card', 'dock']) {
    const page = await render({ surface, width: 320, failSaves: 1 });
    try {
      await openContext(page);
      const checkbox = page.getByRole('checkbox', { name: checkboxName });
      await checkbox.click();
      await page.getByRole('alert').filter({ hasText: 'Fallo sintético de guardado' }).waitFor();
      assert.equal(await checkbox.isChecked(), false);
      await page.screenshot({ path: `${artifacts}/composer-${surface}-permissions-error.png` });
      await checkbox.click();
      await saved(page, 'Guardado para nuevas conversaciones');
      assert.equal(await page.getByRole('alert').count(), 0);
      await page.evaluate(() => { window.fixture.failSaves = 1; });
      await checkbox.click();
      await page.getByRole('alert').waitFor();
      assert.equal(await checkbox.isChecked(), true, 'Fallo al quitar conserva guardado');
      await checkbox.click();
      await saved(page, 'Sin permisos recordados');
      results.push(`${surface}: fallo y reintento de guardado y borrado, error visible y estado anterior conservado.`);
    } finally { await close(page); }
  }
});

test('Geometría: 320/480/640/960, menús completos, controles clicables y foco por teclado', async () => {
  for (const surface of ['card', 'dock']) for (const width of [320, 480, 640, 960]) {
    const page = await render({ surface, width }), bar = BAR[surface];
    try {
      await geometry(page, surface, width, 'idle');
      await page.locator('textarea').focus();
      await page.keyboard.press('Tab');
      await focusAt(page, '.pc-session-chip', surface, width, 'Tab desde mensaje', true);
      assert.notEqual(await page.locator('.pc-session-chip').evaluate(el => getComputedStyle(el).outlineStyle), 'none', `${surface}/${width}px/Tab desde mensaje: contorno de foco`);
      await page.keyboard.press('Enter');
      await page.getByRole('checkbox', { name: checkboxName }).waitFor();
      await geometry(page, surface, width, 'context-menu', '.pc-session-pop');
      await page.locator('.pc-project-permissions input').focus();
      await page.keyboard.press('Space');
      await saved(page, 'Guardado para nuevas conversaciones');
      await focusAt(page, '.pc-project-permissions input', surface, width, 'retorno tras guardar con Space');
      await page.keyboard.press('Escape');
      await focusAt(page, '.pc-session-chip', surface, width, 'Escape desde contexto');
      await page.keyboard.press('Tab');
      await focusAt(page, barPermission, surface, width, 'Tab desde contexto a permisos');
      await page.keyboard.press('Tab');
      await focusAt(page, bar.model, surface, width, 'Tab desde permisos a modelo');
      await page.keyboard.press('Enter');
      await page.getByRole('textbox', { name: 'Buscar modelo' }).waitFor();
      await focusAt(page, `${bar.models} input`, surface, width, 'Enter abre búsqueda de modelo');
      await geometry(page, surface, width, 'model-menu', bar.models);
      await page.keyboard.press('Escape');
      await focusAt(page, bar.model, surface, width, 'Escape desde modelo');
      await page.keyboard.press('Enter');
      await page.getByRole('textbox', { name: 'Buscar modelo' }).waitFor();
      await focusAt(page, `${bar.models} input`, surface, width, 'reabrir búsqueda de modelo');
      await page.locator(bar.models).getByRole('option').last().click();
      await focusAt(page, bar.model, surface, width, 'elegir modelo');
      if (surface === 'card') {
        // Effort lives in the same panel as the model: «Opus 5.5 · alto» is one control.
        await page.locator(bar.model).click();
        await page.getByRole('radiogroup', { name: 'Esfuerzo de razonamiento' }).waitFor();
        await geometry(page, surface, width, 'effort-menu', bar.models);
        const before = await page.evaluate(() => window.fixture.calls.filter(call => call.method === 'chat.configure' && 'reasoning' in call.payload).length);
        await page.locator(`${bar.models} .pc-me-effort [role=radio][aria-checked=false]`).first().click();
        await page.waitForFunction(count => window.fixture.calls.filter(call => call.method === 'chat.configure' && 'reasoning' in call.payload).length === count + 1, before);
        await page.keyboard.press('Escape');
        await focusAt(page, bar.model, surface, width, 'Escape cierra el selector único');
      } else {
        await page.locator(bar.reasoning).click();
        await focusAt(page, bar.effortMenu, surface, width, 'abrir effort');
        await geometry(page, surface, width, 'effort-menu', bar.effortMenu);
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('Enter');
        await focusAt(page, bar.reasoning, surface, width, 'Enter elige effort');
      }
      await page.locator('textarea').fill('Mensaje sintético');
      await page.locator('.pc-send').click({ trial: true });
      await page.locator('.phantom-chat-mic').click({ trial: true });
      results.push(`${surface}/${width}px: geometría, hit-test, menús de contexto/modelo/effort, Tab, Enter, Space, Escape y foco de retorno.`);
    } finally { await close(page); }
  }
});

test('Barra en una sola fila de 28 px: selectores, medidor y acciones comparten línea a todos los anchos', async () => {
  for (const surface of ['card', 'dock']) for (const width of [320, 480, 640, 960]) {
    const page = await render({ surface, width });
    try {
      const data = await geometry(page, surface, width, 'one-row');
      const { centers, heights, meter } = await page.evaluate(targets => {
        const visible = el => el.checkVisibility() && el.getBoundingClientRect().width > 0;
        const items = [...document.querySelectorAll(targets)].filter(visible);
        const meter = document.querySelector('.pc-controls > .pc-context-wrap > button.pc-context');
        return { centers: items.map(el => { const r = el.getBoundingClientRect(); return r.y + r.height / 2; }), heights: items.map(el => Math.round(el.getBoundingClientRect().height)), meter: meter ? visible(meter) : null };
      }, BAR_TARGETS);
      assert.ok(centers.length >= (surface === 'card' ? 4 : 5),`${surface}/${width}px: controles visibles`);
      assert.ok(Math.max(...centers) - Math.min(...centers) < 4, `${surface}/${width}px: una sola fila ${JSON.stringify(centers)}`);
      assert.ok(heights.every(height => height === 28), `${surface}/${width}px: controles de 28 px ${JSON.stringify(heights)}`);
      assert.equal(await page.locator('.pc-controls').count(), 1, `${surface}/${width}px: una sola fila de controles`);
      // Under 520 px of card the meter steps out; from there it shows a 28 × 3 px bar and «75 %», neutral.
      if (width >= 640) {
        assert.equal(meter, true, `${surface}/${width}px: medidor visible`);
        assert.match(await page.locator('button.pc-context').textContent(), /^75 %$/);
        assert.deepEqual(await page.locator('.pc-context-bar').evaluate(el => [el.getBoundingClientRect().width, el.getBoundingClientRect().height]), [28, 3]);
      } else assert.equal(meter, false, `${surface}/${width}px: medidor oculto`);
      assert.deepEqual(data.overlaps, []);
      assert.deepEqual(data.outside, []);
      assert.equal(data.overflow, 0);
    } finally { await close(page); }
  }
});

const popState = page => page.evaluate(() => {
  const pop = document.querySelector('.pc-session-pop'), r = pop.getBoundingClientRect();
  const points = [[r.x + 8, r.y + 8], [r.right - 8, r.y + 8], [r.x + 8, r.bottom - 8], [r.right - 8, r.bottom - 8]];
  return { portal: pop.parentElement === document.body, position: getComputedStyle(pop).position, opaque: getComputedStyle(pop).backgroundImage !== 'none', scroll: pop.scrollHeight - pop.clientHeight, rect: { x: r.x, y: r.y, right: r.right, bottom: r.bottom }, vw: innerWidth, vh: innerHeight, clipped: points.some(([x, y]) => !pop.contains(document.elementFromPoint(x, y))), expanded: document.querySelector('.pc-session-chip').parentElement.open };
});

test('Popover de sesión: portaleado, completo y sin scroll con viewport de 720px', async () => {
  for (const surface of ['card', 'dock']) {
    const page = await render({ surface, width: 480, height: 720 });
    try {
      await openContext(page);
      const s = await popState(page);
      assert.equal(s.portal, true, `${surface}: portal a body`);
      assert.equal(s.position, 'fixed');
      assert.equal(s.opaque, true, `${surface}: fondo opaco; el hilo no se transparenta ${JSON.stringify(s)}`);
      await page.screenshot({ path: `${artifacts}/composer-${surface}-480-session-pop.png` });
      assert.ok(s.scroll <= 1, `${surface}: sin scroll interno ${JSON.stringify(s)}`);
      assert.ok(s.rect.x >= 0 && s.rect.y >= 0 && s.rect.right <= s.vw && s.rect.bottom <= s.vh, `${surface}: dentro del viewport ${JSON.stringify(s)}`);
      assert.equal(s.clipped, false, `${surface}: sin recorte ${JSON.stringify(s)}`);
      await page.locator('.pc-session-pop .pc-session-label').first().click();
      assert.equal((await popState(page)).expanded, true, 'clic dentro no cierra');
      await page.mouse.click(2, 2);
      assert.equal(await page.locator('.pc-session-pop').count(), 0, 'clic fuera cierra');
      results.push(`${surface}/720px alto: popover portaleado fixed, sin scroll interno, dentro del viewport y sin recorte.`);
    } finally { await close(page); }
  }
});

test('Popover de sesión: sin espacio arriba abre abajo o se ajusta, completo en viewport', async () => {
  for (const surface of ['card', 'dock']) {
    const page = await render({ surface, width: 480, height: 720 });
    try {
      // Moves the composer to the top so there is no room above the chip.
      await page.addStyleTag({ content: '#fixture > * { position: fixed !important; top: 0 !important; left: 0; right: 0; bottom: auto !important; height: 300px !important; }' });
      await openContext(page);
      const chip = await page.locator('.pc-session-chip').boundingBox();
      const s = await popState(page);
      assert.ok(s.rect.x >= 0 && s.rect.y >= 0 && s.rect.right <= s.vw && s.rect.bottom <= s.vh, `${surface}: dentro del viewport ${JSON.stringify(s)}`);
      assert.ok(s.rect.y >= chip.y + chip.height - 1 || s.rect.bottom <= chip.y + 1, `${surface}: no tapa el chip`);
      assert.equal(s.clipped, false, `${surface}: sin recorte ${JSON.stringify(s)}`);
      results.push(`${surface}: sin espacio arriba, el popover se recoloca y queda completo en el viewport.`);
    } finally { await close(page); }
  }
});

test('Popover de sesión: rueda dentro no cierra, rueda fuera (conversación) sí', async () => {
  const page = await render({ surface: 'card', width: 480, height: 720 });
  try {
    await openContext(page);
    const box = await page.locator('.pc-session-pop').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, 120);
    assert.equal((await popState(page)).expanded, true, 'rueda dentro no cierra');
    await page.mouse.move(2, 2);
    await page.mouse.wheel(0, 120);
    await page.waitForFunction(() => !document.querySelector('.pc-session-pop'));
    assert.equal(await page.locator('.pc-session-chip').evaluate(el => el.parentElement.open), false, 'rueda fuera cierra');
    results.push('card/720px alto: la rueda dentro del popover no lo cierra y fuera sí.');
  } finally { await close(page); }
});

test('Modelo: catálogo largo sin solapamiento con el control a 320/480/900', async () => {
  for (const surface of ['card', 'dock']) for (const width of [320, 480, 900]) {
    const page = await render({ surface, width, catalog: 120 }), bar = BAR[surface], barModel = bar.model, barModels = bar.models;
    try {
      await page.locator(barModel).click();
      await page.getByRole('textbox', { name: 'Buscar modelo' }).waitFor();
      await page.locator(`${barModels} ${bar.list} button`).nth(5).waitFor();
      const data = await page.evaluate(({ barModel, barModels, listSelector }) => {
        const r = el => el.getBoundingClientRect(), button = r(document.querySelector(barModel)), menu = document.querySelector(barModels), box = r(menu), input = r(menu.querySelector('input')), list = menu.querySelector(listSelector), listBox = r(list);
        const overlapY = Math.min(box.bottom, button.bottom) - Math.max(box.y, button.y), overlapX = Math.min(box.right, button.right) - Math.max(box.x, button.x);
        return { overlap: overlapX > .5 && overlapY > .5, inputHeight: input.height, inputInside: input.y >= box.y - .5 && input.bottom <= listBox.y + .5, scrolls: list.scrollHeight > list.clientHeight, listHeight: listBox.height, left: box.x, right: box.right, viewport: innerWidth };
      }, { barModel, barModels, listSelector: bar.list });
      assert.equal(data.overlap, false, JSON.stringify(data));
      assert.ok(data.inputHeight >= 34, JSON.stringify(data));
      assert.equal(data.inputInside, true, JSON.stringify(data));
      assert.equal(data.scrolls, true, JSON.stringify(data));
      assert.ok(data.listHeight > 60 && data.left >= -.5 && data.right <= data.viewport + .5, JSON.stringify(data));
      await page.getByRole('textbox', { name: 'Buscar modelo' }).fill('proveedor-sintetico/modelo-117-con-sufijo-largo');
      await page.locator(`${barModels} [role=option]`).filter({ hasText: 'modelo-117' }).first().waitFor();
      await page.waitForFunction(sel => document.querySelectorAll(`${sel} [role=option]`).length === 1, barModels);
      await page.screenshot({ path: `${artifacts}/composer-${surface}-${width}-model-long.png` });
      await page.locator(`${barModels} [role=option]`).first().click();
      assert.equal(await page.locator(barModels).count(), 0);
      assert.match(await page.locator(barModel).getAttribute('aria-label'), /modelo-117/);
      results.push(`${surface}/${width}px: catálogo de 120 modelos, input intacto, lista con scroll, sin solape con el botón y selección aplicada.`);
    } finally { await close(page); }
  }
});

test('Voz: recorder real con audio sintético, grabación/transcripción/revisión estables a todos los anchos', async () => {
  for (const surface of ['card', 'dock']) for (const width of [320, 480, 640, 960]) {
    const page = await render({ surface, width, running: true });
    try {
      const initial = await geometry(page, surface, width, 'voice-idle');
      await page.getByRole('button', { name: /^Dictar/ }).click();
      await page.locator('.pc-input > .voice-level[data-state=recording]').waitFor();
      const recording = await geometry(page, surface, width, 'recording');
      assert.deepEqual(await page.locator('.pc-input > .voice-level').evaluate(el => [el.getBoundingClientRect().width, el.getBoundingClientRect().height]), [28, 3], 'El campo enseña el nivel en una barra de 28 × 3 px');
      assert.equal(await page.locator('.pc-controls').count(), 1, 'Dictar no abre otra fila');
      await page.getByRole('button', { name: 'Descartar dictado' }).click({ trial: true });
      await page.getByRole('button', { name: 'Terminar dictado y enviar', exact: true }).click();
      await page.locator('.pc-input > .voice-level[data-state=transcribing]').waitFor();
      const transcribing = await geometry(page, surface, width, 'transcribing');
      await page.waitForFunction(() => typeof window.fixture.finish === 'function');
      await page.evaluate(() => window.fixture.finish());
      await page.waitForFunction(() => window.fixture.calls.some(call => call.method === 'chat.send'));
      const review = await geometry(page, surface, width, 'review');
      for (const sample of [recording, transcribing, review]) {
        assert.ok(Math.abs(sample.bounds.height - initial.bounds.height) <= 1, 'La isla conserva altura durante voz');
        assert.ok(Math.abs(sample.bounds.y - initial.bounds.y) <= 1, 'La isla no salta');
        assert.deepEqual(sample.controls.slice(0, 3).map(({ x, y, width, height }) => ({ x, y, width, height })), initial.controls.slice(0, 3).map(({ x, y, width, height }) => ({ x, y, width, height })), 'Selectores estables');
      }
      assert.equal(await page.locator('textarea').getAttribute('readonly'), null);
      assert.equal(await page.evaluate(() => window.fixture.calls.filter(call => call.method === 'chat.send').length), 1, 'El mismo botón de enviar termina el dictado y envía directamente');
      results.push(`${surface}/${width}px: grabando → transcribiendo → revisión, sin salto de isla/selectores, con respuesta concurrente y botones de detener/enviar; audio/ASR sintéticos.`);
    } finally { await close(page); }
  }
});

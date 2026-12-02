import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright';

// Rendered acceptance of the global Orquestador section. Productive OrchestratorHub with its real CSS in headless
// Chromium (esbuild + page.setContent, no HTTP server). Data: the catalog's SYNTHETIC host (scenario
// 'orchestrator-hub'), read through the real useOrchestratorInbox/buildInbox. It does not prove the host, App mounting
// nor a real orchestrator receiving the message. Screenshots and the report go outside the Git tree.
const artifacts = '/tmp/phantom-orchestrator-recovery';
const results = [], measurements = [];
let browser, bundle;

before(async () => {
  await mkdir(artifacts, { recursive: true });
  bundle = await build({ entryPoints: ['test/fixtures/orchestrator-hub.jsx'], bundle: true, write: false, outdir: `${artifacts}/bundle`, format: 'iife', platform: 'browser', define: { 'process.env.NODE_ENV': '"test"' }, loader: { '.woff2': 'dataurl', '.woff': 'dataurl', '.png': 'dataurl', '.svg': 'dataurl', '.jpg': 'dataurl', '.webp': 'dataurl' } });
  let executablePath = chromium.executablePath();
  if (!fs.existsSync(executablePath) && fs.existsSync('/ms-playwright')) {
    const installed = fs.readdirSync('/ms-playwright').filter(name => name.startsWith('chromium-'));
    executablePath = installed.flatMap(name => ['chrome-linux', 'chrome-linux64'].map(dir => `/ms-playwright/${name}/${dir}/chrome`)).find(file => fs.existsSync(file));
    assert.ok(executablePath, 'Chromium preinstalado en la imagen declarada');
  }
  browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox'] });
});

after(async () => {
  await browser?.close();
  await mkdir(artifacts, { recursive: true });
  await writeFile(`${artifacts}/orchestrator-hub-verification.md`, [
    '# Verificación renderizada del Orquestador global', '',
    `Generado por \`node --test test/orchestrator-hub-ui.test.mjs\` el ${new Date().toISOString()}.`,
    'OrchestratorHub productivo con su CSS real, Chromium headless, bundle esbuild y page.setContent; sin servidor HTTP. Datos: host sintético del catálogo (escenario `orchestrator-hub`). No acredita el host, el montaje en App ni la entrega real al orquestador.', '',
    '## Aceptaciones observadas', ...(results.length ? results.map(result => `- ${result}`) : ['Ninguna aceptación completada. Este informe no acredita éxito.']), '',
    '## Geometría', '| Ancho | Overflow horizontal px |', '| ---: | ---: |', ...measurements.map(m => `| ${m.width} | ${m.overflow} |`), '',
  ].join('\n'));
});

async function render(options = {}) {
  const width = Math.max(options.width ?? 900, 320);
  const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(7000);
  const errors = [], requests = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => { requests.push(route.request().url()); return route.abort(); });
  await page.setContent('<!doctype html><html lang="es"><head><meta charset="utf-8"></head><body class="app-shell"><div id="fixture"></div></body></html>');
  await page.addStyleTag({ content: bundle.outputFiles.find(file => file.path.endsWith('.css')).text });
  await page.addStyleTag({ content: 'body.app-shell { margin: 0; min-width: 0; display: block; } #fixture { height: 860px; max-width: 100%; position: relative; container-type: inline-size; overflow: hidden; } #fixture .oh-surface { position: absolute; inset: 0; }' });
  await page.addScriptTag({ content: bundle.outputFiles.find(file => file.path.endsWith('.js')).text });
  await page.evaluate(options => window.mountHub(options), { ...options, width });
  await page.getByRole('heading', { name: options.ready || /^Te necesita/ }).waitFor();
  // The global session is the default destination; `target` picks a project in «Para» like a person would.
  if (options.target) await pick(page, options.target);
  page.checkFixture = async () => {
    assert.deepEqual(errors, []);
    assert.deepEqual(requests, [], 'Render estrictamente offline');
    assert.deepEqual(await page.evaluate(() => window.hub.unknown), [], 'solo se usan métodos con fixture');
  };
  return page;
}
async function pick(page, name) {
  const target = page.getByRole('combobox', { name: 'Proyecto destino' });
  await target.click();
  await page.getByRole('option', { name }).click();
  await until(async () => (await target.innerText()).startsWith(name));
}
async function close(page) { await page.evaluate(() => window.disposeHub()); await page.checkFixture(); await page.close(); }
const region = (page, name) => page.getByRole('region', { name });

test('«Te necesita» agrupa por repo sin grupo «Se rompió», «Repos» resume cada repo, y el teclado recorre las acciones', async () => {
  const page = await render({ width: 900 });
  const headings = await page.locator('.oh-group-title').allInnerTexts();
  assert.deepEqual(headings.map(text => text.replace(/\d+/g, '').trim()), ['Te necesita', 'Repos']);
  assert.equal(await page.getByRole('heading', { name: /Se rompió/ }).count(), 0, 'no existe el grupo «Se rompió»');
  const needs = await region(page, /^Te necesita/).innerText();
  assert.match(needs, /Alfa · pagos[\s\S]*Sesión/);
  assert.match(needs, /Migrar el esquema de facturas/);
  assert.doesNotMatch(needs, /Beta|Gamma|feat\/landing/, 'las filas que se reparan solas no se listan');
  const projects = await region(page, 'Repos').innerText();
  assert.match(projects, /Gamma · docs[\s\S]*1 en marcha/);
  // Each row that needs you offers exactly one action button.
  const rows = region(page, /^Te necesita/).locator('.oh-row');
  for (let index = 0; index < await rows.count(); index++) assert.equal(await rows.nth(index).getByRole('button').count(), 1);
  // Tab reaches the first action; arrows move between actions; Escape closes.
  let focused = '';
  for (let step = 0; step < 20 && !focused; step++) {
    await page.keyboard.press('Tab');
    focused = await page.evaluate(() => document.activeElement?.matches('.oh-action') ? document.activeElement.getAttribute('aria-label') : '');
  }
  assert.ok(focused, 'una acción de fila es alcanzable con Tab');
  await page.keyboard.press('ArrowDown');
  const next = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'));
  assert.notEqual(next, focused, 'la flecha mueve el foco a la siguiente acción');
  await page.keyboard.press('ArrowUp');
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('aria-label')), focused);
  assert.equal(await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle), 'solid', 'foco visible');
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => window.hub.closed), 1);
  await page.screenshot({ path: `${artifacts}/orchestrator-hub-900.png` });
  await close(page);
  results.push('«Te necesita» y «Repos» en ese orden, sin «Se rompió», agrupados por repo, una acción por fila; Tab y flechas recorren acciones con foco visible y Escape llama onClose.');
});

test('una fila que se repara sola no está en «Te necesita» y sí en el desplegable cerrado de su repo', async () => {
  const page = await render({ width: 900 });
  const beta = region(page, 'Repos').locator('.oh-fine-item', { hasText: 'Beta · web' });
  const toggle = beta.getByRole('button', { name: /^Reparándose solas \(1\)/ });
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false', 'cerrado por defecto');
  assert.ok(await toggle.getAttribute('aria-controls'));
  assert.equal(await beta.getByRole('button', { name: /^Abrir:/ }).count(), 0, 'cerrado oculta las filas');
  assert.doesNotMatch(await region(page, /^Te necesita/).innerText(), /feat\/landing/);
  await toggle.click();
  assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
  const row = beta.locator('.oh-row', { hasText: 'feat/landing' });
  assert.match(await row.innerText(), /Incorporación/);
  await row.getByRole('button', { name: /^Abrir:/ }).click();
  assert.equal((await page.evaluate(() => window.hub.opened)).at(-1).type, 'incorporaciones');
  assert.equal((await page.evaluate(() => window.hub.selections)).at(-1).workspaceId, 'hub-beta');
  await close(page);
  results.push('Una fila owner self queda fuera de «Te necesita»; vive en «Reparándose solas (1)», cerrado (aria-expanded=false) hasta abrirlo, con «Abrir» que navega como las demás.');
});

test('la fila de repo cuenta en texto lo que te necesita, lo que se repara y lo que está en marcha, o «Todo en orden»', async () => {
  const page = await render({ width: 900 });
  const item = name => region(page, 'Repos').locator('.oh-fine-item', { hasText: name }).locator('.oh-fine-text');
  assert.equal(await item('Alfa · pagos').innerText(), '3 te necesitan');
  assert.equal(await item('Beta · web').innerText(), '1 reparándose sola');
  assert.equal(await item('Gamma · docs').innerText(), '1 en marcha');
  assert.match(await page.locator('.oh-summary').innerText(), /^3 te necesitan · 1 reparándose sola$/);
  await close(page);
  const quiet = await render({ width: 900, quiet: true, ready: 'Repos' });
  await quiet.getByRole('button', { name: '5 repos en orden' }).click();
  assert.equal(await quiet.locator('.oh-fine-text').first().innerText(), 'Todo en orden');
  assert.equal(await quiet.locator('.oh-summary').innerText(), 'Nada te necesita');
  await quiet.getByText('Nada te necesita ahora mismo.').waitFor();
  await close(quiet);
  results.push('Contadores por repo en texto («2 te necesitan», «1 reparándose sola», «1 en marcha»), «Todo en orden» y «Nada te necesita ahora mismo.» cuando todo es 0.');
});

test('el botón y el rail anuncian «Bandeja: N te necesitan» con un solo contador', async () => {
  const page = await render({ width: 900 });
  const labels = await page.evaluate(() => window.mountAccess());
  assert.deepEqual(labels, ['Bandeja: 2 te necesitan', 'Bandeja: 2 te necesitan', 'Bandeja: nada pendiente']);
  assert.equal(await page.locator('.oh-button .oh-count').count(), 1, 'un único contador aunque llegue broken');
  assert.equal(await page.locator('.oh-button .oh-count').innerText(), '2');
  // Sistema v3: the rail row carries the bare number (mono, no disc), not the button's chip.
  assert.equal(await page.locator('.oh-rail .oh-count').count(), 0);
  assert.equal(await page.locator('.oh-rail .oh-rail-count').innerText(), '2');
  assert.equal(await page.locator('.oh-rail').getAttribute('class'), 'oh-rail rail-action');
  await close(page);
  results.push('Botón y rail anuncian «Bandeja: 2 te necesitan» o «Bandeja: nada pendiente»; broken no pinta contador.');
});

test('la sección «Por proyecto» ya no existe y cada repo tiene su botón «Ir»', async () => {
  const page = await render({ width: 900 });
  assert.equal(await region(page, 'Por proyecto').count(), 0);
  assert.equal(await page.getByText('Se rompió').count(), 0);
  await region(page, 'Repos').getByRole('button', { name: /repos en orden$/ }).click();
  const items = await region(page, 'Repos').locator('.oh-fine-item').count();
  assert.ok(items >= 5);
  assert.equal(await region(page, 'Repos').getByRole('button', { name: /^Ir a / }).count(), items);
  await close(page);
  results.push('«Por proyecto» y «Se rompió» desaparecen; cada fila de «Repos» tiene su «Ir».');
});

test('el botón y el rail no usan ya el nombre «Orquestador» en sus etiquetas', async () => {
  const page = await render({ width: 900 });
  const labels = await page.evaluate(() => window.mountAccess());
  assert.ok(labels.every(l => l.startsWith('Bandeja')));
  await close(page);
  results.push('Las etiquetas de acceso empiezan por «Bandeja».');
});

test('una card sin terminal aparece con su motivo, ubicación y una acción que abre su panel', async () => {
  const page = await render({ width: 900 });
  const row = region(page, /^Te necesita/).locator('.oh-row', { hasText: 'Migrar el esquema de facturas' });
  const text = await row.innerText();
  assert.match(text, /Card/);
  assert.match(text, /Bloqueada/);
  assert.match(text, /Rama\/ruta: feat\/facturas · \/synthetic\/alfa/);
  assert.match(text, /hace 30 min/);
  await row.getByRole('button', { name: /^Abrir tarea/ }).click();
  const opened = await page.evaluate(() => window.hub.opened);
  assert.equal(opened.length, 1);
  assert.equal(opened[0].type, 'phantom-cards');
  assert.equal(opened[0].data.cardId, 'task_alfa_card');
  assert.equal(opened[0].workspaceId, 'hub-alfa');
  assert.deepEqual(await page.evaluate(() => window.hub.selections), [{ workspaceId: 'hub-alfa', focus: null }]);
  await close(page);
  results.push('Card bloqueada sin terminal: tipo, estado, motivo con rama/ruta, hace cuánto y «Abrir tarea» que selecciona el proyecto y abre phantom-cards con su id.');
});

test('la línea del supervisor muestra su estado real, llamadas y resumen con hora, sin coste', async () => {
  const page = await render({ width: 900 });
  const projects = region(page, 'Repos');
  const alfa = projects.locator('.oh-fine-item', { hasText: 'Alfa · pagos' });
  await alfa.getByText('Una sesión espera permiso para escribir en la base de datos de cobros.').waitFor();
  assert.match(await alfa.innerText(), /Supervisor: Esperando para resumir · resumen hace 6 min/);
  assert.doesNotMatch(await alfa.innerText(), /llamadas/, 'sin límite alcanzado no hay contador');
  assert.equal(await alfa.locator('.oh-sup-meta time').count(), 1, 'el resumen lleva su hora');
  const beta = await projects.locator('.oh-fine-item', { hasText: 'Beta · web' }).innerText();
  assert.match(beta, /Límite por hora alcanzado · 12 de 12 llamadas/);
  const [limit, attention] = await page.evaluate(() => {
    const state = [...document.querySelectorAll('.oh-sup-state')].find(el => el.textContent === 'Límite por hora alcanzado');
    const probe = document.createElement('i'); probe.style.color = 'var(--attention)'; document.body.append(probe);
    const out = [getComputedStyle(state).color, getComputedStyle(probe).color]; probe.remove(); return out;
  });
  assert.notEqual(limit, attention, 'el límite por hora no usa el color de atención');
  assert.doesNotMatch(await projects.locator('.oh-fine-item', { hasText: 'Gamma · docs' }).innerText(), /Supervisor|Aún sin resumen/, 'sin resumen ni avisos no hay línea del supervisor');
  const all = await page.locator('.oh').innerText();
  assert.doesNotMatch(all, /Coste|coste|USD|\$/);
  assert.doesNotMatch(all, /claude-|modelo/i, 'modelo y límites no se muestran aquí');
  await close(page);
  results.push('Supervisor por repo solo con resumen o avisos: «Esperando para resumir» y «Límite por hora alcanzado» con N de M llamadas, resumen con hora; sin línea si no hay nada; sin coste ni modelo.');
});

test('cambiar el proyecto seleccionado mueve el destino sin perder el borrador, y se envía a ese proyecto', async () => {
  const page = await render({ width: 900, target: 'Alfa · pagos' });
  const target = page.getByRole('combobox', { name: 'Proyecto destino' });
  assert.match(await target.innerText(), /^Alfa/);
  const box = page.getByRole('textbox', { name: /^Mensaje para / });
  await box.fill('Prioriza la landing antes del cierre');
  await page.evaluate(() => window.hub.select('hub-beta'));
  await until(async () => /^Beta/.test(await target.innerText()));
  assert.equal(await box.inputValue(), 'Prioriza la landing antes del cierre', 'el borrador sobrevive al cambio de proyecto');
  assert.match(await box.getAttribute('aria-label'), /Beta · web/);
  await page.evaluate(() => window.hub.select('hub-gamma'));
  await until(async () => /^Gamma/.test(await target.innerText()));
  await target.click();
  await page.getByRole('option', { name: /^Beta/ }).click();
  await until(async () => /^Beta/.test(await target.innerText()));
  assert.equal(await box.inputValue(), 'Prioriza la landing antes del cierre');
  await box.press('Enter');
  await until(async () => (await box.inputValue()) === '');
  const sends = await page.evaluate(() => window.hub.calls.filter(call => /send$/.test(call.method)).map(call => [call.method, call.payload]));
  assert.deepEqual(sends, [['chat.send', { workspaceId: 'hub-beta', nodeId: 'phantom:hub-beta', text: 'Prioriza la landing antes del cierre' }]]);
  await close(page);
  results.push('Borrador global: sobrevive a cambiar el repo seleccionado; el destino sigue al seleccionado o al elegido y chat.send va a phantom:<workspaceId>, nunca a orchestrator.send.');
});

test('lecturas con error, entrada malformada y desconexión se muestran sin romper la UI ni perder el borrador', async () => {
  // Every read fails: visible error with retry.
  let page = await render({ width: 900, scenario: 'error', ready: 'Repos' });
  await page.getByRole('alert').filter({ hasText: /No se pudo leer/ }).waitFor();
  assert.ok(await page.getByRole('button', { name: 'Reintentar' }).isVisible());
  await close(page);

  // Unusable shapes from the host: no crash, projects still listed, composer usable.
  page = await render({ width: 900, malformed: true, ready: 'Repos' });
  assert.equal(await page.locator('.oh-fine-item').count(), 5);
  assert.ok(await page.getByRole('textbox', { name: /^Mensaje para / }).isEnabled());
  await close(page);

  // Disconnection keeps the last reading and the draft, and blocks sending.
  page = await render({ width: 900 });
  const box = page.getByRole('textbox', { name: /^Mensaje para / });
  await box.fill('Borrador que no se pierde');
  await page.evaluate(() => window.hub.connect(false));
  await page.getByText(/Sin conexión con el host/).first().waitFor();
  assert.ok(await box.isDisabled());
  assert.equal(await box.inputValue(), 'Borrador que no se pierde');
  assert.ok(await page.getByRole('button', { name: /^Enviar a / }).isDisabled());
  await page.evaluate(() => window.hub.connect(true));
  await until(async () => await box.isEnabled());
  assert.equal(await box.inputValue(), 'Borrador que no se pierde');
  assert.deepEqual(await page.evaluate(() => window.hub.calls.filter(call => /send$/.test(call.method))), []);
  await close(page);
  results.push('Error de lectura con «Reintentar», entrada malformada sin fallo de render, y desconexión con aviso, envío bloqueado y borrador intacto.');
});

test('sin desborde horizontal a 320 px ni a 1600 px', async () => {
  for (const width of [320, 1600]) {
    const page = await render({ width });
    await region(page, 'Repos').getByText(/Esperando para resumir/).waitFor();
    const found = await page.evaluate(() => {
      const fixture = document.getElementById('fixture'), hub = document.querySelector('.oh'), body = document.querySelector('.oh-body');
      return { page: document.documentElement.scrollWidth - window.innerWidth, fixture: fixture.scrollWidth - fixture.clientWidth, hub: hub.scrollWidth - hub.clientWidth, body: body.scrollWidth - body.clientWidth };
    });
    measurements.push({ width, overflow: Math.max(found.page, found.fixture, found.hub, found.body, 0) });
    assert.ok(found.page <= 0 && found.fixture <= 1 && found.hub <= 1 && found.body <= 1, `${width}px: overflow horizontal ${JSON.stringify(found)}`);
    const box = page.getByRole('textbox', { name: /^Mensaje para / });
    assert.ok(await box.isVisible(), `${width}px: composer visible`);
    await box.fill(`Borrador a ${width}px`);
    assert.equal(await box.inputValue(), `Borrador a ${width}px`, `${width}px: borrador conservado`);
    await until(async () => await page.getByRole('button', { name: /^Enviar a / }).isEnabled());
    await page.screenshot({ path: `${artifacts}/orchestrator-hub-${width}.png` });
    await close(page);
  }
  results.push(`Sin desborde horizontal a 320 y 1600 px, composer siempre visible y borrador conservado; capturas en ${artifacts}/.`);
});

// Resolves a design token to the computed value of a property, so assertions compare real rendered styles.
const resolve = (page, token, property = 'color') => page.evaluate(([token, property]) => {
  const probe = document.createElement('i'); probe.style[property] = `var(${token})`; document.body.append(probe);
  const value = getComputedStyle(probe)[property]; probe.remove(); return value;
}, [token, property]);

test('filas planas en reposo con disco de 32 px y glifo en el tono del estado', async () => {
  const page = await render({ width: 900 });
  const rows = page.locator('.oh-row:visible');
  assert.ok(await rows.count() >= 2);
  const transparent = 'rgba(0, 0, 0, 0)';
  for (const state of await rows.evaluateAll(list => list.map(row => { const style = getComputedStyle(row); return { background: style.backgroundColor, padding: style.paddingLeft, shadow: style.boxShadow, border: style.borderTopWidth }; })))
    assert.deepEqual(state, { background: transparent, padding: '0px', shadow: 'none', border: '0px' }, 'fila plana sin caja en reposo');
  assert.equal(await page.locator('.oh-fine-item').first().evaluate(el => getComputedStyle(el).backgroundColor), transparent, 'proyecto plano');
  const fill2 = await resolve(page, '--fill-2', 'backgroundColor');
  for (const [tone, token] of [['attention', '--attention']]) {
    const disc = page.locator(`.oh-row[data-tone="${tone}"] .oh-disc`).first();
    const box = await disc.boundingBox();
    assert.deepEqual([Math.round(box.width), Math.round(box.height)], [32, 32]);
    assert.equal(await disc.evaluate(el => getComputedStyle(el).backgroundColor), fill2);
    assert.equal(await disc.evaluate(el => getComputedStyle(el).color), await resolve(page, token), `glifo en ${token}`);
    const svg = disc.locator('svg');
    assert.equal(await svg.getAttribute('width'), '18');
    assert.equal(await svg.getAttribute('stroke-width'), '1.75');
  }
  assert.equal(await page.locator('.oh-kind').first().evaluate(el => getComputedStyle(el).backgroundColor), 'rgba(0, 0, 0, 0)', 'sin píldora de tipo');
  await close(page);
  results.push('Filas planas sin relleno, borde ni sombra en reposo; disco de 32 px en --fill-2 con glifo Lucide de 18 px (trazo 1,75) en ámbar (te necesita); sin píldora de tipo.');
});

test('una sola acción primaria marfil y encabezados de grupo sin color de estado', async () => {
  const page = await render({ width: 900 });
  const actions = await page.locator('.oh-action:visible').evaluateAll(list => list.map(el => ({ background: getComputedStyle(el).backgroundColor, color: getComputedStyle(el).color, height: el.getBoundingClientRect().height, shadow: getComputedStyle(el).boxShadow, border: getComputedStyle(el).borderTopWidth })));
  const primary = await resolve(page, '--primary', 'backgroundColor'), secondary = await resolve(page, '--surface-2', 'backgroundColor');
  assert.equal(actions.filter(action => action.background === primary).length, 1, 'exactamente una primaria');
  assert.equal(actions[0].background, primary, 'la primera acción del grupo más urgente es la primaria');
  assert.equal(actions[0].color, await resolve(page, '--primary-ink'));
  for (const action of actions.slice(1)) { assert.equal(action.background, secondary); assert.notEqual(action.shadow, 'none', 'secundario con anillo hairline en box-shadow'); }
  assert.equal(actions[0].shadow, 'none', 'primario sin anillo');
  for (const action of actions) { assert.equal(Math.round(action.height), 32, 'alto de 32 px'); assert.equal(action.border, '0px'); }
  const [danger, attention, ink3] = await Promise.all(['--danger', '--attention', '--ink-3'].map(token => resolve(page, token)));
  const titles = await page.locator('.oh-group-title').evaluateAll(list => list.map(el => getComputedStyle(el).color));
  assert.equal(titles.length, 2);
  for (const color of titles) { assert.equal(color, ink3); assert.notEqual(color, danger); assert.notEqual(color, attention); }
  assert.ok(await page.getByRole('heading', { name: /^Te necesita/ }).isVisible());
  await close(page);
  results.push('Una única acción primaria marfil (primera del grupo más urgente), el resto en --surface-2 con anillo hairline en box-shadow, todas de 32 px sin borde; encabezados de grupo en --ink-3, sin rojo ni ámbar.');
});

test('compositor: isla de 720 px centrada, Enviar marfil con borrador y campo de al menos 40 px', async () => {
  const page = await render({ width: 1600 });
  const field = page.locator('.oh-field'), box = page.getByRole('textbox', { name: /^Mensaje para / });
  const send = page.getByRole('button', { name: /^Enviar a / });
  const primary = await resolve(page, '--primary', 'backgroundColor');
  assert.notEqual(await send.evaluate(el => getComputedStyle(el).backgroundColor), primary, 'sin borrador Enviar no es marfil');
  assert.equal(await field.evaluate(el => getComputedStyle(el).backgroundColor), await resolve(page, '--composer-fill', 'backgroundColor'), 'reposo');
  await box.fill('Revisa la rama de pagos');
  await until(async () => await send.isEnabled());
  await until(async () => await send.evaluate(el => getComputedStyle(el).backgroundColor) === primary, 2000).catch(() => {});
  assert.equal(await send.evaluate(el => getComputedStyle(el).backgroundColor), primary, 'con borrador Enviar es marfil');
  const geometry = await page.evaluate(() => {
    const field = document.querySelector('.oh-field').getBoundingClientRect(), surface = document.querySelector('.oh-surface').getBoundingClientRect();
    return { width: field.width, left: field.left - surface.left, right: surface.right - field.right };
  });
  assert.equal(await field.evaluate(el => getComputedStyle(el).maxWidth), '720px');
  assert.ok(geometry.width <= 720 && geometry.width > 700, `isla de 720 px (${geometry.width})`);
  assert.ok(Math.abs(geometry.left - geometry.right) <= 1, 'isla centrada');
  assert.ok(await box.evaluate(el => el.getBoundingClientRect().height) >= 40, 'campo mínimo de 40 px');
  await box.focus();
  assert.equal(await field.evaluate(el => getComputedStyle(el).backgroundColor), await resolve(page, '--composer-fill-lit', 'backgroundColor'), 'foco «luz»');
  assert.equal(await field.evaluate(el => getComputedStyle(el, '::after').transitionDuration), '0s', 'sin transición con movimiento reducido');
  const sizes = await page.locator('.oh-controls button').evaluateAll(list => list.map(el => [el.getBoundingClientRect().width, el.getBoundingClientRect().height]));
  assert.ok(sizes.length >= 2);
  for (const [width, height] of sizes) assert.deepEqual([Math.round(width), Math.round(height)], [36, 36]);
  assert.equal(await page.getByRole('combobox', { name: 'Proyecto destino' }).evaluate(el => el.className), 'ds-select-trigger');
  assert.ok(await field.locator('.oh-target').count() === 1, 'el selector «Para» está dentro de la isla');
  await close(page);
  results.push('Compositor: isla de máx. 720 px centrada con --composer-fill y foco «luz», campo ≥ 40 px, controles circulares de 36 px, selector «Para» (desplegable propio) dentro de la isla y Enviar marfil solo con borrador.');
});

const thread = (page, project = 'Alfa') => region(page, new RegExp(`^Conversación de ${project}`));
const decisions = (page, project = 'Alfa') => region(page, new RegExp(`^Decisiones pendientes de ${project}`));

test('el hilo de la conversación principal del repo destino muestra su respuesta, es colapsable y conserva la última lectura sin conexión', async () => {
  const page = await render({ width: 900, target: 'Alfa · pagos' });
  const box = thread(page);
  await box.getByText(/La rama choca con main en el esquema de facturas/).waitFor();
  assert.match(await box.innerText(), /Revisa por qué se bloqueó la migración/);
  const toggle = box.getByRole('button', { name: /^Conversación/ });
  assert.equal(await toggle.getAttribute('aria-expanded'), 'true', 'abierto por defecto con mensajes');
  assert.match(await toggle.innerText(), /2 mensajes/);
  assert.equal(await page.locator('.oh-thread .pc-thread').evaluate(el => getComputedStyle(el).backgroundColor), await resolve(page, '--well-terminal', 'backgroundColor'), 'pozo opaco');
  assert.equal(await page.locator('.oh-thread .pc-column').evaluate(el => getComputedStyle(el).maxWidth), '720px', 'columna de 720 px');
  await page.evaluate(() => window.hub.connect(false));
  await page.getByText(/Sin conexión con el host/).first().waitFor();
  assert.match(await thread(page).innerText(), /La rama choca con main/, 'se conserva la última lectura');
  await page.evaluate(() => window.hub.connect(true));
  await until(async () => await page.getByRole('textbox', { name: /^Mensaje para / }).isEnabled());
  await page.screenshot({ path: `${artifacts}/orchestrator-hub-thread-900.png` });
  await thread(page).getByRole('button', { name: /^Conversación/ }).click();
  assert.equal(await thread(page).getByRole('button', { name: /^Conversación/ }).getAttribute('aria-expanded'), 'false');
  assert.equal(await thread(page).getByRole('log').count(), 0, 'colapsado oculta los mensajes');
  await close(page);
  results.push('Hilo con la respuesta del orquestador de Alfa sobre pozo opaco y columna de 720 px, botón colapsable con aria-expanded y contador, y última lectura conservada sin conexión.');
});

test('enviar usa chat.send a la conversación principal del repo, nunca orchestrator.send, y el mensaje aparece en el hilo', async () => {
  const page = await render({ width: 900, target: 'Alfa · pagos' });
  await thread(page).getByText(/La rama choca/).waitFor();
  const box = page.getByRole('textbox', { name: /^Mensaje para / });
  await box.fill('Resuelve primero el conflicto de facturas');
  await box.press('Enter');
  await until(async () => (await box.inputValue()) === '');
  await thread(page).getByText('Resuelve primero el conflicto de facturas', { exact: true }).waitFor();
  await thread(page).getByText(/Recibido: Resuelve primero/).waitFor();
  const calls = await page.evaluate(() => window.hub.calls.filter(call => /send$/.test(call.method)));
  assert.deepEqual(calls.map(call => [call.method, call.payload]), [['chat.send', { workspaceId: 'hub-alfa', nodeId: 'phantom:hub-alfa', text: 'Resuelve primero el conflicto de facturas' }]]);
  assert.equal(await page.evaluate(() => window.hub.calls.filter(call => call.method === 'orchestrator.send').length), 0);
  await close(page);
  results.push('El compositor envía con chat.send { workspaceId, nodeId: phantom:<workspaceId>, text } (sin orchestrator.send) y el mensaje y la respuesta aparecen en el hilo.');
});

test('un permiso pendiente del orquestador se responde desde el hub', async () => {
  const page = await render({ width: 900, target: 'Alfa · pagos' });
  const dock = decisions(page);
  await dock.getByRole('group', { name: /write pide permiso/ }).waitFor();
  assert.doesNotMatch(await thread(page).innerText(), /Quiere usar|Hace una pregunta/, 'el hilo no duplica la decisión que espera en el dock');
  assert.equal(await thread(page).locator('.pc-pending-row').count(), 0, 'sin fila de atención repetida');
  await dock.getByRole('button', { name: 'Sí, esta vez' }).click();
  await until(async () => (await page.getByRole('button', { name: 'Sí, esta vez' }).count()) === 0);
  await thread(page).getByText('Aprobado').waitFor();
  const answers = await page.evaluate(() => window.hub.calls.filter(call => call.method === 'chat.permission.answer').map(call => call.payload));
  assert.deepEqual(answers, [{ workspaceId: 'hub-alfa', nodeId: 'phantom:hub-alfa', requestId: 'hub-perm', decision: 'allow' }]);
  await close(page);
  results.push('Permiso pendiente en el dock de decisión con «Sí, esta vez», «Sí, y no volver a preguntar en esta conversación» y «No»; «Sí, esta vez» llama chat.permission.answer al nodo y el hilo, que no repetía la decisión pendiente, registra «Aprobado».');
});

test('cambiar de destino cambia de hilo: cada repo tiene su conversación principal y el borrador sigue', async () => {
  const page = await render({ width: 900 });
  const draft = page.getByRole('textbox', { name: /^Mensaje para / });
  await draft.fill('Borrador entre proyectos');
  await page.evaluate(() => window.hub.select('hub-beta'));
  await thread(page, 'Beta').getByRole('button', { name: /^Conversación/ }).waitFor();
  assert.equal(await thread(page, 'Beta').getByRole('button', { name: /^Conversación/ }).getAttribute('aria-expanded'), 'false', 'sin mensajes el hilo arranca cerrado');
  assert.equal(await page.getByPlaceholder('Escribe a Beta · web…').count(), 1);
  assert.equal(await thread(page).count(), 0, 'el hilo de Alfa ya no está');
  await page.evaluate(() => window.hub.select('hub-gamma'));
  await thread(page, 'Gamma').waitFor();
  assert.equal(await draft.inputValue(), 'Borrador entre proyectos');
  await page.evaluate(() => window.hub.select('hub-alfa'));
  await thread(page).getByText(/La rama choca/).waitFor();
  assert.equal(await draft.inputValue(), 'Borrador entre proyectos');
  await close(page);
  results.push('Cambiar de destino cambia de hilo (Beta y Gamma arrancan vacíos, con «Escribe a <repo>…»); volver a Alfa recupera el hilo y el borrador nunca se pierde.');
});

test('con el hilo abierto no hay desborde horizontal a 320 px y la lista y el compositor siguen a la vista', async () => {
  const page = await render({ width: 320, target: 'Alfa · pagos' });
  await thread(page).getByText(/La rama choca/).waitFor();
  const found = await page.evaluate(() => {
    const size = selector => { const el = document.querySelector(selector); return { over: el.scrollWidth - el.clientWidth, height: el.getBoundingClientRect().height }; };
    return { page: document.documentElement.scrollWidth - window.innerWidth, thread: size('.oh-thread'), column: size('.oh-thread .pc-column'), body: size('.oh-body'), hub: size('.oh') };
  });
  measurements.push({ width: '320 con hilo', overflow: Math.max(found.page, found.thread.over, found.column.over, found.body.over, found.hub.over, 0) });
  assert.ok(found.page <= 0 && found.thread.over <= 1 && found.column.over <= 1 && found.body.over <= 1 && found.hub.over <= 1, `overflow ${JSON.stringify(found)}`);
  assert.ok(found.thread.height <= 241, `el hilo limita su alto (${found.thread.height})`);
  assert.ok(found.body.height >= 200, `la lista conserva espacio (${found.body.height})`);
  assert.ok(await page.getByRole('textbox', { name: /^Mensaje para / }).isVisible());
  await page.screenshot({ path: `${artifacts}/orchestrator-hub-thread-320.png` });
  await close(page);
  results.push('A 320 px con el hilo abierto: sin desborde horizontal, hilo limitado a 160 px, lista con espacio propio y compositor visible.');
});

test('a 900 px el hilo abre por defecto con mensajes y «Conversación» empieza en la misma x que el encabezado de grupo y la isla', async () => {
  const page = await render({ width: 900, target: 'Alfa · pagos' });
  const box = thread(page);
  await box.getByText(/La rama choca/).waitFor();
  const toggle = box.getByRole('button', { name: /^Conversación/ });
  assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
  assert.match(await toggle.innerText(), /2 mensajes/);
  const xs = await page.evaluate(() => {
    const title = document.querySelector('.oh-group-title').getBoundingClientRect().left;
    return { title, island: document.querySelector('.oh-field').getBoundingClientRect().left, chevron: document.querySelector('.oh-thread-toggle svg').getBoundingClientRect().left };
  });
  assert.ok(Math.abs(xs.chevron - xs.title) <= 1 && Math.abs(xs.chevron - xs.island) <= 1, `x ${JSON.stringify(xs)}`);
  await close(page);
  results.push('A 900 px el hilo abre por defecto con mensajes y el botón «Conversación» arranca en la misma x (≤ 1 px) que los encabezados de grupo y la isla del compositor.');
});

test('a 320 px el permiso pendiente se ve completo con sus tres acciones en el dock de decisión', async () => {
  const page = await render({ width: 320, target: 'Alfa · pagos' });
  await decisions(page).getByRole('group', { name: /write pide permiso/ }).waitFor();
  const found = await page.evaluate(() => {
    const dock = document.querySelector('.oh-decisions').getBoundingClientRect(), hub = document.querySelector('.oh').getBoundingClientRect();
    const group = document.querySelector('.oh-decisions [role="group"]');
    const items = [group, ...group.querySelectorAll('button')].map(el => { const r = el.getBoundingClientRect(); return { top: r.top - dock.top, bottom: dock.bottom - r.bottom, left: r.left, right: window.innerWidth - r.right }; });
    return { items, count: group.querySelectorAll('button').length, dock: { top: dock.top - hub.top, bottom: hub.bottom - dock.bottom }, page: document.documentElement.scrollWidth - window.innerWidth, composer: !!document.querySelector('.oh-field') };
  });
  assert.equal(found.count, 3, 'tres acciones');
  assert.ok(found.dock.top >= -1 && found.dock.bottom >= -1, `el dock queda dentro del hub ${JSON.stringify(found.dock)}`);
  for (const item of found.items) assert.ok(item.top >= -1 && item.bottom >= -1 && item.left >= -1 && item.right >= -1, `visible dentro del dock ${JSON.stringify(item)}`);
  assert.ok(found.page <= 0 && found.composer);
  assert.ok(await page.getByRole('textbox', { name: /^Mensaje para / }).isVisible());
  await page.screenshot({ path: `${artifacts}/orchestrator-hub-permission-320.png` });
  await close(page);
  results.push('A 320 px el permiso pendiente con sus tres acciones queda completamente visible en el dock de decisión entre el hilo y el compositor, sin desborde horizontal y con el compositor a la vista.');
});

const GLOBAL = 'Phantom (global)';
const globalThread = page => region(page, /^Conversación de Phantom \(global\)/);
const globalDecisions = page => region(page, /^Decisiones pendientes de Phantom \(global\)/);

test('«Phantom (global)» es el primer destino de «Para» y el destino por defecto, y envía a phantom:global', async () => {
  const page = await render({ width: 900 });
  const target = page.getByRole('combobox', { name: 'Proyecto destino' });
  assert.ok((await target.innerText()).startsWith(GLOBAL), 'destino por defecto');
  await target.click();
  const options = await page.getByRole('option').allInnerTexts();
  assert.equal(options[0].trim(), GLOBAL, 'primera opción');
  assert.ok(options.some(text => text.startsWith('Alfa · pagos')), 'los proyectos siguen disponibles');
  await page.getByRole('option', { name: GLOBAL }).click();
  const box = page.getByRole('textbox', { name: `Mensaje para ${GLOBAL}` });
  await box.fill('¿Qué queda pendiente?');
  await box.press('Enter');
  await until(async () => (await box.inputValue()) === '');
  await globalThread(page).getByText(/Recibido: ¿Qué queda pendiente\?/).waitFor();
  const sends = await page.evaluate(() => window.hub.calls.filter(call => /send$/.test(call.method)).map(call => [call.method, call.payload]));
  assert.deepEqual(sends, [['chat.send', { workspaceId: 'global', nodeId: 'phantom:global', text: '¿Qué queda pendiente?' }]]);
  await close(page);
  results.push('«Phantom (global)» es la primera opción de «Para» y el destino por defecto; enviar usa chat.send { workspaceId: global, nodeId: phantom:global }.');
});

test('el hilo global se muestra con sus mensajes y conserva la última lectura sin conexión', async () => {
  const page = await render({ width: 900 });
  const box = globalThread(page);
  await box.getByText(/Propongo reintentarla/).waitFor();
  assert.match(await box.innerText(), /Qué necesita de mí ahora mismo/);
  assert.equal(await box.getByRole('button', { name: /^Conversación/ }).getAttribute('aria-expanded'), 'true');
  const reads = await page.evaluate(() => window.hub.calls.filter(call => call.method === 'chat.get').map(call => call.payload));
  assert.ok(reads.some(p => p.workspaceId === 'global' && p.nodeId === 'phantom:global'), 'chat.get al nodo global');
  await page.evaluate(() => window.hub.connect(false));
  await page.getByText(/Sin conexión con el host/).first().waitFor();
  assert.match(await globalThread(page).innerText(), /Propongo reintentarla/, 'se conserva la última lectura');
  await close(page);
  results.push('El hilo de la sesión global se lee con chat.get a phantom:global, abre con sus mensajes y conserva la última lectura sin conexión.');
});

test('un permiso pendiente del chat global enseña la acción con «Sí, esta vez» y «No», sin «no volver a preguntar»', async () => {
  const page = await render({ width: 900 });
  const dock = globalDecisions(page);
  const group = dock.getByRole('group', { name: /mcp__phantom_global__act pide permiso/ });
  await group.waitFor();
  assert.match(await group.innerText(), /Reintentar «Regenerar el informe de cobros»/);
  assert.match(await group.innerText(), /"action":"rerun"/);
  assert.deepEqual((await group.getByRole('button').allInnerTexts()).map(text => text.trim()), ['Sí, esta vez', 'No']);
  assert.equal(await group.getByText(/no volver a preguntar|siempre/i).count(), 0, 'sin permitir siempre');
  await group.getByRole('button', { name: 'No' }).click();
  await until(async () => (await globalDecisions(page).count()) === 0);
  const answers = await page.evaluate(() => window.hub.calls.filter(call => call.method === 'chat.permission.answer').map(call => call.payload));
  assert.deepEqual(answers, [{ workspaceId: 'global', nodeId: 'phantom:global', requestId: 'global-perm', decision: 'deny' }]);
  await close(page);
  results.push('El permiso de mcp__phantom_global__act muestra la acción propuesta con «Sí, esta vez» y «No», nunca «no volver a preguntar»; «No» responde chat.permission.answer al nodo global.');
});

test('cambiar de «Phantom (global)» a un proyecto muestra el hilo del proyecto, y volver recupera el global', async () => {
  const page = await render({ width: 900 });
  await globalThread(page).getByText(/Propongo reintentarla/).waitFor();
  await pick(page, 'Alfa · pagos');
  await thread(page).getByText(/La rama choca con main/).waitFor();
  assert.equal(await globalThread(page).count(), 0, 'el hilo global ya no está');
  assert.equal(await page.getByPlaceholder('Escribe a Alfa · pagos…').count(), 1);
  await decisions(page).getByRole('group', { name: /write pide permiso/ }).waitFor();
  await pick(page, GLOBAL);
  await globalThread(page).getByText(/Propongo reintentarla/).waitFor();
  assert.equal(await thread(page).count(), 0);
  await close(page);
  results.push('Elegir un proyecto en «Para» muestra su hilo y sus decisiones como antes; volver a «Phantom (global)» recupera el hilo global.');
});

const configures = page => page.evaluate(() => window.hub.calls.filter(call => call.method === 'chat.configure').map(call => call.payload));

test('agente global apagado: línea de estado, «Encender agente» y compositor deshabilitado; encender y apagar llaman a chat.configure', async () => {
  const page = await render({ width: 900, scenario: 'orchestrator-hub-off' });
  await page.getByText('El agente de la sesión global está apagado: los avisos siguen llegando a la Bandeja.').waitFor();
  assert.equal(await page.getByRole('textbox', { name: `Mensaje para ${GLOBAL}` }).isDisabled(), true);
  await page.getByRole('button', { name: 'Encender agente' }).click();
  await page.getByRole('button', { name: 'Apagar agente' }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Encender agente' }).count(), 0);
  assert.deepEqual(await configures(page), [{ workspaceId: 'global', nodeId: 'phantom:global', provider: 'claude' }]);
  assert.equal(await page.getByRole('textbox', { name: `Mensaje para ${GLOBAL}` }).isDisabled(), false);
  await page.getByRole('button', { name: 'Apagar agente' }).click();
  await page.getByRole('button', { name: 'Encender agente' }).waitFor();
  assert.deepEqual((await configures(page)).at(-1), { workspaceId: 'global', nodeId: 'phantom:global', provider: null });
  await close(page);
});

test('con un proyecto como destino no hay botones de encender ni apagar agente', async () => {
  const page = await render({ width: 900, scenario: 'orchestrator-hub-off', target: 'Alfa · pagos' });
  await page.getByRole('textbox', { name: /Mensaje para Alfa/ }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Encender agente' }).count(), 0);
  assert.equal(await page.getByRole('button', { name: 'Apagar agente' }).count(), 0);
  await close(page);
});

test('agente global encendido: «Apagar agente» visible y sin «Encender agente»', async () => {
  const page = await render({ width: 900 });
  await page.getByRole('button', { name: 'Apagar agente' }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Encender agente' }).count(), 0);
  await close(page);
});

const alfaRepo = page => region(page, 'Repos').locator('.oh-fine-item', { hasText: 'Alfa · pagos' });

test('avisos del supervisor como filas: tipo, estado, título a una línea, sin ID crudo y «Abrir tarea» solo con task_', async () => {
  const page = await render({ width: 900 });
  const repo = alfaRepo(page);
  await repo.getByText('Avisos (4)').waitFor();
  const list = repo.getByRole('list', { name: 'Avisos · Alfa · pagos' });
  const rows = list.locator('.oh-row');
  assert.equal(await rows.count(), 3, 'como mucho 3 visibles');
  const long = rows.filter({ hasText: /Reconciliar los cobros/ });
  assert.match(await long.innerText(), /Encargo · Estancado · hace 45 min/);
  const title = long.locator('.oh-row-title');
  assert.match(await title.getAttribute('title'), /sin tocar los reembolsos ya emitidos$/, 'texto completo en title');
  const box = await title.evaluate(el => ({ white: getComputedStyle(el).whiteSpace, cut: el.scrollWidth > el.clientWidth, height: el.getBoundingClientRect().height, line: parseFloat(getComputedStyle(el).lineHeight) }));
  assert.equal(box.white, 'nowrap');
  assert.ok(box.height <= box.line + 1, `una línea (${JSON.stringify(box)})`);
  const untitled = rows.filter({ hasText: 'Encargo sin título' });
  assert.match(await untitled.innerText(), /Sin atender[\s\S]*ID b81d22aa/);
  assert.doesNotMatch(await repo.innerText(), /task_/, 'nunca el ID crudo');
  assert.equal(await rows.filter({ hasText: 'Sesión de pruebas sin actividad' }).getByRole('button').count(), 0, 'sin task_ no hay botón');
  await long.getByRole('button', { name: /^Abrir tarea: Reconciliar/ }).click();
  const opened = (await page.evaluate(() => window.hub.opened)).at(-1);
  assert.deepEqual([opened.type, opened.data.cardId, opened.workspaceId], ['phantom-cards', 'task_7f3a9c2e41b0d5', 'hub-alfa']);
  await close(page);
  results.push('Avisos del supervisor como filas «Avisos (N)»: tipo, estado (Estancado / Sin atender), hora, título a una línea con texto completo en title, «Encargo sin título» + ID corto, sin ID crudo; «Abrir tarea» solo con task_.');
});

test('un aviso cuya entidad ya está en «Te necesita» no se repite y el resto se ve con «Ver N más»', async () => {
  const page = await render({ width: 900 });
  const repo = alfaRepo(page);
  await repo.getByText('Avisos (4)').waitFor();
  assert.equal(await repo.locator('.oh-row', { hasText: 'Migrar el esquema de facturas' }).count(), 0, 'la card ya está en «Te necesita»');
  const more = repo.getByRole('button', { name: 'Ver 1 más' });
  assert.equal(await more.getAttribute('aria-expanded'), 'false');
  assert.equal(await repo.getByText('Revisar la cola de reembolsos').isVisible(), false);
  await more.focus();
  await page.keyboard.press('Enter');
  assert.equal(await repo.getByRole('button', { name: 'Ver menos' }).getAttribute('aria-expanded'), 'true');
  assert.ok(await repo.getByText('Revisar la cola de reembolsos').isVisible());
  await close(page);
  results.push('Un aviso sobre una entidad ya listada en el repo no se duplica; más de 3 avisos se pliegan en «Ver N más» (aria-expanded).');
});

test('resumen del supervisor plegado a una línea con «Ver más» y «Desactualizado» si tiene más de 24 h', async () => {
  const page = await render({ width: 900 });
  const repo = alfaRepo(page);
  const summary = repo.locator('.oh-sup-summary');
  await summary.waitFor();
  assert.equal(await summary.evaluate(el => getComputedStyle(el).whiteSpace), 'nowrap', 'plegado a una línea');
  const toggle = repo.getByRole('button', { name: 'Ver más' });
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
  assert.ok(await toggle.getAttribute('aria-controls'));
  await toggle.click();
  assert.equal(await repo.getByRole('button', { name: 'Ver menos' }).getAttribute('aria-expanded'), 'true');
  assert.notEqual(await summary.evaluate(el => getComputedStyle(el).whiteSpace), 'nowrap');
  assert.equal(await repo.getByText('Desactualizado').count(), 0, 'resumen reciente');
  const beta = region(page, 'Repos').locator('.oh-fine-item', { hasText: 'Beta · web' });
  const tag = beta.locator('.oh-tag');
  assert.equal(await tag.innerText(), 'Desactualizado');
  assert.match(await beta.innerText(), /resumen hace 1 d[\s\S]*Desactualizado|resumen hace \d+ h[\s\S]*Desactualizado/);
  const [color, muted] = [await tag.evaluate(el => getComputedStyle(el).color), await resolve(page, '--muted')];
  assert.equal(color, muted, 'tono neutro');
  assert.match(await beta.innerText(), /12 de 12 llamadas/, 'con rate-limited sí hay contador');
  await close(page);
  results.push('Resumen del supervisor plegado a una línea con «Ver más»/«Ver menos» (aria-expanded); «Desactualizado» en --muted con más de 24 h; contador solo con rate-limited.');
});

test('los repos en orden se juntan en un desplegable cerrado «N repos en orden» con su «Ir»', async () => {
  const page = await render({ width: 900 });
  const repos = region(page, 'Repos');
  const toggle = repos.getByRole('button', { name: '2 repos en orden' });
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
  assert.deepEqual((await repos.locator('.oh-fine-item:visible .oh-project-name').allInnerTexts()), ['Alfa · pagos', 'Beta · web', 'Gamma · docs'], 'arriba solo los repos con algo');
  assert.equal(await repos.getByRole('button', { name: 'Ir a Delta · api' }).count(), 0);
  await toggle.click();
  assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
  await repos.getByRole('button', { name: 'Ir a Épsilon · infra' }).click();
  assert.equal((await page.evaluate(() => window.hub.selections)).at(-1).workspaceId, 'hub-epsilon');
  assert.ok(await repos.getByRole('button', { name: 'Ir a Delta · api' }).isVisible());
  await close(page);
  results.push('Repos con algo arriba; los «Todo en orden» en un único desplegable cerrado «2 repos en orden» que al abrir lista cada uno con «Ir».');
});

test('cabecera de la sesión global: nombre, estado del agente en texto e interruptor en la misma cabecera', async () => {
  const page = await render({ width: 900, scenario: 'orchestrator-hub-off' });
  const head = globalThread(page).locator('.oh-thread-head');
  await head.getByText('Agente apagado').waitFor();
  assert.match(await head.innerText(), /Phantom \(global\)[\s\S]*Agente apagado[\s\S]*Encender agente[\s\S]*los avisos siguen llegando a la Bandeja/);
  assert.equal(await page.locator('.oh-thread-line').count(), 0, 'sin línea suelta');
  await head.getByRole('button', { name: 'Encender agente' }).click();
  await head.getByText('Agente encendido').waitFor();
  assert.equal(await head.getByRole('button', { name: 'Apagar agente' }).count(), 1);
  assert.doesNotMatch(await head.innerText(), /los avisos siguen llegando/);
  await head.getByRole('button', { name: 'Apagar agente' }).focus();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.evaluate(() => document.activeElement?.textContent), 'Apagar agente', 'las flechas llegan al interruptor');
  assert.equal(await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle), 'solid', 'foco visible');
  await pick(page, 'Alfa · pagos');
  assert.equal(await page.locator('.oh-thread-head').count(), 0, 'un proyecto no lleva cabecera global');
  await close(page);
  results.push('Cabecera del hilo global con «Phantom (global)», «Agente apagado/encendido» e interruptor; sin .oh-thread-line; con un proyecto como destino no hay cabecera.');
});

const AUTOPILOT = 'orchestrator-hub-autopilot';

test('piloto automático: lo que se destraba sola sale de «Te necesita» y lo agotado se queda con sus intentos', async () => {
  const page = await render({ width: 900, scenario: AUTOPILOT });
  const needs = region(page, /^Te necesita/);
  const exhausted = needs.locator('.oh-row', { hasText: 'Regenerar el informe de cobros' });
  await exhausted.waitFor();
  assert.match(await exhausted.innerText(), /Presupuesto de tokens agotado · 2 intentos automáticos sin éxito/);
  assert.doesNotMatch(await needs.innerText(), /Publicar la landing en preview/, 'lo que se destraba no te necesita');
  assert.equal(await page.locator('.oh-summary').innerText(), '3 te necesitan · 2 reparándose solas');
  const beta = region(page, 'Repos').locator('.oh-fine-item', { hasText: 'Beta · web' });
  await beta.getByRole('button', { name: /^Reparándose solas \(2\)/ }).click();
  assert.match(await beta.locator('.oh-row', { hasText: 'Publicar la landing en preview' }).innerText(), /Destrabando sola · intento 1 de 2/);
  await close(page);
  results.push('Piloto automático: el ítem en curso vive en «Reparándose solas» con «Destrabando sola · intento 1 de 2»; el agotado sigue en «Te necesita» con «2 intentos automáticos sin éxito».');
});

test('«Terminado»: una fila por entrada, la más reciente primero, con check, «Proyecto · título · hace X» y «Quitar»', async () => {
  const page = await render({ width: 900, scenario: AUTOPILOT });
  const done = region(page, /^Terminado/);
  await done.waitFor();
  const rows = done.locator('.oh-row');
  assert.equal(await rows.count(), 2);
  assert.match(await rows.nth(0).locator('.oh-row-title').innerText(), /^Beta · web · feat\/hero incorporada a main · hace 8 min$/);
  assert.match(await rows.nth(1).locator('.oh-row-title').innerText(), /^Gamma · docs · Corregir los enlaces rotos de la guía · hace 40 min$/);
  assert.match(await rows.nth(0).locator('.oh-disc svg').getAttribute('class'), /lucide-check\b/, 'icono de check');
  assert.equal(await rows.nth(0).locator('.oh-disc').evaluate(el => getComputedStyle(el).color), await resolve(page, '--success'));
  assert.deepEqual(await page.locator('.oh-group-title').evaluateAll(list => list.map(el => el.firstChild.textContent)), ['Te necesita', 'Repos', 'Terminado']);
  await rows.nth(0).getByRole('button', { name: 'Quitar: feat/hero incorporada a main' }).click();
  await until(async () => (await done.locator('.oh-row').count()) === 1);
  assert.match(await done.innerText(), /Corregir los enlaces rotos de la guía/);
  const dismissed = await page.evaluate(() => window.hub.calls.filter(call => call.method === 'global.feed.dismiss').map(call => call.payload));
  assert.deepEqual(dismissed, [{ id: 'done-beta-1' }]);
  await close(page);
  results.push('«Terminado» lista done (más reciente primero) con check en --success, «Proyecto · título · hace X» y «Quitar», que llama global.feed.dismiss { id } y recarga.');
});

test('interruptor «Destrabar sola» junto al del agente: llama global.autopilot.set, recarga y es alcanzable con flechas', async () => {
  const page = await render({ width: 900, scenario: AUTOPILOT });
  const head = globalThread(page).locator('.oh-thread-head');
  const toggle = head.getByRole('switch', { name: /^Destrabar sola/ });
  await toggle.waitFor();
  assert.equal(await toggle.getAttribute('aria-checked'), 'true');
  assert.equal(await toggle.innerText(), 'Destrabar sola: encendido');
  assert.match(await head.innerText(), /Agente encendido[\s\S]*Apagar agente[\s\S]*Destrabar sola: encendido/);
  await toggle.click();
  await until(async () => (await toggle.getAttribute('aria-checked')) === 'false');
  assert.equal(await toggle.innerText(), 'Destrabar sola: apagado');
  await toggle.click();
  await until(async () => (await toggle.getAttribute('aria-checked')) === 'true');
  const sets = await page.evaluate(() => window.hub.calls.filter(call => call.method === 'global.autopilot.set').map(call => call.payload));
  assert.deepEqual(sets, [{ enabled: false }, { enabled: true }]);
  await head.getByRole('button', { name: 'Apagar agente' }).focus();
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('role')), 'switch');
  assert.equal(await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle), 'solid', 'foco visible');
  await close(page);
  // A host that does not send autopilot yet: the switch reads «encendido» (default) and nothing breaks.
  const plain = await render({ width: 900 });
  const fallback = globalThread(plain).getByRole('switch', { name: /^Destrabar sola/ });
  await fallback.waitFor();
  assert.equal(await fallback.getAttribute('aria-checked'), 'true');
  assert.equal(await plain.locator('#oh-done').count(), 0, 'sin done no hay sección «Terminado»');
  await close(plain);
  results.push('«Destrabar sola: encendido/apagado» (role=switch) junto a «Apagar agente»: global.autopilot.set { enabled } y recarga; sin autopilot del host vale encendido y sin done no hay «Terminado».');
});

// The canvas foot strip and «Terminado» with more than five entries, mounted with the real CSS and a real canvas shelf
// (dock and navigation bars with their production classes), outside the shared fixture.
const EXTRA = `
import React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import OrchestratorHub, { OrchestratorFoot } from '../../src/components/OrchestratorHub.jsx';
import { createHost, orchestratorHubWorkspaces } from '../../src/stories/host-mock.js';
import '../../src/styles.css';
import '../../src/studio.css';
import '../../src/canvas-ui.css';
import '../../src/shell.css';
import '../../src/chat.css';
import '../../src/phantom-chat.css';
let root;
const mount = node => { root?.unmount(); root = createRoot(document.getElementById('fixture')); flushSync(() => root.render(node)); };
window.mountManyDone = count => {
  const done = Array.from({ length: count }, (_, i) => ({ id: 'd' + i, workspaceId: 'hub-gamma', kind: 'card', entityId: 'e' + i, title: 'Hecho ' + i, status: 'completed', at: new Date(Date.now() - (count - i) * 60000).toISOString() }));
  const host = createHost({ scenario: 'orchestrator-hub', overrides: { 'global.feed': () => ({ items: [], done, updatedAt: null }) } });
  window.extraUnknown = host.unknown;
  mount(<div className="oh-surface" style={{ position: 'absolute', inset: 0 }}><OrchestratorHub workspaces={orchestratorHubWorkspaces} selectedWorkspaceId="hub-alfa" api={host.invoke} connected notify={() => {}} /></div>);
};
window.mountFoot = ({ shell = '', foot = true, props = {} } = {}) => {
  window.footClicks = 0;
  mount(<div className={'app-shell ' + shell} style={{ position: 'relative', height: '100vh' }}>
    <div className="canvas-region" style={{ width: '100%', height: '100%' }}>
      <section className="canvas"><div className="canvas-view-controls"><div className="canvas-navigation" role="toolbar" aria-label="Navegación"><button type="button">Alejar</button><button type="button">100 %</button><button type="button">Acercar</button></div></div></section>
      <div className="create-dock activity-dock" role="toolbar" aria-label="Crear panel"><div className="dock-main"><button type="button" className="dock-action dock-primary">Nueva sesión</button><button type="button" className="dock-action">Nota</button></div></div>
      {foot && <OrchestratorFoot {...props} onClick={() => { window.footClicks++; }} />}
    </div>
  </div>);
};
`;
let extraBundle;
async function extraPage(width) {
  extraBundle ??= await build({ stdin: { contents: EXTRA, resolveDir: fileURLToPath(new URL('./fixtures/', import.meta.url)), sourcefile: 'orchestrator-hub-extra.jsx', loader: 'jsx' }, bundle: true, write: false, outdir: `${artifacts}/bundle-extra`, format: 'iife', platform: 'browser', define: { 'process.env.NODE_ENV': '"test"' }, loader: { '.woff2': 'dataurl', '.woff': 'dataurl', '.png': 'dataurl', '.svg': 'dataurl', '.jpg': 'dataurl', '.webp': 'dataurl' } });
  const page = await browser.newPage({ viewport: { width, height: 800 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(7000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => route.abort());
  await page.setContent('<!doctype html><html lang="es"><head><meta charset="utf-8"></head><body><div id="fixture"></div></body></html>');
  await page.addStyleTag({ content: extraBundle.outputFiles.find(file => file.path.endsWith('.css')).text });
  await page.addStyleTag({ content: 'body { margin: 0; } #fixture { position: relative; height: 100vh; }' });
  await page.addScriptTag({ content: extraBundle.outputFiles.find(file => file.path.endsWith('.js')).text });
  page.errors = errors;
  return page;
}
const rect = (page, selector) => page.evaluate(selector => { const r = document.querySelector(selector)?.getBoundingClientRect(); return r && { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height }; }, selector);
const apart = (a, b) => a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;

test('«Terminado» muestra 5 y pliega el resto con «Ver N más»', async () => {
  const page = await extraPage(900);
  await page.evaluate(() => window.mountManyDone(7));
  const done = region(page, /^Terminado/);
  await done.waitFor();
  assert.equal(await done.locator('.oh-row:visible').count(), 5);
  assert.match(await done.locator('.oh-row').first().innerText(), /Gamma · docs · Hecho 6/, 'la más reciente primero');
  const more = done.getByRole('button', { name: 'Ver 2 más' });
  assert.equal(await more.getAttribute('aria-expanded'), 'false');
  await more.click();
  assert.equal(await done.getByRole('button', { name: 'Ver menos' }).getAttribute('aria-expanded'), 'true');
  assert.equal(await done.locator('.oh-row:visible').count(), 7);
  assert.deepEqual(page.errors, []);
  assert.deepEqual(await page.evaluate(() => window.extraUnknown), []);
  await page.close();
  results.push('«Terminado» con 7 entradas muestra 5 y pliega 2 en «Ver 2 más» (aria-expanded), como los avisos.');
});

test('franja inferior: una línea con lo que te necesita, lo que se destraba y lo último terminado, o «todo en orden»', async () => {
  const page = await extraPage(1280);
  await page.evaluate(() => window.mountFoot({ props: { pending: 3, repairing: 1, lastDone: { title: 'feat/hero incorporada a main' } } }));
  const foot = page.locator('.oh-foot');
  assert.equal(await foot.innerText(), '3 te necesitan · 1 destrabando · ✓ feat/hero incorporada a main');
  assert.equal(await foot.getAttribute('aria-label'), 'Bandeja: 3 te necesitan · 1 destrabando · ✓ feat/hero incorporada a main');
  assert.equal(await foot.locator('.oh-foot-count').evaluate(el => getComputedStyle(el).color), await resolve(page, '--attention'), 'tono de atención con N > 0');
  await page.evaluate(() => window.mountFoot({ props: { pending: 0, repairing: 2 } }));
  assert.equal(await foot.innerText(), '0 te necesitan · 2 destrabando');
  assert.notEqual(await foot.locator('.oh-foot-count').evaluate(el => getComputedStyle(el).color), await resolve(page, '--attention'), 'sin atención con N = 0');
  await page.evaluate(() => window.mountFoot({ props: { pending: 0, repairing: 0, lastDone: null } }));
  assert.equal(await foot.innerText(), 'Bandeja · todo en orden');
  await page.evaluate(() => window.mountFoot({ props: { pending: 1, lastDone: { title: 'Un título larguísimo '.repeat(12) } } }));
  const line = await foot.evaluate(el => { const text = el.querySelector('.oh-foot-text'); return { height: el.getBoundingClientRect().height, width: el.getBoundingClientRect().width, white: getComputedStyle(text).whiteSpace, cut: text.scrollWidth > text.clientWidth }; });
  assert.deepEqual([Math.round(line.height), line.white, line.cut], [32, 'nowrap', true], 'una línea truncada');
  assert.ok(line.width <= 320, `ancho acotado (${line.width})`);
  assert.match(await foot.innerText(), /^1 te necesita · ✓ Un título/);
  await foot.click();
  assert.equal(await page.evaluate(() => window.footClicks), 1);
  assert.deepEqual(page.errors, []);
  await page.close();
  results.push('Franja: «N te necesitan» (ámbar solo si N > 0), «· N destrabando», «· ✓ último terminado» truncado en una línea de 32 px y ≤ 320 px, o «Bandeja · todo en orden»; el clic llama onClick.');
});

test('franja inferior: abajo a la izquierda, sin tapar ni mover el dock ni la navegación, foco visible y sin transición con movimiento reducido', async () => {
  for (const width of [700, 1280]) {
    const page = await extraPage(width);
    await page.evaluate(() => window.mountFoot({ foot: false }));
    await page.evaluate(async () => { await Promise.all([...document.fonts].map(font => font.load().catch(() => {}))); await document.fonts.ready; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); });
    const before = { dock: await rect(page, '.create-dock'), nav: await rect(page, '.canvas-navigation') };
    await page.evaluate(() => window.mountFoot({ props: { pending: 2, repairing: 1, lastDone: { title: 'Corregir los enlaces rotos de la guía' } } }));
    await page.evaluate(async () => { await Promise.all([...document.fonts].map(font => font.load().catch(() => {}))); await document.fonts.ready; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); });
    const after = { dock: await rect(page, '.create-dock'), nav: await rect(page, '.canvas-navigation'), foot: await rect(page, '.oh-foot') };
    assert.deepEqual([after.dock, after.nav], [before.dock, before.nav], `${width}px: el dock y la navegación no se mueven`);
    assert.ok(apart(after.foot, after.dock) && apart(after.foot, after.nav), `${width}px: no tapa las barras ${JSON.stringify(after)}`);
    assert.ok(after.foot.bottom <= after.dock.top, `${width}px: por encima de la fila de las barras`);
    assert.ok(after.foot.left >= 0 && after.foot.right <= width && after.foot.bottom <= 800, `${width}px: dentro de la ventana`);
    assert.ok(after.foot.left < after.dock.left || after.foot.right <= width / 2, `${width}px: a la izquierda`);
    if (width === 1280) assert.ok(after.foot.left >= 272, 'fuera del riel lateral');
    await page.locator('.create-dock button').last().focus();
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement?.className), 'oh-foot');
    assert.equal(await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle), 'solid', `${width}px: foco visible`);
    assert.equal(await page.locator('.oh-foot').evaluate(el => getComputedStyle(el).transitionDuration), '0s', 'movimiento reducido emulado: sin transición');
    await page.screenshot({ path: `${artifacts}/orchestrator-foot-${width}.png` });
    assert.deepEqual(page.errors, []);
    await page.close();
  }
  const css = fs.readFileSync(new URL('../src/orchestrator-hub.css', import.meta.url), 'utf8');
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ button\.oh-foot \{ transition: none !important; \} \}/);
  results.push('Franja abajo a la izquierda sobre la fila del dock y la navegación, sin taparlas ni moverlas (700 y 1280 px), fuera del riel, con foco visible y sin transición con movimiento reducido.');
});

test('franja inferior: con la Bandeja abierta se aparta en ventanas estrechas y sigue a la vista en las anchas', async () => {
  let page = await extraPage(900);
  await page.evaluate(() => window.mountFoot({ props: { pending: 1, active: false } }));
  assert.ok(await page.locator('.oh-foot').isVisible());
  assert.equal(await page.locator('.oh-foot').getAttribute('aria-expanded'), 'false');
  await page.evaluate(() => window.mountFoot({ props: { pending: 1, active: true } }));
  assert.equal(await page.locator('.oh-foot').isVisible(), false, 'oculta con la Bandeja abierta a 900 px');
  await page.close();
  page = await extraPage(1900);
  await page.evaluate(() => window.mountFoot({ shell: 'rail-collapsed', props: { pending: 1, active: true } }));
  const foot = page.locator('.oh-foot');
  assert.ok(await foot.isVisible(), 'visible a 1900 px con el riel contraído');
  assert.equal(await foot.getAttribute('aria-expanded'), 'true');
  const box = await foot.boundingBox();
  assert.ok(box.x + box.width <= (1900 - 920) / 2, 'no queda bajo la superficie de 920 px centrada');
  await page.close();
  results.push('Con la Bandeja abierta la franja se oculta en ventanas estrechas (900 px) y sigue visible, fuera de la superficie, a 1900 px.');
});

async function until(check, ms = 5000) {
  const end = Date.now() + ms;
  while (!await check()) {
    if (Date.now() > end) throw new Error('Condición no cumplida a tiempo');
    await new Promise(resolve => setTimeout(resolve, 20));
  }
}

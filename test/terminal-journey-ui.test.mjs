import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { chromium } from 'playwright';

// Rendered acceptance of the plan strip (TerminalJourney) and the one-line panel bands (SessionBand) with their real CSS in
// headless Chromium (esbuild stdin bundle + page.setContent, no fixture file, no HTTP server). Data: SYNTHETIC runs and plans
// passed through the real terminalJourney(). It does not prove ChatCard/TerminalPanel mounting nor a human visual approval.
// Screenshots go outside the Git tree.
const artifacts = '/tmp/phantom-terminal-journey';
const results = [], measurements = [];
let browser, bundle;

const contents = `
import React from 'react';
import { createRoot } from 'react-dom/client';
import TerminalJourney, { SessionBand } from './src/components/TerminalJourney.jsx';
import { terminalJourney } from './src/hooks/terminal-journey.mjs';
import './src/styles.css';
import './src/studio.css';
import './src/canvas-ui.css';
import './src/chat.css';
import './src/terminal.css';
const NOW = Date.parse('2026-11-26T12:00:00Z');
const at = seconds => new Date(NOW - seconds * 1000).toISOString();
let root;
const mount = (width, element) => {
  const host = document.getElementById('fixture');
  host.style.width = width + 'px';
  root = createRoot(host);
  root.render(<div className="pt-journey">{element}</div>);
};
window.mountJourney = ({ width, phase, round = 0, blocker = null, plan = null, role }) => {
  const run = phase && { taskId: 'synthetic-0002', phase, activity: phase === 'blocked' ? '' : 'edit · test/synthetic-journey.test.mjs', startedAt: at(300), lastEventAt: at(12), elapsedMs: 300000, idleMs: 12000, round, children: { done: 0, total: 0, items: [] }, stalled: false, looping: false, log: [], blocker, observedAt: at(12) };
  const view = terminalJourney({ node: { id: 'synthetic', data: { agent: run ? { status: 'working', run } : {}, ...(plan ? { plan } : {}), ...(role ? { role } : {}) } }, now: NOW });
  mount(width, <TerminalJourney view={view} hideStatus />);
};
window.mountBand = ({ width, tone, lead, text, action }) => mount(width, <SessionBand tone={tone} lead={lead} text={text}>{action && <button type="button" className="tj-band-action">{action}</button>}</SessionBand>);
window.colorOf = token => { const el = document.createElement('i'); el.style.background = 'var(' + token + ')'; document.body.append(el); const value = getComputedStyle(el).backgroundColor; el.remove(); return value; };
`;

before(async () => {
  await mkdir(artifacts, { recursive: true });
  bundle = await build({ stdin: { contents, resolveDir: process.cwd(), loader: 'jsx', sourcefile: 'terminal-journey-entry.jsx' }, bundle: true, write: false, outdir: `${artifacts}/bundle`, format: 'iife', platform: 'browser', define: { 'process.env.NODE_ENV': '"test"' }, loader: { '.woff2': 'dataurl', '.woff': 'dataurl', '.png': 'dataurl', '.svg': 'dataurl', '.jpg': 'dataurl', '.webp': 'dataurl' } });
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
  await writeFile(`${artifacts}/terminal-journey-verification.md`, [
    '# Verificación renderizada de la franja de plan y las bandas', '',
    `Generado por \`node --test test/terminal-journey-ui.test.mjs\` el ${new Date().toISOString()}.`,
    'TerminalJourney y SessionBand productivos con su CSS real, Chromium headless, bundle esbuild y page.setContent. Datos sintéticos. No acredita el montaje en ChatCard/TerminalPanel ni aprobación visual humana.', '',
    '## Aceptaciones observadas', ...(results.length ? results.map(result => `- ${result}`) : ['Ninguna aceptación completada. Este informe no acredita éxito.']), '',
    '## Geometría', '| Escenario | Ancho | Overflow horizontal px |', '| --- | ---: | ---: |', ...measurements.map(m => `| ${m.scenario} | ${m.width} | ${m.overflow} |`), '',
  ].join('\n'));
});

const BLOCKER = { category: 'budget', autonomy: 'human', summary: 'Se agotó el presupuesto sintético tras dos rondas.', remedy: 'Amplía el presupuesto del encargo sintético.', commands: ['node scripts/synthetic.mjs retry synthetic-0002'], retryAt: '' };
const PLAN = { phases: [{ key: 'a', title: 'Explorar', status: 'done', taskId: 'task_a1f3' }, { key: 'b', title: 'Limpiar', status: 'blocked', taskId: 'task_c311', note: 'Espera tu permiso' }, { key: 'c', title: 'Verificar', status: 'pending' }] };
const TWELVE = { phases: ['Explorar', 'Inventario', 'Tokens', 'Cabecera', 'Plan', 'Hilo', 'Compositor', 'Zoom', 'Estados', 'Pruebas', 'Capturas', 'Integrar'].map((title, index) => ({ key: `p${index}`, title, status: index < 6 ? 'done' : index === 6 ? 'running' : 'pending' })) };
const QUEUE = { phases: [{ key: 'a', title: 'feat/sesion', status: 'done' }, { key: 'b', title: 'fix/terminal-resize', status: 'running', note: 'Corriendo los checks de integración' }, { key: 'c', title: 'fix/scroll', status: 'blocked', note: 'Conflicto en src/terminal.css' }, { key: 'd', title: 'docs/v3', status: 'pending' }] };
const SCENARIOS = {
  checks: { phase: 'checks' },
  repair: { phase: 'repair', round: 1 },
  blocked: { phase: 'blocked', round: 2, blocker: BLOCKER },
  unknown: { phase: 'blocked', round: 1, blocker: { category: 'invented', autonomy: 'invented', summary: 'Motivo sintético.', remedy: '', commands: [], retryAt: '' } },
  plan: { plan: PLAN },
  twelve: { plan: TWELVE },
  queue: { plan: QUEUE, role: 'orchestrator' },
};

async function render(scenario, width, { motion = 'reduce', band = null } = {}) {
  const page = await browser.newPage({ viewport: { width: 1000, height: 600 }, reducedMotion: motion });
  page.setDefaultTimeout(7000);
  const errors = [], requests = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => { requests.push(route.request().url()); return route.abort(); });
  await page.setContent('<!doctype html><html lang="es"><head><meta charset="utf-8"></head><body class="app-shell"><div id="fixture"></div></body></html>');
  await page.addStyleTag({ content: bundle.outputFiles.find(file => file.path.endsWith('.css')).text });
  await page.addStyleTag({ content: 'body.app-shell { margin: 0; min-width: 0; display: block; } #fixture { box-sizing: border-box; max-width: 100%; }' });
  await page.addScriptTag({ content: bundle.outputFiles.find(file => file.path.endsWith('.js')).text });
  if (band) await page.evaluate(options => window.mountBand(options), { ...band, width });
  else await page.evaluate(options => window.mountJourney(options), { ...SCENARIOS[scenario], width });
  await page.locator(band ? '.tj-band' : '.tj').waitFor();
  page.check = () => { assert.deepEqual(errors, []); assert.deepEqual(requests, [], 'Render estrictamente offline'); };
  return page;
}
const box = async locator => (await locator.boundingBox());
const marks = page => page.locator('.tj-ticks > i').evaluateAll(list => list.map(el => ({ s: el.dataset.s, title: el.title, background: getComputedStyle(el).backgroundColor, animation: getComputedStyle(el).animationName })));
const strip = page => page.locator('.tj').evaluate(el => {
  const s = getComputedStyle(el);
  return { height: el.getBoundingClientRect().height, borders: ['Top', 'Right', 'Bottom', 'Left'].map(side => s[`border${side}Width`]), hairline: [s.backgroundImage, s.backgroundSize, s.backgroundPosition], overflow: el.scrollWidth - el.clientWidth, buttons: el.querySelectorAll('button, details, summary, [aria-expanded]').length };
});
const color = (page, token) => page.evaluate(token => window.colorOf(token), token);

test('en reparación la franja es una sola fila de 32 px con rótulo, fase actual, nota, marcas y recuento a 880 px', async () => {
  const page = await render('repair', 880);
  const bar = await strip(page);
  assert.equal(bar.height, 32);
  assert.equal(await page.locator('.tj-label').innerText(), 'Encargo');
  assert.equal(await page.locator('.tj-current').textContent(), 'Fase 3 de 4 · Reparación · ronda 1');
  assert.equal(await page.locator('.tj-note').textContent(), ' · ronda 1');
  assert.equal(await page.locator('.tj-note').evaluate(el => getComputedStyle(el).color), await page.evaluate(() => { const el = document.createElement('i'); el.style.color = 'var(--ink-3)'; document.body.append(el); const value = getComputedStyle(el).color; el.remove(); return value; }));
  assert.deepEqual((await marks(page)).map(mark => mark.s), ['done', 'done', 'running', 'pending']);
  assert.equal(await page.locator('.tj-count').innerText(), '2/4');
  assert.equal(await page.locator('.tj-ticks').getAttribute('aria-label'), '2 de 4 fases hechas');
  // La palabra de estado vive en la cabecera; en la franja queda solo para lectores de pantalla.
  assert.equal(await page.locator('.tj-status').textContent(), 'Reparando');
  assert.match(await page.locator('.tj-status').getAttribute('class'), /\btj-sr\b/);
  assert.equal(await page.locator('.tj').getAttribute('data-tone'), 'working');
  const rows = new Set(await page.locator('.tj > :not(.tj-sr)').evaluateAll(list => list.map(el => Math.round(el.getBoundingClientRect().top + el.getBoundingClientRect().height / 2))));
  assert.equal(rows.size, 1, 'rótulo, fase, marcas y recuento en la misma línea');
  await page.screenshot({ path: `${artifacts}/reparacion-880.png` });
  page.check();
  await page.close();
  results.push('Reparación a 880 px: franja de 32 px, «Encargo · Fase 3 de 4 · Reparación · ronda 1», marcas hecha·hecha·en curso·pendiente y «2/4»');
});

test('cada marca mide 14 × 4 px, separadas 3 px, y su color dice su estado; hairline sin borde y nada se despliega', async () => {
  const page = await render('checks', 880);
  const sizes = await page.locator('.tj-ticks > i').evaluateAll(list => list.map(el => { const r = el.getBoundingClientRect(); return [r.width, r.height, r.left]; }));
  assert.equal(sizes.length, 3);
  for (const [width, height] of sizes) assert.ok(Math.abs(width - 14) < .01 && Math.abs(height - 4) < .01, `marca ${width} × ${height}`);
  for (let index = 1; index < sizes.length; index++) assert.ok(Math.abs(sizes[index][2] - (sizes[index - 1][2] + 14) - 3) < .01, 'separación de 3 px');
  const found = await marks(page);
  assert.deepEqual(found.map(mark => mark.s), ['done', 'running', 'pending']);
  assert.deepEqual(found.map(mark => mark.background), [await color(page, '--muted'), await color(page, '--ink'), await color(page, '--surface-3')]);
  const bar = await strip(page);
  assert.deepEqual(bar.borders, ['0px', '0px', '0px', '0px']);
  assert.match(bar.hairline[0], /^linear-gradient/, 'la hairline superior es un fondo, no un borde');
  assert.deepEqual(bar.hairline.slice(1), ['100% 1px', '0% 0%']);
  assert.equal(bar.buttons, 0, 'sin Detalles ni plan desplegable');
  assert.equal(await page.locator('.tj-count').evaluate(el => getComputedStyle(el).fontFamily), await page.evaluate(() => { const el = document.createElement('code'); el.style.font = 'var(--t-code)'; document.body.append(el); const family = getComputedStyle(el).fontFamily; el.remove(); return family; }));
  await page.screenshot({ path: `${artifacts}/checks-880.png` });
  page.check();
  await page.close();
  results.push('Checks a 880 px: marcas de 14 × 4 px separadas 3 px (hecha --muted, en curso --ink, pendiente --surface-3), recuento en mono, hairline como fondo de 1 px sin borde y ningún control desplegable');
});

test('lo bloqueado es ámbar y lo fallido rojo; cada marca nombra fase · estado · encargo · nota', async () => {
  const page = await render('plan', 880);
  assert.equal(await page.locator('.tj-label').innerText(), 'Plan');
  assert.equal(await page.locator('.tj-current').textContent(), 'Fase 2 de 3 · Limpiar · Espera tu permiso');
  const found = await marks(page);
  assert.deepEqual(found.map(mark => mark.s), ['done', 'blocked', 'pending']);
  assert.equal(found[1].background, await color(page, '--attention'));
  assert.deepEqual(found.map(mark => mark.title), ['Explorar · Hecha · task_a1f3', 'Limpiar · Bloqueada · task_c311 · Espera tu permiso', 'Verificar · Pendiente']);
  page.check();
  await page.close();
  const failed = await render('blocked', 880);
  const ended = await marks(failed);
  assert.deepEqual(ended.map(mark => mark.s), ['done', 'done', 'done', 'failed']);
  assert.equal(ended[3].background, await color(failed, '--danger'));
  assert.match(ended[2].title, /^Reparación · Hecha · 2 rondas$/);
  assert.equal(await failed.locator('.tj-current').textContent(), 'Fase 4 de 4 · Bloqueado · Presupuesto agotado');
  await failed.screenshot({ path: `${artifacts}/bloqueado-880.png` });
  failed.check();
  await failed.close();
  results.push('Plan con una fase bloqueada (ámbar) y encargo bloqueado por Phantom (rojo); el title de cada marca dice fase · estado · encargo · nota');
});

test('el bloqueo no se repite en la franja: su motivo y sus acciones quedan para RunProgress', async () => {
  for (const scenario of ['blocked', 'unknown']) {
    const page = await render(scenario, 880);
    const all = await page.locator('.tj').textContent();
    assert.doesNotMatch(all, /Se agotó el presupuesto sintético|Motivo sintético|Amplía el presupuesto|node scripts\/synthetic\.mjs/);
    const visible = await page.locator('.tj').evaluate(el => [...el.children].filter(child => !child.classList.contains('tj-sr')).map(child => child.textContent).join(' '));
    assert.equal((visible.match(/Bloqueo sin clasificar|Presupuesto agotado/g) || []).length, 1, 'el título del bloqueo se ve una sola vez');
    assert.equal(await page.locator('.tj').getAttribute('aria-label'), 'Encargo');
    page.check();
    await page.close();
  }
  results.push('Bloqueado (presupuesto y sin clasificar): la franja dice la fase y el título una sola vez; motivo, remedio y comandos no se duplican');
});

test('con doce fases las marcas se reparten el ancho y la franja no crece a 400 px', async () => {
  const page = await render('twelve', 400);
  const bar = await strip(page);
  assert.equal(bar.height, 32);
  assert.equal(bar.overflow, 0);
  const ticks = await page.locator('.tj-ticks > i').evaluateAll(list => list.map(el => { const r = el.getBoundingClientRect(); return { top: Math.round(r.top), width: r.width }; }));
  assert.equal(ticks.length, 12);
  assert.equal(new Set(ticks.map(tick => tick.top)).size, 1, 'las doce marcas en una línea');
  assert.ok(ticks.every(tick => tick.width > 0 && tick.width <= 14), 'cada marca cede ancho, ninguna pasa de 14 px');
  const width = (await box(page.locator('.tj-ticks'))).width, total = (await box(page.locator('.tj'))).width;
  assert.ok(width <= total * .4 + 1, `marcas ${width} de ${total}`);
  assert.equal(await page.locator('.tj-count').innerText(), '6/12');
  assert.equal(await page.locator('.tj-current').textContent(), 'Fase 7 de 12 · Compositor');
  await page.screenshot({ path: `${artifacts}/doce-fases-400.png` });
  page.check();
  await page.close();
  results.push('Plan de doce fases a 400 px: 32 px de alto, doce marcas en una línea dentro del 40 % del ancho y «6/12»');
});

test('el orquestador rotula su cola y lo en curso late solo sin «reducir movimiento»', async () => {
  const page = await render('queue', 880, { motion: 'no-preference' });
  assert.equal(await page.locator('.tj-label').innerText(), 'Cola');
  assert.equal(await page.locator('.tj-current').textContent(), 'Fase 2 de 4 · fix/terminal-resize · Corriendo los checks de integración');
  const live = await marks(page);
  assert.deepEqual(live.map(mark => mark.s), ['done', 'running', 'blocked', 'pending']);
  assert.equal(live[1].animation, 'tj-pulse');
  assert.ok(live.filter(mark => mark.s !== 'running').every(mark => mark.animation === 'none'));
  page.check();
  await page.close();
  const still = await render('queue', 880);
  assert.ok((await marks(still)).every(mark => mark.animation === 'none'), 'con movimiento reducido nada late');
  still.check();
  await still.close();
  results.push('Orquestador: rótulo «Cola», rama en curso con su nota; la marca en curso late y queda quieta con movimiento reducido');
});

test('franja sin overflow horizontal y siempre de 32 px a 260, 320 y 880 px', async () => {
  for (const scenario of ['repair', 'blocked', 'queue']) for (const width of [260, 320, 880]) {
    const page = await render(scenario, width);
    const overflow = await page.evaluate(() => {
      const panel = document.querySelector('.pt-journey');
      return Math.max(0, panel.scrollWidth - panel.clientWidth, document.documentElement.scrollWidth - document.documentElement.clientWidth);
    });
    measurements.push({ scenario, width, overflow });
    assert.equal(overflow, 0, `${scenario} a ${width} px`);
    const bar = await strip(page);
    assert.equal(bar.height, 32, `${scenario} a ${width} px`);
    const current = await page.locator('.tj-current').evaluate(el => ({ clipped: el.scrollWidth > el.clientWidth, ellipsis: getComputedStyle(el).textOverflow }));
    assert.equal(current.ellipsis, 'ellipsis');
    if (width === 260) assert.ok(current.clipped, 'a 260 px la fase se corta con puntos suspensivos, no salta de línea');
    assert.equal(await page.locator('.tj-count').isVisible(), true, 'el recuento nunca se pierde');
    await page.screenshot({ path: `${artifacts}/${scenario}-${width}.png` });
    page.check();
    await page.close();
  }
  results.push('Sin overflow horizontal a 260, 320 y 880 px (reparación, bloqueado y cola): 32 px de alto, la fase trunca con elipsis y el recuento sigue visible');
});

test('las bandas ocupan una línea de 32 px con icono de 14 px, texto que trunca y una acción fantasma de 28 px', async () => {
  const BANDS = {
    offline: { tone: 'offline', lead: 'Sin conexión con el host.', text: 'Lo visible se conserva hasta recuperar la conexión.' },
    error: { tone: 'error', lead: 'No se pudieron instalar las dependencias.', text: 'La terminal y el agente ya están disponibles.', action: 'Reintentar' },
    info: { tone: 'info', lead: 'Continuación abierta', text: 'en «Continuación: Explorar grafo de ramas». Este historial queda en solo lectura.', action: 'Ir a la terminal' },
  };
  for (const [name, band] of Object.entries(BANDS)) for (const width of [260, 420]) {
    const page = await render(null, width, { band });
    const shape = await page.locator('.tj-band').evaluate(el => {
      const s = getComputedStyle(el), icon = el.querySelector('svg').getBoundingClientRect(), text = el.querySelector('span');
      return { height: el.getBoundingClientRect().height, border: s.borderTopWidth, hairline: [s.backgroundImage, s.backgroundSize], role: el.getAttribute('role'), icon: [icon.width, icon.height], clipped: text.scrollWidth > text.clientWidth, overflow: el.scrollWidth - el.clientWidth, iconColor: getComputedStyle(el.querySelector('svg')).color };
    });
    assert.equal(shape.height, 32, `${name} ${width}`);
    assert.equal(shape.border, '0px');
    assert.match(shape.hairline[0], /^linear-gradient/);
    assert.equal(shape.hairline[1], '100% 1px');
    assert.equal(shape.role, 'status');
    assert.deepEqual(shape.icon, [14, 14]);
    assert.equal(shape.overflow, 0, `${name} ${width}: sin overflow`);
    if (width === 260) assert.ok(shape.clipped, `${name}: el texto trunca a 260 px`);
    if (name === 'error') assert.equal(shape.iconColor, await page.evaluate(() => { const el = document.createElement('i'); el.style.color = 'var(--danger)'; document.body.append(el); const value = getComputedStyle(el).color; el.remove(); return value; }));
    if (band.action) {
      const action = await page.getByRole('button', { name: band.action }).evaluate(el => { const s = getComputedStyle(el); return { height: el.getBoundingClientRect().height, background: s.backgroundColor, border: s.borderTopWidth }; });
      assert.deepEqual(action, { height: 28, background: 'rgba(0, 0, 0, 0)', border: '0px' });
    }
    await page.screenshot({ path: `${artifacts}/banda-${name}-${width}.png` });
    page.check();
    await page.close();
  }
  results.push('Bandas (sin conexión, dependencias, solo lectura) a 260 y 420 px: 32 px, hairline como fondo de 1 px, icono de 14 px, texto truncado y acción fantasma de 28 px');
});

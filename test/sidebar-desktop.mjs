import { _electron as electron } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { killElectronGroup } from './support/electron-process.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temp = await fs.mkdtemp('/tmp/opencode/phantom-sidebar-');
const folder = path.join(temp, 'Proyecto de desarrollo');
await fs.mkdir(folder);
const env = { ...process.env, DISPLAY: process.env.DISPLAY || ':1', PHANTOM_WORKSPACE_HOME: path.join(temp, 'profile'), SHELL: '/bin/sh' };
delete env.ELECTRON_RUN_AS_NODE;
delete env.PHANTOM_RENDERER_URL;
const app = await electron.launch({ executablePath: path.join(root, 'node_modules/electron/dist/electron'), args: [root], cwd: root, env, timeout: 20000 });
const page = await app.firstWindow();
page.setDefaultTimeout(10000);
const errors = [];
page.on('pageerror', e => errors.push(e.message));
const invoke = (method, payload = {}) => page.evaluate(([m, p]) => window.phantom.invoke(m, p), [method, payload]);
let host;
try {
  await page.locator('.app-shell').waitFor();
  host = (await invoke('system.info')).pid;
  await invoke('workspace.open', { path: folder });
  const workspaceId = (await invoke('state.get')).activeWorkspaceId;
  const terminal = await invoke('node.create', { workspaceId, type: 'terminal', title: 'Revisar navegación', x: 330, y: 120, width: 640, height: 600, data: {} });
  const { session } = await invoke('terminal.create', { workspaceId, nodeId: terminal.id, cols: 80, rows: 24 });
  await invoke('node.update', { workspaceId, id: terminal.id, patch: { data: { sessionId: session.id } } });
  for (const title of ['Contexto del proyecto', 'Decisiones de arquitectura y continuidad del desarrollo con un nombre muy largo']) {
    await invoke('node.create', { workspaceId, type: 'note', title, x: 1020, y: 120, width: 320, height: 300, data: { text: 'Contenido sintético para verificar navegación.' } });
  }
  await page.reload();
  await page.locator('.xterm').waitFor();
  const resize = async (width, height) => {
    await app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0].setContentSize(w, h), [width, height]);
    await page.waitForTimeout(400);
  };
  await resize(1520, 980);
  if (process.env.SIDEBAR_BASELINE) {
    await page.screenshot({ path: path.join(temp, 'before.png') });
  } else {
    const rail = page.locator('.project-rail');
    assert.equal(await rail.locator('.rail-panel-group').count(), 2);
    assert.equal(await rail.getByRole('navigation', { name: 'Sesiones' }).locator('.rail-panel-row').count(), 1);
    // Sistema v3: «En el mapa» starts folded with its count and opens on demand.
    const mapToggle = rail.getByRole('button', { name: 'En el mapa: 2 paneles', exact: true });
    assert.equal(await mapToggle.getAttribute('aria-expanded'), 'false');
    assert.equal(await rail.locator('#rail-map-list .rail-panel-row').count(), 0);
    await mapToggle.click();
    assert.equal(await mapToggle.getAttribute('aria-expanded'), 'true');
    assert.equal(await rail.getByRole('navigation', { name: 'En el mapa' }).locator('.rail-panel-row').count(), 2);
    for (const resource of await rail.locator('#rail-map-list .rail-panel-row').all()) assert.ok(Math.abs((await resource.boundingBox()).height - 32) <= 1 / 64, 'Map rows are 32px');
    assert.ok(Math.abs((await rail.boundingBox()).width - 272) <= 1 / 64);
    // Sistema v3, entrega 3: one 52px head block — square mark, name over space — with two buttons.
    assert.equal(await rail.locator('.rail-head > .project-switcher + .rail-spaces').count(), 1);
    assert.equal(await rail.locator('.rail-head-separator').count(), 0);
    assert.doesNotMatch(await rail.locator('.rail-head').innerText(), /Phantom\s*Workspace/);
    const head = await rail.locator('.rail-head').boundingBox();
    assert.ok(Math.abs(head.height - 52) <= 1 / 64, 'The head is one 52px block');
    const mark = rail.locator('.project-switcher > summary > .project-initials');
    const markBox = await mark.boundingBox();
    assert.ok(Math.abs(markBox.width - 24) <= 1 / 64 && Math.abs(markBox.height - 24) <= 1 / 64, 'Head mark is 24px');
    assert.equal(await mark.evaluate(el => getComputedStyle(el).borderRadius), '6px', 'The mark is a rounded square');
    assert.equal(await mark.innerText(), 'PD', 'Two initials from the project name');
    assert.equal(await mark.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight), true, 'Initials never leave the mark');
    const [nameBox, spaceBox] = [await rail.locator('.project-switcher > summary strong').boundingBox(), await rail.locator('.space-switcher-trigger').boundingBox()];
    assert.ok(spaceBox.y >= nameBox.y + nameBox.height - 1, 'The space sits under the name');
    assert.ok(Math.abs(spaceBox.x + 4 - nameBox.x) <= 1, 'Name and space share the titles\' x');
    // Two functions, two buttons: the name opens projects, the space line opens spaces.
    await rail.locator('.space-switcher-trigger').click();
    await rail.getByRole('navigation', { name: 'Espacios' }).waitFor();
    assert.equal(await rail.locator('.project-switcher > summary').getAttribute('aria-expanded'), 'false');
    await page.keyboard.press('Escape');
    // «Buscar» and «Bandeja» are the two 36px rows under the head, on the list's axis.
    assert.equal(await rail.locator('.rail-head + .rail-actions > .rail-search + .oh-rail').count(), 1, 'Buscar and Bandeja follow the head');
    for (const action of await rail.locator('.rail-actions > .rail-action').all()) assert.ok(Math.abs((await action.boundingBox()).height - 36) <= 1 / 64, 'Action rows are 36px');
    // The heading holds the count and the «Estado | Proyecto» segmented, no search.
    const grouping = rail.getByRole('radiogroup', { name: 'Agrupar sesiones' });
    assert.equal(await rail.locator('.rail-heading button').count(), 2, 'Only the two grouping options live in the heading');
    assert.deepEqual(await grouping.getByRole('radio').allInnerTexts(), ['Estado', 'Proyecto']);
    assert.equal(await grouping.getByRole('radio', { name: 'Estado' }).getAttribute('aria-checked'), 'true');
    assert.ok(Math.abs((await grouping.boundingBox()).height - 28) <= 1 / 64, 'The segmented track is 28px');
    assert.match(await rail.locator('.rail-heading > span').innerText(), /^1 sesión$/);
    const row = rail.locator('.rail-session-row').first();
    // Sistema v3: a session at rest is one 36px line on the shared 24px icon axis.
    assert.notEqual(await row.getAttribute('data-state'), 'attention');
    assert.ok(Math.abs((await row.boundingBox()).height - 36) <= 1 / 64);
    assert.ok(Math.abs((await row.locator('.rail-agent-mark').boundingBox()).width - 24) <= 1 / 64);
    assert.ok(Math.abs((await row.locator('.rail-agent-mark svg').boundingBox()).width - 16) <= 1 / 64);
    assert.equal(await rail.locator('.rail-session-dot, .rail-session-status, .rail-session-flag').count(), 0);
    const axis = await rail.locator('.rail-panels .rail-panel-row').evaluateAll(rows => rows.map(el => {
      const mark = el.querySelector('.rail-agent-mark').getBoundingClientRect(), text = el.querySelector('.rail-panel-label').getBoundingClientRect();
      return { center: mark.left + mark.width / 2, text: text.left, nested: !!el.closest('.rail-session-resources') };
    }).filter(item => !item.nested));
    for (const item of axis) assert.ok(Math.abs(item.center - axis[0].center) <= 1 / 64 && Math.abs(item.text - axis[0].text) <= 1 / 64, 'Marks share one centre and titles one x');
    const rest = await row.boundingBox();
    await row.locator('button').first().hover(); await page.mouse.down();
    assert.deepEqual(await row.boundingBox(), rest, 'Press keeps the full rectangular row still');
    assert.equal(await row.evaluate(el => getComputedStyle(el).borderRadius), '6px');
    await page.mouse.up();
    await rail.getByTitle('Revisar navegación · Ver en el mapa', { exact: true }).click();
    await page.locator('.canvas-node.selected').waitFor();
    const screen = await page.locator('.xterm-screen').elementHandle();
    await rail.getByRole('button', { name: 'Enfocar Revisar navegación', exact: true }).click();
    await page.locator('.canvas-node.focused').waitFor();
    await rail.getByRole('button', { name: 'Ver todo el mapa' }).click();
    await page.locator('.canvas-node.focused').waitFor({ state: 'detached' });
    assert.ok(await screen.evaluate(el => el.isConnected), 'Navigation preserves terminal instance');
    // «Proyecto»: the open project goes first and unfolded with its live row; the choice is remembered.
    await grouping.getByRole('radio', { name: 'Proyecto' }).click();
    const projectNode = rail.getByRole('button', { name: /^Proyecto de desarrollo: 1 sesión/ });
    assert.equal(await projectNode.getAttribute('aria-expanded'), 'true');
    assert.ok(Math.abs((await projectNode.boundingBox()).height - 40) <= 1 / 64, 'Project heads are 40px');
    assert.equal(await rail.getByRole('navigation', { name: 'Sesiones' }).locator('.rail-project-list .rail-session-row').count(), 1);
    assert.equal(await page.evaluate(() => localStorage.getItem('phantom.rail.grouping')), 'project');
    await grouping.getByRole('radio', { name: 'Estado' }).click();
    assert.equal(await rail.locator('.rail-project').count(), 0);
    // «Buscar» opens the same panel index as the header button and its shortcut.
    await rail.locator('.rail-search').click();
    await page.locator('.panel-index-button.active').waitFor();
    await page.keyboard.press('Escape');
    await page.locator('.panel-index-button.active').waitFor({ state: 'detached' });
    await rail.locator('.project-switcher > summary').click();
    await rail.getByRole('navigation', { name: 'Proyectos recientes' }).waitFor();
    await rail.locator('.project-switcher > summary').click();
    await page.screenshot({ path: path.join(temp, 'desktop.png') });
    // Pie v3: the host row opens «Uso y conexión» as a 320px column against the rail's right edge.
    const host = rail.locator('.rail-bottom .rail-host');
    assert.equal(await rail.locator('.rail-system').evaluate(el => Math.round(el.getBoundingClientRect().height)), 36);
    await host.click();
    const side = rail.getByRole('region', { name: 'Uso y conexión' });
    await side.waitFor();
    const [railBox, sideBox] = [await rail.boundingBox(), await side.boundingBox()];
    assert.ok(Math.abs(sideBox.x - (railBox.x + railBox.width)) <= 1 && Math.round(sideBox.width) === 320 && sideBox.height <= railBox.height + 1, 'Detail sits beside the rail');
    assert.equal(await host.getAttribute('aria-expanded'), 'true');
    await page.keyboard.press('Escape');
    await side.waitFor({ state: 'detached' });
    assert.equal(await host.evaluate(el => document.activeElement === el), true, 'Esc returns focus to the host row');
    for (const [width, height] of [[1100, 760], [1000, 600]]) {
      await resize(width, height);
      const bottom = await rail.locator('.rail-bottom').boundingBox();
      assert.ok(bottom.y + bottom.height <= height, 'Utilities stay within the window');
      assert.ok(await rail.locator('.rail-panel-scroll').evaluate(el => el.clientHeight > 40), 'Panel navigation retains usable space');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      assert.equal(await rail.locator('.rail-session-row').first().evaluate(el => el.querySelector('.rail-panel-label').getBoundingClientRect().right <= el.getBoundingClientRect().right + 1
        && document.getElementById(el.querySelector('button').getAttribute('aria-describedby'))?.textContent.includes('·')), true, 'Title stays inside the row and the state remains available to assistive tech');
      await page.screenshot({ path: path.join(temp, `desktop-${width}.png`) });
    }
    await rail.getByRole('button', { name: 'Contraer barra lateral', exact: true }).click();
    await page.reload();
    await page.locator('.rail-collapsed').waitFor();
    // Collapsed: the project's 20px mark with one initial, centred in its button, which expands.
    const collapsedProject = page.locator('.rail-collapsed-project');
    const [pillBox, pillMark] = [await collapsedProject.boundingBox(), await collapsedProject.locator('.project-initials').boundingBox()];
    assert.ok(Math.abs(pillMark.width - 20) <= 1 / 64 && Math.abs(pillMark.height - 20) <= 1 / 64, 'Collapsed mark is 20px');
    assert.ok(Math.abs((pillMark.x + pillMark.width / 2) - (pillBox.x + pillBox.width / 2)) <= 1, 'Collapsed mark is centred');
    assert.equal(await collapsedProject.locator('.project-initials').innerText(), 'P');
    assert.match(await collapsedProject.getAttribute('aria-label'), /^Proyecto de desarrollo.* · Expandir barra lateral$/);
    await page.getByRole('button', { name: 'Expandir barra lateral', exact: true }).click();
    await page.locator('.rail-panel-group').first().waitFor();
    assert.deepEqual(errors, []);
  }
  console.log(JSON.stringify({ evidence: temp, errors, baseline: !!process.env.SIDEBAR_BASELINE }));
} finally {
  try { await app.close(); } finally { killElectronGroup(app.process()); }
  if (host) { try { process.kill(host, 'SIGTERM'); } catch {} }
}

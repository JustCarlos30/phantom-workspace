import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createTray, loadIcon, trayTooltip, traySize } from '../desktop/tray.mjs';

const read = file => readFile(new URL(`../${file}`, import.meta.url), 'utf8');

function doubles({ empty = false, missing = false, trayThrows = false } = {}) {
  const calls = { paths: [], resized: [], trays: [] };
  const image = { isEmpty: () => empty, resize(size) { calls.resized.push(size); return { resized: size }; } };
  const nativeImage = {
    createFromPath(file) { calls.paths.push(file); if (missing) throw new Error('ENOENT'); return image; },
  };
  class Tray {
    constructor(icon) {
      if (trayThrows) throw new Error('Bandeja no admitida');
      this.icon = icon; this.handlers = {}; this.destroyed = 0; calls.trays.push(this);
    }
    setToolTip(text) { this.tooltip = text; }
    on(event, handler) { this.handlers[event] = handler; }
    setContextMenu(menu) { this.menu = menu; }
    destroy() { this.destroyed += 1; }
  }
  const Menu = { buildFromTemplate: template => ({ template }) };
  return { calls, image, nativeImage, Tray, Menu };
}

test('desktop.notify lleva la cara de Titi como icono, cargada una vez y opcional', async () => {
  const source = await read('desktop/main.mjs');
  assert.match(source, /TITI_ICON = fileURLToPath\(new URL\('\.\.\/assets\/phantom-icon\.png'/);
  assert.match(source, /if \(notificationIcon === undefined\) notificationIcon = loadIcon\(nativeImage, TITI_ICON\)/);
  assert.match(source, /new Notification\(\{ title, body, silent: false, \.\.\.\(icon \? \{ icon \} : \{\}\) \}\)/);
  const { nativeImage, image } = doubles();
  assert.equal(loadIcon(nativeImage, '/x/phantom-icon.png'), image);
  assert.equal(loadIcon(doubles({ empty: true }).nativeImage, '/x.png'), null);
  assert.equal(loadIcon(doubles({ missing: true }).nativeImage, '/x.png'), null);
});

test('la bandeja se crea con el icono de Titi reescalado y el tooltip base', () => {
  const d = doubles();
  const tray = createTray({ ...d, iconPath: '/app/assets/phantom-icon.png', onOpen() {}, onQuit() {}, platform: 'linux' });
  assert.ok(tray);
  assert.deepEqual(d.calls.paths, ['/app/assets/phantom-icon.png']);
  assert.deepEqual(d.calls.resized, [{ width: 22, height: 22 }]);
  assert.equal(traySize('win32'), 16);
  assert.equal(d.calls.trays.length, 1);
  assert.deepEqual(d.calls.trays[0].icon, { resized: { width: 22, height: 22 } });
  assert.equal(d.calls.trays[0].tooltip, 'Phantom Workspace');
});

test('el tooltip añade cuántas sesiones te necesitan y vuelve al base sin pendientes', () => {
  assert.equal(trayTooltip(0), 'Phantom Workspace');
  assert.equal(trayTooltip(1), 'Phantom Workspace · 1 sesión te necesita');
  assert.equal(trayTooltip(3), 'Phantom Workspace · 3 sesiones te necesitan');
  const d = doubles();
  const tray = createTray({ ...d, iconPath: '/i.png', onOpen() {}, onQuit() {} });
  tray.setPending(2);
  assert.equal(d.calls.trays[0].tooltip, 'Phantom Workspace · 2 sesiones te necesitan');
  tray.setPending(0);
  assert.equal(d.calls.trays[0].tooltip, 'Phantom Workspace');
});

test('clic abre la ventana y el menú ofrece «Abrir Phantom Workspace» y «Salir»', () => {
  const d = doubles();
  let opened = 0, quitted = 0;
  const tray = createTray({ ...d, iconPath: '/i.png', onOpen: () => { opened += 1; }, onQuit: () => { quitted += 1; } });
  const native = d.calls.trays[0];
  native.handlers.click();
  assert.equal(opened, 1);
  const items = native.menu.template.filter(item => item.label);
  assert.deepEqual(items.map(item => item.label), ['Abrir Phantom Workspace', 'Salir']);
  items[0].click();
  assert.equal(opened, 2);
  items[1].click();
  assert.equal(quitted, 1);
  tray.destroy(); tray.destroy();
  assert.equal(native.destroyed, 1);
});

test('sin icono o sin soporte de bandeja no hay bandeja ni error', () => {
  const args = { iconPath: '/i.png', onOpen() {}, onQuit() {} };
  for (const options of [{ missing: true }, { empty: true }, { trayThrows: true }]) {
    const d = doubles(options);
    assert.equal(createTray({ ...d, ...args }), null);
    assert.equal(d.calls.trays.length, 0);
  }
});

test('main.mjs crea la bandeja tras ready, la destruye al salir y no cambia el cierre', async () => {
  const source = await read('desktop/main.mjs');
  const ready = source.split('app.whenReady().then(')[1];
  assert.match(ready, /tray = createTray\(\{ Tray, Menu, nativeImage, iconPath: TITI_ICON/);
  assert.match(source, /quitting = true;\n\s*tray\?\.destroy\(\);/);
  assert.match(source, /tray\?\.setPending\(payload\.count\)/);
  assert.match(source, /app\.on\('window-all-closed', \(\) => \{ if \(process\.platform !== 'darwin'\) app\.quit\(\); \}\);/);
});

test('index.html enlaza el favicon de Titi', async () => {
  const html = await read('index.html');
  assert.match(html, /<link rel="icon" type="image\/svg\+xml" href="\/assets\/phantom\.svg" \/>/);
});

test('el paquete incluye desktop/tray.mjs y el icono de Titi', async () => {
  const source = await read('scripts/package.mjs');
  const list = source.match(/ignore: \[(.*)\],/)[1];
  const patterns = [...list.matchAll(/\/(\^.*?)\/(?=,|$)/g)].map(match => new RegExp(match[1]));
  assert.ok(patterns.length >= 5);
  for (const file of ['/desktop/tray.mjs', '/desktop/main.mjs', '/assets/phantom-icon.png', '/assets/phantom.svg']) {
    assert.equal(patterns.some(pattern => pattern.test(file)), false, file);
  }
  assert.ok(patterns.some(pattern => pattern.test('/test/titi-system.test.mjs')));
});

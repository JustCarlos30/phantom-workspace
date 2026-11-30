import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('menus.css define la regla reutilizable de separador', () => {
  const css = read('src/menus.css');
  assert.match(css, /\.menu-separator/);
  assert.match(css, /\.menu-separator[^}]*height:\s*var\(--divider-width/s);
});

test('menú de proyectos del rail: buscador con receta de campo, filas de 36 px y actual seleccionado', () => {
  const css = read('src/menus.css');
  assert.match(css, /\.app-shell \.context-search \{[^}]*height: 32px;[^}]*border-radius: var\(--r-ctl\);[^}]*background: var\(--surface-2\); box-shadow: inset 0 0 0 1px var\(--hairline\)/);
  assert.match(css, /\.app-shell \.project-rail \.project-item \{ min-height: 36px; padding: 0 var\(--ds-space-2\); gap: var\(--ds-space-3\); \}/);
  assert.match(css, /\.app-shell \.project-rail \.project-item\.active \{ background: var\(--row-selected\)/);
  assert.match(css, /\.app-shell \.project-rail \.project-item small \{ font: var\(--t-micro\); font-family: var\(--mono\); \}/);
  assert.doesNotMatch(css, /usage-popover|usage-trigger/);
  const switcher = read('src/components/ProjectSwitcher.jsx');
  assert.match(switcher, /placeholder="Nombre o ruta…"/);
  assert.match(switcher, /<ProjectMark project=\{w\} small \/><span><strong>\{w\.name\}<\/strong><small id=\{`project-path-\$\{w\.id\}`\}>\{w\.path\}<\/small><\/span>/);
});

test('ChatCard renderiza separadores role=separator entre grupos de sus menús', () => {
  const jsx = ['src/components/ChatCard.jsx', 'src/components/chat/ChatPermissions.jsx', 'src/components/chat/ChatPickers.jsx', 'src/components/chat/ChatTools.jsx'].map(read).join('\n');
  const count = (jsx.match(/className="menu-separator" role="separator"/g) || []).length;
  assert.ok(count >= 3, `separadores encontrados: ${count}`);
  assert.match(jsx, /pc-models-list[\s\S]*menu-separator/);
  assert.match(jsx, /pc-effort-menu[\s\S]*menu-separator/);
});

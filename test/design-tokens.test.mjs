import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import './appearance-preferences.test.mjs';
import { ACCENTS, accentColor, defaults, normalizeAppearance } from '../src/hooks/useAppearance.js';

// The design system as constraints (DESIGN.md and docs/design-v2.md, E1–E5).
// Shared opaque material, one masked ring and an exact per-file edge budget.
// A failure names the file and the value; fix the CSS, or if the
// rule itself should change, change it here and in DESIGN.md together.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const walk = dir => readdirSync(dir, { withFileTypes: true }).flatMap(entry =>
  entry.isDirectory() ? walk(path.join(dir, entry.name)) : entry.name.endsWith('.css') ? [path.join(dir, entry.name)] : []);
const sheets = walk(path.join(root, 'src')).map(file => ({
  name: path.relative(root, file),
  css: readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''),
}));
const declarations = (css, property) => [...css.matchAll(new RegExp(`(?<![-\\w])${property}\\s*:([^;}]+)`, 'g'))]
  .map(match => match[1].replace('!important', '').trim());
const rootDeclarations = (css, property) => declarations(css.match(/:root\s*\{([^}]+)\}/)?.[1] || '', property);
const split = (value, separator) => {
  const out = []; let depth = 0, current = '';
  for (const ch of value) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === separator && depth === 0) { out.push(current.trim()); current = ''; } else current += ch;
  }
  return [...out, current.trim()].filter(Boolean);
};
// Opaque palette resolver: :root of canvas-ui.css first, then studio.css.
// Accepts opaque hex, var() and color-mix(in srgb, A, B N%); anything with
// alpha or transparency fails, so a plane can never be see-through.
const rootOf = name => sheets.find(sheet => sheet.name === name).css;
const rawToken = name => rootDeclarations(rootOf('src/canvas-ui.css'), `--${name}`)[0] || rootDeclarations(rootOf('src/studio.css'), `--${name}`)[0];
const colorOf = (value, depth = 0) => {
  assert.ok(depth < 12, `Circular colour ${value}`);
  value = value.trim();
  let match;
  if ((match = value.match(/^#([\da-f]{3})$/i))) return [...match[1]].map(v => parseInt(v + v, 16) / 255);
  if ((match = value.match(/^#([\da-f]{6})$/i))) return match[1].match(/../g).map(v => parseInt(v, 16) / 255);
  if ((match = value.match(/^var\(--([\w-]+)\)$/))) return tokenColor(match[1], depth + 1);
  if ((match = value.match(/^color-mix\(in srgb, (.+), (.+) (\d+(?:\.\d+)?)%\)$/))) {
    const a = colorOf(match[1], depth + 1), b = colorOf(match[2], depth + 1), t = Number(match[3]) / 100;
    return a.map((v, i) => v * (1 - t) + b[i] * t);
  }
  assert.fail(`Not an opaque colour: ${value}`);
};
const tokenColor = (name, depth = 0) => {
  const value = rawToken(name);
  assert.ok(value, `Declared opaque palette token --${name}`);
  return colorOf(value, depth);
};
const relativeLuminance = values => values.map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
  .reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
const hexOf = values => `#${values.map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}`;
// Sistema v3 (DESIGN.md, 2026-11-30): canvas, well and object planes.
const BLACKS = { bg: '#0a0a0a', well: '#0f0f0f', surface: '#141414' };

test('radii come from the three shapes', () => {
  const allowed = /^(var\(--r-(mark|ctl|row|group|obj|isle|pill)\)|var\(--voice-bar-radius\)|0|50%|inherit|\d*\.?\d+em|calc\(var\(--r-(mark|ctl|obj|isle)\) (- 1px|\* var\(--ov(, 1)?\))\))$/;
  const bad = [];
  for (const { name, css } of sheets)
    for (const value of declarations(css, 'border(?:-[a-z]+)*-radius'))
      for (const part of split(value, ' '))
        if (!allowed.test(part)) bad.push(`${name}: border-radius ${value}`);
  assert.deepEqual(bad, [], 'Use --r-ctl (control), --r-obj (object) or --r-isle (island); --r-mark and --r-pill for marks and chips.');
  const canvas = sheets.find(sheet => sheet.name === 'src/canvas-ui.css').css;
  for (const name of ['obj', 'isle']) assert.equal(rootDeclarations(canvas, `--r-${name}`)[0], '10px');
  for (const name of ['ctl', 'row']) assert.equal(rootDeclarations(canvas, `--r-${name}`)[0], '6px');
  assert.equal(rootDeclarations(canvas, '--r-mark')[0], '4px');
  // Concentric interior radius with an 8px floor (Sistema v3): --r-obj (10px) is smaller than --box-pad (12px).
  assert.equal(rootDeclarations(canvas, '--r-group')[0], 'max(8px, calc(var(--r-obj) - var(--box-pad)))');
});

test('shadows use chrome or matte workplane elevations, or a state ring', () => {
  const ring = /^(inset )?0 0 0 (\S+|calc\(.+\)) \S.*$|^(inset )?0 0 0 0 \S.*$/;
  const bad = [];
  for (const { name, css } of sheets)
    for (const value of declarations(css, 'box-shadow')) {
      if (/^(none|inherit|initial|unset)$/.test(value)) continue;
      for (const layer of split(value, ','))
        if (!/^var\(--(?:shadow-(chrome|rest|float|workplane-rest|workplane-lift|key|well|rim)|ds-focus-ring)\)$/.test(layer) && !ring.test(layer)) bad.push(`${name}: box-shadow ${value}`);
    }
  assert.deepEqual(bad, [], 'Use shared object elevation tokens. Zero-offset, zero-blur rings are allowed for state only.');
  const settings = sheets.find(sheet => sheet.name === 'src/settings.css').css;
  const contacts = [...settings.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, , body]) => declarations(body, 'box-shadow').includes('inset 0 1px 0 #ffffff14'));
  assert.deepEqual(contacts.map(([, selector]) => selector.trim()), [], 'Sistema v3: the slider is flat, without inner contact');
  assert.match(settings, /\.st-slider\s*\{[^}]*border-radius: var\(--r-ctl\); background: var\(--surface-3\); box-shadow: none/);
  const canvas = sheets.find(sheet => sheet.name === 'src/canvas-ui.css').css;
  assert.equal(rootDeclarations(canvas, '--shadow-chrome')[0], '0 8px 24px rgb(0 0 0 / .32)');
  for (const name of ['float', 'workplane-lift'])
    assert.equal(rootDeclarations(canvas, `--shadow-${name}`)[0], 'var(--shadow-chrome)');
  for (const name of ['rest', 'workplane-rest', 'key', 'well', 'rim']) assert.equal(rootDeclarations(canvas, `--shadow-${name}`)[0], 'none');
  // The soft focus halo is itself a zero-offset, zero-blur ring (design-system/v3/tokens.css).
  assert.equal(rootDeclarations(canvas, '--ds-focus-ring')[0], '0 0 0 3px color-mix(in srgb, var(--accent) 18%, transparent)');
  assert.match(rootDeclarations(canvas, '--ds-focus-ring')[0], ring);
  assert.equal(rootDeclarations(canvas, '--ds-edge-focus')[0], 'color-mix(in srgb, var(--accent) 55%, transparent)');
  assert.equal(rootDeclarations(canvas, '--ds-edge-hover')[0], 'color-mix(in srgb, #fff 16%, transparent)');
  for (const name of ['canvas-ui', 'menus']) {
    const css = sheets.find(sheet => sheet.name === `src/${name}.css`).css;
    const ring = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find(([, , body]) => /mask-composite:\s*exclude/.test(body));
    assert.ok(ring, `${name}: masked object ring`);
    assert.match(ring[1], /::before/);
    for (const [property, value] of Object.entries({ position: 'absolute', inset: '0', 'z-index': '3', 'border-radius': 'inherit', padding: 'var(--object-ring-width)', 'pointer-events': 'none', background: 'var(--object-ring)', mask: 'linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)', '-webkit-mask-composite': 'xor', 'mask-composite': 'exclude' }))
      assert.equal(declarations(ring[2], property)[0], value, `${name}: ${property}`);
  }
  // Sistema v3 lienzo: selection and drag are a 1.5 px focus-ink ring at screen size, without lift.
  assert.match(canvas, /\.canvas \.canvas-node:is\(\.selected, \.is-dragging\):not\(\.focused\)\s*\{\s*--object-ring: linear-gradient\(var\(--focus-ink\), var\(--focus-ink\)\);\s*--object-ring-width: calc\(1\.5px \* var\(--overview-scale, 1\)\)/);
  assert.doesNotMatch(canvas, /\.canvas-node\.selected[^{,]*\{[^}]*box-shadow: var\(--shadow-float\)/, 'selection does not float');
  for (const { name, css } of sheets.filter(sheet => /(?:canvas-ui|studio|terminal|menus)\.css$/.test(sheet.name))) {
    for (const [, selectors, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (!split(selectors, ',').some(selector => /^(?:\.(?:canvas|app-shell)\s+)?\.canvas-node[^\s>+~]*$/.test(selector))) continue;
      for (const value of declarations(body, 'outline')) assert.match(value, /^(0|none)\b/, `${name}: no selection outline`);
      for (const value of declarations(body, 'border')) assert.match(value, /^(0|none)\b/, `${name}: the mask is the only object edge`);
    }
  }
});

test('canvas chrome never borrows panel selection elevation, including responsive rules', () => {
  const bad = [];
  for (const { name, css } of sheets.filter(sheet => ['src/canvas-ui.css', 'src/studio.css'].includes(sheet.name))) {
    for (const match of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (!declarations(match[2], 'box-shadow').includes('var(--shadow-float)')) continue;
      for (const selector of split(match[1], ','))
        if (!/^\.canvas-node(?=[\s.:#\[>+~]|$)/.test(selector)) bad.push(`${name}: ${selector}`);
    }
  }
  assert.deepEqual(bad, [], '--shadow-float belongs to canvas panels; chrome uses --shadow-chrome.');
});

test('retired tokens stay retired', () => {
  const retired = /--(hairline-strong|edge-strong|edge|island-line|island-shadow|island-radius|object-edge|object-heavy|object-light|line-soft|line|node-border|shadow-popover|elev-[a-z0-9]+|r-(xs|sm|md|lg|xl))(?![\w-])/g;
  const bad = [];
  for (const { name, css } of sheets) for (const match of css.matchAll(retired)) bad.push(`${name}: ${match[0]}`);
  assert.deepEqual([...new Set(bad)], [], 'One hairline (--hairline), chrome/workplane elevations, three radii.');
});

// One box per object: an edge is drawn by the thing you can move, not by what
// is inside it. The budget is the number of border declarations per sheet; it
// is exact. Every delta needs its selector and reason recorded in DESIGN.md.
const drawnEdges = css => [...css.matchAll(/(?<![-\w])border(?:-(?:top|right|bottom|left|inline|block)(?:-(?:start|end))?)?\s*:\s*([^;}]+)/g)]
  .filter(match => !/^(0|none)\b/.test(match[1].trim())).length;
test('drawn edges stay within budget', () => {
  const budget = JSON.parse(readFileSync(path.join(root, 'test/design-budget.json'), 'utf8')).borders;
  const over = [], slack = [];
  for (const { name, css } of sheets) {
    const count = drawnEdges(css), limit = budget[name] ?? 0;
    if (count > limit) over.push(`${name}: ${count} edges, budget ${limit}`);
    if (count < limit) slack.push(`${name}: ${count} edges, lower the budget from ${limit}`);
  }
  assert.deepEqual(over, [], 'New edges inside an object need a reason. Separate with space, type or tone first.');
  assert.deepEqual(slack, [], 'Edges were removed: lower test/design-budget.json so they cannot come back.');
});
export { drawnEdges, sheets };

test('approved type roles use local families and three weights', () => {
  const canvas = sheets.find(sheet => sheet.name === 'src/canvas-ui.css').css;
  for (const [role, value] of Object.entries({ display: '600 20px/28px', title: '600 14px/20px', headline: '600 13px/20px', body: '400 13px/20px', control: '500 13px/20px', support: '400 12px/16px', micro: '500 11px/16px' })) {
    assert.equal(rootDeclarations(canvas, `--t-${role}`)[0], `${value} var(--sans)`);
  }
  assert.equal(rootDeclarations(canvas, '--t-code')[0], '400 12px/18px var(--mono)');
  // Geist and Geist Mono are bundled locally and lead each stack; the rest stays as fallback.
  const studio = sheets.find(sheet => sheet.name === 'src/studio.css').css;
  const faces = [...studio.matchAll(/@font-face\s*\{([^}]+)\}/g)].map(match => match[1]);
  for (const [family, file] of [['Geist', 'Geist-Variable.woff2'], ['Geist Mono', 'GeistMono-Variable.woff2']]) {
    const face = faces.find(body => declarations(body, 'font-family')[0] === `"${family}"`);
    assert.ok(face, `@font-face ${family}`);
    assert.match(face, new RegExp(`url\\('\\.\\./assets/fonts/${file}'\\)`));
    assert.equal(declarations(face, 'font-weight')[0], '100 900');
    assert.equal(declarations(face, 'font-display')[0], 'swap');
  }
  assert.match(rootDeclarations(studio, '--sans')[0], /^"Geist", .+sans-serif$/);
  assert.match(rootDeclarations(sheets.find(sheet => sheet.name === 'src/terminal.css').css, '--mono')[0], /^"Geist Mono", .+monospace$/);
  for (const { name, css } of sheets) assert.doesNotMatch(css, /@import\s+url\([^)]*https?:|@font-face[^}]*https?:/i, name);
  const sidebar = sheets.find(sheet => sheet.name === 'src/sidebar.css').css;
  // The session row's only right-hand text (plan and time) keeps its width and uses the micro mono role.
  assert.match(sidebar, /\.rail-session-meta\s*\{[^}]*flex: none;[^}]*white-space: nowrap;[^}]*font: var\(--t-micro\); font-family: var\(--mono\)/);
});

test('sidebar keeps neutral selection, compact status and consistent control sizes', () => {
  const canvas = sheets.find(sheet => sheet.name === 'src/canvas-ui.css').css;
  const sidebar = sheets.find(sheet => sheet.name === 'src/sidebar.css').css;
  const source = readFileSync(path.join(root, 'src/components/SidebarPanels.jsx'), 'utf8');
  for (const [name, value] of Object.entries({ bg: BLACKS.bg, surface: BLACKS.surface, 'surface-2': 'color-mix(in srgb, var(--surface), #fff 4%)', 'surface-3': 'color-mix(in srgb, var(--surface), #fff 9%)', 'glyph-primary': '18px', 'glyph-secondary': '16px', 'glyph-stroke': '1.75', target: '40px', 'row-simple': '44px', 'row-detail': '56px', 'rail-width': '272px', 'badge-size': '32px', gutter: '12px', 'rail-group-inset': '20px', 'rail-gap': '8px', 'row-selected': 'var(--surface-3)' })) {
    assert.equal(rootDeclarations(canvas, `--${name}`)[0], value);
  }
  assert.doesNotMatch(rootDeclarations(canvas, '--glass-tint')[0], /--accent/);
  assert.match(sidebar, /\.rail-panel-row\.selected\s*\{[^}]*background-color: var\(--row-selected\);[^}]*color: var\(--ink\)/);
  // Sistema v3: one-line rows; state is ink, never a status word or a dot per row.
  assert.match(sidebar, /\.rail-session-meta\s*\{[^}]*color: var\(--ink-3\)/);
  assert.match(sidebar, /\.rail-session-row:is\(\[data-state="working"\], \[data-state="attention"\]\) :is\(\.rail-panel-label, \.rail-agent-mark\) \{ color: var\(--ink\)/);
  assert.match(sidebar, /\.rail-panels \.rail-panel-row\s*\{[^}]*min-height: 36px/);
  // The attention row stays on one line: no taller box and no visible reason line.
  assert.doesNotMatch(sidebar + source, /\.rail-session-row\[data-state="attention"\] \{ min-height:|rail-session-reason/);
  assert.doesNotMatch(sidebar + source, /rail-session-(?:dot|status|word|time|plan|progress)|data-density/);
  for (const [, selector, body] of sidebar.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!/rail-(?:session|panel|resource|agent|group|more)/.test(selector)) continue;
    assert.doesNotMatch(body, /(?<![-\w])color:\s*var\(--(?:attention|working|danger|success)\)/, `No state colour in row text: ${selector.trim()}`);
  }
  // The single colour of the list is one amber flag for a session that needs you, and a 6px dot on a project node.
  assert.deepEqual([...sidebar.matchAll(/([^{}]+)\{[^{}]*background: var\(--attention\)/g)].map(([, selector]) => selector.trim()), ['.project-rail .rail-project-needs-dot', '.rail-session-flag']);
  assert.match(sidebar, /\.project-rail \.rail-project-needs-dot \{ width: 6px; height: 6px; border-radius: var\(--r-pill\)/);
  assert.match(source, /row\.needsYou \? <span className="rail-session-flag" aria-hidden="true" \/> : meta &&/);
  assert.equal(source.match(/rail-session-flag/g).length, 1);
  // The reason appears only when the session needs you, in the row's tooltip.
  assert.match(source, /\$\{row\.needsYou \? `\$\{row\.statusLabel\} · ` : ''\}Ver en el mapa/);
  assert.doesNotMatch(sidebar, /box-shadow: 0 0 0 2px var\(--(?:attention|working)\)/);
  assert.match(sidebar, /@media \(pointer: coarse\)[\s\S]*--target: 44px/);
  assert.match(source, /aria-current=\{active \? 'true' : undefined\}/);
  // Assistive tech still hears provider · state · plan · time through a visually hidden description.
  assert.match(source, /aria-describedby=\{`rail-meta-\$\{row.id\}`\}/);
  assert.match(source, /<span id=\{`rail-meta-\$\{row.id\}`\} className="rail-sr">\{\[row\.providerLabel, row\.statusLabel, row\.plan\?\.label, row\.time\]\.filter\(Boolean\)\.join\(' · '\)\}<\/span>/);
  assert.match(sidebar, /\.rail-sr\s*\{[^}]*position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset\(50%\)/);
  assert.match(source, /title=\{`\$\{row\.fullTitle\} · \$\{row\.needsYou \? `\$\{row\.statusLabel\} · ` : ''\}Ver en el mapa`\}/);
});

test('rail foot: 32px provider rows, 3px tracks, a 36px system row and a flat side panel', () => {
  const css = sheets.find(sheet => sheet.name === 'src/limits.css').css;
  const sidebar = sheets.find(sheet => sheet.name === 'src/sidebar.css').css;
  const source = readFileSync(path.join(root, 'src/components/RailUsage.jsx'), 'utf8');
  assert.match(css, /\.project-rail \.rail-usage-row\s*\{[^}]*height: 32px/);
  assert.match(css, /\.rail-usage-name\s*\{[^}]*flex: none; white-space: nowrap/);
  assert.match(css, /\.rail-usage-track\s*\{[^}]*height: 3px/);
  assert.match(css, /\.project-rail \.rail-usage-panel\s*\{[^}]*position: absolute; left: 100%; bottom: 0;[^}]*width: 320px; max-height: 100%;[^}]*box-shadow: inset 0 0 0 1px var\(--hairline\)/);
  assert.match(sidebar, /\.rail-system\s*\{[^}]*height: 36px/);
  assert.match(sidebar, /\.rail-system \.host-indicator\s*\{[^}]*flex: none;[^}]*white-space: nowrap/);
  assert.match(source, /role="region" aria-label="Uso y conexión"/);
  assert.match(source, /className=\{`host-indicator \$\{status\}`\} role="status"/);
});

test('rail head: one 52px block, collapse on hover or focus, Buscar and Bandeja rows on the axis', () => {
  const sidebar = sheets.find(sheet => sheet.name === 'src/sidebar.css').css;
  const source = readFileSync(path.join(root, 'src/components/SidebarPanels.jsx'), 'utf8');
  assert.match(sidebar, /\.app-shell:not\(\.rail-collapsed\) \.project-rail \.rail-head \{[^}]*grid-template-columns: calc\(var\(--ds-space-2\) \+ 24px\) minmax\(0, 1fr\) auto;[^}]*column-gap: var\(--ds-space-3\);[^}]*height: 52px/);
  assert.match(sidebar, /\.project-switcher > summary \{[^}]*grid-template-columns: 24px minmax\(0, 1fr\) 16px;[^}]*column-gap: var\(--ds-space-3\);[^}]*height: 52px; padding: 0 var\(--ds-space-2\)/);
  assert.match(sidebar, /\.project-switcher > summary strong \{ font: var\(--t-title\); \}/);
  assert.match(sidebar, /\.space-switcher-trigger \{[^}]*color: var\(--muted\)/);
  assert.match(sidebar, /\.space-switcher-trigger strong \{ font: var\(--t-support\); \}/);
  assert.match(sidebar, /\.project-rail \.rail-head > \.rail-collapse \{ opacity: 0; \}/);
  assert.match(sidebar, /@media \(hover: hover\) \{ \.project-rail \.rail-head:hover > \.rail-collapse \{ opacity: 1; \} \}/);
  assert.match(sidebar, /@media \(hover: none\) \{ \.project-rail \.rail-head > \.rail-collapse \{ opacity: 1; \} \}/);
  assert.match(sidebar, /\.project-rail \.rail-action \{[^}]*gap: var\(--ds-space-3\);[^}]*min-height: 36px; padding: 0 var\(--ds-space-2\)/);
  assert.match(sidebar, /\.project-rail \.rail-actions \{[^}]*background: linear-gradient\(var\(--hairline\), var\(--hairline\)\) left bottom \/ 100% 1px no-repeat/);
  assert.match(sidebar, /\.project-rail \.oh-rail-count \{[^}]*color: var\(--attention\); font: var\(--t-micro\); font-family: var\(--mono\)/);
  // The session heading is a bare count; search moved to the row above the list.
  // Sidebar por proyecto: the count sits beside the «Estado | Proyecto» segmented control.
  assert.match(source, /<div className="rail-heading"><span>\{countTitle\(total, 'sesión', 'sesiones'\) \|\| 'Sin sesiones'\}<\/span>\s*<div className="control-segmented rail-seg" role="radiogroup" aria-label="Agrupar sesiones">/);
  assert.match(source, /role="radio" aria-checked=\{grouping === value\}/);
  assert.doesNotMatch(source, /onSearch|Buscar en paneles/);
});

test('sidebar status text retains AA over its selected neutral surface', () => {
  assert.deepEqual(rootDeclarations('.pixel-field { --attention: transparent; } :root { --attention: #f5c04a; } .pixel-field { --attention: transparent; }', '--attention'), ['#f5c04a']);
  const rgb = tokenColor;
  const luminance = relativeLuminance;
  const sidebar = sheets.find(sheet => sheet.name === 'src/sidebar.css').css;
  assert.match(sidebar, /background-color: var\(--surface\)/);
  assert.match(sidebar, /background-image: var\(--object-fill\)/);
  assert.match(sidebar, /\.rail-panel-row\.selected\s*\{[^}]*background-color: var\(--row-selected\)/);
  const planes = ['object-top', 'object-bottom', 'row-selected'].map(name => [name, rgb(name)]);
  planes.push(['selected-hover', rgb('row-selected').map(value => value * .96 + .04)], ['selected-press', rgb('row-selected').map(value => value * .75)]);
  for (const [plane, values] of planes) {
    for (const ink of ['ink', 'muted', 'ink-on-glass', 'working', 'attention']) {
      const a = luminance(rgb(ink)), b = luminance(values);
      assert.ok((Math.max(a, b) + .05) / (Math.min(a, b) + .05) >= 4.5, `${ink} on sidebar ${plane}`);
    }
  }
});

test('E3 controls share flat levels, a single segmented recipe and tonal row feedback', () => {
  const canvas = sheets.find(sheet => sheet.name === 'src/canvas-ui.css').css;
  const shell = sheets.find(sheet => sheet.name === 'src/shell.css').css;
  const sidebar = sheets.find(sheet => sheet.name === 'src/sidebar.css').css;
  for (const [name, value] of Object.entries({ on: '#ededed', 'on-hover': '#ffffff', 'on-press': '#d4d4d4', hairline: 'color-mix(in srgb, #fff 8%, transparent)', 'control-size': '36px', 'control-fill': '#ffffff14', 'control-hover': '#ffffff1f', 'control-press': '#ffffff0a', 'seg-height': '32px', 'seg-pad': '2px', 'seg-gap': '2px', 'row-hover': '#ffffff0a', 'row-press': '#00000040', 'row-air': '2px', 'row-selected-hover': 'color-mix(in srgb, var(--row-selected), #fff 4%)', 'row-selected-press': 'color-mix(in srgb, var(--row-selected), #000 25%)', 'dur-fast': '120ms', 'dock-h': '40px', 'dock-clearance': '36px', 'focus-width': '2px', 'focus-offset': '2px', divider: '#ffffff12' }))
    assert.equal(rootDeclarations(canvas, `--${name}`)[0], value, name);
  // Barras del lienzo (2026-11-30): the 64px pill and its tokens are retired.
  for (const name of ['dock-control-size', 'dock-pad', 'dock-gap']) assert.deepEqual(rootDeclarations(canvas, `--${name}`), [], `--${name} is retired`);
  // Segmented: a --surface-2 track on --r-ctl; the chosen option a --surface-3 plane on the concentric --r-mark.
  assert.match(shell, /\.control-segmented\s*\{[^}]*height: var\(--seg-height\); padding: var\(--seg-pad\); gap: var\(--seg-gap\); border: 0; border-radius: var\(--r-ctl\); background: var\(--surface-2\)/);
  assert.match(shell, /\.control-segmented > button\s*\{[^}]*height: calc\(var\(--seg-height\) - 2 \* var\(--seg-pad\)\);[^}]*border-radius: var\(--r-mark\)/);
  assert.match(shell, /\.control-segmented > button:is\(\[aria-checked="true"\], \[aria-pressed="true"\]\):not\(:disabled\) \{ background: var\(--surface-3\); color: var\(--ink\)/);
  for (const { name, css } of sheets.filter(sheet => !sheet.name.startsWith('src/stories/')))
    for (const [, selector, body] of css.matchAll(/([^{}]*(?:control-segmented|st-seg)[^{}]*)\{([^}]*)\}/g))
      assert.doesNotMatch(body, /border-radius: var\(--r-pill\)|background: var\(--on\)/, `${name}: segmented ${selector.trim()} is no pill and no white key`);
  // «Nueva sesión» is the one filled key: 32px, --r-ctl, primary.
  assert.match(shell, /\.dock-action\.dock-primary\s*\{\s*height: 32px; padding: 0 12px 0 10px; gap: 8px; border-radius: var\(--r-ctl\); background: var\(--primary\); color: var\(--primary-ink\)/);
  assert.match(shell, /\.dock-action\.dock-primary:disabled \{ background: var\(--surface-3\); color: var\(--ink-3\)/);
  assert.equal(rootDeclarations(canvas, '--primary')[0], 'var(--accent)');
  const chat = sheets.find(sheet => sheet.name === 'src/chat.css').css;
  const settings = sheets.find(sheet => sheet.name === 'src/settings.css').css;
  assert.match(chat, /\.pc-send \{[^}]*background: var\(--primary\); color: var\(--primary-ink\)/);
  assert.match(settings, /\.st-btn\.is-primary \{[^}]*background: var\(--primary\); color: var\(--primary-ink\)/);
  assert.match(chat, /\.pc-field textarea \{[^}]*caret-color: var\(--accent\)/);
  for (const { name, css } of sheets)
    for (const [, selector, body] of css.matchAll(/([^{}]*(?:working|attention|danger|success|st-switch|st-seg)[^{}]*)\{([^}]*)\}/g))
      assert.doesNotMatch(body, /var\(--(?:accent|primary)\)/, `${name}: state/switch selector ${selector.trim()} must not use the accent`);
  assert.match(sidebar, /border-block: var\(--row-air\) solid transparent; background-clip: padding-box; border-radius: var\(--r-row\)/);
  // Sistema v3: rail groups are separated by 24px of space, never by a rule.
  assert.doesNotMatch(sidebar, /\.rail-panel-group[^{}]*::before/);
  assert.match(sidebar, /\.rail-panel-group \+ \.rail-panel-group \{ margin-top: var\(--ds-space-5\)/);
  assert.match(sidebar, /\.rail-session-group \+ \.rail-session-group \{ margin-top: var\(--ds-space-5\)/);
  for (const [name, value] of Object.entries({ 'ds-space-1': '4px', 'ds-space-2': '8px', 'ds-space-3': '12px', 'ds-space-4': '16px', 'ds-space-5': '24px', 'ds-space-6': '32px', 'ds-space-7': '48px', 'ds-dur-1': '120ms', 'ds-dur-2': '180ms', 'ds-ease': 'cubic-bezier(.2, 0, 0, 1)' }))
    assert.equal(rootDeclarations(canvas, `--${name}`)[0], value, name);
  assert.match(canvas, /@media \(prefers-reduced-motion: reduce\) \{\s*:root \{ --ds-dur-1: 0ms; --ds-dur-2: 0ms; \}/);
  // Pointer hover only where a pointer hovers; the list alone scrolls, with a thin stable bar.
  assert.match(sidebar, /@media \(hover: hover\) \{\s*:is\(\.rail-map-action, \.rail-panel-row\):hover \{ background-color: var\(--row-hover\)/);
  assert.match(sidebar, /\.rail-panel-scroll \{[^}]*scrollbar-width: thin;[^}]*scrollbar-gutter: stable/);
  assert.match(sidebar, /\.rail-panel-scroll::-webkit-scrollbar \{ width: 8px/);
  for (const value of declarations(sidebar + shell, '(?:scale|translate)')) assert.equal(value, 'none');
  assert.match(canvas, /\.pc-send, \.pc-modes button, \.pc-field button, \.pd-tabs button\):active:not\(:disabled\)\s*\{\s*scale: none/);
  assert.match(shell, /@media \(pointer: coarse\)[\s\S]*--target: 44px/);
  assert.match(shell, /@media \(prefers-reduced-motion: reduce\)[\s\S]*transition: none !important/);
  const luminance = hex => hex.slice(1).match(/../g).map(value => parseInt(value, 16) / 255)
    .map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4)
    .reduce((sum, value, index) => sum + value * [.2126, .7152, .0722][index], 0);
  for (const state of ['working', 'attention']) assert.ok(1.05 / (luminance(rootDeclarations(canvas, `--badge-${state}`)[0]) + .05) >= 3, `White glyph on ${state} badge retains 3:1`);
});

test('canvas bars: one 40px recipe, ghost controls, soft focus and a square icon button', () => {
  const canvas = sheets.find(sheet => sheet.name === 'src/canvas-ui.css').css;
  const shell = sheets.find(sheet => sheet.name === 'src/shell.css').css;
  // .icon-button (whole app) is a 32px ghost square on --r-ctl; on is a grey plane, never white.
  assert.match(canvas, /\.icon-button \{ width: 32px; height: 32px; padding: 0; border: 0; border-radius: var\(--r-ctl\); background: transparent; box-shadow: none; \}/);
  assert.match(canvas, /\.icon-button:hover:not\(:disabled\) \{ background: var\(--surface-3\); color: var\(--ink\); \}/);
  assert.match(canvas, /\.icon-button:active:not\(:disabled\) \{ background: var\(--surface-2\); color: var\(--ink\); \}/);
  assert.match(canvas, /\.icon-button:is\(\.active, \[aria-pressed="true"\]\) \{ background: var\(--surface-3\); color: var\(--ink\); \}/);
  for (const { name, css } of sheets.filter(sheet => !sheet.name.startsWith('src/stories/')))
    for (const [, selector, body] of css.matchAll(/([^{}]*\.icon-button[^{}]*)\{([^}]*)\}/g))
      if (split(selector, ',').some(part => /(?<!:not\()\.icon-button/.test(part))) assert.doesNotMatch(body, /border-radius: (?:50%|var\(--r-pill\))|background: var\(--on\)/, `${name}: ${selector.trim()} is no circle and no white key`);
  // Soft focus: edge and halo drawn with box-shadow on .button, .icon-button and both bars.
  assert.match(canvas, /:is\(\.button, \.icon-button\):focus-visible:not\(:disabled\) \{ outline: 0; box-shadow: inset 0 0 0 1px var\(--ds-edge-focus\), var\(--ds-focus-ring\); \}/);
  assert.match(shell, /button:not\(\[role="menuitem"\]\):focus-visible \{ outline: 0; box-shadow: inset 0 0 0 1px var\(--ds-edge-focus\), var\(--ds-focus-ring\); \}/);
  // Every bar control is a 32px ghost button; the active tool, minimap or open tray is a grey plane.
  assert.match(shell, /button:not\(\[role="menuitem"\]\) \{[^}]*height: 32px;[^}]*border-radius: var\(--r-ctl\); background: transparent; color: var\(--muted\)/);
  assert.match(shell, /button:not\(\[role="menuitem"\]\):is\(\[aria-checked="true"\], \[aria-pressed="true"\], \[aria-expanded="true"\]\) \{ background: var\(--surface-3\); color: var\(--ink\); \}/);
  // The own label takes no room at rest, so it never moves the density fit.
  assert.match(shell, /(?:^|[\s}])\.bar-tip \{[^}]*display: none;/);
  assert.match(shell, /\.activity-dock\[data-fit="tight"\] :is\(\.notch-lead, \.activity-notch > strong, \.dock-kbd\) \{ display: none; \}/);
  // Status: amber lives only in the dot.
  assert.deepEqual([...shell.matchAll(/([^{}]+)\{[^{}]*var\(--attention\)/g)].map(([, selector]) => selector.trim()), ['.app-shell .activity-dock .activity-notch[data-state="attention"] > .notch-dot']);
  // Navigation glyphs are drawn icons of one stroke, never characters; the tools are radios.
  const source = readFileSync(path.join(root, 'src/components/Canvas.jsx'), 'utf8');
  assert.doesNotMatch(source, /<span aria-hidden="true">[−+?▾]<\/span>/);
  assert.match(source, /role="radiogroup" aria-label="Herramientas del canvas"/);
  for (const icon of ['MinusIcon', 'PlusIcon', 'HelpIcon']) assert.match(source, new RegExp(`<${icon} size=\\{16\\} />`));
});

test('object chrome is one flat plane with one ring and accessible opaque material', () => {
  const canvas = sheets.find(sheet => sheet.name === 'src/canvas-ui.css').css;
  const tokens = canvas.match(/:root\s*\{([^}]+)\}/)?.[1];
  assert.ok(tokens);
  assert.equal(declarations(tokens, '--glass')[0], 'var(--surface)');
  assert.equal(declarations(tokens, '--glass-thick')[0], 'var(--surface)');
  assert.equal(declarations(tokens, '--glass-filter')[0], 'none');
  assert.equal(declarations(tokens, '--glass-sheen')[0], 'var(--object-fill)');
  for (const [name, value] of Object.entries({ 'object-top': 'var(--surface)', 'object-bottom': 'var(--surface)', 'object-sheen': 'none', 'object-fill': 'var(--object-sheen), linear-gradient(var(--object-top), var(--object-bottom))', 'object-ring-width': '1px', 'object-edge-top': 'color-mix(in srgb, #fff 26%, transparent)', 'object-edge-bottom': 'color-mix(in srgb, #fff 7%, transparent)', 'object-ring': 'linear-gradient(var(--object-edge-top), var(--object-edge-bottom))', 'selected-edge-top': 'color-mix(in srgb, #fff 36%, transparent)', 'selected-edge-bottom': 'color-mix(in srgb, #fff 10%, transparent)' }))
    assert.equal(declarations(tokens, `--${name}`)[0], value);
  assert.equal(declarations(tokens, '--on')[0], '#ededed');
  assert.equal(declarations(tokens, '--on-ink')[0], '#0a0a0a');
  const chrome = declarations(tokens, '--shadow-chrome')[0];
  assert.doesNotMatch(chrome, /\binset\b/);
  assert.equal(declarations(tokens, '--ease-spring')[0], 'var(--ease-settle)');
  assert.match(canvas, /@media\s*\(prefers-contrast:\s*more\)/);
  for (const preference of ['prefers-reduced-transparency: reduce', 'prefers-contrast: more']) {
    const block = canvas.slice(canvas.indexOf(`@media (${preference})`)).match(/:root\s*\{([^}]+)\}/)?.[1];
    assert.ok(block, `${preference} declares opaque material tokens`);
    assert.match(block, /--glass:\s*var\(--surface\)/);
    assert.match(block, /--glass-thick:\s*var\(--surface\)/);
    assert.match(block, /--glass-filter:\s*none/);
    assert.match(block, /--glass-sheen:\s*var\(--object-fill\)/);
  }
  const bad = [];
  // Reading planes cannot acquire control relief; object material is shared.
  const plane = /(?:^|[\s>+~])(?:\.pc-thread|\.terminal-[\w-]+|\.canvas-node\[data-type=["']terminal["']\])(?=[:.\[#]|$)(?:[^\s>+~]*)$/;
  for (const { name, css } of sheets) {
    for (const [, selectors, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (!/var\(--(?:shadow-key|shadow-well)\)/.test(body)) continue;
      for (const selector of split(selectors, ',')) {
        if (plane.test(selector)) bad.push(`${name}: ${selector}`);
      }
    }
  }
  assert.deepEqual(bad, [], 'Reading planes never borrow control relief');
  assert.match(canvas, /\.canvas-node\s*\{[^}]*border: 0;[^}]*background: var\(--object-fill\) var\(--surface\)/);
  assert.match(canvas, /\.canvas \.canvas-node > \.node-header,\s*\.canvas \.canvas-node > \.node-body\s*\{\s*background: transparent/);
  const settings = sheets.find(sheet => sheet.name === 'src/settings.css').css;
  assert.match(settings, /\.inspector-host\.settings-sheet\s*\{[^}]*background: var\(--object-fill\) var\(--surface\)/);
  assert.match(canvas, /\.activity-dock \.dock-main::before, \.activity-dock \.activity-notch::before\s*\{\s*content: none/);
  for (const { name, css } of sheets) {
    for (const value of declarations(css, 'background-color'))
      assert.doesNotMatch(value, /gradient\(|var\(--(?:object-fill|object-ring|glass-sheen|workplane-wash)\)/, `${name}: images cannot be background colors`);
  }
});

test('workplane elevation aliases share object contact and the canvas exposes environmental art', () => {
  const canvas = sheets.find(sheet => sheet.name === 'src/canvas-ui.css').css;
  const studio = sheets.find(sheet => sheet.name === 'src/studio.css').css;
  const plane = canvas.match(/\.canvas \.canvas-node\[data-type="terminal"\]\s*\{([^}]+)\}/)?.[1];
  assert.ok(plane);
  // Two shadows: rest is none, floating is --shadow-chrome; every alias is declared once, at :root.
  assert.doesNotMatch(plane, /--shadow-(?:rest|float)\s*:/);
  assert.match(plane, /box-shadow:\s*var\(--shadow-workplane-rest\)/);
  for (const [name, value] of Object.entries({ rest: 'none', 'workplane-rest': 'none', float: 'var(--shadow-chrome)', 'workplane-lift': 'var(--shadow-chrome)' })) {
    assert.deepEqual(declarations(canvas, `--shadow-${name}`), [value], `--shadow-${name} has a single declaration`);
    assert.deepEqual(declarations(studio, `--shadow-${name}`), [], `studio.css does not redeclare --shadow-${name}`);
  }
  assert.equal(declarations(canvas, '--shadow-chrome').length, 1, '--shadow-chrome is the only floating shadow value');
  // The canvas bars (dock and navigation) float: hairline drawn inset plus the one floating shadow.
  // Nothing else in studio.css or canvas-ui.css styles them any more.
  const shell = sheets.find(sheet => sheet.name === 'src/shell.css').css;
  assert.match(shell, /\.app-shell :is\(\.activity-dock, \.canvas-navigation\) \{[^}]*height: 40px; padding: 4px; border: 0; border-radius: var\(--r-obj\);[^}]*background: var\(--surface\);[^}]*box-shadow: inset 0 0 0 1px var\(--hairline\), var\(--shadow-chrome\)/);
  assert.doesNotMatch(studio, /\.(?:dock-main|canvas-navigation)\b/);
  assert.match(plane, /filter:\s*none/);
  assert.match(plane, /backdrop-filter:\s*none/);
  assert.doesNotMatch(canvas, /brightness\(\.7\)|saturate\(\.72\)/);
  assert.match(studio, /\.canvas-region \.canvas\s*\{[^}]*z-index:\s*1;[^}]*background-color:\s*transparent/);
});

test('neutral reading and state inks retain AA contrast on opaque planes', () => {
  const rgb = tokenColor;
  const luminance = relativeLuminance;
  // Three planes and every interior tint of the object, all resolved to their real colour.
  const planes = ['bg', 'surface', 'surface-2', 'surface-3', 'row-selected', 'interior-flat', 'glass-tint', 'menu', 'terminal-bg', 'well', 'well-raised', 'well-terminal', 'object-top', 'object-bottom'].map(name => [name, rgb(name)]);
  assert.deepEqual(rgb('object-top'), rgb('object-bottom'), 'The object is flat: no vertical gradient');
  for (const [plane, values] of planes) {
    for (const ink of ['ink', 'muted', 'ink-3', 'prose-ink', 'terminal-ink', 'working', 'attention', 'action', 'success', 'danger', 'idle']) {
      const a = luminance(values), b = luminance(rgb(ink)), ratio = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
      const minimum = ink === 'idle' ? 3 : 4.5;
      assert.ok(ratio >= minimum, `--${ink} on --${plane}: ${ratio.toFixed(2)} < ${minimum}`);
    }
  }
});

test('three blacks: canvas, well and object; every interior elevation is object plus light', () => {
  for (const [name, hex] of Object.entries(BLACKS)) assert.equal(rawToken(name), hex, `--${name}`);
  // No other dark neutral hex may define a plane in the shared token roots.
  const allowed = new Set(Object.values(BLACKS));
  for (const sheet of ['src/canvas-ui.css', 'src/studio.css']) {
    const tokens = rootOf(sheet).match(/:root\s*\{([^}]+)\}/)[1];
    for (const [, name, value] of tokens.matchAll(/(--[\w-]+)\s*:\s*([^;}]+)/g)) {
      const hex = value.trim().match(/^#([\da-f]{6})$/i);
      if (!hex || name.endsWith('-ink')) continue;
      const channels = hex[1].match(/../g).map(v => parseInt(v, 16));
      if (Math.max(...channels) < 0x20) assert.ok(allowed.has(value.trim().toLowerCase()), `${sheet}: ${name} ${value.trim()} is a fourth black`);
    }
  }
  const tints = {
    'surface-2': 'color-mix(in srgb, var(--surface), #fff 4%)',
    'surface-3': 'color-mix(in srgb, var(--surface), #fff 9%)',
    'row-selected': 'var(--surface-3)',
    'interior-flat': 'var(--surface-2)',
    'well-raised': 'var(--surface)',
    'well-terminal': 'var(--well)',
    'terminal-bg': 'var(--well)',
    'glass-tint': 'var(--surface)',
    menu: 'var(--surface)',
    workplane: 'var(--surface)',
    'object-top': 'var(--surface)',
    'object-bottom': 'var(--surface)',
  };
  for (const [name, value] of Object.entries(tints)) assert.equal(rawToken(name), value, `--${name} derives from the three blacks`);
  assert.equal(rawToken('object-sheen'), 'none', 'Objects carry no sheen');
  assert.equal(hexOf(tokenColor('object-top')), BLACKS.surface, 'Rail, panels, inspector, dock and floating objects share one plane');
  // Every tint stays near black and keeps all reading inks at AA.
  for (const name of Object.keys(tints)) {
    const plane = relativeLuminance(tokenColor(name));
    for (const ink of ['ink', 'muted', 'ink-3']) {
      const text = relativeLuminance(tokenColor(ink));
      const ratio = (Math.max(plane, text) + .05) / (Math.min(plane, text) + .05);
      assert.ok(ratio >= 4.5, `--${ink} on --${name}: ${ratio.toFixed(2)} < 4.5`);
    }
  }
});

test('workplanes and wells are opaque without blur and composer height never animates', () => {
  const canvas = sheets.find(sheet => sheet.name === 'src/canvas-ui.css').css;
  const chat = sheets.find(sheet => sheet.name === 'src/chat.css').css;
  const side = sheets.find(sheet => sheet.name === 'src/phantom-chat.css').css;
  const terminal = sheets.find(sheet => sheet.name === 'src/terminal.css').css;
  const tokens = canvas.match(/:root\s*\{([^}]+)\}/)[1];
  assert.equal(declarations(tokens, '--workplane')[0], 'var(--surface)');
  assert.equal(declarations(tokens, '--workplane-wash')[0], 'var(--object-fill)');
  for (const [token, value] of Object.entries({ well: BLACKS.well, 'well-raised': 'var(--surface)', 'well-terminal': 'var(--well)', 'terminal-bg': 'var(--well)' })) {
    assert.deepEqual(declarations(canvas, `--${token}`), [value], `--${token} is declared once and stays opaque in every preference`);
  }
  assert.match(canvas, /\.canvas \.canvas-node\[data-type="terminal"\]\s*\{[^}]*background-color:\s*var\(--workplane\);[^}]*background-image:\s*var\(--workplane-wash\)/);
  assert.match(side, /\.phantom-chat\s*\{[^}]*background-color:\s*var\(--workplane\);[^}]*background-image:\s*var\(--workplane-wash\)/);
  assert.match(side, /\.phantom-chat \.pc-thread\s*\{[^}]*background:\s*var\(--well\)/);
  assert.match(chat, /\.pc-thread\s*\{[^}]*background:\s*var\(--well-terminal\)/);
  assert.match(chat, /\.pc-composer\s*\{[^}]*background:\s*var\(--well-terminal\)/);
  assert.match(side, /\.phantom-chat \.pc-composer\s*\{[^}]*background:\s*var\(--well\)/);
  assert.match(chat, /\.pc-field\s*\{[^}]*border-radius:\s*var\(--r-group\);[^}]*background:\s*transparent;[^}]*box-shadow:\s*inset 0 0 0 1px var\(--hairline\)/);
  assert.match(terminal, /\.pt-card-screen,[^{]+\{[^}]*background:\s*var\(--well-terminal\)/);
  const plane = /(?:^|[\s>+~])(?:\.pc|\.pc-thread|\.pc-composer|\.phantom-chat|\.pt-card|\.pt-card-screen|\.terminal-panel|\.terminal-host|\.canvas-node\[data-type="terminal"\])(?=[:.\[#]|$)(?:[^\s>+~]*)$/;
  for (const { name, css } of sheets) {
    for (const [, selectors, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (!declarations(body, '(?:-webkit-)?backdrop-filter').some(value => value !== 'none')) continue;
      for (const selector of split(selectors, ',')) assert.ok(!plane.test(selector), `No backdrop filter on workplane: ${name}: ${selector}`);
    }
  }
  assert.match(chat, /\.pc-field textarea\s*\{[^}]*transition:\s*none/);
  for (const file of ['ChatCard', 'PhantomChat', 'PhantomOrchestrator']) {
    const source = readFileSync(path.join(root, `src/components/${file}.jsx`), 'utf8');
    assert.match(source, /useComposerSize\(input, preview/);
    assert.match(source, /const preview = dictationPreview\(voice, draft\)/);
    assert.doesNotMatch(source, /Math\.min\(el\.scrollHeight/);
  }
});

test('E5 session rows, quote and activity use two surface levels and measured progress only', () => {
  const canvas = sheets.find(sheet => sheet.name === 'src/canvas-ui.css').css;
  const chat = sheets.find(sheet => sheet.name === 'src/chat.css').css;
  const source = ['src/components/ChatCard.jsx', 'src/components/chat/ChatPermissions.jsx', 'src/components/chat/ChatPickers.jsx', 'src/components/chat/ChatTools.jsx'].map(file => readFileSync(path.join(root, file), 'utf8')).join('\n');
  for (const [name, value] of Object.entries({ 'session-row-height': '64px', 'choice-col': '20px', 'radio-dot': '8px', 'activity-row-height': '40px', 'activity-row-py': '8px', 'progress-height': '4px', 'progress-track': '#2c2c2d', 'quote-width': '2px', 'quote-inset': '12px', 'quote-gap': '8px', 'composer-field-min': '40px', 'composer-gap': '12px', 'prose-ink': '#ededed', 't-code': '400 12px/18px var(--mono)' }))
    assert.equal(rootDeclarations(canvas, `--${name}`)[0], value);
  assert.match(source, /AGENT_MODES\.filter\(mode => enabled\.includes\(mode.id\)\)/);
  assert.equal(rootDeclarations(canvas, '--panel-header-session')[0], '56px');
  assert.equal(rootDeclarations(canvas, '--t-terminal-preview')[0], '400 12px/18px var(--mono)');
  // Sistema v3 · vida: la luz del borde es la misma en chat y terminal; el chat ya no la retoca.
  assert.doesNotMatch(chat, /\.activity-trace|--trace-duration/);
  assert.match(source, /className="pc-modes control-segmented"/);
  assert.match(source, /role="radio" aria-checked=\{active === mode.id\}/);
  assert.match(source, /'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'/);
  assert.match(source, /<blockquote className="pc-message is-user">/);
  assert.match(source, /phantom \? <PhantomGlyph size=\{14\}/);
  // Checks progress is said as text from the real counts («1 de 3 checks»), never drawn from observed steps.
  assert.match(source, /state.total > 0 \? state.live \? `\$\{state.passed\} de \$\{state.total\} checks`/);
  assert.doesNotMatch(source, /<progress/);
  // The user message is a right-aligned bubble, no quote bar; nested steps hang from their row, no group line.
  assert.match(chat, /\.pc-message\.is-user\s*\{[^}]*align-self: flex-end;[^}]*max-width: 80%;[^}]*border-radius: var\(--r-group\);[^}]*background: var\(--surface-2\)/);
  assert.doesNotMatch(chat.match(/\n\.pc-message\.is-user\s*\{([^}]*)\}/)[1], /border-left/);
  assert.doesNotMatch(chat, /\.pc-tools::before/);
  assert.match(chat, /\n\.pc-tool-row\s*\{[^}]*min-height:\s*24px/);
  assert.match(chat, /\n\.pc-tool-mark\s*\{[^}]*width:\s*14px;[^}]*height:\s*14px;[^}]*color: var\(--ink-3\)/);
  assert.match(chat, /\.pc-subagent\s*\{[^}]*background: none/);
  assert.match(chat, /\.pc-session-row\s*\{[^}]*border-radius: var\(--r-row\)/);
  assert.match(chat, /\.pc-composer\s*\{[^}]*padding: 0 var\(--ds-space-2\) var\(--ds-space-2\);/);
  assert.doesNotMatch(chat, /\.pc-composer\s*\{[^}]*border-top:/);
  assert.match(chat, /\.pc-field:focus-within\s*\{[^}]*box-shadow:\s*inset 0 0 0 1px var\(--ds-edge-focus\)/);
  assert.match(chat, /\.pc-field textarea:focus-visible\s*\{[^}]*outline:\s*0/);
  for (const [name, value] of Object.entries({ 'composer-fill': 'var(--surface-2)', 'composer-fill-lit': 'var(--surface-3)', 'composer-ring': 'color-mix(in srgb, #fff 8%, transparent)', 'composer-light-top': 'color-mix(in srgb, #fff 30%, transparent)', 'composer-max': '720px' }))
    assert.equal(rootDeclarations(canvas, `--${name}`)[0], value);
  for (const css of [chat, sheets.find(sheet => sheet.name === 'src/phantom-chat.css').css]) {
    assert.doesNotMatch(css, /\.pc-field(?::hover|\.is-listening)\s*\{/);
    assert.doesNotMatch(css, /\.pc\.is-focused \.pc-(?:composer|controls|field textarea)\s*\{/);
  }
});

test('E5 dictation is a field preview and a real-level meter without decorative loops', () => {
  const css = sheets.find(sheet => sheet.name === 'src/voice.css').css;
  const source = readFileSync(path.join(root, 'src/components/VoiceActivity.jsx'), 'utf8');
  for (const [name, value] of Object.entries({ 'meter-height': '36px', 'meter-px': '12px', 'meter-gap': '8px', 'meter-fill': '#ffffff14', 'bar-width': '3px', 'bar-gap': '3px', 'bar-radius': '2px', 'bars-height': '16px' }))
    assert.equal(rootDeclarations(css, `--voice-${name}`)[0], value);
  assert.doesNotMatch(source + css, /requestAnimationFrame|VoiceOrb|voice-aura|Te escucho|te escucho|Cancelar audio/);
  assert.match(source, /voice.status === 'recording' && Number.isFinite\(voice.level\)/);
  assert.match(source, /'--bar-level': level \* weight/);
  assert.match(source, /if \(voice.status === 'idle'\) return draft/);
  assert.match(source, /if \(voice.status === 'idle'\) return null/);
  assert.match(source, /aria-label="Descartar dictado"/);
  assert.match(source, /aria-label=\{finishLabel\}/);
  assert.match(css, /\.voice-live-confirmed\s*\{ color: var\(--ink\)/);
  assert.match(css, /\.voice-live-partial\s*\{ color: var\(--muted\)/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*animation: none !important; transition: none !important/);
  for (const file of ['ChatCard', 'PhantomChat', 'PhantomOrchestrator']) {
    const component = readFileSync(path.join(root, `src/components/${file}.jsx`), 'utf8');
    assert.match(component, /<VoiceTranscript voice=\{voice\} draft=\{draft\}/);
    assert.doesNotMatch(component, /hint="Esc descarta/);
    assert.match(component, /value=\{preview\} readOnly=\{voice.status !== 'idle'\}/);
    assert.match(component, /sendAction\(/);
    assert.match(component, /canSubmit\(/);
  }
});

test('reading and state inks retain AA on opaque wells, including a white image behind them', () => {
  const rgb = tokenColor;
  const luminance = relativeLuminance;
  const contrast = (a, b) => (Math.max(luminance(a), luminance(b)) + .05) / (Math.min(luminance(a), luminance(b)) + .05);
  for (const token of ['well', 'well-raised', 'well-terminal', 'terminal-bg']) {
    // tokenColor rejects alpha, transparent and anything but opaque hex, var() or color-mix.
    assert.doesNotMatch(rawToken(token), /transparent|#[\da-f]{8}\b|#[\da-f]{4}\b/i, 'Wells have no alpha channel');
    const alpha = 1;
    for (const background of [[0, 0, 0], [1, 1, 1], rgb('surface-3')]) {
      const composite = rgb(token).map((v, i) => v * alpha + background[i] * (1 - alpha));
      assert.deepEqual(composite, rgb(token), 'A white image cannot penetrate the well');
      for (const ink of ['ink', 'muted', 'ink-3', 'working', 'attention', 'action', 'success', 'danger']) {
        const ratio = contrast(rgb(ink), composite);
        assert.ok(ratio >= 4.5, `--${ink} on --${token}: ${ratio.toFixed(2)} < 4.5`);
      }
    }
  }
  assert.ok(contrast(rgb('on'), rgb('on-ink')) >= 4.5, 'Solid active keys retain AA');
});

test('chrome reading inks retain AA across the existing CSS atmospheres and project accents', () => {
  const studio = sheets.find(sheet => sheet.name === 'src/studio.css').css;
  const rgb = hex => hex.slice(1).match(/../g).map(value => parseInt(value, 16) / 255);
  const token = tokenColor;
  const over = (front, back, alpha) => front.map((v, i) => v * alpha + back[i] * (1 - alpha));
  const luminance = relativeLuminance;
  assert.equal(rawToken('glass-tint'), 'var(--surface)', 'The glass tint is the object, not another black');
  assert.ok(luminance(token('glass-tint')) <= luminance(token('surface')));
  const sidebar = sheets.find(sheet => sheet.name === 'src/sidebar.css').css;
  const chat = sheets.find(sheet => sheet.name === 'src/chat.css').css;
  const shell = sheets.find(sheet => sheet.name === 'src/shell.css').css;
  const panels = sheets.find(sheet => sheet.name === 'src/panels.css').css;
  assert.doesNotMatch(panels, /\.dock-action\[data-type\][^{}]*\{[^}]*var\(--type\b/);
  assert.match(sidebar, /\.context-menu-panel\s*\{[^}]*background-color: var\(--menu\)/);
  assert.match(chat, /\.pc-models\s*\{[^}]*background: var\(--object-fill\) var\(--menu\)/);
  for (const [, selectors, body] of shell.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (selectors.includes('.dock-action'))
      for (const background of declarations(body, 'background(?:-color)?')) assert.doesNotMatch(background, /var\(--type\b/);
  }
  const backgrounds = [token('bg'), ...[...studio.matchAll(/--atmosphere:[^;}]+/g)]
    .flatMap(([value]) => [...value.matchAll(/#[\da-f]{6}\b/gi)].map(([hex]) => rgb(hex)))];
  // Opaque chrome stays independent of atmospheres and project accents.
  for (const accent of ['action', 'attention', 'success', 'danger', 'ink']) {
    for (const material of ['object-top', 'object-bottom']) {
      for (const background of backgrounds) {
        const plane = token(material);
        const composite = over(plane, background, 1);
        for (const ink of ['ink', 'ink-on-glass']) {
          const a = luminance(token(ink)), b = luminance(composite);
          const ratio = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
          assert.ok(ratio >= 4.5, `--${ink} on --${material}/${accent}: ${ratio.toFixed(2)} < 4.5`);
        }
      }
    }
  }
});

test('materials retire the old activity glint and keep auxiliary status indicators still', () => {
  const canvas = sheets.find(sheet => sheet.name === 'src/canvas-ui.css').css;
  assert.doesNotMatch(canvas, /--filo-|@keyframes\s+filo-/);
  const flash = canvas.match(/\.canvas-node::after\s*\{([^}]+)\}/)[1];
  assert.equal(declarations(flash, 'padding')[0], 'var(--object-ring-width)');
  assert.equal(declarations(flash, 'inset')[0], '0');
  assert.equal(declarations(flash, 'mask-composite')[0], 'exclude');
  assert.equal(declarations(flash, 'pointer-events')[0], 'none');
  assert.match(canvas, /\.canvas-node\.map-flash::after\s*\{\s*animation: map-flash var\(--map-flash-duration\) var\(--ease-settle\)/);
  assert.equal(rootDeclarations(canvas, '--map-flash-duration')[0], '900ms');
  assert.equal(rootDeclarations(canvas, '--dur-open')[0], '320ms');
  const trace = sheets.find(sheet => sheet.name === 'src/activity-trace.css').css;
  // Sistema v3 · vida (deroga la cometa de 5,6 s / 7 s): una luz fina en tinta da la vuelta al aro cada 3,2 s
  // y «lista» destella una vez 0,9 s. Aro enmascarado de --trace-width en pantalla y capa propia.
  assert.equal(rootDeclarations(canvas, '--trace-width')[0], '1.5px');
  assert.deepEqual([...rootDeclarations(canvas, '--trace-duration'), ...rootDeclarations(canvas, '--working-head')], []);
  assert.match(trace, /\[data-state="pulse-working"\]::before\s*\{[^}]*conic-gradient\(from 0deg[^}]*var\(--ink\)[^}]*animation: trace-orbit 3200ms steps\(\d+\) infinite/);
  assert.doesNotMatch(trace.match(/\[data-state="pulse-working"\]::before\s*\{([^}]*)\}/)[1], /--working|--success/, 'lo que está en curso se marca en tinta');
  assert.match(trace, /\[data-state="pulse-success"\]\s*\{[^}]*animation: trace-flash 900ms var\(--ds-ease\) 1;/);
  assert.match(trace, /@keyframes trace-orbit \{ to \{ rotate: 360deg; \} \}/);
  assert.doesNotMatch(trace, /@property|--trace-angle/, 'el giro es solo-compositor: rotate, no una propiedad registrada');
  assert.match(trace, /will-change: transform/);
  assert.match(trace, /contain: strict/);
  assert.match(trace, /mask: linear-gradient\(#000 0 0\) content-box exclude, linear-gradient\(#000 0 0\)/);
  assert.doesNotMatch(trace, /drop-shadow|stroke-dash|pulse-attention|pulse-turn/);
  assert.match(trace, /\.studio-concentration \.canvas-node > \.activity-trace\s*\{\s*display: none/);
  assert.match(trace, /\.canvas-node:is\(\[data-lod="far"\], \[data-lod="dot"\]\) > \.activity-trace/);
  assert.match(trace, /prefers-reduced-motion: reduce[\s\S]*\.canvas-node > \.activity-trace\s*\{\s*display: none/);
  const source = ['src/components/Canvas.jsx', 'src/components/canvas/CanvasNode.jsx'].map(file => readFileSync(path.join(root, file), 'utf8')).join('\n');
  assert.doesNotMatch(source, /PixelField|PIXEL_KIND/);
  assert.match(source, /\(level === 'full' \|\| level === 'mid'\) && \(state === 'working' \|\| state === 'finished'\) && <ActivityTrace key=\{state\}/);
  for (const state of ['working', 'error', 'success']) assert.match(canvas, new RegExp(`\\.canvas-node\\.pulse-${state}\\s*\\{\\s*--pulse:`));
  for (const name of ['canvas-ui', 'terminal', 'chat', 'phantom-chat', 'sidebar', 'studio']) {
    const css = sheets.find(sheet => sheet.name === `src/${name}.css`).css;
    // The thread's live mark and verb shine (chat.css), the header's working mark (canvas-ui.css)
    // and the rail's working session mark (sidebar.css, opacity only) are the only loops allowed.
    const loops = [...css.matchAll(/animation\s*:\s*([\w-]+)[^;}]*\binfinite\b/g)].map(match => match[1]);
    assert.deepEqual(loops.filter(loop => !(name === 'chat' && ['pc-live', 'pc-shine'].includes(loop)) && !(name === 'canvas-ui' && loop === 'panel-state-breathe') && !(name === 'sidebar' && loop === 'rail-breathe')), [], `${name}: no continuous material/status animation`);
  }
  const sidebar = sheets.find(sheet => sheet.name === 'src/sidebar.css').css;
  assert.match(sidebar, /\.rail-session-row\[data-state="working"\] > button > \.rail-agent-mark \{ animation: rail-breathe 2\.4s ease-in-out infinite; \}/);
  assert.match(sidebar, /@keyframes rail-breathe \{ 0%, 100% \{ opacity: \.55; \} 50% \{ opacity: 1; \} \}/);
  assert.match(sidebar, /@media \(prefers-reduced-motion: reduce\) \{[^@]*\.project-rail \.rail-agent-mark \{ animation: none !important; \}/);
});

test('Sistema v3 · vida: un gesto por estado con sus duraciones, y el fondo vivo alrededor del panel', () => {
  const canvas = sheets.find(sheet => sheet.name === 'src/canvas-ui.css').css;
  const motion = sheets.find(sheet => sheet.name === 'src/canvas-motion.css').css;
  const journey = sheets.find(sheet => sheet.name === 'src/terminal-journey.css').css;
  const chat = sheets.find(sheet => sheet.name === 'src/chat.css').css;
  // Trabajando: la palabra brilla 2,2 s, el paso en curso 2,8 s, el cursor parpadea 1,1 s y la marca de la fase late.
  assert.match(motion, /\[data-panel-state="working"\] > \.node-header > \.panel-state > \.panel-state-word\s*\{[^}]*background-clip: text;[^}]*animation: life-shine 2200ms steps\(44\) infinite/);
  assert.match(journey, /\.tj-step\[data-s="running"\] > b\s*\{[^}]*animation: tj-shine 2800ms steps\(56\) infinite/);
  assert.match(chat, /animation: pc-shine 2\.8s steps\(56\) infinite/);
  assert.match(journey, /\.pt-card-caret \{ animation: tj-caret 1100ms step-end infinite; \}/);
  assert.match(journey, /\.tj-ticks > i\[data-s="running"\] \{[^}]*animation: tj-pulse/);
  // Te necesita: el aro respira y el punto emite un anillo, los dos a 2,4 s.
  assert.match(motion, /\.canvas-node\[data-panel-state="attention"\]:not\(\.selected, \.is-dragging, \.focused\)::before \{ animation: life-need 2400ms ease-in-out infinite;/);
  assert.match(motion, /\.panel-state\[data-tone="attention"\] > \.panel-state-mark::after\s*\{[^}]*animation: life-ping 2400ms/);
  // Lista: el punto salta una vez; cambio de estado: palabra y motivo con un fundido de 2 px y 180 ms.
  assert.match(motion, /\[data-panel-state="finished"\] > \.node-header > \.panel-state > \.panel-state-mark \{ animation: life-pop 420ms var\(--ds-ease\) 1; \}/);
  assert.match(motion, /:is\(\.panel-state > \.panel-state-word, \.panel-now\) \{ animation: life-word var\(--ds-dur-2\)/);
  assert.equal(rootDeclarations(canvas, '--ds-dur-2')[0], '180ms');
  assert.match(motion, /@keyframes life-word \{ from \{ opacity: 0; transform: translateY\(2px\); \} \}/);
  // Desfase: retraso propio por panel y por paso.
  for (const css of [motion, journey]) assert.match(css, /animation-delay: (?:calc\()?var\(--life-lag, 0ms\)/);
  // Fondo vivo: seleccionado fijo, arrastrando pleno, trabajando late 2 s, te necesita una onda cada 2,4 s, lista dos ondas.
  assert.match(motion, /\.canvas-halo\[data-kind="selected"\] \{ opacity: \.6; \}/);
  assert.match(motion, /\.canvas-halo\[data-kind="dragging"\] \{ opacity: 1; \}/);
  assert.match(motion, /\.canvas-halo\[data-kind="working"\] \{ --halo-ink: var\(--working\); opacity: \.55; animation: halo-breathe 2s ease-in-out infinite;/);
  assert.match(motion, /\.canvas-halo\[data-kind="attention"\] \{ --halo-ink: var\(--attention\); opacity: \.3; \}/);
  assert.match(motion, /::after\s*\{[^}]*animation: halo-ripple 2400ms/);
  assert.match(motion, /\.canvas-halo\[data-kind="done"\]::after \{[^}]*animation-iteration-count: 2;/);
  // Llegada de un aviso: aro y onda una vez; el minimapa late una vez.
  assert.match(motion, /\.canvas-burst \{[^}]*animation: life-burst 720ms var\(--ds-ease\) both/);
  assert.match(motion, /\.canvas-shock \{[^}]*animation: life-shock 1100ms var\(--ds-ease\) both/);
  assert.match(motion, /\.minimap-node\[data-pulse\] \{[^}]*animation: minimap-alert 640ms/);
  // Nunca medidas: los fotogramas tocan opacidad, máscara, fondo, ángulo, sombra de anillo o transform.
  const trace = sheets.find(sheet => sheet.name === 'src/activity-trace.css').css;
  for (const css of [motion, trace]) for (const [, name, body] of css.matchAll(/@keyframes ([\w-]+) \{((?:[^{}]*\{[^{}]*\})*[^{}]*)\}/g))
    assert.doesNotMatch(body, /(?<![-\w])(?:width|height|left|top|right|bottom|inset|padding|margin|x|y|r)\s*:/, `${name} anima una medida`);
  const node = readFileSync(path.join(root, 'src/components/canvas/CanvasNode.jsx'), 'utf8');
  assert.match(node, /const near = !anyFocused && \(level === 'full' \|\| level === 'mid'\)/, 'nada por debajo del 45 %');
  assert.match(node, /haloBox\(geometry, haloStep\)/);
  assert.match(node, /<TerminalActivityStatus key=\{state\}/, 'la palabra entra de nuevo al cambiar de estado');
});

test('deep black planes step up in order and menus share the object material', () => {
  const canvas = sheets.find(sheet => sheet.name === 'src/canvas-ui.css').css;
  const menus = sheets.find(sheet => sheet.name === 'src/menus.css').css;
  const studio = sheets.find(sheet => sheet.name === 'src/studio.css').css;
  const level = name => Math.round(tokenColor(name)[0] * 255);
  const ladder = ['bg', 'terminal-bg', 'surface', 'surface-2', 'surface-3'].map(name => relativeLuminance(tokenColor(name)));
  assert.deepEqual(ladder, [...ladder].sort((a, b) => a - b), 'Planes must step from the black canvas upwards.');
  assert.ok(level('bg') <= 10, 'The canvas stays near black.');
  assert.ok(level('surface-3') <= 42, 'No plane rises into mid grey.');
  assert.match(menus, /background-color: var\(--menu\)/);
  // canvas-ui.css is the single source of truth; studio.css inherits the planes.
  for (const name of ['bg', 'well', 'surface', 'surface-2', 'surface-3', 'terminal-bg', 'well-terminal']) {
    assert.equal(declarations(canvas, `--${name}`).length, 1, `--${name} is declared once in canvas-ui.css`);
    assert.deepEqual(declarations(studio, `--${name}`), [], `studio.css inherits --${name}`);
  }
  assert.equal(rootDeclarations(canvas, '--menu')[0], 'var(--surface)');
  assert.equal(rootDeclarations(canvas, '--dot')[0], 'color-mix(in srgb, #f2f0eb 5%, transparent)');
  assert.doesNotMatch(canvas, /var\(--dot-major\)/);
  // Grid «escala»: a fine dot and a major dot, each its own token.
  assert.match(canvas, /radial-gradient\(circle, var\(--grid-dot-major\) 1\.25px, transparent 1\.75px\), radial-gradient\(circle, var\(--grid-dot\) 1px, transparent 1\.5px\)/);
  assert.match(menus, /background-image: var\(--object-fill\)/);
  assert.match(menus, /mask-composite: exclude/);
  assert.match(menus, /select:not\(\[multiple\]\):not\(\[size\]\)\s*\{[^}]*appearance: base-select/);
  assert.match(menus, /::picker\(select\)\s*\{[^}]*appearance: base-select/);
  // The current value is ink, weight and a mark; the only fill is hover/keyboard.
  assert.match(menus, /\[aria-selected="true"\]:not\(:hover, :focus-visible\)[^{]*\{[^}]*background: none/s);
  assert.doesNotMatch(menus, /outline:\s*2px/);
});

test('stable badge palette is defined, rail uses state and active switches stay ivory with dark indicators', () => {
  const canvas = sheets.find(sheet => sheet.name === 'src/canvas-ui.css').css;
  for (const [name, value] of Object.entries({ steel: 'oklch(0.64 0.11 250)', mint: 'oklch(0.64 0.10 165)', honey: 'oklch(0.64 0.11 85)', coral: 'oklch(0.64 0.11 30)', violet: 'oklch(0.64 0.10 300)', petrol: 'oklch(0.64 0.10 210)', neutral: 'oklch(0.36 0.008 260)', working: '#5d7521', attention: '#b5872f', ink: '#fff' }))
    assert.equal(rootDeclarations(canvas, `--badge-${name}`)[0], value);
  for (const { name, css } of sheets) for (const [, selectors, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    for (const value of declarations(body, 'background(?:-color|-image)?')) {
      if (!/var\(--badge-/.test(value)) continue;
      if (name === 'src/settings.css') {
        assert.match(selectors.trim(), /^\.st-ico(?:\[data-tone="(?:steel|violet)"\])?$/);
        assert.match(value, /^var\(--badge-(?:neutral|steel|violet)\)$/);
      } else if (name === 'src/chat.css') {
        for (const selector of split(selectors.trim(), ',')) assert.match(selector, /^\.pc-session-badge(?:\[data-provider="(?:claude|opencode|codex)"\]|\.is-(?:permission|folder|model))?$/);
        assert.match(value, /^var\(--badge-(?:neutral|coral|mint|steel|violet)\)$/);
      } else {
        assert.equal(name, 'src/sidebar.css');
        assert.match(selectors.trim(), /(?:\.rail-agent-mark|\.project-initials)$/);
        assert.doesNotMatch(value, /--badge-(?:steel|mint|honey|coral|violet|petrol)/, 'Type mode is not enabled');
      }
    }
  }
  const source = readFileSync(path.join(root, 'src/components/Settings.jsx'), 'utf8');
  const categories = source.match(/const CATEGORIES = \[([\s\S]*?)\n\];/)[1];
  assert.equal([...categories.matchAll(/\['[^']+', '[^']+', \w+, '(?:neutral|steel|violet)'\]/g)].length, 8);
  for (const [id, tone] of [['git', 'steel'], ['data', 'steel'], ['voice', 'violet']]) assert.match(categories, new RegExp(`\\['${id}', '[^']+', \\w+, '${tone}'\\]`));
  assert.doesNotMatch(categories, /'working'|'success'|'attention'|'danger'|'accent'/);
  assert.match(source, /className="st-ico" data-tone=\{tone\}/);
  const css = sheets.find(sheet => sheet.name === 'src/settings.css').css;
  assert.match(css, /\.st-ico\s*\{[^}]*width: var\(--badge-size\); height: var\(--badge-size\); border-radius: 50%; background: var\(--surface-3\); color: var\(--muted\)/);
  assert.doesNotMatch(css, /\.st-ico\[data-tone/, 'Sistema v3: settings discs are neutral');
  assert.doesNotMatch(css, /(?:hover|active|aria-current)[^{]*\.st-ico\s*\{/);
  assert.match(css, /\.st-switch\[aria-checked="true"\]\s*\{\s*background: var\(--on\)/);
  assert.match(css, /\.st-switch\[aria-checked="true"\] > i\s*\{[^}]*background: var\(--on-ink\)/);
  assert.match(css, /\.st :is\(button, input, select, textarea, summary\):focus-visible\s*\{\s*outline: 0; box-shadow: inset 0 0 0 1px var\(--ds-edge-focus\), var\(--ds-focus-ring\)/);
  const incorporaciones = sheets.find(sheet => sheet.name === 'src/incorporaciones.css').css;
  assert.match(incorporaciones, /\.inc-switch\[aria-checked="true"\]\s*\{\s*background: var\(--on\)/);
  assert.match(incorporaciones, /\.inc-switch\[aria-checked="true"\] i\s*\{[^}]*background: var\(--on-ink\)/);
  const branches = sheets.find(sheet => sheet.name === 'src/branches.css').css;
  assert.doesNotMatch(branches, /\.br-button\.is-armed[^{}]*\{[^}]*var\(--success\)/);
  const terminal = sheets.find(sheet => sheet.name === 'src/terminal.css').css;
  for (const provider of ['claude', 'opencode', 'codex', 'agent']) {
    assert.equal(declarations(terminal, `--hue-${provider}`)[0], 'var(--ink)', `${provider} chrome is decorative, not a state`);
  }
});

test('E4 settings use flat groups, inset dividers and borderless aligned controls', () => {
  const canvas = sheets.find(sheet => sheet.name === 'src/canvas-ui.css').css;
  const css = sheets.find(sheet => sheet.name === 'src/settings.css').css;
  for (const [name, value] of Object.entries({ 'inspector-width': '320px', 'interior-flat': 'var(--surface-2)', 'r-group': 'max(8px, calc(var(--r-obj) - var(--box-pad)))', 'section-gap': '8px', 'group-gap': '12px', 'row-py': '12px', 'divider-inset': 'calc(var(--row-px) + var(--icon-col) + var(--row-gap))', 'settings-switch-width': '32px', 'settings-switch-height': '18px', 'settings-switch-thumb': '12px', 'settings-slider-height': '32px', 'control-off': '#4e4e50' }))
    assert.equal(rootDeclarations(canvas, `--${name}`)[0], value, name);
  assert.match(css, /\.inspector-host\.settings-sheet\s*\{[^}]*inset: var\(--gutter\) var\(--gutter\) var\(--gutter\) auto;[^}]*width: min\(var\(--inspector-width\)/);
  assert.match(css, /\.st-list\s*\{[^}]*border: 0; border-radius: var\(--r-group\); background: var\(--interior-flat\); box-shadow: none/);
  assert.match(css, /\.st-nav li \+ li::before\s*\{ left: var\(--divider-inset\)/);
  assert.match(css, /:is\(:hover, :active\) \+ \*::before/);
  assert.match(css, /\.st-row:hover\s*\{ background-color: var\(--row-hover\)/);
  assert.match(css, /\.st-row:active\s*\{ background-color: var\(--row-press\)/);
  // Sistema v3: 32px fields on --surface-2; the hairline is the shared field edge (plugins.css), focus turns it to --focus-ink.
  assert.match(css, /\.st :is\(\.st-input, \.st-select\)\s*\{[^}]*min-height: 32px; border-color: var\(--hairline\); background: var\(--surface-2\); box-shadow: none/);
  assert.match(css, /\.st :is\(\.st-input:not\(textarea\), \.st-select\) \{ height: 32px; \}/);
  assert.match(css, /\.st :is\(\.st-input, \.st-select\):is\(:focus, :focus-visible\)\s*\{ outline: none; border-color: var\(--focus-ink\); box-shadow: none/);
  assert.match(css, /\.st-switch > i\s*\{[^}]*transition: transform 200ms var\(--ease-settle\)/);
  // Sistema v3: a 32 × 18 switch with a 12px thumb that travels 14px.
  assert.match(css, /\.st-switch \{[^}]*width: var\(--settings-switch-width\); height: var\(--settings-switch-height\)/);
  assert.match(css, /\.st-switch > i \{[^}]*width: var\(--settings-switch-thumb\); height: var\(--settings-switch-thumb\)/);
  assert.match(css, /\.st-switch\[aria-checked="true"\] > i\s*\{ transform: translateX\(14px\)/);
  for (const [, selectors, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (selectors.includes('.settings-sheet') || selectors.trim() === '.st-slider' || selectors.trim() === '.st-slider-fill') continue;
    for (const value of declarations(body, 'background(?:-image)?')) assert.doesNotMatch(value, /gradient\(|--object-(?:fill|ring)/, selectors);
    for (const value of declarations(body, '(?:scale|translate)')) assert.equal(value, 'none');
    for (const value of declarations(body, 'border')) assert.match(value, /^(0|none)\b/);
  }
  assert.match(css, /@media \(pointer: coarse\)/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[^}]*transition: none !important/);
});

test('E4 identity reuses Titi, preserves legacy preference keys and stops decorative rest', () => {
  const source = file => readFileSync(path.join(root, file), 'utf8');
  for (const file of ['src/App.jsx', 'src/components/Appearance.jsx', 'src/components/GengarMascot.jsx']) assert.doesNotMatch(source(file), /assets\/gengar|Mostrar Gengar|title="Gengar"/);
  assert.match(source('src/components/Appearance.jsx'), /label="Mostrar Titi" checked=\{appearance.gengar\}/);
  assert.match(source('src/components/Appearance.jsx'), /update\(\{ gengarIntensity: Number\(e.target.value\) \}\)/);
  assert.match(source('src/App.jsx'), /identity=\{appearance.gengar && view.nodes.some\(node => !node.data\?\.hidden\)\}/);
  assert.doesNotMatch(source('src/App.jsx'), /<PhantomFace|--gengar-art/);
  assert.doesNotMatch(source('src/components/PhantomChat.jsx'), /PhantomGlyph|PhantomFace/);
  assert.match(source('src/components/Glyphs.jsx'), /still data-operation-glyph="titi"/);
  assert.match(source('src/components/TitiGhost.jsx'), /useSpriteMotion\(canvasRef, !still && !\['calm', 'asleep'\].includes\(mood\)\)/);
  assert.match(source('src/components/TitiGhost.jsx'), /cancelAnimationFrame\(raf\)/);
  const canvas = sheets.find(sheet => sheet.name === 'src/canvas-ui.css').css;
  for (const [name, value] of Object.entries({ 'identity-glyph-size': '16px', 'identity-ink': 'var(--on)' })) assert.equal(rootDeclarations(canvas, `--${name}`)[0], value);
  // Titi lives outside the dock, on its baseline; concentration hides it instead of dimming it.
  const notch = source('src/components/ActivityNotch.jsx');
  assert.match(notch, /<span ref=\{face\} className="dock-titi" data-hidden=\{concentration \|\| undefined\}>/);
  assert.match(notch, /<TitiGhost state=\{moment \|\| voice\.state\}[^>]*size=\{36\}[^>]*data-identity="dock"/);
  // At rest the dock falls silent only with the tray closed and Titi on screen; then Titi opens the tray.
  assert.match(notch, /const quiet = !!voice\?\.silent && !stale && !open && !concentration;/);
  assert.match(notch, /<button ref=\{attach\} type="button" className="dock-titi" aria-label="Todo en orden\. Abrir la bandeja" aria-expanded=\{!!control\.open\} aria-controls="activity-tray" onClick=\{\(\) => control\.onToggle\('needs'\)\}>/);
  assert.match(notch, /control=\{quiet \? \{ open, onToggle, buttonRef \} : null\}/);
  assert.match(source('src/shell.css'), /button\.dock-titi:focus-visible \{ box-shadow: 0 0 0 1px var\(--ds-edge-focus\), var\(--ds-focus-ring\); \}/);
  assert.doesNotMatch(notch, /PhantomFace/);
  for (const name of ['identity-size', 'identity-inset']) assert.deepEqual(rootDeclarations(canvas, `--${name}`), [], `--${name} is retired`);
});

test('attention aliases colour only the masked panel ring and compact marks, never surfaces or wells', () => {
  const aliases = new Set(['--attention', '--warning', '--tone', '--pc-tone', '--badge-attention']);
  const references = value => [...value.matchAll(/var\((--[\w-]+)/g)].map(match => match[1]);
  const usesAttention = value => /#(?:f5c04a|b5872f)\b|rgba?\(\s*245[, ]+192[, ]+74\b/i.test(value) || references(value).some(name => aliases.has(name));
  let changed;
  do {
    changed = false;
    for (const { css } of sheets) for (const [, name, value] of css.matchAll(/(--[\w-]+)\s*:([^;}]+)/g)) {
      if (!aliases.has(name) && usesAttention(value)) { aliases.add(name); changed = true; }
    }
  } while (changed);
  const marks = /(?:\.rail-session-dot\.warning|\.rail-session-flag|\.status-dot\.(?:connecting|disconnected)|\.host-indicator\.(?:connecting|reconnecting) i|\.rail-usage-(?:track|bar)\[data-tone="warn"\] > i|\.pt-card-now\[data-tone="attention"\] > i|\.pt-card-line\.is-current::before|\.reference-timeline button|\.phantom-chat-toggle:is\([^{}]+\)::after|\.pd-tab-dot|\.pd-session\[data-tone="attention"\] \.pd-dot|\.notch-dot|\.phantom-launcher-dot|\.pc-context-bands li\.is-watch > i|\.rp-dirty-dot|\.rp-mix-seg\.is-conflict|\.rp-mix-key\.is-conflict i|\.rp-side-mix \.is-conflict|\.pc-dep i|\.tj-ticks > i\[data-s="blocked"\]|\.project-rail \.rail-project-needs-dot|\.st-status\[data-tone="warn"\]::before|\.br-warning::before|\.br-notice:is\(\.is-ok, \.is-warn\) > :first-child::before|\.cc-blocked::before|\.cc-stale:not\(\.cc-freshness > \*\)::before|\.pc-title p\.is-stale::before|\.pc-zone-decide \.pc-card-reason::before|\.pc-card-reason\.is-alert::before)$/;
  // Sistema v3 «color solo en el punto»: each of those text marks is a 6px dot, the text itself stays --muted.
  for (const [sheet, selector] of [['plugins', '.pc-card-reason.is-alert::before'], ['branches', '.br-warning::before'], ['settings', '.st-status[data-tone]::before']]) {
    const css = sheets.find(entry => entry.name === `src/${sheet}.css`).css;
    const body = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find(([, selectors]) => split(selectors.trim(), ',').includes(selector))?.[2] || '';
    assert.match(body, /width: 6px; height: 6px/, `${sheet}: ${selector} is a 6px dot`);
  }
  const bad = [];
  for (const { name, css } of sheets) for (const [, selectors, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    for (const declaration of body.split(';')) {
      const match = declaration.match(/^\s*([\w-]+)\s*:\s*([\s\S]*)$/);
      if (!match) continue;
      const [, property, value] = match;
      if (!/^(?:background(?:-[\w-]+)?|border(?:-[\w-]+)?|outline(?:-[\w-]+)?|box-shadow|filter|fill|stroke)$/.test(property) || !usesAttention(value)) continue;
      for (const selector of split(selectors.trim(), ',')) {
        if (/^background(?:-color)?$/.test(property) && marks.test(selector)) continue;
        if (property === 'stroke' && selector.includes('.phantom-face')) continue;
        if (name === 'src/sidebar.css' && property === 'background' && value.trim() === 'var(--badge-attention)' && selector === '.rail-session-row[data-state="attention"] > button > .rail-agent-mark') continue;
        if (name === 'src/canvas-ui.css' && property === 'background' && value.trim() === 'var(--attention-ring)' && /^\.canvas-node\[data-panel-state="attention"\]::(?:before|after)$/.test(selector)) continue;
        // Sistema v3 · vida: el anillo que emite el punto, los puntos del halo y de la onda y el aro de llegada son marcas, no superficies.
        if (name === 'src/canvas-motion.css' && ((property === 'background-image' && /^radial-gradient\(circle, var\(--(?:halo-ink|event)\) calc\(/.test(value.trim())) || (property === 'box-shadow' && /^0 0 0 /.test(value.trim())))) continue;
        bad.push(`${name}: ${selector}: ${property}: ${value}`);
      }
    }
  }
  assert.deepEqual(bad, [], 'Attention is ink, a compact mark or the masked panel ring, never a tinted surface');
  const terminal = sheets.find(sheet => sheet.name === 'src/terminal.css').css;
  assert.match(terminal, /\.pt-state\s*\{[^}]*background: var\(--fill-2\)/);
  assert.doesNotMatch(terminal, /\.pt-state\s*\{[^}]*background:[^;}]*currentColor/);
  const canvas = sheets.find(sheet => sheet.name === 'src/canvas-ui.css').css;
  assert.equal(rootDeclarations(canvas, '--attention-ring')[0], 'color-mix(in srgb, var(--attention) 80%, transparent)');
  assert.match(canvas, /\.canvas-node\[data-panel-state="attention"\]::before\s*\{\s*background: var\(--attention-ring\)/);
});

test('Sistema v3 en producción: canvas bars share one row, navigation at natural width, dock in the room left', () => {
  const canvas = sheets.find(sheet => sheet.name === 'src/canvas-ui.css').css;
  const source = readFileSync(path.join(root, 'src/components/Canvas.jsx'), 'utf8');
  assert.match(canvas, /--nav-space: calc\(var\(--nav-width, 0px\) \+ 24px \+ var\(--titi-room\)\)/);
  assert.match(canvas, /\.app-shell:has\(\.activity-dock \.dock-titi\) \{ --titi-room: 44px; \}/, 'Titi keeps its 44px out of the dock room');
  assert.match(canvas, /\.app-shell\[data-nav-lift\]:not\(\.studio-focused\) \{ --nav-space: var\(--titi-room\); --nav-lift: calc\(var\(--dock-h\) \+ 8px\); \}/);
  assert.doesNotMatch(canvas, /--tools-column|@media[^{]*\{ \.app-shell[^{]*\{ --nav-space: 0px/, 'no fixed navigation column and no window breakpoints for the lift');
  assert.match(source, /shell\.style\.setProperty\('--nav-width', `\$\{node\.offsetWidth\}px`\)/);
  assert.match(source, /shell\.toggleAttribute\('data-nav-lift', !!free && free\.clientWidth < 900\)/);
  assert.match(source, /<div ref=\{navShelf\} className="canvas-navigation"/);
});

test('Sistema v3 en producción: terminal, colour, gestures and notices keep their published recipes', () => {
  const css = name => sheets.find(sheet => sheet.name === `src/${name}.css`).css;
  // Terminal: well in code, 40px foot, 24px step rows nested 22px with a hairline guide.
  assert.match(css('terminal'), /\.pt-card-screen pre\s*\{[^}]*font: var\(--t-code\);[^}]*color: var\(--muted\)/);
  assert.match(css('terminal'), /\.pt-card-footer\s*\{[^}]*height: 40px/);
  assert.match(css('terminal'), /\.pt-need-line\s*\{[^}]*background: var\(--well-terminal\);[^}]*white-space: nowrap/);
  assert.match(css('terminal-journey'), /\.tj-step\s*\{[^}]*min-height: 24px/);
  assert.match(css('terminal-journey'), /\.tj-step\.is-child\s*\{[^}]*margin-left: 22px;[^}]*linear-gradient\(var\(--hairline\), var\(--hairline\)\) left top \/ 1px 100%/);
  // Señal: solid accent with dark ink in what acts, text selection included everywhere.
  assert.equal(rootDeclarations(css('studio'), '--primary-ink')[0], '#0a0a0a');
  for (const name of ['studio', 'canvas-ui', 'chat'])
    for (const [, body] of css(name).matchAll(/::selection\s*\{([^}]*)\}/g)) assert.match(body, /background: var\(--accent\); color: var\(--primary-ink\)/, `${name}: ::selection`);
  // Gestures: 8px corners with a 1.5px focus-ink ring, 1px guides and a screen-size measure in --on.
  assert.match(css('canvas-ui'), /\[data-handle="se"\]\) \{\s*z-index: 5; font-size: var\(--handle\);[^}]*box-shadow: 0 0 0 calc\(1\.5px \* var\(--overview-scale, 1\)\) var\(--focus-ink\)/);
  assert.match(css('canvas-ui'), /\.canvas-guide\[data-axis="x"\] \{ width: calc\(1px \* var\(--overview-scale, 1\)\); \}/);
  assert.match(css('canvas-ui'), /\.canvas-measure\s*\{[^}]*background: var\(--on\); color: var\(--on-ink\);[^}]*font: var\(--t-code\)/);
  // Notices: status dot, headline name, support line, 28px close and a 6.5s timer for «Terminó».
  assert.match(css('notices'), /\.app-notice-dot \{[^}]*width: 6px; height: 6px;/);
  assert.match(css('notices'), /\.app-notice \.app-notice-close \{[^}]*width: 28px; height: 28px;/);
  assert.match(css('notices'), /animation: app-notice-time 6500ms linear both/);
});

test('Sistema v3 en producción: zoom levels, segmented controls, 32px fields, one chevron and one focus ink', async () => {
  const css = name => sheets.find(sheet => sheet.name === `src/${name}.css`).css;
  // Zoom: four levels at 70/45/25 %; below full the header (and the session body) is rescaled by --lod-k.
  const { lodOf, lodScale } = await import('../src/hooks/canvas-lod.mjs');
  assert.deepEqual([1, .7, .69, .45, .44, .25, .24].map(lodOf), ['full', 'full', 'mid', 'mid', 'far', 'far', 'dot']);
  assert.equal(lodScale(.5), 2);
  assert.match(css('canvas-attention'), /\.canvas-node\[data-lod\] > \.node-header \{ zoom: var\(--lod-k, 1\)/);
  // Segmented: one recipe, a --surface-2 track with --r-group (8px) and 2px inset.
  for (const [sheet, selector] of [['plugins', '.pc-views'], ['plugins', '.pc-tablist'], ['skills', '.sk-segments'], ['hubs', '.hub-tabs'], ['tools', '.tw-tabs']])
    assert.match(css(sheet), new RegExp(`${selector.replace('.', '\\.')} \\{[^}]*padding: 2px;[^}]*border-radius: var\\(--r-group\\); background: var\\(--surface-2\\); box-shadow: none`), `${sheet}: ${selector}`);
  // Fields and search boxes: 32px, --surface-2, a hairline edge; focus turns the edge to --focus-ink without a halo.
  assert.match(css('tools'), /\.tw-field > :is\(input, select\) \{ height: 32px; \}/);
  assert.match(css('canvas-ui'), /\.tool-search \{[^}]*height: 32px; min-height: 32px;[^}]*border: 1px solid var\(--hairline\); border-radius: var\(--r-ctl\); background: var\(--surface-2\); box-shadow: none/);
  assert.match(css('plugins'), /\.cc-filters input \{ height: 32px; min-height: 32px;[^}]*border: 1px solid var\(--hairline\)/);
  assert.match(css('tools'), /\.tw-field > :is\(input, select, textarea\):focus-visible[^{]*\{ outline: 0; border-color: var\(--focus-ink\); box-shadow: none/);
  // <details>: no native marker anywhere; one drawn chevron for summaries without an icon.
  assert.match(css('styles'), /summary\{list-style:none\}/);
  assert.match(css('styles'), /details>summary:not\(:has\(svg\)\)::after\{content:"";[^}]*border-style:solid;border-color:currentColor;border-width:0 1\.5px 1\.5px 0;transform:rotate\(-45deg\)/);
  // One keyboard focus ink: no component outline paints the accent any more (background selection keeps its own mark).
  const accentOutlines = sheets.flatMap(({ name, css: text }) => [...text.matchAll(/([^{}]+)\{[^}]*outline:\s*2px solid var\(--accent\)/g)].map(([, selector]) => `${name}: ${selector.trim()}`));
  assert.deepEqual(accentOutlines, ['src/studio.css: .background-option[aria-pressed=true]:focus-visible']);
});

test('neutral CSS fallback agrees between CSS and terminal without losing saved accents or ANSI', () => {
  const studio = sheets.find(sheet => sheet.name === 'src/studio.css').css;
  for (const [name, color] of Object.entries({ attention: '#f5c04a', success: '#65ba83', working: '#c6f135', action: '#c6f135', danger: '#f27670', accent: '#ededed' })) {
    assert.equal(rootDeclarations(studio, `--${name}`)[0], color);
  }
  // Saved preferences keep their key and hex: Marfil stays #f2f0eb and remains the preference default.
  assert.equal(defaults.accent, 'ivory');
  assert.deepEqual(ACCENTS.map(([key, , color]) => [key, color]), [['blue', '#5b9cff'], ['orange', '#f3a45b'], ['green', '#65ba83'], ['red', '#f27670'], ['ivory', '#f2f0eb'], ['lima', '#c6f135']]);
  for (const value of [undefined, null, '', 'missing']) {
    assert.equal(accentColor(value), '#f2f0eb');
    assert.equal(normalizeAppearance({ accent: value }).accent, 'ivory');
  }
  for (const [key, , color] of ACCENTS) {
    assert.equal(accentColor(normalizeAppearance({ v: 4, accent: key }).accent), color);
  }
  const source = readFileSync(path.join(root, 'src/components/TerminalPanel.jsx'), 'utf8');
  const body = source.match(/function phantomTheme\(\) \{([\s\S]*?)\n\}/)[1];
  const theme = tokens => Function('getComputedStyle', 'document', body)(() => ({ getPropertyValue: name => tokens[name] || '' }), { documentElement: {} });
  const fallback = theme({});
  assert.equal(fallback.cursor, rootDeclarations(studio, '--accent')[0]);
  assert.equal(fallback.background, BLACKS.well);
  // --terminal-bg aliases the well, so getComputedStyle hands xterm the same hex.
  assert.equal(rawToken('terminal-bg'), 'var(--well)');
  assert.equal(fallback.background, hexOf(tokenColor('terminal-bg')));
  assert.equal(fallback.foreground, rootDeclarations(studio, '--terminal-ink')[0]);
  assert.equal(fallback.selectionBackground, '#ededed4d');
  const personal = theme({ '--accent': '#f27670', '--terminal-bg': '#151515', '--terminal-ink': '#f2f0eb' });
  assert.equal(personal.cursor, '#f27670');
  assert.equal(personal.background, '#151515');
  assert.equal(personal.foreground, '#f2f0eb');
  const ansi = { black: '#232040', red: '#ff86b7', green: '#7aeec4', yellow: '#f5cf8a', blue: '#7da8ff', magenta: '#c39bff', cyan: '#6fe3f2', white: '#a9a6cf', brightBlack: '#5d5888', brightRed: '#ffa3c8', brightGreen: '#9df4d4', brightYellow: '#f8dca8', brightBlue: '#a0c0ff', brightMagenta: '#d6b8ff', brightCyan: '#98ecf6', brightWhite: '#e4e2f7' };
  for (const [name, color] of Object.entries(ansi)) {
    assert.equal(fallback[name], color);
    assert.equal(personal[name], color);
  }
});

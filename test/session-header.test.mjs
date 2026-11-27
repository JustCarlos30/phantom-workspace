import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = file => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const canvasCss = read('src/canvas-ui.css');
const chatCss = read('src/chat.css');
const terminalCss = read('src/terminal.css');
const node = read('src/components/canvas/CanvasNode.jsx');
const notch = read('src/components/ActivityNotch.jsx');
const canvas = read('src/components/Canvas.jsx');
const chatCard = read('src/components/ChatCard.jsx');
const panel = read('src/components/TerminalPanel.jsx');
const card = read('src/components/TerminalCard.jsx');

test('una sola altura de 48 px para el header de terminal', () => {
  const rules = [...canvasCss.matchAll(/([^{}]*data-type="terminal"[^{}]*>\s*\.node-header)\s*\{([^}]*)\}/g)];
  assert.equal(rules.length, 1);
  assert.match(rules[0][2], /height: 48px; min-height: 48px/);
  assert.equal([...canvasCss.matchAll(/(?:^|\n)\.node-header \{[^}]*\bheight:/g)].length, 0, 'la regla base no repite altura');
});

test('chat.css ya no sube el header a 56 px con :has()', () => {
  assert.doesNotMatch(chatCss, /:has\([^)]*\.pc[^)]*\)\)?\s*>\s*\.node-header\s*\{[^}]*height/);
  assert.doesNotMatch(chatCss, /\.node-header\s*\{[^}]*panel-header-session/);
});

test('los icon-button del header de terminal no se encogen', () => {
  assert.match(canvasCss, /data-type="terminal"\] > \.node-header > \.icon-button \{ flex: none; \}/);
});

test('el estado cede su texto por wrap + altura fija + overflow, sin umbral de 300 px', () => {
  assert.doesNotMatch(canvasCss, /@container terminal-header \(max-width: 300px\)/);
  const state = canvasCss.match(/data-type="terminal"\] > \.node-header > \.panel-state \{([^}]*)\}/);
  assert.ok(state, 'regla de .panel-state en terminal');
  assert.match(state[1], /flex-wrap: wrap/);
  assert.match(state[1], /height: 16px/);
  assert.match(state[1], /overflow: hidden/);
  assert.match(state[1], /flex: 0 1 max-content/);
  assert.match(canvasCss, /data-type="terminal"\] > \.node-header > \.node-title \{ flex: 0 100000 auto; min-width: 96px; \}/);
  assert.match(canvasCss, /data-type="terminal"\] > \.node-header > button\.icon-button:first-of-type \{ margin-left: auto; \}/);
  assert.match(canvasCss, /\.panel-state > \.panel-state-word \{ white-space: nowrap; \}/);
  assert.match(canvasCss, /data-type="terminal"\] > \.node-header > \.panel-now \{ flex: 1 1 0; min-width: 0; \}/);
  assert.match(state[1], /row-gap: 16px/);
  assert.match(canvasCss, /data-type="terminal"\] > \.node-header > \.panel-state > \.panel-state-mark \{ margin: 5px 0; \}/);
  assert.match(notch, /<span className="panel-state-word">\{summary\.label\}<\/span>/);
});

test('CanvasNode y TerminalActivityStatus usan session-state', () => {
  assert.match(node, /from '\.\.\/\.\.\/hooks\/session-state\.mjs'/);
  assert.match(node, /sessionState\(/);
  assert.match(notch, /from '\.\.\/hooks\/session-state\.mjs'/);
  assert.match(notch, /TerminalActivityStatus\(\{[^}]*summary[^}]*\}\)/);
  assert.match(node, /<TerminalActivityStatus[^>]*summary=\{summary\}/);
});

test('el header pinta marca, palabra, acción y tiempo', () => {
  assert.match(notch, /className="panel-state-mark"/);
  assert.match(notch, /className="panel-now"/);
  assert.match(notch, /className="panel-age"/);
  assert.match(canvasCss, /\.panel-age \{[^}]*color: var\(--ink-3\)[^}]*font-variant-numeric: tabular-nums/);
  assert.match(canvasCss, /\.panel-now \{[^}]*color: var\(--muted\)[^}]*text-overflow: ellipsis/);
  assert.match(canvasCss, /:is\(\.overview, \.compact\) > \.node-header > :is\(\.panel-now, \.panel-age\) \{ display: none; \}/);
});

test('ChatCard envía el resumen por onPulse y Canvas lo conserva', () => {
  assert.match(chatCard, /onPulse\?\.\(node\.id, pulse, panelState, /);
  assert.match(chatCard, /now: journey\.activity\?\.label/);
  assert.match(canvas, /chatPulse: \(id, pulse, state = 'rest', summary = null\)/);
  assert.match(canvas, /\{ pulse, state, summary \}/);
  assert.match(node, /chatPulse\?\.summary/);
});

test('data-panel-state y las clases pulse no cambian', () => {
  assert.match(node, /data-panel-state=\{state\}/);
  assert.match(node, /'pulse-success': 'finished'/);
});

test('el glifo dice quién responde', () => {
  assert.match(node, /title=\{`Responde \$\{engine\}`\}/);
  assert.match(node, /<ProviderGlyph provider=/);
});

test('TerminalPanel no renderiza AgentState en la barra y fusiona el contexto', () => {
  assert.doesNotMatch(panel, /<AgentState/);
  const bar = panel.match(/<div className="pt-bar">[\s\S]*?<div className="pt-bar-tools">/)?.[0];
  assert.ok(bar, 'fila única');
  assert.match(bar, /className="pt-context"/);
  assert.match(panel, /status !== 'running' && <span className="pt-session"/);
});

test('status-dot running/connecting sin --success ni --warning', () => {
  for (const state of ['running', 'connecting']) {
    const rule = terminalCss.match(new RegExp(`\\.pt-focus \\.status-dot\\.${state}[^{]*\\{([^}]*)\\}`))?.[1];
    assert.ok(rule, state);
    assert.doesNotMatch(rule, /--success|--warning/);
  }
});

test('sin data-tone="review" en terminal.css ni en journeyVisible', () => {
  assert.doesNotMatch(terminalCss, /data-tone="review"/);
  const visible = card.match(/export const journeyVisible = .*$/m)?.[0];
  assert.ok(visible);
  assert.doesNotMatch(visible, /review/);
});

test('la marca solo respira en working y nunca con prefers-reduced-motion', () => {
  assert.match(canvasCss, /\.panel-state\[data-tone="working"\] > \.panel-state-mark \{ animation: panel-state-breathe 1\.6s/);
  assert.match(canvasCss, /@keyframes panel-state-breathe \{ from \{ opacity: 1; \} to \{ opacity: \.3; \} \}/);
  assert.match(canvasCss, /@media \(prefers-reduced-motion: reduce\) \{ [^{]*\.panel-state-mark \{ animation: none; \} \}/);
});

const journeySrc = read('src/components/TerminalJourney.jsx');

test('TerminalCard no renderiza AgentState ni pt-state en la identidad', () => {
  const identity = card.match(/<div className="pt-card-identity">[\s\S]*?\n    <\/div>/)?.[0];
  assert.ok(identity);
  assert.doesNotMatch(identity, /<AgentState|pt-state/);
});

test('TerminalJourney implementa hideStatus y TerminalCard y TerminalPanel la pasan', () => {
  assert.match(journeySrc, /TerminalJourney\(\{[^}]*hideStatus = false[^}]*\}\)/);
  assert.match(journeySrc, /shown && !hideStatus \? 'tj-status' : 'tj-status tj-sr'/);
  assert.match(card, /<TerminalJourney[^>]*\bhideStatus\b/);
  assert.match(panel, /<TerminalJourney[^>]*\bhideStatus\b/);
});

test('CanvasNode pasa onSummary y solo pinta acción en working/attention', () => {
  assert.match(node, /const onSummary = useCallback\(/);
  assert.match(node, /<TerminalCard[^>]*onSummary=\{onSummary\}/);
  assert.match(node, /<TerminalPanel[^>]*onSummary=\{onSummary\}/);
  assert.match(node, /const live = state === 'working' \|\| state === 'attention';/);
  assert.match(node, /live && journeySummary \?/);
  assert.match(card, /useEffect\(\(\) => \{ onSummary\?\.\(/);
});

test('el título del header de terminal conserva 96 px y la acción cede antes', () => {
  assert.match(canvasCss, /\[data-type="terminal"\] > \.node-header > \.node-title \{ flex: 0 100000 auto; min-width: 96px; \}/);
  assert.match(canvasCss, /\[data-type="terminal"\] > \.node-header > \.panel-now \{ flex: 1 1 0; min-width: 0; \}/);
  assert.match(canvasCss, /@container terminal-header \([^)]*\) \{ [^{]*\.panel-age \{ display: none; \} \}/);
});

test('Terminó sin verificación es tinta', () => {
  assert.match(node, /finished: sessionState\(\{ run: \{ phase: 'completed' \} \}\)/);
  assert.doesNotMatch(canvasCss, /\.panel-state\[data-state="finished"\] \{ color: var\(--success\)/);
});

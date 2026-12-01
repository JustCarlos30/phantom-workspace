import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = file => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const canvasCss = read('src/canvas-ui.css');
const chatCss = read('src/chat.css');
const terminalCss = read('src/terminal.css');
const shellCss = read('src/shell.css');
const modes = read('src/components/chat/ChatPermissions.jsx');
const node = read('src/components/canvas/CanvasNode.jsx');
const notch = read('src/components/ActivityNotch.jsx');
const canvas = read('src/components/Canvas.jsx');
const chatCard = read('src/components/ChatCard.jsx');
const panel = read('src/components/TerminalPanel.jsx');
const card = read('src/components/TerminalCard.jsx');

test('una sola altura de 40 px para la cabecera de todos los paneles', () => {
  const rule = canvasCss.match(/\n\.canvas-node > \.node-header \{([^}]*)\}/)?.[1];
  assert.ok(rule, 'regla común de la cabecera');
  assert.match(rule, /height: 40px; min-height: 40px; padding: 0 8px 0 12px; gap: 8px;/);
  assert.equal([...canvasCss.matchAll(/data-type="terminal"[^{}]*>\s*\.node-header\s*\{/g)].length, 0, 'las sesiones no tienen altura propia');
  assert.doesNotMatch(canvasCss, /\.node-header[^{}]*\{[^}]*height: 48px/);
  assert.equal([...canvasCss.matchAll(/(?:^|\n)\.node-header \{[^}]*\bheight:/g)].length, 0, 'la regla base no repite altura');
});

test('chat.css ya no sube el header a 56 px con :has()', () => {
  assert.doesNotMatch(chatCss, /:has\([^)]*\.pc[^)]*\)\)?\s*>\s*\.node-header\s*\{[^}]*height/);
  assert.doesNotMatch(chatCss, /\.node-header\s*\{[^}]*panel-header-session/);
});

test('las acciones flotan al final de la fila y solo se ven con hover o foco', () => {
  const actions = node.match(/<span className="node-actions">([\s\S]*?)<\/span>\n/)?.[1];
  assert.ok(actions, 'las acciones van juntas en .node-actions');
  for (const label of ['Vigilar sesión', "'Volver al mapa' : 'Enfocar panel'", 'Opciones del panel', 'Cerrar terminal']) assert.ok(actions.includes(label), label);
  const rule = canvasCss.match(/\.canvas-node > \.node-header > \.node-actions \{([^}]*)\}/)?.[1];
  assert.ok(rule);
  assert.match(rule, /position: absolute; top: 0; right: 8px; bottom: 0;/);
  assert.match(rule, /opacity: 0;/);
  assert.match(canvasCss, /\.canvas-node > \.node-header:has\(> \.pc-modes\) > \.node-actions \{ right: calc\(28px \* 2 \+ 22px\); \}/);
  assert.match(canvasCss, /\.canvas-node:is\(:hover, :focus-within, \.focused\) > \.node-header > \.node-actions \{ opacity: 1; \}/);
  assert.match(canvasCss, /@media \(hover: none\) \{ \.canvas-node > \.node-header > \.node-actions \{ opacity: 1; \} \}/);
  assert.match(canvasCss, /\.node-actions > \.icon-button \{ flex: none; \}/);
  assert.match(shellCss, /\.app-shell \.canvas-node > \.node-header \.icon-button \{ width: 28px; height: 28px; border-radius: var\(--r-ctl\); background: none; color: var\(--muted\); \}/);
});

test('punto y palabra nunca se cortan; el motivo cede bajo 520 px', () => {
  const state = canvasCss.match(/\.canvas-node > \.node-header > \.panel-state \{([^}]*)\}/)?.[1];
  assert.ok(state, 'regla de .panel-state');
  assert.match(state, /flex: none;/);
  assert.match(state, /color: var\(--ink\); font: var\(--t-support\); white-space: nowrap;/);
  assert.doesNotMatch(canvasCss, /panel-state \{[^}]*(?:flex-wrap: wrap|row-gap)/);
  assert.match(canvasCss, /\.panel-state > \.panel-state-word \{ white-space: nowrap; \}/);
  assert.match(canvasCss, /\.canvas-node > \.node-header > \.node-title \{ display: flex; flex: 0 1 auto; align-items: center; min-width: 48px; \}/);
  assert.match(canvasCss, /\.node-title > \.title-button \{ min-width: 0; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; \}/);
  assert.match(canvasCss, /\.canvas-node > header\.node-header \{ position: relative; container: node-header \/ inline-size; \}/);
  assert.match(canvasCss, /@container node-header \(max-width: 520px\) \{ \.canvas-node > \.node-header > \.panel-now \{ display: none; \} \}/);
  assert.doesNotMatch(canvasCss, /terminal-header/);
  assert.match(notch, /<span className="panel-state-word">\{summary\.label\}<\/span>/);
});

test('el color vive solo en el punto de 6 px', () => {
  const mark = canvasCss.match(/\.canvas-node > \.node-header > \.panel-state > \.panel-state-mark \{([^}]*)\}/)?.[1];
  assert.ok(mark);
  assert.match(mark, /width: 6px; height: 6px; border-radius: 50%; background: currentColor; color: var\(--ink-3\);/);
  for (const [tone, token] of [['working', 'working'], ['success', 'success'], ['attention', 'attention'], ['error', 'danger']])
    assert.match(canvasCss, new RegExp(`\\.panel-state\\[data-tone="${tone}"\\] > \\.panel-state-mark \\{ color: var\\(--${token}\\); \\}`), tone);
  assert.doesNotMatch(canvasCss, /\.panel-state\[data-tone="[a-z]+"\] \{ color:/, 'la palabra no toma color');
  assert.match(canvasCss, /\.panel-state:is\(\[data-offline\], \[data-state="finished"\]\) > \.panel-state-mark \{ background: transparent; box-shadow: inset 0 0 0 1\.5px var\(--ink-3\); \}/);
  assert.match(notch, /data-offline=\{summary\.offline \|\| undefined\}/);
  assert.match(node, /offline: sessionState\(\{ connected: false \}\)/);
  assert.match(node, /connected === false\) : null;/);
});

test('cabecera: glifo de 16 px en --muted, título en --t-headline y rótulo hairline', () => {
  assert.match(canvasCss, /\.node-glyph \{ display: grid; place-items: center; flex-shrink: 0; width: calc\(16px \* var\(--map-label-scale, 1\)\); height: calc\(16px \* var\(--map-label-scale, 1\)\); color: var\(--muted\); \}/);
  assert.doesNotMatch(canvasCss, /\.canvas-node\.selected \.node-glyph/);
  assert.match(shellCss, /\.node-header \.title-button \{ font: var\(--t-headline\);/);
  assert.match(canvasCss, /\.node-role \{[^}]*border-radius: var\(--r-mark\); background: none; box-shadow: inset 0 0 0 1px var\(--hairline\); color: var\(--muted\); font: var\(--t-micro\);/);
  assert.match(node, /<Icon size=\{16\} \/>/);
});

test('el interruptor Chat · Terminal cierra la cabecera de toda sesión', () => {
  assert.match(node, /import \{ ModeSwitch \} from '\.\.\/chat\/ChatPermissions';/);
  assert.match(node, /<\/span>\n\s*\{node\.type === 'terminal' && !small && <ModeSwitch node=\{node\} workspace=\{workspace\} api=\{api\} notify=\{notify\} disabled=\{!!provider && state === 'working'\} \/>\}\n\s*<\/header>/);
  assert.match(canvasCss, /\.node-header > \.pc-modes\.control-segmented \{ --seg-height: 28px; --seg-pad: 2px; --seg-gap: 2px; flex: none; margin-left: auto; \}/);
  assert.match(canvasCss, /\.node-header > \.pc-modes\.control-segmented > button \{ width: 28px; min-width: 28px; padding: 0; \}/);
  assert.match(canvasCss, /\.node-header > \.pc-modes\.control-segmented > button > span \{ position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset\(50%\);/);
  assert.match(modes, /aria-label="Interfaz de la sesión"/);
  assert.match(modes, /<MessageSquare size=\{14\} aria-hidden="true" \/> : <SquareTerminal size=\{14\} aria-hidden="true" \/>/);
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
  // El estado vive solo en la cabecera: la barra no repite «Conectando…» ni «Sin sesión activa».
  assert.doesNotMatch(panel, /className="pt-session"|sessionLabel\(/);
  const tools = panel.match(/<div className="pt-bar-tools">[\s\S]*?\n      <\/div>/)?.[0];
  assert.ok(tools, 'herramientas de la barra');
  assert.match(tools, /className="pt-size"[^>]*>\{grid\.cols\} × \{grid\.rows\}</, 'tamaño «96 × 24» del proceso');
  for (const label of ['Dictar en esta terminal', 'Reducir texto de la terminal', 'Ampliar texto de la terminal', 'Terminar proceso']) assert.ok(tools.includes(`aria-label="${label}"`), label);
  assert.match(terminalCss, /\.pt-bar \{[^}]*height: 40px;[^}]*background: linear-gradient\(var\(--hairline\), var\(--hairline\)\) left top \/ 100% 1px no-repeat;/);
  assert.match(terminalCss, /\.pt-bar-tools button \{[^}]*min-width: 28px; height: 28px;[^}]*border-radius: var\(--r-ctl\); background: transparent;/);
  assert.match(terminalCss, /\.pt-size \{[^}]*font: var\(--t-code\)/);
});

test('el pie de la tarjeta no repite el estado: dónde, archivos, dictar, Intro y Abrir en 40 px', () => {
  const foot = card.match(/<footer className="pt-card-footer">[\s\S]*?<\/footer>/)?.[0];
  assert.ok(foot);
  assert.doesNotMatch(foot, /sessionLabel\(|status-dot|pt-card-session/);
  for (const piece of ['className="pt-card-location"', '<TouchedFiles', 'aria-label="Dictar en esta sesión"', '<kbd className="pt-card-kbd"', 'Nueva sesión', 'title="Abrir terminal · doble clic"']) assert.ok(foot.includes(piece), piece);
  assert.doesNotMatch(foot, /Confiar en este proyecto/, 'confiar se contesta en el bloque de lo que la sesión te pide');
  assert.match(terminalCss, /\.pt-card-footer \{[^}]*height: 40px;[^}]*background: linear-gradient\(var\(--hairline\), var\(--hairline\)\) left top \/ 100% 1px no-repeat;/);
  assert.match(terminalCss, /\.pt-card-kbd \{[^}]*box-shadow: inset 0 0 0 1px var\(--hairline\)/);
});

test('lo que la sesión te pide se contesta desde la tarjeta con acciones reales', () => {
  assert.match(card, /<Need title=\{`Claude Code pide confiar en \$\{project\}`\}[\s\S]*?onClick=\{trust\}[\s\S]*?aria-label=\{`Confiar en el proyecto \$\{project\}`\}>Confiar en este proyecto<\/button>/);
  assert.match(card, /api\('terminal\.trust', \{ sessionId \}\)/);
  assert.match(card, /\['awaiting_approval', 'awaiting_input'\]\.includes\(tail\?\.screenState\)/);
  assert.match(card, />Abrir para responder<\/button>/);
  assert.match(card, /onClick=\{review\}>Revisar cambios<\/button>/);
  assert.match(card, /changes \? changes\.open\(node\.id\)/);
  assert.match(card, /<RunProgress run=\{agent\.run\}[^>]*onOpen=/);
  assert.match(card, /blocker\.commands\.map\(command => <div key=\{command\} className="pt-run-command"><code>\{command\}<\/code><CopyButton/);
  assert.match(card, /action: 'amend'/);
  assert.match(terminalCss, /\.pt-need, \.pt-run \{[^}]*padding: var\(--s-3\); background: linear-gradient\(var\(--hairline\), var\(--hairline\)\) left top \/ 100% 1px no-repeat;/);
  assert.match(terminalCss, /\.pt-need > strong, \.pt-run-blocker > strong \{[^}]*font: var\(--t-headline\)/);
  assert.match(terminalCss, /\.pt-need-line \{[^}]*background: var\(--well-terminal\);[^}]*font: var\(--t-code\);[^}]*white-space: nowrap;/);
  assert.match(terminalCss, /\.pt-card-action, \.pt-card-icon \{[^}]*height: 28px;/);
});

test('el pozo: líneas en --muted, la actual en --ink, esqueleto al crear y captura atenuada sin sesión', () => {
  assert.match(terminalCss, /\.pt-card-screen pre \{[^}]*font: var\(--t-code\); color: var\(--muted\)/);
  assert.match(terminalCss, /\.pt-card-line\.is-current \{ color: var\(--ink\); \}/);
  assert.match(terminalCss, /\.pt-card:is\(\[data-session="lost"\], \[data-session="exited"\]\) \.pt-card-screen pre \{ opacity: \.55; \}/);
  assert.match(card, /index === currentLine && working && <i className="pt-card-caret"/);
  assert.match(card, /const working = state === 'working' && status === 'running';/);
  assert.match(card, /className="pt-card-skel"[\s\S]*?Preparando una copia del proyecto para esta sesión…/);
  assert.doesNotMatch(terminalCss, /\.pt-card-line\.is-current::before/);
});

test('status-dot running/connecting sin --success ni --warning', () => {
  for (const state of ['running', 'connecting']) {
    const rule = terminalCss.match(new RegExp(`\\.pt-card \\.status-dot\\.${state}[^{]*\\{([^}]*)\\}`))?.[1];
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

test('el punto solo late en working (2 s de opacidad) y nunca con prefers-reduced-motion', () => {
  assert.match(canvasCss, /\.panel-state\[data-tone="working"\] > \.panel-state-mark \{ animation: panel-state-breathe 2s ease-in-out infinite; \}/);
  assert.match(canvasCss, /@keyframes panel-state-breathe \{ 0%, 100% \{ opacity: 1; \} 50% \{ opacity: \.35; \} \}/);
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

test('el motivo trunca detrás de la palabra y el tiempo cierra el texto', () => {
  assert.match(canvasCss, /\.canvas-node > \.node-header > \.panel-now \{ flex: 1 1 0; min-width: 0; overflow: hidden;/);
  assert.match(canvasCss, /\.canvas-node > \.node-header > \.panel-age \{ flex: none; margin-left: auto;/);
  assert.match(canvasCss, /\.panel-now \+ \.panel-age \{ margin-left: 0; \}/);
  assert.match(canvasCss, /:is\(\.panel-now, \.panel-age\) ~ \.pc-modes \{ margin-left: 0; \}/);
});

test('Lista: el header de un run completado usa el vocabulario de sessionState', () => {
  assert.match(node, /finished: sessionState\(\{ run: \{ phase: 'completed' \} \}\)/);
  assert.doesNotMatch(canvasCss, /\.panel-state\[data-state="finished"\] \{ color: var\(--success\)/);
});

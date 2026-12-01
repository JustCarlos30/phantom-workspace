import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Static reading: the hub, the side chat and the Agentes tab use the terminal chat's recipe.
const read = file => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const strip = css => css.replace(/\/\*[\s\S]*?\*\//g, '');
const hub = read('src/components/OrchestratorHub.jsx'), side = read('src/components/PhantomChat.jsx'), agents = read('src/components/PhantomOrchestrator.jsx');
const hubCss = strip(read('src/orchestrator-hub.css')), sideCss = strip(read('src/phantom-chat.css'));
const rule = (css, selector) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, selectors]) => selectors.split(',').some(s => s.trim() === selector)).map(([, , body]) => body).join(';');

test('el hub pasa `docked` a Message y lleva permisos y preguntas al dock de decisión', () => {
  assert.match(hub, /<Message [^>]*\bdocked\b[^>]*\/>/);
  assert.match(hub, /part\.type === 'permission' \|\| part\.type === 'question'\) && part\.status === 'pending'/);
  assert.match(hub, /className="pc-dock oh-decisions"/);
  assert.match(hub, /<QuestionCard [^>]*counter=\{counter\}/);
  assert.match(hub, /<PermissionRow [^>]*counter=\{counter\}/);
});

test('el dock del hub vive entre el hilo y el compositor, fuera del área con scroll del hilo', () => {
  const dock = hub.indexOf('className="pc-dock oh-decisions"');
  assert.ok(dock > hub.indexOf('<Thread key='), 'después del hilo');
  assert.ok(dock < hub.indexOf('<Composer inbox='), 'antes del compositor');
  const thread = hub.slice(hub.indexOf('function Thread('), hub.indexOf('function ThreadLine('));
  assert.doesNotMatch(thread, /pc-dock|<PermissionRow/);
});

test('el chat lateral pasa `docked` y lleva permisos y preguntas al dock', () => {
  assert.match(side, /<Message [^>]*\bdocked\b[^>]*\/>/);
  assert.match(side, /part\.type === 'permission' \|\| part\.type === 'question'\) && part\.status === 'pending'/);
  const dock = side.slice(side.indexOf('<div className="pc-dock">'), side.indexOf('</div>}', side.indexOf('<div className="pc-dock">')));
  assert.match(dock, /<QuestionCard /);
  assert.match(dock, /<PermissionRow /);
});

test('el hub no usa LoaderCircle para «Trabajando» y usa la línea viva', () => {
  assert.doesNotMatch(hub, /LoaderCircle/);
  assert.match(hub, /<p className="pc-working" role="status"><i className="pc-working-mark" aria-hidden="true" \/>/);
});

test('la tarjeta del chat no repite «Trabajando» en el hilo y usa los placeholders de la sesión', () => {
  const card = read('src/components/ChatCard.jsx');
  assert.doesNotMatch(card, /<p className="pc-working" role="status"><i className="pc-working-mark"/);
  assert.match(card, /'Lo que envíes queda en espera…' : 'Escribe a la sesión…'/);
  assert.doesNotMatch(card, /está respondiendo · lo que envíes queda en espera/);
});

test('.oh-msg es la cita del usuario: sin alinear a la derecha ni aro de error', () => {
  const msg = rule(hubCss, '.oh-msg');
  assert.doesNotMatch(msg, /align-self:\s*flex-end/);
  assert.match(msg, /border-left: var\(--quote-width\) solid var\(--on\)/);
  assert.doesNotMatch(msg, /background:/);
  assert.equal(rule(hubCss, '.oh-msg[data-status="error"]'), '', 'sin aro de error');
  assert.doesNotMatch(hubCss, /\.oh-msg[^{]*\{[^}]*box-shadow/);
  assert.match(hub, /<p className="oh-msg-error"><AlertCircle /);
});

test('la marca de sesión de Agentes es cuadrada de 6 px, atención ámbar y sin --accent', () => {
  assert.match(rule(sideCss, '.pd-dot'), /width: 6px; height: 6px; border-radius: 0/);
  assert.match(rule(sideCss, '.pd-session[data-tone="attention"] .pd-dot'), /var\(--attention\)/);
  assert.match(rule(sideCss, '.pd-session[data-tone="idle"] .pd-dot'), /var\(--muted\)/);
  assert.match(rule(sideCss, '.pd-session[data-tone="error"] .pd-dot'), /var\(--danger\)/);
  assert.doesNotMatch(sideCss, /\.pd-dot[^{]*\{[^}]*--accent/);
});

test('DelegateRow usa la fila única del hilo y no quedan reglas pd-del de fila ni caret oculto', () => {
  const row = agents.slice(agents.indexOf('function DelegateRow('), agents.indexOf('function DelegateNest('));
  for (const name of ['pc-tool-row', 'pc-tool-mark', 'pc-tool-label', 'pc-tool-detail', 'pc-tool-state', 'pc-tool-caret']) assert.match(row, new RegExp(`className=[^>]*${name}`), name);
  assert.match(row, /className=\{`pc-tool is-\$\{status\}`\}/);
  assert.match(row, /\{children\}/, 'el despliegue conserva su contenido');
  assert.doesNotMatch(sideCss, /\.pd-del-caret[^{]*\{[^}]*opacity:\s*0/);
  assert.doesNotMatch(sideCss + agents, /pd-del-(?:row|mark|label|title|state|time|caret)\b/);
});

test('los tonos de la fila salen del mapa del hilo', () => {
  assert.match(agents, /const ROW_STATUS = \{ live: 'running', attention: 'pending', error: 'error', done: 'done' \}/);
});

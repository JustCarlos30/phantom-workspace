import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = file => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const tools = read('src/components/chat/ChatTools.jsx');
const permissions = read('src/components/chat/ChatPermissions.jsx');
const card = read('src/components/ChatCard.jsx');
const chat = read('src/chat.css').replace(/\/\*[\s\S]*?\*\//g, '');
const rules = selector => [...chat.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, selectors]) => selectors.split(',').some(s => s.trim().startsWith(selector))).map(([, , body]) => body);
const fn = (source, name) => source.slice(source.indexOf(`function ${name}`), source.indexOf('\n}', source.indexOf(`function ${name}`)));

test('ChatTools takes its step vocabulary from session-state instead of its own tables', () => {
  assert.doesNotMatch(tools, /TOOL_VERBS|TOOL_STATES/);
  assert.match(tools, /import \{[^}]*stepState[^}]*stepVerb[^}]*\} from '\.\.\/\.\.\/hooks\/session-state\.mjs'/);
  assert.match(tools, /stepVerb\(kind, part\.status\)/);
  assert.match(tools, /stepVerb\('agent', part\.status\)/);
});

test('ChatCard reads session signals and hands quota and integration to terminalJourney', () => {
  assert.match(card, /import \{ useSessionSignals \} from '\.\.\/hooks\/useSessionSignals'/);
  assert.match(card, /useSessionSignals\(\{ workspaceId: workspace\.id, nodeId: node\.id, taskIds:/);
  assert.match(card, /terminalJourney\(\{[^}]*quota: quotaView, integration: signals\.integration \}\)/);
});

test('PhantomRunCard says its closure through session-state closure()', () => {
  assert.match(tools, /import \{[^}]*closure[^}]*\} from '\.\.\/\.\.\/hooks\/session-state\.mjs'/);
  const run = fn(tools, 'PhantomRunCard');
  assert.match(run, /closure\(\{ execution: true, acceptance: true, integration: integration\?\.status \|\| 'not_recorded' \}\)/);
  assert.match(run, /view\.tone === 'done'/);
});

test('quota notes are system notes in ink, never alerts or danger', () => {
  const notes = fn(card, 'QuotaNotes');
  assert.match(notes, /className="pc-note pc-quota-note"/);
  assert.doesNotMatch(notes, /role="alert"|is-error|danger/);
  assert.ok(rules('.pc-quota-note').length > 0);
  for (const body of rules('.pc-quota-note')) assert.doesNotMatch(body, /--danger/);
});

test('live mark and shining verb reach the summary row of an expandable running step', () => {
  assert.doesNotMatch(chat, /:is\(\.pc-tool-row, details > \.pc-tool-row\)/);
  const rules = [...chat.matchAll(/([^{}]*)\{[^}]*animation: (pc-live|pc-shine) [^}]*\}/g)];
  assert.equal(rules.length, 2);
  for (const [, selector] of rules) assert.match(selector, /\.pc-tool\.is-running > details > \.pc-tool-row > \.pc-tool-(mark|label)/);
});

test('the caret is always visible on what opens and turns 90° when open', () => {
  const caret = rules('.pc-tool-caret').join(';');
  assert.ok(caret, '.pc-tool-caret rule exists');
  assert.doesNotMatch(caret, /opacity:\s*0\s*(;|$)/);
  assert.match(caret, /opacity:\s*\.7/);
  assert.match(chat, /details\[open\] > summary > \.pc-tool-caret\s*\{[^}]*rotate\(90deg\)/);
  assert.doesNotMatch(chat, /summary:hover > \.pc-tool-caret/);
  assert.match(tools, /\{expandable && <Caret \/>\}/, 'a row that does not open shows no caret');
});

test('the shared row: 32 px, 28 px nested, a 20 px mark and «hecho» in ink, not green', () => {
  assert.match(chat.match(/\n\.pc-tool-row\s*\{([^}]*)\}/)[1], /min-height:\s*32px/);
  assert.match(chat, /\.pc-tool-row\.is-nested\s*\{[^}]*min-height:\s*28px/);
  assert.match(chat, /\n\.pc-tool-mark\s*\{[^}]*width:\s*20px;[^}]*height:\s*20px/);
  assert.doesNotMatch(chat, /\.pc-tool-state\.is-done\s*\{[^}]*--success/);
  assert.doesNotMatch(chat, /\.pc-subagent\.is-done[^{]*\{[^}]*--success/);
});

test('no three-iteration pulse and no unused pc-spin keyframes remain', () => {
  assert.doesNotMatch(chat, /animation\s*:[^;}]*\s3\s*(;|\})/);
  assert.doesNotMatch(chat, /pc-pulse|@keyframes\s+pc-spin/);
});

test('only the live mark and the verb shine loop, and reduced motion stops both', () => {
  const loops = [...chat.matchAll(/animation\s*:\s*([\w-]+)[^;}]*\binfinite\b/g)].map(match => match[1]);
  assert.deepEqual([...new Set(loops)].sort(), ['pc-live', 'pc-shine']);
  assert.match(chat, /@keyframes pc-live \{ 0%, 100% \{ opacity: 1; \} 50% \{ opacity: \.3; \} \}/);
  assert.match(chat, /animation: pc-live 1\.6s ease-in-out infinite/);
  assert.match(chat, /animation: pc-shine 2\.4s linear infinite/);
  assert.match(chat, /background-clip: text/);
  const reduced = [...chat.matchAll(/@media \(prefers-reduced-motion: reduce\)\s*\{([\s\S]*?)\n\}/g)].map(match => match[1]).join('\n');
  assert.match(reduced, /\.pc-working-mark\s*\{\s*animation: none/);
  assert.match(reduced, /\.pc-tool-label\s*\{[^}]*animation: none;[^}]*color: var\(--ink\)/);
  assert.match(chat, /@starting-style \{ \.pc-tool \{ opacity: 0; transform: translateY\(4px\); \} \}/);
  assert.match(chat, /\n\.pc-tool\s*\{[^}]*var\(--dur-enter\) var\(--ease-settle\)/);
});

test('the Phantom assignment uses the shared row: no <progress>, no «PHANTOM» brand, checks said as text', () => {
  const run = fn(tools, 'PhantomRunCard');
  assert.ok(run.length > 200, 'PhantomRunCard found');
  assert.doesNotMatch(run, /<progress|PHANTOM\b|pc-phantom-brand/);
  assert.match(run, /<Delegate [^>]*glyph=\{<PhantomGlyph size=\{16\} \/>\}/);
  for (const verb of ['Ejecutando encargo', 'Completó encargo', 'Encargo bloqueado', 'Encargo en pausa']) assert.ok(run.includes(`'${verb}'`), verb);
  for (const action of ['Resolver bloqueo', 'Ver resultado', 'Abrir en Phantom']) assert.ok(run.includes(action), action);
  assert.match(tools, /Ver detalle e historial/);
  assert.match(fn(tools, 'Delegate'), /<summary className="pc-tool-row">/);
  assert.match(fn(tools, 'Delegate'), /aria-label="Actividad actual"/);
});

test('pending permission and question share one decision block in the dock', () => {
  assert.match(permissions, /export function Decision\(/);
  assert.match(fn(permissions, 'PermissionRow'), /<Decision /);
  assert.match(fn(tools, 'QuestionCard'), /<Decision as="form"/);
  assert.match(card, /\(part\.type === 'permission' \|\| part\.type === 'question'\) && part\.status === 'pending'/);
  const dock = card.slice(card.indexOf('<div className="pc-dock">'), card.indexOf('</div>}', card.indexOf('<div className="pc-dock">')));
  assert.match(dock, /<QuestionCard [^>]*counter=\{counter\}/);
  assert.match(dock, /<PermissionRow [^>]*counter=\{counter\}/);
  assert.match(permissions, /\{counter\.index\} de \{counter\.total\}/);
  assert.match(card, /<PendingRow key=\{group\.id\} part=\{group\} \/>/);
  assert.match(permissions, /'Quiere usar' : 'Hace una pregunta'/);
  assert.match(chat, /\.pc-decision-label\s*\{[^}]*color: var\(--attention\)/);
});

test('permission actions say their consequence and keep the values sent to onAnswer', () => {
  const row = fn(permissions, 'PermissionRow');
  assert.match(row, /onClick=\{\(\) => answer\('allow'\)\}>Sí, esta vez</);
  assert.match(row, /!part\.danger && <button [^>]*onClick=\{\(\) => answer\('always'\)\}>Sí, y no volver a preguntar en esta conversación</);
  assert.match(row, /onClick=\{\(\) => answer\('deny'\)\}>No</);
  assert.match(row, /className="is-primary"[^>]*onClick=\{\(\) => answer\('allow'\)\}/);
  assert.doesNotMatch(row, />(Aprobar|Rechazar|Siempre)</);
  assert.match(row, /await onAnswer\?\.\(part\.id, decision\)/);
});

test('no px font sizes in the ask, question and note rules', () => {
  for (const prefix of ['.pc-ask', '.pc-question', '.pc-note', '.pc-decision', '.pc-option']) {
    const bodies = rules(prefix);
    assert.ok(bodies.length > 0, `${prefix} rules exist`);
    for (const body of bodies) {
      assert.doesNotMatch(body, /font-size:\s*[\d.]+px/, prefix);
      assert.doesNotMatch(body, /font:\s*[\d ]*[\d.]+px/, prefix);
    }
  }
});

test('system notes sit between hairlines and the turn error keeps role=alert', () => {
  assert.match(chat, /\n\.pc-note\s*\{[^}]*linear-gradient\(var\(--divider\), var\(--divider\)\) top \/ 100% var\(--divider-width\)[^}]*linear-gradient\(var\(--divider\), var\(--divider\)\) bottom \/ 100% var\(--divider-width\)[^}]*font: var\(--t-support\)/);
  assert.match(card, /<p className="pc-note is-error" role="alert">/);
  assert.match(card, /<strong>Respuesta detenida<\/strong>/);
});

test('one live line: square mark, shared word, elapsed time, no invented stop hint', () => {
  assert.match(card, /<i className="pc-working-mark" aria-hidden="true" \/>/);
  assert.match(card, /sessionState\(\{ delegating: [^}]+running: true \}\)\.label : 'Pensando'/);
  assert.match(card, /formatElapsed\(elapsed\)/);
  assert.doesNotMatch(card, /esc detener/i);
  assert.match(chat, /\.pc-working-mark\s*\{[^}]*width: 6px; height: 6px;[^}]*background: var\(--working\)/);
});

test('the current activity of a delegation reads with stepVerb, keeping unknown tools as they are', () => {
  const model = read('src/hooks/delegation-model.mjs');
  assert.match(model, /import \{ stepVerb \} from '\.\/session-state\.mjs'/);
  assert.match(model, /import \{ toolKind \} from '\.\/terminal-journey\.mjs'/);
  assert.match(model, /kind === 'other' \? text : stepVerb\(kind, 'running'\)/);
  assert.match(model, /label: nowLabel\(step\.name\)/);
  assert.match(model, /label: nowLabel\(current\.label, current\.kind\)/);
});

test('the Phantom assignment row takes the state tone on its mark and verb; completed stays in ink', () => {
  const run = fn(tools, 'PhantomRunCard');
  assert.match(run, /rowStatus=\{rowStatus\}/);
  assert.match(run, /view\.tone === 'live' \? 'running'/);
  assert.match(run, /\? 'error'/);
  assert.match(run, /\? 'pending' : 'done'/);
  assert.match(fn(tools, 'Delegate'), /const status = rowStatus \|\| TONE_STATUS\[view\.tone\]/);
  assert.match(chat, /\.pc-phantom-run\.is-error > details > \.pc-tool-row > :is\(\.pc-tool-mark, \.pc-tool-label\) \{ color: var\(--danger\); \}/);
  assert.match(chat, /\.pc-phantom-run\.is-pending > details > \.pc-tool-row > :is\(\.pc-tool-mark, \.pc-tool-label\) \{ color: var\(--attention\); \}/);
  assert.match(chat, /\.pc-phantom-run\.is-done > details > \.pc-tool-row > :is\(\.pc-tool-mark, \.pc-tool-label\) \{ color: var\(--ink\); \}/);
  assert.doesNotMatch(chat, /\.pc-phantom-run\.is-done[^{]*\{[^}]*--success/);
});

test('a folded group names up to three objects besides counting', () => {
  const group = tools.slice(tools.indexOf('export const ToolGroup'), tools.indexOf('export const SubagentCard'));
  assert.match(group, /\.slice\(0, 3\)/);
  assert.match(group, /pc-steps-objects/);
  assert.match(group, /chosen \?\? live/);
});

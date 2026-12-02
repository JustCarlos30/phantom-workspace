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

test('the shared row: 24 px at every level, a 14 px icon in ink-3, verb in ink 500, object on surface-2 and «hecho» in ink, not green', () => {
  assert.match(chat.match(/\n\.pc-tool-row\s*\{([^}]*)\}/)[1], /min-height:\s*28px/);
  assert.match(chat, /\.pc-tool-row\.is-nested\s*\{[^}]*min-height:\s*28px/);
  assert.match(chat, /\n\.pc-tool-mark\s*\{[^}]*width:\s*14px;[^}]*height:\s*14px;[^}]*color: var\(--ink-3\)/);
  assert.match(chat, /\n\.pc-tool-label\s*\{[^}]*color: var\(--ink\);[^}]*font-weight: 500/);
  assert.match(chat, /\.pc-tool-row > \.pc-tool-detail\s*\{[^}]*border-radius: var\(--r-mark\);[^}]*background: var\(--surface-2\)/);
  assert.match(chat, /\.pc-tool-row > \.pc-tool-state\s*\{[^}]*font: var\(--t-micro\);[^}]*tabular-nums/);
  assert.match(chat, /\.pc-tool\.is-running \.pc-tool-mark\s*\{\s*color: var\(--ink\)/, 'in progress: the icon turns to ink');
  for (const size of [16, 18, 20]) assert.doesNotMatch(tools + permissions, new RegExp(`className="pc-tool-mark"[^>]*>[^\\n]*size=\\{${size}\\}`), `no ${size} px icon in a row`);
  assert.doesNotMatch(chat, /\.pc-tool\.is-pending > \.pc-tool-row > \.pc-tool-label\s*\{[^}]*color/, 'blocked or failed: the sentence keeps its colour');
  assert.doesNotMatch(chat, /\.pc-tool[^{]*\.pc-tool-(label|name)\s*\{[^}]*--(danger|attention)/);
  assert.doesNotMatch(chat, /\.pc-tool-state\.is-done\s*\{[^}]*--success/);
  assert.doesNotMatch(chat, /\.pc-subagent\.is-done[^{]*\{[^}]*--success/);
});

test('air in the thread: 28 px rows 2 px apart, a chip with vertical padding and a StepTip popover instead of native titles', () => {
  assert.match(chat, /\.pc-tool \+ \.pc-tool\s*\{[^}]*margin-top:\s*2px/);
  assert.match(chat, /\.pc-tool-row > \.pc-tool-detail\s*\{[^}]*padding:\s*2px 6px/);
  const row = fn(tools, 'ToolRow'), nested = fn(tools, 'NestedStep');
  assert.doesNotMatch(row, /title=/);
  assert.doesNotMatch(nested, /title=/);
  assert.match(tools, /import \{ useStepTip \} from '\.\/StepTip'/);
  assert.match(row, /useStepTip\(/);
  const tip = read('src/components/chat/StepTip.jsx');
  assert.match(tip, /popover="manual"/);
  assert.match(tip, /showPopover\(\)/);
  assert.match(tip, /role="tooltip"/);
  assert.match(chat, /\.pc-step-tip\s*\{[^}]*pointer-events:\s*none/);
});

test('what is nested hangs 22 px from its row with a hairline guide; no continuous group line', () => {
  assert.doesNotMatch(chat, /\.pc-tools::before/);
  assert.match(chat, /\.pc-subagent > :not\(\.pc-subagent-more\)\s*\{[^}]*calc\(var\(--row-px\) \+ 22px\)/);
  assert.match(chat, /\.pc-subagent > \.pc-delegate-now\s*\{[^}]*border-left: var\(--divider-width\) solid var\(--divider\)/);
  assert.match(chat, /\.pc-subagent-steps\s*\{[^}]*border-left: var\(--divider-width\) solid var\(--divider\)/);
  assert.match(chat, /\n\.pc-closure\s*\{[^}]*calc\(var\(--row-px\) \+ 22px\)[^}]*linear-gradient\(var\(--divider\), var\(--divider\)\) left/);
});

test('the user message is a right-aligned bubble without the quote bar', () => {
  assert.match(card, /<blockquote className="pc-message is-user">/);
  const user = chat.match(/\n\.pc-message\.is-user\s*\{([^}]*)\}/)[1];
  for (const pattern of [/align-self: flex-end/, /max-width: 80%/, /border-radius: var\(--r-group\)/, /background: var\(--surface-2\)/, /color: var\(--muted\)/]) assert.match(user, pattern);
  assert.doesNotMatch(user, /border-left/);
});

test('loading the conversation draws the thread skeleton and keeps its status line', () => {
  assert.match(card, /<div className="pc-skeleton" aria-hidden="true"><i \/><i \/><i \/><\/div><p className="pc-loading" role="status">Cargando la conversación…<\/p>/);
  assert.match(chat, /\.pc-skeleton > i\s*\{[^}]*height: 8px;[^}]*background: var\(--surface-2\)/);
  assert.match(chat, /\.pc-thread\s*\{[^}]*mask-image: linear-gradient\(to bottom, transparent, #000 var\(--ds-space-4\)\)/, 'what does not fit fades at the top');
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
  // Sistema v3 · vida: el paso en curso brilla de lado a lado cada 2,8 s, con desfase por panel y por paso.
  assert.match(chat, /animation: pc-shine 2\.8s steps\(56\) infinite/);
  assert.match(chat, /\.pc-tool\.is-running:nth-child\(2n\)[^{]*\{ animation-delay: calc\(var\(--life-lag, 0ms\) - 1500ms\); \}/);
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
  assert.match(run, /<Delegate [^>]*glyph=\{<PhantomGlyph size=\{14\} \/>\}/);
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
  // The dock is the only place of a waiting decision: no duplicated attention row in the thread.
  assert.doesNotMatch(card, /PendingRow/);
  assert.doesNotMatch(permissions, /PendingRow|Quiere usar|Hace una pregunta/);
  assert.match(card, /!\(part\.status === 'pending' && \(part\.type === 'permission' \|\| \(docked && part\.type === 'question'\)\)\)/);
  assert.match(chat, /\.pc-decision-label\s*\{[^}]*color: var\(--attention\)/);
});

test('the decision block: headline title, one-line well, 28 px actions and options as 28 px control rows', () => {
  assert.match(chat, /\n\.pc-decision\s*\{[^}]*background: linear-gradient\(var\(--hairline\), var\(--hairline\)\) top/);
  assert.match(chat, /\.pc-decision-question\s*\{[^}]*font: var\(--t-headline\)/);
  assert.match(chat, /\.pc-decision-object\s*\{[^}]*white-space: nowrap/);
  assert.match(chat, /\.pc-decision-reason\s*\{[^}]*font: var\(--t-support\)/);
  const action = chat.match(/\n\.pc-decision-actions button\s*\{([^}]*)\}/)[1];
  for (const pattern of [/min-height: 28px/, /border-radius: var\(--r-ctl\)/, /background: var\(--surface-2\)/, /box-shadow: inset 0 0 0 1px var\(--hairline\)/]) assert.match(action, pattern);
  assert.match(chat, /\.pc-decision-actions button\.is-primary\s*\{[^}]*background: var\(--primary\);[^}]*color: var\(--primary-ink\)/);
  assert.doesNotMatch(chat, /\.pc-decision[^{]*\{[^}]*(--r-pill|--shadow-key)/);
  assert.match(chat, /\n\.pc-option\s*\{[^}]*min-height: 28px;[^}]*border-radius: var\(--r-ctl\)/);
  assert.match(chat, /\.pc-question-group legend\s*\{[^}]*font: var\(--t-headline\)/);
  const question = fn(tools, 'QuestionCard');
  assert.match(question, /<input type=\{type\} name=\{name\}/);
  assert.match(question, /\}Responder<\/button>/);
  assert.match(question, />No responder<\/button>/);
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

test('system notes sit between hairlines; the turn error is a thread row that keeps role=alert', () => {
  assert.match(chat, /\n\.pc-note\s*\{[^}]*linear-gradient\(var\(--divider\), var\(--divider\)\) top \/ 100% var\(--divider-width\)[^}]*linear-gradient\(var\(--divider\), var\(--divider\)\) bottom \/ 100% var\(--divider-width\)[^}]*font: var\(--t-support\)/);
  assert.match(card, /message\.error && <div className="pc-tool is-error pc-turn-error" role="alert"><p className="pc-tool-row"><span className="pc-tool-mark" aria-hidden="true"><AlertCircle size=\{14\} \/><\/span><strong className="pc-tool-label">El turno falló<\/strong><span className="pc-turn-error-text">\{message\.error\}<\/span>/);
  assert.match(chat, /\.pc-turn-error-text\s*\{[^}]*white-space: pre-wrap/, 'the provider error is never cut');
  assert.match(card, /<strong>Respuesta detenida<\/strong>/);
  assert.match(tools, /<div className="pc-tool is-done pc-closure" role="group" aria-label="Cierre del encargo"><div className="pc-tool-row is-nested">/, 'the closure is a row, not a card');
});

test('the thread carries no «Trabajando» line nor turn foot: the header says the state, the rows say the work', () => {
  assert.doesNotMatch(card, /<i className="pc-working-mark"/);
  assert.doesNotMatch(card, /pc-working-agents|pc-turn-foot|Copiar respuesta/);
  assert.doesNotMatch(card, /esc detener/i);
  assert.match(card, /pc-thread/);
  assert.match(chat, /\.pc-column\s*\{[^}]*justify-content: flex-end/, 'the thread sticks to the bottom');
  assert.match(card, /import '\.\.\/chat-v3-composer\.css';\s*import '\.\.\/chat-v3-rows\.css';/);
  assert.match(card, /<ModelEffortPicker /);
  assert.match(card, /'Lo que envíes queda en espera…' : 'Escribe a la sesión…'/);
  assert.match(card, /Preparando una copia del proyecto para esta sesión…/);
  assert.match(card, /launchState === 'creating'/);
  assert.match(card, /Escribe qué quieres hacer en \{workspace\.name\}/);
  assert.match(card, /Phantom la bloqueó: \{blocked\.title\}/);
  assert.match(card, /Resolver bloqueo<\/button>[\s\S]*Abrir en Phantom/);
  assert.match(card, /Terminó: \{changed\.count\}/);
  assert.match(card, /Revisar cambios<\/button>[\s\S]*Incorporar<\/button>/);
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

test('the Phantom assignment row takes the state tone on its icon only; the verb and a completed row stay in ink', () => {
  const run = fn(tools, 'PhantomRunCard');
  assert.match(run, /rowStatus=\{rowStatus\}/);
  assert.match(run, /view\.tone === 'live' \? 'running'/);
  assert.match(run, /\? 'error'/);
  assert.match(run, /\? 'pending' : 'done'/);
  assert.match(fn(tools, 'Delegate'), /const status = rowStatus \|\| TONE_STATUS\[view\.tone\]/);
  assert.match(chat, /\.pc-phantom-run\.is-error > details > \.pc-tool-row > \.pc-tool-mark \{ color: var\(--danger\); \}/);
  assert.match(chat, /\.pc-phantom-run\.is-pending > details > \.pc-tool-row > \.pc-tool-mark \{ color: var\(--attention\); \}/);
  assert.match(chat, /\.pc-phantom-run\.is-done > details > \.pc-tool-row > \.pc-tool-mark \{ color: var\(--ink\); \}/);
  assert.doesNotMatch(chat, /\.pc-phantom-run[^{]*\.pc-tool-label[^{]*\{[^}]*color/);
  assert.doesNotMatch(chat, /\.pc-phantom-run\.is-done[^{]*\{[^}]*--success/);
});

test('a folded group names up to three objects besides counting', () => {
  const group = tools.slice(tools.indexOf('export const ToolGroup'), tools.indexOf('export const SubagentCard'));
  assert.match(group, /\.slice\(0, 3\)/);
  assert.match(group, /pc-steps-objects/);
  assert.match(group, /chosen \?\? false/, 'what is done stays folded unless the user opens it');
  assert.match(group, /running\.length > 0 && <ul className="pc-tools" aria-label="Paso en curso">/, 'the running step stays outside the fold');
});

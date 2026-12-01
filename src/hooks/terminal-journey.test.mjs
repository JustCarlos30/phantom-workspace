import test from 'node:test';
import assert from 'node:assert/strict';
import { changeTotals, lastSaid, sessionGlance, terminalJourney } from './terminal-journey.mjs';
import { TONES, stepVerb } from './session-state.mjs';

const T0 = Date.parse('2026-11-27T12:00:00Z');
const base = { taskId: 't1', phase: 'agent', activity: '', startedAt: '2026-11-27T12:00:00Z', lastEventAt: '2026-11-27T12:00:10Z', round: 0, children: { done: 0, total: 0, items: [] }, log: [], blocker: null };
const node = (agent = {}, extra = {}) => ({ id: 'n1', data: { agent, ...extra } });
const turn = (parts, status = 'streaming') => ({ role: 'assistant', status, createdAt: '2026-11-27T12:00:05Z', parts });
const blocked = blocker => ({ ...base, phase: 'blocked', blocker: { summary: 's', remedy: 'r', commands: [], ...blocker } });

test('un permiso pendiente gana a un run en curso', () => {
  const messages = [turn([{ type: 'permission', id: 'p', tool: 'Bash', detail: 'rm -rf build', status: 'pending' }])];
  const view = terminalJourney({ node: node({ run: { ...base, phase: 'checks' } }), messages, now: T0 });
  assert.deepEqual([view.tone, view.statusLabel, view.needsAttention, view.detail], ['attention', 'Te necesita · Pide permiso', true, 'Pide permiso']);
  assert.equal(view.state.needsYou, true);
});

test('una pregunta pendiente pide atención', () => {
  const messages = [turn([{ type: 'question', id: 'q', status: 'pending', questions: [{ question: '¿Sigo?' }] }], 'done')];
  const view = terminalJourney({ node: node({ status: 'idle' }), messages, now: T0 });
  assert.deepEqual([view.tone, view.statusLabel, view.needsAttention], ['attention', 'Te necesita · Hace una pregunta', true]);
});

test('el turno del usuario pide atención', () => {
  const view = terminalJourney({ node: node({ status: 'idle' }), screenState: 'awaiting_input', now: T0 });
  assert.deepEqual([view.tone, view.statusLabel, view.needsAttention], ['attention', 'Te necesita · Terminó · tu turno', true]);
});

test('bloqueo ask_user es atención', () => {
  const view = terminalJourney({ node: node({ run: blocked({ category: 'budget', autonomy: 'ask_user' }) }), now: T0 });
  assert.deepEqual([view.tone, view.statusLabel, view.needsAttention, view.blocker.kind], ['attention', 'Te necesita · Presupuesto agotado', true, 'decision']);
});

test('bloqueo orchestrator queda en espera en tinta', () => {
  const view = terminalJourney({ node: node({ run: blocked({ category: 'contract', autonomy: 'orchestrator' }) }), now: T0 });
  assert.deepEqual([view.tone, view.state.label, view.needsAttention], ['idle', 'En espera', false]);
});

test('bloqueo human es error', () => {
  const view = terminalJourney({ node: node({ run: blocked({ category: 'policy', autonomy: 'human' }) }), now: T0 });
  assert.deepEqual([view.tone, view.statusLabel, view.needsAttention], ['error', 'Bloqueada · Política bloqueante', false]);
});

test('cada fase de run da su palabra', () => {
  const words = { checks: 'Verificando', repair: 'Reparando', judge: 'Juzgando', children: 'Coordinando', agent: 'Trabajando' };
  for (const [phase, word] of Object.entries(words)) {
    const view = terminalJourney({ node: node({ run: { ...base, phase, round: 1 } }), now: T0 });
    assert.deepEqual([view.tone, view.statusLabel], ['working', word], phase);
  }
});

test('sin conexión no deduce nada vivo', () => {
  const view = terminalJourney({ node: node({ status: 'working', run: { ...base, phase: 'checks' } }), connected: false, running: true, now: T0 });
  assert.deepEqual([view.tone, view.statusLabel, view.needsAttention], ['idle', 'Sin conexión', false]);
});

test('los verbos de actividad son los de stepVerb', () => {
  const cases = [['Bash', 'shell'], ['Read', 'read'], ['Edit', 'edit'], ['Grep', 'search'], ['WebFetch', 'web'], ['TodoWrite', 'todo']];
  for (const [name, kind] of cases) {
    const live = terminalJourney({ node: node(), messages: [turn([{ type: 'tool', id: 't', name, detail: 'x', status: 'running' }])], now: T0 });
    assert.deepEqual([live.activity.label, live.activity.detail], [stepVerb(kind, 'running'), 'x'], name);
    const done = terminalJourney({ node: node(), messages: [turn([{ type: 'tool', id: 't', name, detail: 'x', status: 'done' }], 'done')], now: T0 });
    assert.equal(done.activity.label, stepVerb(kind, 'done'), name);
  }
  const other = terminalJourney({ node: node(), messages: [turn([{ type: 'tool', id: 't', name: 'Raro', status: 'running' }])], now: T0 });
  assert.equal(other.activity.label, `${stepVerb('other', 'running')} Raro`);
  const run = terminalJourney({ node: node({ run: { ...base, activity: 'bash · npm test' } }), now: T0 });
  assert.deepEqual([run.activity.label, run.activity.detail], ['Ejecutando', 'npm test']);
});

test('la fase Integración solo aparece con integration', () => {
  const run = { ...base, phase: 'completed' };
  assert.equal(terminalJourney({ node: node({ run }), now: T0 }).phases.some(p => p.kind === 'integration'), false);
  const expected = { queued: ['current', 'en cola'], merging: ['current', 'integrando'], merged: ['done', 'hecha'], conflict: ['blocked', 'conflicto'], rejected: ['blocked', 'rechazada'] };
  for (const [status, [phaseStatus, detail]] of Object.entries(expected)) {
    const view = terminalJourney({ node: node({ run }), integration: { status }, now: T0 });
    const last = view.phases.at(-1);
    assert.deepEqual([last.kind, last.label, last.status, last.detail], ['integration', 'Integración', phaseStatus, detail], status);
  }
  assert.equal(terminalJourney({ node: node({ run }), integration: { status: 'merged' }, now: T0 }).tone, 'success');
});

test('el tono siempre está dentro de TONES y el objeto conserva sus claves', () => {
  const inputs = [undefined, { node: node() }, { node: node({ status: 'review' }) }, { node: node({ status: 'blocked' }) }, { node: node({ run: { ...base, phase: 'completed' } }) }, { node: node({ run: { ...base, phase: 'cancelled' } }) }, { node: node({ run: { ...base, phase: 'waiting' } }) }, { node: node({ run: blocked({ autonomy: 'invented' }) }) }, { node: node(), quota: { state: 'waiting' } }];
  for (const input of inputs) {
    const view = terminalJourney(input && { ...input, now: T0 });
    assert.ok(TONES.includes(view.tone), view.tone);
    for (const key of ['tone', 'statusLabel', 'needsAttention', 'activity', 'phases', 'track', 'delegates', 'blocker', 'lastEventAt', 'state', 'detail']) assert.ok(key in view, key);
  }
});

test('el rótulo de la franja dice de dónde salen las fases y cada fase lleva su nota', () => {
  const plan = { phases: [{ key: 'a', title: 'Explorar', status: 'done', taskId: 'task_a' }, { key: 'b', title: 'Limpiar', status: 'blocked', note: 'Espera tu permiso' }, { key: 'c', title: 'Verificar', status: 'pending' }] };
  const planned = terminalJourney({ node: node({}, { plan }), now: T0 });
  assert.equal(planned.track, 'Plan');
  assert.deepEqual(planned.phases.map(p => [p.label, p.note, p.taskId]), [['Explorar', '', 'task_a'], ['Limpiar', 'Espera tu permiso', ''], ['Verificar', '', '']]);
  assert.equal(terminalJourney({ node: node({}, { plan, role: 'orchestrator' }), now: T0 }).track, 'Cola');
  const repair = terminalJourney({ node: node({ run: { ...base, phase: 'repair', round: 2 } }), now: T0 });
  assert.equal(repair.track, 'Encargo');
  assert.equal(repair.phases.find(p => p.current).note, 'ronda 2');
  const stuck = terminalJourney({ node: node({ run: blocked({ category: 'policy', autonomy: 'human' }) }), now: T0 });
  assert.deepEqual([stuck.phases.at(-1).label, stuck.phases.at(-1).note], ['Bloqueada', 'Política bloqueante']);
  assert.equal(terminalJourney({ node: node(), now: T0 }).track, '');
});

test('las fases llevan su dato cuando son la actual', () => {
  const repair = terminalJourney({ node: node({ run: { ...base, phase: 'repair', round: 3 } }), now: T0 });
  assert.equal(repair.phases.find(p => p.kind === 'repair').detail, 'ronda 3');
  const children = terminalJourney({ node: node({ run: { ...base, phase: 'children', children: { done: 1, total: 3, items: [] } } }), now: T0 });
  assert.equal(children.phases.find(p => p.kind === 'children').detail, '1 de 3');
  const checks = terminalJourney({ node: node({ run: { ...base, phase: 'checks' } }), now: T0 });
  assert.equal(checks.phases.find(p => p.kind === 'checks').detail, '');
});

test('«Ahora» de lejos: paso en curso solo si trabaja o te necesita, y cifras de subagentes y encargos', () => {
  const live = terminalJourney({ node: node(), messages: [turn([{ type: 'tool', id: 't', name: 'Edit', detail: 'src/a.css', status: 'running' }])], running: true, now: T0 });
  const glance = sessionGlance(live);
  assert.deepEqual(glance.steps.map(step => [step.verb, step.target, step.s]), [[stepVerb('edit', 'running'), 'src/a.css', 'running']]);
  assert.equal(sessionGlance(terminalJourney({ node: node(), messages: [turn([{ type: 'tool', id: 't', name: 'Edit', detail: 'x', status: 'done' }], 'done')], now: T0 })).steps.length, 0);
  const run = { ...base, phase: 'children', children: { done: 0, total: 2, items: [{ key: 'a', status: 'running' }, { key: 'b', status: 'done' }] } };
  const coordinated = sessionGlance(terminalJourney({ node: node({ run }), now: T0 }));
  assert.deepEqual([coordinated.runs, coordinated.subagents], [2, 0]);
  assert.ok(coordinated.steps.some(step => step.verb === 'Delegando a'));
  assert.deepEqual(sessionGlance(undefined), { steps: [], subagents: 0, runs: 0 });
});

test('lo último dicho descarta la línea cruda de la TUI y conserva lo que dijo la sesión', () => {
  const lines = ['⏺ Actualicé los tokens de radio.', '', '✻ Trabajando… (12s · esc to interrupt)', '╭────────╮', '│ > │', '? for shortcuts'];
  assert.equal(lastSaid(lines), 'Actualicé los tokens de radio.');
  assert.equal(lastSaid(['✻ Trabajando…']), '');
  assert.equal(lastSaid(undefined), '');
});

test('«Terminó» cuenta archivos y +/−; el paso que nombra un archivo lleva el suyo', () => {
  const files = [{ path: 'src/a.css', added: 20, removed: 4 }, { path: 'src/b.mjs', added: 3, removed: 5 }];
  assert.deepEqual(changeTotals(files), { count: 2, added: 23, removed: 9, title: 'Terminó: 2 archivos, +23 −9' });
  assert.equal(changeTotals([{ path: 'x', added: 1, removed: 0 }]).title, 'Terminó: 1 archivo, +1 −0');
  assert.equal(changeTotals([]).title, 'Terminó');
  const live = terminalJourney({ node: node(), messages: [turn([{ type: 'tool', id: 't', name: 'Edit', detail: 'src/a.css', status: 'running' }])], running: true, now: T0 });
  const [step] = sessionGlance(live, files).steps;
  assert.deepEqual([step.added, step.removed], [20, 4]);
  assert.equal('added' in sessionGlance(live).steps[0], false);
});

test('delegaciones usan el vocabulario de childState sin perder información', () => {
  const run = { ...base, phase: 'children', children: { done: 0, total: 4, items: [{ key: 'a', status: 'skipped' }, { key: 'b', status: 'done', reused: true }, { key: 'c', status: 'lost' }, { key: 'd', status: 'stopped' }] } };
  const { delegates } = terminalJourney({ node: node({ run }), now: T0 });
  assert.deepEqual(delegates.items.map(i => [i.key, i.statusLabel, i.tone]), [['child:a', 'Omitido', 'idle'], ['child:b', 'Reutilizado', 'idle'], ['child:c', 'Perdido', 'error'], ['child:d', 'Detenida', 'idle']]);
});

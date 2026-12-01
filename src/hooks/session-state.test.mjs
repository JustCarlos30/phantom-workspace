import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TONES, sessionState, stepVerb, stepState, childState, blockerKind, quotaNote, closure,
} from './session-state.mjs';

const s = input => sessionState(input);

test('tonos congelados', () => {
  assert.deepEqual([...TONES], ['working', 'attention', 'error', 'success', 'idle']);
  assert.ok(Object.isFrozen(TONES));
});

test('sessionState: conexión, permiso y pregunta', () => {
  assert.deepEqual(s({ connected: false, permission: true }), { tone: 'idle', label: 'Sin conexión', detail: '', needsYou: false });
  assert.deepEqual(s({ permission: true }), { tone: 'attention', label: 'Te necesita', detail: 'Pide permiso', needsYou: true });
  assert.equal(s({ question: true }).detail, 'Hace una pregunta');
});

test('sessionState: permiso gana a run en curso', () => {
  const r = s({ permission: true, running: true, run: { phase: 'agent' } });
  assert.equal(r.tone, 'attention');
  assert.equal(r.needsYou, true);
});

test('sessionState: bloqueos por autonomía', () => {
  assert.deepEqual(s({ blocker: { autonomy: 'ask_user', title: 'Falta clave' } }), { tone: 'attention', label: 'Te necesita', detail: 'Falta clave', needsYou: true });
  assert.deepEqual(s({ blocker: { autonomy: 'orchestrator', title: 'Reintenta' } }), { tone: 'idle', label: 'En espera', detail: 'Reintenta', needsYou: false });
  assert.deepEqual(s({ blocker: { autonomy: 'human', title: 'Roto' } }), { tone: 'error', label: 'Bloqueada', detail: 'Roto', needsYou: false });
  assert.equal(s({ blocker: { autonomy: 'rara' } }).tone, 'error');
  assert.deepEqual(s({ run: { phase: 'blocked' } }), { tone: 'error', label: 'Bloqueada', detail: '', needsYou: false });
});

test('sessionState: cuota en espera no es error', () => {
  const r = s({ quota: { state: 'waiting' }, run: { phase: 'agent' } });
  assert.deepEqual(r, { tone: 'idle', label: 'En espera', detail: 'Cuota', needsYou: false });
  assert.equal(s({ quota: { state: 'waiting', notBefore: '10:00' } }).detail, 'Cuota · se reanuda 10:00');
});

test('sessionState: integración con conflicto o rechazo', () => {
  assert.equal(s({ integration: { status: 'conflict' } }).detail, 'Conflicto al integrar');
  const r = s({ integration: { status: 'rejected' }, run: { phase: 'agent' } });
  assert.equal(r.tone, 'error');
  assert.equal(r.detail, 'Integración rechazada');
});

test('sessionState: fases de run', () => {
  const phases = { agent: ['working', 'Trabajando'], checks: ['working', 'Verificando'], repair: ['working', 'Reparando'], judge: ['working', 'Juzgando'], children: ['working', 'Coordinando'], waiting: ['idle', 'En espera'], cancelled: ['idle', 'Cancelado'], completed: ['success', 'Lista'] };
  for (const [phase, [tone, label]] of Object.entries(phases)) {
    const r = s({ run: { phase } });
    assert.deepEqual([r.tone, r.label], [tone, label], phase);
  }
});

test('sessionState: integración y resto', () => {
  assert.deepEqual([s({ integration: { status: 'queued' } }).label, s({ integration: { status: 'queued' } }).tone], ['En cola', 'idle']);
  assert.equal(s({ integration: { status: 'merging' } }).tone, 'working');
  assert.deepEqual(s({ integration: { status: 'merged' } }), { tone: 'success', label: 'Integrada', detail: '', needsYou: false });
  assert.equal(s({ delegating: true }).label, 'Esperando');
  assert.equal(s({ running: true }).label, 'Trabajando');
  assert.equal(s({ declared: 'working' }).tone, 'working');
  assert.deepEqual(s({ turn: true }), { tone: 'attention', label: 'Te necesita', detail: 'Terminó · tu turno', needsYou: true });
  assert.equal(s({ declared: 'review' }).label, 'Lista para revisar');
  assert.equal(s({ declared: 'blocked' }).detail, 'Declaró un bloqueo');
  assert.deepEqual(s({}), { tone: 'idle', label: 'En espera', detail: '', needsYou: false });
  assert.deepEqual(s({ preparing: true }), { tone: 'working', label: 'Preparando', detail: '', needsYou: false });
  assert.deepEqual(s({ run: { phase: 'completed' }, summary: 'Hecho' }), { tone: 'success', label: 'Lista', detail: 'Hecho', needsYou: false });
});

test('needsYou solo con attention', () => {
  const inputs = [{}, { running: true }, { permission: true }, { turn: true }, { blocker: { autonomy: 'human' } }, { integration: { status: 'merged' } }];
  for (const input of inputs) {
    const r = s(input);
    assert.equal(r.needsYou, r.tone === 'attention');
  }
});

test('stepVerb', () => {
  assert.equal(stepVerb('read', 'running'), 'Leyendo');
  assert.equal(stepVerb('read', 'done'), 'Leyó');
  assert.equal(stepVerb('agent', 'running'), 'Delegando a');
  assert.equal(stepVerb('todo', 'completed'), 'Actualizó el plan');
  assert.equal(stepVerb('inventado', 'running'), 'Usando');
  assert.equal(stepVerb('shell', 'error'), 'Ejecutó');
});

test('stepState', () => {
  assert.deepEqual(stepState('running'), { tone: 'working', word: '' });
  assert.deepEqual(stepState('done'), { tone: 'idle', word: '' });
  assert.deepEqual(stepState('completed'), { tone: 'idle', word: '' });
  assert.deepEqual(stepState('error'), { tone: 'error', word: 'Falló' });
  assert.deepEqual(stepState('stopped'), { tone: 'idle', word: 'Detenida' });
  assert.deepEqual(stepState('pending'), { tone: 'attention', word: 'En espera' });
  assert.deepEqual(stepState('waiting'), { tone: 'attention', word: 'En espera' });
});

test('childState con skipped y reused', () => {
  assert.deepEqual(childState('skipped'), { tone: 'idle', label: 'Omitido' });
  assert.deepEqual(childState('done', { reused: true }), { tone: 'idle', label: 'Reutilizado' });
  assert.deepEqual(childState('completed'), { tone: 'success', label: 'Aceptado' });
  assert.deepEqual(childState('running'), { tone: 'working', label: 'En curso' });
  assert.deepEqual(childState('blocked'), { tone: 'attention', label: 'Bloqueado' });
  assert.deepEqual(childState('failed'), { tone: 'error', label: 'Falló' });
  assert.deepEqual(childState('pending'), { tone: 'idle', label: 'En cola' });
  assert.deepEqual(childState('cancelled'), { tone: 'idle', label: 'Cancelado' });
  assert.deepEqual(childState('zzz'), { tone: 'idle', label: 'Sin estado' });
});

test('blockerKind', () => {
  assert.equal(blockerKind({ autonomy: 'ask_user' }), 'needs-you');
  assert.equal(blockerKind({ autonomy: 'orchestrator' }), 'self');
  assert.equal(blockerKind({ category: 'rate_limit', retryAt: 'x' }), 'self');
  assert.equal(blockerKind({ category: 'rate_limit' }), 'failed');
  assert.equal(blockerKind({ autonomy: 'human' }), 'failed');
  assert.equal(blockerKind(null), null);
});

test('quotaNote', () => {
  assert.deepEqual(quotaNote({ state: 'rerouted', from: { model: 'A' }, to: { client: 'c2' } }), { kind: 'rerouted', title: 'Cambió de motor', text: 'A → c2' });
  assert.equal(quotaNote({ state: 'moved', from: { model: 'A' }, to: { model: 'B' } }).kind, 'rerouted');
  assert.equal(quotaNote({ state: 'waiting' }).text, 'Sin hora de reanudación');
  assert.equal(quotaNote({ state: 'waiting', notBefore: '10:00' }).text, 'Se reanuda sola 10:00');
  assert.equal(quotaNote({ state: 'resumed', to: { model: 'B' } }).kind, 'resumed');
  assert.equal(quotaNote({ state: 'otra' }), null);
  assert.equal(quotaNote('x'), null);
  assert.equal(quotaNote(null), null);
});

test('closure: not_recorded no es éxito', () => {
  const c = closure({ execution: true, acceptance: false, integration: 'not_recorded' });
  assert.deepEqual(c.map(p => p.key), ['execution', 'acceptance', 'integration']);
  assert.deepEqual(c.map(p => p.tone), ['success', 'error', 'idle']);
  assert.equal(c[2].label, 'Integración sin enviar');
  assert.deepEqual(closure({ integration: 'merged' })[2], { key: 'integration', tone: 'success', label: 'Integrada en main' });
  assert.equal(closure({ integration: 'merging' })[2].label, 'Integración en cola');
  assert.equal(closure({ integration: 'conflict' })[2].tone, 'error');
  assert.equal(closure({ integration: 'rejected' })[2].label, 'Integración rechazada');
  assert.equal(closure({})[0].tone, 'idle');
});

test('tolerancia a entradas nulas', () => {
  for (const v of [null, undefined, 5, 'x']) {
    assert.doesNotThrow(() => {
      sessionState(v); stepVerb(v, v); stepState(v); childState(v, v); blockerKind(v); quotaNote(v); closure(v);
    });
  }
  assert.equal(sessionState({ run: null, blocker: null, quota: null, integration: null }).label, 'En espera');
});

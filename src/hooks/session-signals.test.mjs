import test from 'node:test';
import assert from 'node:assert/strict';
import { integrationFor, quotaFor, reduceQuota } from './session-signals.mjs';

const ev = (taskId, state, extra = {}) => ({ type: 'quota.queue', workspaceId: 'w', taskId, state, from: { client: 'claude-code', model: 'sonnet' }, to: { client: 'opencode', model: 'gpt-5' }, notBefore: null, ...extra });

test('integrationFor tolera merges nulo, no disponible y listas ausentes', () => {
  assert.equal(integrationFor(null, 'n1'), null);
  assert.equal(integrationFor({ available: false }, 'n1'), null);
  assert.equal(integrationFor({}, 'n1'), null);
  assert.equal(integrationFor({ queue: [{ nodeId: 'n1', status: 'queued' }] }, ''), null);
});

test('integrationFor prefiere la cola', () => {
  const merges = { queue: [{ nodeId: 'n1', status: 'queued', position: 2, branch: 'b', note: 'x' }], active: [], history: [{ nodeId: 'n1', status: 'merged' }] };
  assert.deepEqual(integrationFor(merges, 'n1'), { status: 'queued', position: 2, branch: 'b', note: 'x' });
});

test('integrationFor cae al historial más reciente', () => {
  const merges = { queue: [], active: [], history: [
    { nodeId: 'n1', status: 'conflict', updatedAt: '2026-11-27T10:00:00Z' },
    { nodeId: 'n1', status: 'merged', updatedAt: '2026-11-27T12:00:00Z' },
    { nodeId: 'n2', status: 'rejected', updatedAt: '2026-11-27T13:00:00Z' },
  ] };
  assert.equal(integrationFor(merges, 'n1').status, 'merged');
});

test('integrationFor ignora estados desconocidos y otros nodos', () => {
  const merges = { queue: [{ nodeId: 'n1', status: 'weird' }, { nodeId: 'n2', status: 'queued' }], history: [] };
  assert.equal(integrationFor(merges, 'n1'), null);
});

test('integrationFor rellena campos ausentes con null', () => {
  assert.deepEqual(integrationFor({ queue: [], active: [{ nodeId: 'n1', status: 'merging' }] }, 'n1'), { status: 'merging', position: null, branch: null, note: null });
});

test('reduceQuota ignora eventos ajenos o sin taskId', () => {
  const state = {};
  assert.equal(reduceQuota(state, { type: 'chat.update', taskId: 't' }, 1), state);
  assert.equal(reduceQuota(state, { type: 'quota.queue', state: 'waiting' }, 1), state);
  assert.equal(reduceQuota(state, null, 1), state);
});

test('reduceQuota es inmutable y guarda el último evento con nota fechada', () => {
  const state = {};
  const next = reduceQuota(state, ev('t1', 'rerouted'), 100);
  assert.notEqual(next, state);
  assert.deepEqual(state, {});
  assert.equal(next.t1.last.state, 'rerouted');
  assert.deepEqual(next.t1.notes, [{ at: 100, kind: 'rerouted', title: 'Cambió de motor', text: 'sonnet → gpt-5' }]);
  const after = reduceQuota(next, ev('t1', 'waiting', { notBefore: '16:30' }), 200);
  assert.equal(next.t1.notes.length, 1);
  assert.equal(after.t1.notes.length, 2);
  assert.equal(after.t1.last.state, 'waiting');
});

test('reduceQuota acota a 20 notas por tarea', () => {
  let state = {};
  for (let i = 0; i < 25; i++) state = reduceQuota(state, ev('t1', 'waiting'), i);
  assert.equal(state.t1.notes.length, 20);
  assert.equal(state.t1.notes[0].at, 5);
});

test('quotaFor toma la primera tarea con evento y resumed limpia la espera', () => {
  let state = reduceQuota({}, ev('t1', 'waiting', { notBefore: '16:30' }), 1);
  state = reduceQuota(state, ev('t2', 'rerouted'), 2);
  assert.equal(quotaFor(state, ['t0', 't1', 't2']).current.taskId, 't1');
  state = reduceQuota(state, ev('t1', 'resumed'), 3);
  assert.equal(quotaFor(state, ['t1', 't2']).current, null);
});

test('quotaFor ordena las notas en el tiempo entre tareas', () => {
  let state = reduceQuota({}, ev('t2', 'rerouted'), 1);
  state = reduceQuota(state, ev('t1', 'waiting'), 2);
  state = reduceQuota(state, ev('t2', 'resumed'), 3);
  assert.deepEqual(quotaFor(state, ['t1', 't2']).notes.map(n => n.at), [1, 2, 3]);
});

test('quotaFor sin estado ni tareas devuelve vacío', () => {
  assert.deepEqual(quotaFor(null, null), { current: null, notes: [] });
  assert.deepEqual(quotaFor({}, ['t1']), { current: null, notes: [] });
});

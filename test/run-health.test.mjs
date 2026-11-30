import test from 'node:test';
import assert from 'node:assert/strict';
import { LOOP_THRESHOLD, STALL_THRESHOLD_MS, summarizeRunHealth } from '../integrations/run-health.mjs';

const start = Date.parse('2026-11-23T10:00:00.000Z');
const event = (seconds, type, data = {}, run_id = 'run') => ({ at: new Date(start + seconds * 1000).toISOString(), type, data, run_id });

test('summarizes a healthy assignment', () => {
  const result = summarizeRunHealth([event(0, 'run.started'), event(5, 'action.intended', { callID: 'a', tool: 'read', args: { filePath: 'a.mjs' } })], start + 10_000);
  assert.deepEqual(result.current, { tool: 'read', target: 'a.mjs', at: event(5, '').at });
  assert.equal(result.phase, 'running');
  assert.equal(result.elapsedMs, 10_000);
  assert.equal(result.idleMs, 5_000);
  assert.equal(result.stalled, false);
});

test('detects a stalled assignment', () => {
  const result = summarizeRunHealth([event(0, 'run.started')], start + STALL_THRESHOLD_MS);
  assert.equal(result.stalled, true);
  assert.match(result.reason, /stall threshold/);
});

test('hijos abiertos: el silencio del padre no es atoro; con todos cerrados vuelve el umbral', () => {
  const open = [event(0, 'run.started'), event(1, 'child.started', { id: 'c1' })];
  const a = summarizeRunHealth(open, start + STALL_THRESHOLD_MS * 2);
  assert.equal(a.stalled, false); assert.doesNotMatch(a.reason ?? '', /stall threshold/);
  const closed = [...open, event(2, 'child.completed', { id: 'c1' })];
  assert.equal(summarizeRunHealth(closed, start + STALL_THRESHOLD_MS * 2).stalled, true);
});

test('el log no antepone la hora al texto (la UI la muestra una vez)', () => {
  const result = summarizeRunHealth([event(0, 'run.started'), event(1, 'task.verifying')], start + 5000);
  assert.equal(result.log.at(-1).text, 'checks en curso');
  assert.ok(result.log.at(-1).at);
});

test('detects a repeated action loop', () => {
  const events = running();
  for (let i = 0; i < LOOP_THRESHOLD; i++) events.push(act(i + 2, 'bash', { command: 'npm test' }));
  const result = summarizeRunHealth(events, start + 10_000);
  assert.equal(result.looping, true);
  assert.match(result.reason, /loop/);
});

const running = () => [event(0, 'run.started'), event(1, 'task.running')];
const act = (s, tool, args) => event(s, 'action.intended', { callID: `c${s}`, tool, args });
const loops = events => summarizeRunHealth(events, start + 20_000).looping;

test('tres Read del mismo archivo no son bucle', () => {
  assert.equal(loops([...running(), act(2, 'Read', { filePath: 'a.mjs' }), act(3, 'Read', { filePath: 'a.mjs' }), act(4, 'Read', { filePath: 'a.mjs' })]), false);
});

test('dos Grep distintos no son bucle', () => {
  assert.equal(loops([...running(), act(2, 'Grep', { pattern: 'foo' }), act(3, 'Grep', { pattern: 'bar' })]), false);
});

test('tres comandos de shell idénticos son bucle', () => {
  assert.equal(loops([...running(), ...[2, 3, 4].map(s => act(s, 'bash', { command: 'make' }))]), true);
});

test('una edición intercalada reinicia el recuento', () => {
  assert.equal(loops([...running(), act(2, 'bash', { command: 'make' }), act(3, 'bash', { command: 'make' }), act(4, 'Edit', { filePath: 'a.mjs' }), act(5, 'bash', { command: 'make' })]), false);
});

test('mayúsculas y minúsculas del nombre se tratan igual', () => {
  assert.equal(loops([...running(), act(2, 'Bash', { command: 'make' }), act(3, 'bash', { command: 'make' }), act(4, 'BASH', { command: 'make' })]), true);
  assert.equal(loops([...running(), act(2, 'GREP', { pattern: 'x' }), act(3, 'grep', { pattern: 'x' }), act(4, 'Grep', { pattern: 'x' })]), false);
});

test('nada es bucle durante el arranque', () => {
  assert.equal(loops([event(0, 'run.started'), ...[1, 2, 3].map(s => act(s, 'bash', { command: 'make' })), event(4, 'task.running')]), false);
});

test('counts children once and records terminal children', () => {
  const result = summarizeRunHealth([event(0, 'run.started'), event(1, 'child.started', { id: 'one' }), event(2, 'child.completed', { id: 'one' }), event(3, 'child.started', { id: 'two' })], start + 4_000);
  assert.deepEqual(result.children, { done: 1, total: 2 });
});

test('counts settled and delivery-accepted children as done', () => {
  const result = summarizeRunHealth([event(0, 'run.started'), event(1, 'child.settled', { id: 'one' }), event(2, 'child.delivery_accepted', { id: 'two' })], start + 3_000);
  assert.deepEqual(result.children, { done: 2, total: 2 });
});

test('returns an idle summary without events', () => {
  assert.deepEqual(summarizeRunHealth([], start), { phase: 'idle', elapsedMs: 0, idleMs: 0, current: null, children: { done: 0, total: 0 }, stalled: false, looping: false, reason: null });
});

test('ignores unrelated event types', () => {
  const result = summarizeRunHealth([event(0, 'run.started'), event(200, 'engine.connected', { model: 'x' })], start + 200_000);
  assert.equal(result.idleMs, 200_000);
  assert.equal(result.stalled, true);
  assert.equal(result.awaitingModel, false);
});

test('awaitingModel: respuesta larga mide el umbral 3x desde la petición', () => {
  const events = [event(0, 'run.started'), event(1, 'task.running'), event(10, 'model.requested')];
  const soon = summarizeRunHealth(events, start + 100_000);
  assert.equal(soon.awaitingModel, true);
  assert.equal(soon.idleMs, 90_000);
  assert.equal(soon.stalled, false);
  const long = summarizeRunHealth(events, start + 10_000 + STALL_THRESHOLD_MS + 1000);
  assert.equal(long.stalled, false);
  assert.equal(long.activity, 'respuesta larga en curso');
  const over = summarizeRunHealth(events, start + 10_000 + STALL_THRESHOLD_MS * 3);
  assert.equal(over.stalled, true);
});

test('awaitingModel: un evento relevante posterior o el fin del run lo limpian', () => {
  const base = [event(0, 'run.started'), event(1, 'task.running'), event(10, 'model.requested')];
  assert.equal(summarizeRunHealth([...base, event(20, 'action.intended', { tool: 'bash' })], start + 30_000).awaitingModel, false);
  assert.equal(summarizeRunHealth([...base, event(20, 'task.completed')], start + 30_000).awaitingModel, false);
  assert.equal(summarizeRunHealth([event(0, 'run.started'), event(1, 'task.running'), event(5, 'model.requested', {}, 'old'), event(10, 'run.started', {}, 'new')], start + 30_000).awaitingModel, false);
});

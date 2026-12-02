import test from 'node:test';
import assert from 'node:assert/strict';
import { createBatcher, foldEvents } from './chat-batch.mjs';
import { mergeChat } from './chatState.js';

const manual = () => {
  const jobs = [];
  return { schedule: run => { jobs.push(run); return () => { const i = jobs.indexOf(run); if (i >= 0) jobs.splice(i, 1); }; }, jobs, tick: () => jobs.splice(0).forEach(run => run()) };
};
const base = () => ({ provider: 'claude', running: true, messages: [{ id: 'u', parts: [{ type: 'text', text: 'hi' }] }] });
const events = [
  { provider: 'claude', running: true, messages: [{ id: 'a', parts: [{ type: 'text', text: 'Hol' }] }] },
  { provider: 'claude', running: true, messages: [{ id: 'a', parts: [{ type: 'text', text: 'Hola' }] }, { id: 'b', parts: [] }] },
  { provider: 'claude', running: false, sessionId: 's', messages: [{ id: 'a', parts: [{ type: 'text', text: 'Hola!' }] }] },
];

test('Un frame con varios eventos aplica una sola vez y da el mismo resultado que uno a uno', () => {
  const sched = manual();
  let chat = base(), applies = 0;
  const batch = createBatcher({ schedule: sched.schedule, apply: list => { applies++; chat = foldEvents(chat, list, mergeChat); } });
  for (const event of events) batch.push(event);
  assert.equal(applies, 0); assert.equal(sched.jobs.length, 1);
  sched.tick();
  assert.equal(applies, 1);
  let sequential = base();
  for (const event of events) sequential = mergeChat(sequential, event);
  assert.deepEqual(chat, sequential);
  assert.deepEqual(chat.messages.map(m => m.id), ['u', 'a', 'b']);
});

test('reset corta el lote: lo anterior se aplica antes y el reset no se encola', () => {
  const sched = manual(), log = [];
  const batch = createBatcher({ schedule: sched.schedule, apply: list => log.push(['apply', list.length]), onReset: () => log.push(['reset']) });
  batch.push(events[0]); batch.push(events[1]);
  batch.push({ provider: 'claude', reset: true });
  batch.push(events[2]);
  assert.deepEqual(log, [['apply', 2], ['reset']]);
  sched.tick();
  assert.deepEqual(log, [['apply', 2], ['reset'], ['apply', 1]]);
});

test('cancel descarta la cola pendiente', () => {
  const sched = manual(); let applies = 0;
  const batch = createBatcher({ schedule: sched.schedule, apply: () => applies++ });
  batch.push(events[0]); batch.cancel(); sched.tick(); batch.flush();
  assert.equal(applies, 0); assert.equal(sched.jobs.length, 0);
});

test('mergeChat reutiliza mensajes sin cambios y busca por id desde el final', () => {
  const messages = Array.from({ length: 50 }, (_, i) => ({ id: `m${i}`, parts: [{ type: 'text', text: String(i) }] }));
  const chat = { provider: 'claude', messages };
  const same = mergeChat(chat, { provider: 'claude', messages: [structuredClone(messages[10])] });
  assert.strictEqual(same.messages, messages);
  const changed = mergeChat(chat, { provider: 'claude', messages: [{ id: 'm10', parts: [{ type: 'text', text: 'x' }] }, { id: 'new', parts: [] }] });
  assert.equal(changed.messages.length, 51);
  assert.strictEqual(changed.messages[9], messages[9]);
  assert.equal(changed.messages[10].parts[0].text, 'x');
  assert.equal(messages.length, 50);
});

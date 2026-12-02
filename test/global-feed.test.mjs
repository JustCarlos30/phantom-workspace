import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createGlobalFeed } from '../host/global-feed.mjs';

const tmpFile = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'gfeed-')), 'global-feed.json');
let seq = 0;
const at = (s) => new Date(Date.UTC(2026, 11, 1, 10, 0, s)).toISOString();
const ev = (o = {}) => {
  seq += 1;
  const status = o.status ?? 'blocked';
  return { eventId: `w1:card:c1:${status}:${seq}`, seq, workspaceId: 'w1', kind: 'card', entityId: 'c1', status, audience: 'workspace', title: 'Tarea', blocker: { category: 'budget', autonomy: 'ask_user' }, at: at(seq), ...o };
};
const clock = () => { let t = Date.UTC(2026, 11, 1, 12); return () => (t += 1000); };

test('un ítem nuevo de la misma entidad sustituye al anterior y el orden va del más antiguo al más nuevo', () => {
  const feed = createGlobalFeed({ now: clock() });
  const first = ev();
  assert.equal(feed.add([first, ev({ kind: 'integration', entityId: 'm1', status: 'conflict', blocker: undefined })]), true);
  const second = ev({ status: 'failed', reason: 'motor caído', escalated: true, from: 't1' });
  assert.equal(feed.add([second]), true);
  const { items, updatedAt } = feed.list();
  assert.equal(items.length, 2);
  assert.deepEqual(items.map((i) => i.entityId), ['m1', 'c1']);
  const card = items[1];
  assert.equal(card.id, second.eventId);
  assert.equal(card.status, 'failed');
  assert.equal(card.escalated, true);
  assert.equal(card.from, 't1');
  assert.deepEqual(card.blocker, { category: 'budget', autonomy: 'ask_user' });
  assert.equal(card.at, second.at);
  assert.equal(typeof card.receivedAt, 'string');
  assert.equal(items[0].escalated, false);
  assert.equal(typeof updatedAt, 'string');
  assert.equal(feed.add([first]), false, 'un evento anterior no reemplaza al vigente');
});

test('observe cierra el ítem con un estado posterior que ya no es para el operador', () => {
  const feed = createGlobalFeed({ now: clock() });
  feed.add([ev(), ev({ kind: 'integration', entityId: 'm1', status: 'conflict' })]);
  assert.equal(feed.observe(ev({ status: 'blocked' })), false, 'otro bloqueo no cierra');
  assert.equal(feed.observe({ ...ev({ status: 'working' }), seq: 0, at: at(0) }), false, 'un evento anterior no cierra');
  assert.equal(feed.observe(ev({ status: 'working' })), true);
  assert.equal(feed.observe(ev({ kind: 'integration', entityId: 'm1', status: 'integrated' })), true);
  assert.deepEqual(feed.list().items, []);
});

test('observe antes de entregar el lote impide abrir un ítem ya resuelto', () => {
  const feed = createGlobalFeed({ now: clock() });
  const blocked = ev();
  feed.observe(ev({ status: 'working' }));
  assert.equal(feed.add([blocked]), false);
  assert.equal(feed.add([ev()]), true, 'un bloqueo posterior sí abre');
});

test('un ítem descartado no reaparece con el mismo eventId y sí con un evento nuevo', () => {
  const feed = createGlobalFeed({ now: clock() });
  const e = ev();
  feed.add([e]);
  assert.equal(feed.dismiss('desconocido'), false);
  assert.equal(feed.dismiss(e.eventId), true);
  assert.equal(feed.add([e]), false);
  assert.equal(feed.add([{ ...e, escalated: true }]), false, 'la copia escalada comparte eventId');
  assert.deepEqual(feed.list().items, []);
  assert.equal(feed.add([ev()]), true);
  assert.equal(feed.list().items.length, 1);
});

test('persiste entre instancias con modo 0600 y respeta el límite', () => {
  const file = tmpFile();
  const feed = createGlobalFeed({ file, now: clock(), limit: 2 });
  const dropped = ev({ entityId: 'a' });
  feed.add([dropped, ev({ entityId: 'b' }), ev({ entityId: 'c' })]);
  const kept = ev({ entityId: 'b', status: 'failed' });
  feed.add([kept]);
  feed.dismiss(kept.eventId);
  assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  const again = createGlobalFeed({ file, now: clock(), limit: 2 });
  assert.deepEqual(again.list(), feed.list());
  assert.deepEqual(again.list().items.map((i) => i.entityId), ['c']);
  assert.equal(again.add([kept]), false, 'el descarte sobrevive al reinicio');
});

test('observe registra terminados: card completed sin parentId e integration integrated', () => {
  const feed = createGlobalFeed({ now: clock() });
  feed.add([ev()]);
  const completed = ev({ status: 'completed', title: undefined, ownerNodeId: 'n1', blocker: undefined });
  assert.equal(feed.observe(completed), true);
  assert.equal(feed.observe(ev({ entityId: 'sub', status: 'completed', parentId: 'c1' })), false, 'subtarea no cuenta');
  assert.equal(feed.observe(ev({ status: 'working', entityId: 'w' })), false, 'otro estado no registra');
  const merged = ev({ kind: 'integration', entityId: 'm1', status: 'integrated' });
  assert.equal(feed.observe(merged), true);
  assert.equal(feed.observe(ev({ kind: 'integration', entityId: 'm2', status: 'integrated', workspaceId: '../x' })), false);
  const { items, done } = feed.list();
  assert.deepEqual(items, []);
  assert.deepEqual(done, [
    { id: completed.eventId, workspaceId: 'w1', kind: 'card', entityId: 'c1', title: 'c1', status: 'completed', ownerNodeId: 'n1', at: completed.at },
    { id: merged.eventId, workspaceId: 'w1', kind: 'integration', entityId: 'm1', title: 'Tarea', status: 'integrated', at: merged.at },
  ]);
});

test('done: una entrada por entidad (la nueva sustituye) y máximo 50', () => {
  const feed = createGlobalFeed({ now: clock() });
  feed.observe(ev({ status: 'completed' }));
  const again = ev({ status: 'completed' });
  assert.equal(feed.observe(again), true);
  assert.deepEqual(feed.list().done.map((d) => d.id), [again.eventId]);
  for (let i = 0; i < 60; i += 1) feed.observe(ev({ entityId: `e${i}`, status: 'completed' }));
  const { done } = feed.list();
  assert.equal(done.length, 50);
  assert.equal(done[0].entityId, 'e10');
  assert.equal(done.at(-1).entityId, 'e59');
});

test('intentos automáticos: contador por entidad, auto en el ítem, herencia y borrado al terminar', () => {
  const feed = createGlobalFeed({ now: clock() });
  const first = ev();
  feed.add([first]);
  assert.equal(feed.attemptsOf(feed.list().items[0]), 0);
  assert.equal(feed.noteAttempt('nope', { action: 'retry', ok: false, max: 2 }), false);
  assert.equal(feed.noteAttempt(first.eventId, { action: 'retry', ok: false, max: 0 }), false, 'max inválido');
  assert.equal(feed.noteAttempt(first.eventId, { action: 'retry', ok: false, max: 2 }), true);
  let item = feed.list().items[0];
  assert.equal(feed.attemptsOf(item), 1);
  assert.deepEqual({ ...item.auto, at: undefined }, { attempts: 1, max: 2, action: 'retry', ok: false, at: undefined, exhausted: false });
  assert.equal(typeof item.auto.at, 'string');
  const second = ev({ status: 'failed' });
  feed.add([second]);
  item = feed.list().items[0];
  assert.equal(item.id, second.eventId);
  assert.equal(item.auto.attempts, 1, 'el ítem nuevo hereda el contador');
  assert.equal(feed.noteAttempt(second.eventId, { action: 'retry', ok: true, max: 2 }), true);
  assert.deepEqual([feed.list().items[0].auto.attempts, feed.list().items[0].auto.exhausted, feed.list().items[0].auto.ok], [2, true, true]);
  feed.observe(ev({ status: 'completed' }));
  assert.equal(feed.attemptsOf({ workspaceId: 'w1', kind: 'card', entityId: 'c1' }), 0);
  feed.add([ev()]);
  assert.equal(feed.list().items[0].auto, undefined);
});

test('dismiss también elimina una entrada de done', () => {
  const feed = createGlobalFeed({ now: clock() });
  const completed = ev({ status: 'completed' });
  feed.observe(completed);
  assert.equal(feed.dismiss(completed.eventId), true);
  assert.deepEqual(feed.list().done, []);
  assert.equal(feed.dismiss(completed.eventId), false);
});

test('done e intentos persisten y recargan; un archivo versión 1 antiguo sigue cargando', () => {
  const file = tmpFile();
  const feed = createGlobalFeed({ file, now: clock() });
  const open = ev({ entityId: 'a' });
  feed.add([open]);
  feed.noteAttempt(open.eventId, { action: 'retry', ok: false, max: 3 });
  feed.observe(ev({ entityId: 'b', status: 'completed' }));
  assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  const again = createGlobalFeed({ file, now: clock() });
  assert.deepEqual(again.list(), feed.list());
  assert.equal(again.list().done.length, 1);
  assert.equal(again.attemptsOf(again.list().items[0]), 1);
  assert.equal(again.noteAttempt(open.eventId, { action: 'retry', ok: false, max: 3 }), true);
  const old = tmpFile();
  fs.writeFileSync(old, JSON.stringify({ version: 1, updatedAt: at(1), items: [{ id: 'z', workspaceId: 'w1', kind: 'card', entityId: 'c', title: 'T', status: 'blocked', at: at(2), receivedAt: at(3) }], dismissed: [], closed: [] }));
  const legacy = createGlobalFeed({ file: old });
  assert.equal(legacy.list().items.length, 1);
  assert.deepEqual(legacy.list().done, []);
  assert.equal(legacy.attemptsOf({ workspaceId: 'w1', kind: 'card', entityId: 'c' }), 0);
  fs.writeFileSync(old, JSON.stringify({ done: [{ id: 'd', workspaceId: 'w1', kind: 'card', entityId: 'c', status: 'working', at: at(1) }, 'x'], attempts: [['k', { attempts: 0 }], 5] }));
  assert.deepEqual(createGlobalFeed({ file: old }).list().done, []);
});

test('recarga desde disco conserva done, auto y el descarte de una entrada de done', () => {
  const file = tmpFile();
  const feed = createGlobalFeed({ file, now: clock() });
  const open = ev({ entityId: 'a' });
  feed.add([open]);
  feed.noteAttempt(open.eventId, { action: 'retry', ok: false, max: 1 });
  const done = ev({ entityId: 'b', status: 'completed' });
  feed.observe(done);
  const again = createGlobalFeed({ file, now: clock() });
  assert.deepEqual(again.list().done.map((d) => d.id), [done.eventId]);
  assert.equal(again.list().items[0].auto.exhausted, true);
  assert.equal(again.dismiss(done.eventId), true);
  assert.deepEqual(createGlobalFeed({ file }).list().done, []);
});

test('archivo corrupto o con datos no válidos empieza vacío o filtra lo inválido', () => {
  const file = tmpFile();
  fs.writeFileSync(file, 'no es json{');
  assert.deepEqual(createGlobalFeed({ file }).list(), { items: [], done: [], updatedAt: null });
  fs.writeFileSync(file, JSON.stringify({ items: [{ id: 'x', workspaceId: '../etc', kind: 'card', entityId: 'c', at: at(1), receivedAt: at(1) }, { id: 'y', workspaceId: 'w1', kind: 'shell', entityId: 'c', at: at(1), receivedAt: at(1) }, null, 'texto', { id: 'z', workspaceId: 'w1', kind: 'card', entityId: 'c', title: 'T', status: 'blocked', at: at(2), receivedAt: at(3), extra: 'fuera', blocker: { category: 'a b', autonomy: 'human' } }], dismissed: 'no', updatedAt: 42 }));
  const feed = createGlobalFeed({ file });
  const { items, updatedAt } = feed.list();
  assert.equal(updatedAt, null);
  assert.deepEqual(items, [{ id: 'z', workspaceId: 'w1', kind: 'card', entityId: 'c', title: 'T', status: 'blocked', escalated: false, at: at(2), receivedAt: at(3) }]);
});

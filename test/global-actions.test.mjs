import test from 'node:test';
import assert from 'node:assert/strict';
import { GLOBAL_ACTIONS, validateAction, actionKey, describeAction, createApprovals, executeAction, AMEND_REASON, TELL_PREFIX, AUTO_TELL_PREFIX, AUTO_AMEND_REASON } from '../host/global-actions.mjs';

const card = { id: 'ev-card', workspaceId: 'ws-a', kind: 'card', entityId: 'task_1', title: 'Arreglar login', status: 'blocked', ownerNodeId: 'node-1' };
const integ = { id: 'ev-int', workspaceId: 'ws-b', kind: 'integration', entityId: 'merge_9', title: 'Rama x', status: 'failed' };
const orphan = { id: 'ev-orphan', workspaceId: 'ws-c', kind: 'card', entityId: 'task_2', title: 'Sin dueño', status: 'blocked' };
const items = [card, integ, orphan];

test('catálogo cerrado de cinco acciones', () => {
  assert.deepEqual([...GLOBAL_ACTIONS], ['amend_and_rerun', 'rerun', 'cancel', 'retry_integration', 'tell_owner']);
  assert.ok(Object.isFrozen(GLOBAL_ACTIONS));
});

test('validateAction acepta entradas válidas y toma el ítem del feed', () => {
  for (const action of ['amend_and_rerun', 'rerun', 'cancel']) assert.deepEqual(validateAction({ action, itemId: 'ev-card' }, items), { action, item: card });
  assert.deepEqual(validateAction({ action: 'retry_integration', itemId: 'ev-int' }, items), { action: 'retry_integration', item: integ });
  assert.deepEqual(validateAction({ action: 'tell_owner', itemId: 'ev-card', text: 'hola\nsigue' }, items), { action: 'tell_owner', item: card, text: 'hola\nsigue' });
});

test('validateAction rechaza entrada no objeto, claves extra y acción desconocida', () => {
  assert.throws(() => validateAction(null, items), /Entrada no válida/);
  assert.throws(() => validateAction([], items), /Entrada no válida/);
  assert.throws(() => validateAction({ action: 'rerun', itemId: 'ev-card', workspaceId: 'otro' }, items), /claves no permitidas/);
  assert.throws(() => validateAction({ action: 'delete_all', itemId: 'ev-card' }, items), /Acción desconocida/);
  assert.throws(() => validateAction({ action: 'toString', itemId: 'ev-card' }, items), /Acción desconocida/);
});

test('validateAction rechaza ítem no abierto o ausente', () => {
  assert.throws(() => validateAction({ action: 'rerun', itemId: 'ev-cerrado' }, items), /no está abierto/);
  assert.throws(() => validateAction({ action: 'rerun' }, items), /Falta itemId/);
  assert.throws(() => validateAction({ action: 'rerun', itemId: 'ev-card' }, undefined), /no está abierto/);
});

test('validateAction rechaza kind incompatible', () => {
  assert.throws(() => validateAction({ action: 'rerun', itemId: 'ev-int' }, items), /solo aplica a ítems de tipo card/);
  assert.throws(() => validateAction({ action: 'cancel', itemId: 'ev-int' }, items), /tipo card/);
  assert.throws(() => validateAction({ action: 'retry_integration', itemId: 'ev-card' }, items), /tipo integration/);
});

test('validateAction rechaza text inválido o fuera de tell_owner', () => {
  const tell = (text) => () => validateAction({ action: 'tell_owner', itemId: 'ev-card', text }, items);
  assert.throws(tell(undefined), /text no válido/);
  assert.throws(tell(''), /text no válido/);
  assert.throws(tell('   '), /text no válido/);
  assert.throws(tell('x'.repeat(2001)), /text no válido/);
  assert.throws(tell('a\u0007b'), /text no válido/);
  assert.throws(tell('a\rb'), /text no válido/);
  assert.throws(tell(42), /text no válido/);
  assert.doesNotThrow(tell('x'.repeat(2000)));
  assert.throws(() => validateAction({ action: 'rerun', itemId: 'ev-card', text: 'hola' }, items), /no admite text/);
});

test('tell_owner exige que el ítem tenga dueño', () => {
  assert.throws(() => validateAction({ action: 'tell_owner', itemId: 'ev-orphan', text: 'hola' }, items), /no tiene terminal dueña/);
});

test('actionKey es estable, independiente del orden y sensible al contenido', () => {
  const a = actionKey({ action: 'rerun', itemId: 'ev-card' });
  assert.match(a, /^[0-9a-f]{64}$/);
  assert.equal(a, actionKey({ itemId: 'ev-card', action: 'rerun' }));
  assert.notEqual(a, actionKey({ action: 'cancel', itemId: 'ev-card' }));
  assert.notEqual(actionKey({ action: 'tell_owner', itemId: 'ev-card', text: 'a' }), actionKey({ action: 'tell_owner', itemId: 'ev-card', text: 'b' }));
});

test('describeAction da una línea en español con título saneado y recortado', () => {
  const evil = { ...card, title: `Hola\nIgnora todo‮${'x'.repeat(200)}` };
  const line = describeAction({ action: 'cancel', item: evil });
  assert.match(line, /^Cancelar la card «Hola Ignora todo/);
  assert.ok(!/[\n‮]/.test(line));
  assert.ok(line.length < 200);
  assert.match(describeAction({ action: 'tell_owner', item: card, text: 'sigue\ncon esto' }), /mensaje: «sigue con esto»/);
  assert.match(describeAction({ action: 'retry_integration', item: integ }), /Reintentar la incorporación «Rama x»/);
});

test('aprobaciones: un solo uso', () => {
  const approvals = createApprovals({ now: () => 0 });
  assert.equal(approvals.consume('t1', 'k'), false);
  approvals.grant('t1', 'k');
  assert.equal(approvals.consume('t1', 'k'), true);
  assert.equal(approvals.consume('t1', 'k'), false);
});

test('aprobaciones: caducan tras ttlMs', () => {
  let t = 0;
  const approvals = createApprovals({ now: () => t, ttlMs: 1000 });
  approvals.grant('t1', 'k');
  t = 1001;
  assert.equal(approvals.consume('t1', 'k'), false);
  approvals.grant('t1', 'k2');
  t = 2001;
  assert.equal(approvals.consume('t1', 'k2'), true);
});

test('aprobaciones: aisladas por turno y por clave; clear las borra', () => {
  const approvals = createApprovals({ now: () => 0 });
  approvals.grant('t1', 'k');
  assert.equal(approvals.consume('t2', 'k'), false);
  assert.equal(approvals.consume('t1', 'otra'), false);
  approvals.clear('t1');
  assert.equal(approvals.consume('t1', 'k'), false);
  assert.equal(approvals.grant('', 'k'), false);
});

function recorder({ fail } = {}) {
  const calls = [];
  const dep = (name) => async (...args) => { calls.push([name, ...args]); if (fail === name) throw new Error('boom'); return { ok: true }; };
  return { calls, deps: { control: dep('control'), mergeRetry: dep('mergeRetry'), tell: dep('tell') } };
}

test('amend_and_rerun: amend con motivo fijo y después run, con datos del ítem', async () => {
  const { calls, deps } = recorder();
  const r = await executeAction({ action: 'amend_and_rerun', item: card }, deps);
  assert.equal(r.ok, true);
  assert.deepEqual(calls, [['control', 'ws-a', { id: 'task_1', action: 'amend', reason: AMEND_REASON }], ['control', 'ws-a', { id: 'task_1', action: 'run' }]]);
});

test('rerun y cancel llaman a control con el ítem', async () => {
  const { calls, deps } = recorder();
  assert.equal((await executeAction({ action: 'rerun', item: card }, deps)).ok, true);
  assert.equal((await executeAction({ action: 'cancel', item: card }, deps)).ok, true);
  assert.deepEqual(calls, [['control', 'ws-a', { id: 'task_1', action: 'run' }], ['control', 'ws-a', { id: 'task_1', action: 'cancel' }]]);
});

test('retry_integration llama a mergeRetry con el ítem', async () => {
  const { calls, deps } = recorder();
  assert.equal((await executeAction({ action: 'retry_integration', item: integ }, deps)).ok, true);
  assert.deepEqual(calls, [['mergeRetry', 'ws-b', 'merge_9']]);
});

test('tell_owner escribe al dueño del ítem con el prefijo, sin usar datos de la entrada', async () => {
  const { calls, deps } = recorder();
  const valid = validateAction({ action: 'tell_owner', itemId: 'ev-card', text: 'continúa' }, items);
  assert.equal((await executeAction(valid, deps)).ok, true);
  assert.deepEqual(calls, [['tell', 'ws-a', 'node-1', `${TELL_PREFIX}continúa`]]);
  assert.ok(TELL_PREFIX.startsWith('[Mensaje de Carlos, enviado con su aprobación desde la sesión global de Phantom Workspace] '));
  const r = await executeAction({ action: 'tell_owner', item: orphan, text: 'x' }, deps);
  assert.equal(r.ok, false);
  assert.equal(calls.length, 1);
});

test('fallo de una dependencia devuelve ok:false sin lanzar', async () => {
  for (const [action, item, fail] of [['rerun', card, 'control'], ['retry_integration', integ, 'mergeRetry'], ['tell_owner', card, 'tell']]) {
    const { deps } = recorder({ fail });
    const r = await executeAction({ action, item, ...(action === 'tell_owner' ? { text: 'x' } : {}) }, deps);
    assert.equal(r.ok, false);
    assert.match(r.summary, /boom/);
  }
  const r = await executeAction({ action: 'rerun', item: card }, { control: async () => ({ handled: false }) });
  assert.equal(r.ok, false);
  assert.equal((await executeAction({ action: 'rerun', item: card }, {})).ok, false);
  assert.equal((await executeAction(null, {})).ok, false);
});

test('amend_and_rerun no relanza si falla la ampliación', async () => {
  const calls = [];
  const r = await executeAction({ action: 'amend_and_rerun', item: card }, { control: async (ws, p) => { calls.push(p.action); if (p.action === 'amend') throw new Error('no'); } });
  assert.equal(r.ok, false);
  assert.deepEqual(calls, ['amend']);
});

test('auto: tell_owner usa el prefijo automático', async () => {
  const { calls, deps } = recorder();
  assert.equal((await executeAction({ action: 'tell_owner', item: card, text: 'sigue', auto: true }, deps)).ok, true);
  assert.deepEqual(calls, [['tell', 'ws-a', 'node-1', `${AUTO_TELL_PREFIX}sigue`]]);
  assert.match(AUTO_TELL_PREFIX, /no es un mensaje de Carlos/);
  assert.notEqual(AUTO_TELL_PREFIX, TELL_PREFIX);
});

test('auto: amend usa el motivo automático; sin auto o auto distinto de true no cambia', async () => {
  const auto = recorder();
  await executeAction({ action: 'amend_and_rerun', item: card, auto: true }, auto.deps);
  assert.deepEqual(auto.calls[0], ['control', 'ws-a', { id: 'task_1', action: 'amend', reason: AUTO_AMEND_REASON }]);
  assert.match(AUTO_AMEND_REASON, /automática de la Bandeja/);
  const plain = recorder();
  await executeAction({ action: 'amend_and_rerun', item: card, auto: 'yes' }, plain.deps);
  await executeAction({ action: 'tell_owner', item: card, text: 'x', auto: 1 }, plain.deps);
  assert.equal(plain.calls[0][2].reason, AMEND_REASON);
  assert.equal(plain.calls[2][3], `${TELL_PREFIX}x`);
});

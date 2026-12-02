import test from 'node:test';
import assert from 'node:assert/strict';
import { planAuto, createAutopilot } from '../host/global-autopilot.mjs';

const card = (extra = {}) => ({ id: 'c1', workspaceId: 'ws', kind: 'card', entityId: 'task_1', title: 'T', status: 'blocked', ownerNodeId: 'n1', ...extra });
const integ = (extra = {}) => ({ id: 'i1', workspaceId: 'ws', kind: 'integration', entityId: 'merge_1', title: 'M', status: 'failed', ownerNodeId: 'n1', ...extra });

test('planAuto: card bloqueada o fallida sin blocker -> rerun', () => {
  assert.deepEqual(planAuto(card()), { action: 'rerun' });
  assert.deepEqual(planAuto(card({ status: 'failed' })), { action: 'rerun' });
  assert.deepEqual(planAuto(card({ blocker: { autonomy: 'agent', category: 'budget' } })), { action: 'rerun' });
});

test('planAuto: ask_user -> amend_and_rerun', () => {
  assert.deepEqual(planAuto(card({ blocker: { autonomy: 'ask_user' } })), { action: 'amend_and_rerun' });
});

test('planAuto: null por tope, alerta, human, policy o engine', () => {
  assert.equal(planAuto(card(), { attempts: 2 }), null);
  assert.equal(planAuto(card(), { attempts: 1, max: 1 }), null);
  assert.equal(planAuto(card({ alert: { kind: 'x' } })), null);
  assert.equal(planAuto(card({ blocker: { autonomy: 'human' } })), null);
  assert.equal(planAuto(card({ blocker: { category: 'policy' } })), null);
  assert.equal(planAuto(card({ blocker: { category: 'engine' } })), null);
});

test('planAuto: nunca cancel y otros estados -> null', () => {
  assert.equal(planAuto(card({ status: 'running' })), null);
  assert.equal(planAuto(integ({ status: 'merged' })), null);
  assert.equal(planAuto(null), null);
  for (const status of ['blocked', 'failed']) for (const blocker of [undefined, { autonomy: 'ask_user' }, { autonomy: 'agent' }]) assert.notEqual(planAuto(card({ status, blocker }))?.action, 'cancel');
});

test('planAuto: integración en conflicto -> tell_owner con texto fijo; sin dueño null', () => {
  const plan = planAuto(integ({ status: 'conflict' }));
  assert.equal(plan.action, 'tell_owner');
  assert.match(plan.text, /main/);
  assert.match(plan.text, /conflictos/);
  assert.match(plan.text, /checks/);
  assert.equal(planAuto(integ({ status: 'conflict', ownerNodeId: undefined })), null);
});

test('planAuto: integración fallida -> retry y luego tell_owner', () => {
  assert.deepEqual(planAuto(integ()), { action: 'retry_integration' });
  const second = planAuto(integ(), { attempts: 1 });
  assert.equal(second.action, 'tell_owner');
  assert.match(second.text, /checks fallidos/);
  assert.deepEqual(planAuto(integ({ ownerNodeId: undefined }), { attempts: 1 }), { action: 'retry_integration' });
});

function fakeFeed(items) {
  const attempts = new Map();
  const noted = [];
  return {
    noted,
    list: () => ({ items }),
    attemptsOf: (item) => attempts.get(item.id) ?? 0,
    noteAttempt(id, info) { noted.push({ id, ...info }); attempts.set(id, (attempts.get(id) ?? 0) + 1); },
  };
}

test('createAutopilot ejecuta con auto:true, anota el intento y devuelve resultados', async () => {
  const feed = fakeFeed([card(), integ({ status: 'conflict' })]);
  const calls = [];
  const ap = createAutopilot({ feed, execute: async (v) => { calls.push(v); return { ok: v.action === 'rerun' }; } });
  const res = await ap.run();
  assert.deepEqual(res, [{ itemId: 'c1', action: 'rerun', ok: true }, { itemId: 'i1', action: 'tell_owner', ok: false }]);
  assert.ok(calls.every((c) => c.auto === true));
  assert.equal(calls[0].item.id, 'c1');
  assert.deepEqual(feed.noted[0], { id: 'c1', action: 'rerun', ok: true, max: 2 });
});

test('createAutopilot no reprocesa un id ya procesado', async () => {
  const feed = fakeFeed([card()]);
  let n = 0;
  const ap = createAutopilot({ feed, execute: async () => { n++; return { ok: true }; } });
  await ap.run();
  assert.deepEqual(await ap.run(), []);
  assert.equal(n, 1);
});

test('createAutopilot respeta isEnabled', async () => {
  const feed = fakeFeed([card()]);
  let on = false;
  let n = 0;
  const ap = createAutopilot({ feed, isEnabled: () => on, execute: async () => { n++; return { ok: true }; } });
  assert.deepEqual(await ap.run(), []);
  assert.equal(n, 0);
  on = true;
  assert.equal((await ap.run()).length, 1);
});

test('createAutopilot nunca lanza aunque execute o el feed fallen', async () => {
  const feed = fakeFeed([card(), card({ id: 'c2' })]);
  let n = 0;
  const ap = createAutopilot({ feed, execute: async () => { if (n++ === 0) throw new Error('boom'); return { ok: true }; } });
  const res = await ap.run();
  assert.deepEqual(res, [{ itemId: 'c2', action: 'rerun', ok: true }]);
  const broken = createAutopilot({ feed: { list() { throw new Error('x'); } }, execute: async () => ({ ok: true }) });
  assert.deepEqual(await broken.run(), []);
});

test('createAutopilot no se solapa: una llamada durante otra espera y pasa una vez más', async () => {
  const items = [card()];
  const feed = fakeFeed(items);
  let release;
  const gate = new Promise((r) => { release = r; });
  let active = 0;
  let maxActive = 0;
  const ap = createAutopilot({ feed, execute: async () => { active++; maxActive = Math.max(maxActive, active); await gate; active--; return { ok: true }; } });
  const first = ap.run();
  items.push(card({ id: 'c2' }));
  const second = ap.run();
  const third = ap.run();
  release();
  const [a, b, c] = await Promise.all([first, second, third]);
  assert.equal(a.length, 1);
  assert.deepEqual(b.map((r) => r.itemId), ['c2']);
  assert.equal(b, c);
  assert.equal(maxActive, 1);
});

test('createAutopilot acota el conjunto de procesados a 2000', async () => {
  const items = Array.from({ length: 2005 }, (_, i) => card({ id: `c${i}` }));
  const feed = { list: () => ({ items }), attemptsOf: () => 0, noteAttempt() {} };
  const ap = createAutopilot({ feed, execute: async () => ({ ok: true }) });
  assert.equal((await ap.run()).length, 2005);
  // los más antiguos salieron del conjunto, así que no todo queda memorizado
  assert.ok((await ap.run()).length > 0);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { alertFacts, trackAlerts, planNotifications, pendingCount, createAlertClaims, alertClaims, globalFeedFacts, globalPermissionFacts, trackSeen } from './desktop-alerts.mjs';

test('claim: primera vez true y luego false dentro de la ventana', () => {
  const c = createAlertClaims({ windowMs: 1000 });
  assert.equal(c.claim('n1', 0), true);
  assert.equal(c.claim('n1', 500), false);
});

test('claim: tras la ventana vuelve a permitirse', () => {
  const c = createAlertClaims({ windowMs: 1000 });
  c.claim('n1', 0);
  assert.equal(c.claim('n1', 1000), true);
});

test('claim: nodos distintos no se bloquean entre sí', () => {
  const c = createAlertClaims();
  assert.equal(c.claim('a', 0), true);
  assert.equal(c.claim('b', 0), true);
});

test('claim: nodeId vacío nunca bloquea y existe instancia compartida', () => {
  const c = createAlertClaims();
  assert.equal(c.claim('', 0), true);
  assert.equal(c.claim('', 1), true);
  assert.equal(c.claim(undefined, 1), true);
  assert.equal(typeof alertClaims.claim, 'function');
});

const ws = (over = {}) => ({ id: 'w1', name: 'Apolo', nodes: [], attention: [], ...over });
const merge = (failure, over = {}) => ({ id: `a-${failure}`, source: 'incorporaciones', ref: 'req1', nodeId: 'n1', failure, branch: 'feat/x', eventKey: `merge:req1:${failure}:abc`, ...over });
const one = (workspace, alerts) => alertFacts([workspace], alerts);

test('merge-conflict incluye rama y primeros archivos, y el proyecto en el título', () => {
  const [f] = one(ws({ attention: [merge('conflict', { conflicts: ['a.js', 'b.js', 'c.js'] })] }));
  assert.equal(f.kind, 'merge-conflict');
  assert.equal(f.target, 'branches');
  assert.equal(f.nodeId, 'n1');
  assert.ok(f.title.startsWith('Apolo · '));
  assert.ok(f.body.includes('feat/x') && f.body.includes('a.js') && f.body.includes('c.js'));
});

test('merge-checks, merge-stale y merge-error', () => {
  const facts = one(ws({ attention: [merge('checks'), merge('stale'), merge('error')] }));
  assert.deepEqual(facts.map(f => f.kind), ['merge-checks', 'merge-stale', 'merge-error']);
  assert.ok(facts.every(f => f.target === 'branches' && f.title.startsWith('Apolo · ')));
  assert.equal(new Set(facts.map(f => f.key)).size, 3);
});

test('session-failed resuelve el nodo por sessionId', () => {
  const w = ws({
    nodes: [{ id: 'n7', data: { sessionId: 's9' } }],
    attention: [{ id: 'f1', source: 'terminal', status: 'failed', sessionId: 's9', title: 'npm test' }]
  });
  const [f] = one(w);
  assert.equal(f.kind, 'session-failed');
  assert.equal(f.target, 'session');
  assert.equal(f.nodeId, 'n7');
  const [g] = one(ws({ attention: [{ id: 'f2', source: 'tool', exitCode: 2 }] }));
  assert.equal(g.kind, 'session-failed');
  assert.deepEqual(one(ws({ attention: [{ id: 'f3', source: 'terminal', status: 'running', exitCode: 0 }] })), []);
});

test('session-blocked y su clave incluye updatedAt; un merge del mismo nodo lo supera', () => {
  const node = u => ({ id: 'n1', data: { agent: { status: 'blocked', updatedAt: u } } });
  const [a] = one(ws({ nodes: [node(1)] }));
  const [b] = one(ws({ nodes: [node(2)] }));
  assert.equal(a.kind, 'session-blocked');
  assert.notEqual(a.key, b.key);
  const facts = one(ws({ nodes: [node(1)], attention: [merge('conflict')] }));
  assert.deepEqual(facts.map(f => f.kind), ['merge-conflict']);
});

test('permission para los estados que esperan al usuario', () => {
  for (const status of ['needs_approval', 'awaiting_approval', 'awaiting_input', 'waiting_for_input', 'needs_input']) {
    const [f] = one(ws({ nodes: [{ id: 'n2', data: { agent: { status } } }] }));
    assert.equal(f.kind, 'permission');
    assert.equal(f.nodeId, 'n2');
  }
  assert.deepEqual(one(ws({ nodes: [{ id: 'n2', data: { agent: { status: 'running' } } }] })), []);
});

test('stalled y unattended vienen del supervisor', () => {
  const facts = alertFacts([ws()], [
    { workspaceId: 'w1', kind: 'stalled', entityId: 'e1', title: 'Sin avance', at: 1 },
    { workspaceId: 'w1', kind: 'unattended', entityId: 'e2', title: 'Sin atender', at: 2 }
  ]);
  assert.deepEqual(facts.map(f => f.kind), ['stalled', 'unattended']);
  assert.ok(facts[0].title.startsWith('Apolo · '));
});

test('la atención reconocida se ignora', () => {
  for (const flag of ['acknowledgedAt', 'acknowledged', 'acked']) {
    assert.deepEqual(one(ws({ attention: [merge('conflict', { [flag]: flag === 'acknowledgedAt' ? 'now' : true })] })), []);
  }
});

test('título y cuerpo se recortan', () => {
  const [f] = one(ws({ name: 'P'.repeat(200), attention: [merge('conflict', { branch: 'b'.repeat(500) })] }));
  assert.ok(f.title.length <= 120);
  assert.ok(f.body.length <= 300);
});

test('la primera observación siembra sin avisar y luego no hay duplicados', () => {
  const f1 = one(ws({ attention: [merge('conflict')] }));
  const first = trackAlerts(null, f1);
  assert.deepEqual(first.fresh, []);
  const same = trackAlerts(first.seen, f1);
  assert.deepEqual(same.fresh, []);
  const f2 = [...f1, ...one(ws({ attention: [merge('checks')] }))];
  const next = trackAlerts(same.seen, f2);
  assert.equal(next.fresh.length, 1);
  assert.equal(next.fresh[0].kind, 'merge-checks');
  assert.deepEqual(trackAlerts(next.seen, f2).fresh, []);
});

test('seen solo conserva claves vigentes', () => {
  const f1 = one(ws({ attention: [merge('conflict'), merge('checks')] }));
  const { seen } = trackAlerts(null, f1);
  const after = trackAlerts(seen, f1.slice(0, 1));
  assert.equal(after.seen.size, 1);
});

const mk = (n, workspaceId = 'w1') => Array.from({ length: n }, (_, i) => ({
  key: `k${i}`, workspaceId, workspaceName: 'Apolo', kind: 'permission', title: `Apolo · t${i}`, body: 'b', target: 'session', nodeId: `n${i}`
}));

test('con foco solo toasts; sin foco, nativas con destino', () => {
  const fresh = mk(2);
  const focused = planNotifications(fresh, { focused: true });
  assert.equal(focused.toasts.length, 2);
  assert.deepEqual(focused.native, []);
  const away = planNotifications(fresh, { focused: false });
  assert.deepEqual(away.toasts, []);
  assert.deepEqual(away.native[0], { title: 'Apolo · t0', body: 'b', target: 'session', workspaceId: 'w1', nodeId: 'n0' });
});

test('más de 3 avisos se agrupan en uno con el destino del primero', () => {
  const fresh = [...mk(3), ...mk(2, 'w2')];
  const away = planNotifications(fresh, { focused: false });
  assert.equal(away.native.length, 1);
  assert.equal(away.native[0].title, '5 avisos en 2 proyectos');
  assert.equal(away.native[0].workspaceId, 'w1');
  assert.equal(away.native[0].nodeId, 'n0');
  assert.equal(planNotifications(fresh, { focused: true }).toasts.length, 1);
  assert.equal(planNotifications(mk(3), { focused: false }).native.length, 3);
  assert.deepEqual(planNotifications([], { focused: false }), { toasts: [], native: [] });
});

const SILENCED = ['session-blocked', 'session-failed', 'stalled', 'unattended', 'merge-conflict', 'merge-checks', 'merge-stale', 'merge-error', 'merge-rejected'];
const muted = (n = 1) => mk(n).map((f, i) => ({ ...f, kind: SILENCED[i % SILENCED.length], key: `m${i}` }));

test('los tipos silenciados no producen toasts ni nativas, con o sin foco', () => {
  for (const focused of [true, false]) {
    assert.deepEqual(planNotifications(muted(SILENCED.length), { focused }), { toasts: [], native: [] });
  }
});

test('una mezcla solo notifica los permission y la agrupación cuenta solo notificables', () => {
  const mixed = [...mk(2), ...muted(5)];
  const away = planNotifications(mixed, { focused: false });
  assert.equal(away.native.length, 2);
  assert.deepEqual(away.native.map(n => n.title), ['Apolo · t0', 'Apolo · t1']);
  assert.equal(planNotifications(mixed, { focused: true }).toasts.length, 2);
});

const feedItem = (id, over = {}) => ({ id, workspaceId: 'w1', kind: 'card', entityId: `e-${id}`, title: `Tarea ${id}`, status: 'blocked', ...over });
const feed = (...items) => ({ items, updatedAt: null });
const permEvent = (parts, over = {}) => ({ type: 'chat.update', workspaceId: 'global', nodeId: 'phantom:global', provider: 'phantom', messages: [{ id: 'm1', role: 'assistant', parts }], ...over });
const permPart = (id, over = {}) => ({ id, type: 'permission', status: 'pending', tool: 'mcp__phantom_global__act', danger: true, reason: 'Reintentar la tarea', detail: '{"action":"rerun","itemId":"f1"}', ...over });

test('global: un ítem abierto del feed es notificable, con el proyecto en el título y destino global', () => {
  const [f] = globalFeedFacts(feed(feedItem('f1')), [ws()]);
  assert.equal(f.kind, 'global-item');
  assert.equal(f.key, 'global:item:f1');
  assert.equal(f.target, 'global');
  assert.equal(f.workspaceId, 'w1');
  assert.equal(f.title, 'Apolo · te necesita');
  assert.equal(f.body, 'Tarea f1 · blocked');
  const away = planNotifications([f], { focused: false });
  assert.deepEqual(away.native, [{ title: 'Apolo · te necesita', body: 'Tarea f1 · blocked', target: 'global', workspaceId: 'w1', nodeId: undefined }]);
  assert.deepEqual(planNotifications([f], { focused: true }), { toasts: ['Apolo · te necesita: Tarea f1 · blocked'], native: [] });
});

test('global: textos del feed saneados y recortados; entradas inválidas se ignoran', () => {
  const [f] = globalFeedFacts(feed(feedItem('f1', { workspaceId: 'otro', title: `Hola\u0000${String.fromCharCode(0x202e)}mundo\n${'x'.repeat(400)}`, status: `fail${String.fromCharCode(0x2028)}ed` })), [ws()]);
  assert.ok(f.title.startsWith('otro · '), 'proyecto desconocido usa su id');
  assert.doesNotMatch(f.body, /[\u0000-\u001f]/);
  assert.ok(![0x202e, 0x2028].some(code => f.body.includes(String.fromCharCode(code))), 'sin caracteres de formato ni separadores');
  assert.ok(f.body.startsWith('Hola mundo x'));
  assert.ok(f.body.length <= 300 && f.title.length <= 120);
  for (const bad of [undefined, null, 'x', { items: 'x' }, feed(null, 3, {}, { id: 7 }, { id: '' })]) assert.deepEqual(globalFeedFacts(bad, [ws()]), []);
  assert.equal(globalFeedFacts(feed(feedItem('f1'), feedItem('f1')), [ws()]).length, 1, 'un aviso por id');
});

test('global: un permiso pendiente del chat phantom:global es notificable; otros nodos o estados no', () => {
  const [f] = globalPermissionFacts(permEvent([permPart('p1')]));
  assert.deepEqual([f.kind, f.key, f.target, f.workspaceId, f.nodeId], ['global-permission', 'global:permission:p1', 'global', 'global', 'phantom:global']);
  assert.equal(f.title, 'Phantom (global) · pide tu permiso');
  assert.match(f.body, /Reintentar la tarea/);
  assert.deepEqual(globalPermissionFacts(permEvent([permPart('p1', { status: 'allowed' })])), []);
  assert.deepEqual(globalPermissionFacts(permEvent([permPart('p1')], { nodeId: 'phantom:w1' })), []);
  assert.deepEqual(globalPermissionFacts(permEvent([permPart('p1')], { workspaceId: 'w1' })), []);
  assert.deepEqual(globalPermissionFacts(permEvent([{ id: 'q', type: 'question', status: 'pending' }])), []);
  assert.deepEqual(globalPermissionFacts({ type: 'chat.changed', nodeId: 'phantom:global' }), []);
  assert.deepEqual(globalPermissionFacts(permEvent('x')), []);
  assert.equal(planNotifications([f], { focused: false }).native[0].target, 'global');
});

test('global: dedupe por id de ítem y de permiso; lo ya visto no vuelve a avisar', () => {
  const first = trackSeen(null, globalFeedFacts(feed(feedItem('f1')), [ws()]));
  assert.deepEqual(first.fresh.map(f => f.key), ['global:item:f1'], 'la primera lectura sí avisa');
  const again = trackSeen(first.seen, globalFeedFacts(feed(feedItem('f1', { title: 'Otro título' }), feedItem('f2')), [ws()]));
  assert.deepEqual(again.fresh.map(f => f.key), ['global:item:f2']);
  const gone = trackSeen(again.seen, []);
  assert.deepEqual(trackSeen(gone.seen, globalFeedFacts(feed(feedItem('f1')), [ws()])).fresh, [], 'reaparecer no vuelve a avisar');
  const p = trackSeen(gone.seen, globalPermissionFacts(permEvent([permPart('p1')])));
  assert.equal(p.fresh.length, 1);
  assert.deepEqual(trackSeen(p.seen, globalPermissionFacts(permEvent([permPart('p1'), permPart('p1')]))).fresh, []);
});

test('global: más de 3 avisos globales se agrupan con destino global', () => {
  const facts = [...globalFeedFacts(feed(feedItem('f1'), feedItem('f2'), feedItem('f3', { workspaceId: 'w2' })), [ws()]), ...globalPermissionFacts(permEvent([permPart('p1')]))];
  const away = planNotifications(facts, { focused: false });
  assert.equal(away.native.length, 1);
  assert.equal(away.native[0].title, '4 avisos en 3 proyectos');
  assert.equal(away.native[0].target, 'global');
  assert.equal(planNotifications(facts, { focused: true }).toasts.length, 1);
  assert.equal(planNotifications(facts.slice(0, 3), { focused: false }).native.length, 3);
});

const autoOf = (over = {}) => ({ attempts: 1, max: 2, action: 'rerun', ok: true, at: '2026-11-26T12:00:00Z', exhausted: false, ...over });

test('global: un ítem que se destraba solo (auto en curso) no avisa «te necesita»', () => {
  assert.deepEqual(globalFeedFacts(feed(feedItem('f1', { auto: autoOf() })), [ws()]), []);
  assert.deepEqual(globalFeedFacts(feed(feedItem('f1', { auto: autoOf({ max: undefined }) })), [ws()]), [], 'sin max sigue en curso');
  const facts = globalFeedFacts(feed(feedItem('f1', { auto: autoOf() }), feedItem('f2')), [ws()]);
  assert.deepEqual(facts.map(f => f.key), ['global:item:f2']);
});

test('global: agotado, fallido o sin auto válido sí avisa, y lo hace al agotarse', () => {
  for (const auto of [autoOf({ attempts: 2, exhausted: true, ok: false }), autoOf({ exhausted: true }), autoOf({ ok: false }), autoOf({ attempts: 2, max: 2 }), null, 'x', { ok: true }, { attempts: 0, ok: true }]) {
    const [f] = globalFeedFacts(feed(feedItem('f1', { auto })), [ws()]);
    assert.equal(f?.key, 'global:item:f1', JSON.stringify(auto));
    assert.equal(f.title, 'Apolo · te necesita');
  }
  // While it runs it stays silent; once exhausted it notifies once.
  const running = trackSeen(null, globalFeedFacts(feed(feedItem('f1', { auto: autoOf() })), [ws()]));
  assert.deepEqual(running.fresh, []);
  const exhausted = trackSeen(running.seen, globalFeedFacts(feed(feedItem('f1', { auto: autoOf({ attempts: 2, exhausted: true, ok: false }) })), [ws()]));
  assert.deepEqual(exhausted.fresh.map(f => f.key), ['global:item:f1']);
  assert.equal(planNotifications(exhausted.fresh, { focused: false }).native.length, 1);
});

test('pendingCount cuenta los hechos vigentes', () => {
  assert.equal(pendingCount([]), 0);
  assert.equal(pendingCount(mk(4)), 4);
});

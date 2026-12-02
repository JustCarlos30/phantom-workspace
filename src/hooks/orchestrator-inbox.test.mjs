import test from 'node:test';
import assert from 'node:assert/strict';
import { GLOBAL_LABEL, GLOBAL_WORKSPACE, SELF_STALE_MS, alertRows, buildInbox, routeTarget, supervisorLine } from './orchestrator-inbox.mjs';
import { buildActivity } from './activityModel.mjs';

const now = Date.parse('2026-11-26T12:00:00Z');
const node = (id, sessionId) => ({ id, type: 'terminal', title: `T ${id}`, data: { sessionId } });
const ws = (id, name, nodes = []) => ({ id, name, nodes });
const asking = (id, at) => ({ id, status: 'running', screenState: 'awaiting_approval', screenStateAt: at });

const A = ws('a', 'Alfa', [node('n1', 's1')]);
const B = ws('b', 'Beta', [node('n2', 's2')]);
const C = ws('c', 'Gamma', []);
const per = {
  a: { sessions: [asking('s1', now - 60000)] },
  b: {
    sessions: [], merges: { available: true, queue: [{ id: 'm1', status: 'conflict', title: 'rama-x', nodeId: 'n2' }], active: [] },
    tasks: [{ id: 'k1', status: 'failed', raw: { reason: 'checks fallaron', contract: { goal: 'Arreglar login' } }, updatedAt: now - 1000 }],
  },
  c: { sessions: [], tasks: [{ id: 'k9', status: 'running', title: 'Algo', updatedAt: now }] },
};

test('agrupa por proyecto y ordena por urgencia', () => {
  const inbox = buildInbox({ workspaces: [C, A, B], perWorkspace: per, connected: true, now });
  assert.deepEqual(inbox.projects.map(p => p.workspaceId), ['b', 'a', 'c']);
  assert.equal(inbox.projects[0].broken.length, 2);
  assert.equal(inbox.projects[1].needsYou.length, 1);
  assert.equal(inbox.updatedAt, new Date(now).toISOString());
});

test('sesión perdida no suma al badge ni a rotos', () => {
  const inbox = buildInbox({ workspaces: [A], perWorkspace: { a: { sessions: [{ id: 's1', status: 'lost' }] } }, connected: true, now });
  assert.equal(inbox.projects[0].needsYou.length, 0);
  assert.equal(inbox.projects[0].broken.length, 0);
});

test('fila de sesión con permiso: acción y motivo', () => {
  const row = buildInbox({ workspaces: [A], perWorkspace: per, now }).projects[0].needsYou[0];
  assert.equal(row.kind, 'session');
  assert.equal(row.workspaceId, 'a');
  assert.equal(row.action.kind, 'open-session');
  assert.equal(row.action.target, 'n1');
  assert.ok(row.reason);
});

test('integración en conflicto va a rotos con review-integration', () => {
  const row = buildInbox({ workspaces: [B], perWorkspace: per, now }).projects[0].broken.find(r => r.kind === 'integration');
  assert.equal(row.action.kind, 'review-integration');
  assert.match(row.title, /rama-x/);
});

test('cards sin terminal entran como fila card con motivo y ubicación', () => {
  const perCards = { b: { cards: [{ id: 'c1', status: 'blocked', raw: { reason: 'Conflicto en la rama', contract: { goal: 'Migrar datos' } }, location: { path: '/w/x', branch: 'feat/y' } }] } };
  const row = buildInbox({ workspaces: [B], perWorkspace: perCards, now }).projects[0].broken[0];
  assert.equal(row.kind, 'card');
  assert.equal(row.title, 'Migrar datos');
  assert.equal(row.action.kind, 'open-card');
  assert.match(row.reason, /feat\/y/);
});

test('card fallida ofrece reintentar y las resueltas no aparecen', () => {
  const cards = [{ id: 'f', status: 'failed', raw: { reason: 'x' } }, { id: 'r', status: 'failed', resolution: { landed: 2 } }];
  const rows = buildInbox({ workspaces: [C], perWorkspace: { c: { cards } }, now }).projects[0].broken;
  assert.equal(rows.length, 1);
  assert.equal(rows[0].action.kind, 'retry');
});

test('proyecto sin pendientes se colapsa en una línea', () => {
  const p = buildInbox({ workspaces: [C], perWorkspace: per, now }).projects[0];
  assert.deepEqual([p.broken.length, p.needsYou.length], [0, 0]);
  assert.equal(p.fine.count, 1);
  assert.match(p.fine.line, /nada que revisar/);
});

test('pending coincide con activityModel', () => {
  const inbox = buildInbox({ workspaces: [A, B, C], perWorkspace: per, now });
  const expected = [A, B, C].reduce((n, w) => n + buildActivity({ workspace: w, sessions: per[w.id].sessions || [], tasks: per[w.id].tasks || [], merges: per[w.id].merges || null, now }).count, 0);
  assert.equal(inbox.pending, expected);
  assert.equal(inbox.pending, 2);
  assert.equal(inbox.broken, 2);
});

test('filas ordenadas: rotos antes y más antiguas primero', () => {
  const w = ws('o', 'O', [node('x1', 'q1'), node('x2', 'q2')]);
  const p = { o: { sessions: [asking('q1', now - 1000), asking('q2', now - 90000)] } };
  const rows = buildInbox({ workspaces: [w], perWorkspace: p, now }).projects[0].needsYou;
  assert.deepEqual(rows.map(r => r.action.target), ['x2', 'x1']);
});

const blocked = (id, reason, at = now - 60000) => ({ id, status: 'blocked', raw: { reason, contract: { goal: `Meta ${id}` } }, updatedAt: at });
const proj = p => buildInbox({ workspaces: [C], perWorkspace: { c: p }, now }).projects[0];

test('bloqueo de contrato reciente va a selfRepairing', () => {
  const p = proj({ tasks: [blocked('k1', 'pruebas suficientes no alcanzadas')] });
  assert.equal(p.selfRepairing.length, 1);
  assert.equal(p.selfRepairing[0].owner, 'self');
  assert.equal(p.asks.length, 0);
  assert.ok(!('_broken' in p.selfRepairing[0]) && !('_self' in p.selfRepairing[0]));
});

test('política y presupuesto de tokens van a asks; sin motivo también', () => {
  const p = proj({ tasks: [blocked('k1', 'git_dirty'), blocked('k2', 'presupuesto de tokens agotado'), blocked('k3', '')] });
  assert.equal(p.asks.length, 3);
  assert.equal(p.selfRepairing.length, 0);
  assert.ok(p.asks.every(r => r.owner === 'you'));
});

test('conflicto de incorporación reciente va a selfRepairing', () => {
  const merges = { available: true, queue: [{ id: 'm1', status: 'conflict', title: 'rama-x', nodeId: 'n2' }], active: [] };
  const p = buildInbox({ workspaces: [B], perWorkspace: { b: { merges } }, now }).projects[0];
  assert.equal(p.selfRepairing.length, 1);
  assert.equal(p.selfRepairing[0].kind, 'integration');
  assert.equal(p.asks.length, 0);
});

test('fila self con más de 30 min pasa a asks como Atascado', () => {
  const p = proj({ tasks: [blocked('k1', 'pruebas suficientes no alcanzadas', now - 31 * 60000)] });
  assert.equal(p.selfRepairing.length, 0);
  assert.equal(p.asks[0].state, 'Atascado');
  assert.match(p.asks[0].reason, /^Lleva más de 30 min sin resolverse sola\. /);
  assert.equal(SELF_STALE_MS, 1800000);
});

test('pregunta de chat va a asks', () => {
  const chats = [{ nodeId: 'n1', running: true, pending: [{ type: 'question', status: 'pending', questions: [{ question: '¿Sigo?', options: [{ label: 'Sí' }, { label: 'No' }] }] }] }];
  const p = buildInbox({ workspaces: [A], perWorkspace: { a: { chats } }, now }).projects[0];
  assert.equal(p.asks.length, 1);
  assert.equal(p.selfRepairing.length, 0);
});

test('totales globales y campos antiguos intactos', () => {
  const inbox = buildInbox({ workspaces: [A, B, C], perWorkspace: per, now });
  assert.equal(inbox.asks, inbox.projects.reduce((n, p) => n + p.asks.length, 0));
  assert.equal(inbox.selfRepairing, inbox.projects.reduce((n, p) => n + p.selfRepairing.length, 0));
  assert.equal(inbox.asks, 2);
  assert.equal(inbox.selfRepairing, 1);
  const b = inbox.projects.find(p => p.workspaceId === 'b');
  assert.equal(b.broken.length, 2);
  assert.equal(b.working, b.fine.count);
  assert.equal(b.broken.find(r => r.kind === 'integration').state, b.selfRepairing[0].state);
  assert.equal(inbox.broken, 2);
  assert.equal(inbox.pending, 2);
});

const feedItem = (over = {}) => ({ id: 'f1', workspaceId: 'a', kind: 'card', entityId: 'card-nueva', title: 'Tarea escalada', status: 'blocked', escalated: true, at: new Date(now - 5000).toISOString(), receivedAt: new Date(now - 4000).toISOString(), ...over });
const withFeed = (items, workspaces = [A, B, C]) => buildInbox({ workspaces, perWorkspace: per, feed: { items, updatedAt: null }, now });

test('feed: ítem nuevo aparece en asks del proyecto correcto', () => {
  const inbox = withFeed([feedItem()]);
  const a = inbox.projects.find(p => p.workspaceId === 'a'), row = a.asks.find(r => r.id === 'feed:f1');
  assert.deepEqual([row.kind, row.state, row.owner, row.action.kind, row.action.target], ['task', 'Escalado', 'you', 'open-card', 'card-nueva']);
  assert.equal(a.needsYou.length, 2);
  assert.ok(!inbox.projects.find(p => p.workspaceId === 'b').asks.some(r => r.id === 'feed:f1'));
});

test('feed: entidad ya representada no se duplica', () => {
  const inbox = withFeed([feedItem({ workspaceId: 'b', entityId: 'k1', status: 'failed' }), feedItem({ id: 'f2', entityId: 'n1' })]);
  assert.equal(inbox.projects.flatMap(p => p.asks).filter(r => r.id.startsWith('feed:')).length, 0);
  assert.equal(inbox.asks, 2);
});

test('feed: integración en conflicto va a broken', () => {
  const inbox = withFeed([feedItem({ id: 'f3', workspaceId: 'c', kind: 'integration', entityId: 'int-1', status: 'conflict' })]);
  const c = inbox.projects.find(p => p.workspaceId === 'c');
  assert.equal(c.broken.length, 1);
  assert.deepEqual([c.broken[0].kind, c.broken[0].state, c.broken[0].action.kind, c.broken[0].action.target], ['integration', 'Conflicto de incorporación', 'review-integration', 'int-1']);
  assert.equal(c.asks.length, 1);
});

test('feed inválido o de workspace desconocido se ignora', () => {
  const base = buildInbox({ workspaces: [A, B, C], perWorkspace: per, now });
  for (const feed of [undefined, null, 'x', { items: 'x' }, { items: [null, 3, {}, { id: 'q', workspaceId: 'a', kind: 'otra', entityId: 'e' }] }, { items: [feedItem({ workspaceId: 'zz' })] }]) {
    const inbox = buildInbox({ workspaces: [A, B, C], perWorkspace: per, feed, now });
    assert.deepEqual([inbox.pending, inbox.broken, inbox.asks], [base.pending, base.broken, base.asks]);
  }
});

test('feed: contadores coherentes con las filas añadidas', () => {
  const base = buildInbox({ workspaces: [A, B, C], perWorkspace: per, now });
  const inbox = withFeed([feedItem(), feedItem({ id: 'f4', workspaceId: 'c', kind: 'integration', entityId: 'int-2', status: 'failed' })]);
  assert.deepEqual([inbox.pending, inbox.broken, inbox.asks], [base.pending + 2, base.broken + 1, base.asks + 2]);
});

const auto = (over = {}) => ({ attempts: 1, max: 2, action: 'rerun', ok: true, at: new Date(now - 2000).toISOString(), exhausted: false, ...over });

test('piloto automático en curso: no te necesita, se destraba sola con su intento', () => {
  const base = buildInbox({ workspaces: [A, B, C], perWorkspace: per, now });
  const inbox = withFeed([feedItem({ auto: auto() })]);
  const a = inbox.projects.find(p => p.workspaceId === 'a');
  assert.ok(!a.asks.some(r => r.id === 'feed:f1'), 'fuera de «te necesitan»');
  const row = a.selfRepairing.find(r => r.id === 'feed:f1');
  assert.deepEqual([row.state, row.owner, row.action.kind, row.action.target], ['Destrabando sola · intento 1 de 2', 'self', 'open-card', 'card-nueva']);
  assert.ok(!('_auto' in row) && !('_broken' in row));
  assert.deepEqual([inbox.asks, inbox.selfRepairing, inbox.pending], [base.asks, base.selfRepairing + 1, base.pending]);
  assert.ok(!a.needsYou.some(r => r.id === 'feed:f1') && !a.broken.some(r => r.id === 'feed:f1'));
  // Old attempts are still the host's: never «Atascado» on our clock.
  const old = withFeed([feedItem({ at: new Date(now - 3 * SELF_STALE_MS).toISOString(), auto: auto({ attempts: 1, max: 3 }) })]);
  assert.equal(old.projects.find(p => p.workspaceId === 'a').selfRepairing[0].state, 'Destrabando sola · intento 1 de 3');
  // A failed integration being retried is not «broken» while it tries.
  const integration = withFeed([feedItem({ id: 'f5', workspaceId: 'c', kind: 'integration', entityId: 'int-9', status: 'failed', auto: auto() })]);
  assert.deepEqual([integration.broken, integration.projects.find(p => p.workspaceId === 'c').selfRepairing.length], [base.broken, 1]);
});

test('piloto automático agotado o fallido: sigue en «te necesitan» y el motivo cuenta los intentos', () => {
  for (const over of [{ attempts: 2, max: 2, ok: false, exhausted: true }, { attempts: 2, max: 2, ok: true, exhausted: true }, { attempts: 1, max: 2, ok: false }, { attempts: 3, max: 3, ok: true, exhausted: false }]) {
    const a = withFeed([feedItem({ reason: 'Presupuesto agotado', auto: auto(over) })]).projects.find(p => p.workspaceId === 'a');
    const row = a.asks.find(r => r.id === 'feed:f1');
    assert.ok(row, JSON.stringify(over));
    assert.equal(row.state, 'Escalado');
    assert.equal(row.reason, `Presupuesto agotado · ${over.attempts} ${over.attempts === 1 ? 'intento automático' : 'intentos automáticos'} sin éxito`);
    assert.equal(a.selfRepairing.length, 0);
  }
  const bare = withFeed([feedItem({ auto: auto({ attempts: 1, ok: false }) })]).projects.find(p => p.workspaceId === 'a').asks.find(r => r.id === 'feed:f1');
  assert.equal(bare.reason, '1 intento automático sin éxito');
});

test('piloto automático ausente o malformado: el ítem se trata como antes', () => {
  const plain = withFeed([feedItem()]).projects.find(p => p.workspaceId === 'a').asks.find(r => r.id === 'feed:f1');
  for (const bad of [null, 'x', 3, [], {}, { attempts: 0, ok: true }, { attempts: '1', ok: true }, { attempts: 1.5, ok: true }]) {
    const row = withFeed([feedItem({ auto: bad })]).projects.find(p => p.workspaceId === 'a').asks.find(r => r.id === 'feed:f1');
    assert.deepEqual(row, plain, JSON.stringify(bad));
  }
  const noMax = withFeed([feedItem({ auto: { attempts: 1, ok: true } })]).projects.find(p => p.workspaceId === 'a').selfRepairing[0];
  assert.equal(noMax.state, 'Destrabando sola · intento 1');
});

const doneEntry = (id, over = {}) => ({ id, workspaceId: 'a', kind: 'card', entityId: `e-${id}`, title: `Hecho ${id}`, status: 'completed', at: new Date(now - 60000).toISOString(), ...over });

test('terminados: solo proyectos conocidos, más reciente primero, con título, tipo, proyecto, at e id', () => {
  const done = [
    doneEntry('d1', { at: new Date(now - 300000).toISOString() }),
    doneEntry('d2', { workspaceId: 'b', kind: 'integration', title: 'rama-y', status: 'integrated', at: new Date(now - 60000).toISOString() }),
    doneEntry('d3', { workspaceId: 'zz' }),
    doneEntry('d4', { kind: 'otra' }),
    doneEntry('d1', { title: 'Repetido' }),
    null, 7, { id: 5 },
  ];
  const inbox = buildInbox({ workspaces: [A, B, C], perWorkspace: per, feed: { items: [], done, updatedAt: null }, now });
  assert.deepEqual(inbox.done, [
    { id: 'd2', workspaceId: 'b', project: 'Beta', kind: 'integration', title: 'rama-y', at: new Date(now - 60000).toISOString() },
    { id: 'd1', workspaceId: 'a', project: 'Alfa', kind: 'card', title: 'Hecho d1', at: new Date(now - 300000).toISOString() },
  ]);
  // Same or missing time: the host order (newest last) decides.
  const order = buildInbox({ workspaces: [A], perWorkspace: per, feed: { done: [doneEntry('x', { at: null }), doneEntry('y', { at: 'nope' })] }, now }).done;
  assert.deepEqual(order.map(d => [d.id, d.at]), [['y', null], ['x', null]]);
  assert.equal(inbox.asks, buildInbox({ workspaces: [A, B, C], perWorkspace: per, now }).asks, 'lo terminado no cuenta');
});

test('terminados: textos no confiables como texto plano', () => {
  const [row] = buildInbox({ workspaces: [A], perWorkspace: per, feed: { done: [doneEntry('d1', { title: 'Uno\u0000\n\tdos  <b>tres</b>' }), doneEntry('d2', { title: { html: 'x' } })] }, now }).done.sort((a, b) => a.id.localeCompare(b.id));
  assert.equal(row.title, 'Uno dos <b>tres</b>');
  assert.equal(buildInbox({ workspaces: [A], perWorkspace: per, feed: { done: [doneEntry('d2', { title: { html: 'x' } })] }, now }).done[0].title, 'Sin título');
});

test('piloto automático: interruptor por defecto encendido con 2 intentos si el host no lo envía', () => {
  for (const feed of [undefined, null, 'x', { items: [] }, { autopilot: 'x' }, { autopilot: { enabled: 'no', max: 0 } }]) {
    const inbox = buildInbox({ workspaces: [A], perWorkspace: per, feed, now });
    assert.deepEqual(inbox.autopilot, { enabled: true, max: 2 }, JSON.stringify(feed));
    assert.deepEqual(inbox.done, []);
  }
  assert.deepEqual(buildInbox({ workspaces: [A], perWorkspace: per, feed: { autopilot: { enabled: false, max: 3 } }, now }).autopilot, { enabled: false, max: 3 });
});

test('supervisor: etiquetas de todos los estados', () => {
  const labels = { disabled: 'Desactivado', idle: 'En espera', pending: 'Esperando para resumir', running: 'Resumiendo', error: 'Con error', unavailable: 'No disponible', 'rate-limited': 'Límite por hora alcanzado' };
  for (const [status, label] of Object.entries(labels)) assert.equal(supervisorLine({ status }, now).state, label);
});

test('supervisor: resumen, summaryAt y sin avisos como texto suelto', () => {
  const at = now - 5 * 60000;
  const line = supervisorLine({ status: 'idle', summary: 'Todo bien', summaryAt: new Date(at).toISOString(), usage: { callsLastHour: 3, maxCallsPerHour: 10 }, alerts: ['Aviso'] }, now);
  assert.equal(line.ago, 'hace 5 min');
  assert.equal(line.stale, false);
  assert.deepEqual(line.summary, { text: 'Todo bien', at: new Date(at).toISOString() });
  assert.ok(!('alerts' in line), 'los avisos ya no salen como strings');
  assert.equal(supervisorLine({ status: 'idle' }, now).summary, null);
});

test('supervisor: el contador de llamadas solo aparece con rate-limited', () => {
  const usage = { callsLastHour: 12, maxCallsPerHour: 12 };
  assert.equal(supervisorLine({ status: 'rate-limited', usage }, now).calls, '12 de 12 llamadas en la última hora');
  for (const status of ['idle', 'pending', 'running', 'error', 'disabled']) assert.equal(supervisorLine({ status, usage }, now).calls, null, status);
});

test('supervisor: resumen de más de 24 h queda «Desactualizado» (stale)', () => {
  assert.equal(supervisorLine({ status: 'idle', summary: 'x', summaryAt: now - 25 * 3600000 }, now).stale, true);
  assert.equal(supervisorLine({ status: 'idle', summary: 'x', summaryAt: now - 23 * 3600000 }, now).stale, false);
  assert.equal(supervisorLine({ status: 'idle', summary: 'x' }, now).stale, false);
});

test('supervisor: con error muestra el texto saneado solo si es string', () => {
  assert.equal(supervisorLine({ status: 'error', error: 'falló\u0000 el\n\nmodelo  ' }, now).state, 'Con error: falló el modelo');
  assert.equal(supervisorLine({ status: 'error', error: { message: 'x' } }, now).state, 'Con error');
  assert.equal(supervisorLine({ status: 'idle', error: 'viejo' }, now).state, 'En espera');
});

const alert = (over = {}) => ({ kind: 'stalled', entityId: 'task_0123456789ab', title: 'Encargo parado', suggestedAction: null, at: new Date(now - 60000).toISOString(), ...over });

test('avisos: filas con tipo, estado, hora y «Abrir tarea» solo para task_', () => {
  const rows = alertRows('a', { alerts: [alert(), alert({ kind: 'unattended', entityId: 'sess-1', title: 'Sesión quieta', at: now - 120000 })] });
  assert.deepEqual(Object.keys(rows[0]).sort(), ['action', 'at', 'id', 'kind', 'reason', 'state', 'title', 'workspaceId']);
  assert.deepEqual([rows[0].workspaceId, rows[0].state, rows[0].title, rows[0].at], ['a', 'Estancado', 'Encargo parado', new Date(now - 60000).toISOString()]);
  assert.deepEqual(rows[0].action, { kind: 'open-card', label: 'Abrir tarea', target: 'task_0123456789ab' });
  assert.equal(rows[1].state, 'Sin atender');
  assert.equal(rows[1].action, null);
  assert.equal(rows[1].at, new Date(now - 120000).toISOString());
});

test('avisos: sin título usa «Encargo sin título» y el ID corto, nunca el crudo', () => {
  const [row] = alertRows('a', { alerts: [alert({ title: null, suggestedAction: 'unblock' })] });
  assert.equal(row.title, 'Encargo sin título');
  assert.match(row.reason, /^ID 01234567 · Sugerencia: desbloquear$/);
  assert.doesNotMatch(JSON.stringify([row.title, row.reason, row.state]), /task_/);
});

test('avisos: título a una línea y textos no confiables como texto plano', () => {
  const rows = alertRows('a', { alerts: [alert({ title: 'Uno\n\tdos   tres' }), alert({ entityId: 'task_x', title: { html: '<b>' } }), alert({ kind: 'otro' }), null, 3, 'texto'] });
  assert.equal(rows.length, 2);
  assert.equal(rows[0].title, 'Uno dos tres');
  assert.equal(rows[1].title, 'Encargo sin título');
  assert.deepEqual(alertRows('a', null), []);
  assert.deepEqual(alertRows('a', { alerts: 'x' }), []);
});

test('avisos: no duplica una entidad que ya está en asks o selfRepairing', () => {
  const p = proj({ tasks: [blocked('task_k1', 'git_dirty'), blocked('task_k2', 'pruebas suficientes no alcanzadas')] });
  const rows = alertRows('c', { alerts: [alert({ entityId: 'task_k1' }), alert({ entityId: 'task_k2' }), alert({ entityId: 'task_k3' }), alert({ entityId: 'task_k3' })] }, [...p.asks, ...p.selfRepairing]);
  assert.deepEqual(rows.map(r => r.action.target), ['task_k3']);
});

test('supervisor nunca devuelve coste', () => {
  const line = supervisorLine({ status: 'running', cost: 4, usage: { callsLastHour: 1, maxCallsPerHour: 2, cost: 9, costUsd: 1 } }, now);
  assert.doesNotMatch(JSON.stringify(line), /cost|coste|usd/i);
});

test('routeTarget: fila, seleccionado, más urgente, vacío', () => {
  const inbox = buildInbox({ workspaces: [A, B, C], perWorkspace: per, now });
  assert.equal(routeTarget(inbox, { selectedWorkspaceId: 'a', rowWorkspaceId: 'c' }).workspaceId, 'c');
  assert.equal(routeTarget(inbox, { selectedWorkspaceId: 'a' }).workspaceId, 'a');
  assert.equal(routeTarget(inbox, { selectedWorkspaceId: 'zz', rowWorkspaceId: 'yy' }).workspaceId, 'b');
  assert.equal(routeTarget({ projects: [] }, {}).workspaceId, null);
});

test('routeTarget: la sesión global se elige explícitamente y una fila sigue mandando', () => {
  const inbox = buildInbox({ workspaces: [A, B, C], perWorkspace: per, now });
  assert.deepEqual(routeTarget(inbox, { selectedWorkspaceId: GLOBAL_WORKSPACE }), { workspaceId: 'global', why: 'global' });
  assert.deepEqual(routeTarget({ projects: [] }, { selectedWorkspaceId: 'global' }), { workspaceId: 'global', why: 'global' });
  assert.equal(routeTarget(inbox, { selectedWorkspaceId: 'global', rowWorkspaceId: 'c' }).workspaceId, 'c');
  assert.equal(GLOBAL_LABEL, 'Phantom (global)');
});

test('entradas vacías o malformadas no lanzan', () => {
  assert.doesNotThrow(() => buildInbox());
  assert.doesNotThrow(() => buildInbox({ workspaces: [null, 3, {}, { id: 'z' }], perWorkspace: { z: { sessions: 'x', tasks: [null, 5], cards: {}, merges: 7, chats: null } }, now }));
  assert.deepEqual(buildInbox({}).projects, []);
  assert.doesNotThrow(() => supervisorLine(null));
  assert.doesNotThrow(() => supervisorLine({ status: 'idle', alerts: [null, 3], usage: 'x', summaryAt: 'nope' }));
  assert.doesNotThrow(() => routeTarget(null, null));
});

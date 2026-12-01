import test from 'node:test';
import assert from 'node:assert/strict';
import { GLOBAL_LABEL, GLOBAL_WORKSPACE, SELF_STALE_MS, buildInbox, routeTarget, supervisorLine } from './orchestrator-inbox.mjs';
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

test('supervisor: etiquetas de todos los estados', () => {
  const labels = { disabled: 'Desactivado', idle: 'En espera', pending: 'Esperando para resumir', running: 'Resumiendo', error: 'Con error', unavailable: 'No disponible', 'rate-limited': 'Límite por hora alcanzado' };
  for (const [status, label] of Object.entries(labels)) assert.equal(supervisorLine({ status }, now).state, label);
});

test('supervisor: resumen, summaryAt, llamadas y alertas', () => {
  const at = now - 5 * 60000;
  const line = supervisorLine({ status: 'idle', summary: 'Todo bien', summaryAt: new Date(at).toISOString(), usage: { callsLastHour: 3, maxCallsPerHour: 10 }, alerts: ['Aviso'] }, now);
  assert.equal(line.calls, '3 de 10 llamadas en la última hora');
  assert.equal(line.ago, 'hace 5 min');
  assert.deepEqual(line.summary, { text: 'Todo bien', at: new Date(at).toISOString() });
  assert.deepEqual(line.alerts, ['Aviso']);
  assert.equal(supervisorLine({ status: 'idle' }, now).calls, null);
  assert.equal(supervisorLine({ status: 'idle' }, now).summary, null);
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

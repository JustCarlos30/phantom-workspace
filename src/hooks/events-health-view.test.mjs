import test from 'node:test';
import assert from 'node:assert/strict';
import { eventsHealthView } from './events-health-view.mjs';

const W = 'w1', now = Date.parse('2026-01-01T12:00:00Z');
const sub = (id, extra = {}) => ({ id, role: 'terminal', workspaceId: W, queued: 0, inflight: 0, delivered: 0, retried: 0, escalated: 0, dropped: 0, throttled: false, lastDeliveredAt: null, oldestQueuedAt: null, ...extra });
const status = (subscribers, client = { state: 'streaming' }) => ({ delivery: { subscribers, totals: {} }, workspaces: [{ workspaceId: W, client, mapping: { unknown: 2 }, bus: { seq: 1 } }] });
const view = (subs, client, nodes = []) => eventsHealthView(status(subs, client), W, nodes, now);

test('null or empty status does not throw and gives a neutral lead', () => {
  for (const s of [null, undefined, {}]) {
    const v = eventsHealthView(s, W, undefined, now);
    assert.deepEqual(v.rows, []);
    if (!s) assert.deepEqual(v.lead, { tone: 'none', text: 'Sin datos de avisos.', why: '' });
  }
});

test('dropped and escalated are history, not alarms', () => {
  const v = view([sub('a', { dropped: 1, escalated: 1, delivered: 1 })]);
  assert.equal(v.lead.tone, 'ok');
  assert.equal(v.lead.why, '1 entregado · 1 descartado en total · 1 pasado al agente padre en total.');
  assert.equal(v.rows[0].tone, 'none');
  assert.equal(v.rows[0].label, '1 descartado en total');
  assert.equal(view([sub('a', { dropped: 2 })]).rows[0].label, '2 descartados en total');
});

test('lead warns for throttled agents with singular and plural', () => {
  const one = view([sub('a', { throttled: true, dropped: 3 }), sub('b')]);
  assert.equal(one.lead.tone, 'warn');
  assert.equal(one.lead.text, 'Un agente llegó al tope de avisos.');
  assert.match(one.lead.why, /se reanuda solo/);
  assert.equal(one.rows[0].label, 'Tope de avisos alcanzado');
  assert.equal(view([sub('a', { throttled: true }), sub('b', { throttled: true })]).lead.text, '2 agentes llegaron al tope de avisos.');
});

test('ok lead why composes queued and history', () => {
  const v = view([sub('a', { queued: 2, oldestQueuedAt: now - 1000, delivered: 3, dropped: 2, escalated: 4 })]);
  assert.equal(v.lead.tone, 'ok');
  assert.equal(v.lead.why, '3 entregados · 2 en espera · 2 descartados en total · 4 pasados al agente padre en total.');
  assert.equal(view([sub('a')]).lead.why, 'Todavía no se ha entregado ningún aviso.');
});

test('zero timestamps count as absent', () => {
  const v = view([sub('a', { lastDeliveredAt: 0, oldestQueuedAt: 0, queued: 1 })]);
  assert.equal(v.rows[0].lastDeliveredAt, null);
  assert.equal(v.rows[0].waitingMs, null);
});

test('a long wait warns, a short one does not', () => {
  const long = view([sub('a', { queued: 2, oldestQueuedAt: now - 8 * 60000 })]);
  assert.equal(long.lead.text, 'Hay avisos esperando a un agente.');
  assert.equal(long.rows[0].label, '2 en espera');
  assert.equal(long.rows[0].waitingMs, 8 * 60000);
  assert.equal(view([sub('a', { queued: 1, oldestQueuedAt: now - 1000 })]).lead.tone, 'ok');
});

test('non-streaming source warns with fallback explanation; streaming is ok', () => {
  const v = view([sub('a')], { state: 'unsupported' });
  assert.equal(v.lead.tone, 'warn');
  assert.match(v.lead.why, /consulta periódica/);
  assert.equal(view([sub('a')], { state: 'connecting' }).source.label, 'Conectando');
  assert.equal(view([sub('a')], null).source.tone, 'none');
  const ok = view([sub('a', { delivered: 3 })], { state: 'streaming', reconnects: 2 });
  assert.equal(ok.lead.tone, 'ok');
  assert.equal(ok.source.label, 'En vivo');
  assert.match(ok.source.detail, /2 reconexiones/);
  assert.match(ok.lead.why, /3 entregados/);
});

test('only subscribers of the workspace count and names resolve', () => {
  const v = view([sub('n1', { delivered: 2 }), sub('phantom:w1', { delivered: 1 }), sub('gone'), { ...sub('other', { delivered: 9 }), workspaceId: 'w2' }], undefined, [{ id: 'n1', title: 'Mi terminal' }]);
  assert.equal(v.rows.length, 3);
  assert.equal(v.counts.delivered, 3);
  const names = Object.fromEntries(v.rows.map(r => [r.id, r.name]));
  assert.deepEqual(names, { n1: 'Mi terminal', 'phantom:w1': 'Chat principal', gone: 'Sesión cerrada' });
  assert.equal(v.counts.unknown, 2);
});

test('rows put problems first, then newest delivery', () => {
  const v = view([
    sub('old', { lastDeliveredAt: '2026-01-01T08:00:00Z' }),
    sub('new', { lastDeliveredAt: '2026-01-01T11:00:00Z' }),
    sub('thr', { throttled: true }),
    sub('drop', { dropped: 1 }),
    sub('wait', { queued: 1, oldestQueuedAt: now - 60000 }),
  ]);
  assert.deepEqual(v.rows.map(r => r.id), ['thr', 'wait', 'new', 'old', 'drop']);
  assert.equal(v.rows[0].label, 'Tope de avisos alcanzado');
  assert.equal(v.rows[4].label, '1 descartado en total');
});

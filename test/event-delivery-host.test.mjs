import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { createHost } from '../host/server.mjs';
import { createNoticeLimit } from '../host/run-watch.mjs';

// Host real (socket, PTY /bin/sh, stores en dataDir temporal) con un proceso `phantom mcp` falso inyectado.
// El primer plano y lo escrito/enviado se simulan con deliveryOptions: no se lanza ningún CLI de agente.
const P = 'task_11111111-1111-4111-8111-111111111111';
// Hijas de P: los eventos de tareas hijas con dueño van a la audiencia owner; las raíz, a la del workspace.
const C = 'task_22222222-2222-4222-8222-222222222222';
const U = 'task_33333333-3333-4333-8333-333333333333';
const EXT = 'io.modelcontextprotocol/events';
const until = async (check, ms = 5000) => {
  const end = Date.now() + ms;
  for (;;) {
    const value = await check();
    if (value) return value;
    if (Date.now() > end) throw new Error('Condición no cumplida a tiempo');
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
};
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function fakeHarness({ extension = true } = {}) {
  const procs = [];
  const notice = (method, params) => ({ jsonrpc: '2.0', method, params });
  const frame = ({ id, taskId, parentTaskId, type, payload = {} }) => notice('notifications/events/event', {
    eventId: id, name: 'phantom.task.activity', timestamp: new Date().toISOString(), cursor: `cur-${id}`,
    data: { taskId, runId: 'run_1', parentTaskId, type, payload },
  });
  const spawn = (command, args) => {
    const proc = new EventEmitter();
    proc.launch = { command, args };
    proc.stdout = new PassThrough();
    proc.stderr = new PassThrough();
    proc.out = (message) => proc.stdout.write(`${JSON.stringify(message)}\n`);
    proc.stdin = Object.assign(new EventEmitter(), {
      write(text) {
        for (const line of String(text).split('\n').filter(Boolean)) {
          const m = JSON.parse(line);
          if (m.method === 'server/discover') proc.out({ jsonrpc: '2.0', id: m.id, result: { capabilities: { extensions: extension ? { [EXT]: {} } : {} } } });
          else if (m.method === 'events/stream') {
            proc.streaming = true;
            proc.out(notice('notifications/events/active', { cursor: 'cur-0', truncated: false, heartbeatMs: 60000 }));
          }
        }
        return true;
      },
    });
    proc.kill = () => { proc.streaming = false; return true; };
    procs.push(proc);
    return proc;
  };
  return { spawn, procs, push: (...events) => { for (const p of procs) if (p.streaming) for (const e of events) p.out(frame(e)); } };
}

async function fixture(t, { harness = fakeHarness(), escalateAfterMs = 400, health, events, watch, detail, autopilot } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'phantom-delivery-'));
  const dataDir = path.join(root, 'state');
  const foreground = new Set(), writes = [], chatSends = [], controls = [];
  if (autopilot !== undefined) { fs.mkdirSync(dataDir, { recursive: true }); fs.writeFileSync(path.join(dataDir, 'global-autopilot.json'), autopilot); }
  const start = (h) => createHost({
    dataDir,
    handleIntegration: async (method, payload) => {
      if (method === 'phantom.control') { controls.push(payload); return { handled: true, result: { ok: true } }; }
      if (method === 'phantom.events' && health) return { handled: true, result: health(payload.id) };
      const goal = method === 'phantom.detail' && detail ? detail(payload.id) : undefined;
      return goal ? { handled: true, result: { contract: { goal } } } : { handled: false };
    },
    supervisorOptions: { summarize: async () => ({ summary: 'Sin novedades', proposals: [] }) },
    activityOptions: { spawn: h.spawn, launch: async (w) => ({ command: 'fake-phantom', args: ['mcp'], root: w.canonicalPath }), client: { backoff: { baseMs: 5, maxMs: 20 } } },
    deliveryOptions: {
      foreground: (id) => (foreground.has(id) ? { command: 'claude', agent: 'claude', shell: false } : null),
      write: (id, data) => { writes.push({ id, data }); },
      sleep: (ms) => new Promise((resolve) => setTimeout(resolve, Math.min(ms, 5))),
      chatSend: (sub, message) => { chatSends.push({ id: sub.id, message }); },
      delivery: { windowMs: 20, retryMs: 40, escalateAfterMs },
      events,
      watch,
    },
  });
  let host = await start(harness);
  t.after(async () => { await host.close().catch(() => {}); fs.rmSync(root, { recursive: true, force: true }); });
  const workspace = await host.invoke('workspace.open', { path: root });
  const status = async () => (await host.invoke('workspace.events.status', { workspaceId: workspace.id })).workspaces[0];
  return {
    root, dataDir, workspace, status, harness, foreground, writes, chatSends, controls,
    get host() { return host; },
    streaming: () => until(async () => { const s = await status(); return s.client?.state === 'streaming' && s; }),
    restart: async (h) => { await host.close(); host = await start(h); return host; },
  };
}

const session = async (f) => {
  const { node, session: s } = await f.host.invoke('terminal.create', { workspaceId: f.workspace.id, shell: '/bin/sh' });
  return { node, sessionId: s.id };
};
const owned = (f, node, taskId) => f.host.emit({ type: 'tool.status', workspaceId: f.workspace.id, id: `ctl-${taskId}`, status: 'completed', result: { source: 'phantom', action: 'create', taskId, title: 'Tarea', origin: { nodeId: node.id } } });
const subscriber = (f, id) => f.host.eventDelivery.status().subscribers.find((s) => s.id === id);
const sentTo = (f, sessionId, needle) => f.writes.filter((w) => w.id === sessionId && w.data.includes(needle));
// El rol orquestador solo se crea con Incorporaciones activas sobre git; aquí se fija en el estado y se reconcilia.
async function orchestrator(f) {
  const o = await session(f);
  f.host.store.getWorkspace(f.workspace.id).nodes.find((n) => n.id === o.node.id).data.role = 'orchestrator';
  await f.host.invoke('workspace.update', { id: f.workspace.id, patch: { name: 'Proyecto' } });
  await until(() => subscriber(f, o.node.id)?.role === 'orchestrator');
  return o;
}

test('un bloqueo de una tarea con dueño llega como aviso a la terminal dueña con agente en primer plano', async (t) => {
  const f = await fixture(t);
  const { node, sessionId } = await session(f);
  assert.equal(subscriber(f, node.id).role, 'worker');
  assert.equal(subscriber(f, `phantom:${f.workspace.id}`).role, 'assistant');
  f.foreground.add(sessionId);
  await f.streaming();
  owned(f, node, P);
  f.harness.push({ id: 'e1', taskId: C, parentTaskId: P, type: 'task.blocked', payload: { reason: 'budget exhausted: maxTokens' } });
  const [sent] = await until(() => { const found = sentTo(f, sessionId, C); return found.length && found; });
  assert.ok(!sent.data.includes('\n') && !sent.data.endsWith('\r'), 'una sola línea sin \\r');
  await until(() => f.writes.some((w) => w.id === sessionId && w.data === '\r'));
  assert.match(sent.data, /Aviso automático de Phantom Workspace/);
  assert.match(sent.data, /blocked/);
});

test('una tarea raíz cancelada avisa a su terminal dueña', async (t) => {
  const f = await fixture(t);
  const { node, sessionId } = await session(f);
  f.foreground.add(sessionId);
  await f.streaming();
  owned(f, node, P);
  f.harness.push({ id: 'r0', taskId: P, parentTaskId: null, type: 'task.cancelled', payload: {} });
  const [sent] = await until(() => { const found = sentTo(f, sessionId, P); return found.length && found; });
  assert.match(sent.data, /Aviso automático de Phantom Workspace/);
});

test('una terminal no recibe el aviso de una tarea raíz de otra terminal del mismo workspace', async (t) => {
  const f = await fixture(t);
  const mine = await session(f);
  const other = await session(f);
  f.foreground.add(mine.sessionId);
  f.foreground.add(other.sessionId);
  await f.streaming();
  owned(f, other.node, U);
  owned(f, mine.node, P);
  f.harness.push({ id: 'r1', taskId: U, parentTaskId: null, type: 'task.cancelled', payload: {} });
  f.harness.push({ id: 'r2', taskId: P, parentTaskId: null, type: 'task.cancelled', payload: {} });
  await until(() => sentTo(f, mine.sessionId, P).length > 0);
  await until(() => sentTo(f, other.sessionId, U).length > 0);
  assert.equal(sentTo(f, mine.sessionId, U).length, 0, 'no recibe la tarea raíz ajena');
});

test('una tarea raíz bloqueada llega a su terminal dueña con la categoría del bloqueo', async (t) => {
  const f = await fixture(t);
  const { node, sessionId } = await session(f);
  f.foreground.add(sessionId);
  await f.streaming();
  owned(f, node, P);
  f.harness.push({ id: 'b1', taskId: P, parentTaskId: null, type: 'task.blocked', payload: { reason: 'budget exhausted: maxTokens' } });
  const [sent] = await until(() => { const found = sentTo(f, sessionId, P); return found.length && found; });
  assert.match(sent.data, /blocked/);
  assert.match(sent.data, /budget/i);
});

test('una hija que termina no avisa; una hija bloqueada sí y nombra a la card padre', async (t) => {
  const f = await fixture(t);
  const { node, sessionId } = await session(f);
  f.foreground.add(sessionId);
  await f.streaming();
  owned(f, node, P);
  f.harness.push({ id: 'h1', taskId: C, parentTaskId: P, type: 'task.completed', payload: {} });
  f.harness.push({ id: 'h2', taskId: U, parentTaskId: P, type: 'task.blocked', payload: { reason: 'budget exhausted: maxTokens' } });
  const [sent] = await until(() => { const found = sentTo(f, sessionId, U); return found.length && found; });
  assert.match(sent.data, new RegExp(`subtarea de la card ${P}`));
  assert.equal(sentTo(f, sessionId, C).length, 0, 'la hija terminada no avisa');
});

test('tras aprender el goal un evento posterior de la hija lo lleva como título', async (t) => {
  const detail = new Map();
  const f = await fixture(t, { detail: (id) => detail.get(id) });
  const { node, sessionId } = await session(f);
  f.foreground.add(sessionId);
  await f.streaming();
  owned(f, node, P);
  detail.set(U, 'Meta de la hija');
  f.harness.push({ id: 'g1', taskId: U, parentTaskId: P, type: 'task.started', payload: {} });
  await pause(150);
  f.harness.push({ id: 'g2', taskId: U, parentTaskId: P, type: 'task.blocked', payload: { reason: 'budget exhausted: maxTokens' } });
  const [sent] = await until(() => { const found = sentTo(f, sessionId, U); return found.length && found; });
  assert.match(sent.data, /«Meta de la hija»/);
  assert.doesNotMatch(sent.data, new RegExp(`${U} «${U}»`));
});

test('sin agente en primer plano escala directo al chat principal, sin pasar por el orquestador', async (t) => {
  const f = await fixture(t);
  const worker = await session(f);
  const orch = await orchestrator(f);
  await f.streaming();
  f.foreground.add(orch.sessionId);
  owned(f, worker.node, P);
  f.harness.push({ id: 'e1', taskId: C, parentTaskId: P, type: 'task.blocked', payload: { reason: 'budget exhausted: maxTokens' } });
  const main = await until(() => f.chatSends.find((c) => c.message.includes(C)));
  assert.equal(main.id, `phantom:${f.workspace.id}`);
  assert.match(main.message, /El dueño no pudo atenderlo/);
  assert.equal(sentTo(f, worker.sessionId, C).length, 0, 'el dueño nunca tuvo agente en primer plano');
  assert.equal(sentTo(f, orch.sessionId, C).length, 0);
});

test('la trabajadora tiene como padre la conversación principal aunque exista orquestador', async (t) => {
  const f = await fixture(t);
  const worker = await session(f);
  const orch = await orchestrator(f);
  await f.streaming();
  owned(f, worker.node, P);
  f.harness.push({ id: 'e3', taskId: U, parentTaskId: P, type: 'task.blocked', payload: { reason: 'budget exhausted: maxTokens' } });
  // El escalado del dueño sin agente solo puede salir por su parentId: debe ser el chat principal.
  const main = await until(() => f.chatSends.find((c) => c.message.includes(U)));
  assert.equal(main.id, `phantom:${f.workspace.id}`);
  assert.equal(subscriber(f, orch.node.id).role, 'orchestrator');
  assert.equal(sentTo(f, orch.sessionId, U).length, 0);
});

test('una transición de integración ready llega al orquestador', async (t) => {
  const f = await fixture(t);
  const worker = await session(f);
  const orch = await orchestrator(f);
  f.foreground.add(orch.sessionId);
  const item = { id: 'req-1', branch: 'feature/x', nodeId: worker.node.id };
  f.host.merges.transition(f.workspace.id, item, 'queued');
  f.host.merges.transition(f.workspace.id, item, 'ready');
  const [sent] = await until(() => { const found = sentTo(f, orch.sessionId, 'req-1'); return found.length && found; });
  assert.match(sent.data, /merge req-1/);
});

test('el aviso final legacy no se duplica con streaming activo y sí se entrega sin streaming', async (t) => {
  const finished = (f, node, runId, taskId) => f.host.emit({ type: 'tool.status', workspaceId: f.workspace.id, id: runId, status: 'completed', result: { source: 'phantom', action: 'run', id: runId, taskId, origin: { nodeId: node.id, via: 'terminal' }, status: 'completed', exitCode: 0 } });

  const live = await fixture(t);
  const a = await session(live);
  live.foreground.add(a.sessionId);
  await live.streaming();
  finished(live, a.node, 'run-live', P);
  await pause(300);
  assert.equal(sentTo(live, a.sessionId, 'terminó').length, 0, 'con streaming llega por el bus');

  const down = await fixture(t, { harness: fakeHarness({ extension: false }) });
  const b = await session(down);
  down.foreground.add(b.sessionId);
  await until(async () => (await down.status()).client?.state === 'unsupported');
  finished(down, b.node, 'run-down', P);
  const [sent] = await until(() => { const found = sentTo(down, b.sessionId, 'terminó'); return found.length && found; });
  assert.match(sent.data, new RegExp(P));
});

test('tras reiniciar el host un aviso pendiente se entrega una sola vez', async (t) => {
  const f = await fixture(t, { escalateAfterMs: 600000 });
  const { node } = await session(f);
  await f.streaming();
  owned(f, node, P);
  f.harness.push({ id: 'e1', taskId: C, parentTaskId: P, type: 'task.blocked', payload: { reason: 'budget exhausted: maxTokens' } });
  await until(() => subscriber(f, node.id)?.queued >= 1);
  assert.equal(f.writes.length, 0, 'sin agente en primer plano no se escribe');

  await f.restart(fakeHarness());
  const again = await f.host.invoke('terminal.create', { workspaceId: f.workspace.id, nodeId: node.id, shell: '/bin/sh' });
  assert.ok(subscriber(f, node.id).queued >= 1, 'el aviso pendiente sobrevivió al reinicio');
  f.foreground.add(again.session.id);
  await until(() => sentTo(f, again.session.id, C).length);
  await pause(300);
  assert.equal(sentTo(f, again.session.id, C).length, 1);
  assert.ok(subscriber(f, node.id).delivered >= 1);
});

async function chatMode(f, node) {
  f.host.store.getWorkspace(f.workspace.id).nodes.find((n) => n.id === node.id).data.chat = { provider: 'claude' };
  await f.host.invoke('workspace.update', { id: f.workspace.id, patch: { name: 'Proyecto' } });
}
const blocked = (f, id = 'e1') => f.harness.push({ id, taskId: C, parentTaskId: P, type: 'task.blocked', payload: { reason: 'budget exhausted: maxTokens' } });
const finishedRun = (f, nodeId, via, runId = 'run-x') => f.host.emit({ type: 'tool.status', workspaceId: f.workspace.id, id: runId, status: 'completed', result: { source: 'phantom', action: 'run', id: runId, taskId: P, origin: { nodeId, via }, status: 'completed', exitCode: 0 } });

test('terminal en modo chat sin agente en primer plano recibe el aviso por chat en ese nodo', async (t) => {
  const f = await fixture(t);
  const { node, sessionId } = await session(f);
  await chatMode(f, node);
  await f.streaming();
  owned(f, node, P);
  blocked(f);
  const sent = await until(() => f.chatSends.find((c) => c.message.includes(C)));
  assert.equal(sent.id, node.id);
  assert.equal(f.chatSends.filter((c) => c.message.includes(C)).length, 1);
  assert.equal(sentTo(f, sessionId, C).length, 0);
});

test('terminal en modo chat con agente en primer plano usa el PTY', async (t) => {
  const f = await fixture(t);
  const { node, sessionId } = await session(f);
  await chatMode(f, node);
  f.foreground.add(sessionId);
  await f.streaming();
  owned(f, node, P);
  blocked(f);
  await until(() => sentTo(f, sessionId, C).length);
  await pause(200);
  assert.equal(sentTo(f, sessionId, C).length, 1);
  assert.equal(f.chatSends.filter((c) => c.id === node.id).length, 0);
});

test('fin de tarea lanzada desde el chat principal produce un aviso al chat principal con streaming', async (t) => {
  const f = await fixture(t);
  const main = `phantom:${f.workspace.id}`;
  await f.streaming();
  f.host.emit({ type: 'tool.status', workspaceId: f.workspace.id, id: `ctl-${P}`, status: 'completed', result: { source: 'phantom', action: 'create', taskId: P, title: 'Tarea', origin: { nodeId: main, via: 'chat' } } });
  f.harness.push({ id: 'e1', taskId: P, type: 'task.completed', payload: {} });
  await until(() => f.chatSends.find((c) => c.id === main && c.message.includes(P)));
  await pause(300);
  assert.equal(f.chatSends.filter((c) => c.id === main && c.message.includes(P)).length, 1);
});

test('aviso de fin de tarea para un dueño ocupado queda en cola y se entrega una sola vez al quedar libre', async (t) => {
  const f = await fixture(t, { escalateAfterMs: 600000 });
  const { node, sessionId } = await session(f);
  await f.streaming();
  f.host.emit({ type: 'tool.status', workspaceId: f.workspace.id, id: `ctl-${P}`, status: 'running', result: { source: 'phantom', action: 'create', taskId: P, title: 'Tarea', origin: { nodeId: node.id } } });
  f.harness.push({ id: 'e1', taskId: P, type: 'task.completed', payload: {} });
  await until(() => subscriber(f, node.id)?.queued >= 1);
  assert.equal(f.writes.length + f.chatSends.length, 0);
  f.foreground.add(sessionId);
  await until(() => sentTo(f, sessionId, P).length);
  await pause(300);
  assert.equal(sentTo(f, sessionId, P).length, 1);
  assert.equal(subscriber(f, node.id).queued, 0);
});

test('sin streaming un fin de tarea produce un único aviso (legacy) y ninguno por el bus', async (t) => {
  const f = await fixture(t, { harness: fakeHarness({ extension: false }) });
  const { node, sessionId } = await session(f);
  f.foreground.add(sessionId);
  await until(async () => (await f.status()).client?.state === 'unsupported');
  finishedRun(f, node.id, 'terminal');
  await until(() => sentTo(f, sessionId, 'terminó').length);
  await pause(400);
  assert.equal(sentTo(f, sessionId, P).length, 1);
  assert.equal(subscriber(f, node.id).delivered, 0);
  assert.equal(subscriber(f, node.id).queued, 0);
});

test('workspace.events.status incluye delivery filtrado a los workspaces visibles', async (t) => {
  const f = await fixture(t);
  const a = await session(f);
  const root2 = fs.mkdtempSync(path.join(os.tmpdir(), 'phantom-delivery-b-'));
  t.after(() => fs.rmSync(root2, { recursive: true, force: true }));
  const wb = await f.host.invoke('workspace.open', { path: root2 });
  const b = await f.host.invoke('terminal.create', { workspaceId: wb.id, shell: '/bin/sh' });

  const own = await f.host.invoke('workspace.events.status', { workspaceId: f.workspace.id });
  const ids = own.delivery.subscribers.map((s) => s.id);
  assert.ok(ids.includes(a.node.id) && ids.includes(`phantom:${f.workspace.id}`));
  assert.ok(!ids.includes(b.node.id));
  assert.ok(own.delivery.subscribers.every((s) => s.workspaceId === f.workspace.id));
  assert.equal(typeof own.delivery.totals.delivered, 'number');

  const bySession = await f.host.invoke('workspace.events.status', { sessionId: a.sessionId });
  assert.ok(bySession.delivery.subscribers.every((s) => s.workspaceId === f.workspace.id));
  assert.ok(!JSON.stringify(bySession.delivery).includes(b.node.id));
});

test('un bloqueo ask_user de un proyecto y un conflicto de integración de otro acaban en global.feed', async (t) => {
  const f = await fixture(t);
  const root2 = fs.mkdtempSync(path.join(os.tmpdir(), 'phantom-delivery-g-'));
  t.after(() => fs.rmSync(root2, { recursive: true, force: true }));
  assert.equal(subscriber(f, 'phantom:global').role, 'global');
  await f.streaming();
  // Antes de abrir el segundo proyecto: el harness falso difunde a todos los flujos activos.
  f.harness.push({ id: 'g1', taskId: P, parentTaskId: null, type: 'task.blocked', payload: { reason: 'budget exhausted: maxTokens' } });
  await until(async () => (await f.host.invoke('global.feed', {})).items.length === 1);
  const wb = await f.host.invoke('workspace.open', { path: root2 });
  await pause(50);
  const item = { id: 'req-9', branch: 'feature/y' };
  f.host.merges.transition(wb.id, item, 'queued');
  f.host.merges.transition(wb.id, item, 'conflict', 'Conflicto en a.txt');
  const feed = await until(async () => { const r = await f.host.invoke('global.feed', {}); return r.items.length >= 2 && r; });
  const card = feed.items.find((i) => i.kind === 'card');
  const merge = feed.items.find((i) => i.kind === 'integration');
  assert.equal(card.workspaceId, f.workspace.id);
  assert.equal(card.entityId, P);
  assert.equal(card.status, 'blocked');
  assert.equal(card.blocker.autonomy, 'ask_user');
  assert.equal(merge.workspaceId, wb.id);
  assert.equal(merge.entityId, 'req-9');
  assert.equal(merge.status, 'conflict');
  assert.equal(typeof feed.updatedAt, 'string');
  assert.equal(f.writes.length, 0, 'el feed no usa PTY');

  f.host.merges.transition(wb.id, item, 'integrated');
  await until(async () => (await f.host.invoke('global.feed', {})).items.every((i) => i.kind !== 'integration'));
  assert.deepEqual(await f.host.invoke('global.feed.dismiss', { id: card.id }), { dismissed: true });
  assert.deepEqual((await f.host.invoke('global.feed', {})).items, []);
  assert.deepEqual(await f.host.invoke('global.feed.dismiss', { id: card.id }), { dismissed: false });
});

test('global.feed y global.feed.dismiss se rechazan para una sesión de agente', async (t) => {
  const f = await fixture(t);
  const { sessionId } = await session(f);
  await assert.rejects(f.host.invoke('global.feed', { sessionId }));
  await assert.rejects(f.host.invoke('global.feed', { principal: { sessionId } }));
  await assert.rejects(f.host.invoke('global.feed.dismiss', { sessionId, id: 'x' }));
  await assert.rejects(f.host.invoke('global.feed', { extra: 1 }));
  assert.deepEqual((await f.host.invoke('global.feed', {})).items, []);
});

// Piloto automático: el host intenta destrabar solo, con tope de 2 intentos por entidad.
const globalFeedOf = (f) => f.host.invoke('global.feed', {});
const openItem = (f, entityId, pred = () => true) => until(async () => (await globalFeedOf(f)).items.find((i) => i.entityId === entityId && pred(i)));
const rootBlocked = (f, id, reason = 'budget exhausted: maxTokens') => f.harness.push({ id, taskId: P, parentTaskId: null, type: 'task.blocked', payload: { reason } });
const rootRunning = (f, id) => f.harness.push({ id, taskId: P, parentTaskId: null, type: 'task.running', payload: {} });

test('piloto: un bloqueo ask_user se amplía y relanza sin aprobación y tras 2 intentos no se reintenta', async (t) => {
  const f = await fixture(t);
  await f.streaming();
  rootBlocked(f, 'a1');
  await until(() => f.controls.length >= 2);
  assert.deepEqual(f.controls.map((c) => [c.workspaceId, c.id, c.action]), [[f.workspace.id, P, 'amend'], [f.workspace.id, P, 'run']]);
  assert.match(f.controls[0].reason, /automática/);
  const first = await openItem(f, P, (i) => i.auto?.attempts === 1);
  assert.equal(first.auto.ok, true, 'una acción correcta no descarta el ítem');
  assert.equal(first.auto.exhausted, false);
  assert.equal(first.auto.max, 2);
  assert.equal(first.auto.action, 'amend_and_rerun');
  // La entidad avanza: el bus cierra el ítem. Si vuelve a bloquearse, segundo y último intento.
  rootRunning(f, 'r1');
  await until(async () => !(await globalFeedOf(f)).items.some((i) => i.entityId === P));
  rootBlocked(f, 'a2');
  await until(() => f.controls.length >= 4);
  const second = await openItem(f, P, (i) => i.auto?.attempts === 2);
  assert.equal(second.auto.exhausted, true);
  rootRunning(f, 'r2');
  await until(async () => !(await globalFeedOf(f)).items.some((i) => i.entityId === P));
  rootBlocked(f, 'a3');
  const third = await openItem(f, P, (i) => i.id !== second.id);
  await pause(300);
  assert.equal(f.controls.length, 4, 'agotado: no se reintenta');
  assert.equal(third.auto.attempts, 2);
  assert.equal(third.auto.exhausted, true);
  assert.ok(f.controls.every((c) => c.action !== 'cancel'));
});

test('piloto: un bloqueo human nunca se toca', async (t) => {
  const f = await fixture(t);
  await f.streaming();
  rootBlocked(f, 'h1', 'PHANTOM_GATE_REFUSED: ruta protegida');
  const item = await openItem(f, P);
  assert.equal(item.blocker.autonomy, 'human');
  await pause(300);
  assert.equal(f.controls.length, 0);
  assert.equal((await globalFeedOf(f)).items.find((i) => i.entityId === P).auto, undefined);
});

test('piloto: con el interruptor apagado no se ejecuta nada y al encenderlo sí', async (t) => {
  const f = await fixture(t, { autopilot: JSON.stringify({ enabled: false }) });
  assert.deepEqual((await globalFeedOf(f)).autopilot, { enabled: false, max: 2 });
  await f.streaming();
  rootBlocked(f, 'o1');
  await openItem(f, P);
  await pause(300);
  assert.equal(f.controls.length, 0);
  assert.deepEqual(await f.host.invoke('global.autopilot.set', { enabled: true }), { enabled: true });
  await until(() => f.controls.length >= 2);
  const file = path.join(f.dataDir, 'global-autopilot.json');
  assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), { enabled: true });
  assert.deepEqual(await f.host.invoke('global.autopilot.set', { enabled: false }), { enabled: false });
  assert.deepEqual((await globalFeedOf(f)).autopilot, { enabled: false, max: 2 });
});

test('piloto: un archivo de interruptor ilegible deja el piloto encendido', async (t) => {
  const f = await fixture(t, { autopilot: '{roto' });
  assert.deepEqual((await globalFeedOf(f)).autopilot, { enabled: true, max: 2 });
});

test('global.autopilot.set rechaza principales de agente y parámetros no exactos', async (t) => {
  const f = await fixture(t);
  const { sessionId } = await session(f);
  await assert.rejects(f.host.invoke('global.autopilot.set', { sessionId, enabled: false }), /Forbidden/);
  await assert.rejects(f.host.invoke('global.autopilot.set', { principal: { sessionId }, enabled: false }), /Forbidden/);
  await assert.rejects(f.host.invoke('global.autopilot.set', { enabled: false, extra: 1 }));
  await assert.rejects(f.host.invoke('global.autopilot.set', { enabled: 'no' }));
  await assert.rejects(f.host.invoke('global.autopilot.set', {}));
  assert.equal((await globalFeedOf(f)).autopilot.enabled, true);
  assert.equal(fs.existsSync(path.join(f.dataDir, 'global-autopilot.json')), false);
});

test('un terminado aparece en done de global.feed', async (t) => {
  const f = await fixture(t);
  const item = { id: 'req-5', branch: 'feature/z' };
  f.host.merges.transition(f.workspace.id, item, 'queued');
  f.host.merges.transition(f.workspace.id, item, 'integrated');
  const feed = await until(async () => { const r = await globalFeedOf(f); return r.done.length && r; });
  assert.deepEqual(feed.done.map((d) => [d.workspaceId, d.kind, d.entityId, d.status]), [[f.workspace.id, 'integration', 'req-5', 'integrated']]);
  assert.deepEqual(feed.items, []);
  assert.deepEqual(await f.host.invoke('global.feed.dismiss', { id: feed.done[0].id }), { dismissed: true });
  assert.deepEqual((await globalFeedOf(f)).done, []);
});

// run-watch + bus: la salud del run se inyecta con handleIntegration('phantom.events'); los intervalos, con deliveryOptions.events/watch.
const startRun = (f, node, taskId, runId = `run-${taskId}`) => f.host.emit({ type: 'tool.status', workspaceId: f.workspace.id, id: runId, status: 'running', result: { source: 'phantom', action: 'run', id: runId, taskId, origin: { nodeId: node.id, via: 'terminal' }, createdAt: new Date().toISOString() } });
const running = (f, taskId, id) => f.harness.push({ id, taskId, parentTaskId: null, type: 'task.running', payload: {} });
const stalledAlerts = async (f, sessionId, taskId) => (await f.host.invoke('workspace.events', { sessionId })).events.filter((e) => e.alert === 'stalled' && e.entityId === taskId);
const fast = { events: { stallMs: 150, tickMs: 20 }, watch: { intervalMs: 20 } };

test('con streaming activo un aviso looping de run-watch se entrega y uno repair no', async (t) => {
  const f = await fixture(t, { ...fast, watch: { intervalMs: 20, limit: createNoticeLimit({ gapMs: 0 }) }, health: () => ({ phase: 'running', stage: 'agent', activity: 'Grep repetido', looping: true, round: 1, lastEventAt: new Date().toISOString() }) });
  const { node, sessionId } = await session(f);
  f.foreground.add(sessionId);
  await f.streaming();
  startRun(f, node, P);
  await until(() => sentTo(f, sessionId, 'en bucle').length);
  await pause(300);
  assert.equal(sentTo(f, sessionId, 'en bucle').length, 1);
  assert.equal(sentTo(f, sessionId, 'reparación').length, 0, 'repair lo cubre el bus');
});

test('una tarea seguida por run-watch cuyo lastEventAt avanza no produce alerta stalled del bus', async (t) => {
  const f = await fixture(t, { ...fast, health: () => ({ phase: 'running', stage: 'agent', activity: 'trabajando', lastEventAt: new Date().toISOString() }) });
  const { node, sessionId } = await session(f);
  await f.streaming();
  owned(f, node, P);
  running(f, P, 'w1');
  startRun(f, node, P);
  await pause(600);
  assert.equal((await stalledAlerts(f, sessionId, P)).length, 0);
});

test('la alerta stalled del bus no llega a la cola si run-watch sigue la tarea y sí si no la sigue', async (t) => {
  const at = new Date(Date.now() - 600000).toISOString();
  const f = await fixture(t, { ...fast, health: () => ({ phase: 'running', stage: 'agent', activity: 'quieto', lastEventAt: at }) });
  const { node, sessionId } = await session(f);
  f.foreground.add(sessionId);
  await f.streaming();
  owned(f, node, P);
  owned(f, node, U);
  running(f, P, 'w1');
  running(f, U, 'w2');
  startRun(f, node, P);
  const stalled = (id) => sentTo(f, sessionId, id).filter((w) => w.data.includes('alerta stalled'));
  await until(() => stalled(U).length);
  await pause(300);
  assert.equal(stalled(P).length, 0);
});

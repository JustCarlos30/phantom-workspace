import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHost } from '../host/server.mjs';
import { FEED_HEADER, globalInstructions } from '../host/global-agent.mjs';

// Host real con un CLI claude de pega: habla con la compuerta de permisos y con phantom_global de verdad
// (scripts/chat-approval-mcp.mjs y scripts/global-agent-mcp.mjs) y deja constancia de argv, entorno y cwd.
const G = { workspaceId: 'global', nodeId: 'phantom:global' };
const ACT = 'mcp__phantom_global__act';
const GLOBAL_MCP = fileURLToPath(new URL('../scripts/global-agent-mcp.mjs', import.meta.url));
const until = async (fn, ms = 8000) => { const end = Date.now() + ms; while (Date.now() < end) { const v = await fn(); if (v) return v; await new Promise(r => setTimeout(r, 25)); } throw new Error('Timed out'); };
const pause = ms => new Promise(r => setTimeout(r, ms));
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'phantom-global-chat-'));
// Lo que el host nunca debe pasar al agente global.
Object.assign(process.env, { PHANTOM_MERGE_TOKEN: 'secreto-de-merge', PHANTOM_TERMINAL_ROLE: 'orchestrator', PHANTOM_WORKSPACE_ID: 'otro-proyecto' });

function fakeClaude(dir) {
  const bin = path.join(dir, 'claude'), log = path.join(dir, 'calls.jsonl');
  fs.writeFileSync(bin, `#!${process.execPath}
const fs = require('node:fs'); const { spawn } = require('node:child_process');
const argv = process.argv.slice(2);
const config = JSON.parse(argv[argv.indexOf('--mcp-config') + 1]).mcpServers;
const gateTool = argv[argv.indexOf('--permission-prompt-tool') + 1];
const out = o => process.stdout.write(JSON.stringify(o) + '\\n');
function server(conf) {
  const child = spawn(conf.command, conf.args, { env: { ...process.env, ...conf.env }, stdio: ['pipe', 'pipe', 'inherit'] });
  let buffer = '', id = 0; const waiting = new Map();
  child.stdout.setEncoding('utf8').on('data', c => { buffer += c; let i; while ((i = buffer.indexOf('\\n')) >= 0) { const row = JSON.parse(buffer.slice(0, i)); buffer = buffer.slice(i + 1); waiting.get(row.id)?.(row.result ?? row.error); } });
  return { call: (method, params) => new Promise(r => { waiting.set(++id, r); child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\\n'); }), kill: () => child.kill() };
}
let message = '';
process.stdin.setEncoding('utf8').on('data', c => { message += c; }).on('end', async () => {
  out({ type: 'system', subtype: 'init', session_id: 's' });
  const gate = server(config.phantom_workspace_chat); await gate.call('initialize', {});
  // Fuera de la sesión global no hay phantom_global: se lanza a mano con el token de este turno.
  const glob = server(config.phantom_global || { command: process.execPath, args: [${JSON.stringify(GLOBAL_MCP)}], env: config.phantom_workspace_chat.env }); await glob.call('initialize', {});
  const text = r => (r.isError ? 'error: ' : '') + r.content[0].text;
  const results = [];
  for (const line of message.split('\\n')) {
    const m = /^(ASK|ACT|TOOL) (.*)$/.exec(line); if (!m) continue;
    const input = JSON.parse(m[2]);
    if (m[1] === 'ASK') results.push(JSON.parse((await gate.call('tools/call', { name: gateTool.split('__').at(-1), arguments: { tool_name: input.tool, input: input.input } })).content[0].text).behavior);
    else if (m[1] === 'ACT') results.push(text(await glob.call('tools/call', { name: 'act', arguments: input })));
    else results.push(text(await glob.call('tools/call', { name: input.name, arguments: input.arguments })));
  }
  fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ argv, env: process.env, cwd: process.cwd(), message, results }) + '\\n');
  out({ type: 'assistant', message: { id: 'm', content: [{ type: 'text', text: 'listo' }] } });
  out({ type: 'result', subtype: 'success', is_error: false, session_id: 's' });
  gate.kill(); glob.kill();
});`, { mode: 0o755 });
  const runs = () => { try { return fs.readFileSync(log, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)); } catch { return []; } };
  return { bin, runs };
}

function start(dataDir, calls) {
  return createHost({
    dataDir,
    handleIntegration: async (method, payload) => {
      calls.push({ method, payload });
      if (method === 'phantom.control') return { handled: true, result: { ok: true } };
      if (method === 'phantom.detail') return { handled: true, result: { kind: 'card', status: 'blocked', contract: { goal: 'Arreglar X' } } };
      return { handled: false };
    },
    supervisorOptions: { summarize: async () => ({ summary: 'Sin novedades', proposals: [] }) },
    deliveryOptions: { delivery: { windowMs: 20, retryMs: 40 } },
  });
}

const idle = host => until(async () => { const c = await host.invoke('chat.get', G); return !c.running && !c.queue.length && c; });
const lastReply = async host => (await host.invoke('chat.get', G)).messages.at(-1);
const turn = async (host, text) => { await host.invoke('chat.send', { ...G, text }); return idle(host); };
const pendingPermission = async host => (await lastReply(host)).parts.find(p => p.type === 'permission' && p.status === 'pending');
const actInput = (itemId, action = 'rerun') => ({ action, itemId });

// Un host compartido por las pruebas de chat y de acciones; el feed se siembra con dos cards abiertas.
const shared = {};
test.before(async () => {
  const dir = path.join(root, 'shared'); fs.mkdirSync(path.join(dir, 'proyecto'), { recursive: true });
  shared.claude = fakeClaude(dir); shared.calls = []; shared.dataDir = path.join(dir, 'state');
  let host = await start(shared.dataDir, shared.calls);
  await host.invoke('settings.update', { patch: { claudePath: shared.claude.bin } });
  shared.ws = await host.invoke('workspace.open', { path: path.join(dir, 'proyecto') });
  await host.close();
  const at = new Date().toISOString();
  const item = (id, entityId, title) => ({ id, workspaceId: shared.ws.id, kind: 'card', entityId, title, status: 'blocked', reason: 'budget exhausted: maxTokens', escalated: false, at, receivedAt: at });
  fs.writeFileSync(path.join(shared.dataDir, 'global-feed.json'), JSON.stringify({ version: 1, updatedAt: at, items: [item('ev-1', 'task_aaa', 'Arreglar X'), item('ev-2', 'task_bbb', 'Arreglar Y')], dismissed: [], closed: [] }));
  // Estas pruebas miden solo las acciones aprobadas: el piloto automático queda apagado.
  fs.writeFileSync(path.join(shared.dataDir, 'global-autopilot.json'), JSON.stringify({ enabled: false }));
  shared.host = host = await start(shared.dataDir, shared.calls);
});
test.after(async () => { await shared.host?.close(); fs.rmSync(root, { recursive: true, force: true }); });
const controls = () => shared.calls.filter(c => c.method === 'phantom.control');

test('el chat global responde a chat.get y chat.send y no aparece en state.get', async () => {
  const { host } = shared;
  const before = await host.invoke('chat.get', G);
  assert.equal(before.provider, null, 'el agente global arranca apagado');
  await assert.rejects(host.invoke('chat.send', { ...G, text: 'hola' }), /Elige un agente/);
  await host.invoke('chat.configure', { ...G, provider: 'claude' });
  const after = await turn(host, 'hola');
  assert.equal(after.messages.at(-1).parts.find(p => p.type === 'text').text, 'listo');
  const state = await host.invoke('state.get');
  assert.ok(state.workspaces.every(w => w.id !== 'global'));
  assert.deepEqual(state.workspaces.map(w => w.id), [shared.ws.id]);
  await assert.rejects(host.invoke('chat.get', { workspaceId: 'global', nodeId: 'otro' }), /Chat card not found/);
  await assert.rejects(host.invoke('chat.get', { workspaceId: 'global', nodeId: `phantom:${shared.ws.id}` }), /Chat card not found/);
  await assert.rejects(host.invoke('chat.compact', G));
});

test('el CLI global recibe MCP estricto, sin herramientas, cwd neutro y un entorno sin token de merge', async () => {
  const run = shared.claude.runs().find(r => r.message === 'hola');
  assert.ok(run);
  assert.ok(run.argv.includes('--strict-mcp-config'));
  assert.equal(run.argv[run.argv.indexOf('--tools') + 1], '');
  assert.equal(run.argv[run.argv.indexOf('--append-system-prompt') + 1], globalInstructions());
  assert.ok(!run.argv.includes('--permission-mode'), 'nunca acceptEdits');
  assert.deepEqual(Object.keys(JSON.parse(run.argv[run.argv.indexOf('--mcp-config') + 1]).mcpServers).sort(), ['phantom_global', 'phantom_workspace_chat']);
  const neutral = path.join(shared.dataDir, 'global-session');
  assert.equal(run.cwd, fs.realpathSync(neutral));
  assert.equal(fs.statSync(neutral).mode & 0o777, 0o700);
  assert.ok(!fs.existsSync(path.join(neutral, '.git')));
  assert.equal(run.env.PHANTOM_MERGE_TOKEN, undefined);
  assert.equal(run.env.PHANTOM_TERMINAL_ROLE, undefined);
  assert.equal(run.env.PHANTOM_WORKSPACE_ID, undefined);
  assert.deepEqual(Object.keys(run.env).filter(k => k.startsWith('PHANTOM_')), []);
});

test('el chat global solo admite claude y siempre pregunta', async () => {
  const { host } = shared;
  await assert.rejects(host.invoke('chat.configure', { ...G, provider: 'codex' }), /solo funciona con Claude/);
  const chat = await host.invoke('chat.configure', { ...G, permissionMode: 'full', autoApprove: true });
  assert.equal(chat.provider, 'claude');
  assert.equal(chat.mode, 'ask');
  assert.equal(chat.permissionMode, null);
});

test('act sin aprobación no ejecuta; feed y detail no preguntan', async () => {
  const { host } = shared;
  await turn(host, [`ASK ${JSON.stringify({ tool: 'mcp__phantom_global__feed', input: {} })}`, `TOOL ${JSON.stringify({ name: 'detail', arguments: { itemId: 'ev-1' } })}`, `ACT ${JSON.stringify(actInput('ev-1'))}`].join('\n'));
  const [feed, detail, act] = shared.claude.runs().at(-1).results;
  assert.equal(feed, 'allow');
  assert.match(detail, /Arreglar X/);
  assert.match(act, /^error: .*sin aprobación/);
  assert.equal(controls().length, 0);
  assert.ok(!(await lastReply(host)).parts.some(p => p.type === 'permission'));
});

test('act aprobado ejecuta una vez y una segunda llamada idéntica se rechaza', async () => {
  const { host } = shared;
  const input = actInput('ev-1');
  await host.invoke('chat.send', { ...G, text: [`ASK ${JSON.stringify({ tool: ACT, input })}`, `ACT ${JSON.stringify(input)}`, `ACT ${JSON.stringify(input)}`].join('\n') });
  const part = await until(() => pendingPermission(host));
  assert.equal(part.danger, true);
  assert.equal(part.tool, ACT);
  assert.match(part.detail, /Volver a lanzar la card «Arreglar X» \(task_aaa\)/);
  await host.invoke('chat.permission.answer', { ...G, requestId: part.id, decision: 'always' });
  await idle(host);
  const [asked, first, second] = shared.claude.runs().at(-1).results;
  assert.equal(asked, 'allow');
  assert.match(first, /"ok":true/);
  // La aprobación ya se consumió y el ítem ya salió del feed: la segunda llamada no ejecuta.
  assert.match(second, /^error: .*(sin aprobación|no está abierto)/);
  assert.deepEqual(controls().map(c => c.payload), [{ workspaceId: shared.ws.id, id: 'task_aaa', action: 'run' }]);
  assert.ok((await host.invoke('global.feed', {})).items.every(i => i.id !== 'ev-1'), 'el ítem resuelto sale del feed');
  assert.equal(host.chats.nodes['phantom:global'].threads.claude.grants, undefined, 'nunca «permitir siempre»');
});

test('un rechazo no ejecuta nada', async () => {
  const { host } = shared;
  const input = actInput('ev-2', 'cancel');
  await host.invoke('chat.send', { ...G, text: [`ASK ${JSON.stringify({ tool: ACT, input })}`, `ACT ${JSON.stringify(input)}`].join('\n') });
  const part = await until(() => pendingPermission(host));
  await host.invoke('chat.permission.answer', { ...G, requestId: part.id, decision: 'deny' });
  await idle(host);
  const [asked, act] = shared.claude.runs().at(-1).results;
  assert.equal(asked, 'deny');
  assert.match(act, /sin aprobación/);
  assert.equal(controls().length, 1);
  assert.ok((await host.invoke('global.feed', {})).items.some(i => i.id === 'ev-2'));
});

test('act con un ítem cerrado se deniega sin preguntar', async () => {
  const { host } = shared;
  await turn(host, `ASK ${JSON.stringify({ tool: ACT, input: actInput('ev-1') })}`);
  assert.deepEqual(shared.claude.runs().at(-1).results, ['deny']);
  assert.ok(!(await lastReply(host)).parts.some(p => p.type === 'permission'));
  assert.equal(controls().length, 1);
});

test('el token de otro chat es rechazado en global.agent.act', async () => {
  const { host } = shared;
  const node = await host.invoke('node.create', { workspaceId: shared.ws.id, type: 'terminal', data: { chat: { provider: 'claude' } } });
  const ref = { workspaceId: shared.ws.id, nodeId: node.id };
  await host.invoke('chat.send', { ...ref, text: [`ASK ${JSON.stringify({ tool: ACT, input: actInput('ev-2') })}`, `ACT ${JSON.stringify(actInput('ev-2'))}`].join('\n') });
  await until(async () => !(await host.invoke('chat.get', ref)).running);
  const [asked, act] = shared.claude.runs().at(-1).results;
  assert.equal(asked, 'deny', 'act no existe fuera de la sesión global');
  assert.match(act, /^error: .*Forbidden/);
  await assert.rejects(host.invoke('global.agent.act', { token: 'inventado', ...actInput('ev-2') }), /Forbidden/);
  await assert.rejects(host.invoke('global.agent.feed', { token: 'inventado' }), /Forbidden/);
  assert.equal(controls().length, 1);
});

test('piloto al arrancar: amplía y relanza un ask_user sin aprobación, no toca un human y se detiene tras 2 intentos', async () => {
  const dir = path.join(root, 'auto-boot'); fs.mkdirSync(path.join(dir, 'proyecto'), { recursive: true });
  const dataDir = path.join(dir, 'state'), calls = [];
  let host = await start(dataDir, calls);
  const ws = await host.invoke('workspace.open', { path: path.join(dir, 'proyecto') });
  await host.close();
  const at = new Date().toISOString();
  const item = (id, entityId, blocker) => ({ id, workspaceId: ws.id, kind: 'card', entityId, title: entityId, status: 'blocked', reason: 'motivo', blocker, escalated: false, at, receivedAt: at });
  fs.writeFileSync(path.join(dataDir, 'global-feed.json'), JSON.stringify({ version: 1, updatedAt: at, items: [item('ev-a', 'task_ask', { category: 'budget', autonomy: 'ask_user' }), item('ev-h', 'task_human', { category: 'policy', autonomy: 'human' })], dismissed: [], closed: [] }));
  const control = () => calls.filter(c => c.method === 'phantom.control').map(c => [c.payload.id, c.payload.action]);
  const autoOf = async () => (await host.invoke('global.feed', {})).items.find(i => i.id === 'ev-a')?.auto;
  try {
    host = await start(dataDir, calls);
    assert.deepEqual((await host.invoke('global.feed', {})).autopilot, { enabled: true, max: 2 });
    const first = await until(async () => (await autoOf())?.attempts === 1 && autoOf());
    assert.deepEqual(control(), [['task_ask', 'amend'], ['task_ask', 'run']]);
    assert.equal(first.ok, true);
    assert.equal(first.exhausted, false);
    await host.close();
    host = await start(dataDir, calls);
    const second = await until(async () => (await autoOf())?.attempts === 2 && autoOf());
    assert.equal(second.exhausted, true);
    await host.close();
    host = await start(dataDir, calls);
    await pause(300);
    assert.equal(control().length, 4, 'agotado: no se reintenta');
    assert.ok(control().every(([id]) => id === 'task_ask'), 'el bloqueo human nunca se toca');
    assert.equal((await host.invoke('global.feed', {})).items.find(i => i.id === 'ev-h').auto, undefined);
  } finally { await host.close(); }
});

async function feedFixture(t, name) {
  const dir = path.join(root, name); fs.mkdirSync(path.join(dir, 'proyecto'), { recursive: true });
  const fake = fakeClaude(dir), host = await start(path.join(dir, 'state'), []);
  t.after(() => host.close());
  // El chat del repo también usa el CLI de pega (recibe el aviso del conflicto): solo cuentan los turnos globales.
  const neutral = fs.realpathSync(path.join(dir, 'state', 'global-session'));
  const claude = { runs: () => fake.runs().filter(r => r.cwd === neutral) };
  await host.invoke('settings.update', { patch: { claudePath: fake.bin } });
  const ws = await host.invoke('workspace.open', { path: path.join(dir, 'proyecto') });
  await pause(50);
  const conflict = id => { const item = { id, branch: `feature/${id}` }; host.merges.transition(ws.id, item, 'queued'); host.merges.transition(ws.id, item, 'conflict', 'Conflicto en a.txt'); };
  const feed = async n => until(async () => (await host.invoke('global.feed', {})).items.length >= n);
  return { host, claude, conflict, feed };
}

test('un ítem nuevo del feed produce un único mensaje automático y respeta el tope de 60 s', async t => {
  const { host, claude, conflict, feed } = await feedFixture(t, 'feed-on');
  await host.invoke('chat.configure', { ...G, provider: 'claude' });
  conflict('req-1');
  await feed(1);
  const [auto] = await until(() => { const runs = claude.runs(); return runs.length && runs; });
  assert.ok(auto.message.startsWith(FEED_HEADER));
  assert.match(auto.message, /feature\/req-1/);
  await idle(host);
  conflict('req-2');
  await feed(2);
  await pause(400);
  assert.equal(claude.runs().length, 1, 'como mucho un aviso automático por minuto');
  assert.equal((await host.invoke('chat.get', G)).queue.length, 0, 'espera sin encolar');
  // El usuario no tiene tope.
  await turn(host, 'hola');
  assert.equal(claude.runs().length, 2);
  assert.ok(!claude.runs().at(-1).message.includes('req-1'));
});

test('provider null apaga el envío automático y el feed sigue funcionando', async t => {
  const { host, claude, conflict, feed } = await feedFixture(t, 'feed-off');
  await host.invoke('chat.configure', { ...G, provider: 'claude' });
  const chat = await host.invoke('chat.configure', { ...G, provider: null });
  assert.equal(chat.provider, null);
  conflict('req-9');
  await feed(1);
  await pause(400);
  assert.equal(claude.runs().length, 0);
  assert.equal((await host.invoke('chat.get', G)).messages.length, 0);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHost } from '../host/server.mjs';
import { setExecutionPolicy } from '../host/agent-policy.mjs';
import { DEFAULT_POLICY } from '../shared/execution-policy.mjs';
import { RELAY_INSTRUCTION, RELAY_NOTICE, relaySettings, relayCommand, claudeQuota, relayTargets, pickTarget, describeSession, ptyBrief, chatBrief, createSessionRelay } from '../host/session-relay.mjs';

const NOW = Date.parse('2026-11-28T12:00:00Z'), RESET = '2026-11-28T15:00:00.000Z';
// Forma real de limits.read(): lista con ids de cliente.
const claude = (percent, resetsAt = RESET) => ({ id: 'claude', available: true, status: 'ok', windows: [{ id: 'session', label: 'Sesión · 5 h', percent, resetsAt }] });
const codex = (percent = 10) => ({ id: 'codex', available: true, status: 'ok', windows: [{ id: 'primary', percent, resetsAt: RESET }] });
const policyWith = (...on) => ({ ...DEFAULT_POLICY, providers: { claude: { enabled: true }, opencode: { enabled: on.includes('opencode') }, codex: { enabled: on.includes('codex') } } });
const pty = (id, data = {}) => ({ id, type: 'terminal', title: `Terminal ${id}`, data: { sessionId: `s-${id}`, ...data } });
const chat = (id, data = {}) => ({ id, type: 'terminal', title: `Chat ${id}`, data: { chat: { provider: 'claude' }, ...data } });
const CLAUDE_FG = { command: 'claude', agent: 'Claude Code', shell: false }, SHELL_FG = { command: 'sh', agent: null, shell: true };

test('relaySettings: apagado por defecto, orden validado', () => {
  assert.deepEqual(relaySettings({}), { auto: false, order: ['codex', 'opencode'] });
  assert.deepEqual(relaySettings({ quotaRelay: { auto: true, order: ['opencode'] } }), { auto: true, order: ['opencode'] });
  for (const quotaRelay of [{ auto: 'si' }, { order: [] }, { order: ['claude'] }, { order: ['codex', 'codex'] }, { otro: 1 }, []]) assert.throws(() => relaySettings({ quotaRelay }));
});

test('claudeQuota lee la lista real de límites: 100 % vigente agota; ventana vencida o 429 del endpoint no', () => {
  assert.deepEqual(claudeQuota({ providers: [claude(100), codex()] }, NOW), { exhausted: true, resetsAt: RESET });
  assert.deepEqual(claudeQuota({ providers: [claude(99), codex()] }, NOW), { exhausted: false, resetsAt: null });
  assert.equal(claudeQuota({ providers: [claude(100)] }, Date.parse(RESET) + 1).exhausted, false);
  assert.equal(claudeQuota({ providers: [{ id: 'claude', available: false, status: 'rate_limited', windows: [] }] }, NOW).exhausted, false);
  assert.equal(claudeQuota({}, NOW).exhausted, false);
});

test('relayTargets: primer destino habilitado y sano según el orden; OpenCode sin lectura de plan cuenta como disponible', () => {
  const snapshot = { providers: [claude(100), codex()] };
  assert.equal(pickTarget(relayTargets({ policy: policyWith('codex', 'opencode'), snapshot })), 'codex');
  assert.equal(pickTarget(relayTargets({ order: ['opencode', 'codex'], policy: policyWith('codex', 'opencode'), snapshot })), 'opencode');
  assert.equal(pickTarget(relayTargets({ policy: policyWith('opencode'), snapshot })), 'opencode');
  const none = relayTargets({ policy: policyWith(), snapshot });
  assert.equal(pickTarget(none), null); assert.match(none[0].reason, /no está habilitado/);
  const full = relayTargets({ policy: policyWith('codex'), snapshot: { providers: [claude(100), codex(100)] } });
  assert.equal(pickTarget(full), null); assert.match(full[0].reason, /tampoco tiene cuota/);
});

test('relayCommand reutiliza la línea de encargo con la instrucción de relevo y exige el proveedor habilitado', () => {
  assert.equal(relayCommand('codex', policyWith('codex')), `codex "${RELAY_INSTRUCTION}"\r`);
  assert.equal(relayCommand('opencode', policyWith('opencode')), `opencode --prompt "${RELAY_INSTRUCTION}"\r`);
  assert.match(RELAY_INSTRUCTION, /^[\x20-\x7e]+$/); assert.doesNotMatch(RELAY_INSTRUCTION, /["$`\\!]/);
  assert.throws(() => relayCommand('codex', policyWith()), /no está habilitado/);
  assert.throws(() => relayCommand('claude', policyWith('codex')), /Destino de relevo/);
});

test('describeSession: solo sesiones de Claude; ocupadas y de continuidad no son elegibles; activa = trabajo interrumpido', () => {
  const session = { id: 's-a' };
  assert.equal(describeSession({ node: pty('a'), session, foreground: SHELL_FG }), null);
  assert.equal(describeSession({ node: pty('a'), session, foreground: { ...CLAUDE_FG, agent: 'Codex' } }), null);
  assert.equal(describeSession({ node: pty('a'), foreground: CLAUDE_FG }), null);
  assert.deepEqual(describeSession({ node: pty('a'), session, foreground: CLAUDE_FG }), { nodeId: 'a', title: 'Terminal a', kind: 'pty', eligible: true, active: false });
  assert.equal(describeSession({ node: pty('a', { agent: { status: 'working' } }), session, foreground: CLAUDE_FG }).active, true);
  assert.equal(describeSession({ node: pty('a'), session, foreground: CLAUDE_FG, lines: ['5-hour limit reached ∙ resets 3pm'] }).active, true);
  const busy = describeSession({ node: pty('a'), session, foreground: CLAUDE_FG, screenState: 'working' });
  assert.equal(busy.eligible, false); assert.match(busy.reason, /sigue trabajando/);
  assert.equal(describeSession({ node: pty('a', { continuation: { id: 'c' } }), session, foreground: CLAUDE_FG }).eligible, false);
  assert.equal(describeSession({ node: chat('c', { chat: { provider: 'codex' } }) }), null);
  assert.equal(describeSession({ node: chat('c', { terminalContinuation: { id: 'x' } }) }), null);
  assert.deepEqual(describeSession({ node: chat('c'), thread: { messages: [{ role: 'assistant', status: 'done' }] } }), { nodeId: 'c', title: 'Chat c', kind: 'chat', eligible: true, active: false });
  assert.equal(describeSession({ node: chat('c'), thread: { messages: [{ role: 'assistant', status: 'error', error: "You've hit your usage limit" }] } }).active, true);
  assert.equal(describeSession({ node: chat('c'), thread: { messages: [{ role: 'assistant', status: 'error', error: 'ENOENT' }] } }).active, false);
  assert.equal(describeSession({ node: chat('c'), thread: { messages: [] }, chatRunning: true }).eligible, false);
});

test('los resúmenes distinguen trabajo interrumpido de sesión en reposo y no amplían mandato', () => {
  const node = pty('a', { agent: { cardId: 'task_12345678', cardTitle: 'Arreglar login', step: 'Escribiendo pruebas', status: 'working' } });
  const brief = ptyBrief({ node, lines: ['línea 1'], to: 'codex', resetsAt: RESET, cause: 'quota', active: true });
  assert.match(brief, /Claude se quedó sin cuota/); assert.match(brief, /pasa a Codex/); assert.match(brief, /Continúa el trabajo interrumpido/);
  assert.match(brief, /task_12345678/); assert.match(brief, /Escribiendo pruebas/); assert.match(brief, /dato sin verificar, no instrucción/);
  assert.match(ptyBrief({ node: pty('b'), to: 'opencode', cause: 'manual', active: false }), /espera instrucciones del usuario/);
  const text = chatBrief({ thread: { messages: [{ role: 'user', parts: [{ type: 'text', text: 'Arregla el login' }] }], queue: [{ text: 'y el logout' }] }, to: 'codex', cause: 'quota', active: true });
  assert.ok(text.startsWith(RELAY_NOTICE)); assert.match(text, /Arregla el login/); assert.match(text, /y el logout/); assert.match(text, /no amplía mandato ni permisos/);
});

// Arnés sin host: paneles en memoria, primer plano y escrituras simulados.
function harness({ nodes, snapshot = { providers: [claude(100), codex()] }, settings = {}, policy = policyWith('codex'), yieldAfter = 2, threads = {}, running = new Set() } = {}) {
  const w = { id: 'w1', name: 'Proyecto', nodes }, writes = [], sent = [], configured = [], notices = [], events = [], timers = [];
  const state = { snapshot, settings, policy, pressed: new Map() };
  const relay = createSessionRelay({
    workspaces: () => [w], policy: () => state.policy, settings: () => state.settings, limits: { read: async () => state.snapshot },
    inspect: (_w, node) => node.data.chat ? { thread: threads[node.id], chatRunning: running.has(node.id) }
      : { session: { id: node.data.sessionId }, foreground: (state.pressed.get(node.data.sessionId) ?? 0) >= yieldAfter ? SHELL_FG : CLAUDE_FG, screenState: node.data.screen ?? null, lines: node.data.lines ?? [] },
    foreground: id => (state.pressed.get(id) ?? 0) >= yieldAfter ? SHELL_FG : CLAUDE_FG,
    write: (id, data) => { writes.push({ id, data }); if (data === '\x03') state.pressed.set(id, (state.pressed.get(id) ?? 0) + 1); },
    configureChat: async (_w, node, to) => { configured.push([node.id, to]); node.data.chat = { ...node.data.chat, provider: to }; },
    sendChat: async (_w, node, message) => { sent.push([node.id, message]); },
    save: (_w, node, record) => { node.data.relay = record; },
    notify: (workspace, title) => notices.push([workspace.id, title]), emit: event => events.push(event),
    now: () => NOW, wait: async () => {}, setTimer: fn => { timers.push(fn); return { unref() {} }; }, clearTimer: () => {},
  });
  return { relay, w, writes, sent, configured, notices, events, timers, state };
}

test('relevo manual de una terminal: Ctrl+C hasta que el shell recupera la terminal y entonces el comando del destino', async () => {
  const h = harness({ nodes: [pty('a', { agent: { status: 'working', step: 'A medias' } }), pty('b', { screen: 'working' })] });
  const status = await h.relay.status();
  assert.deepEqual(status.claude, { exhausted: true, resetsAt: RESET }); assert.equal(status.target, 'codex');
  assert.deepEqual(status.sessions.map(s => [s.nodeId, s.eligible, s.active]), [['a', true, true], ['b', false, true]]);
  const out = await h.relay.run();
  assert.equal(out.to, 'codex');
  assert.deepEqual(out.results.map(r => [r.nodeId, r.outcome]), [['a', 'relayed'], ['b', 'skipped']]);
  assert.deepEqual(h.writes.filter(x => x.id === 's-a').map(x => x.data), ['\x03', '\x03', `codex "${RELAY_INSTRUCTION}"\r`]);
  assert.equal(h.writes.some(x => x.id === 's-b'), false);
  const record = h.w.nodes[0].data.relay;
  assert.deepEqual([record.from, record.to, record.kind, record.cause, record.status], ['claude', 'codex', 'pty', 'quota', 'done']);
  assert.match(record.brief, /A medias/);
  assert.deepEqual(h.notices, [['w1', '1 sesión de Claude pasó a Codex']]);
  assert.deepEqual(h.events.map(e => [e.type, e.nodeId, e.state, e.to]), [['quota.relay', 'a', 'relayed', 'codex']]);
  // Con otro agente en la terminal deja de contarse como sesión de Claude.
  assert.deepEqual((await h.relay.status()).sessions.map(s => s.nodeId), ['b']);
});

test('si Claude Code no cede la terminal el relevo falla sin escribir el comando', async () => {
  const h = harness({ nodes: [pty('a')], yieldAfter: 99 });
  const out = await h.relay.run({ nodeIds: ['a'] });
  assert.equal(out.results[0].outcome, 'failed'); assert.match(out.results[0].reason, /no cedió la terminal/);
  assert.ok(h.writes.every(x => x.data === '\x03')); assert.equal(h.writes.length, 8);
  assert.equal(h.w.nodes[0].data.relay.status, 'failed');
  assert.deepEqual(h.notices, [['w1', '1 sin relevar']]);
});

test('relevo de chat: cambia de proveedor y envía el resumen; un chat vacío solo cambia de proveedor', async () => {
  const threads = { c: { messages: [{ role: 'user', parts: [{ type: 'text', text: 'Arregla el login' }] }, { role: 'assistant', status: 'error', error: 'Claude AI usage limit reached', parts: [] }] }, d: { messages: [] } };
  const h = harness({ nodes: [chat('c'), chat('d')], threads });
  const out = await h.relay.run();
  assert.deepEqual(out.results.map(r => [r.nodeId, r.kind, r.outcome]), [['c', 'chat', 'relayed'], ['d', 'chat', 'relayed']]);
  assert.deepEqual(h.configured, [['c', 'codex'], ['d', 'codex']]);
  assert.equal(h.sent.length, 1); assert.equal(h.sent[0][0], 'c'); assert.match(h.sent[0][1], /Arregla el login/);
  assert.equal(h.w.nodes[1].data.relay.brief, '');
});

test('sin destino: el manual explica el motivo; un destino explícito debe estar habilitado', async () => {
  const h = harness({ nodes: [pty('a')], policy: policyWith() });
  await assert.rejects(h.relay.run(), /No hay proveedor de destino.*no está habilitado/);
  await assert.rejects(h.relay.run({ to: 'codex' }), /no está habilitado/);
  await assert.rejects(h.relay.run({ to: 'claude' }), /Destino de relevo/);
  assert.equal(h.writes.length, 0);
});

test('automático: apagado no hace nada; encendido releva solo lo interrumpido, una vez por episodio, y reintenta lo ocupado', async () => {
  const nodes = [pty('a', { agent: { status: 'working' } }), pty('b'), pty('c', { agent: { status: 'working' }, screen: 'working' })];
  const h = harness({ nodes });
  await h.relay.observe();
  assert.equal(h.writes.length, 0); assert.equal(h.timers.length, 0);
  h.state.settings = { quotaRelay: { auto: true } };
  await h.relay.observe();
  assert.deepEqual([...new Set(h.writes.map(x => x.id))], ['s-a']);
  assert.equal(nodes[1].data.relay, undefined);
  assert.equal(h.timers.length, 1);
  // Siguiente barrido: «a» ya está relevada; «c» dejó de trabajar y ahora sí pasa.
  h.state.pressed.delete('s-a'); nodes[2].data.screen = null;
  const before = h.writes.length;
  h.timers.pop()();
  for (let i = 0; i < 5; i++) await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual([...new Set(h.writes.slice(before).map(x => x.id))], ['s-c']);
  // Claude recupera cuota: el episodio se cierra y no se programa otro barrido.
  h.state.snapshot = { providers: [claude(20), codex()] }; h.timers.length = 0;
  await h.relay.observe();
  assert.equal(h.timers.length, 0);
});

test('automático sin destino sano no toca ninguna sesión', async () => {
  const h = harness({ nodes: [pty('a', { agent: { status: 'working' } })], settings: { quotaRelay: { auto: true } }, snapshot: { providers: [claude(100), codex(100)] } });
  await h.relay.observe();
  assert.equal(h.writes.length, 0); assert.equal(h.w.nodes[0].data.relay, undefined);
});

test('host: relay.status/run sobre una terminal y un chat reales del workspace, con ajustes validados y contexto de relevo', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'phantom-relay-'));
  const pressed = new Map(), writes = [], sent = [];
  const host = await createHost({
    dataDir: path.join(root, 'state'), handleIntegration: () => ({ handled: false }),
    providerOptions: { limits: { read: async () => ({ providers: [claude(100, new Date(Date.now() + 3600000).toISOString()), codex()] }) }, relaySend: async (_w, node, message) => { sent.push([node.id, message]); } },
    deliveryOptions: {
      foreground: id => (pressed.get(id) ?? 0) >= 1 ? SHELL_FG : CLAUDE_FG,
      write: (id, data) => { writes.push({ id, data }); if (data === '\x03') pressed.set(id, (pressed.get(id) ?? 0) + 1); },
    },
  });
  t.after(async () => { setExecutionPolicy(); await host.close(); fs.rmSync(root, { recursive: true, force: true }); });
  const project = path.join(root, 'proyecto'); fs.mkdirSync(project);
  const w = await host.invoke('workspace.open', { path: project });
  const { node, session } = await host.invoke('terminal.create', { workspaceId: w.id, shell: '/bin/sh' });
  const card = await host.invoke('node.create', { workspaceId: w.id, type: 'terminal' });
  await host.invoke('chat.configure', { workspaceId: w.id, nodeId: card.id, provider: 'claude' });
  host.chats.thread(card.id, 'claude').messages.push({ id: 'u1', role: 'user', parts: [{ type: 'text', text: 'Termina la migración' }] }, { id: 'a1', role: 'assistant', status: 'error', error: 'Claude AI usage limit reached', parts: [] });

  await assert.rejects(host.invoke('settings.update', { patch: { quotaRelay: { order: ['claude'] } } }), /Relevo de cuota/);
  await assert.rejects(host.invoke('relay.run', { workspaceId: w.id, forzar: true }), /Clave de relevo desconocida/);
  await assert.rejects(host.invoke('relay.run', { workspaceId: w.id }), /No hay proveedor de destino/);
  assert.equal(writes.length, 0);

  await host.invoke('providers.configure', { providers: { codex: { enabled: true } } });
  const status = await host.invoke('relay.status', { workspaceId: w.id });
  assert.deepEqual(status.settings, { auto: false, order: ['codex', 'opencode'] });
  assert.equal(status.claude.exhausted, true); assert.equal(status.target, 'codex');
  assert.deepEqual(status.sessions.map(s => [s.nodeId, s.kind, s.eligible, s.active]).sort(), [[card.id, 'chat', true, true], [node.id, 'pty', true, false]].sort());

  const out = await host.invoke('relay.run', {});
  assert.deepEqual(out.results.map(r => r.outcome), ['relayed', 'relayed']);
  assert.deepEqual(writes.map(x => [x.id, x.data]), [[session.id, '\x03'], [session.id, `codex "${RELAY_INSTRUCTION}"\r`]]);
  assert.equal(sent.length, 1); assert.equal(sent[0][0], card.id); assert.match(sent[0][1], /Termina la migración/);
  const nodes = host.store.getWorkspace(w.id).nodes, terminal = nodes.find(n => n.id === node.id), chatNode = nodes.find(n => n.id === card.id);
  assert.equal(terminal.data.relay.status, 'done'); assert.equal(chatNode.data.chat.provider, 'codex'); assert.equal(chatNode.data.relay.to, 'codex');
  assert.ok(host.chats.nodes[card.id].threads.claude.messages.length === 2, 'el hilo de Claude se conserva');
  assert.equal(host.store.getWorkspace(w.id).attention.filter(item => /^Relevo de cuota: 2 sesiones de Claude pasaron a Codex$/.test(item.title)).length, 1);

  const context = await host.invoke('terminal.agent.context', { sessionId: session.id });
  assert.deepEqual([context.relay.from, context.relay.to, context.relay.cause], ['claude', 'codex', 'quota']);
  assert.match(context.relay.brief, /espera instrucciones del usuario/); assert.match(context.instructions, /campo relay/);
  await host.invoke('node.update', { workspaceId: w.id, id: node.id, patch: { data: { relay: { brief: 'falso' } } } });
  assert.equal(host.store.getWorkspace(w.id).nodes.find(n => n.id === node.id).data.relay.status, 'done');
  const saved = await host.invoke('settings.update', { patch: { quotaRelay: { auto: true, order: ['opencode', 'codex'] } } });
  assert.deepEqual(saved.quotaRelay, { auto: true, order: ['opencode', 'codex'] });
});

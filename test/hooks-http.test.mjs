import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import net from 'node:net';
import { createHooksEndpoint, HOOK_EVENTS } from '../host/hooks-http.mjs';
import { hookTurnSignal, permissionAnswer } from '../host/hook-events.mjs';
import { createHost } from '../host/server.mjs';

// ADR 0012: los hooks de Claude Code llegan por http al host, con token por sesión y sin proceso por evento.
function post(url, event, body, headers = {}) {
  const target = new URL(`/hooks/${event}`, url);
  return new Promise((resolve, reject) => {
    const payload = typeof body === 'string' ? body : JSON.stringify(body);
    const started = performance.now();
    const req = http.request(target, { method: 'POST', agent: false, headers: { host: target.host, 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload), ...headers } }, res => {
      let text = ''; res.setEncoding('utf8'); res.on('data', chunk => { text += chunk; });
      res.on('end', () => { let json = null; try { json = JSON.parse(text); } catch { /* cuerpo no JSON */ } resolve({ status: res.statusCode, json, ms: performance.now() - started }); });
    });
    req.on('error', reject); req.end(payload);
  });
}
const until = async (check, ms = 4000) => { const end = Date.now() + ms; while (!check()) { assert.ok(Date.now() < end, 'tiempo agotado'); await new Promise(r => setTimeout(r, 10)); } };

test('hook mappings: turn signal by event and app answers for PermissionRequest', () => {
  assert.equal(hookTurnSignal({ hook_event_name: 'PermissionRequest', tool_name: 'Bash' }), 'awaiting_approval');
  assert.equal(hookTurnSignal({ hook_event_name: 'Notification', notification_type: 'permission_prompt' }), 'awaiting_approval');
  assert.equal(hookTurnSignal({ hook_event_name: 'Notification', notification_type: 'idle_prompt' }), 'awaiting_input');
  assert.equal(hookTurnSignal({ hook_event_name: 'Notification', notification_type: 'auth_success' }), null);
  assert.equal(hookTurnSignal({ hook_event_name: 'PreToolUse', tool_name: 'AskUserQuestion' }), 'awaiting_input');
  for (const event of ['UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'PostToolUseFailure', 'SubagentStart']) assert.equal(hookTurnSignal({ hook_event_name: event, tool_name: 'Bash' }), 'working');
  for (const event of ['Stop', 'StopFailure']) assert.equal(hookTurnSignal({ hook_event_name: event }), 'awaiting_input');
  assert.equal(hookTurnSignal({ hook_event_name: 'SessionStart' }), null);
  assert.equal(hookTurnSignal(null), null);
  const decision = r => r.hookSpecificOutput.decision;
  assert.deepEqual(decision(permissionAnswer('allow')), { behavior: 'allow' });
  assert.equal(decision(permissionAnswer('deny')).behavior, 'deny');
  assert.equal(permissionAnswer('maybe'), null);
  // «Siempre» se queda en la sesión de Claude aunque la sugerencia apunte a la configuración de Carlos.
  const always = decision(permissionAnswer('always', { tool_name: 'Bash', permission_suggestions: [{ type: 'addRules', behavior: 'allow', destination: 'localSettings', rules: [{ toolName: 'Bash', ruleContent: 'npm test' }] }, { type: 'setMode', mode: 'bypassPermissions', destination: 'session' }] }));
  assert.deepEqual(always, { behavior: 'allow', updatedPermissions: [{ type: 'addRules', behavior: 'allow', destination: 'session', rules: [{ toolName: 'Bash', ruleContent: 'npm test' }] }] });
  // Sin sugerencia exacta no se inventa una regla amplia.
  assert.deepEqual(decision(permissionAnswer('always', { tool_name: 'Bash' })), { behavior: 'allow' });
});

test('hooks endpoint: per-session bearer token, loopback Host, no Origin, known routes only', async t => {
  const seen = [];
  const hooks = createHooksEndpoint({ observe: (sessionId, payload) => seen.push([sessionId, payload.hook_event_name]) });
  t.after(() => hooks.close());
  const url = await hooks.listen(0);
  assert.match(url, /^http:\/\/127\.0\.0\.1:\d+$/);
  const token = hooks.issue('session-a'), other = hooks.issue('session-b');
  assert.notEqual(token, other);
  const auth = value => ({ authorization: `Bearer ${value}` });
  const body = { hook_event_name: 'PostToolUse', tool_name: 'Bash' };
  assert.equal((await post(url, 'PostToolUse', body)).status, 401);
  assert.equal((await post(url, 'PostToolUse', body, auth('x'.repeat(43)))).status, 401);
  assert.equal((await post(url, 'PostToolUse', body, { authorization: token })).status, 401);
  assert.equal((await post(url, 'PostToolUse', body, { ...auth(token), host: `localhost:${hooks.port}` })).status, 403);
  assert.equal((await post(url, 'PostToolUse', body, { ...auth(token), origin: 'http://evil.example' })).status, 403);
  assert.equal((await post(url, 'Unknown', body, auth(token))).status, 404);
  assert.equal((await post(url, 'PostToolUse', '{nope', auth(token))).status, 400);
  assert.equal((await post(url, 'PostToolUse', '[]', auth(token))).status, 400);
  assert.equal((await post(url, 'PreToolUse', body, auth(token))).status, 400, 'el evento debe coincidir con la ruta');
  assert.equal((await post(url, 'PostToolUse', JSON.stringify({ pad: 'x'.repeat(1024 * 1024) }), auth(token))).status, 413);
  const ok = await post(url, 'PostToolUse', body, auth(token));
  assert.equal(ok.status, 200); assert.deepEqual(ok.json, {});
  // El token decide la sesión: el cuerpo no puede elegirla.
  await post(url, 'Stop', { session_id: 'session-a' }, auth(other));
  await until(() => seen.length === 2);
  assert.deepEqual(seen, [['session-a', 'PostToolUse'], ['session-b', 'Stop']]);
  hooks.revoke('session-a');
  assert.equal((await post(url, 'PostToolUse', body, auth(token))).status, 401);
  assert.deepEqual(HOOK_EVENTS.filter(e => !['SessionStart', 'SessionEnd', 'SubagentStart', 'SubagentStop', 'Stop', 'PreToolUse', 'PostToolUse', 'PostToolUseFailure'].includes(e)).sort(), ['Notification', 'PermissionRequest', 'StopFailure', 'UserPromptSubmit']);
  assert.ok(hooks.stats().rejected >= 10);
});

test('hooks endpoint: observation is acknowledged before it is processed; decisions wait and release on disconnect', async t => {
  let release, aborted = false;
  const hooks = createHooksEndpoint({
    observe: () => { const end = Date.now() + 300; while (Date.now() < end); },
    decide: (sessionId, payload, { signal }) => payload.tool_name === 'Hang'
      ? new Promise(resolve => signal.addEventListener('abort', () => { aborted = true; resolve(null); }))
      : new Promise(resolve => { release = resolve; }),
  });
  t.after(() => hooks.close());
  const url = await hooks.listen(0), auth = { authorization: `Bearer ${hooks.issue('s')}` };
  const ack = await post(url, 'PreToolUse', { tool_name: 'Bash' }, auth);
  assert.equal(ack.status, 200); assert.deepEqual(ack.json, {});
  // Cliente y host comparten proceso aquí: el tiempo del host (petición → respuesta escrita) es la medida.
  assert.ok(hooks.stats().max < 50, `ack inmediato (${hooks.stats().max.toFixed(2)} ms) aunque procesar tarde 300 ms`);
  await new Promise(r => setTimeout(r, 350));
  const pending = post(url, 'PermissionRequest', { tool_name: 'Bash' }, auth);
  await until(() => release);
  release({ hookSpecificOutput: { hookEventName: 'PermissionRequest', decision: { behavior: 'allow' } } });
  assert.equal((await pending).json.hookSpecificOutput.decision.behavior, 'allow');
  // Claude corta (respondió en el TUI o venció su timeout): el host suelta la espera.
  const target = new URL('/hooks/PermissionRequest', url), payload = JSON.stringify({ tool_name: 'Hang' });
  const req = http.request(target, { method: 'POST', agent: false, headers: { ...auth, host: target.host, 'content-length': Buffer.byteLength(payload) } });
  req.on('error', () => {}); req.end(payload);
  await new Promise(r => setTimeout(r, 100)); req.destroy();
  await until(() => aborted);
  const stats = hooks.stats();
  assert.ok(stats.samples >= 1 && stats.p95 < 250, JSON.stringify(stats));
});

function events(socketPath) {
  const list = [], socket = net.createConnection(socketPath); let buffer = '';
  socket.setEncoding('utf8');
  socket.on('data', chunk => { buffer += chunk; let i; while ((i = buffer.indexOf('\n')) >= 0) { const row = JSON.parse(buffer.slice(0, i)); buffer = buffer.slice(i + 1); if (row.event) list.push(row.event); } });
  return { list, close: () => socket.destroy() };
}

test('host: terminal gets URL and token, hooks feed the same handlers, needs-you comes from PermissionRequest and the app can answer', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pw-hooks-'));
  const project = path.join(root, 'project'); fs.mkdirSync(project);
  const host = await createHost({ dataDir: path.join(root, 'state'), handleIntegration: () => ({ handled: false }), hooksOptions: { permissionTimeoutMs: 1500 } });
  t.after(async () => { await host.close(); fs.rmSync(root, { recursive: true, force: true }); });
  assert.match(host.hooks.url, /^http:\/\/127\.0\.0\.1:\d+$/);
  const workspace = await host.invoke('workspace.open', { path: project });
  const { session } = await host.invoke('terminal.create', { workspaceId: workspace.id, shell: '/bin/sh' });
  const out = path.join(root, 'env');
  await host.invoke('terminal.write', { sessionId: session.id, data: `printf '%s %s %s' "$PHANTOM_HOOKS_URL" "$PHANTOM_HOOKS_TOKEN" "$PHANTOM_HOOKS_PERMISSION_TIMEOUT" > '${out}'\n` });
  await until(() => fs.existsSync(out) && fs.readFileSync(out, 'utf8').split(' ').length === 3);
  const [url, token, wait] = fs.readFileSync(out, 'utf8').split(' ');
  assert.equal(url, host.hooks.url); assert.match(token, /^[A-Za-z0-9_-]{43}$/); assert.equal(wait, '130');
  const auth = { authorization: `Bearer ${token}` }, send = (event, body = {}) => post(url, event, { hook_event_name: event, session_id: 'c1', ...body }, auth);
  const nodeOf = () => host.store.getWorkspace(workspace.id).nodes.find(n => n.data.sessionId === session.id);
  const live = () => host.terminals.live.get(session.id);
  const feed = events(host.socketPath); t.after(() => feed.close());

  // Mismo trabajo que agent.mjs subagent: sub-agentes, trazas y estado declarado.
  assert.deepEqual((await send('PreToolUse', { tool_name: 'Agent', tool_use_id: 'toolu_1', tool_input: { description: 'Buscar', subagent_type: 'Explore' } })).json, {});
  await until(() => nodeOf().data.subagents?.length === 1);
  await until(() => host.traces.list({ workspaceId: workspace.id }).items.length >= 2);
  await send('UserPromptSubmit', { prompt: 'hola' });
  await until(() => nodeOf().data.agent?.status === 'working' && live().screenState === 'working');
  assert.equal(live().hooksLive, true);

  // ADR 0012 §5: un PostToolUse que no cambia el estado no clona el estado, y los cambios se difunden por ventana.
  const clones = host.store.clones;
  for (let i = 0; i < 20; i++) await send('PostToolUse', { tool_name: 'Bash', tool_use_id: `toolu_b${i}`, tool_input: { command: 'ls' }, tool_response: { stdout: '' } });
  await until(() => host.traces.list({ workspaceId: workspace.id }).items.length >= 2);
  await new Promise(r => setTimeout(r, 50));
  assert.equal(host.store.clones, clones, 'ningún structuredClone por evento sin cambio');
  const before = feed.list.filter(e => e.type === 'state.changed').length;
  for (const event of ['Stop', 'UserPromptSubmit', 'Stop', 'UserPromptSubmit']) await send(event);
  await new Promise(r => setTimeout(r, 450));
  const batched = feed.list.filter(e => e.type === 'state.changed').length - before;
  assert.ok(batched >= 1 && batched < 4, `4 cambios, state.changed agrupados: ${batched}`);

  // PermissionRequest: «Te necesita» con herramienta y comando exactos, sin leer la pantalla.
  const asked = send('PermissionRequest', { tool_name: 'Bash', tool_input: { command: 'rm borrame.txt' }, permission_suggestions: [{ type: 'addRules', behavior: 'allow', destination: 'localSettings', rules: [{ toolName: 'Bash', ruleContent: 'rm borrame.txt' }] }] });
  await until(() => live().permission);
  const tail = await host.invoke('terminal.tail', { sessionId: session.id, count: 4 });
  assert.equal(tail.screenState, 'awaiting_approval'); assert.equal(tail.screenReason, 'permission');
  assert.deepEqual({ tool: tail.permission.tool, detail: tail.permission.detail, held: tail.permission.held }, { tool: 'Bash', detail: 'rm borrame.txt', held: true });
  const listed = (await host.invoke('terminal.list', { workspaceId: workspace.id })).find(s => s.id === session.id);
  assert.equal(listed.permission.id, tail.permission.id);
  assert.ok(feed.list.some(e => e.type === 'session.changed' && e.screenState === 'awaiting_approval' && e.permission?.detail === 'rm borrame.txt'));
  // La pantalla no puede apagar la aprobación de una sesión con hooks.
  host.terminals.observeScreen(host.terminals.get(session.id), live());
  await new Promise(r => setTimeout(r, 480));
  assert.equal(live().screenState, 'awaiting_approval');
  await host.invoke('terminal.permission.answer', { sessionId: session.id, requestId: tail.permission.id, decision: 'always' });
  const answered = await asked;
  assert.deepEqual(answered.json.hookSpecificOutput.decision.updatedPermissions[0].destination, 'session');
  assert.equal(live().permission, null); assert.equal(live().screenState, 'working');
  await assert.rejects(host.invoke('terminal.permission.answer', { sessionId: session.id, requestId: tail.permission.id, decision: 'allow' }), /ya no está pendiente/);

  // Sin respuesta dentro del tope: sin decisión ({}), el diálogo del TUI sigue y la tarjeta conserva el permiso.
  const late = await send('PermissionRequest', { tool_name: 'Write', tool_input: { file_path: path.join(project, 'a.txt') } });
  assert.deepEqual(late.json, {});
  assert.deepEqual({ detail: live().permission.detail, held: live().permission.held }, { detail: 'a.txt', held: false });
  await assert.rejects(host.invoke('terminal.permission.answer', { sessionId: session.id, requestId: live().permission.id, decision: 'allow' }), /vuelve a la terminal|volvió a la terminal/);
  await send('PostToolUse', { tool_name: 'Write', tool_use_id: 'toolu_w', tool_input: { file_path: path.join(project, 'a.txt') } });
  await until(() => live().permission === null && live().screenState === 'working');

  // Deny desde la app y Notification permission_prompt (sin PermissionRequest pendiente).
  const denied = send('PermissionRequest', { tool_name: 'Bash', tool_input: { command: 'curl x' } });
  await until(() => live().permission);
  await host.invoke('terminal.permission.answer', { sessionId: session.id, requestId: live().permission.id, decision: 'deny' });
  assert.equal((await denied).json.hookSpecificOutput.decision.behavior, 'deny');
  await send('Notification', { notification_type: 'permission_prompt', message: 'Claude needs your permission' });
  await until(() => live().screenState === 'awaiting_approval');
  await until(() => nodeOf().data.agent.status === 'blocked');
  await send('Stop');
  await until(() => live().screenState === 'awaiting_input');
  // Escribir en la terminal (contestar en el TUI) suelta cualquier espera.
  const typed = send('PermissionRequest', { tool_name: 'Bash', tool_input: { command: 'make' } });
  await until(() => live().permission?.held);
  await host.invoke('terminal.write', { sessionId: session.id, data: '1' });
  assert.deepEqual((await typed).json, {});
  assert.equal(live().permission, null);
  await send('SessionEnd', { reason: 'other' });
  await until(() => live().hooksLive === false && nodeOf().data.subagents?.length === 0);

  // Al salir la sesión, su token deja de valer.
  await host.invoke('terminal.write', { sessionId: session.id, data: '\u0015exit\n' });
  await until(() => !host.terminals.live.has(session.id));
  assert.equal((await send('Stop')).status, 401);
  // La meta del ADR (p95 < 10 ms) se mide fuera de la suite; aquí solo que la observación no espera al trabajo.
  assert.ok(host.hooks.stats().p95 < 50, JSON.stringify(host.hooks.stats()));
});

test('host: hooks can be turned off and then the terminal gets no URL (the shim keeps the command hooks)', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pw-hooks-off-'));
  const project = path.join(root, 'project'); fs.mkdirSync(project);
  const host = await createHost({ dataDir: path.join(root, 'state'), handleIntegration: () => ({ handled: false }), hooksOptions: { enabled: false } });
  t.after(async () => { await host.close(); fs.rmSync(root, { recursive: true, force: true }); });
  assert.equal(host.hooks.url, null);
  const workspace = await host.invoke('workspace.open', { path: project });
  const { session } = await host.invoke('terminal.create', { workspaceId: workspace.id, shell: '/bin/sh' });
  const out = path.join(root, 'env');
  await host.invoke('terminal.write', { sessionId: session.id, data: `printf '[%s]' "\${PHANTOM_HOOKS_URL-}" > '${out}'\n` });
  await until(() => fs.existsSync(out) && fs.readFileSync(out, 'utf8').endsWith(']'));
  assert.equal(fs.readFileSync(out, 'utf8'), '[]');
});

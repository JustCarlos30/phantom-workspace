import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHost } from '../host/server.mjs';
import { claudeCompactArgs, claudeCompactResult } from '../host/claude-compact.mjs';

const until = async fn => {
  const end = Date.now() + 8000;
  while (Date.now() < end) { const value = await fn(); if (value) return value; await new Promise(resolve => setTimeout(resolve, 25)); }
  throw new Error('Timed out waiting for Claude');
};
const gone = pid => assert.throws(() => process.kill(pid, 0), /ESRCH/);

const FAKE = `
import fs from 'node:fs';
const args = process.argv.slice(2);
if (args[0] === '--version') { console.log('2.1.333 (Claude Code)'); process.exit(0); }
let scenario = 'ok';
try { scenario = JSON.parse(fs.readFileSync('compact-scenario.json', 'utf8')); } catch {}
let stdin = '';
for await (const chunk of process.stdin) stdin += chunk;
fs.writeFileSync('invocation.json', JSON.stringify({ args, stdin, pid: process.pid }));
const emit = event => console.log(JSON.stringify(event));
if (scenario === 'hold') { setInterval(() => {}, 1000); await new Promise(() => {}); }
emit({ type: 'system', subtype: 'hook_started' });
emit({ type: 'system', subtype: 'status', status: 'compacting' });
emit({ type: 'system', subtype: 'status', status: null, compact_result: scenario === 'bad-result' ? 'failed' : 'success' });
if (scenario !== 'no-boundary') emit({ type: 'system', subtype: 'compact_boundary', session_id: 'ses_claude', compact_metadata: { trigger: 'manual', pre_tokens: 190000, post_tokens: 12000, duration_ms: 5 } });
emit({ type: 'rate_limit_event' });
console.log('no es JSON');
emit({ type: 'user', message: { role: 'user', content: 'This session is being continued from a previous conversation. Summary: Resumen nativo de prueba' } });
emit({ type: 'result', is_error: false, session_id: 'ses_claude' });
process.exit(scenario === 'exit-1' ? 1 : 0);
`;

async function setup(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'phantom-claude-compact-'));
  const bin = path.join(root, 'claude');
  fs.writeFileSync(bin, `#!${process.execPath}\n${FAKE}`, { mode: 0o700 });
  const host = await createHost({ dataDir: path.join(root, 'state'), handleIntegration: () => ({ handled: false }) });
  t.after(async () => { await host.close(); fs.rmSync(root, { recursive: true, force: true }); });
  await host.invoke('settings.update', { patch: { claudePath: bin } });
  const workspace = await host.invoke('workspace.open', { path: root });
  const node = await host.invoke('node.create', { workspaceId: workspace.id, type: 'terminal', data: { cwd: root } });
  const ref = { workspaceId: workspace.id, nodeId: node.id };
  await host.invoke('providers.configure', { providers: { claude: { enabled: true } } });
  await host.invoke('chat.configure', { ...ref, provider: 'claude', permissionMode: 'ask' });
  const thread = host.chats.thread(ref.nodeId, 'claude');
  thread.sessionId = 'ses_before';
  thread.messages.push({ id: 'original', role: 'user', status: 'done', parts: [{ type: 'text', text: 'Conservar este historial' }] });
  thread.grants = ['exact-existing-grant'];
  thread.meta = { contextTokens: 190000, contextSource: 'claude:request-v1', contextWindow: 200000 };
  host.chats.save();
  return { host, root, ref, thread, get: () => host.invoke('chat.get', ref), compact: () => host.invoke('chat.compact', ref),
    invocation: () => JSON.parse(fs.readFileSync(path.join(root, 'invocation.json'))),
    scenario: value => fs.writeFileSync(path.join(root, 'compact-scenario.json'), JSON.stringify(value)) };
}

test('claudeCompactArgs fija el argv exacto y el modelo es opcional', () => {
  assert.deepEqual(claudeCompactArgs({ sessionId: 's1' }), ['-p', '--output-format', 'stream-json', '--verbose', '--resume', 's1']);
  assert.deepEqual(claudeCompactArgs({ sessionId: 's1', model: 'opus' }).slice(-2), ['--model', 'opus']);
});

test('claudeCompactResult exige estado, boundary manual, resumen y result sin error', () => {
  const events = [
    { type: 'system', subtype: 'status', status: null, compact_result: 'success' },
    { type: 'system', subtype: 'compact_boundary', session_id: 's', compact_metadata: { trigger: 'manual', pre_tokens: 10, post_tokens: 'x' } },
    { type: 'user', message: { role: 'user', content: 'Resumen' } },
    { type: 'result', is_error: false, session_id: 's' },
  ];
  assert.deepEqual(claudeCompactResult(events), { kind: 'native', source: 'claude -p /compact', sessionId: 's', summary: 'Resumen', preTokens: 10 });
  assert.throws(() => claudeCompactResult(events.filter(e => e.subtype !== 'compact_boundary')), /sin verificar/);
  assert.throws(() => claudeCompactResult(events.map(e => e.compact_result ? { ...e, compact_result: 'failed' } : e)), /sin verificar/);
  assert.throws(() => claudeCompactResult(events.slice(0, 2)), /sin verificar/);
  assert.throws(() => claudeCompactResult([...events.slice(0, 3), { type: 'result', is_error: true, result: 'boom' }]), /boom/);
});

test('Compactar con Claude verifica el stream, conserva historial y permisos y persiste evidencia sin modelo explícito', async t => {
  const f = await setup(t), before = structuredClone(f.thread.messages);
  const capability = await f.host.invoke('chat.compaction.capabilities', f.ref);
  assert.deepEqual(capability, { kind: 'native', source: 'claude --version', version: '2.1.333 (Claude Code)' });
  assert.equal(fs.existsSync(path.join(f.root, 'invocation.json')), false, 'probing does not compact');
  await f.compact();
  assert.deepEqual(f.invocation().args, claudeCompactArgs({ sessionId: 'ses_before' }));
  assert.equal(f.invocation().stdin.trim(), '/compact');
  const chat = await f.get();
  assert.equal(chat.sessionId, 'ses_claude');
  assert.equal(chat.running, false); assert.equal(chat.operation, null);
  assert.deepEqual(chat.messages, before); assert.deepEqual(f.thread.grants, ['exact-existing-grant']);
  assert.equal(chat.permissionMode, 'ask');
  assert.equal(chat.meta.contextTokens, undefined);
  const record = chat.compactions.at(-1);
  assert.equal(record.status, 'done'); assert.equal(record.preTokens, 190000); assert.equal(record.postTokens, 12000);
  assert.match(record.summary, /Resumen nativo de prueba/);
  const persisted = JSON.parse(fs.readFileSync(f.host.chats.filename))[f.ref.nodeId].threads.claude;
  assert.equal(persisted.compactions.at(-1).status, 'done');
  assert.deepEqual(persisted.messages, before);
});

test('Sin boundary, con resultado distinto de success o con salida ≠ 0 el registro queda en error y se conserva la lectura previa', async t => {
  const f = await setup(t);
  for (const scenario of ['no-boundary', 'bad-result', 'exit-1']) {
    f.scenario(scenario);
    await assert.rejects(f.compact(), /Claude/);
    const chat = await f.get();
    assert.equal(chat.compactions.at(-1).status, 'error', scenario);
    assert.equal(chat.meta.contextTokens, 190000, scenario);
    assert.equal(chat.sessionId, 'ses_before'); assert.equal(chat.messages.length, 1);
    assert.equal(chat.running, false);
  }
});

test('Detener durante la compactación deja el registro cancelado y termina el proceso', async t => {
  const f = await setup(t);
  f.scenario('hold');
  const running = f.compact(), rejected = assert.rejects(running, /cancelada/);
  await until(() => fs.existsSync(path.join(f.root, 'invocation.json')));
  assert.equal((await f.get()).operation, 'compact');
  await f.host.invoke('chat.stop', f.ref); await rejected;
  const chat = await f.get();
  assert.equal(chat.compactions.at(-1).status, 'cancelled');
  assert.equal(chat.meta.contextTokens, 190000);
  const { pid } = f.invocation();
  await until(() => { try { process.kill(pid, 0); return false; } catch { return true; } });
  gone(pid);
});

test('Cola pendiente o sesión ausente rechazan sin lanzar proceso', async t => {
  const f = await setup(t);
  f.thread.queue = [{ id: 'queued', text: 'espera' }];
  await assert.rejects(f.compact(), /cola/);
  f.thread.queue = [];
  f.thread.sessionId = null;
  await assert.rejects(f.compact(), /sesión/);
  assert.equal(fs.existsSync(path.join(f.root, 'invocation.json')), false);
  assert.equal(f.thread.compactions, undefined);
});

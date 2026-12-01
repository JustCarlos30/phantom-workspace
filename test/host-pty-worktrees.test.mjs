import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHost } from '../host/server.mjs';
import { connectHost } from '../desktop/host-client.mjs';
import { until, setupRepository } from './support/host-pty-fixture.mjs';

test('new terminals use independent Git branches/worktrees and relaunch preserves uncommitted work', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'phantom-worktrees-'));
  const repository = path.join(root, 'repository'), dataDir = path.join(root, 'state');
  fs.mkdirSync(repository);
  const git = (cwd, ...args) => execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8' }).trim();
  git(repository, 'init', '-b', 'main');
  fs.writeFileSync(path.join(repository, 'tracked.txt'), 'committed\n');
  git(repository, 'add', 'tracked.txt');
  git(repository, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@localhost', 'commit', '-m', 'Fixture base');
  const host = await createHost({ dataDir, handleIntegration: () => ({ handled: false }) });
  t.after(async () => { await host.close(); fs.rmSync(root, { recursive: true, force: true }); });
  const workspace = await host.invoke('workspace.open', { path: repository });
  const [one, two] = await Promise.all([1, 2].map(() => host.invoke('terminal.create', { workspaceId: workspace.id, shell: '/bin/sh' })));
  assert.notEqual(one.session.cwd, repository);
  assert.notEqual(one.session.cwd, two.session.cwd);
  assert.notEqual(one.session.worktree.branch, two.session.worktree.branch);
  assert.equal(git(one.session.cwd, 'branch', '--show-current'), one.session.worktree.branch);
  assert.equal(one.node.data.cwd, one.session.cwd);
  await host.invoke('terminal.write', { sessionId: one.session.id, data: 'printf "WORKTREE_CWD:%s\\n" "$PWD"\n' });
  await until(async () => (await host.invoke('terminal.attach', { sessionId: one.session.id })).data.includes(`WORKTREE_CWD:${one.session.cwd}`));
  fs.writeFileSync(path.join(one.session.cwd, 'tracked.txt'), 'private uncommitted change\n');
  assert.equal(fs.readFileSync(path.join(two.session.cwd, 'tracked.txt'), 'utf8'), 'committed\n');
  assert.equal(git(repository, 'status', '--porcelain'), '');
  await host.invoke('terminal.stop', { sessionId: one.session.id });
  await until(() => host.terminals.get(one.session.id).status === 'exited');
  const relaunched = await host.invoke('terminal.create', { workspaceId: workspace.id, nodeId: one.node.id, shell: '/bin/sh' });
  assert.equal(relaunched.session.cwd, one.session.cwd);
  assert.equal(fs.readFileSync(path.join(relaunched.session.cwd, 'tracked.txt'), 'utf8'), 'private uncommitted change\n');
  assert.equal(git(repository, 'worktree', 'list', '--porcelain').match(/^worktree /gm).length, 3);
  await host.close();
  const restored = await createHost({ dataDir, handleIntegration: () => ({ handled: false }) });
  try {
    const resumed = await restored.invoke('terminal.create', { workspaceId: workspace.id, nodeId: one.node.id, shell: '/bin/sh' });
    assert.equal(resumed.session.cwd, one.session.cwd);
    assert.equal(fs.readFileSync(path.join(resumed.session.cwd, 'tracked.txt'), 'utf8'), 'private uncommitted change\n');
    assert.equal(git(repository, 'worktree', 'list', '--porcelain').match(/^worktree /gm).length, 3);
  } finally { await restored.close(); }
});

test('non-Git and unborn repositories open normal terminals with an explicit reason; concurrent launches cannot duplicate a node', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'phantom-worktree-fallback-'));
  // Even a Node/npm-looking folder must not install without a Git worktree.
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: 'non-git-node', scripts: { install: 'node -e "process.exit(9)"' } }));
  fs.writeFileSync(path.join(root, 'package-lock.json'), 'deliberately invalid: setup must not run');
  const host = await createHost({ dataDir: path.join(root, 'state'), handleIntegration: () => ({ handled: false }) });
  t.after(async () => { await host.close(); fs.rmSync(root, { recursive: true, force: true }); });
  const workspace = await host.invoke('workspace.open', { path: root });
  const node = await host.invoke('node.create', { workspaceId: workspace.id, type: 'terminal' });
  const results = await Promise.allSettled([1, 2].map(() => host.invoke('terminal.create', { workspaceId: workspace.id, nodeId: node.id, shell: '/bin/sh' })));
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
  const normal = results.find(result => result.status === 'fulfilled').value;
  assert.equal(normal.session.cwd, root);
  assert.equal(normal.session.worktree, null);
  assert.match(normal.session.worktreeReason, /sin repositorio Git/);
  execFileSync('git', ['init', '-b', 'main', root]);
  const unborn = await host.invoke('terminal.create', { workspaceId: workspace.id, shell: '/bin/sh' });
  assert.equal(unborn.session.cwd, root);
  assert.equal(unborn.session.worktree, null);
  assert.match(unborn.session.worktreeReason, /sin commits/);
  assert.equal(fs.existsSync(path.join(root, 'node_modules')), false);
});

test('twenty real terminals retain independent worktrees and stable transport under concurrent output', {timeout:30000}, async t => {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'phantom-twenty-'));
  const {repository}=setupRepository(root,'ready');
  // This load test concerns PTYs and output; a lockless repository skips npm.
  fs.unlinkSync(path.join(repository,'package-lock.json'));
  execFileSync('git',['-C',repository,'add','-u']);
  execFileSync('git',['-C',repository,'-c','user.name=Fixture','-c','user.email=fixture@localhost','commit','-m','Lockless terminal load fixture']);
  const events=[];
  const host=await createHost({dataDir:path.join(root,'state'),handleIntegration:()=>({handled:false})});
  let client;
  t.after(async()=>{client?.close();await host.close();fs.rmSync(root,{recursive:true,force:true});});
  client=await connectHost({dataDir:host.store.dir,onEvent:event=>events.push(event.type==='terminal.output'?{type:event.type}:event)});
  const w=await client.invoke('workspace.open',{path:repository});
  const terminals=await Promise.all(Array.from({length:20},()=>client.invoke('terminal.create',{workspaceId:w.id,shell:'/bin/sh'})));
  assert.equal(new Set(terminals.map(t=>t.session.cwd)).size,20);
  await Promise.all(terminals.map(({session},n)=>client.invoke('terminal.write',{sessionId:session.id,data:`'${process.execPath}' -e "for(let i=0;i<1500;i++)console.log('terminal-${n} '+ 'x'.repeat(100));console.log('DONE_'+ '${n}')"\n`})));
  await until(async()=>{
    const snapshots=await Promise.all(terminals.map(({session})=>client.invoke('terminal.attach',{sessionId:session.id})));
    return snapshots.every((snapshot,n)=>snapshot.data.includes(`DONE_${n}`));
  },20000);
  assert.equal(host.terminals.live.size,20);
  assert.equal(events.filter(e=>e.type==='connection'&&e.status==='connected').length,1);
  assert.equal(events.some(e=>e.type==='connection'&&e.status==='disconnected'),false);
});

async function continuationFixture(t, continuationOptions) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'phantom-continuation-'));
  const { repository } = setupRepository(root, 'ready');
  const git = (cwd, ...args) => execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8' }).trim();
  fs.unlinkSync(path.join(repository, 'package-lock.json'));
  git(repository, 'add', '-u');
  git(repository, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@localhost', 'commit', '-m', 'Lockless fixture');
  const cli = path.join(root, 'claude'), launchLog = path.join(root, 'launch.jsonl');
  fs.writeFileSync(cli, `#!${process.execPath}\nrequire('node:fs').appendFileSync(${JSON.stringify(launchLog)}, JSON.stringify({cwd:process.cwd(), branch:process.env.PHANTOM_TERMINAL_BRANCH, mode:process.env.PHANTOM_CONTINUATION_MODE, args:process.argv.slice(2)})+'\\n'); setInterval(()=>{},1000);\n`, { mode: 0o700 });
  const dataDir = path.join(root, 'state');
  let catalog = () => ({ available: true, items: [] });
  const reopen = () => createHost({ dataDir, continuationOptions, handleIntegration: method => method === 'phantom.list' ? { handled: true, result: catalog() } : { handled: false } });
  let host = await reopen();
  t.after(async () => { await host.close(); fs.rmSync(root, { recursive: true, force: true }); });
  await host.invoke('settings.update', { patch: { claudePath: cli, shell: '/bin/sh' } });
  const workspace = await host.invoke('workspace.open', { path: repository });
  const node = await host.invoke('node.create', { workspaceId: workspace.id, type: 'terminal', title: 'Chat original',
    data: { chat: { provider: 'claude', models: { claude: 'claude-code/opus' }, permissionMode: 'ask' } } });
  const { session } = await host.invoke('terminal.create', { workspaceId: workspace.id, nodeId: node.id });
  await until(() => !host.terminals.setupJobs.has(node.id) && host.terminals.foreground(session.id)?.shell);
  const ids = { workspaceId: workspace.id, nodeId: node.id };
  const messages = [
    { id: 'u', role: 'user', status: 'done', parts: [{ type: 'text', text: 'Arreglar el panel sin perder cambios.' }] },
    { id: 'a', role: 'assistant', status: 'done', parts: [{ type: 'text', text: 'Encontré un fallo de diseño.' }, { type: 'tool', id: 'tool', status: 'done', output: 'Evidencia original completa' }] },
  ];
  const thread = host.chats.thread(node.id, 'claude');
  Object.assign(thread, { messages, sessionId: 'provider-source' });
  const stop = async () => {
    await host.invoke('terminal.stop', { sessionId: session.id });
    await until(() => host.terminals.get(session.id).status === 'exited');
  };
  return { get host() { return host; }, restart: async () => { await host.close(); host = await reopen(); }, stop, thread, messages, ids, session, cli, repository, git,
    catalog: items => { catalog = () => ({ available: true, items: typeof items === 'function' ? items() : items }); },
    launches: () => fs.existsSync(launchLog) ? fs.readFileSync(launchLog, 'utf8').trim().split('\n').map(JSON.parse) : [],
    rpc: (method, extra = {}) => host.invoke(method, { ...ids, ...extra }) };
}

test('continuity prepares without spawning and transfers the exact dirty worktree and Claude policy', async t => {
  const f = await continuationFixture(t), { cwd, worktree: { branch } } = f.session;
  fs.appendFileSync(path.join(cwd, 'package.json'), '\n');
  fs.writeFileSync(path.join(cwd, 'untracked.txt'), 'my unsaved work');
  const status = f.git(cwd, 'status', '--porcelain'), head = f.git(cwd, 'rev-parse', 'HEAD');
  const trees = f.git(f.repository, 'worktree', 'list', '--porcelain');
  const draft = await f.rpc('chat.terminal.prepare');
  assert.equal(draft.blocked, undefined);
  assert.deepEqual(draft.source, { ...f.ids, cwd, branch });
  assert.match(draft.summary, /Objetivo[\s\S]*Arreglar el panel[\s\S]*Decisiones[\s\S]*Trabajo pendiente[\s\S]*No se han verificado/);
  assert.equal(f.launches().length, 0);
  const result = await f.rpc('chat.terminal.continue', { summary: 'Conservar exactamente los dos cambios.' });
  const target = f.host.terminals.get(result.sessionId);
  assert.equal(f.host.terminals.get(f.session.id).status, 'exited');
  assert.equal(target.cwd, cwd); assert.equal(target.worktree.branch, branch);
  assert.equal(f.git(cwd, 'branch', '--show-current'), branch);
  assert.equal(f.git(cwd, 'rev-parse', 'HEAD'), head);
  assert.equal(f.git(cwd, 'status', '--porcelain'), status);
  assert.equal(fs.readFileSync(path.join(cwd, 'untracked.txt'), 'utf8'), 'my unsaved work');
  assert.equal(f.git(f.repository, 'worktree', 'list', '--porcelain'), trees);
  assert.equal(target.setup, undefined);
  const [launch] = f.launches();
  assert.deepEqual([launch.cwd, launch.branch, launch.mode], [cwd, branch, 'ask']);
  assert.deepEqual(launch.args.slice(0, 2), ['--model', 'opus']);
  assert.ok(launch.args.includes('--append-system-prompt-file'));
  assert.ok(launch.args.includes('--settings'));
});

test('chat.terminal.summarize devuelve el resumen del modelo sin abrir terminal ni mutar el chat; respeta cola y archivado', async t => {
  const seen = [];
  const f = await continuationFixture(t, { summarize: async input => { seen.push(input); return { summary: 'Resumen del modelo', model: 'haiku' }; } });
  const before = await f.rpc('chat.get');
  assert.deepEqual(await f.rpc('chat.terminal.summarize'), { summary: 'Resumen del modelo', model: 'haiku' });
  assert.equal(seen.length, 1);
  assert.deepEqual(seen[0].messages, f.messages);
  assert.equal(seen[0].cwd, f.session.cwd);
  assert.equal(f.launches().length, 0);
  assert.deepEqual(await f.rpc('chat.get'), before);
  await assert.rejects(f.rpc('chat.terminal.summarize', { summary: 'x' }), /Campo desconocido/);
  f.thread.queue = [{ id: 'queued', text: 'en espera' }];
  await assert.rejects(f.rpc('chat.terminal.summarize'), /cola/);
  f.thread.queue.length = 0;
  assert.equal(seen.length, 1);
  await f.stop();
  await f.rpc('chat.terminal.continue', { summary: 'Continuar' });
  await assert.rejects(f.rpc('chat.terminal.summarize'), /ya se continuó/);
  assert.equal(seen.length, 1);
});

test('continuity rejects conversation activity, paused queues, live writers, and native runs', async t => {
  const f = await continuationFixture(t);
  const payload = { summary: 'Continuar' };
  f.host.chats.turns.set(f.ids.nodeId, { pending: new Map([['approval', {}]]) });
  try { await assert.rejects(f.rpc('chat.terminal.continue', payload), /ocupada/); }
  finally { f.host.chats.turns.delete(f.ids.nodeId); }
  f.thread.queue = [{ id: 'queued', text: 'en espera' }];
  assert.match((await f.rpc('chat.terminal.prepare')).blocked, /cola/);
  await assert.rejects(f.rpc('chat.terminal.continue', payload), /cola/);
  f.thread.queue.length = 0;
  await f.host.invoke('terminal.write', { sessionId: f.session.id, data: 'sleep 30\n' });
  await assert.rejects(f.rpc('chat.terminal.continue', payload), /terminal activa/);
  await f.stop();
  f.catalog([{ id: 'active', kind: 'task', status: 'running', location: { path: f.session.cwd } }]);
  await assert.rejects(f.rpc('chat.terminal.continue', payload), /ejecución de Phantom activa/);
  assert.equal(f.launches().length, 0);
  assert.deepEqual((await f.rpc('chat.get')).messages, f.messages);
});

test('continuity rechecks native writers before publishing a target', async t => {
  const f = await continuationFixture(t);
  await f.stop();
  let reads = 0;
  f.catalog(() => ++reads === 1 ? [] : [{ id: 'late-run', kind: 'task', status: 'running', location: { path: f.session.cwd } }]);
  await assert.rejects(f.rpc('chat.terminal.continue', { summary: 'Debe esperar al escritor' }), /ejecución de Phantom activa/);
  assert.ok(reads >= 2);
  assert.equal(f.host.store.getWorkspace(f.ids.workspaceId).nodes.length, 1);
  assert.equal((await f.rpc('chat.get')).meta.terminalContinuation, undefined);
  assert.equal(f.host.terminals.live.size, 0);
});

test('removing a chat makes the node unavailable before asynchronous cleanup', async t => {
  const f = await continuationFixture(t);
  await f.stop();
  const removed = f.host.invoke('node.remove', { workspaceId: f.ids.workspaceId, id: f.ids.nodeId });
  const continued = f.rpc('chat.terminal.continue', { summary: 'No transferir un chat que se está eliminando' });
  await Promise.all([removed, assert.rejects(continued, /Chat card not found/)]);
  assert.equal(f.launches().length, 0);
});

test('an early Claude exit leaves no continuation; simultaneous retries accept one target', async t => {
  const f = await continuationFixture(t);
  await f.stop();
  const broken = path.join(path.dirname(f.cli), 'broken');
  fs.writeFileSync(broken, '#!/bin/sh\nexit 42\n', { mode: 0o700 });
  await f.host.invoke('settings.update', { patch: { claudePath: broken } });
  await assert.rejects(f.rpc('chat.terminal.continue', { summary: 'Intento fallido' }), /arranque/);
  assert.equal(f.host.store.getWorkspace(f.ids.workspaceId).nodes.length, 1);
  assert.equal((await f.rpc('chat.get')).meta.terminalContinuation, undefined);
  assert.equal(f.host.chats.terminalPending.size, 0);
  await f.rpc('chat.configure', { permissionMode: 'auto' });
  await f.host.invoke('settings.update', { patch: { claudePath: f.cli } });
  const results = await Promise.all(['Primero', 'Segundo'].map(summary => f.rpc('chat.terminal.continue', { summary })));
  assert.deepEqual(results[0], results[1]);
  assert.deepEqual(await f.rpc('chat.terminal.continue', { summary: 'Reintento' }), results[0]);
  assert.equal(f.launches().length, 1);
  assert.equal((await f.rpc('chat.get')).meta.terminalContinuation.summary, 'Primero');
});

test('continuation rejects renderer paths, invalid summaries, and unsupported providers without fallback', async t => {
  const f = await continuationFixture(t);
  for (const summary of [undefined, '  ', 'x'.repeat(32769)]) {
    await assert.rejects(f.rpc('chat.terminal.continue', { summary }), /resumen/);
  }
  await assert.rejects(f.rpc('chat.terminal.continue', { cwd: f.repository, summary: 'No acepta directorios' }), /Campo desconocido/);
  const main = await f.rpc('chat.terminal.prepare', { nodeId: `phantom:${f.ids.workspaceId}` });
  assert.match(main.blocked, /principal u orquestadora/);
  await f.host.invoke('providers.configure', { providers: { opencode: { enabled: true } } });
  await f.rpc('chat.configure', { provider: 'opencode' });
  assert.match((await f.rpc('chat.terminal.prepare')).blocked, /no está disponible para este proveedor/);
  await assert.rejects(f.rpc('chat.terminal.continue', { summary: 'No cambiar de cliente' }), /no está disponible para este proveedor/);
  await f.host.invoke('providers.configure', { providers: { opencode: { enabled: false } } });
  await assert.rejects(f.rpc('chat.terminal.continue', { summary: 'No cambiar de cliente' }), /no está habilitado/);
  assert.equal(f.launches().length, 0);
});

test('restart retains the source chat, original receipt, and target context without allowing injection', async t => {
  const f = await continuationFixture(t), summary = 'Revisado: $(no ejecutar), \"comillas\" y línea\nsegunda.';
  await f.stop();
  const result = await f.rpc('chat.terminal.continue', { summary });
  await f.restart();
  const params = { workspaceId: f.ids.workspaceId, id: result.nodeId, patch: { data: { cwd: f.repository, worktree: { path: f.repository }, continuation: { summary: 'inyectado' } } } };
  const target = await f.host.invoke('node.update', params);
  assert.equal(target.data.worktree.path, f.session.cwd);
  assert.equal(target.data.continuation.summary, summary);
  const context = await f.host.invoke('terminal.agent.context', { sessionId: result.sessionId });
  assert.equal(context.cwd, f.session.cwd); assert.equal(context.branch, f.session.worktree.branch);
  assert.equal(context.continuation.id, result.continuationId);
  assert.equal(context.continuation.summary, summary);
  assert.deepEqual(context.continuation.from, { ...f.ids, cwd: context.cwd, branch: context.branch, title: 'Chat original', provider: 'claude', providerSessionId: 'provider-source' });
  const chat = await f.rpc('chat.get');
  assert.deepEqual(chat.messages, f.messages);
  assert.deepEqual(chat.meta.terminalContinuation, { status: 'done', nodeId: result.nodeId, sessionId: result.sessionId, summary });
  await assert.rejects(f.rpc('chat.send', { text: 'No crear otro escritor' }), /solo lectura/);
  await assert.rejects(f.rpc('chat.queue.send'), /solo lectura/);
  await assert.rejects(f.rpc('chat.clear'), /solo lectura/);
  await assert.rejects(f.rpc('terminal.create'), /no puede abrir otra terminal/);
  assert.deepEqual(await f.rpc('chat.terminal.continue', { summary }), result);
  const relaunched = await f.host.invoke('terminal.create', { workspaceId: result.workspaceId, nodeId: result.nodeId, cols: 80, rows: 24 });
  assert.equal(relaunched.session.cwd, context.cwd);
  assert.equal(relaunched.session.worktree.branch, context.branch);
});

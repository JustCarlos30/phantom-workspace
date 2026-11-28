import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHost } from '../host/server.mjs';
import { sweepTerminalWorktrees } from '../host/worktrees.mjs';

const git = (cwd, ...args) => execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8' }).trim();
const commit = (cwd, message) => git(cwd, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@localhost', 'commit', '-m', message);
const hasBranch = (repository, branch) => git(repository, 'branch', '--list', branch) !== '';

async function fixture(t, prefix) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const repository = path.join(root, 'repository'), dataDir = path.join(root, 'state');
  fs.mkdirSync(repository);
  git(repository, 'init', '-b', 'main');
  fs.writeFileSync(path.join(repository, 'tracked.txt'), 'committed\n');
  fs.writeFileSync(path.join(repository, '.gitignore'), 'node_modules/\n');
  git(repository, 'add', '.');
  commit(repository, 'Fixture base');
  const host = await createHost({ dataDir, handleIntegration: () => ({ handled: false }) });
  t.after(async () => { await host.close(); fs.rmSync(root, { recursive: true, force: true }); });
  const workspace = await host.invoke('workspace.open', { path: repository });
  const create = async () => {
    const created = await host.invoke('terminal.create', { workspaceId: workspace.id, shell: '/bin/sh' });
    await host.invoke('terminal.stop', { sessionId: created.session.id }).catch(() => {});
    return created;
  };
  return { root, repository, dataDir, host, workspace, create };
}

test('closing a clean terminal without own commits removes its worktree and branch', async t => {
  const { repository, host, workspace, create } = await fixture(t, 'phantom-release-clean-');
  const { node, session } = await create();
  const branch = `phantom/terminal-${node.id}`;
  assert.equal(session.worktree.branch, branch);
  const closed = await host.invoke('terminal.close', { workspaceId: workspace.id, nodeId: node.id });
  assert.equal(closed.ok, true);
  assert.equal(closed.worktree.status, 'removed');
  assert.equal(fs.existsSync(session.cwd), false);
  assert.equal(hasBranch(repository, branch), false);
});

test('uncommitted changes keep the worktree, branch and file intact', async t => {
  const { repository, host, workspace, create } = await fixture(t, 'phantom-release-dirty-');
  const { node, session } = await create();
  fs.writeFileSync(path.join(session.cwd, 'tracked.txt'), 'unsaved\n');
  const closed = await host.invoke('terminal.close', { workspaceId: workspace.id, nodeId: node.id });
  assert.deepEqual(closed.worktree, { status: 'kept', reason: 'changes' });
  assert.equal(fs.readFileSync(path.join(session.cwd, 'tracked.txt'), 'utf8'), 'unsaved\n');
  assert.equal(hasBranch(repository, session.worktree.branch), true);
});

test('an unmerged commit keeps the worktree until the branch is merged, then the sweep frees it', async t => {
  const { repository, dataDir, host, workspace, create } = await fixture(t, 'phantom-release-unmerged-');
  const { node, session } = await create();
  fs.writeFileSync(path.join(session.cwd, 'feature.txt'), 'feature\n');
  git(session.cwd, 'add', 'feature.txt');
  commit(session.cwd, 'Own work');
  const closed = await host.invoke('terminal.close', { workspaceId: workspace.id, nodeId: node.id });
  assert.deepEqual(closed.worktree, { status: 'kept', reason: 'unmerged' });
  assert.equal(fs.existsSync(path.join(session.cwd, 'feature.txt')), true);
  git(repository, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@localhost', 'merge', '--no-edit', session.worktree.branch);
  const results = await sweepTerminalWorktrees({ dir: dataDir }, host.store.getWorkspace(workspace.id));
  assert.equal(results.find(r => r.branch === session.worktree.branch)?.status, 'removed');
  assert.equal(fs.existsSync(session.cwd), false);
  assert.equal(hasBranch(repository, session.worktree.branch), false);
  assert.equal(fs.readFileSync(path.join(repository, 'feature.txt'), 'utf8'), 'feature\n');
});

test('a detached HEAD with an own commit keeps the worktree as unmerged', async t => {
  const { host, workspace, create } = await fixture(t, 'phantom-release-detached-');
  const { node, session } = await create();
  git(session.cwd, 'checkout', '--detach');
  fs.writeFileSync(path.join(session.cwd, 'detached.txt'), 'detached\n');
  git(session.cwd, 'add', 'detached.txt');
  commit(session.cwd, 'Detached work');
  const closed = await host.invoke('terminal.close', { workspaceId: workspace.id, nodeId: node.id });
  assert.deepEqual(closed.worktree, { status: 'kept', reason: 'unmerged' });
  assert.equal(fs.existsSync(path.join(session.cwd, 'detached.txt')), true);
});

test('a worktree switched to another branch with an unmerged commit is kept', async t => {
  const { host, workspace, create } = await fixture(t, 'phantom-release-otherbranch-');
  const { node, session } = await create();
  git(session.cwd, 'checkout', '-b', 'other-work');
  fs.writeFileSync(path.join(session.cwd, 'other.txt'), 'other\n');
  git(session.cwd, 'add', 'other.txt');
  commit(session.cwd, 'Other branch work');
  const closed = await host.invoke('terminal.close', { workspaceId: workspace.id, nodeId: node.id });
  assert.deepEqual(closed.worktree, { status: 'kept', reason: 'unmerged' });
  assert.equal(fs.existsSync(session.cwd), true);
});

test('the sweep never touches live canvas terminals nor paths outside the workspace worktrees folder', async t => {
  const { root, repository, dataDir, host, workspace, create } = await fixture(t, 'phantom-release-sweep-');
  const { session } = await create();
  const outside = path.join(root, 'outside');
  git(repository, 'worktree', 'add', '-b', 'outside-branch', outside, 'HEAD');
  const results = await sweepTerminalWorktrees({ dir: dataDir }, host.store.getWorkspace(workspace.id));
  assert.deepEqual(results, []);
  assert.equal(fs.existsSync(session.cwd), true);
  assert.equal(hasBranch(repository, session.worktree.branch), true);
  assert.equal(fs.existsSync(outside), true);
  assert.equal(hasBranch(repository, 'outside-branch'), true);
});

test('a worktree with ignored files such as node_modules is removed completely', async t => {
  const { repository, host, workspace, create } = await fixture(t, 'phantom-release-ignored-');
  const { node, session } = await create();
  fs.mkdirSync(path.join(session.cwd, 'node_modules', 'pkg'), { recursive: true });
  fs.writeFileSync(path.join(session.cwd, 'node_modules', 'pkg', 'index.js'), 'module.exports = 1;\n');
  const closed = await host.invoke('terminal.close', { workspaceId: workspace.id, nodeId: node.id });
  assert.equal(closed.worktree.status, 'removed');
  assert.equal(fs.existsSync(session.cwd), false);
  assert.equal(hasBranch(repository, session.worktree.branch), false);
});

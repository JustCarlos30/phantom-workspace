import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { prepareWorktree } from '../host/worktree-setup.mjs';
import { write, readMarker } from './support/worktree-setup-fixture.mjs';

const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd, stdio: 'ignore' });

// Synthetic main checkout + linked worktree; fake npm records calls and creates a module.
function setup(t, { registry = true, lockInWorktree } = {}) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'phantom-clone-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const main = path.join(root, 'main'), cwd = path.join(root, 'wt'), bin = path.join(root, 'bin');
  fs.mkdirSync(main); fs.mkdirSync(bin);
  write(main, 'package.json', { name: 'clone-fixture', version: '1.0.0', private: true });
  write(main, 'package-lock.json', { name: 'clone-fixture', lockfileVersion: 3, packages: {} });
  git(main, 'init', '-q'); git(main, 'add', '.'); git(main, 'commit', '-qm', 'init');
  fs.mkdirSync(path.join(main, 'node_modules/dep'), { recursive: true });
  write(main, 'node_modules/dep/index.js', 'module.exports = 1;');
  fs.symlinkSync('dep', path.join(main, 'node_modules/alias'));
  if (registry) write(main, 'node_modules/.package-lock.json', {});
  git(main, 'worktree', 'add', '-q', cwd);
  if (lockInWorktree) write(cwd, 'package-lock.json', lockInWorktree);
  const npm = path.join(bin, 'npm');
  fs.writeFileSync(npm, '#!/bin/sh\necho x >> "$PWD/npm-calls"\nmkdir -p node_modules/fake\n');
  fs.chmodSync(npm, 0o755);
  return { cwd, main, options: { env: { PATH: `${bin}:${process.env.PATH}` } } };
}
const npmCalled = cwd => fs.existsSync(path.join(cwd, 'npm-calls'));

test('clones node_modules when lock matches and .package-lock.json exists', async t => {
  const { cwd, options } = setup(t);
  const result = await prepareWorktree(cwd, options);
  assert.equal(result.status, 'installed');
  assert.equal(result.via, 'clone');
  assert.equal(npmCalled(cwd), false);
  assert.equal(fs.readFileSync(path.join(cwd, 'node_modules/dep/index.js'), 'utf8'), 'module.exports = 1;');
  assert.equal(fs.lstatSync(path.join(cwd, 'node_modules/alias')).isSymbolicLink(), true);
  const marker = readMarker(cwd);
  assert.equal(marker.state, 'ready');
  assert.ok(marker.inventory.includes('f:dep/index.js'));
  assert.equal((await prepareWorktree(cwd, options)).status, 'reused');
});

test('falls back to npm ci when the lock differs', async t => {
  const { cwd, options } = setup(t, { lockInWorktree: { name: 'clone-fixture', lockfileVersion: 3, packages: {}, extra: 1 } });
  const result = await prepareWorktree(cwd, options);
  assert.equal(result.status, 'installed');
  assert.equal(result.via, undefined);
  assert.equal(npmCalled(cwd), true);
  assert.equal(fs.existsSync(path.join(cwd, 'node_modules/dep')), false);
  assert.equal(readMarker(cwd).state, 'ready');
});

test('falls back to npm ci when main lacks .package-lock.json', async t => {
  const { cwd, options } = setup(t, { registry: false });
  const result = await prepareWorktree(cwd, options);
  assert.equal(result.status, 'installed');
  assert.equal(result.via, undefined);
  assert.equal(npmCalled(cwd), true);
  assert.equal(fs.existsSync(path.join(cwd, 'node_modules/dep')), false);
});

test('cloned worktree has a valid ready marker and inventory', async t => {
  const { cwd, options } = setup(t);
  await prepareWorktree(cwd, options);
  const marker = readMarker(cwd);
  assert.equal(marker.owner, 'phantom-worktree-setup-v1');
  assert.equal(marker.state, 'ready');
  assert.ok(Array.isArray(marker.inventory) && marker.inventory.includes('l:alias'));
});

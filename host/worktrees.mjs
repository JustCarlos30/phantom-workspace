import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { assert, canonicalFolder } from './store.mjs';

import { hostGitEnv } from './merge-guard.mjs';

const execute = promisify(execFile);
async function git(cwd, args) {
  const { stdout } = await execute('git', ['-C', cwd, ...args], {
    encoding: 'utf8', timeout: 30000, maxBuffer: 1024 * 1024,
    env: hostGitEnv(),
  });
  return stdout.trim();
}

export async function continuationDirectory(store, workspace, node, sourceNodeId = node.id) {
  const saved = node.data?.worktree;
  assert(saved && !node.data.process && !node.data.main && node.data.role !== 'orchestrator', 'La conversación no tiene un worktree propio; no se puede continuar desde el checkout del proyecto');
  assert(/^[\da-f-]{36}$/i.test(sourceNodeId), 'Identidad de origen inválida');
  const relative = path.join('worktrees', workspace.id, sourceNodeId);
  const expected = path.join(canonicalFolder(store.dir), relative);
  assert([expected, path.join(store.dir, relative)].includes(saved.path) && node.data.cwd === expected && canonicalFolder(expected) === expected && expected !== workspace.canonicalPath,
    'No se pudo comprobar el worktree propio de esta conversación');
  const directory = await readSavedDirectory(canonicalFolder(workspace.canonicalPath || workspace.path), saved);
  assert(directory.cwd === expected && directory.worktree?.branch && directory.worktree.branch === saved.branch,
    'La rama del worktree cambió o no está activa; no se puede continuar de forma segura');
  return directory;
}

async function readSavedDirectory(source, saved) {
  const cwd = canonicalFolder(saved.path);
  const [top, common, originalCommon] = await Promise.all([
    git(cwd, ['rev-parse', '--show-toplevel']),
    git(cwd, ['rev-parse', '--path-format=absolute', '--git-common-dir']),
    git(source, ['rev-parse', '--path-format=absolute', '--git-common-dir']),
  ]);
  assert(canonicalFolder(top) === cwd && canonicalFolder(common) === canonicalFolder(originalCommon), 'El worktree de esta terminal ya no pertenece al repositorio del proyecto.');
  const branch = await git(cwd, ['branch', '--show-current']);
  return { cwd, worktree: { ...saved, branch: branch || null }, worktreeReason: null };
}

export async function prepareTerminalDirectory(store, workspace, node) {
  if (node.data?.process) return { cwd: canonicalFolder(node.data.process.cwd), worktree: null, worktreeReason: 'Proceso lanzado por un agente: usa la carpeta de su sesión' };
  const source = canonicalFolder(workspace.canonicalPath || workspace.path);
  // The orchestrator session integrates in the project checkout itself.
  if (node.data?.role === 'orchestrator') return { cwd: source, worktree: null, worktreeReason: 'Sesión orquestadora: trabaja en el checkout del proyecto' };
  const saved = node.data?.worktree;
  if (saved) return readSavedDirectory(source, saved);
  let inside;
  try { inside = await git(source, ['rev-parse', '--is-inside-work-tree']); }
  catch (error) {
    if (error.code === 'ENOENT') return { cwd: source, worktree: null, worktreeReason: 'Git no está instalado' };
    if (/not a git repository/i.test(error.stderr || '')) return { cwd: source, worktree: null, worktreeReason: 'Carpeta sin repositorio Git' };
    throw error;
  }
  if (inside !== 'true') return { cwd: source, worktree: null, worktreeReason: 'Carpeta sin árbol de trabajo Git' };
  try { await git(source, ['rev-parse', '--verify', 'HEAD^{commit}']); }
  catch (error) {
    if (/needed a single revision|unknown revision|bad revision|not a valid/i.test(error.stderr || '')) return { cwd: source, worktree: null, worktreeReason: 'Repositorio sin commits' };
    throw error;
  }
  // Store outside the repository so creating a terminal doesn't dirty the source.
  const parent = path.join(store.dir, 'worktrees', workspace.id);
  fs.mkdirSync(parent, { recursive: true, mode: 0o700 });
  const cwd = path.join(parent, node.id), branch = `phantom/terminal-${node.id}`;
  await git(source, ['worktree', 'add', '-b', branch, cwd, 'HEAD']);
  return { cwd: canonicalFolder(cwd), worktree: { path: cwd, branch, source, createdAt: new Date().toISOString() }, worktreeReason: null };
}

function realOrResolved(target) {
  try { return fs.realpathSync(target); } catch { return path.resolve(target); }
}

// Frees a closed terminal's worktree only when nothing would be lost: clean, merged, unlocked.
export async function releaseTerminalWorktree(store, workspace, worktree) {
  const branch = worktree?.branch || null;
  const parent = realOrResolved(path.join(store.dir, 'worktrees', workspace.id));
  const target = worktree?.path ? path.join(realOrResolved(path.dirname(path.resolve(worktree.path))), path.basename(worktree.path)) : '';
  const result = (status, reason, extra = {}) => ({ status, reason, path: target || worktree?.path || null, branch, ...extra });
  const relative = target ? path.relative(parent, target) : '';
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) return result('kept', 'foreign');
  try {
    const source = canonicalFolder(worktree.source || workspace.canonicalPath || workspace.path);
    if (!fs.existsSync(target)) {
      await git(source, ['worktree', 'prune']);
    } else {
      for (const name of ['MERGE_HEAD', 'rebase-merge', 'rebase-apply']) {
        if (fs.existsSync(await git(target, ['rev-parse', '--path-format=absolute', '--git-path', name]))) return result('kept', 'changes');
      }
      if (await git(target, ['status', '--porcelain'])) return result('kept', 'changes');
      if (branch && Number(await git(source, ['rev-list', '--count', `HEAD..refs/heads/${branch}`])) > 0) return result('kept', 'unmerged');
      const head = await git(target, ['rev-parse', 'HEAD']);
      if (Number(await git(source, ['rev-list', '--count', `HEAD..${head}`])) > 0) return result('kept', 'unmerged');
      const list = await git(source, ['worktree', 'list', '--porcelain']);
      const entry = list.split(/\n\n+/).find(block => { const line = block.split('\n').find(l => l.startsWith('worktree ')); return line && realOrResolved(line.slice(9)) === realOrResolved(target); });
      if (entry && entry.split('\n').some(l => l === 'locked' || l.startsWith('locked '))) return result('kept', 'locked');
      await git(source, ['worktree', 'remove', target]);
    }
    if (branch) {
      try { await git(source, ['branch', '-d', branch]); }
      catch (error) { return result('removed', 'branch-kept', { message: String(error.stderr || error.message || error).trim() }); }
    }
    return result('removed', 'released');
  } catch (error) {
    return result('kept', 'error', { message: String(error.stderr || error.message || error).trim() });
  }
}

export async function sweepTerminalWorktrees(store, workspace) {
  const parent = path.join(store.dir, 'worktrees', workspace.id);
  let names;
  try { names = fs.readdirSync(parent, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name); }
  catch { return []; }
  const source = canonicalFolder(workspace.canonicalPath || workspace.path);
  let list;
  try { list = await git(source, ['worktree', 'list', '--porcelain']); }
  catch { return []; }
  const branches = new Map();
  for (const block of list.split(/\n\n+/)) {
    const lines = block.split('\n'), wt = lines.find(l => l.startsWith('worktree ')), br = lines.find(l => l.startsWith('branch '));
    if (wt) branches.set(realOrResolved(wt.slice(9)), br ? br.slice(7).replace(/^refs\/heads\//, '') : null);
  }
  const nodes = workspace.nodes || [];
  const ids = new Set(nodes.map(n => n.id));
  const used = new Set(nodes.map(n => n.data?.worktree?.path).filter(Boolean).map(p => realOrResolved(p)));
  const results = [];
  for (const name of names) {
    const full = path.join(parent, name);
    if (ids.has(name) || used.has(realOrResolved(full))) continue;
    results.push(await releaseTerminalWorktree(store, workspace, { path: full, branch: branches.get(realOrResolved(full)) ?? null, source }));
  }
  return results;
}

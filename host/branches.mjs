import fs from 'node:fs';
import path from 'node:path';
import { assert, text, canonicalFolder } from './store.mjs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { git, hostGitEnv } from './merge-guard.mjs';
import { checksFor, runChecks } from './checks.mjs';
import { DISPLAY_TTL } from './merges.mjs';
import { closeBlockedTasks } from '../integrations/phantom.mjs';

const execute = promisify(execFile);

// Ramas: one view of every local branch of the project repository, the worktree
// that holds it, the terminal that owns it and the work it still carries
// (uncommitted files, commits not yet in the base). Git is the only source;
// immutable object queries are briefly cached. Actions are the user's own decisions from the panel:
// they never discard work and never force.
const MAX_FILES = 200, MAX_BRANCHES = 200;
const real = target => { try { return canonicalFolder(target); } catch { return null; } };
const lines = value => value ? value.split('\n').filter(Boolean) : [];
const REMOTE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
// Conflict markers Git writes into a file; a resolved file has none of them at a line start.
const MARKERS = /^(<{7}|>{7})( |$)|^={7}$/m;

function parseWorktrees(output) {
  const trees = []; let tree;
  for (const field of output.split('\0')) {
    if (field.startsWith('worktree ')) { tree = { path: field.slice(9) }; trees.push(tree); }
    else if (!tree) continue;
    else if (field.startsWith('HEAD ')) tree.oid = field.slice(5);
    else if (field.startsWith('branch ')) tree.branch = field.slice(7).replace(/^refs\/heads\//, '');
    else if (field === 'detached') tree.detached = true;
    else if (field.startsWith('prunable')) tree.prunable = true;
    else if (field.startsWith('locked')) tree.locked = true;
  }
  return trees;
}
function parseStatus(output) {
  const entries = output.split('\0'), changes = [];
  for (let i = 0; i < entries.length; i++) {
    if (!entries[i]) continue;
    const status = entries[i].slice(0, 2), item = { status, path: entries[i].slice(3) };
    if (/[RC]/.test(status)) item.originalPath = entries[++i];
    changes.push(item);
  }
  return changes;
}
const summarizeChanges = changes => changes.reduce((counts, change) => {
  counts[change.status] = (counts[change.status] || 0) + 1;
  return counts;
}, {});
// git() trims stdout, which would eat the first status column (" M path"); read this one raw.
async function readStatus(cwd) {
  const { stdout } = await execute('git', ['-C', cwd, '--no-optional-locks', 'status', '--porcelain=v1', '-z', '--untracked-files=normal'], { encoding: 'utf8', timeout: 30000, maxBuffer: 8 * 1024 * 1024, env: hostGitEnv() });
  return parseStatus(stdout);
}
const status = readStatus;

// Unsaved files whose content is already byte-identical in the base: the worktree
// is only out of date there, nothing would be lost. Deletions count when the base lacks the path too.
async function markInBase(source, baseOid, tree, changes, git) {
  if (!changes.length) return;
  const listed = await git(source, ['--literal-pathspecs', 'ls-tree', '-r', '-z', baseOid, '--', ...changes.map(change => change.path)]);
  const blobs = new Map(listed.split('\0').filter(Boolean).map(entry => { const tab = entry.indexOf('\t'); return [entry.slice(tab + 1), entry.slice(0, tab).split(' ')[2]]; }));
  const files = changes.filter(change => { try { return fs.statSync(path.join(tree, change.path)).isFile(); } catch { return false; } });
  const hashes = files.length ? lines(await git(tree, ['hash-object', '--', ...files.map(change => change.path)])) : [];
  const own = new Map(files.map((change, index) => [change.path, hashes[index]]));
  for (const change of changes) change.inBase = own.has(change.path) ? own.get(change.path) === blobs.get(change.path) : /D/.test(change.status) && !blobs.has(change.path);
}

export class Branches {
  constructor({ store, terminals, mutate, merges }) { Object.assign(this, { store, terminals, mutate, merges }); }
  live(nodeId) { return this.terminals.sessions.some(s => s.nodeId === nodeId && s.status === 'running'); }

  async repository(w) {
    const base = await this.merges.base(w);
    const [refs, trees] = await Promise.all([
      git(base.source, ['for-each-ref', '--format=%(refname:short)%00%(objectname)%00%(committerdate:iso-strict)%00%(authorname)%00%(subject)', 'refs/heads/']),
      git(base.source, ['worktree', 'list', '--porcelain', '-z']).then(parseWorktrees),
    ]);
    const branches = lines(refs).slice(0, MAX_BRANCHES).map(line => { const [name, oid, at, author, subject] = line.split('\0'); return { name, oid, last: { at, author, subject } }; });
    return { base, branches, trees };
  }

  overview(w) {
    // Only what shapes the result: terminal nodes' branch/card facts, the integration queue and session states.
    const nodes = w.nodes.filter(n => n.type === 'terminal').map(n => [n.id, n.title, n.data?.role, n.data?.worktree?.branch, n.data?.agent?.step, n.data?.agent?.status, n.data?.agent?.cardId, n.data?.agent?.cardTitle]);
    const key = ['branch.overview', w.id, nodes, Boolean(w.integration?.enabled), w.integration?.checks, w.integration?.queue ?? [], this.terminals.sessions.map(({ nodeId, status }) => [nodeId, status])];
    return this.merges.polling.read(JSON.stringify(key), () => this.readOverview(w), DISPLAY_TTL);
  }
  readStatus(cwd) { return readStatus(cwd); }
  async readOverview(w) {
    const git = (cwd, args) => this.merges.polling.git(cwd, args);
    const status = cwd => this.merges.polling.read(JSON.stringify(['status', cwd]), () => this.merges.polling.limit(() => this.readStatus(cwd)), DISPLAY_TTL);
    const detachedStatus = tree => this.merges.polling.readDetached(JSON.stringify(['status', tree.path, tree.oid ?? null]), () => this.merges.polling.limit(() => this.readStatus(tree.path)));
    const result = { available: false, base: null, branches: [], observedAt: new Date().toISOString() };
    let repository;
    try { repository = await this.repository(w); } catch (error) { return { ...result, reason: error.message }; }
    const { base, branches, trees } = repository;
    const live = id => this.terminals.sessions.some(s => s.nodeId === id && s.status === 'running');
    const nodes = w.nodes.filter(n => n.type === 'terminal');
    const open = new Map((w.integration?.queue ?? []).filter(item => ['queued', 'merging', 'conflict', 'failed'].includes(item.status)).map(item => [item.branch, item]));
    const rows = await Promise.all(branches.map(async branch => {
      const tree = trees.find(item => item.branch === branch.name), isBase = branch.name === base.branch;
      const exists = Boolean(tree && !tree.prunable && fs.existsSync(tree.path));
      const node = isBase ? nodes.find(n => n.data?.role === 'orchestrator') : nodes.find(n => n.data?.worktree?.branch === branch.name);
      const row = {
        name: branch.name, oid: branch.oid, isBase, last: branch.last,
        worktree: tree ? { path: tree.path, exists, main: real(tree.path) === base.source, locked: Boolean(tree.locked) } : null,
        terminal: node ? { nodeId: node.id, title: node.title, running: live(node.id), step: node.data.agent?.step ?? '', status: node.data.agent?.status ?? 'idle', cardId: node.data.agent?.cardId || '', cardTitle: node.data.agent?.cardTitle || '' } : null,
        ahead: 0, behind: 0, committed: [], changes: [], changeCount: 0, inBase: 0, conflicts: null, request: open.get(branch.name)?.status ?? null,
      };
      try {
        if (!isBase) {
          [row.behind, row.ahead] = (await git(base.source, ['rev-list', '--left-right', '--count', `${base.oid}...${branch.oid}`])).split(/\s+/).map(Number);
          if (row.ahead) row.committed = lines(await git(base.source, ['diff', '--name-only', `${base.oid}...${branch.oid}`]));
          // Predict the merge without touching any checkout (git >= 2.38). Unknown stays null.
          if (row.ahead && row.behind) row.conflicts = await git(base.source, ['merge-tree', '--write-tree', '--name-only', '--no-messages', base.oid, branch.oid]).then(() => [], error => error.code === 1 ? lines(error.stdout ?? '').slice(1) : null);
          else if (row.ahead) row.conflicts = [];
        }
        if (exists) {
          const changes = await status(tree.path); row.changeCount = changes.length; row.changeSummary = summarizeChanges(changes); row.changes = changes.slice(0, MAX_FILES);
          if (!isBase) { await markInBase(base.source, base.oid, tree.path, row.changes, git); row.inBase = row.changes.filter(change => change.inBase).length; }
        }
      } catch (error) { row.error = error.message.slice(0, 300); }
      return row;
    }));
    // Worktrees without a branch still hold files; show them so nothing stays hidden.
    // Read in parallel (bounded by the polling limit): run artifacts can leave hundreds of them.
    const detached = await Promise.all(trees.filter(item => !item.branch).map(async tree => {
      const exists = !tree.prunable && fs.existsSync(tree.path);
      return { tree, exists, changes: exists ? await detachedStatus(tree).catch(() => []) : [] };
    }));
    for (const { tree, exists, changes } of detached) {
      rows.push({ name: null, oid: tree.oid ?? null, detached: true, isBase: false, last: null, worktree: { path: tree.path, exists, main: real(tree.path) === base.source, locked: Boolean(tree.locked) }, terminal: null, ahead: 0, behind: 0, committed: [], changes: changes.slice(0, MAX_FILES), changeCount: changes.length, changeSummary: summarizeChanges(changes), conflicts: null, request: null });
    }
    // Files touched (committed or not) by more than one branch with pending work: order matters there.
    const touching = new Map();
    const filesOf = row => row.isBase ? [] : [...new Set([...row.committed, ...row.changes.filter(change => !change.inBase).map(change => change.path)])];
    for (const row of rows) for (const file of filesOf(row)) touching.set(file, [...(touching.get(file) ?? []), row]);
    for (const row of rows) {
      row.overlaps = filesOf(row).filter(file => touching.get(file).length > 1).slice(0, 25).map(file => ({ path: file, with: touching.get(file).filter(other => other !== row).map(other => other.terminal?.title || other.name || other.worktree.path) }));
      row.committedCount = row.committed.length; row.committed = row.committed.slice(0, MAX_FILES);
      row.work = row.changeCount ? 'dirty' : row.ahead ? 'ready' : 'none';
    }
    return { ...result, available: true, base: { branch: base.branch, oid: base.oid, path: base.source }, integration: { enabled: Boolean(w.integration?.enabled) }, checks: checksFor(w, base.source), branches: rows };
  }

  // Re-read Git for one branch right before acting on it: the panel may be stale.
  async target(w, name) {
    text(name, 'rama', 512);
    const { base, branches, trees } = await this.repository(w);
    const branch = branches.find(item => item.name === name); assert(branch, `La rama ${name} ya no existe.`);
    const tree = trees.find(item => item.branch === name) ?? null;
    const exists = Boolean(tree && !tree.prunable && fs.existsSync(tree.path));
    const node = w.nodes.find(n => n.type === 'terminal' && n.data?.worktree?.branch === name) ?? null;
    return { base, branch, tree, exists, node, changes: exists ? await status(tree.path) : [] };
  }
  async exclusive(w, fn) {
    assert(!this.merges.running.has(w.id), 'Ya hay una integración en curso en este proyecto.');
    this.merges.running.add(w.id);
    try { return await fn(); } finally { this.merges.running.delete(w.id); }
  }
  // A merge that stopped on conflicts is undone; the caller reports the files.
  async merge(cwd, args) {
    try { await git(cwd, ['merge', ...args], { timeout: 180000 }); return null; }
    catch (error) {
      const conflicts = lines(await git(cwd, ['diff', '--name-only', '--diff-filter=U']).catch(() => ''));
      if (await git(cwd, ['rev-parse', '-q', '--verify', 'MERGE_HEAD']).catch(() => '')) await git(cwd, ['merge', '--abort']);
      if (!conflicts.length) throw error;
      return conflicts.slice(0, 100);
    }
  }

  async handle(method, p) {
    if (method === 'branch.overview') { if (p.fresh) { this.merges.polling.invalidate(); this.merges.polling.invalidateDetached(); } return this.overview(this.store.getWorkspace(p.workspaceId)); }
    this.merges.polling.invalidate(); this.merges.polling.invalidateDetached();
    try { return await this.act(method, p); }
    finally { this.merges.polling.invalidate(); this.merges.polling.invalidateDetached(); }
  }
  async act(method, p) {
    const w = this.store.getWorkspace(p.workspaceId);
    if (method === 'branch.commit') {
      const message = text(p.message, 'mensaje', 500).trim(); assert(!/[\x00-\x1f\x7f]/.test(message), 'El mensaje debe ser una sola línea');
      const { tree, exists, changes } = await this.target(w, p.branch);
      assert(exists, 'Esta rama no tiene un worktree en disco.');
      // A merge left open to resolve here (branch.update with resolve) is concluded by this commit,
      // but only once no file still carries conflict markers.
      const merging = Boolean(await git(tree.path, ['rev-parse', '-q', '--verify', 'MERGE_HEAD']).catch(() => ''));
      if (merging) {
        const pending = lines(await git(tree.path, ['diff', '--name-only', '--diff-filter=U']).catch(() => ''));
        const marked = pending.filter(file => { try { return MARKERS.test(fs.readFileSync(path.join(tree.path, file), 'utf8')); } catch { return false; } });
        assert(!marked.length, `Quedan marcas de conflicto en: ${marked.slice(0, 10).join(', ')}. Resuélvelas antes de guardar.`);
      } else assert(changes.length, 'No hay cambios sin guardar en este worktree.');
      await git(tree.path, ['add', '-A']);
      await git(tree.path, ['commit', '-m', message], { timeout: 120000 });
      return { branch: p.branch, oid: await git(tree.path, ['rev-parse', 'HEAD']), files: changes.length, ...(merging ? { concluded: 'merge' } : {}) };
    }
    if (method === 'branch.integrate') return this.exclusive(w, async () => {
      const { base, branch, node, tree, exists } = await this.target(w, p.branch);
      assert(branch.name !== base.branch, 'Esta es la rama de integración.');
      assert(Number(await git(base.source, ['rev-list', '--count', `${base.oid}..${branch.oid}`])) > 0, `${branch.name} no tiene commits nuevos respecto a ${base.branch}.`);
      assert(!await git(base.source, ['rev-parse', '-q', '--verify', 'MERGE_HEAD']).catch(() => ''), 'El checkout del proyecto tiene un merge sin terminar. Termínalo o abórtalo antes de integrar.');
      // Checks run in the checkout itself: uncommitted edits there would make their verdict meaningless.
      const command = p.checks === false ? '' : checksFor(w, base.source);
      if (command) assert(!await git(base.source, ['status', '--porcelain', '--untracked-files=no']), `El checkout de ${base.branch} tiene cambios sin commitear; los checks no serían fiables. Guárdalos o descártalos antes de integrar.`);
      const conflicts = await this.merge(base.source, ['--no-ff', '--no-edit', '-m', `Integrar ${node?.title || branch.name} (${branch.name})`, branch.oid]);
      if (conflicts) return { status: 'conflict', branch: branch.name, base: base.branch, conflicts };
      let checks = null;
      if (command) {
        const result = await runChecks(base.source, command);
        // A merge that breaks the checks does not stay: --keep never discards local edits.
        if (!result.ok) { await git(base.source, ['reset', '--keep', base.oid]); return { status: 'checks-failed', branch: branch.name, base: base.branch, checks: result }; }
        checks = { command, ok: true, durationMs: result.durationMs };
      }
      const mergedOid = await git(base.source, ['rev-parse', 'HEAD']);
      // A pending Incorporaciones request for exactly this commit is now settled.
      this.mutate(w.id, () => {
        const item = this.store.getWorkspace(w.id).integration?.queue?.find(item => item.branch === branch.name && ['queued', 'conflict', 'failed'].includes(item.status) && item.headOid === branch.oid);
        if (item) Object.assign(item, { status: 'merged', mergedOid, finishedAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
      });
      // The work of that worktree is in the base now: its blocked Phantom tasks stop waiting. Never affects the merge.
      const result = { status: 'merged', branch: branch.name, base: base.branch, mergedOid, checks };
      if (tree && exists) {
        try {
          const context = { workspace: w, getWorkspace: id => this.store.getWorkspace(id), state: this.store.state, dataDir: this.store.dataDir, persist: async () => {} };
          const { closed, failed } = await closeBlockedTasks(context, tree.path);
          result.closedTasks = closed;
          if (failed.length) result.closeErrors = failed;
        } catch (error) { result.closedTasks = []; result.closeErrors = [{ error: error.message }]; }
      }
      return result;
    });
    if (method === 'branch.update') {
      const { base, branch, tree, exists, changes, node } = await this.target(w, p.branch);
      assert(branch.name !== base.branch, 'Esta es la rama de integración.'); assert(exists, 'Esta rama no tiene un worktree en disco.');
      assert(!await git(tree.path, ['rev-parse', '-q', '--verify', 'MERGE_HEAD']).catch(() => ''), 'Este worktree ya tiene un merge sin terminar: resuélvelo y guárdalo, o abórtalo.');
      const [behind, ahead] = (await git(base.source, ['rev-list', '--left-right', '--count', `${base.oid}...${branch.oid}`])).split(/\s+/).map(Number);
      assert(behind > 0, `${branch.name} ya contiene todo ${base.branch}.`);
      // Fast-forward is safe with local edits: Git refuses if it would touch them. A real merge needs a clean tree to be undoable.
      assert(!ahead || !changes.length, 'Guarda primero los cambios de este worktree: actualizar una rama con commits propios necesita el árbol limpio.');
      if (p.resolve === true && ahead) {
        // Leave the conflicts in the worktree for whoever resolves them (branch.commit concludes,
        // branch.abort backs out). Never under a live agent, which would find its tree changed under it.
        assert(!node || !this.live(node.id), `La terminal «${node?.title}» sigue activa en esta rama: que su agente se actualice desde ${base.branch} y resuelva ahí.`);
        try { await git(tree.path, ['merge', '--no-edit', '-m', `Actualizar desde ${base.branch}`, base.oid], { timeout: 180000 }); }
        catch (error) {
          const conflicts = lines(await git(tree.path, ['diff', '--name-only', '--diff-filter=U']).catch(() => ''));
          if (!conflicts.length) { if (await git(tree.path, ['rev-parse', '-q', '--verify', 'MERGE_HEAD']).catch(() => '')) await git(tree.path, ['merge', '--abort']); throw error; }
          return { status: 'resolving', branch: branch.name, base: base.branch, worktree: tree.path, conflicts: conflicts.slice(0, 100) };
        }
        return { status: 'updated', branch: branch.name, base: base.branch, oid: await git(tree.path, ['rev-parse', 'HEAD']) };
      }
      const conflicts = await this.merge(tree.path, ahead ? ['--no-edit', '-m', `Actualizar desde ${base.branch}`, base.oid] : ['--ff-only', base.oid]);
      if (conflicts) return { status: 'conflict', branch: branch.name, base: base.branch, conflicts };
      return { status: 'updated', branch: branch.name, base: base.branch, oid: await git(tree.path, ['rev-parse', 'HEAD']) };
    }
    // Where to work on a branch by hand: its own copy and the command to be on it.
    if (method === 'branch.terminalTarget') {
      const { base, branch, tree, exists } = await this.target(w, p.branch);
      assert(branch.name !== base.branch, 'Esta es la rama de integración; trabaja en el checkout del proyecto.'); assert(exists, 'Esta rama no tiene una copia propia en disco.');
      const quote = value => /^[\w@%+=:,./-]+$/.test(value) ? value : `'${value.replace(/'/g, `'\\''`)}'`;
      return { branch: branch.name, path: tree.path, command: `cd ${quote(tree.path)} && git switch ${quote(branch.name)}` };
    }
    if (method === 'branch.abort') {
      const { base, branch, tree, exists } = await this.target(w, p.branch);
      assert(branch.name !== base.branch, 'El merge del checkout del proyecto se aborta desde su terminal.'); assert(exists, 'Esta rama no tiene un worktree en disco.');
      assert(await git(tree.path, ['rev-parse', '-q', '--verify', 'MERGE_HEAD']).catch(() => ''), 'Este worktree no tiene un merge sin terminar.');
      await git(tree.path, ['merge', '--abort']);
      return { status: 'aborted', branch: branch.name, oid: await git(tree.path, ['rev-parse', 'HEAD']) };
    }
    // Publish a local branch (the base by default) to its remote. Never forced: a remote that moved refuses.
    if (method === 'branch.publish') {
      const base = await this.merges.base(w), name = p.branch === undefined ? base.branch : text(p.branch, 'rama', 512);
      const oid = await git(base.source, ['rev-parse', '-q', '--verify', `refs/heads/${name}^{commit}`]).catch(() => '');
      assert(oid, `La rama ${name} no existe.`);
      const remote = p.remote === undefined ? (await git(base.source, ['config', '--get', `branch.${name}.remote`]).catch(() => '') || 'origin') : text(p.remote, 'remoto', 128);
      assert(REMOTE.test(remote), 'Remoto inválido'); assert(lines(await git(base.source, ['remote'])).includes(remote), `El repositorio no tiene el remoto «${remote}».`);
      await git(base.source, ['push', remote, `refs/heads/${name}:refs/heads/${name}`], { timeout: 180000 });
      return { status: 'published', branch: name, remote, oid };
    }
    if (method === 'branch.remove') {
      const { base, branch, tree, exists, node, changes } = await this.target(w, p.branch);
      assert(branch.name !== base.branch && real(tree?.path ?? '') !== base.source, 'La rama de integración y el checkout del proyecto no se limpian.');
      // A terminal on the canvas keeps working in its worktree: removing it would leave the card without a place to write.
      assert(!node, `Esta rama es de la terminal «${node?.title}» del canvas. Ponla al día desde ${base.branch}, o quita la terminal para poder limpiarla.`);
      assert(!changes.length, 'Este worktree tiene cambios sin guardar. Guárdalos e intégralos antes de limpiar.');
      assert(Number(await git(base.source, ['rev-list', '--count', `${base.oid}..${branch.oid}`])) === 0, `${branch.name} tiene commits que no están en ${base.branch}. Intégrala antes de limpiar.`);
      assert(!tree?.locked, 'El worktree está bloqueado (git worktree lock).');
      // No --force anywhere: Git itself refuses if anything would be lost.
      if (tree) await git(base.source, exists ? ['worktree', 'remove', tree.path] : ['worktree', 'prune']);
      await git(base.source, ['branch', '-d', branch.name]);
      return { status: 'removed', branch: branch.name, worktree: tree?.path ?? null };
    }
    throw new Error(`Unknown method: ${method}`);
  }
}

import { realpath, readdir, stat, readFile, writeFile, mkdir, mkdtemp, rm, rename } from 'node:fs/promises';
import { mkdirSync, chmodSync, writeFileSync, renameSync, rmSync } from 'node:fs';
import { randomUUID, createHash } from 'node:crypto';
import path from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { workspaceRoot, safePath, readBounded, stateHome, externalStatePath, jsonCommand, command, spawnCommand, text, observedAt } from './common.mjs';
import { validatePluginPreferences } from '../shared/plugins.mjs';
import { assertContractAllowed, clientOfEngine, engineOf, executionPolicy, resolveHarnessModel } from '../shared/execution-policy.mjs';
import { summarizeRunHealth } from './run-health.mjs';
import { amendedMaxTokens, amendedMaxTurns, budgetKind } from './run-blockers.mjs';

const PHANTOM_MAX_BUFFER = 64 * 1024 * 1024;
const defaultCLI = fileURLToPath(new URL('../../harness_engineer/bin/phantom.mjs', import.meta.url));
const controllerPreload = fileURLToPath(new URL('../scripts/phantom-fetch.mjs', import.meta.url));
const controllers = new Map(), writes = new Map(), starts = new Map();
const OUTPUT_TAIL = 4096;
const safeOutputId = id => typeof id === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,199}$/.test(id);
function writeOutputFile(dataDir, id, output) {
  const dir = path.join(dataDir, 'controller-output'), file = path.join(dir, `${id}.log`), tmp = `${file}.${randomUUID()}.tmp`;
  mkdirSync(dir, { recursive: true, mode: 0o700 }); chmodSync(dir, 0o700);
  try { writeFileSync(tmp, output, { mode: 0o600, flag: 'wx' }); renameSync(tmp, file); }
  finally { rmSync(tmp, { force: true }); }
}
export function prunePhantomControllers(workspace, live = controllers, dataDir) {
  const items = workspace.phantomControllers;
  if (!Array.isArray(items)) return false;
  const active = item => item.status === 'running' || live.has(item.id);
  const recent = new Set(items.filter(item => !active(item)).sort((a, b) =>
    (Date.parse(b.endedAt ?? b.createdAt) || 0) - (Date.parse(a.endedAt ?? a.createdAt) || 0)).slice(0, 8));
  let changed = false;
  const retained = items.filter(item => active(item) || recent.has(item));
  for (const item of retained) if (!active(item) && typeof item.output === 'string' && item.output.length > OUTPUT_TAIL) {
    if (dataDir && safeOutputId(item.id)) {
      try { writeOutputFile(dataDir, item.id, item.output); item.outputFile = `controller-output/${item.id}.log`; } catch { /* Keep the tail even if the log cannot be written. */ }
    }
    item.output = item.output.slice(-OUTPUT_TAIL); item.truncated = true; changed = true;
  }
  if (retained.length !== items.length) {
    if (dataDir) for (const item of items) if (!retained.includes(item) && item.outputFile && safeOutputId(item.id)) rmSync(path.join(dataDir, 'controller-output', `${item.id}.log`), { force: true });
    workspace.phantomControllers = retained; changed = true;
  }
  return changed;
}
const stable = value => JSON.stringify(value, (_, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v);
const identifier = value => { text(value, 'Phantom ID', 200); if (value.startsWith('-')) throw new Error('Invalid Phantom ID'); return value; };
export async function discoverPhantomCLI(explicit) {
  const candidates = explicit ? [explicit] : process.env.PHANTOM_CLI ? [process.env.PHANTOM_CLI] : [path.join(homedir(), '.local/lib/node_modules/phantom-harness/bin/phantom.mjs'), defaultCLI];
  for (const candidate of candidates) {
    try { const resolved = await realpath(candidate); if ((await stat(resolved)).isFile()) return resolved; } catch { /* Try next installation candidate. */ }
  }
  throw new Error(`Phantom CLI not found. Configure phantomPath or PHANTOM_CLI. Tried: ${candidates.join(', ')}`);
}
function configuration(workspace, context) {
  const config = validatePluginPreferences(workspace.plugins).phantom.config;
  return Object.fromEntries(['phantomPath', 'phantomData', 'model'].map(key => [key, config[key] || context.state?.settings?.[key] || undefined]));
}
const READ_COMMANDS = new Set(['list', 'show', 'events', 'memory-list', 'memory-history', 'skill-list', 'skill-show']);
const READ_CACHE_TTL = 2000, FAMILY_CACHE_TTL = 5000, READ_CACHE_MAX = 500;
const readCache = new Map(), familyCache = new Map();
export function invalidatePhantomReadCache() { readCache.clear(); familyCache.clear(); }
function readCacheMs(context) {
  const value = context?.phantomReadCacheMs ?? process.env.PHANTOM_READ_CACHE_MS;
  // An injected transport (tests) bypasses the cache unless the TTL is set explicitly.
  if ((value === undefined || value === '') && context?.execFile) return 0;
  const ms = value === undefined || value === '' ? READ_CACHE_TTL : Number(value);
  return Number.isFinite(ms) && ms >= 0 ? ms : READ_CACHE_TTL;
}
// In-flight dedupe plus a short TTL. Failures are never kept; invalidation drops pending entries so they are not stored.
function cached(cache, key, ttl, load) {
  const now = Date.now(), hit = cache.get(key);
  if (hit && hit.expires > now) return hit.expires === Infinity ? hit.promise : hit.promise.then(r => ({ value: r.value, at: observedAt() }));
  if (cache.size >= READ_CACHE_MAX) {
    for (const [k, entry] of cache) if (entry.expires <= now) cache.delete(k);
    for (const k of cache.keys()) { if (cache.size < READ_CACHE_MAX) break; cache.delete(k); }
  }
  const entry = { expires: Infinity, promise: undefined };
  entry.promise = Promise.resolve().then(load).then(value => { if (cache.get(key) === entry) entry.expires = Date.now() + ttl; return { value, at: observedAt() }; },
    error => { if (cache.get(key) === entry) cache.delete(key); throw error; });
  cache.delete(key); cache.set(key, entry);
  return entry.promise;
}
async function client(payload, context) {
  const { root, workspace } = await workspaceRoot(context, payload);
  const config = configuration(workspace, context);
  const cli = await discoverPhantomCLI(config.phantomPath);
  const flags = ['--json'];
  const data = config.phantomData;
  const nativeHome = await externalStatePath(data ?? process.env.PHANTOM_HOME ?? path.join(process.env.XDG_STATE_HOME ?? path.join(homedir(), '.local/state'), 'phantom'), root);
  if (data !== undefined) {
    text(data, 'phantomData', 4096);
    // Native Phantom owns this database. Never copy or open it through Store.
    flags.push('--data', nativeHome);
  }
  const run = args => jsonCommand(context, process.execPath, [cli, ...args, ...flags], { cwd: root, maxBuffer: PHANTOM_MAX_BUFFER, timeout: 30000 });
  const call = async args => {
    if (!READ_COMMANDS.has(args[0])) {
      invalidatePhantomReadCache();
      try { return await run(args); } finally { invalidatePhantomReadCache(); }
    }
    const ttl = readCacheMs(context);
    if (!ttl) return run(args);
    const { value, at } = await cached(readCache, stable({ cli, flags, nativeHome, root, args }), ttl, () => run(args));
    handle.readAt = at;
    return structuredClone(value);
  };
  const handle = { root, workspace, cli, flags, call, config, nativeHome, backend: createHash('sha256').update(stable({ root, cli, nativeHome })).digest('hex') };
  return handle;
}
function unavailableReason(error) {
  const reason = error.message.includes('maxBuffer') ? 'el catálogo de Phantom supera el límite de lectura de 64 MiB; archiva o cancela tareas antiguas' : error.killed === true || error.code === 'ETIMEDOUT' ? 'la CLI de Phantom no respondió a tiempo' : error.message;
  return `Phantom unavailable: ${reason}`;
}
export async function phantomStatus(payload, context) {
  await workspaceRoot(context, payload);
  try {
    const c = await client(payload, context);
    // Actually contact the native backend, rather than reporting file presence as health.
    const catalog = await c.call(['list']);
    if (!Array.isArray(catalog)) throw new Error('Phantom returned an invalid catalog');
    let version;
    try { const pkg = JSON.parse(await readFile(path.resolve(path.dirname(c.cli), '../package.json'), 'utf8')); if (typeof pkg.version === 'string') version = pkg.version; } catch { /* Optional package metadata. */ }
    return { available: true, source: 'phantom', cli: c.cli, ...(version ? { version } : {}), observedAt: observedAt() };
  } catch (error) { return { available: false, source: 'phantom', reason: unavailableReason(error), observedAt: observedAt() }; }
}
// Comando para servir `phantom mcp --workspace RAIZ` con la misma CLI y flags del controlador. No lanza procesos;
// null si el plugin está deshabilitado o el backend no está disponible.
export async function phantomMcpLaunch(payload, context) {
  try {
    const { workspace } = await workspaceRoot(context, payload);
    if (!validatePluginPreferences(workspace.plugins).phantom.enabled) return null;
    const c = await client(payload, context);
    return { command: process.execPath, args: [c.cli, 'mcp', '--workspace', c.root, ...c.flags], root: c.root, backend: c.backend };
  } catch { return null; }
}
// Every checkout of this repository, keyed by canonical path, with the branch it holds.
async function family(client, context) {
  const ttl = readCacheMs(context);
  if (!ttl) return loadFamily(client, context);
  const { value: roots } = await cached(familyCache, client.root, ttl === READ_CACHE_TTL ? FAMILY_CACHE_TTL : ttl, () => loadFamily(client, context));
  const copy = new Map([...roots].map(([k, v]) => [k, { ...v }]));
  if (roots.git) copy.git = true;
  return copy;
}
async function loadFamily(client, context) {
  const roots = new Map([[client.root, { path: client.root, branch: null, main: true }]]);
  try {
    const { stdout } = await command(context, 'git', ['--no-optional-locks', 'worktree', 'list', '--porcelain', '-z'], { cwd: client.root });
    roots.git = true;
    let current = null;
    for (const entry of stdout.split('\0')) {
      if (entry.startsWith('worktree ')) {
        current = null;
        try { const real = await realpath(entry.slice(9)); current = roots.get(real) ?? { path: real, branch: null, main: false }; roots.set(real, current); } catch { /* Removed worktree. */ }
      } else if (current && entry.startsWith('branch ')) current.branch = entry.slice(7).replace(/^refs\/heads\//, '');
    }
  } catch { /* A non-Git workspace still has an exact canonical scope. */ }
  return roots;
}
async function scopedTask(raw, client, context) {
  const roots = await family(client, context);
  try { return roots.has(await realpath(raw.contract?.workspace)); } catch { return false; }
}
// Name of the project owning a foreign task, or '' when unknown. Never exposes paths.
async function ownerName(raw, context) {
  try {
    const workspaces = context?.state?.workspaces;
    const list = Array.isArray(workspaces) ? workspaces : workspaces && typeof workspaces === 'object' ? Object.values(workspaces) : [];
    const real = await realpath(raw.contract?.workspace);
    for (const item of list) {
      if (!item || typeof item.name !== 'string') continue;
      let match = false;
      for (const folder of [item.canonicalPath, item.path]) {
        if (typeof folder !== 'string') continue;
        try { if (await realpath(folder) === real) match = true; } catch { /* Missing folder. */ }
      }
      if (!match && typeof item.id === 'string' && item.id && `${real}/`.includes(`/worktrees/${item.id}/`)) match = true;
      if (match) return item.name.replace(/[\u0000-\u001f\u007f-\u009f\p{Zl}\p{Zp}]+/gu, ' ').trim().slice(0, 80).trim();
    }
  } catch { /* Unknown owner. */ }
  return '';
}
export function normalizePhantom(raw, topic) {
  return { id: raw.id ?? raw.ref?.id, title: raw.contract?.goal ?? raw.title ?? raw.description ?? raw.ref?.id ?? raw.id, kind: topic === 'tasks' ? raw.kind : topic === 'memories' ? raw.kind : 'skill', ...(raw.status !== undefined || raw.state !== undefined ? { status: raw.status ?? raw.state } : {}), ...(raw.body ? { body: raw.body } : {}), source: 'phantom', ...(raw.revision !== undefined ? { revision: raw.revision } : raw.ref?.version ? { revision: raw.ref.version } : {}), ...(raw.ref ? { ref: raw.ref } : {}), raw };
}
const landedCache = new Map();
async function list(payload, context, c) {
  const topic = payload.topic;
  if (!['tasks', 'memories', 'skills'].includes(topic)) throw new Error('topic must be tasks, memories, or skills');
  if (payload.query !== undefined && (typeof payload.query !== 'string' || payload.query.length > 500)) throw new Error('Invalid Phantom query');
  const locations = new Map();
  const roots = topic === 'tasks' ? await family(c, context) : undefined;
  let raw = await c.call(topic === 'tasks' ? roots.git ? ['list', '--workspace', c.root, '--scope', 'project'] : ['list'] : [topic === 'memories' ? 'memory-list' : 'skill-list', '--workspace', c.root, ...(topic === 'skills' && payload.allVersions ? ['--all-versions'] : [])]);
  if (!Array.isArray(raw)) throw new Error('Phantom returned an invalid catalog');
  const readAt = c.readAt;
  const resolutions = new Map();
  if (topic === 'tasks') {
    const blocked = raw.filter(item => item.status === 'blocked');
    if (blocked.length) {
      let head = null;
      try { head = (await command(context, 'git', ['--no-optional-locks', 'rev-parse', 'HEAD'], { cwd: c.root })).stdout.trim() || null; } catch { /* Not Git. */ }
      for (const item of blocked) {
        const created = Date.parse(item.createdAt);
        const successor = raw.filter(other => other.id !== item.id && typeof other.contract?.goal === 'string' && other.contract.goal.includes(item.id) && Date.parse(other.createdAt) > created)
          .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];
        const scope = Array.isArray(item.contract?.scope) ? item.contract.scope.filter(entry => typeof entry === 'string' && entry) : [];
        const key = `${item.id}\0${item.updatedAt}\0${head}`;
        let landed = 0;
        if (head && scope.length && item.updatedAt) {
          if (landedCache.has(key)) landed = landedCache.get(key);
          else {
            try {
              landed = Number.parseInt((await command(context, 'git', ['--no-optional-locks', 'rev-list', '--count', `--since=${item.updatedAt}`, 'HEAD', '--', ...scope], { cwd: c.root })).stdout, 10) || 0;
              if (landedCache.size > 2000) landedCache.clear();
              landedCache.set(key, landed);
            } catch { landed = 0; }
          }
        }
        resolutions.set(item, { supersededBy: successor ? { id: successor.id, status: successor.status } : null, landed });
      }
    }
    const filtered = [];
    for (const item of raw) { try { const home = roots.get(await realpath(item.contract?.workspace)); if (home) { filtered.push(item); locations.set(item, home); } } catch { /* Not this workspace. */ } }
    raw = filtered;
  }
  const query = (payload.query ?? '').toLowerCase();
  return { available: true, items: raw.map(item => ({ ...normalizePhantom(item, topic), ...(locations.has(item) ? { location: { ...locations.get(item) } } : {}), ...(resolutions.has(item) ? { resolution: resolutions.get(item) } : {}) })).filter(item => !query || `${item.title}\n${item.body ?? ''}\n${item.id}`.toLowerCase().includes(query)), ...(topic === 'tasks' ? { controllers: (c.workspace.phantomControllers || []).filter(controller => controller.backend === c.backend && raw.some(task => task.id === controller.taskId)).map(controller => ({ ...controller })) } : {}), observedAt: readAt ?? observedAt() };
}
function activityReason(raw) {
  if (!raw.startsWith('El motor reportó un error:')) return raw;
  try {
    const error = JSON.parse(raw.slice('El motor reportó un error:'.length).trim());
    const data = error.data ?? error;
    let body = data.responseBody ?? error.responseBody;
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = null; } }
    const message = [data.message, body?.detail, error.error?.message, error.message].find(value => typeof value === 'string' && value.trim());
    const status = data.statusCode ?? error.statusCode;
    const retryable = data.isRetryable ?? error.isRetryable;
    const meta = [Number.isInteger(status) ? `HTTP ${status}` : null, retryable === false ? 'no reintentable' : null].filter(Boolean);
    return message ? `${message.slice(0, 500)}${meta.length ? ` (${meta.join(', ')})` : ''}` : 'El motor reportó un error';
  } catch { return raw; }
}
async function events(payload, context, c) {
  if (payload.view !== undefined && !['activity', 'health'].includes(payload.view)) throw new Error('Invalid Phantom events view');
  // Authorize the canonical task before invoking the CLI event reader. In
  // particular, never fetch a foreign task's events and filter them afterwards.
  const task = await detail({ topic: 'tasks', id: payload.id }, context, c);
  if (task.id !== payload.id) throw new Error('Phantom task ID mismatch');
  const result = await c.call(['events', payload.id]);
  if (!Array.isArray(result)) throw new Error('Phantom returned invalid events');
  if (payload.view === 'health') return summarizeRunHealth(result, Date.now());
  if (payload.view === 'activity') {
    const checks = (task.contract ?? task.raw?.contract)?.checks ?? [];
    const grouped = new Map();
    for (const event of result) {
      if (!event.run_id) continue;
      if (!grouped.has(event.run_id)) grouped.set(event.run_id, []);
      grouped.get(event.run_id).push(event);
    }
    let model = null;
    const runs = [...grouped].map(([runId, events], index) => {
      const steps = new Map(), processes = new Map();
      let admitted = false, stopped = false, verifying = false, baseline = 0, round = 0, reason = null, reasonRaw = null, verification = null;
      model = null;
      for (const event of events) {
       const data = event.data || {};
       if (event.type === 'preflight.admitted') admitted = true;
       if (event.type === 'run.error' || event.type === 'task.blocked') {
         if (typeof data.reason === 'string' && data.reason) { reason = activityReason(data.reason); reasonRaw = data.reason.slice(0, 2000); }
         stopped = true;
       }
       if (event.type === 'task.verifying') { verifying = true; verification = null; }
       if (event.type === 'process.intended' && data.kind === 'check' && data.id) {
         if (verifying) {
           if (!verification) { verification = { steps: new Map() }; steps.set(`verification-${round}`, verification); }
           const step = { id: data.id, tool: 'verify', target: checks[verification.steps.size % checks.length]?.name || `Check ${verification.steps.size + 1}`, status: 'running', at: event.at };
           verification.steps.set(data.id, step);
         } else if (!admitted && !stopped) {
           const name = checks[baseline % checks.length]?.name || `Check ${baseline + 1}`;
           baseline++;
           const step = { id: data.id, tool: 'check', target: name, status: 'running', at: event.at };
           steps.set(data.id, step); processes.set(data.id, step);
         }
       }
       if (event.type === 'process.exited' && processes.has(data.id)) processes.get(data.id).status = data.code === 0 ? 'done' : 'error';
       if (event.type === 'verification.recorded') {
         if (!verification) { verification = { steps: new Map() }; steps.set(`verification-${round}`, verification); }
         verification.steps = new Map((data.checks || []).map((check, i) => [`verify-${data.round ?? round}-${i}`, { id: `verify-${data.round ?? round}-${i}`, tool: 'verify', target: check.name || `Check ${i + 1}`, status: check.passed ? 'done' : 'error', at: event.at }]));
         round++; verification = null;
       }
      if (event.type === 'model.requested') model = data.model;
      if (!['action.intended', 'action.observed'].includes(event.type) || !data.callID) continue;
      const previous = steps.get(data.callID), args = data.args || {}, tool = data.tool || previous?.tool || '';
      let target = args.pattern ? `${args.pattern}${args.path ? ` en ${args.path}` : ''}` : args.path;
      target = args.filePath || target || args.command || args.url || args.description || previous?.target || '';
      if (/^(apply_patch|patch)$/i.test(tool) && typeof args.patchText === 'string') target = [...args.patchText.matchAll(/^\*\*\* (?:Update|Add|Delete) File: (.+)$/gm)].map(match => match[1]).join(', ');
      const observed = event.type === 'action.observed';
      const failed = data.error || data.status === 'error' || data.metadata?.error || data.metadata?.status === 'error' || data.output?.isError || data.output?.error || data.output?.status === 'error';
      steps.set(data.callID, { id: data.callID, tool, target: String(target).slice(0, 240), status: observed ? failed ? 'error' : 'done' : previous?.status || 'running', at: previous?.at ?? event.at });
      }
      const items = [...steps.values()].flatMap(step => step.steps ? [...step.steps.values()] : [step]);
      return { runId, attempt: index + 1, steps: items.slice(-40), reason, reasonRaw, total: items.length };
    });
    const latest = runs.at(-1);
    return { available: true, id: payload.id, source: 'phantom', observedAt: observedAt(), runs, runId: latest?.runId ?? null, model, reason: latest?.reason ?? null, total: latest?.total ?? 0, items: latest?.steps ?? [], truncated: (latest?.total ?? 0) > 40 };
  }
  return { items: result.slice(-100), events: result, id: payload.id, source: 'phantom', observedAt: observedAt(), truncated: result.length > 100 };
}
async function runEvidence(run, c) {
  const unavailable = reason => ({ available: false, reason });
  if (!/^run_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(run.id ?? '')) return unavailable('ID de ejecución no válido para leer evidencia');
  async function read(name, verification = false) {
    try {
      const file = await safePath(c.nativeHome, `artifacts/${run.id}/${name}`);
      const result = await readBounded(file, 2 * 1024 * 1024);
      if (result.truncated) return unavailable('Artefacto supera el límite de 2 MiB; no se muestra parcialmente');
      const value = JSON.parse(result.text), checks = verification ? value?.checks : value;
      if (!Array.isArray(checks) || checks.some(check => !check || typeof check !== 'object' || Array.isArray(check)
        || ['name', 'cwd', 'stdout', 'stderr', 'error', 'reason', 'signal'].some(key => check[key] != null && typeof check[key] !== 'string')
        || ['argv', 'executedArgv'].some(key => check[key] != null && (!Array.isArray(check[key]) || check[key].some(arg => typeof arg !== 'string')))
        || ['passed', 'executed'].some(key => check[key] != null && typeof check[key] !== 'boolean'))) return unavailable('Formato de evidencia desconocido');
      const extra = verification ? { ...(Array.isArray(value.changed) ? { changed: value.changed.filter(item => typeof item === 'string').slice(0, 200) } : {}), ...(typeof value.passed === 'boolean' ? { passed: value.passed } : {}) } : {};
      return { available: true, ...extra, checks: checks.map(check => Object.fromEntries(['name', 'argv', 'executedArgv', 'cwd', 'passed', 'exitCode', 'signal', 'error', 'tests', 'stdout', 'stderr', 'durationMs', 'executed', 'reason'].filter(key => Object.hasOwn(check, key)).map(key => [key, check[key]]))) };
    } catch (error) { return unavailable(error.code === 'ENOENT' ? 'Artefacto no disponible' : `Evidencia no disponible: ${error.message}`); }
  }
  return { baseline: await read('baseline-checks.json'), verification: await Promise.all([0, 1, 2, 3].map(async round => ({ round, ...await read(`verification-${round}.json`, true) }))) };
}
async function runSummary(run, c) {
  const empty = { message: null, files: [], patch: null, patchTruncated: false };
  if (!/^run_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(run.id ?? '')) return empty;
  let names = [];
  try { names = await readdir(await safePath(c.nativeHome, `artifacts/${run.id}`)); } catch { return empty; }
  const latest = pattern => names.map(name => pattern.exec(name)).filter(Boolean).sort((a, b) => Number(b[1]) - Number(a[1]))[0]?.[0];
  const summary = { ...empty };
  const response = latest(/^response-(\d+)\.json$/);
  if (response) {
    try {
      const result = await readBounded(await safePath(c.nativeHome, `artifacts/${run.id}/${response}`), 2 * 1024 * 1024);
      if (!result.truncated) {
        const parts = JSON.parse(result.text)?.parts;
        const message = Array.isArray(parts) ? parts.filter(part => part?.type === 'text' && typeof part.text === 'string').map(part => part.text).join('\n') : '';
        if (message) summary.message = message.slice(0, 4000);
      }
    } catch { /* Optional artifact. */ }
  }
  const revision = latest(/^revision-(\d+)$/);
  if (revision) {
    try {
      const result = await readBounded(await safePath(c.nativeHome, `artifacts/${run.id}/${revision}/task.patch`), 2 * 1024 * 1024);
      const files = [];
      let current = null;
      for (const line of result.text.split('\n')) {
        const header = /^diff --git (?:before\/)?.+? (?:after\/)?(.+)$/.exec(line);
        if (line.startsWith('diff --git ') && header) { current = { path: header[1], added: 0, removed: 0, hunk: false }; files.push(current); continue; }
        if (!current) continue;
        if (line.startsWith('@@')) current.hunk = true;
        else if (current.hunk && line.startsWith('+')) current.added++;
        else if (current.hunk && line.startsWith('-')) current.removed++;
      }
      summary.files = files.slice(0, 200).map(({ path: file, added, removed }) => ({ path: file, added, removed }));
      const bytes = Buffer.from(result.text, 'utf8'), limit = 200 * 1024;
      summary.patchTruncated = result.truncated || bytes.length > limit;
      summary.patch = bytes.subarray(0, limit).toString('utf8').replace(/�$/, '');
    } catch { /* Optional artifact. */ }
  }
  return summary;
}
async function detail(payload, context, c) {
  identifier(payload.id);
  if (payload.topic === 'tasks') {
    const raw = await c.call(['show', payload.id]);
    if (raw.id !== payload.id) throw new Error('Phantom task ID mismatch');
    if (!await scopedTask(raw, c, context)) {
      const owner = await ownerName(raw, context);
      throw new Error(`Phantom task belongs to another workspace${owner ? `: ${owner}` : ''}`);
    }
    return raw.run ? { ...raw, run: { ...raw.run, evidence: await runEvidence(raw.run, c), summary: await runSummary(raw.run, c) } } : raw;
  }
  if (payload.topic === 'memories') return c.call(['memory-history', payload.id, '--workspace', c.root]);
  if (payload.topic !== 'skills') throw new Error('Unknown Phantom topic');
  const catalog = await list({ topic: 'skills', allVersions: Boolean(payload.ref) }, context, c);
  const matches = catalog.items.filter(item => item.id === payload.id && (!payload.ref || item.ref.scope === payload.ref.scope && item.ref.version === payload.ref.version && item.ref.sha256 === payload.ref.sha256));
  if (matches.length > 1) throw new Error('Ambiguous skill ID: provide its exact ref');
  const match = matches[0];
  if (!match) throw new Error('Skill reference is not visible in this workspace');
  const raw = await c.call(['skill-show', payload.id, '--version', match.ref.version, ...(match.ref.scope === 'global' ? ['--global'] : ['--workspace', c.root])]);
  if (raw.ref?.sha256 !== match.ref.sha256) throw new Error('Phantom skill reference changed');
  return raw;
}
async function validateInput(payload, c, context) {
  const input = payload.input;
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('input must be a native Phantom object');
  const source = path.resolve(path.dirname(c.cli), '../src');
  if (payload.kind === 'card') {
    if (input.workspace !== undefined && await realpath(input.workspace) !== c.root) throw new Error('Card workspace differs from selected workspace');
    const { contract } = await import(pathToFileURL(path.join(source, 'contract.mjs')));
    const value = contract({ ...input, workspace: c.root });
    if (value.lane !== 'coordinated') throw new Error('A card requires native lane coordinated');
    assertContractAllowed(value, executionPolicy(context?.state?.settings));
    async function checkPaths(spec) {
      for (const file of spec.scope ?? []) await safePath(c.root, file, { missing: true });
      for (const check of spec.checks ?? []) {
        await safePath(c.root, check.cwd ?? '.', { missing: true });
        for (const file of check.protect ?? []) await safePath(c.root, file, { missing: true });
      }
      for (const child of spec.coordination?.children ?? []) await checkPaths(child);
    }
    await checkPaths(value); return value;
  }
  if (payload.kind === 'skill') {
    const { skillManifest } = await import(pathToFileURL(path.join(source, 'skill-format.mjs')));
    const value = skillManifest(input);
    for (const file of [value.bodySource, ...value.resources.map(r => r.source)].filter(Boolean)) await safePath(c.root, file, { missing: true });
    return value;
  }
  if (payload.kind !== 'decision') throw new Error('kind must be card, decision, or skill');
  const allowed = ['key', 'kind', 'title', 'body', 'scope', 'space', 'evidence', 'expiresAt'];
  for (const key of Object.keys(input)) if (!allowed.includes(key)) throw new Error(`Unknown memory field: ${key}`);
  if (input.kind !== undefined && input.kind !== 'decision') throw new Error('Decision input.kind must be decision');
  text(input.key, 'memory.key', 120); text(input.title, 'memory.title', 200); text(input.body, 'memory.body', 6000);
  if (input.scope !== undefined) await safePath(c.root, input.scope, { missing: true });
  if (input.evidence !== undefined && (!Array.isArray(input.evidence) || input.evidence.length > 12)) throw new Error('Invalid memory evidence');
  for (const evidence of input.evidence ?? []) await safePath(c.root, typeof evidence === 'string' ? evidence : evidence?.path);
  return { ...input, kind: 'decision' };
}
async function writeNative(method, payload, context, c) {
  const value = await validateInput(payload, c, context), update = method === 'phantom.update';
  if (update) {
    identifier(payload.id);
    if (payload.kind === 'card') {
      if (payload.replace !== true) throw new Error('Cards are immutable: set replace:true to explicitly create a replacement card');
    } else if (payload.kind === 'decision') {
      if (!Number.isSafeInteger(payload.revision) || payload.revision < 1) throw new Error('Memory update requires the revision read');
    }
  }
  const home = await stateHome(context, c.root), dir = path.join(home, 'integration-writes');
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const operation = stable({ method, backend: c.backend, workspace: c.root, cli: c.cli, flags: c.flags, kind: payload.kind, id: payload.id, revision: payload.revision, ref: payload.ref, replace: payload.replace, value });
  const hash = createHash('sha256').update(operation).digest('hex');
  const key = createHash('sha256').update(payload.idempotencyKey ? `${c.root}:${text(payload.idempotencyKey, 'idempotencyKey', 200)}` : hash).digest('hex');
  const journal = path.join(dir, `${key}.json`);
  if (writes.has(journal)) {
    const running = writes.get(journal);
    if (running.hash !== hash) throw new Error('Idempotency key already used for different input');
    return running.work;
  }
  const work = (async () => {
    let old;
    try { old = JSON.parse(await readFile(journal, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    if (old) {
      if (old.hash !== hash) throw new Error('Idempotency key already used for different input');
      if (old.status === 'completed') return old.result;
      throw new Error('Previous Phantom write has an uncertain outcome; inspect the native catalog before creating another item');
    }
    if (update && payload.kind === 'card') await detail({ topic: 'tasks', id: payload.id }, context, c);
    if (update && payload.kind === 'skill') {
      const previous = await detail({ topic: 'skills', id: payload.id, ref: payload.ref }, context, c);
      if (previous.ref.scope === 'global') throw new Error('Global skills are read-only here; publish a workspace skill explicitly');
      if (value.id !== payload.id || previous.ref.version !== payload.revision || value.version === previous.ref.version) throw new Error('Skill update requires current revision and a new immutable version');
    }
    await writeFile(journal, JSON.stringify({ hash, status: 'pending', createdAt: observedAt() }), { flag: 'wx', mode: 0o600 });
    const temp = await mkdtemp(path.join(dir, 'input-'));
    try {
      const file = path.join(temp, 'input.json'); await writeFile(file, JSON.stringify(value), { mode: 0o600 });
      const args = payload.kind === 'card' ? ['create', file] : payload.kind === 'skill' ? ['skill-publish', file, '--workspace', c.root] : update ? ['memory-edit', payload.id, '--from', file, '--revision', String(payload.revision), '--workspace', c.root] : ['memory-add', file, '--workspace', c.root];
      const raw = await c.call(args);
      const id = raw.id ?? raw.ref?.id;
      if (!id) throw new Error('Phantom write returned no canonical ID; inspect native catalog');
      const result = { id, ...(raw.ref ? { ref: raw.ref } : {}), source: 'phantom', semantic: update ? payload.kind === 'card' ? 'replacement' : payload.kind === 'skill' ? 'new-version' : 'revision' : 'created', ...(update && payload.kind === 'card' ? { replaces: payload.id, relatedRef: { source: 'phantom', topic: 'tasks', id: payload.id } } : {}), raw };
      const staging = `${journal}.${randomUUID()}`;
      await writeFile(staging, JSON.stringify({ hash, status: 'completed', result }), { mode: 0o600 }); await rename(staging, journal);
      return result;
    } finally { await rm(temp, { recursive: true, force: true }); }
  })();
  writes.set(journal, { hash, work });
  try { return await work; } finally { writes.delete(journal); }
}
const AMEND_KEYS = new Set(['workspaceId', 'pluginId', 'id', 'action', 'reason']);
// Widens maxTokens x1.5 (500000 when none) of a blocked/ready task. Only an explicit user click may reach this.
async function amend(payload, context, c) {
  for (const key of Object.keys(payload)) if (!AMEND_KEYS.has(key)) throw new Error(`Unknown amend field: ${key}`);
  identifier(payload.id);
  const reason = typeof payload.reason === 'string' ? payload.reason.trim() : '';
  if (reason.length < 8 || reason.length > 300 || /[\u0000-\u001f\u007f-\u009f]/.test(reason) || reason.startsWith('-')) throw new Error('amend requires a one-line reason (8 to 300 characters)');
  const key = `amend\0${c.root}\0${payload.id}`;
  if (starts.has(key)) return starts.get(key);
  const work = (async () => {
    const task = await detail({ topic: 'tasks', id: payload.id }, context, c);
    if (task.id !== payload.id) throw new Error('Phantom task ID mismatch');
    if (!['blocked', 'ready'].includes(task.status)) throw new Error(`Only a blocked or ready task can be amended (status: ${task.status})`);
    const contract = task.contract ?? task.raw?.contract;
    const current = contract?.budget?.maxTokens;
    const currentTurns = contract?.budget?.maxTurns;
    const positive = value => Number.isInteger(value) && value > 0;
    const kind = budgetKind(task.reason ?? task.blockedReason ?? task.raw?.reason ?? task.raw?.blockedReason);
    if (kind === 'time') throw new Error('El presupuesto de tiempo no se amplía con amend: crea un contrato nuevo con más timeoutMs');
    const turns = kind === 'turns';
    const next = turns ? undefined : amendedMaxTokens(current);
    const nextTurns = turns ? amendedMaxTurns(currentTurns) : undefined;
    const contractRevision = contract?.revision ?? task.revision ?? task.raw?.revision;
    const raw = await c.call(['amend', task.id, ...(turns ? ['--max-turns', String(nextTurns)] : ['--max-tokens', String(next)]), '--reason', reason, ...(!turns && positive(current) ? ['--revision', String(current)] : []), ...(positive(contractRevision) ? ['--contract-revision', String(contractRevision)] : [])]);
    return { id: task.id, action: 'amend', source: 'phantom', expanded: turns ? 'turns' : 'tokens', ...(turns ? { maxTurns: nextTurns, previousMaxTurns: Number.isFinite(currentTurns) ? currentTurns : null } : { maxTokens: next, previousMaxTokens: Number.isFinite(current) ? current : null }), reason, revision: positive(contractRevision) ? contractRevision : null, observedAt: observedAt(), raw };
  })();
  starts.set(key, work);
  try { return await work; } finally { starts.delete(key); }
}
async function control(payload, context, c) {
  if (payload.action === 'amend') return amend(payload, context, c);
  if (payload.action === 'stop' || payload.action === 'cancel') return controlOwned(payload, context, c);
  identifier(payload.id);
  const key = stable({ workspace: c.root, id: payload.id });
  if (starts.has(key)) return starts.get(key);
  const origin = runOrigin(payload, context, c);
  const work = (async () => {
    if (payload.action === 'run') c = await client(payload, context);
    return controlOwned(payload, context, c, origin);
  })().catch(async error => {
    if (payload.action === 'run' && !error.phantomNotified) {
      const descriptor = { id: randomUUID(), kind: 'attempt', taskId: payload.id, workspaceId: c.workspace.id, workspacePath: c.root, ...(c.backend ? { backend: c.backend } : {}), action: 'run', status: 'failed', source: 'phantom', createdAt: observedAt(), endedAt: observedAt(), error: error.message, ...origin };
      c.workspace.phantomControllers ??= []; c.workspace.phantomControllers.push(descriptor);
      prunePhantomControllers(c.workspace, controllers, context.dataDir);
      context.emit?.({ type: 'tool.status', workspaceId: c.workspace.id, id: descriptor.id, status: 'failed', result: { ...descriptor } });
      await context.persist();
    }
    throw error;
  });
  starts.set(key, work);
  try { return await work; } finally { starts.delete(key); }
}
export function runTimeoutMs(settings) {
  const minutes = settings?.phantomRunTimeoutMinutes;
  return Number.isInteger(minutes) && minutes >= 1 && minutes <= 1440 ? minutes * 60000 : 6 * 3600000;
}

function runOrigin(payload, context, c) {
  if (payload.sessionId !== undefined && (typeof payload.sessionId !== 'string' || !payload.sessionId || payload.sessionId.length > 200 || /[\u0000-\u001f\u007f]/.test(payload.sessionId))) return {};
  const session = (context.sessions ?? []).find(s => s.id === payload.sessionId && s.workspaceId === c.workspace.id);
  const nodeId = session?.nodeId;
  if (typeof nodeId === 'string' && nodeId && (session.status === 'running' || context.chatRunning?.(nodeId))) return { origin: context.chatRunning?.(nodeId) ? { nodeId, via: 'chat' } : { nodeId } };
  return payload.main === true && context.chatRunning?.(`phantom:${c.workspace.id}`) ? { origin: { nodeId: `phantom:${c.workspace.id}`, via: 'chat' } } : {};
}

async function controlOwned(payload, context, c, originInfo = runOrigin(payload, context, c)) {
  if (payload.action === 'stop') {
    const owned = [...controllers.values()].find(p => p.descriptor.workspaceId === c.workspace.id && p.descriptor.backend === c.backend && (p.descriptor.id === payload.id || p.descriptor.taskId === payload.id) && p.descriptor.status === 'running');
    if (!owned) throw new Error('No active controller owned by this host for that task');
    if (!owned.child.kill('SIGINT')) throw new Error('Controller could not be interrupted');
    owned.descriptor.stopRequested = true;
    return { ...owned.descriptor, stopRequested: true };
  }
  if (!['run', 'cancel', 'recover', 'verify'].includes(payload.action)) throw new Error('Unknown Phantom control action');
  const task = await detail({ topic: 'tasks', id: payload.id }, context, c);
  if (payload.action === 'cancel') return c.call(['cancel', task.id]);
  if (payload.action === 'run') {
    // Host-side policy: the immutable contract is never rewritten, but a model of a disabled engine anywhere in it blocks the run even when the payload is allowed.
    const policy = executionPolicy(context.state?.settings);
    assertContractAllowed(task.contract ?? task.raw?.contract, policy);
    const resolved = resolveHarnessModel(payload.model, task.contract ?? task.raw?.contract, c.config.model, policy);
    payload = { ...payload, model: resolved.model, modelSource: resolved.source }; text(payload.model, 'model', 200);
  }
  const engine = payload.action === 'run' ? engineOf(payload.model) : null;
  const active = [...controllers.values()].find(p => p.descriptor.workspaceId === c.workspace.id && p.descriptor.backend === c.backend && p.descriptor.taskId === task.id && p.descriptor.status === 'running');
  if (active) return active.descriptor;
  const sid = payload.sessionId;
  const nodeId = typeof sid === 'string' && sid.length > 0 && sid.length <= 200 && !/[\u0000-\u001f\u007f]/.test(sid)
    ? (context.sessions ?? []).find(s => s.id === sid && (s.status === 'running' || context.chatRunning?.(s.nodeId)) && s.workspaceId === c.workspace.id)?.nodeId : undefined;
  if (payload.action === 'run' && typeof nodeId === 'string' && nodeId) {
    let own; try { own = context.getWorkspace?.(c.workspace.id)?.nodes?.find(n => n.id === nodeId)?.data?.worktree?.path; } catch {}
    const target = (task.contract ?? task.raw?.contract)?.workspace;
    if (typeof own === 'string' && own && typeof target === 'string' && target && path.resolve(own) !== path.resolve(target)) throw new Error(`El encargo ${task.id} pertenece al worktree ${target}, no al de esta terminal (${own}). Usa handoff para que lo ejecute su worktree.`);
  }
  const { origin } = originInfo;
  const descriptor = { id: randomUUID(), taskId: task.id, workspaceId: c.workspace.id, workspacePath: c.root, backend: c.backend, action: payload.action, status: 'running', source: 'phantom', createdAt: observedAt(), output: '', ...(origin ? { origin } : {}), ...(payload.action === 'run' ? { requestedModel: payload.model, modelSource: payload.modelSource, engine, client: clientOfEngine(engine) } : {}) };
  c.workspace.phantomControllers ??= []; c.workspace.phantomControllers.push(descriptor);
  // Retain descriptors across host restarts; a stale descriptor is never a kill authority.
  for (const old of c.workspace.phantomControllers) if (old !== descriptor && old.status === 'running' && !controllers.has(old.id)) old.status = 'lost';
  prunePhantomControllers(c.workspace, controllers, context.dataDir);
  invalidatePhantomReadCache();
  await context.persist();
  let child;
  try { child = spawnCommand(context, process.execPath, ['--import', controllerPreload, c.cli, payload.action, task.id, ...(payload.action === 'run' ? ['--model', payload.model] : []), ...c.flags], { cwd: c.root, stdio: ['ignore', 'pipe', 'pipe'] }); }
  catch (error) { descriptor.status = 'failed'; descriptor.error = error.message; descriptor.endedAt = observedAt(); error.phantomNotified = true; prunePhantomControllers(c.workspace, controllers, context.dataDir); context.emit?.({ type: 'tool.status', workspaceId: c.workspace.id, id: descriptor.id, status: 'failed', result: { ...descriptor } }); await context.persist(); throw error; }
  descriptor.pid = child.pid;
  controllers.set(descriptor.id, { descriptor, child });
  let bytes = 0, finished = false;
  const emit = event => context.emit?.({ ...event, workspaceId: c.workspace.id, id: descriptor.id });
  let hardTimer;
  const timer = setTimeout(() => {
    descriptor.timeout = true; child.kill('SIGINT');
    hardTimer = setTimeout(() => child.kill('SIGKILL'), 10000); hardTimer.unref?.();
  }, runTimeoutMs(context.state?.settings)); timer.unref?.();
  const output = data => {
    const chunk = Buffer.from(data), remaining = Math.max(0, 1024 * 1024 - bytes); bytes += chunk.length;
    if (remaining) { const text = chunk.subarray(0, remaining).toString(); descriptor.output = (descriptor.output + text).slice(-65536); emit({ type: 'tool.output', data: text }); }
    if (bytes > 1024 * 1024) descriptor.truncated = true;
  };
  const finish = (code, signal, error) => {
    if (finished) return; finished = true; clearTimeout(timer); clearTimeout(hardTimer);
    Object.assign(descriptor, { status: descriptor.stopRequested ? 'stopped' : error || code !== 0 ? 'failed' : 'completed', exitCode: code, signal, endedAt: observedAt(), ...(error || code !== 0 ? { error: error?.message || descriptor.output.trim().slice(-1500) || `Phantom terminó con código ${code ?? 'desconocido'}` } : {}) });
    controllers.delete(descriptor.id);
    invalidatePhantomReadCache();
    prunePhantomControllers(c.workspace, controllers, context.dataDir);
    emit({ type: 'tool.status', status: descriptor.status, result: { ...descriptor } });
    Promise.resolve(context.persist()).catch(() => {});
  };
  child.stdout?.on('data', output); child.stderr?.on('data', output);
  child.once('error', error => finish(null, null, error)); child.once('close', (code, signal) => finish(code, signal));
  emit({ type: 'tool.status', status: 'running', result: { ...descriptor } });
  await context.persist(); return { ...descriptor };
}
export async function phantom(method, payload, context) {
  if (payload.pluginId !== undefined) {
    if (payload.pluginId !== 'phantom') throw new Error('Unknown plugin');
    const { workspace } = await workspaceRoot(context, payload);
    if (['phantom.create', 'phantom.update', 'phantom.control'].includes(method) && !validatePluginPreferences(workspace.plugins).phantom.enabled) throw new Error('Phantom plugin is disabled for this workspace');
  }
  if (method === 'phantom.events' && (typeof payload.id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,199}$/.test(payload.id))) throw new Error('Invalid Phantom ID');
  // Validate topics outside the availability catch; bad API input is not an unavailable backend.
  if (method === 'phantom.list' && !['tasks', 'memories', 'skills'].includes(payload.topic)) throw new Error('topic must be tasks, memories, or skills');
  if (method === 'phantom.list' && payload.query !== undefined && (typeof payload.query !== 'string' || payload.query.length > 500)) throw new Error('Invalid Phantom query');
  if (method === 'phantom.list') {
    await workspaceRoot(context, payload);
    try { return await list(payload, context, await client(payload, context)); }
    catch (error) { return { available: false, items: [], reason: unavailableReason(error), observedAt: observedAt() }; }
  }
  if (method === 'phantom.control' && payload.action === 'run') return control(payload, context, await workspaceRoot(context, payload));
  const c = await client(payload, context);
  if (method === 'phantom.events') return events(payload, context, c);
  if (method === 'phantom.detail') return detail(payload, context, c);
  if (method === 'phantom.controllers') {
    let changed = false;
    let items = (c.workspace.phantomControllers ?? []).filter(item => item.backend === c.backend);
    for (const item of items) if (item.status === 'running' && !controllers.has(item.id)) { item.status = 'lost'; changed = true; }
    changed = prunePhantomControllers(c.workspace, controllers, context.dataDir) || changed;
    items = (c.workspace.phantomControllers ?? []).filter(item => item.backend === c.backend);
    if (changed) await context.persist();
    return { items: structuredClone(items), observedAt: observedAt() };
  }
  if (method === 'phantom.control') return control(payload, context, c);
  return writeNative(method, payload, context, c);
}

// Cancels the blocked tasks (only those) whose contract workspace is exactly this worktree.
export async function closeBlockedTasks(context, worktree) {
  const { workspace } = await workspaceRoot(context, {});
  if (!validatePluginPreferences(workspace.plugins).phantom.enabled) return { closed: [], failed: [], reason: 'Phantom plugin is disabled for this workspace' };
  let c, raw;
  try {
    c = await client({}, context);
    const roots = await family(c, context);
    raw = await c.call(roots.git ? ['list', '--workspace', c.root, '--scope', 'project'] : ['list']);
    if (!Array.isArray(raw)) throw new Error('Phantom returned an invalid catalog');
  } catch (error) { return { closed: [], failed: [], reason: unavailableReason(error) }; }
  const target = await realpath(worktree);
  const closed = [], failed = [];
  for (const task of raw) {
    if (task.status !== 'blocked') continue;
    try { if (await realpath(task.contract?.workspace) !== target) continue; } catch { continue; }
    try { await c.call(['cancel', identifier(task.id)]); closed.push(task.id); }
    catch (error) { failed.push({ id: task.id, error: error.message }); }
  }
  return { closed, failed };
}

export async function shutdownPhantom() {
  for (const { child, descriptor } of controllers.values()) if (descriptor.status === 'running') child.kill('SIGINT');
}

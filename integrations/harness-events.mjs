// Cliente MCP Events (stdio) del harness: suscripción durable a `phantom.task.activity`.
//
// NO es el servidor MCP de Workspace (scripts/phantom-mcp.mjs, shared/workspace-events.mjs):
// aquí Workspace es CLIENTE de un servidor MCP del harness lanzado por stdio.
//
// API
//   const ev = createHarnessEvents({ connection, onEvent, onStatus?, ...opciones });
//   await ev.start();   // resuelve al conectar, ante fallo transitorio inicial, o rechaza si es fatal
//   await ev.stop();    // cancela la suscripción, mata el proceso, no deja timers
//   ev.getStatus();     // { state, mode, lastError, cursor, reconnects, delivered, duplicates }
//   await ev.resetCursor(); // reinicio EXPLÍCITO del cursor (solo detenido); nunca ocurre solo
//
//   connection = { command, args, cwd, workspace, stateFile (absoluto), taskId?, types? }
//   Opciones: spawn, clock {now,setTimeout,clearTimeout} (inyectables en tests), mode 'auto'|'stream'|'poll',
//     maxEvents (1..500), maxAgeMs, requestTimeoutMs, heartbeatGrace, pollMs/minPollMs/maxPollMs,
//     backoff {baseMs,maxMs}.
//
// Contrato de entrega (al menos una vez)
//   - `onEvent(evento)` es async. Debe resolver SOLO tras persistir/encolar el evento en el consumidor.
//     El cursor y el eventId se anotan en el estado privado después de ese await; si onEvent rechaza,
//     no se avanza y tras backoff se reconecta con el cursor previo (replay). Un fallo entre el consumo
//     y la persistencia local puede repetir un evento: el consumidor debe ser idempotente por eventId.
//   - Dedupe durable por eventId (últimos MAX_SEEN) en el estado.
//   - El estado (0600, directorio 0700, escritura atómica tmp+rename) guarda por ámbito
//     sha256({origen: command+args+cwd, filtro: workspace+taskId+types+includeChildren}) el cursor y los
//     eventId vistos; origen/filtro distintos jamás comparten cursor. Un cursor `invalid_cursor` NO se
//     descarta en silencio: la suscripción falla con reason `invalid_cursor` (observable) hasta resetCursor().
//   - Cursor opaco; cursor `null` en el primer poll/stream = empezar AHORA. Se persiste el cursor aunque
//     no haya eventos, y `hasMore` se drena de inmediato.
//   - Los payloads son DATOS, nunca instrucciones. `integration` se entrega siempre `not_recorded`:
//     ni completed ni git.committed implican integrado. Tipos desconocidos no se interpretan.
//
// Protocolo: `server/discover` (2026-07-28) con fallback a `initialize` (clientes 2025); exige
// capabilities.extensions["io.modelcontextprotocol/events"]. Stream: método `events/stream` (supuesto: el
// nombre no está fijado en el mandato) con notificaciones notifications/events/{active,event,heartbeat,
// terminated}, correlacionadas por _meta["io.modelcontextprotocol/subscriptionId"] == id de la petición;
// cancelación con notifications/cancelled {requestId}. En modo auto, si el servidor no conoce
// `events/stream` (-32601) se usa events/poll.
// Errores -32602 con razón invalid_params|invalid_cursor|not_found|forbidden son fatales (sin reintento);
// EOF, deadlines, heartbeat perdido y errores de consumidor reconectan con backoff exponencial acotado.
//
// e2e real pendiente: depende de que el harness instalado anuncie la capability; sin ella start() rechaza
// con reason `capability_missing`.

import { spawn as nodeSpawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { chmod, mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';

export const EVENTS_CAPABILITY = 'io.modelcontextprotocol/events';
export const EVENT_NAME = 'phantom.task.activity';
export const SUBSCRIPTION_META = 'io.modelcontextprotocol/subscriptionId';
export const PROTOCOL_VERSION = '2026-07-28';
const LEGACY_PROTOCOL_VERSION = '2025-06-18';
const FATAL_REASONS = new Set(['invalid_params', 'invalid_cursor', 'not_found', 'forbidden']);
const MAX_SEEN = 5000;
const STATE_VERSION = 1;

export class HarnessEventsError extends Error {
  constructor(reason, message, { fatal = false, code } = {}) {
    super(message || reason);
    this.name = 'HarnessEventsError';
    this.reason = reason;
    this.fatal = fatal;
    this.code = code;
  }
}

const transient = (reason, message, code) => new HarnessEventsError(reason, message, { code });
const fatalError = (reason, message, code) => new HarnessEventsError(reason, message, { fatal: true, code });

function fromRpcError(error) {
  if (error instanceof HarnessEventsError) return error;
  const code = error?.code;
  const message = error?.message || 'error del servidor';
  if (code === -32602) {
    const reason = error?.data?.reason ?? error?.reason;
    return fatalError(FATAL_REASONS.has(reason) ? reason : 'invalid_params', message, code);
  }
  return transient('server_error', message, code);
}

const canonical = (value) => JSON.stringify(value, (_k, v) =>
  v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]]))
    : v);
const sha256 = (value) => createHash('sha256').update(value).digest('hex');
const defaultClock = { now: () => Date.now(), setTimeout: (...a) => setTimeout(...a), clearTimeout: (t) => clearTimeout(t) };

// ---- sesión JSON-RPC por stdio (una línea JSON por mensaje) ----
function openSession({ spawn, connection, onClose, clock }) {
  const child = spawn(connection.command, connection.args, { cwd: connection.cwd, stdio: ['pipe', 'pipe', 'pipe'] });
  const pending = new Map();
  let nextId = 1;
  let closed = false;
  let buffer = '';
  let notify = () => {};

  const failAll = (err) => {
    for (const p of pending.values()) { if (p.timer) clock.clearTimeout(p.timer); p.reject(err); }
    pending.clear();
  };
  const markClosed = (err) => {
    if (closed) return;
    closed = true;
    failAll(err);
    onClose(err);
  };
  const write = (message) => {
    if (closed) throw transient('closed', 'sesión cerrada');
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);
  };

  child.stdin?.on?.('error', () => {});
  child.stderr?.resume?.();
  child.stdout.setEncoding?.('utf8');
  child.on('error', (e) => markClosed(transient('spawn_error', e?.message || 'fallo al lanzar el servidor')));
  child.on('close', () => markClosed(transient('eof', 'el servidor cerró stdio')));
  child.stdout.on('end', () => markClosed(transient('eof', 'el servidor cerró stdout')));
  child.stdout.on('data', (chunk) => {
    buffer += chunk;
    let i;
    while ((i = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, i).trim();
      buffer = buffer.slice(i + 1);
      if (!line) continue;
      let msg;
      try { msg = JSON.parse(line); } catch { continue; }
      if (!msg || typeof msg !== 'object') continue;
      if (msg.method === undefined && msg.id !== undefined) {
        const p = pending.get(msg.id);
        if (!p) continue;
        pending.delete(msg.id);
        if (p.timer) clock.clearTimeout(p.timer);
        if (msg.error) p.reject(msg.error); else p.resolve(msg.result);
      } else if (msg.method !== undefined && msg.id === undefined) {
        notify(msg);
      } else if (msg.method !== undefined) {
        try {
          if (msg.method === 'ping') write({ id: msg.id, result: {} });
          else write({ id: msg.id, error: { code: -32601, message: 'method not found' } });
        } catch { /* sesión cerrada */ }
      }
    }
  });

  const start = (method, params, { timeoutMs = 0 } = {}) => {
    const id = nextId++;
    const promise = new Promise((resolve, reject) => {
      const entry = { resolve, reject, timer: null };
      if (timeoutMs > 0) {
        entry.timer = clock.setTimeout(() => {
          pending.delete(id);
          reject(transient('timeout', `deadline excedido en ${method}`));
        }, timeoutMs);
      }
      pending.set(id, entry);
      try { write({ id, method, params }); } catch (e) { pending.delete(id); if (entry.timer) clock.clearTimeout(entry.timer); reject(e); }
    });
    return { id, promise };
  };

  return {
    start,
    peekId: () => nextId,
    request: (method, params, opts) => start(method, params, opts).promise,
    notify: (method, params) => write({ method, params }),
    setNotificationHandler: (fn) => { notify = fn; },
    get closed() { return closed; },
    // grace: tras cancelar, deja que el servidor salga solo (cierra stdin) y mata si tarda.
    close(grace = false) {
      if (closed) return;
      closed = true;
      failAll(transient('closed', 'sesión cerrada'));
      try { child.stdin?.end?.(); } catch { /* ya cerrado */ }
      if (!grace) { try { child.kill?.('SIGTERM'); } catch { /* ya terminado */ } return; }
      const timer = clock.setTimeout(() => { try { child.kill?.('SIGTERM'); } catch { /* ya terminado */ } }, 300);
      timer?.unref?.();
      child.on('close', () => clock.clearTimeout(timer));
    },
  };
}

function validateConnection(c) {
  if (!c || typeof c !== 'object') throw new TypeError('connection requerido');
  if (typeof c.command !== 'string' || !c.command) throw new TypeError('connection.command requerido');
  if (!Array.isArray(c.args) || c.args.some((a) => typeof a !== 'string')) throw new TypeError('connection.args debe ser string[]');
  if (typeof c.cwd !== 'string' || !c.cwd) throw new TypeError('connection.cwd requerido');
  if (typeof c.workspace !== 'string' || !c.workspace) throw new TypeError('connection.workspace requerido');
  if (typeof c.stateFile !== 'string' || !path.isAbsolute(c.stateFile)) throw new TypeError('connection.stateFile debe ser ruta absoluta');
  if (c.taskId != null && typeof c.taskId !== 'string') throw new TypeError('connection.taskId debe ser string');
  if (c.types != null && (!Array.isArray(c.types) || c.types.some((t) => typeof t !== 'string'))) throw new TypeError('connection.types debe ser string[]');
}

export function createHarnessEvents(options = {}) {
  const { connection, onEvent, onStatus } = options;
  validateConnection(connection);
  if (typeof onEvent !== 'function') throw new TypeError('onEvent requerido');
  const spawn = options.spawn || nodeSpawn;
  const clock = { ...defaultClock, ...(options.clock || {}) };
  const mode = options.mode || 'auto';
  if (!['auto', 'stream', 'poll'].includes(mode)) throw new TypeError('mode inválido');
  const maxEvents = options.maxEvents ?? 100;
  if (!Number.isInteger(maxEvents) || maxEvents < 1 || maxEvents > 500) throw new RangeError('maxEvents debe estar en 1..500');
  const requestTimeoutMs = options.requestTimeoutMs ?? 15000;
  const heartbeatGrace = options.heartbeatGrace ?? 2.5;
  const pollMs = options.pollMs ?? 2000;
  const minPollMs = options.minPollMs ?? 250;
  const maxPollMs = options.maxPollMs ?? 60000;
  const backoffBase = options.backoff?.baseMs ?? 500;
  const backoffMax = options.backoff?.maxMs ?? 30000;

  const args = { workspace: connection.workspace, includeChildren: true };
  if (connection.taskId) args.taskId = connection.taskId;
  if (connection.types?.length) args.types = [...connection.types].sort();
  const origin = { command: connection.command, args: connection.args, cwd: connection.cwd };
  const scopeKey = sha256(canonical({ origin, filter: { name: EVENT_NAME, arguments: args } }));

  let scope = null; // { cursor, seen[] }
  let seenSet = new Set();
  let running = false;
  let stopped = false;
  let loopPromise = null;
  let current = null; // { session, cancel? }
  let failures = 0;
  let pollOnly = false;
  const sleepers = new Set();
  const status = { state: 'idle', mode: null, lastError: null, cursor: null, reconnects: 0, delivered: 0, duplicates: 0, truncated: false };

  const emit = (state, extra = {}) => {
    Object.assign(status, extra, { state, cursor: scope ? scope.cursor : null });
    try { onStatus?.({ ...status }); } catch { /* el observador no afecta la entrega */ }
  };

  // ---- estado privado ----
  async function readStateFile() {
    let raw;
    try { raw = await readFile(connection.stateFile, 'utf8'); } catch (e) {
      if (e.code === 'ENOENT') return { version: STATE_VERSION, scopes: {} };
      throw fatalError('state_unreadable', `no se pudo leer el estado: ${e.message}`);
    }
    let parsed;
    try { parsed = JSON.parse(raw); } catch { throw fatalError('state_corrupt', 'estado ilegible; no se reinicia en silencio'); }
    if (!parsed || parsed.version !== STATE_VERSION || typeof parsed.scopes !== 'object' || !parsed.scopes) {
      throw fatalError('state_corrupt', 'estado con formato inesperado; no se reinicia en silencio');
    }
    return parsed;
  }

  async function persist() {
    const file = await readStateFile();
    file.scopes[scopeKey] = { origin, filter: { name: EVENT_NAME, arguments: args }, cursor: scope.cursor, seen: scope.seen, updatedAt: new Date(clock.now()).toISOString() };
    const dir = path.dirname(connection.stateFile);
    await mkdir(dir, { recursive: true, mode: 0o700 });
    const tmp = `${connection.stateFile}.${process.pid}.${randomBytes(6).toString('hex')}.tmp`;
    try {
      await writeFile(tmp, `${JSON.stringify(file)}\n`, { mode: 0o600 });
      await chmod(tmp, 0o600);
      await rename(tmp, connection.stateFile);
    } catch (e) {
      await unlink(tmp).catch(() => {});
      throw fatalError('state_write_failed', `no se pudo persistir el estado: ${e.message}`);
    }
  }

  async function loadScope() {
    if (scope) return;
    const file = await readStateFile();
    const saved = file.scopes[scopeKey];
    scope = { cursor: typeof saved?.cursor === 'string' ? saved.cursor : null, seen: Array.isArray(saved?.seen) ? saved.seen.filter((s) => typeof s === 'string') : [] };
    seenSet = new Set(scope.seen);
  }

  // ---- entrega ----
  async function deliver(e) {
    if (!e || typeof e.eventId !== 'string' || !e.eventId) throw transient('protocol', 'evento sin eventId');
    if (seenSet.has(e.eventId)) {
      status.duplicates += 1;
    } else if (e.name === undefined || e.name === EVENT_NAME) {
      const d = e.data && typeof e.data === 'object' ? e.data : {};
      await Promise.resolve().then(() => onEvent({
        eventId: e.eventId,
        name: EVENT_NAME,
        timestamp: e.timestamp,
        cursor: typeof e.cursor === 'string' ? e.cursor : null,
        taskId: d.taskId ?? null,
        runId: d.runId ?? null,
        parentTaskId: d.parentTaskId ?? null,
        type: typeof d.type === 'string' ? d.type : null,
        payload: d.payload,
        integration: 'not_recorded',
        data: d,
      })).catch((err) => { throw transient('consumer_error', err?.message || String(err)); });
      status.delivered += 1;
    }
    if (!seenSet.has(e.eventId)) {
      seenSet.add(e.eventId);
      scope.seen.push(e.eventId);
      if (scope.seen.length > MAX_SEEN) for (const old of scope.seen.splice(0, scope.seen.length - MAX_SEEN)) seenSet.delete(old);
    }
    if (typeof e.cursor === 'string') scope.cursor = e.cursor;
    await persist();
    status.cursor = scope.cursor;
  }

  async function adoptCursor(cursor) {
    if (typeof cursor !== 'string' || cursor === scope.cursor) return;
    scope.cursor = cursor;
    await persist();
    status.cursor = cursor;
  }

  const healthy = () => { failures = 0; };

  function sleep(ms) {
    return new Promise((resolve) => {
      const entry = { resolve: null, timer: null };
      entry.resolve = () => { clock.clearTimeout(entry.timer); sleepers.delete(entry); resolve(); };
      entry.timer = clock.setTimeout(entry.resolve, ms);
      sleepers.add(entry);
    });
  }

  // ---- modos ----
  async function pollLoop(session) {
    while (!stopped) {
      const params = { name: EVENT_NAME, arguments: args, cursor: scope.cursor ?? null, maxEvents };
      if (options.maxAgeMs) params.maxAgeMs = options.maxAgeMs;
      const r = await session.request('events/poll', params, { timeoutMs: requestTimeoutMs }).catch((e) => { throw fromRpcError(e); });
      if (!r || r.resultType !== 'complete' || !Array.isArray(r.events)) throw transient('protocol', 'respuesta events/poll inválida');
      healthy();
      if (status.state !== 'connected') { emit('connected'); resolveFirst?.(); }
      for (const e of r.events) { if (stopped) return; await deliver(e); }
      if (r.truncated) emit(status.state, { truncated: true });
      await adoptCursor(r.cursor);
      if (r.hasMore) continue;
      const wait = Number.isFinite(r.nextPollMs) ? r.nextPollMs : pollMs;
      await sleep(Math.min(maxPollMs, Math.max(minPollMs, wait)));
    }
  }

  function streamLoop(session) {
    return new Promise((resolve, reject) => {
      let settled = false;
      let watchdog = null;
      let heartbeatMs = 0;
      let queue = Promise.resolve();
      const finish = (err) => {
        if (settled) return;
        settled = true;
        clock.clearTimeout(watchdog);
        if (current) current.cancel = null;
        if (err) reject(err); else resolve();
      };
      const arm = (ms) => {
        clock.clearTimeout(watchdog);
        watchdog = clock.setTimeout(() => finish(transient('timeout', 'sin actividad/heartbeat dentro del deadline')), ms);
      };
      const params = { name: EVENT_NAME, arguments: args, cursor: scope.cursor ?? null, maxEvents };
      if (options.maxAgeMs) params.maxAgeMs = options.maxAgeMs;

      // el id se fija antes de escribir: un servidor puede responder antes de que start() retorne
      const id = session.peekId();
      session.setNotificationHandler((msg) => {
        const p = msg.params || {};
        if (settled || String(p._meta?.[SUBSCRIPTION_META]) !== String(id)) return;
        if (heartbeatMs) arm(heartbeatMs * heartbeatGrace);
        queue = queue.then(async () => {
          if (settled) return;
          switch (msg.method) {
            case 'notifications/events/active':
              heartbeatMs = Number(p.heartbeatMs) > 0 ? Number(p.heartbeatMs) : 0;
              arm(heartbeatMs ? heartbeatMs * heartbeatGrace : requestTimeoutMs * 4);
              healthy();
              if (p.truncated) status.truncated = true;
              await adoptCursor(p.cursor);
              emit('connected');
              resolveFirst?.();
              break;
            case 'notifications/events/event': await deliver(p); break;
            case 'notifications/events/heartbeat': await adoptCursor(p.cursor); break;
            case 'notifications/events/terminated': finish(fromRpcError(p.error)); break;
            default: break;
          }
        }).catch((err) => finish(err instanceof HarnessEventsError ? err : transient('consumer_error', err?.message || String(err))));
      });

      const started = session.start('events/stream', params);
      arm(requestTimeoutMs);
      started.promise.then(() => finish(transient('stream_ended', 'el servidor terminó el stream')), (e) => finish(fromRpcError(e)));
      if (current) {
        current.cancel = () => {
          try { session.notify('notifications/cancelled', { requestId: id }); } catch { /* sesión cerrada */ }
          finish(null);
        };
      }
    });
  }

  async function handshake(session) {
    let caps;
    try {
      const d = await session.request('server/discover', { protocolVersion: PROTOCOL_VERSION }, { timeoutMs: requestTimeoutMs });
      caps = d?.capabilities;
    } catch (e) {
      if (e?.code !== -32601) throw fromRpcError(e);
      const init = await session.request('initialize', { protocolVersion: LEGACY_PROTOCOL_VERSION, capabilities: {}, clientInfo: { name: 'phantom-workspace', version: '1' } }, { timeoutMs: requestTimeoutMs }).catch((err) => { throw fromRpcError(err); });
      session.notify('notifications/initialized', {});
      caps = init?.capabilities;
    }
    const ext = caps?.extensions?.[EVENTS_CAPABILITY];
    if (ext === undefined || ext === null || ext === false) throw fatalError('capability_missing', `el servidor no anuncia ${EVENTS_CAPABILITY}`);
    const list = await session.request('events/list', {}, { timeoutMs: requestTimeoutMs }).catch((e) => { throw fromRpcError(e); });
    if (Array.isArray(list?.events) && !list.events.some((x) => x?.name === EVENT_NAME)) {
      throw fatalError('capability_missing', `el servidor no publica ${EVENT_NAME}`);
    }
    return typeof ext === 'object' ? ext : {};
  }

  let resolveFirst = null;
  let rejectFirst = null;

  async function runOnce() {
    let closedErr = null;
    const session = openSession({ spawn, connection, clock, onClose: (e) => { closedErr = e; current?.abort?.(e); } });
    current = { session, cancel: null, abort: null };
    try {
      emit('connecting');
      const ext = await handshake(session);
      let useStream = mode === 'stream' || (mode === 'auto' && !pollOnly && ext.stream !== false);
      if (mode === 'poll') useStream = false;
      if (useStream) {
        status.mode = 'stream';
        try { await streamLoop(session); return; } catch (e) {
          if (!(mode === 'auto' && e?.code === -32601)) throw e;
          pollOnly = true;
        }
      }
      status.mode = 'poll';
      await pollLoop(session);
    } catch (e) {
      throw closedErr && !(e instanceof HarnessEventsError) ? closedErr : e;
    } finally {
      current = null;
      session.close();
    }
  }

  async function loop() {
    try {
      await loadScope();
    } catch (e) {
      emit('failed', { lastError: { reason: e.reason, message: e.message } });
      rejectFirst?.(e);
      return;
    }
    while (!stopped) {
      try {
        await runOnce();
        if (stopped) break;
      } catch (raw) {
        if (stopped) break;
        const e = raw instanceof HarnessEventsError ? raw : fromRpcError(raw);
        const lastError = { reason: e.reason, message: e.message, code: e.code };
        if (e.fatal) {
          emit('failed', { lastError });
          rejectFirst?.(e);
          return;
        }
        emit('reconnecting', { lastError });
        resolveFirst?.();
        const delay = Math.min(backoffMax, backoffBase * 2 ** Math.min(failures, 30));
        failures += 1;
        status.reconnects += 1;
        await sleep(delay);
        continue;
      }
      // el servidor terminó limpio sin error: reconecta con replay
      failures += 1;
      await sleep(Math.min(backoffMax, backoffBase * 2 ** Math.min(failures - 1, 30)));
    }
  }

  return {
    start() {
      if (running) return Promise.reject(new Error('ya iniciado'));
      running = true;
      stopped = false;
      status.lastError = null;
      const first = new Promise((resolve, reject) => {
        resolveFirst = () => { resolveFirst = null; rejectFirst = null; resolve({ ...status }); };
        rejectFirst = (e) => { resolveFirst = null; rejectFirst = null; reject(e); };
      });
      loopPromise = loop().finally(() => { running = false; if (!stopped && status.state !== 'failed') emit('stopped'); });
      return first;
    },
    async stop() {
      stopped = true;
      for (const s of [...sleepers]) s.resolve();
      if (current) {
        const graceful = Boolean(current.cancel);
        current.cancel?.();
        current.session.close(graceful);
      }
      if (loopPromise) await loopPromise;
      resolveFirst?.();
      if (status.state !== 'failed') emit('stopped');
    },
    async resetCursor() {
      if (running) throw new Error('detén la suscripción antes de reiniciar el cursor');
      scope = null;
      await loadScope();
      scope.cursor = null;
      await persist();
      status.lastError = null;
      emit('idle');
    },
    getStatus: () => ({ ...status }),
  };
}

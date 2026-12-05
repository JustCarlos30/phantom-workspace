import http from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';

// ADR 0012 §2: los hooks de Claude Code llegan como `type: "http"` a un listener
// en loopback, sin lanzar un proceso por evento. Cada sesión de terminal recibe
// su propio token (PHANTOM_HOOKS_TOKEN); el token identifica la sesión, así que
// un agente nunca puede hablar en nombre de otra terminal.
export const HOOK_EVENTS = Object.freeze(['SessionStart', 'SessionEnd', 'SubagentStart', 'SubagentStop', 'Stop', 'StopFailure',
  'PreToolUse', 'PostToolUse', 'PostToolUseFailure', 'UserPromptSubmit', 'Notification', 'PermissionRequest']);
// Los http hooks son síncronos para Claude: los de observación se contestan `{}`
// al instante y se procesan después; solo PermissionRequest espera una decisión.
export const DECISION_EVENTS = Object.freeze(['PermissionRequest']);
export const HOOKS_MAX_BODY = 1024 * 1024;
const TOKEN = /^Bearer ([A-Za-z0-9_-]{32,128})$/;
const SAMPLES = 1024;

export function createHooksEndpoint({ observe = () => {}, decide = async () => null, onError = () => {}, clock = () => performance.now() } = {}) {
  const tokens = new Map();
  const samples = [];
  const counts = { accepted: 0, rejected: 0, decisions: 0 };
  let server = null, port = null, url = null;

  const issue = sessionId => { const token = randomBytes(32).toString('base64url'); tokens.set(sessionId, Buffer.from(token)); return token; };
  const revoke = sessionId => { tokens.delete(sessionId); };
  function sessionOf(header) {
    const match = TOKEN.exec(typeof header === 'string' ? header : '');
    if (!match) return null;
    const given = Buffer.from(match[1]);
    let found = null;
    // Comparación de tiempo constante contra cada token vivo (como mucho 100 terminales).
    for (const [sessionId, token] of tokens) if (token.length === given.length && timingSafeEqual(token, given)) found = sessionId;
    return found;
  }
  const sample = ms => { samples.push(ms); if (samples.length > SAMPLES) samples.shift(); };
  function reply(res, status, body) {
    if (res.writableEnded || res.destroyed) return;
    const text = JSON.stringify(body ?? {});
    res.writeHead(status, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(text), 'cache-control': 'no-store' });
    res.end(text);
  }
  function reject(res, status, message) { counts.rejected++; reply(res, status, { error: message }); }

  function handle(req, res) {
    const started = clock();
    const route = /^\/hooks\/([A-Za-z]+)$/.exec(req.url ?? '');
    const event = route?.[1];
    // Solo un cliente local que conoce el puerto exacto: nada de DNS rebinding ni páginas web.
    if (req.headers.host !== `127.0.0.1:${port}`) return reject(res, 403, 'Host no permitido');
    if (req.headers.origin !== undefined || req.headers.referer !== undefined) return reject(res, 403, 'Origen no permitido');
    if (req.method !== 'POST' || !HOOK_EVENTS.includes(event)) return reject(res, 404, 'Ruta desconocida');
    const sessionId = sessionOf(req.headers.authorization);
    if (!sessionId) return reject(res, 401, 'Token no válido');
    if (Number(req.headers['content-length'] ?? 0) > HOOKS_MAX_BODY) { reject(res, 413, 'Evento demasiado grande'); req.destroy(); return; }
    const chunks = []; let size = 0, aborted = false;
    req.on('data', chunk => { size += chunk.length; if (size > HOOKS_MAX_BODY) { aborted = true; reject(res, 413, 'Evento demasiado grande'); req.destroy(); return; } chunks.push(chunk); });
    req.on('error', () => {});
    req.on('end', () => {
      if (aborted) return;
      let payload;
      try { payload = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return reject(res, 400, 'JSON no válido'); }
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return reject(res, 400, 'Se esperaba un objeto');
      if (payload.hook_event_name === undefined) payload.hook_event_name = event;
      if (payload.hook_event_name !== event) return reject(res, 400, 'El evento no coincide con la ruta');
      counts.accepted++;
      if (!DECISION_EVENTS.includes(event)) {
        reply(res, 200, {}); sample(clock() - started);
        setImmediate(() => { try { observe(sessionId, payload); } catch (error) { onError(error, { sessionId, event }); } });
        return;
      }
      // La decisión puede esperar a Carlos; si Claude corta la conexión (respondió en el TUI o venció su timeout) se suelta.
      const controller = new AbortController();
      res.on('close', () => { if (!res.writableFinished) controller.abort(); });
      counts.decisions++;
      Promise.resolve().then(() => decide(sessionId, payload, { signal: controller.signal }))
        .then(result => reply(res, 200, result ?? {}), error => { onError(error, { sessionId, event }); reply(res, 200, {}); });
    });
  }

  async function listen(requested = 0) {
    if (server) return url;
    const attempt = value => new Promise((resolve, reject) => {
      const candidate = http.createServer(handle);
      candidate.keepAliveTimeout = 30000; candidate.headersTimeout = 10000; candidate.requestTimeout = 0;
      candidate.once('error', reject);
      candidate.listen(value, '127.0.0.1', () => { candidate.off('error', reject); resolve(candidate); });
    });
    // Un puerto configurado y ocupado cae a uno efímero: los hooks nunca impiden arrancar el host.
    try { server = await attempt(requested); } catch (error) { if (!requested) throw error; server = await attempt(0); }
    server.unref?.();
    port = server.address().port; url = `http://127.0.0.1:${port}`;
    return url;
  }
  async function close() {
    tokens.clear();
    if (!server) return;
    const closing = server; server = null; url = null;
    closing.closeAllConnections?.();
    await new Promise(resolve => closing.close(() => resolve()));
  }
  function stats() {
    const sorted = [...samples].sort((a, b) => a - b), at = q => sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] : null;
    return { ...counts, samples: sorted.length, p50: at(0.5), p95: at(0.95), max: sorted.at(-1) ?? null, sessions: tokens.size };
  }
  return { listen, close, issue, revoke, stats, get url() { return url; }, get port() { return port; } };
}

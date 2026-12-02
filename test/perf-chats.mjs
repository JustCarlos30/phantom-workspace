// Banco sintético de N chats en streaming. Sin red, procesos, UI ni reloj real: el tiempo es virtual (40 ms por paso).
// Uso: node test/perf-chats.mjs [--quick] [--chats N] [--steps N] [--compare A.json B.json]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import { encodeDelta, applyDelta } from '../shared/chat-delta.mjs';
import { createEventHub } from '../src/hooks/eventHub.js';
import { mergeChat } from '../src/hooks/chatState.js';

export const SCHEMA_VERSION = 1;
export const STEP_MS = 40;
const PRESETS = { quick: { chats: 4, steps: 30 }, default: { chats: 20, steps: 150 } };
const LIMITS = { chats: [1, 500], steps: [2, 5000] };
const METRICS = ['encodeApplyMs', 'hubMs', 'mergeMs', 'bytes'];
const tick = () => new Promise(resolve => setImmediate(resolve));
const nsToMs = n => n / 1e6;
const now = () => performance.now();

export function parseArgs(argv) {
  const opts = { quick: false, compare: null };
  const given = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--quick') opts.quick = true;
    else if (a === '--compare') {
      const files = argv.slice(i + 1, i + 3);
      if (files.length !== 2 || files.some(f => f.startsWith('--'))) throw new Error('--compare requiere dos archivos JSON');
      opts.compare = files; i += 2;
    } else if (a === '--chats' || a === '--steps') {
      const key = a.slice(2), raw = argv[++i];
      if (raw === undefined || !/^\d+$/.test(raw)) throw new Error(`${a} requiere un entero`);
      const n = Number(raw), [lo, hi] = LIMITS[key];
      if (n < lo || n > hi) throw new Error(`${a} fuera de rango (${lo}-${hi})`);
      given[key] = n;
    } else throw new Error(`Argumento desconocido: ${a}`);
  }
  return { ...opts, ...(opts.quick ? PRESETS.quick : PRESETS.default), ...given };
}

export function summarize(samples) {
  if (!Array.isArray(samples)) throw new TypeError('samples debe ser un arreglo');
  for (const s of samples) if (typeof s !== 'number' || !Number.isFinite(s)) throw new TypeError('muestra no finita');
  if (!samples.length) return { count: 0, p50: null, p95: null, max: null, min: null, mean: null, reason: 'sin muestras' };
  const sorted = [...samples].sort((a, b) => a - b);
  const rank = p => sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1))];
  return { count: sorted.length, p50: rank(0.5), p95: rank(0.95), max: sorted.at(-1), min: sorted[0], mean: sorted.reduce((a, b) => a + b, 0) / sorted.length };
}

// PRNG determinista (mulberry32) para que dos corridas generen el mismo contenido.
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const WORDS = ['lee', 'archivo', 'cambia', 'prueba', 'función', 'módulo', 'resultado', 'error', 'patrón', 'estado', 'bloque', 'línea'];

// Respuesta que crece: texto que se alarga y herramientas que aparecen y se completan.
function* reply(chatIndex, steps) {
  const r = rng(1000 + chatIndex);
  const parts = [{ type: 'text', text: '' }];
  let toolCount = 0;
  for (let step = 0; step < steps; step++) {
    const last = parts.at(-1);
    if (r() < 0.12) {
      toolCount++;
      parts.push({ type: 'tool', id: `t${toolCount}`, name: 'Read', input: { path: `src/f${toolCount}.js` }, status: 'running' });
      parts.push({ type: 'text', text: '' });
    } else if (last.type === 'text') {
      let add = ''; for (let w = 0, n = 2 + Math.floor(r() * 6); w < n; w++) add += `${WORDS[Math.floor(r() * WORDS.length)]} `;
      last.text += add;
    }
    for (const p of parts) if (p.type === 'tool' && p.status === 'running' && r() < 0.4) { p.status = 'done'; p.output = 'x'.repeat(40 + Math.floor(r() * 200)); }
    yield { id: `m-${chatIndex}`, role: 'assistant', parts: structuredClone(parts) };
  }
}

async function runChat(index, steps, delay) {
  const nodeId = `node-${index}`, provider = 'bench';
  let wireRev = 0, sent = null, bytes = 0, encodeApply = 0, hub = 0, merge = 0, applied = null, applyBase = null;
  let dispatch;
  const events = createEventHub(register => { dispatch = register; return () => {}; });
  let chat = { provider, messages: [], running: true };
  events.subscribe(event => {
    const a = now(); chat = mergeChat(chat, event); merge += now() - a;
  });
  for (const message of reply(index, steps)) {
    const rev = ++wireRev;
    let event;
    if (!sent) {
      event = { type: 'chat.update', nodeId, provider, revision: rev, running: true, messages: [message] };
      applyBase = message;
    } else {
      let a = now(); const delta = encodeDelta(sent, message, rev - 1, rev); encodeApply += now() - a;
      a = now(); applied = applyDelta(applyBase, delta); encodeApply += now() - a;
      if (!applied) throw new Error('applyDelta falló en el banco');
      applyBase = applied;
      event = { type: 'chat.update', nodeId, provider, running: true, delta };
    }
    sent = message;
    bytes += Buffer.byteLength(JSON.stringify(event));
    const a = now(); dispatch(event); hub += now() - a;
    await tick(); // 40 ms virtuales: cede el loop sin esperar tiempo real
  }
  dispatch({ type: 'chat.update', nodeId, provider, running: false, messages: [] });
  return { chat: index, steps, virtualMs: steps * STEP_MS, encodeApplyMs: encodeApply, hubMs: hub, mergeMs: merge, bytes, finalMessages: chat.messages.length };
}

export async function runBenchmark(options = {}) {
  const opts = { ...PRESETS.default, ...options };
  const started = new Date();
  const delay = monitorEventLoopDelay({ resolution: 10 });
  const perChat = [];
  delay.enable();
  const cpu0 = process.cpuUsage(), wall0 = now();
  // Los chats avanzan intercalados, como en la app: un paso de cada uno por ronda.
  const results = await Promise.all(Array.from({ length: opts.chats }, (_, i) => runChat(i, opts.steps, delay)));
  perChat.push(...results);
  const wallMs = now() - wall0, cpu = process.cpuUsage(cpu0);
  delay.disable();
  const total = Object.fromEntries(METRICS.map(m => [m, perChat.reduce((s, c) => s + c[m], 0)]));
  return {
    schemaVersion: SCHEMA_VERSION,
    kind: 'phantom-perf-chats',
    date: started.toISOString(),
    durationMs: Date.now() - started.getTime(),
    synthetic: true,
    config: { quick: !!opts.quick, chats: opts.chats, steps: opts.steps, stepMs: STEP_MS },
    environment: { node: process.version, platform: process.platform, arch: process.arch, cpuModel: os.cpus()[0]?.model ?? null, cpuCount: os.cpus().length },
    total: { ...total, wallMs, cpuMicros: cpu.user + cpu.system },
    summary: Object.fromEntries(METRICS.map(m => [m, summarize(perChat.map(c => c[m]))])),
    eventLoopDelayMs: delay.count > 0
      ? { count: delay.count, p50: nsToMs(delay.percentile(50)), p95: nsToMs(delay.percentile(95)), max: nsToMs(delay.max), resolutionMs: 10 }
      : { count: 0, p50: null, p95: null, max: null, reason: 'el histograma no registró muestras' },
    perChat,
  };
}

// ratio = b/a por métrica sobre p50 y p95 entre chats. Sin umbrales.
export function compareReports(a, b) {
  if (a?.schemaVersion !== SCHEMA_VERSION || b?.schemaVersion !== SCHEMA_VERSION) throw new Error('schemaVersion incompatible');
  const out = {};
  for (const metric of METRICS) for (const p of ['p50', 'p95']) {
    const x = a.summary?.[metric]?.[p] ?? null, y = b.summary?.[metric]?.[p] ?? null;
    out[`${metric}.${p}`] = { a: x, b: y, ratio: x && y !== null ? y / x : null, reason: x ? undefined : 'sin datos en A' };
  }
  for (const p of ['p50', 'p95']) {
    const x = a.eventLoopDelayMs?.[p] ?? null, y = b.eventLoopDelayMs?.[p] ?? null;
    out[`eventLoopDelayMs.${p}`] = { a: x, b: y, ratio: x && y !== null ? y / x : null, reason: x ? undefined : 'sin datos en A' };
  }
  return out;
}

async function main() {
  try {
    const opts = parseArgs(process.argv.slice(2));
    if (opts.compare) { const [a, b] = opts.compare.map(f => JSON.parse(fs.readFileSync(f, 'utf8'))); console.log(JSON.stringify(compareReports(a, b), null, 2)); return; }
    console.log(JSON.stringify(await runBenchmark(opts), null, 2));
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) await main();

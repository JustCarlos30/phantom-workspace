// Mide las reglas de avisos de la skill phantom-organizar («Avisos») contra el diario real del host.
// Solo lectura: lee ~/.local/state/phantom-workspace/workspace-events.json y event-delivery.json.
// Uso: node skills/phantom-organizar/scripts/avisos.mjs    Otro tiempo de asiento: SETTLE_MS=60000 node skills/phantom-organizar/scripts/avisos.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = path.join(os.homedir(), '.local/state/phantom-workspace');
const journal = JSON.parse(fs.readFileSync(path.join(dir, 'workspace-events.json'), 'utf8'));
const delivery = JSON.parse(fs.readFileSync(path.join(dir, 'event-delivery.json'), 'utf8'));
const SETTLE_MS = Number(process.env.SETTLE_MS ?? 20000);
const ESCALATE_MS = 15 * 60 * 1000;

const events = [...journal.buffer].sort((a, b) => a.seq - b.seq);
const t = (e) => Date.parse(e.at);
const span = (t(events.at(-1)) - t(events[0])) / 3600000;
const isId = (title, id) => !title || title === id || /^(task_)?[0-9a-f]{8}-[0-9a-f]{4}-/.test(title);

/* Línea base: un aviso por evento que no sea «working» (lo que vería un notificador ingenuo). */
const naive = events.filter((e) => e.status !== 'working').length;

/* Idas y vueltas review → working de una terminal: un turno del agente. */
let flaps60 = 0, flaps300 = 0;
const byEntity = new Map();
for (const e of events) {
  const key = `${e.workspaceId}:${e.kind}:${e.entityId}`;
  if (!byEntity.has(key)) byEntity.set(key, []);
  byEntity.get(key).push(e);
}
for (const list of byEntity.values()) {
  for (let i = 1; i < list.length; i += 1) {
    const [a, b] = [list[i - 1], list[i]];
    if (a.kind === 'terminal' && a.status === 'review' && b.status === 'working') {
      const dt = t(b) - t(a);
      if (dt < 60000) flaps60 += 1;
      if (dt < 300000) flaps300 += 1;
    }
  }
}

/* Reglas propuestas. */
function classify(e) {
  if (e.alert === 'stalled' || e.alert === 'unattended') return 'espera';
  const autonomy = e.blocker?.autonomy;
  switch (`${e.kind}:${e.status}`) {
    case 'terminal:blocked':
      return 'interrumpe';
    case 'card:blocked':
    case 'card:failed':
      return autonomy === 'auto' || autonomy === 'orchestrator' ? 'absorbe' : 'interrumpe';
    case 'integration:rejected':
    case 'integration:failed':
    case 'integration:conflict':
      return /retirad/i.test(e.reason ?? '') ? 'resumen' : 'interrumpe';
    case 'terminal:review':
    case 'card:review':
      return 'espera';
    case 'card:cancelled':
    case 'integration:queued':
    case 'integration:integrated':
    case 'card:completed':
    case 'terminal:idle':
      return 'resumen';
    default:
      return 'nada';
  }
}

const out = { interrumpe: 0, espera: 0, resumen: 0, absorbe: 0, escalaron: 0 };
const now = t(events.at(-1));
for (const list of byEntity.values()) {
  let last = null;
  for (let i = 0; i < list.length; i += 1) {
    const e = list[i];
    const next = list.slice(i + 1).find((n) => n.status) ?? null;
    const lasted = (next ? t(next) : now) - t(e);
    if (e.status && lasted < SETTLE_MS && next) continue; // no se asentó
    let kind = classify(e);
    if (kind === 'nada') { last = null; continue; }
    if (kind === 'absorbe' && lasted >= ESCALATE_MS) { kind = 'espera'; out.escalaron += 1; }
    const sig = `${kind}:${e.status ?? e.alert}`;
    if (sig === last) continue; // un aviso por sesión y estado
    last = sig;
    out[kind] += 1;
  }
}

const sessions = new Set(events.map((e) => `${e.kind}:${e.entityId}`)).size;
const unnamed = events.filter((e) => isId(e.title, e.entityId)).length;
const subs = Object.entries(delivery.subs ?? {}).map(([id, s]) => ({ id, ...s.stats }));
const unrouted = delivery.unrouted?.length ?? 0;

console.log(JSON.stringify({
  ventana: { desde: events[0].at, hasta: events.at(-1).at, horas: Math.round(span), eventos: events.length, entidades: sessions },
  ingenuo: { avisos: naive, porHora: +(naive / span).toFixed(1) },
  idasYVueltas: { menosDe1min: flaps60, menosDe5min: flaps300 },
  propuesta: { ...out, asiento_s: SETTLE_MS / 1000, interrumpePorHora: +(out.interrumpe / span).toFixed(2) },
  titulosIlegibles: { eventos: unnamed, de: events.length },
  entregaDelHost: { total: delivery.gone, sinDestino: unrouted, porSuscriptor: subs.filter((s) => s.delivered || s.coalesced || s.escalated || s.dropped) },
}, null, 2));

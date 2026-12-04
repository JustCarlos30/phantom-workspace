// ¿Cuántas sesiones esperarían a la vez en «Te esperan» y qué interrumpiría? (skill phantom-organizar, «Medir»).
// Solo lectura: lee ~/.local/state/phantom-workspace/workspace-events.json.
// Uso: node skills/phantom-organizar/scripts/te-esperan.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const SETTLE_MS = 20000;
const journal = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.local/state/phantom-workspace/workspace-events.json'), 'utf8'));
const events = [...journal.buffer].sort((a, b) => a.seq - b.seq);
const t = (e) => Date.parse(e.at);
const solvedBelow = (e) => e.blocker && ['auto', 'orchestrator'].includes(e.blocker.autonomy);

/* Solo cuentan los estados que duraron el tiempo de asiento. */
const byEntity = new Map();
for (const e of events) {
  const key = `${e.kind}:${e.entityId}`;
  if (!byEntity.has(key)) byEntity.set(key, []);
  byEntity.get(key).push(e);
}
const settled = [];
for (const [key, list] of byEntity) {
  list.forEach((e, i) => {
    const next = list.slice(i + 1).find((n) => n.status);
    if (!e.status || !next || t(next) - t(e) >= SETTLE_MS) settled.push({ key, e });
  });
}
settled.sort((a, b) => a.e.seq - b.e.seq);

const waiting = new Map();
const interrupts = [];
let peak = 0;
let peakAt = null;
for (const { key, e } of settled) {
  const waits = e.alert || e.status === 'review';
  const blocks = (e.status === 'blocked' || e.status === 'failed') && !solvedBelow(e);
  if (waits || blocks) waiting.set(key, e);
  else if (e.status) waiting.delete(key);
  if (blocks) interrupts.push(`${e.at.slice(5, 16)} ${e.kind}:${e.status} ${(e.title ?? '').slice(0, 50)}`);
  if (waiting.size > peak) {
    peak = waiting.size;
    peakAt = e.at;
  }
}

console.log({ picoTeEsperan: peak, peakAt, sesionesEsperandoAlFinal: waiting.size });
console.log(interrupts.join('\n'));

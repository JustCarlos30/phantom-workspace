/*
 * Feed global durable de lo que solo resuelve el operador, de todos los proyectos. Sin agente ni modelo.
 *
 * CONTRATO
 * - createGlobalFeed({file, now?, limit = 200}) -> {add(events), observe(event), dismiss(id), list()}.
 * - Un solo ítem abierto por workspaceId+kind+entityId: uno nuevo sustituye al anterior.
 * - observe(event) cierra el ítem abierto de su entidad con un estado posterior que ya no es para el operador.
 * - Un ítem descartado no reaparece con el mismo eventId; sí con un evento nuevo de la entidad.
 * - Persistencia atómica en `file` (0600). El archivo y los textos son datos no confiables: se validan, no se interpretan.
 */
import fs from 'node:fs';
import path from 'node:path';

const CLOSING = {
  card: new Set(['working', 'review', 'completed', 'cancelled']),
  integration: new Set(['queued', 'ready', 'integrated', 'rejected']),
};
const MAX_DISMISSED = 1000;
const MAX_CLOSED = 1000;

const str = (v, max = 200) => (typeof v === 'string' && v ? v.slice(0, max) : undefined);
const iso = (v) => (typeof v === 'string' && Number.isFinite(Date.parse(v)) ? new Date(Date.parse(v)).toISOString() : undefined);
const keyOf = (e) => `${e.workspaceId}\u0000${e.kind}\u0000${e.entityId}`;
const ident = (v) => (typeof v === 'string' && /^[\w.:@-]{1,200}$/.test(v) ? v : undefined);

// ¿Es `a` anterior a `b`? Por instante y, a igual instante, por seq del bus cuando ambos lo traen.
function older(a, b) {
  const ta = Date.parse(a.at), tb = Date.parse(b.at);
  if (!Number.isFinite(ta) || !Number.isFinite(tb)) return false;
  if (ta !== tb) return ta < tb;
  return Number.isInteger(a.seq) && Number.isInteger(b.seq) && a.seq < b.seq;
}

function toItem(raw, receivedAt, prev) {
  if (!raw || typeof raw !== 'object') return null;
  const id = str(raw.eventId ?? raw.id, 400);
  const workspaceId = ident(raw.workspaceId);
  const entityId = ident(raw.entityId);
  const kind = raw.kind === 'card' || raw.kind === 'integration' ? raw.kind : undefined;
  const at = iso(raw.at);
  if (!id || !workspaceId || !entityId || !kind || !at) return null;
  const item = { id, workspaceId, kind, entityId, title: str(raw.title, 120) ?? entityId, status: str(raw.status, 40) ?? prev?.status ?? null };
  const alert = str(raw.alert, 40); if (alert) item.alert = alert;
  const reason = str(raw.reason, 200); if (reason) item.reason = reason;
  const b = raw.blocker;
  if (b && typeof b === 'object' && ident(b.category) && ident(b.autonomy)) item.blocker = { category: b.category, autonomy: b.autonomy };
  const owner = ident(raw.ownerNodeId); if (owner) item.ownerNodeId = owner;
  item.escalated = raw.escalated === true;
  const from = ident(raw.from); if (from) item.from = from;
  item.at = at;
  if (Number.isInteger(raw.seq) && raw.seq >= 0) item.seq = raw.seq;
  item.receivedAt = iso(raw.receivedAt) ?? receivedAt;
  return item;
}

const publicItem = ({ seq, ...item }) => ({ ...item, ...(item.blocker ? { blocker: { ...item.blocker } } : {}) });

export function createGlobalFeed({ file, now = Date.now, limit = 200 } = {}) {
  const max = Math.max(1, Math.floor(Number.isFinite(limit) ? limit : 200));
  let items = [];
  let dismissed = [];
  const closed = new Map();
  let updatedAt = null;

  function persist() {
    if (!file) return;
    const tmp = `${file}.${process.pid}.tmp`;
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(tmp, JSON.stringify({ version: 1, updatedAt, items, dismissed, closed: [...closed] }), { mode: 0o600 });
      fs.renameSync(tmp, file);
    } catch {
      try { fs.rmSync(tmp, { force: true }); } catch { /* sin acción */ }
    }
  }

  function load() {
    if (!file) return;
    let data;
    try { data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return; }
    if (!data || typeof data !== 'object' || Array.isArray(data)) return;
    const seen = new Set();
    for (const raw of Array.isArray(data.items) ? data.items : []) {
      const item = toItem(raw, undefined);
      if (!item || !item.receivedAt || seen.has(keyOf(item))) continue;
      seen.add(keyOf(item));
      items.push(item);
    }
    items = items.slice(-max);
    if (Array.isArray(data.dismissed)) dismissed = data.dismissed.filter((d) => typeof d === 'string' && d.length <= 400).slice(-MAX_DISMISSED);
    if (Array.isArray(data.closed)) {
      for (const entry of data.closed) {
        if (!Array.isArray(entry) || typeof entry[0] !== 'string' || !entry[1] || typeof entry[1] !== 'object') continue;
        const at = iso(entry[1].at);
        if (at) closed.set(entry[0], { at, ...(Number.isInteger(entry[1].seq) ? { seq: entry[1].seq } : {}) });
      }
      while (closed.size > MAX_CLOSED) closed.delete(closed.keys().next().value);
    }
    updatedAt = iso(data.updatedAt) ?? null;
  }

  const touch = () => { updatedAt = new Date(now()).toISOString(); persist(); };

  function add(events) {
    let changed = false;
    for (const raw of Array.isArray(events) ? events : [events]) {
      const prevIndex = raw && typeof raw === 'object' ? items.findIndex((i) => i.workspaceId === raw.workspaceId && i.kind === raw.kind && i.entityId === raw.entityId) : -1;
      const prev = prevIndex >= 0 ? items[prevIndex] : undefined;
      const item = toItem({ ...raw, receivedAt: undefined }, new Date(now()).toISOString(), prev);
      if (!item || dismissed.includes(item.id)) continue;
      const close = closed.get(keyOf(item));
      if (close && !older(close, item)) continue;
      if (prev && prev.id === item.id && prev.escalated === item.escalated) continue;
      if (prev && older(item, prev)) continue;
      if (prevIndex >= 0) items.splice(prevIndex, 1);
      items.push(item);
      changed = true;
    }
    if (!changed) return false;
    items = items.slice(-max);
    touch();
    return true;
  }

  function observe(event) {
    if (!event || typeof event !== 'object' || event.alert || !CLOSING[event.kind]?.has(event.status)) return false;
    const at = iso(event.at);
    if (!ident(event.workspaceId) || !ident(event.entityId) || !at) return false;
    const mark = { at, ...(Number.isInteger(event.seq) ? { seq: event.seq } : {}) };
    const k = keyOf(event);
    const last = closed.get(k);
    if (!last || !older(mark, last)) { closed.delete(k); closed.set(k, mark); }
    while (closed.size > MAX_CLOSED) closed.delete(closed.keys().next().value);
    const index = items.findIndex((i) => keyOf(i) === k);
    if (index >= 0 && !older(mark, items[index])) {
      items.splice(index, 1);
      touch();
      return true;
    }
    return false;
  }

  function dismiss(id) {
    if (typeof id !== 'string' || !id) return false;
    const index = items.findIndex((i) => i.id === id);
    if (index < 0) return false;
    items.splice(index, 1);
    if (!dismissed.includes(id)) dismissed.push(id);
    dismissed = dismissed.slice(-MAX_DISMISSED);
    touch();
    return true;
  }

  load();

  return {
    add,
    observe,
    dismiss,
    list: () => ({ items: items.map(publicItem), updatedAt }),
  };
}

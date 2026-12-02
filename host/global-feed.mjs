/*
 * Feed global durable de lo que solo resuelve el operador, de todos los proyectos. Sin agente ni modelo.
 *
 * CONTRATO
 * - createGlobalFeed({file, now?, limit = 200}) -> {add(events), observe(event), dismiss(id), list()}.
 * - Un solo ítem abierto por workspaceId+kind+entityId: uno nuevo sustituye al anterior.
 * - observe(event) cierra el ítem abierto de su entidad con un estado posterior que ya no es para el operador.
 * - Un ítem descartado no reaparece con el mismo eventId; sí con un evento nuevo de la entidad.
 * - Registro de terminados: observe con card 'completed' sin parentId o integration 'integrated' (evento con eventId/id)
 *   añade a `done` { id, workspaceId, kind, entityId, title, status, ownerNodeId?, at }; una entrada por entidad (la nueva
 *   sustituye), máximo 50, más reciente al final. observe devuelve true también si solo cambió done. list() -> {items, done, updatedAt}.
 * - Intentos automáticos: contador durable por entidad (máx. 1000 claves). attemptsOf(item) -> entero.
 *   noteAttempt(itemId, {action, ok, max}) incrementa el contador de la entidad del ítem abierto y fija
 *   item.auto = {attempts, max, action, ok, at, exhausted: attempts >= max}; false si el ítem no está abierto.
 *   Un ítem nuevo de la misma entidad hereda item.auto vigente. Registrar un terminado borra el contador.
 * - dismiss(id) descarta un ítem abierto o una entrada de done con ese id.
 * - Persistencia atómica en `file` (0600), versión 1; `done` y `attempts` son opcionales al cargar.
 *   El archivo y los textos son datos no confiables: se validan, no se interpretan.
 */
import fs from 'node:fs';
import path from 'node:path';

const CLOSING = {
  card: new Set(['working', 'review', 'completed', 'cancelled']),
  integration: new Set(['queued', 'ready', 'integrated', 'rejected']),
};
const MAX_DISMISSED = 1000;
const MAX_CLOSED = 1000;
const MAX_DONE = 50;
const MAX_ATTEMPTS = 1000;
const DONE_STATUS = { card: 'completed', integration: 'integrated' };

function toAuto(raw) {
  if (!raw || typeof raw !== 'object') return undefined;
  const { attempts, max } = raw;
  const action = str(raw.action, 80);
  const at = iso(raw.at);
  if (!Number.isInteger(attempts) || attempts < 1 || !Number.isInteger(max) || max < 1 || max > 1e6 || !action || typeof raw.ok !== 'boolean' || !at) return undefined;
  return { attempts, max, action, ok: raw.ok, at, exhausted: attempts >= max };
}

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
  const auto = toAuto(raw.auto); if (auto) item.auto = auto;
  return item;
}

function toDone(raw) {
  const item = toItem({ ...raw, auto: undefined }, undefined);
  if (!item || item.status !== DONE_STATUS[item.kind]) return null;
  const entry = { id: item.id, workspaceId: item.workspaceId, kind: item.kind, entityId: item.entityId, title: item.title, status: item.status };
  if (item.ownerNodeId) entry.ownerNodeId = item.ownerNodeId;
  entry.at = item.at;
  return entry;
}

const publicItem = ({ seq, ...item }) => ({ ...item, ...(item.blocker ? { blocker: { ...item.blocker } } : {}), ...(item.auto ? { auto: { ...item.auto } } : {}) });

export function createGlobalFeed({ file, now = Date.now, limit = 200 } = {}) {
  const max = Math.max(1, Math.floor(Number.isFinite(limit) ? limit : 200));
  let items = [];
  let dismissed = [];
  const closed = new Map();
  let done = [];
  const attempts = new Map(); // clave de entidad -> auto vigente (su attempts es el contador)
  let updatedAt = null;

  function persist() {
    if (!file) return;
    const tmp = `${file}.${process.pid}.tmp`;
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(tmp, JSON.stringify({ version: 1, updatedAt, items, dismissed, closed: [...closed], done, attempts: [...attempts] }), { mode: 0o600 });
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
    if (Array.isArray(data.done)) {
      const byKey = new Map();
      for (const raw of data.done) {
        const entry = toDone(raw);
        if (!entry) continue;
        const k = keyOf(entry);
        byKey.delete(k);
        byKey.set(k, entry);
      }
      done = [...byKey.values()].slice(-MAX_DONE);
    }
    if (Array.isArray(data.attempts)) {
      for (const entry of data.attempts) {
        if (!Array.isArray(entry) || typeof entry[0] !== 'string') continue;
        const auto = toAuto(entry[1]);
        if (auto) attempts.set(entry[0], auto);
      }
      while (attempts.size > MAX_ATTEMPTS) attempts.delete(attempts.keys().next().value);
    }
    updatedAt = iso(data.updatedAt) ?? null;
  }

  const touch = () => { updatedAt = new Date(now()).toISOString(); persist(); };

  function add(events) {
    let changed = false;
    for (const raw of Array.isArray(events) ? events : [events]) {
      const prevIndex = raw && typeof raw === 'object' ? items.findIndex((i) => i.workspaceId === raw.workspaceId && i.kind === raw.kind && i.entityId === raw.entityId) : -1;
      const prev = prevIndex >= 0 ? items[prevIndex] : undefined;
      const item = toItem({ ...raw, receivedAt: undefined, auto: undefined }, new Date(now()).toISOString(), prev);
      if (!item || dismissed.includes(item.id)) continue;
      const inherited = attempts.get(keyOf(item));
      if (inherited) item.auto = { ...inherited };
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
    const fresh = !last || !older(mark, last);
    if (fresh) { closed.delete(k); closed.set(k, mark); }
    while (closed.size > MAX_CLOSED) closed.delete(closed.keys().next().value);
    let changed = false;
    const index = items.findIndex((i) => keyOf(i) === k);
    if (index >= 0 && !older(mark, items[index])) {
      items.splice(index, 1);
      changed = true;
    }
    if (fresh && event.status === DONE_STATUS[event.kind] && !(event.kind === 'card' && event.parentId)) {
      const entry = toDone(event);
      if (entry) {
        done = done.filter((d) => keyOf(d) !== k);
        done.push(entry);
        done = done.slice(-MAX_DONE);
        attempts.delete(k);
        changed = true;
      }
    }
    if (changed) touch();
    return changed;
  }

  function dismiss(id) {
    if (typeof id !== 'string' || !id) return false;
    const doneIndex = done.findIndex((d) => d.id === id);
    if (doneIndex >= 0) done.splice(doneIndex, 1);
    const index = items.findIndex((i) => i.id === id);
    if (index < 0) {
      if (doneIndex >= 0) touch();
      return doneIndex >= 0;
    }
    items.splice(index, 1);
    if (!dismissed.includes(id)) dismissed.push(id);
    dismissed = dismissed.slice(-MAX_DISMISSED);
    touch();
    return true;
  }

  const attemptsOf = (item) => (item && typeof item === 'object' ? attempts.get(keyOf(item))?.attempts ?? 0 : 0);

  function noteAttempt(itemId, { action, ok, max: cap } = {}) {
    const item = typeof itemId === 'string' ? items.find((i) => i.id === itemId) : undefined;
    if (!item) return false;
    const k = keyOf(item);
    const auto = toAuto({ attempts: (attempts.get(k)?.attempts ?? 0) + 1, max: cap, action, ok, at: new Date(now()).toISOString() });
    if (!auto) return false;
    attempts.delete(k);
    attempts.set(k, auto);
    while (attempts.size > MAX_ATTEMPTS) attempts.delete(attempts.keys().next().value);
    item.auto = { ...auto };
    touch();
    return true;
  }

  load();

  return {
    add,
    observe,
    dismiss,
    attemptsOf,
    noteAttempt,
    list: () => ({ items: items.map(publicItem), done: done.map((d) => ({ ...d })), updatedAt }),
  };
}

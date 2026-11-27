// Señales de sesión que el host emite y la terminal muestra: cuota e integración.
// Módulo puro: sin React ni DOM.
import { quotaNote } from './session-state.mjs';

const KNOWN = new Set(['queued', 'merging', 'merged', 'conflict', 'rejected', 'withdrawn']);
const MAX_NOTES = 20;
const list = value => (Array.isArray(value) ? value : []);
const stamp = entry => {
  for (const key of ['updatedAt', 'finishedAt', 'mergedAt', 'createdAt', 'at']) {
    const t = Date.parse(entry?.[key]);
    if (Number.isFinite(t)) return t;
  }
  return -Infinity;
};
const shape = entry => ({ status: entry.status, position: entry.position ?? null, branch: entry.branch ?? null, note: entry.note ?? null });

/**
 * Solicitud de incorporación de un nodo: la de la cola o, si no, la más reciente del historial.
 * @param {object|null} merges respuesta de merge.status
 * @param {string} nodeId
 * @returns {null|{status: string, position: number|null, branch: string|null, note: string|null}}
 */
export function integrationFor(merges, nodeId) {
  if (!merges || typeof merges !== 'object' || merges.available === false || !nodeId) return null;
  const mine = entry => entry && entry.nodeId === nodeId && KNOWN.has(entry.status);
  const live = [...list(merges.queue), ...list(merges.active)].find(mine);
  if (live) return shape(live);
  const past = list(merges.history).map((entry, index) => ({ entry, index })).filter(({ entry }) => mine(entry));
  if (!past.length) return null;
  past.sort((a, b) => stamp(b.entry) - stamp(a.entry) || b.index - a.index);
  return shape(past[0].entry);
}

/**
 * Acumula eventos quota.queue por tarea sin mutar el estado.
 * @param {object} state
 * @param {object} event
 * @param {number} [now] instante de recepción
 * @returns {object}
 */
export function reduceQuota(state, event, now = Date.now()) {
  const current = state && typeof state === 'object' ? state : {};
  if (!event || event.type !== 'quota.queue' || typeof event.taskId !== 'string' || !event.taskId) return current;
  const previous = current[event.taskId] || { last: null, notes: [] };
  const note = quotaNote(event);
  const notes = note ? [...previous.notes, { at: now, ...note }].slice(-MAX_NOTES) : previous.notes;
  return { ...current, [event.taskId]: { last: event, notes } };
}

/**
 * Espera vigente y notas de cuota de un conjunto de tareas.
 * @param {object} state
 * @param {string[]} taskIds
 * @returns {{current: object|null, notes: object[]}}
 */
export function quotaFor(state, taskIds) {
  const s = state && typeof state === 'object' ? state : {};
  const ids = [...new Set(list(taskIds).filter(id => typeof id === 'string' && id))];
  let current = null;
  for (const id of ids) {
    const last = s[id]?.last;
    if (last) { if (last.state !== 'resumed') current = last; break; }
  }
  const notes = ids.flatMap(id => list(s[id]?.notes)).sort((a, b) => a.at - b.at);
  return { current, notes };
}

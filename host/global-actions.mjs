/*
 * Catálogo cerrado de acciones de la sesión global de Phantom Workspace.
 *
 * CONTRATO
 * - GLOBAL_ACTIONS: amend_and_rerun, rerun, cancel (ítems 'card'); retry_integration ('integration'); tell_owner (cualquiera).
 * - validateAction({ action, itemId, text? }, items) -> { action, item, text? } o lanza un Error legible.
 *   itemId debe ser un ítem ABIERTO del feed; workspace y entidad salen del ítem, nunca de la entrada.
 * - actionKey(input) -> sha256 de la entrada canónica; createApprovals: aprobación de un solo uso por turno y clave.
 * - executeAction(valid, { control, mergeRetry, tell }) -> { ok, summary }; nunca lanza.
 * - valid.auto === true (piloto automático): tell_owner usa AUTO_TELL_PREFIX y amend usa AUTO_AMEND_REASON.
 * - Los textos del feed son datos no confiables: se sanean para mostrarlos, nunca se interpretan.
 */
import { createHash } from 'node:crypto';

export const GLOBAL_ACTIONS = Object.freeze(['amend_and_rerun', 'rerun', 'cancel', 'retry_integration', 'tell_owner']);
const KINDS = { amend_and_rerun: 'card', rerun: 'card', cancel: 'card', retry_integration: 'integration', tell_owner: null };
const KEYS = new Set(['action', 'itemId', 'text']);
export const AMEND_REASON = 'Ampliado por Carlos desde la sesión global de Phantom Workspace';
export const TELL_PREFIX = '[Mensaje de Carlos, enviado con su aprobación desde la sesión global de Phantom Workspace] ';
export const AUTO_TELL_PREFIX = '[Aviso automático de la Bandeja de Phantom Workspace; no es un mensaje de Carlos] ';
export const AUTO_AMEND_REASON = 'Ampliación automática de la Bandeja de Phantom Workspace (piloto automático)';
const MAX_TEXT = 2000;

const CONTROL = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/;
export const validText = (text) => typeof text === 'string' && text.length >= 1 && text.length <= MAX_TEXT && !CONTROL.test(text) && text.trim().length > 0;

const INVISIBLE = new RegExp('[\\u0000-\\u001f\\u007f-\\u009f\\u200b-\\u200f\\u2028-\\u202e\\u2066-\\u2069]', 'g');

export function clean(value, max = 80) {
  const text = String(value ?? '').replace(INVISIBLE, ' ').replace(/\s+/g, ' ').trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

export function validateAction(input, items) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Entrada no válida: se espera { action, itemId, text? }.');
  const extra = Object.keys(input).filter((key) => !KEYS.has(key));
  if (extra.length) throw new Error(`Entrada no válida: claves no permitidas (${extra.map((k) => clean(k, 40)).join(', ')}).`);
  const { action, itemId, text } = input;
  if (typeof action !== 'string' || !GLOBAL_ACTIONS.includes(action)) throw new Error(`Acción desconocida. Acciones permitidas: ${GLOBAL_ACTIONS.join(', ')}.`);
  if (typeof itemId !== 'string' || !itemId) throw new Error('Falta itemId.');
  const item = (Array.isArray(items) ? items : []).find((i) => i && i.id === itemId);
  if (!item) throw new Error('El ítem no está abierto en el feed global.');
  const kind = KINDS[action];
  if (kind && item.kind !== kind) throw new Error(`La acción ${action} solo aplica a ítems de tipo ${kind}; este es ${clean(item.kind, 20)}.`);
  if (action === 'tell_owner') {
    if (!validText(text)) throw new Error('text no válido: de 1 a 2000 caracteres, sin caracteres de control salvo salto de línea.');
    if (!item.ownerNodeId) throw new Error('El ítem no tiene terminal dueña a la que escribir.');
    return { action, item, text };
  }
  if (text !== undefined) throw new Error(`La acción ${action} no admite text.`);
  return { action, item };
}

export function actionKey(input) {
  const { action, itemId, text } = input && typeof input === 'object' ? input : {};
  return createHash('sha256').update(JSON.stringify([action ?? null, itemId ?? null, text ?? null])).digest('hex');
}

export function describeAction({ action, item, text }) {
  const target = `«${clean(item.title || item.entityId)}» (${clean(item.entityId, 60)})`;
  switch (action) {
    case 'amend_and_rerun': return `Ampliar el presupuesto de la card ${target} y volver a lanzarla.`;
    case 'rerun': return `Volver a lanzar la card ${target}.`;
    case 'cancel': return `Cancelar la card ${target}.`;
    case 'retry_integration': return `Reintentar la incorporación ${target}.`;
    case 'tell_owner': return `Enviar a la terminal dueña de ${target} el mensaje: «${clean(text, 160)}».`;
    default: return 'Acción desconocida.';
  }
}

export function createApprovals({ now = Date.now, ttlMs = 600000 } = {}) {
  const turns = new Map();
  const ok = (v) => typeof v === 'string' && v.length > 0;
  return {
    grant(turnId, key) {
      if (!ok(turnId) || !ok(key)) return false;
      if (!turns.has(turnId)) turns.set(turnId, new Map());
      turns.get(turnId).set(key, now() + ttlMs);
      return true;
    },
    consume(turnId, key) {
      const grants = ok(turnId) && ok(key) ? turns.get(turnId) : undefined;
      if (!grants || !grants.has(key)) return false;
      const expires = grants.get(key);
      grants.delete(key);
      if (!grants.size) turns.delete(turnId);
      return now() <= expires;
    },
    clear(turnId) { turns.delete(turnId); },
  };
}

const failed = (answer) => answer && typeof answer === 'object' && answer.handled === false;

export async function executeAction(valid, deps = {}) {
  try {
    const { action, item, text } = valid ?? {};
    if (!item || !GLOBAL_ACTIONS.includes(action)) return { ok: false, summary: 'Acción no válida.' };
    const ws = item.workspaceId;
    const what = describeAction(valid);
    if (action === 'amend_and_rerun') {
      if (failed(await deps.control(ws, { id: item.entityId, action: 'amend', reason: valid.auto === true ? AUTO_AMEND_REASON : AMEND_REASON }))) return { ok: false, summary: 'Phantom no aceptó la ampliación.' };
      if (failed(await deps.control(ws, { id: item.entityId, action: 'run' }))) return { ok: false, summary: 'Ampliada, pero Phantom no aceptó relanzarla.' };
    } else if (action === 'rerun' || action === 'cancel') {
      if (failed(await deps.control(ws, { id: item.entityId, action: action === 'rerun' ? 'run' : 'cancel' }))) return { ok: false, summary: 'Phantom no aceptó la acción.' };
    } else if (action === 'retry_integration') {
      await deps.mergeRetry(ws, item.entityId);
    } else {
      if (!item.ownerNodeId) return { ok: false, summary: 'El ítem no tiene terminal dueña a la que escribir.' };
      if (!validText(text)) return { ok: false, summary: 'text no válido.' };
      await deps.tell(ws, item.ownerNodeId, (valid.auto === true ? AUTO_TELL_PREFIX : TELL_PREFIX) + text);
    }
    return { ok: true, summary: `Hecho: ${what}` };
  } catch (error) {
    return { ok: false, summary: `No se pudo ejecutar: ${clean(error?.message ?? error, 200)}` };
  }
}

/*
 * Piloto automático de la Bandeja: intenta destrabar solo, con tope, lo que llega al feed global.
 *
 * CONTRATO
 * - planAuto(item, { attempts = 0, max = 2 }) -> { action, text? } | null. Nunca devuelve 'cancel'.
 *   null si attempts >= max, si hay item.alert, o si el bloqueo es humano (autonomy 'human') o de categoría policy/engine.
 * - createAutopilot({ feed, execute, isEnabled, max }) -> { run() }.
 *   feed: { list() -> { items }, attemptsOf(item), noteAttempt(id, { action, ok, max }) }.
 *   run() es async, nunca lanza, no se solapa y devuelve [{ itemId, action, ok }].
 * - Sin E/S propia: execute y feed los inyecta el llamador. Los textos del feed son datos no confiables.
 */
import { validateAction } from './global-actions.mjs';

const MAX_SEEN = 2000;
export const AUTO_TELL_CONFLICT = 'Aviso automático: tu integración tiene conflictos. Actualiza la rama desde main, resuelve los conflictos, repite los checks y vuelve a solicitar la incorporación.';
export const AUTO_TELL_FAILED = 'Aviso automático: la integración falló en los checks. Corrige los checks fallidos y vuelve a solicitar la incorporación.';

export function planAuto(item, { attempts = 0, max = 2 } = {}) {
  if (!item || typeof item !== 'object') return null;
  if (attempts >= max || item.alert) return null;
  const blocker = item.blocker;
  if (blocker?.autonomy === 'human' || blocker?.category === 'policy' || blocker?.category === 'engine') return null;
  if (item.kind === 'integration') {
    if (item.status === 'conflict') return item.ownerNodeId ? { action: 'tell_owner', text: AUTO_TELL_CONFLICT } : null;
    if (item.status === 'failed') {
      if (attempts >= 1 && item.ownerNodeId) return { action: 'tell_owner', text: AUTO_TELL_FAILED };
      return { action: 'retry_integration' };
    }
    return null;
  }
  if (item.kind === 'card' && (item.status === 'blocked' || item.status === 'failed')) {
    return { action: blocker?.autonomy === 'ask_user' ? 'amend_and_rerun' : 'rerun' };
  }
  return null;
}

export function createAutopilot({ feed, execute, isEnabled = () => true, max = 2 } = {}) {
  const seen = new Set();
  let current = null;
  let queued = null;
  const start = () => (current = pass().finally(() => { current = null; }));

  async function pass() {
    const out = [];
    try {
      if (!isEnabled()) return out;
      const items = [...(feed.list()?.items ?? [])];
      for (const item of items) {
        try {
          if (!item || seen.has(item.id) || !isEnabled()) continue;
          const plan = planAuto(item, { attempts: feed.attemptsOf(item), max });
          if (!plan) continue;
          seen.add(item.id);
          if (seen.size > MAX_SEEN) seen.delete(seen.values().next().value);
          const valid = validateAction({ ...plan, itemId: item.id }, items);
          const result = await execute({ ...valid, auto: true });
          const ok = result?.ok === true;
          feed.noteAttempt(item.id, { action: plan.action, ok, max });
          out.push({ itemId: item.id, action: plan.action, ok });
        } catch { /* un ítem fallido no detiene el resto */ }
      }
    } catch { /* nunca lanza */ }
    return out;
  }

  return {
    run() {
      if (!current) return start();
      if (!queued) queued = current.then(() => { queued = null; return start(); });
      return queued;
    },
  };
}

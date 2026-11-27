import { useMemo, useSyncExternalStore } from 'react';
import { subscribe } from './useWorkspace';
import { integrationFor, quotaFor, reduceQuota } from './session-signals.mjs';

// Almacén compartido por todas las terminales: una sola suscripción al bus mientras haya consumidores.
let store = { quota: {}, merges: {} };
const listeners = new Set();
let off = null;
const emit = () => { for (const listener of listeners) listener(); };

/** useActivity publica aquí el último merge.status de cada workspace. */
export function publishMerges(workspaceId, merges) {
  if (!workspaceId || store.merges[workspaceId] === merges) return;
  store = { ...store, merges: { ...store.merges, [workspaceId]: merges } };
  emit();
}

function listen(listener) {
  listeners.add(listener);
  if (!off) {
    off = subscribe(event => {
      if (event?.type !== 'quota.queue') return;
      const quota = reduceQuota(store.quota, event, Date.now());
      if (quota !== store.quota) { store = { ...store, quota }; emit(); }
    });
  }
  return () => {
    listeners.delete(listener);
    if (!listeners.size && off) { off(); off = null; }
  };
}
const snapshot = () => store;

/**
 * Señales de una terminal: espera por cuota, notas de cuota e integración de su rama.
 * @param {{workspaceId?: string, nodeId?: string, taskIds?: string[]}} input
 */
export function useSessionSignals({ workspaceId, nodeId, taskIds } = {}) {
  const state = useSyncExternalStore(listen, snapshot, snapshot);
  const key = (taskIds || []).filter(Boolean).join('|');
  const quota = useMemo(() => quotaFor(state.quota, key ? key.split('|') : []), [state.quota, key]);
  const merges = workspaceId ? state.merges[workspaceId] : undefined;
  const integration = useMemo(() => (merges ? integrationFor(merges, nodeId) : null), [merges, nodeId]);
  return { quota: quota.current, quotaNotes: quota.notes, integration };
}

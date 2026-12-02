const MERGE = {
  conflict: ['merge-conflict', 'conflicto al incorporar'],
  checks: ['merge-checks', 'fallaron los checks al incorporar'],
  stale: ['merge-stale', 'la rama quedó desactualizada'],
  error: ['merge-error', 'error al incorporar'],
  rejected: ['merge-rejected', 'incorporación rechazada']
};
const PERMISSION = new Set(['needs_approval', 'awaiting_approval', 'awaiting_input', 'waiting_for_input', 'needs_input']);
const SESSION_SOURCES = new Set(['terminal', 'phantom', 'tool']);
const GROUP_LIMIT = 3;

const clip = (text, max) => {
  const value = String(text ?? '');
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
};
const acknowledged = item => !!(item?.acknowledgedAt || item?.acknowledged || item?.acked);
const array = value => (Array.isArray(value) ? value : []);

function fact(workspace, kind, key, what, body, target, nodeId) {
  const out = {
    key,
    workspaceId: workspace.id,
    workspaceName: workspace.name,
    kind,
    title: clip(`${workspace.name} · ${what}`, 120),
    body: clip(body, 300),
    target
  };
  if (nodeId) out.nodeId = nodeId;
  return out;
}

export function alertFacts(workspaces, supervisorAlerts = []) {
  const facts = [];
  const names = new Map();
  for (const ws of array(workspaces)) {
    if (!ws) continue;
    const workspace = { id: ws.id, name: ws.name || ws.id || 'Proyecto' };
    names.set(ws.id, workspace);
    const nodes = array(ws.nodes);
    const attention = array(ws.attention).filter(item => item && !acknowledged(item));
    const mergeNodes = new Set();
    for (const item of attention) {
      if (item.source !== 'incorporaciones') continue;
      if (item.nodeId) mergeNodes.add(item.nodeId);
      const [kind, what] = MERGE[item.failure] || MERGE.error;
      const parts = [];
      if (item.branch) parts.push(item.branch);
      if (kind === 'merge-conflict') {
        const files = array(item.conflicts).slice(0, 3);
        if (files.length) parts.push(files.join(', '));
      }
      const key = item.eventKey || `merge:${item.ref ?? item.id}:${item.failure}`;
      facts.push(fact(workspace, kind, `${ws.id}:${key}`, what, parts.join(' · '), 'branches', item.nodeId));
    }
    for (const item of attention) {
      if (!SESSION_SOURCES.has(item.source)) continue;
      const failed = item.status === 'failed' || (item.exitCode != null && item.exitCode !== 0);
      if (!failed) continue;
      const node = item.sessionId ? nodes.find(n => n?.data?.sessionId === item.sessionId || n?.sessionId === item.sessionId) : null;
      const nodeId = node?.id || item.nodeId;
      const detail = item.title || item.message || '';
      const code = item.exitCode != null && item.exitCode !== 0 ? `código ${item.exitCode}` : '';
      facts.push(fact(workspace, 'session-failed', `${ws.id}:failed:${item.id ?? item.ref ?? item.sessionId}`, 'una sesión falló', [detail, code].filter(Boolean).join(' · '), 'session', nodeId));
    }
    for (const node of nodes) {
      const status = node?.data?.agent?.status;
      if (!status) continue;
      const stamp = node.data.agent.updatedAt ?? '';
      const label = node.data?.title || node.title || node.id;
      if (status === 'blocked' && !mergeNodes.has(node.id)) {
        facts.push(fact(workspace, 'session-blocked', `${ws.id}:blocked:${node.id}:${stamp}`, 'una sesión quedó bloqueada', label, 'session', node.id));
      } else if (PERMISSION.has(status)) {
        facts.push(fact(workspace, 'permission', `${ws.id}:permission:${node.id}:${stamp}`, 'una sesión necesita tu permiso', label, 'session', node.id));
      }
    }
  }
  for (const alert of array(supervisorAlerts)) {
    if (!alert || (alert.kind !== 'stalled' && alert.kind !== 'unattended')) continue;
    const workspace = names.get(alert.workspaceId) || { id: alert.workspaceId, name: alert.workspaceId || 'Proyecto' };
    const what = alert.kind === 'stalled' ? 'algo se atoró' : 'algo quedó sin atender';
    facts.push(fact(workspace, alert.kind, `${alert.kind}:${alert.workspaceId}:${alert.entityId}:${alert.at}`, what, alert.title || '', 'session', alert.entityId));
  }
  return facts;
}

// Sesión global: workspace sintético 'global' y su nodo de chat. Los textos del
// feed y de los eventos son datos no confiables: solo se muestran saneados.
export const GLOBAL_WORKSPACE = 'global';
export const GLOBAL_NODE = 'phantom:global';
export const GLOBAL_NAME = 'Phantom (global)';
const UNSAFE = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu;
const sane = (value, max) => clip((typeof value === 'string' ? value : '').replace(UNSAFE, ' ').replace(/\s+/g, ' ').trim(), max);
const plainId = value => (typeof value === 'string' && value.length > 0 && value.length <= 128 ? value : '');

// Piloto automático en curso (auto presente, ok y sin agotar): aún no te necesita.
const attempt = value => (Number.isInteger(value) && value >= 1 ? value : 0);
const autoRunning = auto => !!auto && typeof auto === 'object' && attempt(auto.attempts) > 0 && auto.ok === true && auto.exhausted !== true
  && !(attempt(auto.max) && auto.attempts >= auto.max);

// (a) Ítems abiertos del feed global (global.feed): uno por id.
export function globalFeedFacts(feed, workspaces = []) {
  const names = new Map(array(workspaces).filter(ws => ws && ws.id).map(ws => [ws.id, ws.name || ws.id]));
  const facts = [], ids = new Set();
  for (const item of array(feed?.items)) {
    const id = plainId(item?.id);
    if (!id || ids.has(id) || autoRunning(item.auto)) continue;
    ids.add(id);
    const workspaceId = plainId(item.workspaceId);
    const project = sane(names.get(workspaceId) || workspaceId, 60) || 'Proyecto';
    const body = [sane(item.title, 200) || 'Sin título', sane(item.status, 60)].filter(Boolean).join(' · ');
    facts.push({ key: `global:item:${id}`, workspaceId: workspaceId || GLOBAL_WORKSPACE, workspaceName: project, kind: 'global-item', title: clip(`${project} · te necesita`, 120), body: clip(body, 300), target: 'global' });
  }
  return facts;
}

// (b) Permisos pendientes del chat phantom:global, leídos de un evento chat.update.
export function globalPermissionFacts(event) {
  if (event?.type !== 'chat.update' || event.nodeId !== GLOBAL_NODE || (event.workspaceId && event.workspaceId !== GLOBAL_WORKSPACE)) return [];
  const facts = [];
  for (const message of array(event.messages)) for (const part of array(message?.parts)) {
    const id = plainId(part?.id);
    if (!id || part.type !== 'permission' || part.status !== 'pending') continue;
    const body = [sane(part.reason, 200), sane(part.detail, 200)].filter(Boolean).join(' · ') || sane(part.tool, 120);
    facts.push({ key: `global:permission:${id}`, workspaceId: GLOBAL_WORKSPACE, workspaceName: GLOBAL_NAME, kind: 'global-permission', title: `${GLOBAL_NAME} · pide tu permiso`, body: clip(body, 300), target: 'global', nodeId: GLOBAL_NODE });
  }
  return facts;
}

// Dedupe de la sesión global: lo ya visto no vuelve a avisar (sin siembra silenciosa).
export function trackSeen(seen, facts) {
  const known = seen instanceof Set ? seen : new Set();
  const fresh = [], next = new Set(known);
  for (const f of array(facts)) if (f?.key && !next.has(f.key)) { next.add(f.key); fresh.push(f); }
  return { seen: next, fresh };
}

export function trackAlerts(seen, facts) {
  const list = array(facts);
  const current = new Set(list.map(f => f.key));
  if (!(seen instanceof Set)) return { seen: current, fresh: [] };
  const fresh = list.filter(f => !seen.has(f.key));
  return { seen: current, fresh };
}

// Solo se notifica lo que únicamente el usuario puede resolver; el resto lo reciben los agentes por eventos.
export const NOTIFY_KINDS = new Set(['permission', 'global-item', 'global-permission']);

export function planNotifications(fresh, { focused = false } = {}) {
  const list = array(fresh).filter(f => f && NOTIFY_KINDS.has(f.kind));
  if (!list.length) return { toasts: [], native: [] };
  const toNative = f => ({ title: f.title, body: f.body, target: f.target, workspaceId: f.workspaceId, nodeId: f.nodeId });
  let items;
  if (list.length > GROUP_LIMIT) {
    const projects = new Set(list.map(f => f.workspaceId)).size;
    const first = list[0];
    items = [{
      title: `${list.length} avisos en ${projects} ${projects === 1 ? 'proyecto' : 'proyectos'}`,
      body: '',
      target: first.target,
      workspaceId: first.workspaceId,
      nodeId: first.nodeId
    }];
  } else items = list;
  if (focused) return { toasts: items.map(f => (f.body ? `${f.title}: ${f.body}` : f.title)), native: [] };
  return { toasts: [], native: items.map(toNative) };
}

// Registro de reclamaciones: un evento por nodo se señala una vez por ventana.
// Un nodeId vacío nunca bloquea.
export function createAlertClaims({ windowMs = 4000 } = {}) {
  const claimed = new Map();
  return {
    claim(nodeId, now = Date.now()) {
      if (!nodeId) return true;
      for (const [id, at] of claimed) if (now - at >= windowMs) claimed.delete(id);
      const at = claimed.get(nodeId);
      if (at !== undefined && now - at < windowMs) return false;
      claimed.set(nodeId, now);
      return true;
    }
  };
}

export const alertClaims = createAlertClaims();

export function pendingCount(facts) {
  return array(facts).length;
}

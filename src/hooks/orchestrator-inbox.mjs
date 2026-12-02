// Global orchestrator inbox: one pure model over every project. «Te necesitan»
// semantics come from activityModel (buildActivity); this only regroups them.
import { ago, buildActivity, classifyTask, integrationGroups, itemsOf, leadNeed, sessionState, taskLinks, timeOf } from './activityModel.mjs';
import { classifyBlocker } from '../../integrations/run-blockers.mjs';
import { explainReason, resolutionOf, titleOf } from './phantom-desk.mjs';

const text = value => typeof value === 'string' ? value : '';
const obj = value => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
const iso = ms => Number.isFinite(ms) && ms > 0 ? new Date(ms).toISOString() : null;
const ms = at => at ? Date.parse(at) : NaN;
const STUCK = ['blocked', 'failed', 'error'];
const BROKEN_NEED = ['conflict', 'checks', 'blocked', 'failed'];
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function actionOf(need) {
  const id = need.nodeId || need.chatId || need.cardId || need.id || '';
  if (need.target === 'chat' || need.target === 'phantom') return { kind: 'answer-permission', label: need.need === 'question' ? 'Responder' : 'Revisar permiso', target: need.chatId || id };
  if (need.target === 'integration') return { kind: 'review-integration', label: 'Revisar incorporación', target: need.id || need.nodeId || '' };
  if (need.target === 'tasks') return { kind: 'open-card', label: 'Abrir tarea', target: need.cardId || need.id || '' };
  return { kind: 'open-session', label: need.need === 'approval' ? 'Dar permiso' : 'Abrir sesión', target: need.nodeId || need.sessionId || id };
}

function needRow(workspaceId, need) {
  const kind = need.target === 'integration' ? 'integration' : need.target === 'tasks' ? 'task' : 'session';
  const reason = text(need.context) || text(need.code) || text(need.headline);
  return { id: need.key, workspaceId, kind, title: text(need.headline) || text(need.title) || 'Sin título', state: text(need.label) || 'Te necesita', reason, at: iso(need.at), action: actionOf(need), _broken: kind === 'integration' || BROKEN_NEED.includes(need.need), _self: kind === 'integration' && ['conflict', 'checks'].includes(need.need) };
}

function stuckRows(workspaceId, workspace, sessions, tasks, cards, connected, now) {
  const nodes = workspace?.nodes || [], seen = new Set(), rows = [];
  for (const raw of [...itemsOf(tasks), ...itemsOf(cards)]) {
    const id = text(raw?.id);
    if (!raw || (id && seen.has(id))) continue;
    if (id) seen.add(id);
    const status = classifyTask(raw).status;
    if (!STUCK.includes(status) || resolutionOf(raw)) continue;
    const reasonText = [raw.raw?.reason, raw.reason].find(v => typeof v === 'string' && v.trim()) || '';
    const explain = explainReason(reasonText);
    const location = obj(raw.location ?? raw.raw?.location);
    const where = [text(location.branch), text(location.path)].filter(Boolean).join(' · ');
    const linked = taskLinks(raw, itemsOf(sessions), nodes).length > 0;
    const goal = text(raw.raw?.contract?.goal) || text(raw.contract?.goal) || text(raw.title) || id;
    const reason = [reasonText.trim() ? explain.meaning : 'Phantom no informó el motivo.', where && `Rama/ruta: ${where}`].filter(Boolean).join(' · ');
    rows.push({
      id: `card:${id}`, workspaceId, kind: linked ? 'task' : 'card', title: titleOf(goal) || 'Sin título', state: classifyTask(raw).label,
      reason, at: iso(timeOf(raw)),
      action: status === 'blocked' ? { kind: 'open-card', label: 'Abrir tarea', target: id } : { kind: 'retry', label: 'Reintentar', target: id },
      _broken: true,
      _self: reasonText.trim() !== '' && ['orchestrator', 'auto'].includes(classifyBlocker(reasonText, raw, now)?.autonomy),
    });
  }
  return rows;
}

const byUrgency = (a, b) => (b._broken ? 1 : 0) - (a._broken ? 1 : 0) || (ms(a.at) || Infinity) - (ms(b.at) || Infinity) || a.id.localeCompare(b.id);
const clean = ({ _broken, _self, _auto, ...row }) => row;

export const SELF_STALE_MS = 1800000;
// Owner of a row: 'self' when a terminal repairs it alone, unless it has been stuck too long.
// An autopilot attempt in progress is 'self' until the host says it is exhausted.
function withOwner(row, now) {
  if (row._auto) return { ...row, owner: 'self' };
  if (!row._self) return { ...row, owner: 'you' };
  const at = ms(row.at);
  if (Number.isFinite(at) && now - at > SELF_STALE_MS) return { ...row, owner: 'you', state: 'Atascado', reason: `Lleva más de 30 min sin resolverse sola. ${row.reason}` };
  return { ...row, owner: 'self' };
}

// item.auto (optional): attempts ≥ 1, max, ok, exhausted. Anything else is no autopilot.
const count = value => Number.isInteger(value) && value >= 1 ? value : null;
function autoOf(value) {
  const a = obj(value), attempts = count(a.attempts);
  if (!attempts) return null;
  const max = count(a.max);
  return { attempts, max, running: a.ok === true && a.exhausted !== true && !(max && attempts >= max) };
}

// Host-escalated items (global.feed). Texts are untrusted data: only strings, shown as plain text.
function feedRows(workspaceId, feed, existing) {
  const known = new Set(existing.flatMap(r => [r.id, text(r.id).replace(/^card:/, ''), r.action?.target]).filter(Boolean));
  const seen = new Set(), rows = [];
  for (const item of Array.isArray(obj(feed).items) ? feed.items : []) {
    const it = obj(item), id = text(it.id), entityId = text(it.entityId);
    if (!id || !entityId || it.workspaceId !== workspaceId || !['card', 'integration'].includes(it.kind) || seen.has(id) || known.has(entityId)) continue;
    seen.add(id);
    const integration = it.kind === 'integration', status = text(it.status);
    const bad = integration ? ['conflict', 'failed'].includes(status) : status === 'failed';
    const state = integration && status === 'conflict' ? 'Conflicto de incorporación' : integration && status === 'failed' ? 'Incorporación fallida' : bad ? 'Falló'
      : obj(it.blocker).autonomy === 'user' ? 'Bloqueado: te necesita' : text(it.alert) ? 'Sin atender' : it.escalated === true ? 'Escalado' : 'Te necesita';
    const auto = autoOf(it.auto), base = text(it.reason) || text(it.alert) || text(obj(it.blocker).category);
    const reason = auto && !auto.running ? [base, `${plural(auto.attempts, 'intento automático', 'intentos automáticos')} sin éxito`].filter(Boolean).join(' · ') : base;
    const at = Number.isFinite(ms(text(it.at))) ? new Date(ms(text(it.at))).toISOString() : Number.isFinite(ms(text(it.receivedAt))) ? new Date(ms(text(it.receivedAt))).toISOString() : null;
    rows.push({
      id: `feed:${id}`, workspaceId, kind: integration ? 'integration' : 'task', title: text(it.title) || 'Sin título',
      state: auto?.running ? `Destrabando sola · intento ${auto.attempts}${auto.max ? ` de ${auto.max}` : ''}` : state, reason, at,
      action: integration ? { kind: 'review-integration', label: 'Revisar incorporación', target: entityId } : { kind: 'open-card', label: 'Abrir tarea', target: entityId },
      _broken: bad && !auto?.running, _auto: !!auto?.running,
    });
  }
  return rows;
}

export function buildInbox({ workspaces, perWorkspace, feed, connected = true, now = Date.now() } = {}) {
  const per = obj(perWorkspace);
  let pending = 0, broken = 0, askTotal = 0, selfTotal = 0;
  const projects = itemsOf(workspaces).filter(w => w && typeof w === 'object' && w.id).map(workspace => {
    const raw = obj(per[workspace.id]);
    const list = v => itemsOf(v).filter(x => x && typeof x === 'object');
    const data = { sessions: list(raw.sessions), tasks: list(raw.tasks), cards: list(raw.cards), chats: list(raw.chats), merges: raw.merges && typeof raw.merges === 'object' ? raw.merges : null };
    const activity = buildActivity({ workspace: { ...workspace, nodes: list(workspace.nodes) }, sessions: data.sessions, tasks: data.tasks, merges: data.merges, chats: data.chats, connected, now });
    const base = [...activity.needs.map(n => needRow(workspace.id, n)), ...stuckRows(workspace.id, workspace, data.sessions, data.tasks, data.cards, connected, now)];
    const extra = feedRows(workspace.id, feed, base);
    const rows = [...base, ...extra].sort(byUrgency);
    const owned = rows.map(r => withOwner(r, now)).sort(byUrgency);
    const asks = owned.filter(r => r.owner === 'you').map(clean), selfRepairing = owned.filter(r => r.owner === 'self').map(clean);
    askTotal += asks.length;
    selfTotal += selfRepairing.length;
    const brokenRows = rows.filter(r => r._broken).map(clean), needsYou = rows.filter(r => !r._broken && !r._auto).map(clean);
    pending += activity.count + extra.filter(r => !r._auto).length;
    broken += brokenRows.length;
    const working = activity.current.length;
    return {
      workspaceId: workspace.id, name: text(workspace.name) || workspace.id, broken: brokenRows, needsYou, asks, selfRepairing, working,
      fine: { count: working, line: working ? `${plural(working, 'cosa en marcha', 'cosas en marcha')}, nada que revisar` : 'Todo en orden, nada que revisar' },
    };
  });
  const oldest = p => Math.min(...[...p.broken, ...p.needsYou].map(r => ms(r.at)).filter(Number.isFinite), Infinity);
  projects.sort((a, b) => (b.broken.length > 0) - (a.broken.length > 0) || (b.needsYou.length > 0) - (a.needsYou.length > 0) || oldest(a) - oldest(b) || a.name.localeCompare(b.name));
  return { projects, pending, broken, updatedAt: iso(now), asks: askTotal, selfRepairing: selfTotal, done: doneRows(feed, projects), autopilot: autopilotOf(feed) };
}

// Finished work (global.feed done[], newest last) of known projects, newest first. Texts are untrusted: plain strings only.
function doneRows(feed, projects) {
  const names = new Map(projects.map(p => [p.workspaceId, p.name])), seen = new Set(), rows = [];
  itemsOf(obj(feed).done).forEach((raw, index) => {
    const d = obj(raw), id = text(d.id), workspaceId = text(d.workspaceId);
    if (!id || seen.has(id) || !names.has(workspaceId) || !['card', 'integration'].includes(d.kind)) return;
    seen.add(id);
    const at = ms(text(d.at));
    rows.push({ id, workspaceId, project: names.get(workspaceId), kind: d.kind, title: plain(d.title) || 'Sin título', at: iso(at), _order: [Number.isFinite(at) ? at : -Infinity, index] });
  });
  return rows.sort((a, b) => (b._order[0] - a._order[0]) || b._order[1] - a._order[1]).map(({ _order, ...row }) => row);
}

export const AUTOPILOT_MAX = 2;
function autopilotOf(feed) {
  const a = obj(obj(feed).autopilot);
  return { enabled: typeof a.enabled === 'boolean' ? a.enabled : true, max: count(a.max) || AUTOPILOT_MAX };
}

const SUPERVISOR = {
  disabled: ['Desactivado', 'neutral'], idle: ['En espera', 'neutral'], pending: ['Esperando para resumir', 'working'],
  running: ['Resumiendo', 'working'], error: ['Con error', 'danger'], unavailable: ['No disponible', 'warning'],
  'rate-limited': ['Límite por hora alcanzado', 'warning'],
};

export const SUMMARY_STALE_MS = 86400000;
// Untrusted host text as one plain line: no control characters, collapsed spaces.
const plain = value => text(value).replace(/[\u0000-\u001f\u007f-\u009f]+/g, ' ').replace(/\s+/g, ' ').trim();

export function supervisorLine(data, now = Date.now()) {
  const d = obj(data), [state, tone] = SUPERVISOR[d.status] || ['Sin datos', 'neutral'];
  const usage = obj(d.usage), count = usage.callsLastHour, max = usage.maxCallsPerHour;
  const at = typeof d.summaryAt === 'number' ? d.summaryAt : Date.parse(d.summaryAt);
  const summaryText = text(d.summary).trim();
  const error = d.status === 'error' ? plain(d.error).slice(0, 300) : '';
  return {
    state: error ? `${state}: ${error}` : state, tone,
    calls: d.status === 'rate-limited' && Number.isFinite(count) && Number.isFinite(max) ? `${count} de ${max} llamadas en la última hora` : null,
    ago: Number.isFinite(at) ? ago(at, now) : '',
    stale: Number.isFinite(at) && now - at > SUMMARY_STALE_MS,
    summary: summaryText ? { text: summaryText, at: Number.isFinite(at) ? new Date(at).toISOString() : null } : null,
  };
}

const ALERT_STATE = { stalled: 'Estancado', unattended: 'Sin atender' };
const SUGGESTION = { unblock: 'Sugerencia: desbloquear', 'review-integration': 'Sugerencia: revisar la incorporación', 'resume-parent': 'Sugerencia: retomar la tarea madre' };

// Supervisor alerts as inbox rows. Texts are untrusted data: only strings, shown as plain text.
// An alert whose entity is already a row of the repo (asks or selfRepairing) is not repeated.
export function alertRows(workspaceId, supervisor, existing = []) {
  const known = new Set(itemsOf(existing).flatMap(r => [text(r?.id), text(r?.id).replace(/^(card|feed):/, ''), text(r?.action?.target)]).filter(Boolean));
  const seen = new Set(), rows = [];
  for (const raw of itemsOf(obj(supervisor).alerts)) {
    const a = obj(raw), state = ALERT_STATE[a.kind], entityId = text(a.entityId);
    if (!state || (entityId && known.has(entityId))) continue;
    const key = `${a.kind}:${entityId || rows.length}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const task = entityId.startsWith('task_'), title = plain(a.title);
    const atMs = typeof a.at === 'number' ? a.at : ms(text(a.at));
    const reason = [!title && task && `ID ${entityId.slice(5, 13)}`, SUGGESTION[a.suggestedAction]].filter(Boolean).join(' · ');
    rows.push({
      id: `alert:${key}`, workspaceId, kind: 'task', title: title || 'Encargo sin título', state, reason, at: iso(atMs),
      action: task ? { kind: 'open-card', label: 'Abrir tarea', target: entityId } : null,
    });
  }
  return rows;
}

// The global Phantom session: synthetic workspace (never in the store) and its chat node.
export const GLOBAL_WORKSPACE = 'global';
export const GLOBAL_LABEL = 'Phantom (global)';

// Where a composer message goes: the row's project, else the selected one
// (the global session when 'global' is selected), else the most urgent project.
export function routeTarget(inbox, options) {
  const { selectedWorkspaceId, rowWorkspaceId } = obj(options);
  const ids = itemsOf(inbox?.projects).map(p => p?.workspaceId);
  if (rowWorkspaceId && ids.includes(rowWorkspaceId)) return { workspaceId: rowWorkspaceId, why: 'row' };
  if (selectedWorkspaceId === GLOBAL_WORKSPACE) return { workspaceId: GLOBAL_WORKSPACE, why: 'global' };
  if (selectedWorkspaceId && ids.includes(selectedWorkspaceId)) return { workspaceId: selectedWorkspaceId, why: 'selected' };
  return ids.length ? { workspaceId: ids[0], why: 'urgent' } : { workspaceId: null, why: 'none' };
}

export { integrationGroups, leadNeed, sessionState };

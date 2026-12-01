import { timeOf, ago } from './activityModel.mjs';
import { planSummary } from './plan-view.mjs';
import { collapseRows } from './attention-levels.mjs';

const providerLabels = { claude: 'Claude', opencode: 'OpenCode', codex: 'Codex', terminal: 'Terminal' };

export function providerOf(node) {
  const provider = node.data?.chat?.provider;
  return ['claude', 'opencode', 'codex'].includes(provider) ? provider : 'terminal';
}

export function sessionTitle(node) {
  let title = (node.title || '').trim();
  // Fallback: the bound card's own title, before the provider name.
  if (!title || title === 'Terminal') title = String(node.data?.agent?.cardTitle || '').trim();
  if (!title || title === 'Terminal') return providerLabels[providerOf(node)];
  title = title.replace(/…$/, '').trimEnd();
  // Remove unfinished punctuation left by a previously truncated title.
  title = title.replace(/[\s(]+$/, '');
  while (title.endsWith(')') && (title.match(/\)/g) || []).length > (title.match(/\(/g) || []).length) {
    title = title.slice(0, -1).trimEnd();
  }
  const sentenceEnd = title.indexOf('. ');
  if (sentenceEnd !== -1) return title.slice(0, sentenceEnd);
  if (title.length > 60) {
    const space = title.lastIndexOf(' ', 59);
    title = `${title.slice(0, space > 0 ? space : 60).trimEnd()}…`;
  }
  return title;
}

const monogramStopwords = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'y', 'en', 'con', 'para', 'por', 'a']);
const initialOf = word => (word.match(/[\p{L}\p{N}]/u) || Array.from(word))[0] || '';

export function sessionMonogram(title) {
  const text = String(title ?? '').trim();
  if (!text) return '';
  const number = text.match(/(\d+)$/);
  const words = text.split(/\s+/).filter(word => /[\p{L}\p{N}]/u.test(word));
  if (number) {
    const digits = number[1];
    if (digits.length > 1) return digits.slice(-2);
    const head = words.length > 1 || text.length > digits.length ? initialOf(words[0] || '') : '';
    return `${/\d/.test(head) ? '' : head}${digits}`.toLocaleUpperCase('es');
  }
  if (!words.length) return Array.from(text)[0] || '';
  const significant = words.filter(word => !monogramStopwords.has(word.toLocaleLowerCase('es')));
  const pool = significant.length ? significant : words;
  if (pool.length === 1) return Array.from(pool[0].replace(/[^\p{L}\p{N}]/gu, '')).slice(0, 2).join('').toLocaleUpperCase('es');
  return `${initialOf(pool[0])}${initialOf(pool[1])}`.toLocaleUpperCase('es');
}

function planProgress(plan) {
  if (!plan) return null;
  const { done, total } = plan;
  const ratio = plan.tone === 'done' ? 1 : Math.min(1, Math.max(0, total ? done / total : 0));
  return { done, total, ratio, label: plan.tone === 'done' ? 'Plan completo' : `Fase ${plan.index} de ${total}` };
}

export function buildSessionRows(nodes = [], sessions = {}, now = Date.now()) {
  const visible = nodes.filter(node => !node.data?.hidden);
  const rows = visible.filter(node => node.type === 'terminal').map(node => {
    const provider = providerOf(node);
    const session = sessions[node.id];
    return {
      id: node.id, node, provider, providerLabel: providerLabels[provider],
      title: sessionTitle(node), fullTitle: node.title,
      tone: session?.tone || 'unknown', statusLabel: session?.label || 'Estado desconocido',
      needsYou: Boolean(session?.needsYou),
      time: ago(timeOf(session), now),
      model: node.data?.chat?.models?.[provider]?.split('/').pop() || '',
      resources: [],
      plan: planSummary(node.data?.plan),
    };
  });
  const counts = new Map();
  const occurrences = new Map();
  const owners = new Map();
  for (const row of rows) {
    counts.set(row.title, (counts.get(row.title) || 0) + 1);
    const sessionId = sessions[row.id]?.id || row.node.data?.sessionId;
    if (sessionId && !owners.has(sessionId)) owners.set(sessionId, row);
  }
  for (const row of rows) {
    if (counts.get(row.title) > 1) {
      const number = (occurrences.get(row.title) || 0) + 1;
      occurrences.set(row.title, number);
      row.title = `${row.title} ${number}`;
    }
    row.monogram = sessionMonogram(row.title);
    row.progress = planProgress(row.plan);
  }
  const resources = [];
  for (const node of visible) {
    if (node.type === 'terminal') continue;
    const owner = node.type === 'browser' && owners.get(node.data?.agentTerminal);
    (owner ? owner.resources : resources).push(node);
  }
  rows.sort((a, b) => sessionPriority(a) - sessionPriority(b));
  return { rows, resources };
}

export const sessionPriority = row => row.needsYou ? 0 : row.tone === 'working' ? 1 : 2;

const sessionGroups = [
  { key: 'attention', label: 'Necesitan tu atención' },
  { key: 'working', label: 'Trabajando' },
  { key: 'rest', label: 'En reposo' },
];

export function groupSessionRows(rows = []) {
  return sessionGroups
    .map((group, index) => ({ ...group, rows: rows.filter(row => sessionPriority(row) === index) }))
    .filter(group => group.rows.length);
}

// Scale: a group shows its first rows and the selected one; past ten sessions
// every row becomes a single compact line.
export const RAIL_ROW_LIMIT = 6;
export const RAIL_COMPACT_AFTER = 10;
export const railDensity = count => (count > RAIL_COMPACT_AFTER ? 'compact' : 'normal');

export function visibleSessionRows(rows = [], { expanded = false, selected = [], limit = RAIL_ROW_LIMIT } = {}) {
  const collapsible = collapseRows(rows, { limit }).hidden > 0;
  const { visible, hidden } = collapseRows(rows, { limit, expanded });
  if (!hidden) return { visible, hidden: 0, collapsible };
  const shown = new Set(visible);
  const pinned = rows.filter(row => !shown.has(row) && selected.includes(row.id));
  return { visible: [...visible, ...pinned], hidden: hidden - pinned.length, collapsible };
}

const statusWords = [
  [/permiso|confiar/i, 'Permiso'], [/pregunta|respuesta/i, 'Pregunta'], [/error|fall|código/i, 'Error'],
  [/bloque/i, 'Bloqueada'], [/turno|termin/i, 'Terminó'], [/cerrad/i, 'Cerrada'],
  [/conexión|perdida/i, 'Desconectada'], [/desconocid/i, 'Desconocido'],
];
export function statusWord(row) {
  const label = row?.statusLabel || '';
  const match = statusWords.find(([pattern]) => pattern.test(label));
  if (match) return match[1];
  return row?.needsYou ? 'Atención' : row?.tone === 'working' ? 'Trabajando' : 'Reposo';
}

// Ctrl+Shift+F: every panel of the project, terminals classified by what they
// need from you; the rest of the panels follow as one plain group.
export function groupPanelIndex(nodes = [], sessions = {}, now = Date.now()) {
  const byId = new Map(nodes.map(n => [n.id, n]));
  const terminals = buildSessionRows(nodes.map(n => (n.data?.hidden ? { ...n, data: { ...n.data, hidden: false } } : n)).filter(n => n.type === 'terminal'), sessions, now).rows;
  const groups = groupSessionRows(terminals).map(group => ({ ...group, items: group.rows.map(row => ({ node: byId.get(row.id), status: row.statusLabel, state: group.key, time: row.time, provider: row.providerLabel })) }));
  const others = nodes.filter(n => n.type !== 'terminal');
  if (others.length) groups.push({ key: 'other', label: 'Otros paneles', rows: others, items: others.map(node => ({ node, status: '', state: 'other', time: '', provider: '' })) });
  return groups;
}

// Ctrl+Shift+P: what each project is doing. Declared agent status is all a
// project that is not open has; the open one also passes its live sessions.
const NEEDS = new Set(['blocked', 'awaiting_approval', 'needs_approval', 'awaiting_input', 'waiting_for_input', 'needs_input', 'failed', 'error']);
const BUSY = new Set(['running', 'working', 'doing', 'verifying', 'recovering']);
export function projectStatus(project, sessions = null) {
  const terminals = (project?.nodes || []).filter(n => n.type === 'terminal' && !n.data?.hidden);
  let needs = 0, working = 0;
  for (const node of terminals) {
    const live = sessions?.[node.id], declared = node.data?.agent?.status;
    if (live ? live.needsYou : NEEDS.has(declared)) needs++;
    else if (live ? live.tone === 'working' : BUSY.has(declared)) working++;
  }
  const alerts = (project?.attention || []).filter(a => !a.acknowledgedAt && !a.acknowledged && !a.acked).length;
  const attention = needs || (sessions ? 0 : alerts);
  const state = attention ? 'attention' : working ? 'working' : 'rest';
  const label = attention ? `${attention} ${attention === 1 ? 'necesita' : 'necesitan'} tu atención` : working ? `${working} trabajando` : terminals.length ? 'En reposo' : 'Sin sesiones';
  return { state, label, needs: attention, working, sessions: terminals.length };
}

// A closed project's rows read the same declared status as its header.
function declaredSessions(nodes = []) {
  const sessions = {};
  for (const node of nodes) {
    const declared = node.data?.agent?.status;
    sessions[node.id] = NEEDS.has(declared) ? { needsYou: true, tone: 'attention', label: 'Te necesita' }
      : BUSY.has(declared) ? { tone: 'working', label: 'Trabajando' } : { tone: 'idle', label: 'En reposo' };
  }
  return sessions;
}

// Rail grouped by project: the open one first with its live rows, then every
// other project with the sessions its saved nodes declare.
export function groupProjectRows(projects = [], active = null, { nodes = [], sessions = {}, now = Date.now() } = {}) {
  const current = active ? projects.find(project => project.id === active.id) || active : null;
  const open = current ? [{ project: current, active: true, rows: buildSessionRows(nodes, sessions, now).rows, needs: projectStatus({ ...current, nodes }, sessions).needs }] : [];
  const others = projects.filter(project => project !== current && (!current || project.id !== current.id)).map(project => ({
    project, active: false, rows: buildSessionRows(project.nodes || [], declaredSessions(project.nodes), now).rows, needs: projectStatus(project, {}).needs,
  }));
  return [...open, ...others];
}

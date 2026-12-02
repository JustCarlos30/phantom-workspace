// Titi's voice: what the dock says and what Titi does, read from the activity
// model (buildActivity). Pure: no DOM, no clock. Titi does what the agent does.
import { freshness } from './activityModel.mjs';

const text = value => typeof value === 'string' ? value.trim() : '';
const MAX = 72;
const cut = value => value.length > MAX ? `${value.slice(0, MAX - 1)}…` : value;

// The verb of the step in progress: what the first word says the agent is doing.
const VERBS = [
  ['delegando', 'Delegando', /^(?:task|agent|subagents?|subagentes?|delegar|delegando|delega|encarga|encargando)\b/i],
  ['leyendo', 'Leyendo', /^(?:read|reading|view|cat|leer|leyendo|lee)\b/i],
  ['buscando', 'Buscando', /^(?:grep|glob|search|searching|find|rg|websearch|buscar|buscando|busca)\b/i],
  ['escribiendo', 'Escribiendo', /^(?:edit|multiedit|write|writing|apply_patch|patch|editar|editando|edita|escribir|escribiendo|escribe)\b/i],
];

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** The verb and its target for one step line, e.g. «Read src/a.css» → leyendo · src/a.css. */
export function stepVerb(step, { delegates = 0 } = {}) {
  const line = text(step).replace(/\s+/g, ' ');
  for (const [state, word, pattern] of VERBS) {
    const match = line.match(pattern);
    if (!match) continue;
    if (state === 'delegando') return { state, word, lead: plural(Math.max(1, delegates), 'subagente', 'subagentes') };
    const lead = line.slice(match[0].length).replace(/^[\s:·-]+/, '').split(' · ')[0].trim();
    return { state, word, lead: cut(lead) };
  }
  if (/subagente|deleg/i.test(line)) return { state: 'delegando', word: 'Delegando', lead: plural(Math.max(1, delegates), 'subagente', 'subagentes') };
  return { state: 'pensando', word: 'Pensando', lead: cut(line.split(' · ')[0]) };
}

/**
 * What Titi and the dock say now.
 * state: Titi's rig state · word + lead: the dock's text (empty = say nothing)
 * count: how many need you (the amber dot and the count) · target: the panel that needs you
 * silent: nothing is happening and nobody needs you, so the dock shows no status control.
 */
export function titiVoice(activity) {
  const fresh = freshness(activity || {});
  const needs = activity?.needs || [], count = needs.length;
  const target = needs.find(item => item.nodeId)?.nodeId || null;
  if (fresh.state === 'offline') return { state: 'idle', word: '', lead: '', count, target, silent: false };
  const current = activity?.current || [];
  const row = current.find(item => item.tone === 'working');
  if (row) {
    const delegates = current.filter(item => item.target === 'tasks' && item.tone === 'working').length;
    const verb = stepVerb(row.step, { delegates });
    return { ...verb, count, target, silent: false };
  }
  return { state: 'esperando', word: '', lead: '', count, target, silent: !count && fresh.state === 'fresh' };
}

const keys = list => new Set((list || []).map(item => item.key).filter(Boolean));
const FAILED = ['failed', 'checks', 'conflict', 'lost', 'returned'];
const ASKED = ['permission', 'approval'];

const ASKING = ['question', 'permission', 'approval'];
const noticeTarget = item => {
  const cardId = text(item.cardId) || (item.target === 'tasks' ? text(item.id) : '');
  const nodeId = text(item.nodeId);
  const kind = item.target === 'phantom' || item.target === 'integration' ? 'orchestrator' : cardId ? 'card' : nodeId ? 'session' : 'orchestrator';
  return { cardId, nodeId, kind };
};
const noticeName = item => text(item.headline) || text(item.title) || 'una tarea';

/**
 * The orchestrator's notice between two activity snapshots, or null:
 * { key, kind, tone, title, sub, sticky, target }. The first snapshot never
 * notices. Priority: fallo > pregunta > termino/integro > encarga.
 */
export function titiNotice(previous, next) {
  if (!previous || !next) return null;
  const make = (item, kind, tone, title, sub = '', sticky = false) => ({ key: `${kind}:${item.key}`, kind, tone, title: cut(title), sub: cut(sub), sticky, target: noticeTarget(item) });
  const failedBefore = keys([...(previous.needs || []).filter(item => FAILED.includes(item.need)), ...(previous.stuck || [])]);
  const failed = [...(next.needs || []).filter(item => FAILED.includes(item.need)), ...(next.stuck || [])].find(item => item.key && !failedBefore.has(item.key));
  if (failed) return make(failed, 'fallo', 'danger', text(failed.headline) || text(failed.title) || text(failed.label) || 'Algo falló', text(failed.context), true);
  const askedBefore = keys(previous.needs);
  const asked = (next.needs || []).find(item => item.key && !askedBefore.has(item.key) && !FAILED.includes(item.need) && (item.target === 'phantom' || ASKING.includes(item.need)));
  if (asked) return make(asked, 'pregunta', 'attention', text(asked.label) || 'Necesito tu respuesta', text(asked.headline), true);
  const was = keys(previous.finished);
  const done = (next.finished || []).filter(item => item.key && !was.has(item.key) && item.tone === 'done');
  const merged = done.find(item => item.target === 'integration');
  if (merged) {
    const branch = text(merged.branch) || text(merged.headline) || text(merged.title) || 'una rama';
    const base = text(merged.base) || text(merged.baseBranch);
    return make(merged, 'integro', 'success', `Integré ${branch} en main`, base ? `Base ${base}` : '');
  }
  const finished = done.find(item => item.target === 'tasks');
  if (finished) return make(finished, 'termino', 'success', `Terminó «${noticeName(finished)}»`);
  const started = keys((previous.current || []).filter(item => item.target === 'tasks'));
  const launched = (next.current || []).find(item => item.target === 'tasks' && item.tone === 'working' && item.key && !started.has(item.key));
  if (launched) return make(launched, 'encarga', 'working', `Lancé ${noticeName(launched)}`);
  return null;
}

/**
 * A one-off moment between two activity snapshots, or null. Only real changes
 * of the model fire: a task or branch that finished (termino), something that
 * failed (fallo), a permission that was answered and the session went back to
 * work (asiente), a task that started (encarga). The first snapshot never fires.
 */
export function titiMoment(previous, next) {
  if (!previous || !next) return null;
  const was = keys(previous.finished), failedBefore = keys([...(previous.needs || []).filter(item => FAILED.includes(item.need)), ...(previous.stuck || [])]);
  const failed = [...(next.needs || []).filter(item => FAILED.includes(item.need)), ...(next.stuck || [])];
  if (failed.some(item => item.key && !failedBefore.has(item.key))) return 'fallo';
  if ((next.finished || []).some(item => item.key && !was.has(item.key) && item.tone === 'done')) return 'termino';
  const nowKeys = keys(next.needs), working = new Set((next.current || []).filter(item => item.tone === 'working').map(item => item.nodeId).filter(Boolean));
  if ((previous.needs || []).some(item => ASKED.includes(item.need) && !nowKeys.has(item.key) && item.nodeId && working.has(item.nodeId))) return 'asiente';
  const started = keys((previous.current || []).filter(item => item.target === 'tasks'));
  if ((next.current || []).some(item => item.target === 'tasks' && item.tone === 'working' && !started.has(item.key))) return 'encarga';
  return null;
}

// Modelo puro del recorrido de una terminal: qué hace, en qué fase va, a quién delegó y qué le impide avanzar.
// Solo consume datos ya existentes (node.data.plan, node.data.agent[.run], mensajes del chat, controllers);
// no abre transportes ni inventa eventos: un socket futuro solo cambia los argumentos y se vuelve a calcular.
//
// terminalJourney({ node, screenState, connected = true, messages = [], running = false, controllers = [], now = Date.now(), quota, integration })
// → {
//   tone:           uno de TONES (session-state): 'working' | 'attention' | 'error' | 'success' | 'idle',
//   statusLabel:    string,                     // label de sessionState, más « · detail» si lo hay; nunca vacía
//   state, detail:  resultado completo de sessionState y su detail
//   needsAttention: boolean,                    // true solo si espera una decisión de la persona
//   activity:       null | { label, detail, source: 'request'|'tool'|'run'|'step', status, at, age, warning },
//                   //   label: propósito cotidiano; detail: texto técnico original (comando, ruta);
//                   //   status: 'running'|'done'|'error'|'stopped'|''; at: ms o null; age: '12 s' o ''
//   phases:         [{ key, label, kind, status, detail, note, current, taskId }],
//                   //   status: 'done'|'current'|'blocked'|'pending'|'stopped'|'unknown'; vacío si no hay plan ni run
//                   //   note: lo que la franja dice tras la fase (nota del plan, dato del run o título del bloqueo)
//   track:          'Plan' | 'Cola' | 'Encargo' | '',  // rótulo de la franja: plan del nodo (Cola en el orquestador) o run
//   delegates:      { total, running, items: [{ key, id, source: 'subagent'|'child'|'task', type, label, status, statusLabel, activity }] },
//                   //   status: 'running'|'done'|'error'|'stopped'|'blocked'|'pending'|'unknown'
//   blocker:        null | { kind: 'decision'|'human'|'recovery'|'wait'|'unknown', title, summary, remedy, commands, retryAt, autonomy },
//   lastEventAt:    string ISO | null,          // la señal más reciente conocida; null si no hay ninguna
// }
// El estado sale de sessionState(); este módulo solo traduce mensajes, pantalla y run a sus entradas.
import { runProgressView, formatDuration } from './run-progress-view.mjs';
import { phaseState } from './plan-view.mjs';
import { phantomCallKind, PHANTOM_CALL_LABEL } from './phantom-run-link.mjs';
import { sessionState, stepVerb, stepState, childState } from './session-state.mjs';

const list = value => Array.isArray(value) ? value : [];
const when = value => { const t = typeof value === 'number' ? value : Date.parse(value); return Number.isFinite(t) ? t : null; };
const clean = (value, max = 240) => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '';
const ageOf = (at, now) => at == null ? '' : formatDuration(Math.max(0, now - at));

const TOOL_KINDS = [
  [/^(read|view|cat|notebookread)/, 'read'], [/^(edit|multiedit|write|patch|apply|notebookedit)/, 'edit'],
  [/^(bash|shell|exec|run)/, 'shell'], [/^(grep|glob|search|list|ls|find|toolsearch)/, 'search'],
  [/^(web|fetch)/, 'web'], [/^(task|agent)/, 'agent'], [/^todo/, 'todo'],
];
export const toolKind = name => TOOL_KINDS.find(([pattern]) => pattern.test(clean(name, 120).toLowerCase()))?.[1] || 'other';
// Mismo verbo que la fila del hilo (stepVerb); las llamadas a Phantom conservan el vocabulario de phantom-run-link.
function describe(name, detail, live) {
  const tool = clean(name, 120), tech = clean(detail);
  const call = phantomCallKind({ type: 'tool', name: tool, input: tech || undefined, detail: tech });
  if (call) return { label: PHANTOM_CALL_LABEL[call], detail: tech || tool, phantom: true };
  if (!tool) return { label: '', detail: tech, phantom: false };
  const kind = toolKind(tool), verb = stepVerb(kind, live ? 'running' : 'done');
  return { label: kind === 'other' ? `${verb} ${tool}` : verb, detail: tech, phantom: false };
}

const TOOL_STATUS = { running: 'running', done: 'done', completed: 'done', error: 'error', failed: 'error', stopped: 'stopped' };

function requestsOf(messages) {
  const found = { permission: null, question: null };
  for (const message of list(messages)) for (const part of list(message?.parts)) {
    if (part?.status !== 'pending' || (part.type !== 'permission' && part.type !== 'question')) continue;
    found[part.type] = { part, at: when(message.createdAt) };
  }
  return found;
}

function toolsOf(messages) {
  let live = null, last = null;
  for (const message of list(messages)) for (const part of list(message?.parts)) {
    if (part?.type !== 'tool' || part.agent || typeof part.name !== 'string') continue;
    const entry = { part, at: when(message.createdAt) };
    last = entry;
    if (part.status === 'running' && message.status === 'streaming') live = entry;
  }
  return { live, last };
}

function activityOf({ requests, tools, run, agent, now }) {
  const candidates = [];
  const request = requests.permission || requests.question;
  if (request) {
    const { part, at } = request;
    const question = clean(part.questions?.[0]?.question, 240);
    candidates.push({ rank: 0, source: 'request', label: part.type === 'permission' ? `Pide permiso${part.tool ? ` para ${clean(part.tool, 80)}` : ''}` : 'Hace una pregunta', detail: part.type === 'permission' ? clean(part.detail) : question, status: '', at });
  }
  if (tools.live) {
    const { part, at } = tools.live, text = describe(part.name, part.detail || part.input?.command || part.input?.cmd, true);
    candidates.push({ rank: 1, source: 'tool', label: text.label, detail: text.detail, status: 'running', at });
  }
  const runText = clean(run?.activity);
  if (runText) {
    const [head, ...rest] = runText.split(' · ');
    const text = describe(head, rest.join(' · '), !['completed', 'blocked', 'cancelled'].includes(run.phase));
    candidates.push({ rank: 2, source: 'run', label: text.label || runText, detail: text.label ? text.detail : '', status: '', at: when(run.lastEventAt) });
  }
  const step = clean(agent?.step);
  if (step) candidates.push({ rank: 3, source: 'step', label: step, detail: '', status: '', at: when(agent.updatedAt) });
  if (tools.last && !tools.live) {
    const { part, at } = tools.last, text = describe(part.name, part.detail || part.input?.command || part.input?.cmd, false);
    candidates.push({ rank: 4, source: 'tool', label: text.label, detail: text.detail, status: part.status === 'running' ? '' : TOOL_STATUS[part.status] || '', at });
  }
  const pool = candidates.filter(item => item.rank === 0).length ? candidates.filter(item => item.rank === 0) : candidates.filter(item => item.rank === 1).length ? candidates.filter(item => item.rank === 1) : candidates;
  const best = pool.reduce((top, item) => !top || (item.at ?? -Infinity) > (top.at ?? -Infinity) || ((item.at ?? -Infinity) === (top.at ?? -Infinity) && item.rank < top.rank) ? item : top, null);
  return best && best.label ? { label: best.label, detail: best.detail, source: best.source, status: best.status, at: best.at, age: ageOf(best.at, now), warning: '' } : null;
}

export const PLAN_STATUS = { done: 'done', running: 'current', blocked: 'blocked', pending: 'pending' };
const KINDS = [[/discover|descubr|explor|investig/, 'discovery'], [/plan/, 'planning'], [/check/, 'checks'], [/judge|juez|review|revis/, 'judge'], [/repair|repar/, 'repair'], [/integra|merge/, 'integration'], [/develop|desarrol|implement/, 'develop']];
export const kindOf = phase => { const text = `${phase.kind || ''} ${phase.key || ''} ${phase.title || ''}`.toLowerCase(); return KINDS.find(([pattern]) => pattern.test(text))?.[1] || 'step'; };

function planPhases(plan, view) {
  const phases = list(plan?.phases);
  if (!phases.length) return null;
  const running = phases.findIndex(phase => phase.status === 'running'), focus = running >= 0 ? running : phases.findIndex(phase => phase.status === 'blocked');
  return phases.map((phase, index) => {
    const status = PLAN_STATUS[phase.status] || 'unknown';
    const live = index === focus && view && !view.terminal && phase.taskId && phase.taskId === view.taskId;
    const running = live ? sessionState({ run: { phase: view.phase } }).label : '';
    return {
      key: String(phase.key ?? index), label: clean(phase.title, 80) || `Fase ${index + 1}`, kind: kindOf(phase), status,
      detail: running || (status === 'blocked' && phase.note ? clean(phase.note) : PLAN_STATUS[phase.status] ? phaseState(phase) : ''),
      note: running || clean(phase.note), current: index === focus, taskId: phase.taskId ? String(phase.taskId) : '',
    };
  });
}

// Solo lo que el orden del run prueba. Secuencia agent → checks → repair → judge: toda fase anterior a la actual está hecha
// (en repair, Desarrollo y Checks; en judge, además Reparación si round > 0). En estado terminal se conserva el camino:
// Desarrollo hecho, Checks hecho si round > 0 o si el log del run lo menciona, Reparación con sus rondas si round > 0 y, al final,
// Bloqueado/Terminado/Cancelado. Juez y demás fases sin dato no se inventan como hechas.
function runPhases(run, view, integrated = false) {
  const item = (key, label, kind, status, detail = '', note = detail) => ({ key, label, kind, status, detail, note, current: status === 'current' || status === 'blocked', taskId: '' });
  const out = [], round = Math.max(0, Number(run.round) || 0), phase = view.phase;
  const rounds = `${Math.max(1, round)} ${Math.max(1, round) === 1 ? 'ronda' : 'rondas'}`;
  if (!view.terminal) {
    if (phase === 'waiting') return [item('waiting', 'Espera', 'wait', 'current', 'Esperando eventos')];
    const order = ['agent', 'checks', 'repair', 'judge'], at = order.indexOf(phase);
    const state = key => at < 0 ? 'pending' : order.indexOf(key) < at ? 'done' : order.indexOf(key) === at ? 'current' : 'pending';
    out.push(item('agent', 'Desarrollo', 'develop', state('agent')));
    out.push(item('checks', 'Checks', 'checks', state('checks')));
    if (phase === 'repair' || round > 0) out.push(item('repair', 'Reparación', 'repair', phase === 'repair' ? 'current' : 'done', phase === 'repair' ? `ronda ${Math.max(1, round)}` : rounds));
    out.push(item('judge', 'Juez', 'judge', state('judge')));
    if (phase === 'children' || view.children.total > 0) out.push(item('children', 'Hijos', 'children', phase === 'children' ? 'current' : 'pending', view.children.total ? `${view.children.done} de ${view.children.total}` : ''));
    return out;
  }
  out.push(item('agent', 'Desarrollo', 'develop', 'done'));
  if (round > 0 || list(run.log).some(entry => /check/i.test(String(entry?.text || '')))) out.push(item('checks', 'Checks', 'checks', 'done'));
  if (round > 0) out.push(item('repair', 'Reparación', 'repair', 'done', rounds));
  if (view.children.total > 0) out.push(item('children', 'Hijos', 'children', 'pending', `${view.children.done} de ${view.children.total}`));
  if (phase === 'completed') out.push(item('completed', 'Lista', 'end', 'done', integrated ? '' : 'Sin datos de integración'));
  else if (phase === 'blocked') out.push(item('blocked', 'Bloqueada', 'end', 'blocked', '', clean(view.blocker?.title)));
  else out.push(item('cancelled', 'Cancelado', 'end', 'stopped'));
  return out;
}

const INTEGRATION = { queued: ['current', 'en cola'], merging: ['current', 'integrando'], merged: ['done', 'hecha'], conflict: ['blocked', 'conflicto'], rejected: ['blocked', 'rechazada'] };

// Única franja para plan y run; Integración solo se añade cuando llega su estado.
function phasesOf({ plan, run, view, integration }) {
  const status = integration && typeof integration === 'object' ? integration.status : '';
  const phases = planPhases(plan, view) || (run && view ? runPhases(run, view, !!status) : []);
  if (status) {
    const [phaseStatus, detail] = INTEGRATION[status] || ['unknown', ''];
    phases.push({ key: 'integration', label: 'Integración', kind: 'integration', status: phaseStatus, detail, note: detail, current: phaseStatus === 'current' || phaseStatus === 'blocked', taskId: '' });
  }
  return phases;
}

const DELEGATE_STATUS = { running: 'running', starting: 'running', done: 'done', completed: 'done', error: 'error', failed: 'error', lost: 'error', stopped: 'stopped', cancelled: 'stopped', blocked: 'blocked', pending: 'pending', waiting: 'pending' };
// Tono y palabra del vocabulario de sesión; «Perdido» y «Detenida» conservan lo que childState no nombra.
function delegateState(raw) {
  if (raw === 'lost') return { tone: 'error', label: 'Perdido' };
  if (raw === 'stopped') { const step = stepState('stopped'); return { tone: step.tone, label: step.word }; }
  return childState(raw === 'starting' ? 'running' : raw === 'waiting' ? 'pending' : raw);
}

function delegatesOf({ nodeId, messages, run, controllers }) {
  const byKey = new Map();
  // Misma identidad = una sola fila; la observación más reciente (última en el orden recibido) prevalece.
  const add = item => { const { tone, label } = item.reused ? childState(item.raw, { reused: true }) : delegateState(item.raw); byKey.set(item.key, { key: item.key, id: item.id, source: item.source, type: item.type || '', label: item.label, status: DELEGATE_STATUS[item.raw] || 'unknown', statusLabel: label, tone, activity: item.activity || '' }); };
  for (const message of list(messages)) for (const part of list(message?.parts)) {
    if (part?.type !== 'tool' || !part.agent || typeof part.agent !== 'object' || Array.isArray(part.agent) || part.id == null || part.id === '') continue;
    const steps = list(part.agent.steps), step = part.status === 'running' ? steps.findLast(entry => entry.status === 'running') || steps.at(-1) : null;
    add({ key: `subagent:${part.id}`, id: String(part.id), source: 'subagent', type: typeof part.agent.type === 'string' ? part.agent.type : '', label: clean(part.detail || part.name, 160), raw: part.status, activity: step ? clean(`${step.name || ''} ${step.detail || ''}`) : '' });
  }
  for (const child of list(run?.children?.items)) if (child?.key != null) add({ key: `child:${child.key}`, id: String(child.key), source: 'child', label: clean(String(child.key), 160), raw: child.status, reused: !!child.reused, activity: clean(child.activity) });
  for (const controller of list(controllers)) {
    if (!controller || typeof nodeId !== 'string' || !nodeId || controller.origin?.nodeId !== nodeId || (run?.taskId && controller.taskId === run.taskId)) continue;
    const id = String(controller.taskId || controller.id || '');
    if (id) add({ key: `task:${id}`, id, source: 'task', type: 'Phantom', label: clean(controller.title || controller.goal || id, 160), raw: controller.status });
  }
  const items = [...byKey.values()].sort((a, b) => (b.status === 'running') - (a.status === 'running'));
  return { total: items.length, running: items.filter(item => item.status === 'running').length, items };
}

const BLOCKER_KIND = { ask_user: 'decision', human: 'human', auto: 'recovery', orchestrator: 'wait' };
export function terminalJourney({ node, screenState, connected = true, messages = [], running = false, controllers = [], now = Date.now(), quota, integration } = {}) {
  const data = node?.data || {}, agent = data.agent || {}, run = agent.run && typeof agent.run === 'object' ? agent.run : null;
  const view = run ? runProgressView(run, now) : null;
  const requests = requestsOf(messages), tools = toolsOf(messages);
  const blocker = view?.blocker ? {
    kind: BLOCKER_KIND[view.blocker.autonomy] || 'unknown', title: view.blocker.title, summary: view.blocker.summary, remedy: view.blocker.remedy,
    commands: view.blocker.commands, retryAt: view.blocker.retryAt, autonomy: BLOCKER_KIND[view.blocker.autonomy] ? view.blocker.autonomy : '',
  } : null;
  const screen = connected ? screenState : undefined;
  const declared = agent.status;
  const delegates = delegatesOf({ nodeId: node?.id, messages, run, controllers });
  const streaming = list(messages).some(message => message?.status === 'streaming');
  const state = sessionState({
    permission: !!requests.permission || screen === 'awaiting_approval', question: !!requests.question,
    turn: screen === 'awaiting_input' && declared !== 'blocked', running: running || screen === 'working',
    delegating: delegates.running > 0 && !streaming, run: { phase: view?.phase },
    blocker: view?.blocker ? { category: view.blocker.category, autonomy: view.blocker.autonomy, title: view.blocker.title, retryAt: view.blocker.retryAt } : null,
    connected, declared, quota, integration,
  });
  const detail = state.detail;

  const activity = activityOf({ requests, tools, run, agent, now });
  if (activity && view?.warning) activity.warning = view.warning;
  const phases = phasesOf({ plan: data.plan, run, view, integration });
  const track = list(data.plan?.phases).length ? (data.role === 'orchestrator' ? 'Cola' : 'Plan') : phases.length ? 'Encargo' : '';
  const stamps = [when(run?.lastEventAt), when(agent.updatedAt), activity?.at ?? null, ...list(messages).map(message => when(message?.createdAt))].filter(value => value != null);
  return {
    tone: state.tone, statusLabel: detail ? `${state.label} · ${detail}` : state.label, needsAttention: state.needsYou, state, detail,
    activity: activity || (view?.warning ? { label: view.warning, detail: '', source: 'run', status: '', at: null, age: '', warning: view.warning } : null),
    phases, track, delegates, blocker,
    lastEventAt: stamps.length ? new Date(Math.max(...stamps)).toISOString() : null,
  };
}

// Lo último dicho por la sesión, sin la línea cruda de la TUI: nada de «✻ Trabajando… (esc to interrupt)», prompts, marcos ni atajos.
const TUI_NOISE = [/^[✻✶✳✢✽·*●⏺⎿]?\s*[\p{L}]+(…|\.\.\.)(\s|$)/u, /\besc(ape)?\b.{0,4}\b(to )?(interrupt|cancel)\b/i, /\?\s+for shortcuts/i, /^[\s│|╭╮╰╯─━═]*[❯›>]?\s*$/u, /^[\s│|╭╮╰╯─━═]+$/u, /^[\s│|]*[❯›>]\s/u, /\b(shift\+tab|ctrl\+[a-z])\b/i, /\benter to (select|confirm)\b/i];
export function lastSaid(lines) {
  for (const raw of [...list(lines)].reverse()) {
    const line = clean(typeof raw === 'string' ? raw : '', 400).replace(/^[⏺●⎿]\s*/u, '').replace(/^[│|]\s*|\s*[│|]$/gu, '').trim();
    if (line && !TUI_NOISE.some(pattern => pattern.test(line))) return line;
  }
  return '';
}

// Cifras de los archivos tocados: «Terminó: 2 archivos, +23 −9».
export function changeTotals(files) {
  const all = list(files);
  let added = 0, removed = 0;
  for (const file of all) { if (Number.isFinite(file?.added)) added += file.added; if (Number.isFinite(file?.removed)) removed += file.removed; }
  return { count: all.length, added, removed, title: all.length ? `Terminó: ${all.length} ${all.length === 1 ? 'archivo' : 'archivos'}, +${added} −${removed}` : 'Terminó' };
}

// «Ahora» de una sesión vista de lejos (niveles de zoom): los pasos en curso con la fila de paso y las cifras.
// Solo lee lo que terminalJourney() ya calculó; un paso en curso existe si la sesión trabaja o te necesita.
const GLANCE_STEP = { working: 'running', attention: 'blocked', error: 'failed' };
// files (opcional): archivos tocados {path, added, removed}; el paso que nombra uno de ellos lleva su +/−.
export function sessionGlance(view, files) {
  const items = list(view?.delegates?.items);
  const s = GLANCE_STEP[view?.tone];
  const steps = [];
  if (s && view.activity?.label) {
    const target = view.activity.detail || '';
    const file = target && list(files).find(item => item?.path && (item.path === target || item.path.endsWith(`/${target}`) || target.endsWith(`/${item.path}`)));
    steps.push({ key: 'now', kind: 'tool', verb: view.activity.label, target, meta: view.activity.age || '', s, ...(file && Number.isFinite(file.added) && Number.isFinite(file.removed) ? { added: file.added, removed: file.removed } : {}) });
  }
  for (const item of items) if (item.status === 'running') steps.push({ key: item.key, kind: 'delegate', verb: 'Delegando a', target: item.type || '', text: item.label || '', meta: item.statusLabel || '', s: 'running' });
  return { steps, subagents: items.filter(item => item.source === 'subagent').length, runs: items.filter(item => item.source !== 'subagent').length };
}

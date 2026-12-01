import React, { useMemo, useRef, useState } from 'react';
import { ArrowUp, ArrowUpRight, Bell, Bot, ChevronDown, CircleAlert, Cpu, FileDiff, FileText, Folder, GitBranch, GitMerge, Hourglass, Lightbulb, Maximize2, MessageSquare, MessageSquarePlus, Mic, MoreHorizontal as Ellipsis, Pencil, RotateCcw, Search, Settings2, ShieldCheck, Square, SquareTerminal, WifiOff, X } from 'lucide-react';
import '../../design-system/v3/tokens.css';
import '../../design-system/v3/primitives.css';
import '../../design-system/v3/states.css';
import '../../design-system/v3/sidebar-page.css';
import '../../design-system/v3/session.css';
import CanvasNode from '../components/canvas/CanvasNode';
import { lodOf, lodScale } from '../hooks/canvas-lod.mjs';
import { ProviderGlyph } from '../components/Glyphs';
import { demo } from './decorators';
import { noop } from './fixtures';

/* Una sesión es un solo panel con dos interfaces: Chat (data.chat.provider) o
   Terminal. Las dos columnas reciben los mismos datos; «Hoy» monta el
   CanvasNode de producción y «Después» la tarjeta v3. */

// Entrada usa un panel reducido para que quepan dos columnas a 100 %; Zoom usa el tamaño con el que nace una sesión.
const SMALL = { width: 600, height: 520 }, BORN = { width: 960, height: 720 }, TILE = { width: 420, height: 400 };
const PROJECT = 'taller-fantasma';
const CWD = '/synthetic/taller-fantasma';
const FILES = [{ path: 'src/terminal.css', status: 'modified', added: 14, removed: 6 }, { path: 'src/components/TerminalCard.jsx', status: 'modified', added: 9, removed: 3 }];
const CLAUDE = { command: 'claude', agent: 'Claude Code', shell: false };
const ZSH = { command: 'zsh', agent: null, shell: true };
const recent = new Date(Date.now() - 3 * 60000).toISOString();
const running = (lines, screenState = null, foreground = CLAUDE) => ({ status: 'running', screen: 'normal', lines, foreground, screenState });
// Plan: [nombre, estado, encargo, nota]. Estados: done · running · blocked · failed · pending.
const plan = (phases, label) => ({ label, phases: phases.map(([name, state, task, note]) => ({ name, s: state, task, note })) });
// Fila del hilo: paso de herramienta, subagente, encargo de Phantom o sesión coordinada.
const row = (kind, verb, target, extra = {}) => ({ kind, verb, target, s: 'done', ...extra });
const PLAN_WORK = plan([['Explorar', 'done', 'task_a1f3'], ['Implementar', 'running', 'task_b204'], ['Revisar', 'pending'], ['Integrar', 'pending']]);

// state/word/reason/time/plan/thread/now/need: lo que dibuja «Después». agent/tail/activity: lo que recibe producción (el hilo y el plan se convierten abajo).
const SESSIONS = [
  { id: 'creando', label: 'Creando', title: 'Sesión nueva', note: 'Acabas de pulsar: el panel existe, el proceso aún no.',
    state: 'idle', word: 'Preparando', reason: 'copia del proyecto para esta sesión', time: '' },
  { id: 'nueva', label: 'Recién abierta', title: 'Sesión nueva', note: 'La sesión ya responde y nadie ha escrito todavía.',
    state: 'idle', word: 'En reposo', reason: '', time: '', lines: [PROJECT + ' on  phantom/terminal-db28abfa', '❯'],
    tail: running([PROJECT + ' on  phantom/terminal-db28abfa', '❯'], null, ZSH), activity: { status: 'running' } },
  { id: 'trabajando', label: 'Trabajando', title: 'Refinar tarjeta de sesión', note: 'El agente ejecuta, delega en un subagente y sigue un plan.', provider: 'claude', files: FILES,
    state: 'working', word: 'Trabajando', reason: 'Editando src/terminal.css', time: '12 s', perms: 'Autónomo', model: 'Opus 5.5 · alto', ctx: 38, agents: 1, plan: PLAN_WORK,
    lines: ['● Leyendo src/components/TerminalCard.jsx', '● Editando src/terminal.css', '  ⎿ 14 líneas cambiadas', '✻ Trabajando… (esc to interrupt)'],
    thread: [{ t: 'user', text: 'Deja la cabecera en una sola fila' },
      { t: 'steps', rows: [row('read', 'Leyó', 'src/components/TerminalCard.jsx'), row('edit', 'Editando', 'src/terminal.css', { meta: '+14 −6', s: 'running', diff: { added: 14, removed: 6 } }),
        row('sub', 'Delegando a', 'Explore', { text: 'Revisar estilos del hilo', meta: '12 s', s: 'running', steps: [{ id: 'a', name: 'Read', detail: 'src/chat.css', status: 'done' }, { id: 'b', name: 'Edit', detail: 'src/chat.css', status: 'running' }] }),
        row('edit', 'Editando', 'src/chat.css', { s: 'running', child: true })] },
      { t: 'text', text: 'Estoy unificando cabecera y fila de identidad.' }],
    now: [row('edit', 'Editando', 'src/terminal.css', { s: 'running', meta: '+14 −6' }), row('sub', 'Delegando a', 'Explore', { text: 'Revisar estilos del hilo', s: 'running', meta: '12 s' })],
    last: 'Estoy unificando cabecera y fila de identidad.',
    agent: { status: 'working', step: 'Editando src/terminal.css' }, activity: { status: 'running', screenState: 'working' }, chatRunning: true },
  { id: 'atencion', label: 'Te necesita', title: 'Limpiar pruebas antiguas', note: 'Espera una decisión tuya para seguir.', provider: 'claude', files: FILES,
    state: 'attention', word: 'Te necesita', reason: 'pide permiso para borrar un archivo', time: '3 min', perms: 'Pregunta todo', model: 'Opus 5.5 · auto', ctx: 21,
    plan: plan([['Explorar', 'done', 'task_c310'], ['Limpiar', 'blocked', 'task_c311', 'Espera tu permiso'], ['Verificar', 'pending']]),
    lines: ['Bash(rm test/terminal-old.mjs)', 'Do you want to proceed?', '❯ 1. Yes', '  2. No, and tell Claude what to do differently'],
    thread: [{ t: 'user', text: 'Quita las pruebas que ya no se usan' },
      { t: 'steps', rows: [row('search', 'Buscó', 'terminal-old'), row('read', 'Leyó', 'test/terminal-old.mjs')] },
      { t: 'text', text: 'test/terminal-old.mjs no lo importa nadie. Necesito permiso para borrarlo.' }],
    now: [row('run', 'Quiere ejecutar', 'rm test/terminal-old.mjs', { s: 'blocked' })], last: 'test/terminal-old.mjs no lo importa nadie. Necesito permiso para borrarlo.',
    need: { title: '¿Dejas que use bash?', code: 'rm test/terminal-old.mjs', actions: ['Sí, esta vez', 'No'] },
    agent: { status: 'working', step: 'Borrar test/terminal-old.mjs' }, activity: { status: 'running', screenState: 'awaiting_approval' }, screenState: 'awaiting_approval',
    permission: { id: 'v3s-permission', type: 'permission', status: 'pending', tool: 'bash', detail: 'rm test/terminal-old.mjs', reason: 'Borrar una prueba que nadie importa' } },
  { id: 'bloqueada', label: 'Bloqueada', title: 'Migrar tipografía a Geist', note: 'Phantom bloqueó el encargo: no puede seguir sin ayuda.', provider: 'claude', files: FILES,
    state: 'blocked', word: 'Bloqueada', reason: 'verificación fallida: 2 pruebas en rojo', time: '6 min', perms: 'Autónomo', model: 'Sonnet 5.5 · auto', ctx: 54, runs: 1,
    plan: plan([['Agente', 'done'], ['Checks', 'failed', null, '2 de 41 pruebas en rojo'], ['Juez', 'pending'], ['Integrar', 'pending']], 'Encargo'),
    lines: ['❯ phantom run task_d4781a0a', 'ℹ pass 39', 'ℹ fail 2', '✖ radii come from the three shapes'],
    thread: [{ t: 'user', text: 'Pasa los títulos a Geist' },
      { t: 'steps', rows: [row('phantom', 'Encargo bloqueado', null, { text: 'Migrar títulos a Geist', meta: '0 de 2 checks', s: 'blocked' }), row('run', 'Ejecutó', 'npm test', { meta: 'Falló', s: 'failed', child: true })] },
      { t: 'text', text: 'Cambié la familia, pero la verificación falla: dos reglas de radios no pasan.' }],
    now: [row('phantom', 'Encargo bloqueado', null, { text: 'Checks · 2 de 41 pruebas en rojo', s: 'blocked' })], last: 'Cambié la familia, pero la verificación falla: dos reglas de radios no pasan.',
    need: { title: 'Phantom la bloqueó: verificación fallida', code: '✖ radii come from the three shapes', actions: ['Resolver bloqueo', 'Abrir en Phantom'] },
    agent: { status: 'blocked', step: 'Verificación fallida', run: { taskId: 'task_d4781a0a', phase: 'blocked', activity: 'checks · npm test', startedAt: new Date(Date.now() - 6 * 60000).toISOString(), lastEventAt: recent, observedAt: recent, elapsedMs: 360000, idleMs: 180000, round: 0,
      children: { done: 0, total: 0, items: [] }, stalled: false, looping: false, log: [{ at: recent, text: 'checks: 2 de 41 pruebas en rojo' }],
      blocker: { category: 'verification', autonomy: 'none', summary: 'npm test terminó con 2 fallos: radii come from the three shapes.', remedy: 'Corrige los radios o ajusta el contrato y vuelve a lanzar.', commands: ['phantom show task_d4781a0a'] } } },
    activity: { status: 'running' } },
  { id: 'lista', label: 'Lista', title: 'Arreglar tamaño al abrir', note: 'Terminó y espera tu revisión.', provider: 'claude', files: FILES,
    state: 'done', word: 'Lista', reason: '2 archivos · 41 pruebas en verde', time: '4 min', perms: 'Autónomo', model: 'Opus 5.5 · alto', ctx: 47,
    plan: plan([['Explorar', 'done', 'task_e501'], ['Implementar', 'done', 'task_e502'], ['Verificar', 'done', 'task_e503']]),
    lines: ['❯ npm test', 'ℹ pass 41', 'ℹ fail 0', '✔ Hecho: el panel ya no cambia el tamaño al abrir'],
    thread: [{ t: 'user', text: 'Que abrir no redimensione el proceso' },
      { t: 'steps', rows: [row('edit', 'Editó', 'src/components/TerminalPanel.jsx', { meta: '+9 −3', diff: { added: 9, removed: 3 } }), row('run', 'Ejecutó', 'npm test', { meta: '41 en verde' })] },
      { t: 'text', text: 'Hecho: el panel ya no cambia el tamaño al abrir. 41 pruebas en verde.' }],
    last: 'Hecho: el panel ya no cambia el tamaño al abrir. 41 pruebas en verde.',
    need: { title: 'Terminó: 2 archivos, +23 −9', detail: '41 pruebas en verde. Falta tu revisión.', actions: ['Revisar cambios', 'Incorporar'] },
    agent: { status: 'done', step: 'Terminó' }, activity: { status: 'running' } },
  { id: 'reposo', label: 'En reposo', title: 'Explorar grafo de ramas', note: 'Abierta, sin actividad.', provider: 'claude',
    state: 'idle', word: 'En reposo', reason: 'sin actividad desde las 11:02', time: '2 h', model: 'Opus 5.5 · auto', ctx: 9,
    lines: ['● Leí host/branches.mjs y src/hooks/branches-model.mjs', '❯'],
    thread: [{ t: 'user', text: '¿Cómo se calcula el grafo?' }, { t: 'steps', rows: [row('read', 'Leyó', 'host/branches.mjs'), row('read', 'Leyó', 'src/hooks/branches-model.mjs')] },
      { t: 'text', text: 'Sale de host/branches.mjs: una pasada por git log y otra por los worktrees.' }],
    last: 'Sale de host/branches.mjs: una pasada por git log y otra por los worktrees.', activity: { status: 'running' } },
  { id: 'finalizada', label: 'Finalizada', title: 'Servidor de pruebas', note: 'El proceso terminó; queda el historial.', ended: true,
    state: 'offline', word: 'Finalizada', reason: 'el historial se conserva', time: '',
    lines: ['❯ npm run dev', 'VITE ready in 412 ms', '^C', '❯ exit'], activity: { status: 'exited', exitCode: 0 },
    thread: [{ t: 'user', text: 'Levanta el servidor' }, { t: 'text', text: 'El servidor se detuvo. Abre una sesión nueva para volver a lanzarlo.' }], last: 'El servidor se detuvo.' },
  { id: 'orquestador', label: 'Orquestador', title: 'Orquestador', role: 'Orquestador', note: 'La sesión que ordena e incorpora el trabajo de las demás.', provider: 'claude',
    state: 'working', word: 'Trabajando', reason: 'Incorporando fix/terminal-resize', time: '1 min', perms: 'Autónomo', model: 'Opus 5.5 · alto', ctx: 31, runs: 3,
    plan: plan([['feat/sesion', 'done'], ['fix/terminal-resize', 'running', null, 'Corriendo los checks de integración'], ['fix/scroll', 'blocked', null, 'Conflicto en src/terminal.css'], ['docs/v3', 'pending']], 'Cola'),
    lines: ['❯ branches integrate fix/terminal-resize', 'merge: ok', 'checks: 31 de 41…'],
    thread: [{ t: 'steps', rows: [row('session', 'Limpiar pruebas antiguas', null, { text: 'Te necesita · pide permiso', s: 'blocked' }), row('session', 'Refinar tarjeta de sesión', null, { text: 'Trabajando · fase 2 de 4', s: 'running' }), row('session', 'Arreglar tamaño al abrir', null, { text: 'Lista · en cola para incorporar' })] },
      { t: 'text', text: 'Incorporo fix/terminal-resize. fix/scroll tiene un conflicto y lo dejo para después.' }],
    now: [row('phantom', 'Incorporando', 'fix/terminal-resize', { s: 'running', meta: '31 de 41' })], last: 'Incorporo fix/terminal-resize. fix/scroll tiene un conflicto y lo dejo para después.',
    agent: { status: 'working', step: 'Incorporando fix/terminal-resize' }, activity: { status: 'running', screenState: 'working' }, chatRunning: true },
];
for (const s of SESSIONS) if (s.lines && !s.tail) s.tail = s.ended ? { status: 'exited', screen: 'normal', lines: s.lines, foreground: null, screenState: null } : running(s.lines, s.screenState ?? (s.state === 'working' ? 'working' : null), s.provider ? CLAUDE : ZSH);
const byId = id => SESSIONS.find(s => s.id === id) || SESSIONS[0];
const tierOf = z => z >= .7 ? 'full' : z >= .45 ? 'mid' : z >= .25 ? 'far' : 'dot';
const worktreeOf = s => ({ branch: 'phantom/terminal-' + s.id, path: CWD + '/.worktrees/' + s.id });

// Los mismos datos con la forma que espera producción: partes de herramienta, subagentes y node.data.plan.
const TOOL = { read: 'Read', edit: 'Edit', run: 'Bash', search: 'Grep' };
const STATUS = { done: 'done', running: 'running', failed: 'error', blocked: 'pending' };
const partsOf = s => (s.thread || []).flatMap((item, at) => item.t === 'text' ? [{ type: 'text', text: item.text }] : item.t === 'steps' ? item.rows.filter(r => !r.child && TOOL[r.kind] || r.kind === 'sub').map((r, index) => r.kind === 'sub'
  ? { type: 'tool', id: 'toolu_' + s.id + at + index, name: 'Task', status: STATUS[r.s], detail: r.text, agent: { type: r.target, model: 'claude-code/sonnet', startedAt: recent, total: (r.steps || []).length, steps: r.steps || [] } }
  : { type: 'tool', id: s.id + '-t' + at + index, name: TOOL[r.kind], status: STATUS[r.s], detail: r.target, ...(r.diff ? { diff: r.diff } : {}) }) : []);
const planOf = s => s.plan && s.id !== 'orquestador' && s.id !== 'bloqueada' ? { title: 'Plan', phases: s.plan.phases.map((p, index) => ({ key: 'phase-' + index, title: p.name, status: p.s === 'failed' ? 'blocked' : p.s, ...(p.task ? { taskId: p.task } : {}), ...(p.note ? { note: p.note } : {}) })) } : null;

/* ---------- Hoy: los paneles reales del lienzo ---------- */

const HANDLERS = { titleButton: noop, press: noop, click: noop, menu: noop, begin: noop, focus: noop, renameInput: noop, renameChange: noop, renameCommit: noop, renameCancel: noop, renameStart: noop, watchAudio: noop, closeTerminal: noop, toggleComment: noop, openComment: noop };
const nodeId = (s, iface) => `v3s-node-${s.id}-${iface}`;
const ofNode = id => SESSIONS.find(s => String(id).startsWith(`v3s-node-${s.id}-`));

function nodeOf({ s, iface, x = 0, y = 0, size }) {
  const creating = s.id === 'creando';
  return { id: nodeId(s, iface), type: 'terminal', title: s.title, x, y, ...size, groupId: null, data: {
    ...(creating ? { launchState: 'creating', cwd: CWD } : { sessionId: `v3s-${s.id}`, cwd: worktreeOf(s).path, worktree: worktreeOf(s) }),
    ...(s.agent ? { agent: s.agent } : {}), ...(planOf(s) ? { plan: planOf(s) } : {}), ...(s.role ? { role: 'orchestrator' } : {}),
    ...(iface === 'chat' ? { chat: { provider: 'claude', permissionMode: s.perms === 'Autónomo' ? 'auto' : 'ask' } } : {}) } };
}
const chatOf = s => ({ messages: s?.thread ? [...s.thread.filter(item => item.t === 'user').map((item, index) => ({ id: s.id + '-u' + index, role: 'user', createdAt: recent, parts: [{ type: 'text', text: item.text }] })),
  { id: s.id + '-a', role: 'assistant', status: s.chatRunning ? 'streaming' : 'done', createdAt: recent, parts: [...partsOf(s), ...(s.permission ? [s.permission] : [])] }] : [],
  running: !!s?.chatRunning, queue: [], meta: { model: 'Modelo sintético', inputTokens: 1200, outputTokens: 240, contextSource: 'claude:request-v1', contextTokens: (s?.ctx ?? 12) * 2000, contextWindow: 200000 } });

// Mismo montaje que Canvas.jsx: mundo escalado, clases de nivel, las dos escalas de etiqueta y el pulso que cada chat reporta.
function Today({ items, zoom = 1, open = false, width, height }) {
  const host = demo.api;
  const api = useMemo(() => (method, p) => method === 'terminal.tail' ? Promise.resolve(SESSIONS.find(s => `v3s-${s.id}` === p.sessionId)?.tail)
    : method === 'chat.get' ? Promise.resolve(chatOf(ofNode(p.nodeId)))
    : method === 'repo.changes' ? Promise.resolve({ files: SESSIONS.find(s => JSON.stringify(p.tree ?? '').includes(`/${s.id}`))?.files || [], base: 'main' })
    : host(method, p), [host]);
  const workspace = useMemo(() => ({ ...demo.workspace, name: PROJECT }), [host]);
  const [pulses, setPulses] = useState({});
  const handlers = useMemo(() => ({ ...HANDLERS, chatPulse: (id, pulse, state, summary) => setPulses(prev => {
    const next = { pulse, state, summary };
    return JSON.stringify(prev[id]) === JSON.stringify(next) ? prev : { ...prev, [id]: next };
  }) }), []);
  const nodes = useMemo(() => items.map(nodeOf), [items]);
  const tier = open ? 0 : zoom > 1 ? -1 : zoom < .25 ? 2 : zoom < .45 ? 1 : 0;
  const level = open ? 'full' : lodOf(zoom);
  const panels = nodes.map((node, index) => <CanvasNode key={node.id} node={node} workspace={workspace} api={api} handlers={handlers} activity={items[index].s.activity} chatPulse={pulses[node.id]}
    focusSize={open ? { width: width + 24, height: height + 88 } : null} anyFocused={open} selected={false} small={tier > 0} compact={tier > 1} magnified={tier < 0} lod={level}
    refresh={demo.refresh} flush={demo.flush} notify={noop} onOpenPanel={noop} onChange={noop} onRelaunch={noop} connected active={open} keyboardMode={open ? 'interaction' : 'navigation'} inputBlocked={false} obscured={false} />);
  if (open) return <div className="v3ss-view v3ss-before" style={{ width: width + 24, height: height + 88 }}>{panels}</div>;
  const world = { transform: `scale(${zoom})`, width, height, '--map-label-scale': String(Math.min(2.4, Math.max(1, 1 / zoom))), '--overview-scale': String(1 / zoom), '--lod-k': String(lodScale(zoom)) };
  return <div className="v3ss-view v3ss-before" style={{ width: width * zoom, height: height * zoom }}>
    <div className="canvas-world" data-lod={level === 'full' ? undefined : level} style={world}>{panels}</div>
  </div>;
}

/* ---------- Después: la tarjeta de sesión v3 ---------- */

const STEP_ICONS = { read: FileText, edit: Pencil, run: SquareTerminal, search: Search, sub: Cpu, phantom: Bot, session: MessageSquare, quota: Hourglass, close: GitMerge, alert: CircleAlert, sum: FileText };
const BAND_ICONS = { offline: WifiOff, error: CircleAlert, attention: CircleAlert, info: Hourglass };

function Icon({ label, children }) {
  return <button type="button" className="ds-btn ds-btn--ghost ds-btn--icon ds-btn--sm" aria-label={label} title={label}>{children}</button>;
}
function Dot({ state }) {
  return <span className="ds-dot ds-state-dot" data-state={state} aria-hidden="true" />;
}
// Paso, subagente o encargo: icono, verbo, objeto y dato. La misma fila en todos los niveles.
function Step({ step, child = false, sum = false }) {
  const Glyph = STEP_ICONS[step.kind] || FileText;
  return <div className={`ds-ses-step${child ? ' is-child' : ''}${sum ? ' is-sum' : ''}`} data-s={step.s}>
    <Glyph size={14} aria-hidden="true" /><b>{step.verb}</b>
    {step.target && <code>{step.target}</code>}{step.text && <span>{step.text}</span>}
    {step.meta && <small>{step.meta}</small>}
  </div>;
}
function Ticks({ plan }) {
  return <span className="ds-ses-ticks" role="img" aria-label={`${plan.phases.filter(p => p.s === 'done').length} de ${plan.phases.length} fases hechas`}>{plan.phases.map(phase => <i key={phase.name} data-s={phase.s} title={`${phase.name} · ${TRACE_WORD[phase.s]}${phase.task ? ' · ' + phase.task : ''}${phase.note ? ' · ' + phase.note : ''}`} />)}</span>;
}
const phaseOf = plan => { const index = plan.phases.findIndex(p => ['running', 'blocked', 'failed'].includes(p.s)); return index < 0 ? null : { index, phase: plan.phases[index] }; };
const planLine = plan => { const at = phaseOf(plan); return at ? `Fase ${at.index + 1} de ${plan.phases.length} · ${at.phase.name}` : plan.phases.every(p => p.s === 'done') ? 'Plan completo' : 'Sin empezar'; };
const TRACE_WORD = { done: 'Hecha', running: 'En curso', blocked: 'Bloqueada', failed: 'Falló', pending: 'Pendiente' };

// Sin desplegable: la franja dice la fase actual y su nota; cada marca nombra su fase al pasar el cursor.
function PlanBar({ plan }) {
  const done = plan.phases.filter(p => p.s === 'done').length, note = phaseOf(plan)?.phase.note;
  return <div className="ds-ses-planbar">
    <b>{plan.label || 'Plan'}</b><span className="ds-ses-phase">{planLine(plan)}{note && <small> · {note}</small>}</span><Ticks plan={plan} /><span className="ds-ses-count">{done}/{plan.phases.length}</span>
  </div>;
}

function Need({ need }) {
  return <div className="ds-ses-need" role="group" aria-label={need.title}>
    <strong>{need.title}</strong>
    {need.code && <code>{need.code}</code>}
    {need.detail && <p>{need.detail}</p>}
    <div><button type="button" className="ds-btn ds-btn--primary ds-btn--sm">{need.actions[0]}</button><button type="button" className="ds-btn ds-btn--secondary ds-btn--sm">{need.actions[1]}</button></div>
  </div>;
}
function Question({ question }) {
  return <div className="ds-ses-need" role="group" aria-label="El agente te pregunta">
    <strong>{question.title}</strong>
    <div className="ds-ses-opts" role="radiogroup" aria-label={question.title}>{question.options.map(([label, detail], index) => <button key={label} type="button" role="radio" aria-checked={index === 0} className="ds-ses-opt"><i aria-hidden="true" /><span>{label}</span>{detail && <small>{detail}</small>}</button>)}</div>
    <div><button type="button" className="ds-btn ds-btn--primary ds-btn--sm">Responder</button><button type="button" className="ds-btn ds-btn--secondary ds-btn--sm">No responder</button></div>
  </div>;
}
function Band({ band }) {
  const Glyph = BAND_ICONS[band.tone] || Hourglass;
  return <div className="ds-ses-band" data-tone={band.tone} role="status"><Glyph size={14} aria-hidden="true" /><span>{band.lead && <b>{band.lead} </b>}{band.text}</span>{band.action && <button type="button" className="ds-btn ds-btn--ghost ds-btn--sm">{band.action}</button>}</div>;
}
function Chips({ s }) {
  return <div className="ds-ses-chips">
    {s.agents > 0 && <span><Cpu size={14} aria-hidden="true" />{s.agents} {s.agents === 1 ? 'subagente' : 'subagentes'}</span>}
    {s.runs > 0 && <span><Bot size={14} aria-hidden="true" />{s.runs} {s.runs === 1 ? 'encargo' : 'encargos'}</span>}
    {s.files && <span><FileDiff size={14} aria-hidden="true" />{s.files.length} archivos <span className="ds-ses-num">+23 −9</span></span>}
  </div>;
}
function Thread({ s }) {
  return (s.thread || []).map((item, index) => item.t === 'user' ? <p key={index} className="is-user">{item.text}</p>
    : item.t === 'text' ? <p key={index}>{item.text}</p>
    : <div key={index} className="ds-ses-steps">{item.sum && <Step step={item.sum} sum />}{(item.rows || []).map((row, at) => <Step key={at} step={row} child={row.child} />)}</div>);
}

// variant: 'a' solo señal · 'b' contenido por estado · 'c' además presencia (lo quieto se pliega y se apaga).
export function SessionV3({ s, iface = 'terminal', tier = 'full', k = 1, x = 0, y = 0, size = SMALL, open = false, variant = 'b', peek = false }) {
  const creating = s.id === 'creando', near = tier === 'full' || tier === 'mid', chat = iface === 'chat';
  const quiet = variant === 'c' && ['idle', 'offline'].includes(s.state) && !creating && s.id !== 'nueva';
  const folded = quiet && near && !open;
  const need = variant !== 'a' && s.need ? s.need : null;
  const glyph = <span className="ds-ses-glyph" aria-hidden="true">{s.provider || chat ? <ProviderGlyph provider="claude" /> : <SquareTerminal />}</span>;
  const state = <span className="ds-ses-state"><Dot state={s.state} /><span key={s.word}>{s.word}</span></span>;
  const where = <span className="ds-ses-where">{creating ? <Folder size={14} aria-hidden="true" /> : <GitBranch size={14} aria-hidden="true" />}<span>{PROJECT}{creating ? '' : ' · copia propia'}</span></span>;
  const head = <header className="ds-ses-head">
    {glyph}<span className="ds-ses-title">{s.title}</span>{s.role && <span className="ds-ses-role">{s.role}</span>}{state}
    {s.reason && tier === 'full' && <span key={s.reason} className="ds-ses-reason">{s.reason}</span>}
    {s.time && <span className="ds-ses-time">{s.time}</span>}
    {tier === 'full' && <>
      <span className="ds-ses-actions">
        <Icon label="Avisarme de esta sesión"><Bell size={16} /></Icon><Icon label={open ? 'Volver al mapa' : 'Abrir sesión'}><Maximize2 size={16} /></Icon>
        <Icon label="Más acciones"><Ellipsis size={16} /></Icon><Icon label="Cerrar sesión"><X size={16} /></Icon>
      </span>
      <span className="ds-ses-iface" role="radiogroup" aria-label="Interfaz de la sesión">
        <button type="button" role="radio" aria-checked={chat} aria-label="Chat" title="Chat"><MessageSquare size={14} /></button>
        <button type="button" role="radio" aria-checked={!chat} aria-label="Terminal" title="Terminal"><SquareTerminal size={14} /></button>
      </span>
    </>}
  </header>;
  let content;
  if (folded) content = head;
  else if (tier === 'full') content = <>
    {head}
    {s.band && <Band band={s.band} />}
    {s.plan && <PlanBar plan={s.plan} />}
    {open && !chat && <div className="ds-ses-bar">{where}<span className="ds-ses-num">96 × 24</span>
      <Icon label="Dictar en esta sesión"><Mic size={16} /></Icon><Icon label="Tamaño del texto: 16"><span className="ds-ses-num">16</span></Icon><Icon label="Terminar proceso"><Square size={14} /></Icon>
    </div>}
    {chat ? <div className="ds-ses-body">
      {creating ? <p className="ds-ses-empty" role="status">Preparando una copia del proyecto para esta sesión…</p>
        : s.loading ? <><div className="ds-ses-skel" aria-hidden="true"><i style={{ width: '38%', marginLeft: 'auto' }} /><i style={{ width: '82%' }} /><i style={{ width: '64%' }} /></div><p className="ds-ses-empty" role="status">Cargando la conversación…</p></> : s.thread ? <Thread s={s} /> : <p className="ds-ses-empty">Escribe qué quieres hacer en {PROJECT}.</p>}
    </div> : <div className="ds-ses-body is-well">
      {creating ? <><div className="ds-ses-skel" aria-hidden="true"><i style={{ width: '46%' }} /><i style={{ width: '72%' }} /><i style={{ width: '31%' }} /></div><p className="ds-ses-empty" role="status">Preparando una copia del proyecto para esta sesión…</p></>
        : <pre>{s.lines.map((line, index, all) => index === all.length - 1 ? <b key={index}>{line}{open && <> <i className="ds-ses-caret" aria-hidden="true" /></>}</b> : <React.Fragment key={index}>{line}{'\n'}</React.Fragment>)}</pre>}
    </div>}
    {s.question && variant !== 'a' && !open ? <Question question={s.question} /> : need && !open && <Need need={need} />}
    {chat ? !s.ended && !creating && !s.readOnly && !s.loading && <>
      {s.nudge && <div className="ds-ses-aside" role="status"><Lightbulb size={14} aria-hidden="true" /><span>{s.nudge}</span><button type="button" className="ds-btn ds-btn--ghost ds-btn--sm">Ver opciones</button></div>}
      {s.queue && <div className="ds-ses-aside"><b>En espera · {s.queue.length}</b><span>{s.queue[0]}</span><Icon label="Editar el primero"><Pencil size={14} /></Icon><Icon label="Quitar de la cola"><X size={14} /></Icon></div>}
      <div className="ds-ses-compose">
      <span className={`ds-ses-input${s.dictating ? ' is-live' : ''}`}>{s.dictating ? <><i className="ds-ses-level" aria-hidden="true" />{s.dictating}</> : s.state === 'working' ? 'Lo que envíes queda en espera…' : 'Escribe a la sesión…'}</span>
      <div className="ds-ses-tools">
        <Icon label="Contexto de la sesión: carpeta y permisos del proyecto"><Settings2 size={16} /></Icon>
        <button type="button" className="ds-ses-pick" title="Permisos de esta sesión"><ShieldCheck size={14} aria-hidden="true" /><span>{s.perms || 'Pregunta todo'}</span><ChevronDown size={12} aria-hidden="true" /></button>
        <button type="button" className="ds-ses-pick" title="Modelo y razonamiento"><span>{s.model || 'Opus 5.5 · auto'}</span><ChevronDown size={12} aria-hidden="true" /></button>
        <span className="ds-ses-meter" title="Contexto usado" style={{ '--pct': `${s.ctx ?? 12}%` }}><i />{s.ctx ?? 12} %</span>
        <span className="ds-ses-right">
          {s.files && <button type="button" className="ds-ses-pick" title="Archivos tocados en esta sesión"><FileDiff size={14} aria-hidden="true" /><span>{s.files.length}</span></button>}
          <Icon label="Nueva conversación"><MessageSquarePlus size={16} /></Icon><Icon label={s.dictating ? 'Terminar dictado y enviar' : 'Dictar'}><Mic size={16} /></Icon>
          <button type="button" className="ds-ses-send" aria-label={s.state === 'working' ? 'Detener' : 'Enviar mensaje'} title={s.state === 'working' ? 'Detener' : 'Enviar'}>{s.state === 'working' ? <Square size={12} /> : <ArrowUp size={16} />}</button>
        </span>
      </div>
    </div></> : !open && <footer className="ds-ses-foot">{where}
      {s.files && <button type="button" className="ds-btn ds-btn--ghost ds-btn--sm"><FileDiff size={14} aria-hidden="true" />{s.files.length} archivos<span className="ds-ses-num">+23 −9</span></button>}
      {!s.ended && !creating && <Icon label="Dictar en esta sesión"><Mic size={16} /></Icon>}
      {s.ended ? <button type="button" className="ds-btn ds-btn--secondary ds-btn--sm"><RotateCcw size={14} aria-hidden="true" />Nueva sesión</button>
        : !creating && <><span className="ds-ses-kbd">Intro</span><button type="button" className="ds-btn ds-btn--secondary ds-btn--sm">Abrir<ArrowUpRight size={14} aria-hidden="true" /></button></>}
    </footer>}
  </>;
  else if (tier === 'mid') content = <>
    {head}
    {s.band && <Band band={s.band} />}
    {s.plan && <PlanBar plan={s.plan} />}
    <div className="ds-ses-now">
      {s.now && <><h4>Ahora</h4><div className="ds-ses-steps">{s.now.map((step, index) => <Step key={index} step={step} child={step.child} />)}</div></>}
      {!need && <p>{s.last || s.reason}</p>}
      <Chips s={s} />
    </div>
    {need && <Need need={need} />}
  </>;
  else if (tier === 'far') content = <div className="ds-ses-tile">
    <header>{glyph}<h3>{s.title}</h3></header>
    {state}
    <p>{need ? need.title : s.reason}</p>
    {s.now && !need && <Step step={s.now[0]} />}
    <footer>{s.plan ? <><Ticks plan={s.plan} /><span className="ds-ses-count">{s.plan.phases.filter(p => p.s === 'done').length}/{s.plan.phases.length}</span></> : <Chips s={s} />}
      {need && <button type="button" className="ds-btn ds-btn--primary ds-btn--sm" style={{ marginLeft: 'auto' }}>{need.actions[0]}</button>}</footer>
  </div>;
  else content = <div className="ds-ses-mark">{state}<h3>{s.title}</h3>{s.plan && <Ticks plan={s.plan} />}</div>;
  return <div className="ds-ses-slot" style={{ '--k': k, '--h': `${size.height}px`, left: x, top: y, width: size.width, height: size.height }}>
    <article className={`ds-ses${open ? ' is-open' : ''}${folded ? ' is-folded' : ''}${quiet ? ' is-quiet' : ''}`} data-tier={tier} data-state={s.state} data-iface={iface} tabIndex={near ? undefined : 0} aria-label={`Sesión: ${s.title} · ${s.word}`}>{content}</article>
    {!near && <aside className={`ds-ses-peek${peek ? ' is-shown' : ''}`} aria-label={`Vista rápida de ${s.title}`}>
      <header><Dot state={s.state} /><b>{s.title}</b><span className="ds-ses-time">{s.time}</span></header>
      <div>
        <p><b>{s.word}</b>{s.reason ? ` · ${s.reason}` : ''}</p>
        {s.plan && <p>{planLine(s.plan)}</p>}
        {s.now && <Step step={s.now[0]} />}
        {s.need ? <div className="ds-ses-acts"><button type="button" className="ds-btn ds-btn--primary ds-btn--sm">{s.need.actions[0]}</button><button type="button" className="ds-btn ds-btn--secondary ds-btn--sm">{s.need.actions[1]}</button></div> : null}
        <span className="ds-ses-hint">Clic para ir · doble clic para abrir</span>
      </div>
    </aside>}
  </div>;
}

function useLook() {
  const [color, setColor] = useState('punto');
  const [working, setWorking] = useState('lima');
  return { attrs: { 'data-ses-color': color, 'data-working': working === 'gris' ? 'gray' : undefined },
    controls: <><Seg label="Color" value={color} options={[['punto', 'Solo el punto'], ['marcas', 'Punto y marcas']]} onChange={setColor} /><Seg label="Trabajando" value={working} options={[['lima', 'Lima'], ['gris', 'Gris claro']]} onChange={setWorking} /></> };
}

function After({ dir, items, zoom = 1, open = false, width, height, variant, peek, look }) {
  const tier = open ? 'full' : tierOf(zoom), k = tier === 'full' ? 1 : 1 / zoom;
  return <div data-v3={dir} className={`v3ss-view${peek ? ' has-peek' : ''}`} style={{ width: width * zoom, height: height * zoom }}>
    <div className="v3ss-world" {...look?.attrs} style={{ transform: `scale(${zoom})`, width, height }}>{items.map((item, index) => <SessionV3 key={nodeId(item.s, item.iface)} {...item} tier={tier} k={k} open={open} variant={variant} peek={peek && index === 0} />)}</div>
  </div>;
}

/* ---------- Controles de la página ---------- */

function Seg({ label, value, options, onChange }) {
  const refs = useRef([]);
  const move = (event, index) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = (index + step + options.length) % options.length;
    onChange(options[next][0]); refs.current[next]?.focus();
  };
  return <div className="v3sp-ctl"><span className="v3sp-ctl-label">{label}</span>
    <div className="ds-seg" role="radiogroup" aria-label={label}>{options.map(([id, text], index) => <button key={id} ref={el => { refs.current[index] = el; }} type="button" role="radio" aria-checked={value === id} tabIndex={value === id ? 0 : -1} onClick={() => onChange(id)} onKeyDown={event => move(event, index)}>{text}</button>)}</div>
  </div>;
}
const IFACES = [['chat', 'Chat'], ['terminal', 'Terminal']];
const MOMENTS = ['creando', 'nueva', 'trabajando', 'atencion', 'bloqueada', 'lista', 'orquestador'].map(id => [id, byId(id).label]);

function Read({ dir, title, items }) {
  return <div data-v3={dir} className="v3ss-read"><h2>{title}</h2><ul>{items.map(([lead, rest]) => <li key={lead}><b>{lead}</b> {rest}</li>)}</ul></div>;
}

/* ---------- Página 1 · Entrada ---------- */

const OBSERVED = [
  ['La cabecera es la de v3.', 'Una fila de 40 px con punto y palabra de estado, motivo y tiempo; las acciones aparecen con hover o foco y el interruptor Chat · Terminal cierra la fila.'],
  ['El estado se dice una vez.', 'Punto y palabra en la cabecera; el pie de Terminal ya no repite «En ejecución».'],
  ['El plan tiene su franja bajo la cabecera.', 'Fase actual con su nota, una marca por fase y el recuento; cada marca dice su fase al pasar el cursor.'],
  ['El hilo usa la fila de paso.', 'Pasos, subagentes y encargos con icono, verbo, objeto y dato; lo anidado cuelga de su fila.'],
  ['El compositor va en una sola fila de controles.', 'Permisos y modelo a la izquierda; archivos tocados, conversación nueva, dictar y enviar a la derecha.'],
  ['Lo que la sesión te pide se contesta desde la tarjeta.', 'En Chat y en Terminal: permiso, confianza en el proyecto, bloqueo de Phantom o revisión al terminar.'],
  ['De lejos, cada nivel es su propia interfaz.', 'Medio, lejos y muy lejos se dibujan a tamaño de lectura; la página «Zoom» enseña los tres.'],
];
const CHANGES = [
  ['Nada se pierde: todo sigue en la tarjeta.', 'Permisos, modelo y esfuerzo, contexto, conversación nueva, archivos tocados, voz y enviar o detener.'],
  ['El compositor baja a una fila de controles.', 'Permisos y modelo a la izquierda como selectores con su valor; a la derecha cambios, conversación nueva, dictar y enviar.'],
  ['El plan tiene sitio fijo bajo la cabecera.', 'Fase actual con su nota, una marca por fase y el recuento. Nada se despliega: cada marca dice su fase, su estado y su encargo al pasar el cursor.'],
  ['Una sola fila para pasos, subagentes y encargos.', 'Icono, verbo, objeto y dato. Lo anidado cuelga de su fila; lo bloqueado y lo fallido cambian el icono, no la frase.'],
  ['Lo que la sesión te pide se contesta desde la tarjeta.', 'Igual en Chat y en Terminal: permiso, bloqueo de Phantom con «Resolver bloqueo» o revisión al terminar.'],
  ['Chat · Terminal es un interruptor en la cabecera.', 'Siempre a la vista, sin fila propia: cambia el cuerpo, no la sesión.'],
  ['El orquestador enseña su cola.', 'La misma franja de plan dice qué rama incorpora y cuáles esperan; el hilo lista las sesiones que coordina.'],
];

export function EntradaPage({ dir = 'a' }) {
  const [iface, setIface] = useState('chat');
  const [pick, setPick] = useState('trabajando');
  const open = pick === 'abierta';
  const s = byId(open ? 'trabajando' : pick);
  const items = useMemo(() => [{ s, iface, size: SMALL }], [s, iface]);
  const look = useLook();
  return <div className="v3sp">
    <div data-v3={dir} className="v3sp-bar">
      <h1 className="v3sp-title">Sesión · entrada</h1>
      <Seg label="Interfaz" value={iface} options={IFACES} onChange={setIface} />
      <Seg label="Momento" value={pick} options={[...MOMENTS, ['abierta', 'Abierta']]} onChange={setPick} />
      {look.controls}
    </div>
    <p data-v3={dir} className="v3sp-notes v3sp-notes--row"><span><b>{open ? 'Abierta' : s.label}</b> · {open ? 'Doble clic o Abrir: la sesión ocupa el lienzo.' : s.note}</span><span>Una sesión, dos interfaces. Datos sintéticos; «Hoy» es el panel real de producción a 100 %.</span></p>
    <div className="v3ss-cols">
      <section className="v3ss-col" aria-label="Hoy · producción">
        <div data-v3={dir} className="v3sp-col-head"><span>Hoy · producción</span><small>CanvasNode con {iface === 'chat' ? 'ChatCard' : open ? 'TerminalPanel' : 'TerminalCard'} · panel de {SMALL.width} px</small></div>
        <div className="v3ss-stage"><Today key={`${pick}:${iface}`} items={items} open={open} {...SMALL} /></div>
        <Read dir={dir} title="Qué se observa" items={OBSERVED} />
      </section>
      <section className="v3ss-col" aria-label="Después · v3">
        <div data-v3={dir} className="v3sp-col-head"><span>Después · v3</span><small>Referencia v3: maqueta, sin motor ni datos reales</small></div>
        <div className="v3ss-stage"><After dir={dir} items={items} open={open} variant="b" look={look} {...SMALL} /></div>
        <Read dir={dir} title="Qué cambia" items={CHANGES} />
      </section>
    </div>
  </div>;
}

/* ---------- Página 2 · Zoom ---------- */

const ZOOMS = [
  { z: .6, label: '60 %', range: '45 – 70 %', name: 'Medio' },
  { z: .35, label: '35 %', range: '25 – 45 %', name: 'Vista general' },
  { z: .18, label: '18 %', range: '< 25 %', name: 'Muy lejos' },
];
const AFTER_ZOOM = {
  0.6: 'Deja de ser un sitio para escribir y pasa a responder «¿qué está pasando?»: fase del plan, el paso en curso, subagentes y encargos, lo último dicho y, si te necesita, los botones a tamaño real.',
  0.35: 'Una ficha con interfaz: nombre, estado, lo que pide o hace, el avance del plan y la acción principal. Debajo, lo que aparece al pasar el ratón: una vista rápida a tamaño real con sus acciones, sin acercarte.',
  0.18: 'Estado, nombre y avance. El punto es grande para leerse de un vistazo; al pasar el ratón sale la misma vista rápida con sus acciones.',
};
const TODAY_ZOOM = {
  0.6: 'En producción: cabecera, bandas y franja de plan como en completo y, en lugar del hilo y el compositor, «Ahora»: pasos en curso, lo último dicho y las cifras; si te necesita, la petición con sus botones.',
  0.35: 'En producción: la ficha con glifo, nombre, estado, lo que pide o hace, el primer paso y el plan o las cifras, con su acción principal. Con el puntero o el foco sale la vista rápida.',
  0.18: 'En producción: punto de 10 px y palabra, el nombre en dos líneas y las marcas del plan a todo el ancho; la misma vista rápida al pasar el puntero.',
};

export function ZoomPage({ dir = 'a' }) {
  const [iface, setIface] = useState('terminal');
  const [pick, setPick] = useState('trabajando');
  const s = byId(pick);
  const items = useMemo(() => [{ s, iface, size: BORN }], [s, iface]);
  return <div className="v3sp">
    <div data-v3={dir} className="v3sp-bar">
      <h1 className="v3sp-title">Sesión · zoom</h1>
      <Seg label="Interfaz" value={iface} options={IFACES} onChange={setIface} />
      <Seg label="Momento" value={pick} options={MOMENTS} onChange={setPick} />
    </div>
    <p data-v3={dir} className="v3sp-notes v3sp-notes--row"><span><b>Regla en producción</b> · cada nivel es una interfaz propia a tamaño de lectura, no la tarjeta encogida. El estado y el avance nunca desaparecen.</span><span>Cada fila es el mismo panel de {BORN.width} × {BORN.height}, el tamaño con el que nace. A 70 % o más se ve como en «Entrada».</span></p>
    <div className="v3ss-rows">
      {ZOOMS.map(level => <div key={level.z} className="v3ss-row">
        <div data-v3={dir} className="v3ss-row-head"><span>{level.label}</span><small>{level.name}</small><code>{level.range}</code></div>
        <div className="v3ss-cell"><span data-v3={dir} className="v3ss-tag">Hoy · producción</span><Today key={`${pick}:${iface}:${level.z}`} items={items} zoom={level.z} {...BORN} /><p data-v3={dir}>{TODAY_ZOOM[level.z]}</p></div>
        <div data-v3={dir} className="v3ss-cell"><span className="v3ss-tag">Después · v3</span><After dir={dir} items={items} zoom={level.z} variant="b" peek={level.z < .45} {...BORN} /><p>{AFTER_ZOOM[level.z]}</p></div>
      </div>)}
    </div>
  </div>;
}

/* ---------- Página 3 · Estados en el lienzo ---------- */

const GAP = 28, ROW_GAP = 56;
const MESA = [['trabajando', 'chat'], ['atencion', 'terminal'], ['bloqueada', 'chat'], ['lista', 'terminal'], ['orquestador', 'chat'], ['reposo', 'chat']]
  .map(([id, iface], index) => ({ s: byId(id), iface, size: TILE, x: (index % 3) * (TILE.width + GAP), y: Math.floor(index / 3) * (TILE.height + ROW_GAP) }));
const MESA_SIZE = { width: 3 * TILE.width + 2 * GAP, height: 2 * TILE.height + ROW_GAP };
const VARIANTS = [
  ['a', 'A · Señal', 'Todas las tarjetas son iguales. Cambian el punto, la palabra y el motivo, y «Te necesita» tiñe el aro. Es lo más quieto.'],
  ['b', 'B · Contenido', 'La tarjeta enseña lo que toca en cada estado: la pregunta con sus botones, el fallo con su salida, el resumen con Revisar. Se resuelve sin abrir.'],
  ['c', 'C · Presencia', 'Lo de B y además el espacio: lo que está en reposo o terminó se pliega a su cabecera, y de lejos pierde el relleno, así lo que te espera es lo único que destaca.'],
];
const BEHAVIOUR = [
  ['working', 'Trabajando', 'Punto que late y la palabra en la cabecera; el paso en curso en el hilo, en «Ahora» y en la ficha.','Punto con pulso lento; el motivo dice qué hace.', 'Igual que A: no pide nada, no cambia de forma.', 'Igual que B.'],
  ['attention', 'Te necesita', 'Punto ámbar y aro; la petición se contesta desde la tarjeta, en Chat y en Terminal, también de lejos.','Punto ámbar y aro teñido.', 'La pregunta, el comando y Permitir / Denegar en la tarjeta.', 'Igual que B. De lejos destaca sola: las fichas quietas se apagan a su alrededor.'],
  ['blocked', 'Bloqueada', 'Punto rojo y el motivo; el bloqueo de Phantom con su remedio y sus comandos en la tarjeta.','Punto rojo y el motivo detrás de la palabra.', 'Qué falló, la línea que lo prueba y Ver registro / Reintentar.', 'Además conserva la palabra muy de lejos, como «Te necesita». No tiñe el aro: eso sigue siendo solo de «Te necesita».'],
  ['done', 'Lista', 'Punto hueco y «Terminó»; Revisar cambios / Abrir en la tarjeta.','Punto verde y el resumen como motivo.', 'Resumen de cambios y pruebas con Revisar cambios / Incorporar.', 'Igual que B; al revisarla pasa a reposo y se pliega.'],
  ['idle', 'En reposo', 'Misma tarjeta a tamaño completo.', 'Punto gris; sin hora salvo al pasar el ratón.', 'Igual que A.', 'Se pliega a su cabecera (40 px) y se despliega al seleccionarla. De lejos pierde el relleno.'],
  ['offline', 'Finalizada', '«Terminó» o error según el código de salida.', 'Punto hueco y Nueva sesión.', 'Igual que A.', 'Plegada, como el reposo.'],
];

export function EstadosPage({ dir = 'a' }) {
  const [variant, setVariant] = useState('b');
  const [zoom, setZoom] = useState('1');
  const z = Number(zoom);
  const column = { a: 3, b: 4, c: 5 }[variant];
  const look = useLook();
  return <div className="v3sp">
    <div data-v3={dir} className="v3sp-bar">
      <h1 className="v3sp-title">Sesión · estados en el lienzo</h1>
      <Seg label="Propuesta" value={variant} options={VARIANTS.map(([id, label]) => [id, label])} onChange={setVariant} />
      <Seg label="Zoom" value={zoom} options={[['1', '100 %'], ['0.6', '60 %'], ['0.35', '35 %'], ['0.18', '18 %']]} onChange={setZoom} />
      {look.controls}
    </div>
    <p data-v3={dir} className="v3sp-notes v3sp-notes--row"><span><b>{VARIANTS.find(v => v[0] === variant)[1]}</b> · {VARIANTS.find(v => v[0] === variant)[2]}</span></p>
    <section className="v3ss-scene" aria-label="Hoy · producción">
      <header data-v3={dir}><span>Hoy · producción</span><small>Seis sesiones reales con datos sintéticos. La tarjeta es la misma en todos los estados.</small></header>
      <Today key={zoom} items={MESA} zoom={z} {...MESA_SIZE} />
    </section>
    <section className="v3ss-scene" aria-label="Después · v3">
      <header data-v3={dir}><span>Después · v3</span><small>Las mismas seis sesiones. Maqueta: los botones no hacen nada.</small></header>
      <After dir={dir} items={MESA} zoom={z} variant={variant} look={look} {...MESA_SIZE} />
    </section>
    <div data-v3={dir} className="v3ss-read">
      <h2>Cómo se comporta cada estado</h2>
      <table className="v3ss-table"><thead><tr><th scope="col">Estado</th><th scope="col">Hoy</th><th scope="col">{VARIANTS.find(v => v[0] === variant)[1]}</th></tr></thead>
        <tbody>{BEHAVIOUR.map(row => <tr key={row[0]}><td><span className="ds-state-inline"><span className="ds-dot ds-state-dot" data-state={row[0]} aria-hidden="true" />{row[1]}</span></td><td>{row[2]}</td><td>{row[column]}</td></tr>)}</tbody></table>
    </div>
  </div>;
}

/* ---------- Página 4 · Límites y medidas ---------- */

const CASE = { width: 420, height: 400 };
const from = (id, extra) => ({ ...byId(id), ...extra });
const LONG_PLAN = plan(['Explorar', 'Inventario', 'Tokens', 'Cabecera', 'Plan', 'Hilo', 'Compositor', 'Zoom', 'Estados', 'Pruebas', 'Capturas', 'Integrar'].map((name, index) => [name, index < 6 ? 'done' : index === 6 ? 'running' : 'pending']));
const CASES = [
  ['Nombre largo en el ancho mínimo', 'A 400 px el nombre se corta con puntos suspensivos y el motivo baja al cuerpo. El estado y el interruptor no se mueven.', from('trabajando', { title: 'Refinar la tarjeta de sesión del lienzo para que Chat y Terminal compartan cabecera' }), 'chat', { width: 400, height: 400 }],
  ['Alto mínimo', 'A 400 × 240 mandan cabecera, plan y compositor; el hilo enseña lo último que cabe.', byId('trabajando'), 'chat', { width: 400, height: 240 }],
  ['Plan de doce fases', 'Las marcas se reparten el mismo ancho; el recuento dice el total y la franja no crece.', from('trabajando', { plan: LONG_PLAN, reason: 'Compositor' }), 'chat'],
  ['Muchos pasos', 'Con cuatro o más, los pasos se pliegan en un resumen por tipo; «con fallos» avisa sin abrirlo.', from('trabajando', { thread: [{ t: 'user', text: 'Revisa todo el hilo' }, { t: 'steps', rows: [row('sum', '3 comandos · 2 archivos leídos · 1 cambio', null, { meta: 'con fallos', s: 'failed' }), row('search', 'Buscando', 'pc-tool-mark', { s: 'running' })] }, { t: 'text', text: 'Sigo con los estilos del hilo.' }] }), 'chat'],
  ['Tres subagentes, uno falló', 'Cada delegación es una fila; el paso en curso cuelga de la suya y el fallo se dice con icono y palabra.', from('trabajando', { agents: 3, thread: [{ t: 'steps', rows: [row('sub', 'Delegando a', 'Explore', { text: 'Revisar estilos del hilo', meta: '12 s', s: 'running' }), row('edit', 'Editando', 'src/chat.css', { s: 'running', child: true }), row('sub', 'Delegó a', 'Explore', { text: 'Buscar usos de stepVerb', meta: '1 min 10 s' }), row('sub', 'Delegó a', 'Explore', { text: 'Ejecutar pruebas del modelo', meta: 'Falló · 40 s', s: 'failed' })] }] }), 'chat'],
  ['Pregunta con opciones', 'El agente pregunta: las opciones son filas del mismo alto que un control, con Responder y No responder.', from('atencion', { reason: 'hace una pregunta', need: null, question: { title: '¿Qué fuente mono usamos?', options: [['Geist Mono', 'la del sistema v3'], ['Monaspace Neon', 'la de hoy'], ['Otra respuesta']] } }), 'chat'],
  ['Mensajes en cola', 'Mientras responde, lo que envías espera en una línea sobre el compositor.', from('trabajando', { queue: ['Y revisa también el pie de la terminal', 'Luego corre las pruebas'] }), 'chat'],
  ['Contexto alto', 'El aviso ocupa una línea con una sola acción; el medidor pasa de 70 % y sigue siendo neutro.', from('reposo', { ctx: 92, nudge: 'Vas en 92 % del contexto. Empieza una conversación nueva al cerrar esta tarea.' }), 'chat'],
  ['Dictando', 'El compositor enseña el nivel del micrófono y lo transcrito; el mismo botón termina y envía.', from('reposo', { dictating: 'revisa cómo se calcula el grafo cuando hay dos worktrees' }), 'chat'],
  ['Sin conexión', 'Punto hueco y una banda con el reintento. Lo visible se conserva y no se puede escribir.', from('reposo', { state: 'offline', word: 'Sin conexión', reason: 'reintentando en 5 s', readOnly: true, band: { tone: 'offline', lead: 'Host desconectado.', text: 'Lo visible se conserva hasta recuperar la conexión.', action: 'Reintentar' } }), 'chat'],
  ['El turno falló', 'El error es una fila más del hilo, con lo que llegó antes; la sesión queda bloqueada, no vacía.', from('bloqueada', { plan: null, runs: 0, reason: 'el turno falló', need: null, thread: [{ t: 'user', text: 'Pasa los títulos a Geist' }, { t: 'text', text: 'Empecé por design-system/v3/tokens.css.' }, { t: 'steps', rows: [row('alert', 'El turno falló', null, { text: 'El proveedor cerró la conexión', s: 'failed' })] }] }), 'chat'],
  ['Espera de cuota', 'No te necesita: se reanuda sola. La nota dice hasta cuándo y con qué motor siguió.', from('reposo', { state: 'idle', word: 'En espera', reason: 'cuota · se reanuda a las 14:30', time: '', band: { tone: 'info', lead: 'Espera cuota.', text: 'Se reanuda sola a las 14:30.' }, thread: [{ t: 'steps', rows: [row('quota', 'Cambió de motor', null, { text: 'Opus 5.5 → Sonnet 5.5', meta: '13:02' }), row('quota', 'Espera cuota', null, { text: 'Se reanuda sola a las 14:30', meta: '13:40' })] }] }), 'chat'],
  ['Encargo cerrado', 'El cierre de Phantom es una fila: ejecución, aceptación e integración, sin tarjeta aparte.', from('lista', { reason: 'integrada en main', need: null, runs: 1, thread: [{ t: 'user', text: 'Que abrir no redimensione el proceso' }, { t: 'steps', rows: [row('phantom', 'Completó encargo', null, { text: 'Arreglar tamaño al abrir', meta: '3 de 3 checks' }), row('close', 'Integrada en main', null, { text: 'Ejecución y aceptación correctas', child: true })] }, { t: 'text', text: 'Hecho: 41 pruebas en verde.' }] }), 'chat'],
  ['Continuada en una terminal', 'El historial queda de solo lectura: una banda lo dice y lleva a la sesión que siguió.', from('reposo', { readOnly: true, reason: 'historial de solo lectura', band: { tone: 'info', lead: 'Continuación abierta', text: 'en «Continuación: Explorar grafo de ramas».', action: 'Ir a la terminal' } }), 'chat'],
  ['Cargando la conversación', 'Esqueleto con la forma del hilo, no un indicador suelto.', from('reposo', { loading: true, reason: '', time: '' }), 'chat', { width: 420, height: 280 }],
  ['Falló la instalación de dependencias', 'La terminal ya responde aunque la instalación falle: una banda lo dice y ofrece reintentar, sin abrir.', from('nueva', { title: 'Sesión nueva', reason: 'sin dependencias instaladas', band: { tone: 'error', lead: 'No se pudieron instalar las dependencias.', text: 'npm install terminó con el código 1.', action: 'Reintentar' } }), 'terminal', { width: 420, height: 280 }],
  ['Pide confiar en la carpeta', 'El aviso de Claude Code se contesta desde la tarjeta, como cualquier otra petición.', from('atencion', { title: 'Sesión nueva', plan: null, files: null, reason: 'pide confiar en la carpeta', lines: ['Accessing workspace:', CWD, 'Is this a project you trust?', '❯ 1. Yes, I trust this folder'], need: { title: 'Claude Code pide confiar en ' + PROJECT, detail: 'Se marca el proyecto como confiable en la configuración de Claude.', actions: ['Confiar en este proyecto', 'Abrir'] } }), 'terminal'],
  ['Sin sesión activa', 'El host se reinició: la salida guardada sigue ahí, atenuada, y la única acción es empezar otra.', from('finalizada', { word: 'Sin sesión', reason: 'el host se reinició', band: { tone: 'offline', lead: 'Sesión perdida.', text: 'Se conserva la última captura.' } }), 'terminal', { width: 420, height: 280 }],
];
const SIZES = [
  ['Cabecera, pie y barra de la terminal abierta', '40', '--ds-row-h-lg'],
  ['Franja de plan, bandas y avisos', '32', '--ds-row-h'],
  ['Todo lo que se pulsa: selectores, iconos, botones, enviar', '28', '--ds-ctl-h-sm'],
  ['Fila de paso y casilla del interruptor Chat · Terminal', '24', '--ds-chip-h'],
  ['Margen interior de la tarjeta', '12', '--ds-space-3'],
  ['Icono de acción · icono de fila · flecha de selector', '16 · 14 · 12', '--ds-icon'],
  ['Radio de la tarjeta · compositor · control · marca', '10 · 8 · 6 · 4', '--r-obj · --r-group · --r-ctl · --r-mark'],
  ['Nombre · cuerpo · apoyo · micro · código', '13/20 · 13/20 · 12/16 · 11/16 · 12/18', '--t-headline · --t-body · --t-support · --t-micro · --t-code'],
];
const RULES = [
  ['Forma de píldora', 'Solo el punto de estado. Selectores, botones y el interruptor son rectángulos de radio 6; no hay chips redondos.'],
  ['Color', 'Por defecto vive solo en el punto de estado. Lo que está en curso se marca en tinta; ámbar y rojo aparecen únicamente en la marca de lo que te espera o falló.'],
  ['Tintado', '«Te necesita» es el único estado que tiñe el aro de la tarjeta. Ningún fondo ni frase toma color.'],
  ['Zoom', 'Estas medidas son de pantalla en todos los niveles: de lejos cambia qué se enseña, no el tamaño de lo que se enseña.'],
];

export function LimitesPage({ dir = 'a' }) {
  const look = useLook();
  return <div className="v3sp">
    <div data-v3={dir} className="v3sp-bar"><h1 className="v3sp-title">Sesión · límites y medidas</h1>{look.controls}</div>
    <p data-v3={dir} className="v3sp-notes v3sp-notes--row"><span><b>{CASES.length} casos</b> · solo la propuesta v3; cada uno dice qué resuelve. Maqueta: nada es interactivo salvo desplegar el plan.</span></p>
    <div className="v3ss-cases">{CASES.map(([title, why, session, iface, size = CASE]) => <section key={title} className="v3ss-case">
      <h3 data-v3={dir}>{title}</h3><p data-v3={dir}>{why}</p>
      <After dir={dir} items={[{ s: session, iface, size }]} variant="b" look={look} {...size} />
    </section>)}</div>
    <div data-v3={dir} className="v3ss-read">
      <h2>Medidas</h2>
      <table className="v3ss-table"><thead><tr><th scope="col">Qué</th><th scope="col">px</th><th scope="col">Token v3</th></tr></thead>
        <tbody>{SIZES.map(([what, px, token]) => <tr key={what}><td>{what}</td><td>{px}</td><td><code>{token}</code></td></tr>)}</tbody></table>
    </div>
    <div data-v3={dir} className="v3ss-read"><h2>Reglas</h2><ul>{RULES.map(([lead, rest]) => <li key={lead}><b>{lead}.</b> {rest}</li>)}</ul></div>
  </div>;
}

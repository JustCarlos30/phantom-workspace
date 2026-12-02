import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp, Check, ChevronRight, Clock, Cpu, FileText, Globe, ListChecks, LoaderCircle, MessageCircleQuestion, Pencil, Search, SquareTerminal, Wrench, X } from 'lucide-react';
import ToolOutput from '../ToolOutput';
import { PhantomGlyph } from '../Glyphs';
import { phantomCallKind, PHANTOM_CALL_LABEL, phantomCallSummary, foreignTaskOf, summarizePhantomRun, summarizePhantomActivity } from '../../hooks/phantom-run-link.mjs';
import { itemsOf } from '../../hooks/plugin-model.mjs';
import { livePollDelay } from '../../hooks/poll-schedule.mjs';
import { delegateView } from '../../hooks/delegation-model.mjs';
import { closure, stepState, stepVerb } from '../../hooks/session-state.mjs';
import { Decision } from './ChatPermissions';
import { useStepTip } from './StepTip';

const TOOL_KINDS = [[/^(read|view|cat|notebookread|leyendo)/, FileText, 'read'], [/^(edit|multiedit|write|patch|apply|notebookedit)/, Pencil, 'edit'], [/^(bash|shell|exec|run|ejecutando)/, SquareTerminal, 'shell'], [/^(grep|glob|search|list|ls|find|toolsearch|buscando)/, Search, 'search'], [/^(web|fetch|consultando)/, Globe, 'web'], [/^(task|agent|delegando)/, Cpu, 'agent'], [/^(check|verify)$/, ListChecks, 'check'], [/^todo/, ListChecks, 'todo']];
const toolKind = name => TOOL_KINDS.find(([pattern]) => pattern.test(String(name).toLowerCase())) || [null, Wrench, 'other'];
const Caret = () => <ChevronRight className="pc-tool-caret" size={14} aria-hidden="true" />;
// Only what did not go well adds a word (stepState); the verb's tense carries the rest.
const StepWord = ({ status }) => {
  const { word } = stepState(status);
  return word ? <span className={`pc-tool-state is-${status}`}>{status === 'error' && <X size={14} aria-hidden="true" />}<span>{word}</span></span> : null;
};

// One action, one row: mark, verb, object, meta and a caret when it opens. The mark and the verb's tense say whether it still runs.
export const ToolRow = React.memo(function ToolRow({ part }) {
  const [open, setOpen] = useState(false);
  const [, Icon, kind] = toolKind(part.name);
  const call = phantomCallKind(part), phantom = call !== null;
  const expandable = Boolean(part.output || (kind === 'edit' && part.change));
  const codeDetail = ['read', 'edit', 'shell', 'search', 'web'].includes(kind);
  const objectText = phantom ? phantomCallSummary(part) : part.detail;
  const slash = typeof objectText === 'string' && (kind === 'read' || kind === 'edit') ? objectText.lastIndexOf('/') : -1;
  const path = slash > 0 ? [objectText.slice(0, slash + 1), objectText.slice(slash + 1)] : null;
  const { bind, tip } = useStepTip(part.name, typeof objectText === 'string' ? objectText : '');
  const summary = <>
    <span className="pc-tool-mark" aria-hidden="true">{phantom ? <PhantomGlyph size={14} /> : <Icon size={14} />}</span>
    <span className="pc-tool-label">{phantom ? PHANTOM_CALL_LABEL[call] : stepVerb(kind, part.status)}</span>
    {!phantom && kind === 'other' && <span className="pc-tool-name">{part.name}</span>}
    {objectText && <span className={`pc-tool-detail${codeDetail || phantom ? ' is-code' : ''}`}>{path ? <><span className="pc-path-dir">{path[0]}</span><span className="pc-path-base">{path[1]}</span></> : objectText}</span>}
    {part.diff && <span className="pc-tool-diff" aria-label={`${part.diff.added} líneas añadidas, ${part.diff.removed} quitadas`}><b>+{part.diff.added}</b><i>−{part.diff.removed}</i></span>}
    <StepWord status={part.status} />
    {expandable && <Caret />}
    {tip}
  </>;
  const className = `pc-tool is-${part.status}`;
  if (!expandable) return <li className={className} data-kind={kind}><div className="pc-tool-row" {...bind}>{summary}</div></li>;
  return <li className={className} data-kind={kind}><details onToggle={e => { if (e.target === e.currentTarget) setOpen(e.currentTarget.open); }}><summary className="pc-tool-row" {...bind}>{summary}</summary><div className="pc-tool-output">
    <p className="pc-tool-context"><span>{part.name}</span>{part.detail && (kind !== 'shell' || part.status === 'error') && <span className={codeDetail ? 'is-code' : undefined}>{part.detail}</span>}</p>
    {open && <ToolOutput part={part} kind={kind} />}
  </div></details></li>;
});

// A nested step (inside a sub-agent or an assignment): the same 24 px row, hanging 22 px from the parent's guide.
function NestedStep({ icon: Icon, verb, name, detail, status, ...rest }) {
  const { bind, tip } = useStepTip(name || verb, typeof detail === 'string' ? detail : '');
  return <li className={`pc-tool is-${status}`} {...rest}><div className="pc-tool-row is-nested" {...bind}>
    <span className="pc-tool-mark" aria-hidden="true"><Icon size={14} /></span>
    <span className="pc-tool-label">{verb}</span>
    {name && <span className="pc-tool-name">{name}</span>}
    {detail && <span className="pc-tool-detail is-code">{detail}</span>}
    <StepWord status={status} />
    {tip}
  </div></li>;
}

// Delegate tones expressed as step states, so sub-agent and assignment rows share the tool row's marks.
const TONE_STATUS = { live: 'running', attention: 'pending', error: 'error', done: 'done', stopped: 'stopped', unknown: 'done' };

// Sub-agent and Phantom assignment are the same row as a tool: mark, verb, object, meta, caret. While it works its
// current step hangs below as a live nested row; a real blocker and its actions stay in view; the rest opens from the row.
// `sections` are [label, content, count?]; only recorded data gets one. The view decides tone and attention.
function Delegate({ view, glyph, verb, object, meta, ariaLabel, className = '', open, onToggle, sections, actions = [], fallback, rowStatus }) {
  const found = view.attention || fallback || null, buttons = actions.filter(Boolean);
  // A failure is said in the row (red mark + word); only what waits on the user keeps its own line.
  const failed = view.tone === 'error', attention = failed ? null : found;
  const status = rowStatus || TONE_STATUS[view.tone] || 'done';
  return <section className={`pc-subagent pc-tool is-${status} is-${view.tone} ${className}`.trim()} aria-label={ariaLabel}>
    <details className="pc-subagent-more" open={open} onToggle={onToggle}>
      <summary className="pc-tool-row">
        <span className="pc-tool-mark" aria-hidden="true">{glyph}</span>
        <span className="pc-tool-label" role="status" title={view.stateLabel}>{verb}</span>
        {object}
        <span className="pc-delegate-title" title={view.title}>{view.title}</span>
        {meta}
        {view.duration && <span className="pc-delegate-time pc-num">{view.duration}</span>}
        <Caret />
      </summary>
      <div className="pc-delegate-body">
        <p className="pc-delegate-meta">{[view.stateLabel, ...view.meta].join(' · ')}</p>
        {failed && found && <p className="pc-delegate-meta"><strong>{found.label}</strong> {found.meaning}</p>}
        {sections.map(([label, content, count]) => <div key={label} className="pc-delegate-section">
          <h5 className="pc-delegate-heading">{label}{count !== undefined && ` · ${count}`}</h5>
          {content}
        </div>)}
      </div>
    </details>
    {view.now && <ul className="pc-delegate-now"><NestedStep icon={toolKind(view.now.label)[1]} verb={view.now.label} detail={view.now.detail} status="running" role="status" aria-label="Actividad actual" /></ul>}
    {attention && <p className="pc-delegate-attention" role="alert"><strong>{attention.label}</strong><span>{attention.meaning}</span></p>}
    {buttons.length > 0 && <div className="pc-delegate-actions">{buttons}</div>}
  </section>;
}

function Facts({ rows }) {
  return <dl className="pc-delegate-facts">{rows.map(([name, value, title]) => <React.Fragment key={name}><dt>{name}</dt><dd title={title}>{value}</dd></React.Fragment>)}</dl>;
}

export function PhantomRunCard({ id, api, workspaceId, onOpenPanel, onTone, integration }) {
  const [state, setState] = useState(null);
  const [chosen, setChosen] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const stepsRef = useRef(null);
  const open = chosen ?? false;
  useEffect(() => {
    if (open && stepsRef.current) stepsRef.current.scrollTop = stepsRef.current.scrollHeight;
  }, [state, open]);
  useEffect(() => {
    let disposed = false, timer, live = false;
    setState(null);
    setChosen(null);
    if (typeof api !== 'function' || !workspaceId) {
      setState({ error: true });
      return;
    }
    const refresh = async () => {
      try {
        const [detail, controllers, activity] = await Promise.all([
          api('phantom.detail', { workspaceId, topic: 'tasks', id }),
          api('phantom.controllers', { workspaceId }),
          Promise.resolve().then(() => api('phantom.events', { workspaceId, id, view: 'activity' })).catch(() => null),
        ]);
        if (disposed) return;
        if (!detail || detail.available === false || detail.task?.available === false || controllers?.available === false || !Array.isArray(controllers?.items)) throw new Error('No disponible');
        const summary = summarizePhantomRun(detail, itemsOf(controllers), id);
        setState({ ...summary, activity: summarizePhantomActivity(activity, detail.contract?.workspace || detail.task?.contract?.workspace), model: summary.model || activity?.model });
        live = summary.live;
        arm();
      } catch (error) {
        const foreign = foreignTaskOf(error);
        if (!disposed) setState(foreign ? { foreign: true, project: foreign.project } : { error: true });
      }
    };
    const arm = () => {
      clearTimeout(timer); timer = undefined;
      const delay = livePollDelay({ hidden: document.hidden, base: 5000 });
      if (live && delay !== null && !disposed) timer = setTimeout(refresh, delay);
    };
    const onVisibility = () => { if (!document.hidden && live) { clearTimeout(timer); refresh(); } else arm(); };
    document.addEventListener('visibilitychange', onVisibility);
    refresh();
    return () => { disposed = true; clearTimeout(timer); document.removeEventListener('visibilitychange', onVisibility); };
  }, [api, workspaceId, id, attempt]);
  const view = state && !state.error && !state.foreign ? delegateView({ ...state, id }) : null, tone = view?.tone ?? null;
  useEffect(() => { onTone?.(id, tone); }, [onTone, id, tone]);
  useEffect(() => () => onTone?.(id, null), [onTone, id]);
  if (!state) return null;
  if (state.foreign) return <p className="pc-phantom-note">El encargo <code>{id.slice(0, 13)}</code> pertenece a otro proyecto{state.project ? ` («${state.project}»)` : ''}; su seguimiento se ve desde ese proyecto.</p>;
  if (state.error) return <p className="pc-phantom-warning" role="alert">Seguimiento Phantom no disponible para <code>{id.slice(0, 13)}</code>. <button type="button" className="pc-phantom-open" onClick={() => setAttempt(n => n + 1)}>Reintentar</button></p>;
  const stepList = (activity, latest = false) => <ol className="pc-subagent-steps" ref={latest ? stepsRef : undefined} aria-label="Pasos del encargo">
    {activity.hidden > 0 && <li className="pc-subagent-hidden">{activity.hidden} pasos anteriores</li>}
    {activity.steps.map(step => <NestedStep key={step.id} icon={toolKind(step.kind)[1]} verb={step.label} detail={step.detail} status={step.status} />)}
  </ol>;
  const { activity } = state, attempts = activity.runs.length > 1, only = activity.runs.length === 1 ? activity.runs[0] : null;
  const has = key => view.sections.some(section => section.key === key);
  const results = state.checks.some(check => check.result !== 'Sin resultado');
  const sections = [
    !attempts && has('activity') && ['Pasos', stepList(activity, true), activity.total],
    has('phases') && ['Fases', <ol className="pc-phantom-phases" aria-label="Fases del encargo">{state.phases.map(phase => <li key={phase.key} className={`is-${phase.state}`} title={phase.detail}><span>{phase.label}</span><b>{phase.text}</b>{phase.detail && <i>{phase.detail}</i>}</li>)}</ol>],
    has('checks') && ['Checks', <ul className="pc-phantom-checks">{state.checks.map((check, index) => <li key={index} className={check.passed === false ? 'is-failed' : undefined}>{check.name || `Check ${index + 1}`} · {check.result}</li>)}</ul>, results ? `${state.passed}/${state.total}` : `${state.total} sin resultado`],
    attempts && ['Intentos', <div className="pc-phantom-attempts">{activity.runs.map((run, index) => <details className="pc-subagent-more" key={run.runId}>
      <summary><ChevronRight size={14} aria-hidden="true" />Intento {run.attempt} de {activity.runs.length}</summary>
      {run.reason && <p className="pc-phantom-reason">{run.reason}</p>}
      {run.reasonRaw && run.reasonRaw !== run.reason && <pre className="pc-phantom-reason">{run.reasonRaw}</pre>}
      {stepList(run, index === activity.runs.length - 1)}
    </details>)}</div>, activity.runs.length],
    state.goal && state.goal !== state.title && ['Encargo', <pre className="pc-subagent-prompt">{state.goal}</pre>],
    has('output') && ['Salida', <pre className="pc-subagent-prompt">{state.output}</pre>],
    ['Detalle técnico', <>
      <Facts rows={[['ID', <code>{id.slice(0, 13)}</code>, id], ['Modelo', state.model || 'No disponible'], ...(state.phase ? [['Fase', state.phase]] : []), ...(!attempts && activity.reason ? [['Motivo', activity.reason]] : [])]} />
      {only?.reasonRaw && only.reasonRaw !== only.reason && <pre className="pc-phantom-reason">{only.reasonRaw}</pre>}
    </>],
  ].filter(Boolean);
  const open_ = target => onOpenPanel('phantom-cards', { pluginId: 'phantom', panelId: 'cards', cardId: id, ...target }, state.title);
  // Progress is said, not drawn: «1 de 3 checks» while it runs, the result once it ends.
  const checked = state.total > 0 ? state.live ? `${state.passed} de ${state.total} checks` : results ? `${state.passed} de ${state.total} checks pasados` : `${state.total} ${state.total === 1 ? 'check sin resultado' : 'checks sin resultado'}` : '';
  const verified = !state.live && results && state.total > 0 && state.passed === state.total;
  const verb = view.tone === 'live' ? 'Ejecutando encargo' : view.tone === 'done' ? 'Completó encargo' : view.tone === 'error' || state.blocker ? 'Encargo bloqueado' : view.tone === 'unknown' ? 'Encargo' : 'Encargo en pausa';
  // The row's mark and verb carry the state: a classified failure is error, a pending question or an unclassified
  // blocker waits on the user, a running one works, a completed one stays in ink (green is for checks and closure).
  const rowStatus = view.tone === 'live' ? 'running'
    : view.tone === 'error' || (state.blocker && state.blocker.cause !== 'other' && !state.question) ? 'error'
    : view.tone === 'attention' || state.blocker ? 'pending' : 'done';
  const parts = view.tone === 'done' && !state.blocker ? closure({ execution: true, acceptance: true, integration: integration?.status || 'not_recorded' }) : null;
  return <><Delegate view={view} glyph={<PhantomGlyph size={14} />} verb={verb} ariaLabel={`Encargo Phantom ${id}`} className="pc-phantom-run" open={open} rowStatus={rowStatus}
    meta={<>{rowStatus === 'error' && <StepWord status="error" />}{checked && <span className={`pc-phantom-summary pc-num${verified ? ' is-verified' : ''}`}>{checked}</span>}</>}
    onToggle={e => { if (e.target === e.currentTarget && e.currentTarget.open !== open) setChosen(e.currentTarget.open); }}
    sections={sections}
    fallback={view.tone === 'error' && !attempts && activity.reason ? { label: 'Motivo', meaning: activity.reason } : null}
    actions={onOpenPanel ? [
      state.blocker && <button key="resolve" type="button" className="pc-phantom-open" onClick={() => open_({ resolve: true })}>Resolver bloqueo</button>,
      <button key="open" type="button" className="pc-phantom-open" onClick={() => open_({})}>{view.tone === 'done' ? 'Ver resultado' : 'Abrir en Phantom'}</button>,
    ] : []} />
    {parts && <div className="pc-tool is-done pc-closure" role="group" aria-label="Cierre del encargo"><div className="pc-tool-row is-nested">{parts.map(part => {
      const Icon = CLOSURE_ICONS[part.tone];
      return <span key={part.key} className={`pc-closure-part is-${part.tone}`}><Icon size={14} aria-hidden="true" />{part.label}</span>;
    })}</div></div>}
  </>;
}
const CLOSURE_ICONS = { success: Check, idle: Clock, error: X };

// Each kind is a segment: a figure and a noun ("3 comandos", "1 archivo leído").
const count = (n, one, many) => [n, n === 1 ? one : many];
const KIND_PHRASE = {
  read: items => count(new Set(items.map(part => part.detail || part.id)).size, 'archivo leído', 'archivos leídos'),
  edit: items => count(items.length, 'cambio', 'cambios'),
  shell: items => count(items.length, 'comando', 'comandos'),
  search: items => count(items.length, 'búsqueda', 'búsquedas'),
  web: items => count(items.length, 'página consultada', 'páginas consultadas'),
  todo: () => [null, 'plan actualizado'],
  other: items => count(items.length, 'herramienta', 'herramientas'),
};
// A run of actions. Up to three stay in view; a longer run folds into one
// sentence of what was done (open while it is still working).
export const ToolGroup = React.memo(function ToolGroup({ items }) {
  const live = items.some(part => part.status === 'running'), failed = items.some(part => part.status === 'error');
  const [chosen, setChosen] = useState(null);
  const list = <ul className="pc-tools" aria-label="Herramientas usadas">{items.map(part => <ToolRow key={part.id} part={part} />)}</ul>;
  if (items.length < 4) return list;
  // What is done folds; the step in progress stays outside, in view.
  const done = items.filter(part => part.status !== 'running'), running = items.filter(part => part.status === 'running');
  if (done.length === 0) return list;
  const open = chosen ?? false, kinds = new Map();
  for (const part of done) { const [, , kind] = toolKind(part.name), key = KIND_PHRASE[kind] ? kind : 'other'; if (!kinds.has(key)) kinds.set(key, []); kinds.get(key).push(part); }
  const segments = [...kinds].map(([kind, group]) => KIND_PHRASE[kind](group));
  // Name what was touched, not only how much: up to three distinct objects (file names for paths).
  const objects = [...new Set(done.map(part => { const text = typeof part.detail === 'string' ? part.detail.trim() : ''; return ['read', 'edit'].includes(toolKind(part.name)[2]) ? text.split('/').at(-1) : text; }).filter(Boolean))].slice(0, 3);
  const foldedList = <ul className="pc-tools" aria-label="Herramientas usadas">{done.map(part => <ToolRow key={part.id} part={part} />)}</ul>;
  return <><details className={`pc-steps${failed ? ' is-error' : ''}`} open={open} onToggle={e => { if (e.target === e.currentTarget && e.currentTarget.open !== open) setChosen(e.currentTarget.open); }}>
    <summary className="pc-tool-row">
      <span className="pc-tool-mark" aria-hidden="true"><FileText size={14} /></span>
      <span className="pc-steps-text">{segments.map(([n, noun], i) => <React.Fragment key={i}>{i > 0 && <span className="pc-steps-sep" aria-hidden="true"> · </span>}{n !== null && <b>{n}</b>}{n !== null && ' '}{noun}</React.Fragment>)}{objects.length > 0 && <span className="pc-steps-objects"><span className="pc-steps-sep" aria-hidden="true"> · </span>{objects.join(', ')}</span>}</span>
      {failed && <span className="pc-tool-state is-error">con fallos</span>}
      <Caret />
    </summary>
    {foldedList}
  </details>{running.length > 0 && <ul className="pc-tools" aria-label="Paso en curso">{running.map(part => <ToolRow key={part.id} part={part} />)}</ul>}</>;
},(previous, next) => previous.items.length === next.items.length && previous.items.every((part, i) => part === next.items[i]));

// A delegation: the agent handed work to a sub-agent (Claude's Agent/Task,
// OpenCode's task, Codex's spawn_agent). Drawn as the tool row (see Delegate) so
// the user sees who was delegated, what it is doing now and how it ended.
export const SubagentCard = React.memo(function SubagentCard({ part, onOpenAgent }) {
  const [open, setOpen] = useState(false);
  const agent = part.agent || { steps: [] }, steps = agent.steps || [], total = Math.max(agent.total || 0, steps.length);
  const model = typeof agent.model === 'string' ? agent.model.trim() : '';
  // The id the durable history uses for this agent: Claude, the call's own id; OpenCode, the child session the call
  // reported; Codex, its single receiver thread (a call over several threads has no single agent to open).
  const traceId = typeof agent.sessionId === 'string' && agent.sessionId ? agent.sessionId
    : Array.isArray(agent.threadIds) ? (agent.threadIds.length === 1 ? agent.threadIds[0] : '')
    : part.id != null ? String(part.id) : '';
  const view = delegateView(part.agent ? part : { ...part, type: 'tool', agent: {} });
  const has = key => view.sections.some(section => section.key === key);
  const hidden = total - steps.length;
  const sections = [
    has('steps') && ['Pasos', <ol className="pc-subagent-steps">
      {hidden > 0 && <li className="pc-subagent-hidden">{hidden} {hidden === 1 ? 'paso anterior' : 'pasos anteriores'} sin detalle</li>}
      {steps.map(step => { const [, Icon, kind] = toolKind(step.name); return <NestedStep key={step.id} icon={Icon} verb={stepVerb(kind, step.status)} name={kind === 'other' ? step.name : ''} detail={step.detail} status={step.status} />; })}
    </ol>, total],
    has('said') && ['Último mensaje', <p className="pc-delegate-text">{agent.text}</p>],
    has('prompt') && ['Instrucciones', <pre className="pc-subagent-prompt">{agent.prompt}</pre>],
    has('output') && ['Resultado', <div className="pc-subagent-output">{open && <ToolOutput part={part} kind="agent" />}</div>],
    ['Detalle técnico', <Facts rows={[['ID', part.id == null ? 'No disponible' : <code>{String(part.id).slice(0, 13)}</code>, part.id == null ? undefined : String(part.id)], ['Modelo', model || 'No disponible']]} />],
  ].filter(Boolean);
  return <Delegate view={view} glyph={<Cpu size={14} />} verb={stepVerb('agent', part.status)}
    object={agent.type ? <span className="pc-tool-detail is-code pc-delegate-type">{agent.type}</span> : null}
    meta={view.tone === 'attention' ? <span className="pc-tool-state is-pending">{view.stateLabel}</span> : view.tone === 'error' ? <StepWord status="error" /> : <StepWord status={part.status} />}
    ariaLabel={`Subagente${agent.type ? ` ${agent.type}` : ''}: ${part.detail || part.name}`}
    onToggle={e => { if (e.target === e.currentTarget) setOpen(e.currentTarget.open); }} sections={sections}
    actions={[onOpenAgent && traceId && <button key="trace" type="button" className="pc-phantom-open" onClick={() => onOpenAgent(traceId)}>Ver detalle e historial</button>]} />;
});

const OTHER = '\u0000other';
const QUESTION_STATUS = { skipped: 'Sin responder · el agente sigue con su criterio', cancelled: 'La respuesta terminó antes de contestar' };
// AskUserQuestion: the agent is waiting on a choice. Each question is a
// native radio/checkbox group plus a free answer; the turn resumes on submit.
export function QuestionCard({ part, onReply, counter }) {
  const [picked, setPicked] = useState(() => part.questions.map(() => []));
  const [other, setOther] = useState(() => part.questions.map(() => ''));
  const [busy, setBusy] = useState(false);
  const pending = part.status === 'pending';
  const value = i => picked[i].map(label => label === OTHER ? other[i].trim() : label).filter(Boolean).join(', ');
  const complete = part.questions.every((_, i) => value(i));
  const toggle = (i, label, multi) => setPicked(all => all.map((list, j) => j !== i ? list : multi ? (list.includes(label) ? list.filter(l => l !== label) : [...list, label]) : [label]));
  const submit = async answers => {
    setBusy(true);
    try { await onReply?.(part.id, answers); } catch { setBusy(false); }
  };
  const send = event => { event.preventDefault(); if (complete && !busy) submit(Object.fromEntries(part.questions.map((q, i) => [q.question, value(i)]))); };
  if (!pending) return <div className={`pc-tool is-done pc-question is-${part.status}`}><div className="pc-tool-row pc-question-record">
    <span className="pc-tool-mark" aria-hidden="true"><MessageCircleQuestion size={14} /></span>
    <span className="pc-tool-label">Preguntó</span>
    {part.status === 'answered'
      ? part.questions.map(q => <p key={q.question}><span>{q.header || q.question}</span><strong>{part.answers?.[q.question]}</strong></p>)
      : <p><span>{part.questions.map(q => q.header || q.question).join(' · ')}</span><em>{QUESTION_STATUS[part.status] || part.status}</em></p>}
  </div></div>;
  return <Decision as="form" className="pc-question is-pending" onSubmit={send} aria-label="El agente te pregunta" icon={<MessageCircleQuestion size={14} aria-hidden="true" />} label="Pregunta" counter={counter}>
    {part.questions.map((q, i) => {
      const type = q.multiSelect ? 'checkbox' : 'radio', name = `${part.id}-${i}`;
      const preview = q.options.find(o => picked[i].includes(o.label) && o.preview)?.preview;
      return <fieldset key={name} className="pc-question-group" disabled={busy}>
        <legend>{q.header && <span className="pc-question-chip">{q.header}</span>}{q.question}{q.multiSelect && <small> · elige una o varias</small>}</legend>
        <div className="pc-question-options">
          {q.options.map(option => <label key={option.label} className={`pc-option ${picked[i].includes(option.label) ? 'is-picked' : ''}`}>
            <input type={type} name={name} checked={picked[i].includes(option.label)} onChange={() => toggle(i, option.label, q.multiSelect)} />
            <span className="pc-option-text"><strong>{option.label}</strong>{option.description && <span>{option.description}</span>}</span>
          </label>)}
          <label className={`pc-option is-other ${picked[i].includes(OTHER) ? 'is-picked' : ''}`}>
            <input type={type} name={name} checked={picked[i].includes(OTHER)} onChange={() => toggle(i, OTHER, q.multiSelect)} />
            <span className="pc-option-text"><strong>Otra respuesta</strong>
              <input type="text" className="pc-option-input" aria-label={`Otra respuesta: ${q.question}`} placeholder="Escribe tu respuesta…" value={other[i]}
                onFocus={() => !picked[i].includes(OTHER) && toggle(i, OTHER, q.multiSelect)}
                onChange={e => setOther(all => all.map((v, j) => j === i ? e.target.value : v))}
                onKeyDown={e => e.stopPropagation()} />
            </span>
          </label>
        </div>
        {preview && <pre className="pc-question-preview" aria-label="Vista previa de la opción elegida">{preview}</pre>}
      </fieldset>;
    })}
    <footer className="pc-decision-actions pc-question-actions">
      <button type="submit" className="is-primary" disabled={busy || !complete}>{busy ? <LoaderCircle size={14} className="spinning" aria-hidden="true" /> : <ArrowUp size={14} aria-hidden="true" />}Responder</button>
      <button type="button" disabled={busy} onClick={() => submit(null)}>No responder</button>
    </footer>
  </Decision>;
}

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowUp, Check, ChevronDown, ChevronRight, ClipboardList, GitMerge, Inbox, Mic, RefreshCw, SquareTerminal, X } from 'lucide-react';
import { Message, PermissionRow } from './ChatCard';
import Select from './Select.jsx';
import { QuestionCard } from './chat/ChatTools';
import { useChat } from '../hooks/useChat';
import { useComposerSize } from '../hooks/useComposerSize';
import { useOrchestratorInbox } from '../hooks/useOrchestratorInbox';
import { GLOBAL_LABEL, GLOBAL_WORKSPACE, routeTarget, supervisorLine } from '../hooks/orchestrator-inbox.mjs';
import { ago } from '../hooks/activityModel.mjs';
import { formatCount } from '../hooks/attention-levels.mjs';
import { useVoiceRecorder } from '../hooks/useVoiceRecorder';
import { VoiceActivity, VoiceTranscript, dictationPreview } from './VoiceActivity';
import { canSubmit, mergeDictation, sendAction } from '../hooks/voice-send.mjs';
import { useVoiceDraft } from './VoiceProvider';
import '../orchestrator-hub.css';

const DRAFT_KEY = 'orchestrator-hub';
const KIND = { session: 'Sesión', task: 'Encargo', card: 'Card', integration: 'Incorporación' };
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

const countLabel = pending => pending > 0 ? plural(pending, 'te necesita', 'te necesitan') : 'nada pendiente';

// `broken` stays in the props for compatibility; the only counter is the one that needs you.
function Counts({ pending }) {
  return pending > 0 ? <span className="oh-count" data-tone="attention" aria-hidden="true">{pending}</span> : null;
}

export function OrchestratorHubButton({ pending = 0, active = false, onClick }) {
  return <button type="button" className="oh-button" aria-pressed={active} aria-label={`Bandeja: ${countLabel(pending)}`} title="Bandeja" onClick={onClick}>
    <Inbox size={16} aria-hidden="true" /><span className="oh-button-label">Bandeja</span><Counts pending={pending} />
  </button>;
}

export function OrchestratorRailEntry({ pending = 0, active = false, onClick }) {
  return <button type="button" className="oh-rail rail-action" aria-current={active ? 'page' : undefined} aria-label={`Bandeja: ${countLabel(pending)}`} onClick={onClick}>
    <span className="oh-rail-icon" aria-hidden="true"><Inbox size={16} /></span><span className="oh-rail-label">Bandeja</span>{pending > 0 && <span className="oh-rail-count" aria-hidden="true">{formatCount(pending)}</span>}
  </button>;
}

// The strip at the foot of the canvas: one line that opens or closes the Bandeja.
export function OrchestratorFoot({ pending = 0, repairing = 0, lastDone = null, active = false, onClick }) {
  const done = typeof lastDone === 'string' ? lastDone : typeof lastDone?.title === 'string' ? lastDone.title : '';
  const quiet = !(pending > 0) && !(repairing > 0);
  const line = [quiet ? 'Bandeja · todo en orden' : plural(pending > 0 ? pending : 0, 'te necesita', 'te necesitan'), !quiet && repairing > 0 && `${repairing} destrabando`, done && `✓ ${done}`].filter(Boolean).join(' · ');
  return <button type="button" className="oh-foot" aria-expanded={active} aria-label={quiet ? line : `Bandeja: ${line}`} title={line} onClick={onClick}>
    <Inbox size={16} aria-hidden="true" />
    <span className="oh-foot-text">
      {quiet ? 'Bandeja · todo en orden' : <><span className="oh-foot-count" data-tone={pending > 0 ? 'attention' : undefined}>{plural(pending > 0 ? pending : 0, 'te necesita', 'te necesitan')}</span>{repairing > 0 && ` · ${repairing} destrabando`}</>}
      {done && <> · <span aria-hidden="true">✓</span> {done}</>}
    </span>
  </button>;
}

// Where each row's single action leads. Sessions and permissions only bring the
// project and its node forward; cards and incorporations open their panel.
function openRow(row, { onOpenPanel, onSelectWorkspace }) {
  const { kind, target } = row.action;
  if (kind === 'open-session' || kind === 'answer-permission') { onSelectWorkspace?.(row.workspaceId, { nodeId: target }); return; }
  onSelectWorkspace?.(row.workspaceId);
  if (kind === 'review-integration') onOpenPanel?.('incorporaciones', { requestId: target }, 'Incorporaciones', row.workspaceId);
  else onOpenPanel?.('phantom-cards', { pluginId: 'phantom', panelId: 'cards', cardId: target, ...(kind === 'retry' ? { resolve: true } : {}) }, row.title, row.workspaceId);
}

const KIND_ICON = { session: SquareTerminal, task: ClipboardList, card: ClipboardList, integration: GitMerge };

function Row({ row, tone, now, handlers, primary, actionLabel, oneLine = false }) {
  const when = row.at ? ago(Date.parse(row.at), now) : '';
  const label = actionLabel || row.action?.label || 'Abrir';
  const Icon = KIND_ICON[row.kind] || ClipboardList;
  return <li className="oh-row" data-tone={tone}>
    <span className="oh-disc" aria-hidden="true"><Icon size={18} strokeWidth={1.75} /></span>
    <div className="oh-row-main">
      <p className={`oh-row-title${oneLine ? ' oh-line' : ''}`} title={oneLine ? row.title : undefined}>{row.title}</p>
      <p className="oh-row-head"><span className="oh-kind">{KIND[row.kind] || 'Elemento'}</span> · <span className="oh-state">{row.state}</span>{when && <> · <time className="oh-when" dateTime={row.at}>{when}</time></>}</p>
      {row.reason && <p className="oh-row-reason">{row.reason}</p>}
    </div>
    {row.action && <button type="button" className={`oh-action${primary ? ' is-primary' : ''}`} data-oh-nav="" aria-label={`${label}: ${row.title}`} onClick={() => openRow(row, handlers)}>{label}</button>}
  </li>;
}

function Group({ id, title, tone, projects, pick, now, handlers, primary = false }) {
  const withRows = projects.filter(project => pick(project).length > 0);
  const total = withRows.reduce((n, project) => n + pick(project).length, 0);
  if (!total) return null;
  return <section className="oh-group" data-tone={tone} aria-labelledby={id}>
    <h3 id={id} className="oh-group-title">{title}<span className="oh-group-count">{total}</span></h3>
    {withRows.map((project, at) => <div key={project.workspaceId} className="oh-project">
      <h4 className="oh-project-name">{project.name}</h4>
      <ul className="oh-rows" aria-label={`${title} · ${project.name}`}>{pick(project).map((row, index) => <Row key={row.id} row={row} tone={tone} now={now} handlers={handlers} primary={primary && at === 0 && index === 0} />)}</ul>
    </div>)}
  </section>;
}

function SupervisorLine({ line, workspaceId }) {
  const [open, setOpen] = useState(false);
  const summaryId = `oh-sup-${workspaceId}`;
  return <div className="oh-sup" data-tone={line.tone}>
    {line.summary
      ? <div className="oh-sup-fold"><p id={summaryId} className={`oh-sup-summary${open ? '' : ' oh-line'}`}>{line.summary.text}</p>
        <button type="button" className="oh-link" data-oh-nav="" aria-expanded={open} aria-controls={summaryId} onClick={() => setOpen(!open)}>{open ? 'Ver menos' : 'Ver más'}</button></div>
      : <p className="oh-sup-summary oh-muted">Aún sin resumen.</p>}
    <p className="oh-sup-meta">Supervisor: <span className="oh-sup-state">{line.state}</span>{line.calls && ` · ${line.calls}`}
      {line.ago && <> · <time className="oh-when" dateTime={line.summary?.at || undefined}>resumen {line.ago}</time></>}
      {line.stale && <> <span className="oh-tag">Desactualizado</span></>}</p>
  </div>;
}

const ALERTS_SHOWN = 3;

function Alerts({ project, now, handlers }) {
  const [open, setOpen] = useState(false);
  const { alerts } = project, moreId = `oh-alerts-${project.workspaceId}`, rest = alerts.length - ALERTS_SHOWN;
  const list = rows => rows.map(row => <Row key={row.id} row={row} tone="alert" now={now} handlers={handlers} oneLine />);
  return <div className="oh-self">
    <p className="oh-sub-title">Avisos ({alerts.length})</p>
    <ul className="oh-rows" aria-label={`Avisos · ${project.name}`}>{list(alerts.slice(0, ALERTS_SHOWN))}</ul>
    {rest > 0 && <>
      <ul id={moreId} className="oh-rows" aria-label={`Más avisos · ${project.name}`} hidden={!open}>{list(alerts.slice(ALERTS_SHOWN))}</ul>
      <button type="button" className="oh-thread-toggle" data-oh-nav="" aria-expanded={open} aria-controls={moreId} onClick={() => setOpen(!open)}>
        {open ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}<span>{open ? 'Ver menos' : `Ver ${rest} más`}</span>
      </button>
    </>}
  </div>;
}

function repoCounts(project) {
  const asks = project.asks.length, self = project.selfRepairing.length, working = project.working || 0;
  const parts = [asks > 0 && plural(asks, 'te necesita', 'te necesitan'), self > 0 && `${self} ${self === 1 ? 'reparándose sola' : 'reparándose solas'}`, working > 0 && `${working} en marcha`].filter(Boolean);
  return parts.length ? parts.join(' · ') : 'Todo en orden';
}

const supervisorOf = (project, now) => project.supervisor ? supervisorLine(project.supervisor, now) : null;
const alertsOf = project => project.alerts || [];
// A repo «en orden»: nothing that needs you, repairs itself, runs, warns, fails to read or summarises.
const isQuiet = (project, now) => !project.asks.length && !project.selfRepairing.length && !(project.working > 0) && !alertsOf(project).length && !(project.readErrors || []).length && !supervisorOf(project, now)?.summary;

function GoButton({ project, handlers }) {
  return <button type="button" className="oh-link" data-oh-nav="" aria-label={`Ir a ${project.name}`} onClick={() => handlers.onSelectWorkspace?.(project.workspaceId)}>Ir</button>;
}

function Repo({ project, now, handlers }) {
  const [open, setOpen] = useState(false);
  const bodyId = `oh-self-${project.workspaceId}`;
  const supervisor = supervisorOf(project, now), alerts = alertsOf(project);
  return <li className="oh-fine-item">
    <div className="oh-fine-line">
      <span className="oh-project-name">{project.name}</span>
      <span className="oh-fine-text">{repoCounts(project)}</span>
      <GoButton project={project} handlers={handlers} />
    </div>
    {project.selfRepairing.length > 0 && <div className="oh-self">
      <button type="button" className="oh-thread-toggle" data-oh-nav="" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen(!open)}>
        {open ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}<span>Reparándose solas ({project.selfRepairing.length})</span>
      </button>
      <div id={bodyId} hidden={!open}><ul className="oh-rows" aria-label={`Reparándose solas · ${project.name}`}>{project.selfRepairing.map(row => <Row key={row.id} row={row} tone="self" now={now} handlers={handlers} actionLabel="Abrir" />)}</ul></div>
    </div>}
    {alerts.length > 0 && <Alerts project={project} now={now} handlers={handlers} />}
    {project.readErrors.length > 0 && <p className="oh-fine-error" role="status">No se pudo leer todo: {project.readErrors[0]}</p>}
    {supervisor && (supervisor.summary || alerts.length > 0) && <SupervisorLine line={supervisor} workspaceId={project.workspaceId} />}
  </li>;
}

function Projects({ projects, now, handlers }) {
  const [open, setOpen] = useState(false);
  const busy = projects.filter(project => !isQuiet(project, now)), quiet = projects.filter(project => isQuiet(project, now));
  return <section className="oh-group" aria-labelledby="oh-projects">
    <h3 id="oh-projects" className="oh-group-title">Repos</h3>
    {busy.length > 0 && <ul className="oh-fine" aria-label="Estado por repo">{busy.map(project => <Repo key={project.workspaceId} project={project} now={now} handlers={handlers} />)}</ul>}
    {quiet.length > 0 && <div className="oh-self">
      <button type="button" className="oh-thread-toggle" data-oh-nav="" aria-expanded={open} aria-controls="oh-quiet" onClick={() => setOpen(!open)}>
        {open ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}<span>{plural(quiet.length, 'repo en orden', 'repos en orden')}</span>
      </button>
      <ul id="oh-quiet" className="oh-fine oh-quiet" aria-label="Repos en orden" hidden={!open}>{quiet.map(project => <li key={project.workspaceId} className="oh-fine-item">
        <div className="oh-fine-line"><span className="oh-project-name">{project.name}</span><span className="oh-fine-text">Todo en orden</span><GoButton project={project} handlers={handlers} /></div>
      </li>)}</ul>
    </div>}
  </section>;
}

const DONE_SHOWN = 5;

// Finished work from the host (global.feed done[]), newest first; «Quitar» dismisses one entry.
function Done({ done, now, api, connected, reload }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const rest = done.length - DONE_SHOWN;
  const dismiss = async id => {
    setError('');
    try { await api('global.feed.dismiss', { id }); reload(); }
    catch (err) { setError(err?.message || String(err)); }
  };
  const list = rows => rows.map(row => {
    const when = row.at ? ago(Date.parse(row.at), now) : '';
    const line = [row.project, row.title, when].filter(Boolean).join(' · ');
    return <li key={row.id} className="oh-row" data-tone="done">
      <span className="oh-disc" aria-hidden="true"><Check size={18} strokeWidth={1.75} /></span>
      <div className="oh-row-main">
        <p className="oh-row-title oh-line" title={line}>{row.project} · {row.title}{when && <> · <time className="oh-when" dateTime={row.at}>{when}</time></>}</p>
        <p className="oh-row-head"><span className="oh-kind">{KIND[row.kind] || 'Elemento'}</span> · <span className="oh-state">Terminado</span></p>
      </div>
      <button type="button" className="oh-action" data-oh-nav="" disabled={!connected} aria-label={`Quitar: ${row.title}`} onClick={() => dismiss(row.id)}>Quitar</button>
    </li>;
  });
  return <section className="oh-group" aria-labelledby="oh-done">
    <h3 id="oh-done" className="oh-group-title">Terminado<span className="oh-group-count">{done.length}</span></h3>
    {error && <p className="oh-fine-error" role="alert">No se pudo quitar: {error}</p>}
    <div className="oh-self">
      <ul className="oh-rows" aria-label="Terminado">{list(done.slice(0, DONE_SHOWN))}</ul>
      {rest > 0 && <>
        <ul id="oh-done-more" className="oh-rows" aria-label="Más terminado" hidden={!open}>{list(done.slice(DONE_SHOWN))}</ul>
        <button type="button" className="oh-thread-toggle" data-oh-nav="" aria-expanded={open} aria-controls="oh-done-more" onClick={() => setOpen(!open)}>
          {open ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}<span>{open ? 'Ver menos' : `Ver ${rest} más`}</span>
        </button>
      </>}
    </div>
  </section>;
}

const THREAD_LIMIT = 20;

// The repo's main conversation (phantom:<workspaceId>), read in place.
// Header of the global session: its name, the agent's state in words and its switch,
// and the autopilot switch («Destrabar sola»).
function GlobalHead({ off, onSwitch, autopilot, onAutopilot }) {
  return <div className="oh-thread-head">
    <div className="oh-thread-head-line">
      <h3 className="oh-thread-name">{GLOBAL_LABEL}</h3>
      <span className="oh-thread-state" role="status">{off ? 'Agente apagado' : 'Agente encendido'}</span>
      <span className="oh-switches">
        <button type="button" className="oh-link" data-oh-nav="" onClick={() => onSwitch(off ? 'claude' : null)}>{off ? 'Encender agente' : 'Apagar agente'}</button>
        <button type="button" className="oh-link" role="switch" aria-checked={autopilot.enabled} data-oh-nav="" title={`Reintenta sola hasta ${autopilot.max} veces lo que se traba antes de pedírtelo`} onClick={() => onAutopilot(!autopilot.enabled)}>Destrabar sola: {autopilot.enabled ? 'encendido' : 'apagado'}</button>
      </span>
    </div>
    {off && <p className="oh-muted">El agente de la sesión global está apagado: los avisos siguen llegando a la Bandeja.</p>}
  </div>;
}

function Thread({ name, workspaceId, chat, error, connected, answer, reply, api, onOpenPanel, onSelectWorkspace, head }) {
  const [choice, setChoice] = useState(null);
  const thread = useRef(null), pinned = useRef(true);
  const messages = chat?.messages || [];
  const shown = messages.slice(-THREAD_LIMIT);
  const waiting = shown.some(message => (message.parts || []).some(part => ['permission', 'question'].includes(part.type) && part.status === 'pending'));
  // Message draws its own live line while a turn streams; this one covers a run with no streaming turn.
  const live = chat?.running && !waiting && !shown.some(message => message.status === 'streaming');
  const expanded = choice ?? messages.length > 0;
  useLayoutEffect(() => { const el = thread.current; if (el && pinned.current) el.scrollTop = el.scrollHeight; }, [messages, expanded]);
  const bodyId = `oh-thread-${workspaceId}`;
  return <section className="oh-thread" aria-label={`Conversación de ${name}`}>
    {head}
    <button type="button" className="oh-thread-toggle" aria-expanded={expanded} aria-controls={bodyId} onClick={() => setChoice(!expanded)}>
      {expanded ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}
      <span>Conversación</span>{messages.length > 0 && <span className="oh-thread-count">{plural(messages.length, 'mensaje', 'mensajes')}</span>}
      {chat?.running && <span className="oh-thread-state">Trabajando…</span>}
    </button>
    {expanded && <div id={bodyId} ref={thread} className="pc-thread phantom-chat-thread" role="log" aria-label={`Mensajes de ${name}`} aria-live="off" onScroll={e => { const el = e.currentTarget; pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48; }}>
      <div className="pc-column">
        {!messages.length && !error && <p className="oh-muted" role="status">{chat ? 'Aún no hay mensajes. Escribe abajo para empezar.' : connected ? 'Cargando la conversación…' : 'Sin conexión con el host'}</p>}
        {shown.map(message => <Message key={message.id} message={message} label="Phantom" provider={chat.provider} onAnswer={answer} onReply={reply} api={api} workspaceId={workspaceId} onOpenPanel={onOpenPanel} docked />)}
        {live && <p className="pc-working" role="status"><i className="pc-working-mark" aria-hidden="true" />Trabajando</p>}
      </div>
    </div>}
    {error && <p className="pc-error" role="alert"><AlertCircle size={14} aria-hidden="true" /><span>{error}</span></p>}
  </section>;
}

function ThreadLine({ name }) {
  return <p className="oh-thread-line oh-muted" role="status">La conversación de {name} no está disponible sin conexión con el host.</p>;
}

function Composer({ inbox, target, name, onPick, send, api, connected, notify, voiceWorkspaceId, off }) {
  const [draft, setDraft] = useVoiceDraft(DRAFT_KEY);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [armed, setArmed] = useState(false);
  const input = useRef(null), armedRef = useRef(false), draftRef = useRef(draft), submitRef = useRef(null);
  draftRef.current = draft;
  const arm = value => { armedRef.current = value; setArmed(value); };
  const recorderVoice = useVoiceRecorder({ api, workspaceId: voiceWorkspaceId || '', scopeId: DRAFT_KEY, enabled: connected && !!voiceWorkspaceId, onText: text => {
    const merged = mergeDictation(draftRef.current, text), pendingSend = armedRef.current;
    arm(false); draftRef.current = merged; setDraft(merged);
    if (pendingSend) submitRef.current(merged, true);
  } });
  const voice = { ...recorderVoice, cancel: () => { arm(false); recorderVoice.cancel(); } };
  const dictating = voice.status === 'recording' || voice.status === 'transcribing';
  useLayoutEffect(() => { if (voice.status === 'idle' || !connected) arm(false); }, [voice.status, connected]);
  const preview = dictationPreview(voice, draft);
  useComposerSize(input, preview);
  const submit = async (value = draftRef.current, fromVoice = false) => {
    if (sending || !connected || !target.workspaceId || off) return;
    if (!fromVoice) {
      const action = sendAction({ status: voice.status, draft: value, armed: armedRef.current });
      if (action === 'none') return;
      if (action === 'stop-and-send' || action === 'await-voice') { arm(true); if (action === 'stop-and-send') voice.stop(); return; }
      if (voice.status !== 'idle') voice.cancel();
    }
    const text = value.trim();
    if (!text) return;
    setSending(true); setError('');
    try { await send(text); setDraft(''); }
    catch (err) { setError(err?.message || String(err)); }
    finally { setSending(false); }
  };
  submitRef.current = submit;
  return <div className="oh-dock">
    <form className="oh-composer" aria-label={`Escribir a ${name}`} data-dictating={voice.status !== 'idle' || undefined} onSubmit={e => { e.preventDefault(); submit(); }} onKeyDown={e => { if (e.key === 'Escape' && voice.status !== 'idle') { e.preventDefault(); e.stopPropagation(); voice.cancel(); } }}>
    {error && <div role="alert"><p className="oh-msg-error"><AlertCircle size={14} aria-hidden="true" />{error}</p></div>}
    {voice.error && <p className="oh-error" role="alert"><AlertCircle size={14} aria-hidden="true" /><span>{voice.error}</span><button type="button" className="oh-icon" aria-label="Descartar aviso de voz" onClick={voice.clearError}><X size={14} /></button></p>}
    <div className="oh-field">
      <div className="oh-input" data-preview={voice.status !== 'idle' || undefined}><VoiceTranscript voice={voice} draft={draft} /><textarea ref={input} rows={1} value={preview} readOnly={voice.status !== 'idle'} disabled={!connected || off} title={off ? 'El agente global está apagado: enciéndelo para escribirle' : undefined} aria-label={`Mensaje para ${name}`} placeholder={connected ? `Escribe a ${name}…` : 'Sin conexión con el host'} onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); } }} /></div>
      <div className="oh-tools">
      <label className="oh-target"><span>Para</span>
        <Select value={target.workspaceId || ''} aria-label="Proyecto destino" onChange={onPick} placeholder="Elegir…" options={[{ value: GLOBAL_WORKSPACE, label: GLOBAL_LABEL }, ...inbox.projects.map(p => ({ value: p.workspaceId, label: p.name }))]} />
      </label>
      <div className="oh-controls"><VoiceActivity voice={voice} onFinish={() => submit()} finishLabel="Terminar dictado y enviar · Enter" />
        {voice.status === 'idle' && <button type="button" className="oh-icon" disabled={!connected || !target.workspaceId || voice.busyElsewhere} title={voice.busyElsewhere ? 'Otro dictado en curso: detén o cancela su audio' : 'Dictar mensaje'} aria-label="Dictar mensaje" onClick={voice.start}><Mic size={18} /></button>}
        <button type="submit" className="oh-send" title={dictating ? 'Terminar dictado y enviar · Enter' : 'Enviar · Enter'} aria-label={dictating ? 'Terminar dictado' : `Enviar a ${name}`} aria-busy={armed} disabled={!canSubmit({ status: voice.status, draft, armed, sending, connected, ready: !!target.workspaceId && !off })}><ArrowUp size={18} /></button>
      </div>
      </div>
    </div>
    </form>
  </div>;
}

// The global Bandeja: what needs you, grouped by repo, one action per row; what
// repairs itself stays folded under its repo. A box to talk to the repo's main
// conversation is always there.
export default function OrchestratorHub({ workspaces, selectedWorkspaceId, api, connected, notify, onOpenPanel, onSelectWorkspace, onClose }) {
  const { inbox, status, error, reload } = useOrchestratorInbox({ workspaces, api, connected });
  const body = useRef(null);
  // The global session is the default destination; a later change of the app's project moves the destination to it.
  const [picked, setPicked] = useState(GLOBAL_WORKSPACE);
  const shownSelection = useRef(selectedWorkspaceId);
  useEffect(() => { if (shownSelection.current !== selectedWorkspaceId) { shownSelection.current = selectedWorkspaceId; setPicked(selectedWorkspaceId || GLOBAL_WORKSPACE); } }, [selectedWorkspaceId]);
  const target = routeTarget(inbox, { selectedWorkspaceId: picked });
  const isGlobal = target.workspaceId === GLOBAL_WORKSPACE;
  const targetName = isGlobal ? GLOBAL_LABEL : inbox.projects.find(p => p.workspaceId === target.workspaceId)?.name || 'un proyecto';
  // Dictation needs a real project: the global session transcribes in the app's project.
  const voiceWorkspaceId = isGlobal ? (inbox.projects.some(p => p.workspaceId === selectedWorkspaceId) ? selectedWorkspaceId : inbox.projects[0]?.workspaceId) : target.workspaceId;
  const nodeId = target.workspaceId ? `phantom:${target.workspaceId}` : undefined;
  // The global agent is born off; its switch lives next to the thread.
  const [agent, setAgent] = useState({ provider: undefined });
  const [agentTick, setAgentTick] = useState(0);
  const [agentError, setAgentError] = useState('');
  useEffect(() => {
    if (!isGlobal || !connected) return;
    let disposed = false;
    api('chat.get', { workspaceId: GLOBAL_WORKSPACE, nodeId: 'phantom:global' }).then(value => { if (!disposed) setAgent({ provider: value?.provider ?? null }); }, () => {});
    return () => { disposed = true; };
  }, [isGlobal, connected, api, agentTick]);
  const switchAgent = async provider => {
    setAgentError('');
    try { await api('chat.configure', { workspaceId: GLOBAL_WORKSPACE, nodeId: 'phantom:global', provider }); setAgentTick(t => t + 1); }
    catch (err) { setAgentError(err?.message || String(err)); }
  };
  const setAutopilot = async enabled => {
    setAgentError('');
    try { await api('global.autopilot.set', { enabled }); reload(); }
    catch (err) { setAgentError(err?.message || String(err)); }
  };
  const agentKnown = isGlobal && connected && agent.provider !== undefined;
  const agentOff = agentKnown && agent.provider === null;
  const thread = useChat({ workspaceId: target.workspaceId, nodeId, provider: 'phantom', api, connected });
  // useChat drops its reading when the connection goes; keep the last one per thread.
  const threadKey = nodeId || '';
  const last = useRef({ key: '', chat: null });
  if (thread.chat) last.current = { key: threadKey, chat: thread.chat };
  const chat = thread.chat || (last.current.key === threadKey ? last.current.chat : null);
  // Permissions and questions waiting on the user: one decision block in the dock over the composer, «1 de N» when there are more.
  const pendingAsks = (chat?.messages || []).slice(-THREAD_LIMIT).flatMap(message => (message.parts || []).filter(part => (part.type === 'permission' || part.type === 'question') && part.status === 'pending'));
  const decision = pendingAsks[0], counter = { index: 1, total: pendingAsks.length };
  const now = inbox.updatedAt ? Date.parse(inbox.updatedAt) : Date.now();
  const handlers = { onOpenPanel, onSelectWorkspace };
  const projects = inbox.projects;
  const asks = inbox.asks;
  const onKeyDown = event => {
    if (event.defaultPrevented) return;
    if (event.key === 'Escape') { event.preventDefault(); onClose?.(); return; }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key) || !event.target.matches?.('[data-oh-nav]')) return;
    const items = [...event.currentTarget.querySelectorAll('[data-oh-nav]')].filter(el => !el.closest('[hidden]'));
    const index = items.indexOf(event.target);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : index + (event.key === 'ArrowDown' ? 1 : -1);
    if (items[next]) { event.preventDefault(); items[next].focus(); }
  };
  const selfCount = inbox.selfRepairing;
  const summary = status === 'loading' ? 'Leyendo repos…' : !projects.length ? 'Sin proyectos' : `${asks > 0 ? plural(asks, 'te necesita', 'te necesitan') : 'Nada te necesita'}${selfCount > 0 ? ` · ${selfCount} ${selfCount === 1 ? 'reparándose sola' : 'reparándose solas'}` : ''}`;
  return <section className="oh" aria-label="Bandeja" onKeyDown={onKeyDown}>
    <header className="oh-head">
      <div className="oh-head-text"><h2 className="oh-title">Bandeja</h2><p className="oh-summary" role="status">{summary}</p></div>
      <div className="oh-head-counts" aria-hidden="true"><Counts pending={asks} /></div>
      <button type="button" className="oh-icon" aria-label="Actualizar" title="Actualizar" disabled={!connected} onClick={reload}><RefreshCw size={16} /></button>
      {onClose && <button type="button" className="oh-icon" aria-label="Cerrar bandeja" title="Cerrar · Esc" onClick={onClose}><X size={16} /></button>}
    </header>
    <div className="oh-body" ref={body}>
      {status === 'offline' && <p className="oh-banner" role="status"><AlertCircle size={14} aria-hidden="true" /><span>Sin conexión con el host. Se muestra la última lectura de la Bandeja; no se puede enviar.</span></p>}
      {status === 'error' && <p className="oh-banner" data-tone="danger" role="alert"><AlertCircle size={14} aria-hidden="true" /><span>No se pudo leer: {error}</span><button type="button" className="oh-link" onClick={reload}>Reintentar</button></p>}
      {status === 'loading' && !projects.some(p => p.asks.length) && <p className="oh-empty" aria-busy="true">Leyendo qué te necesita en cada repo…</p>}
      {status !== 'loading' && !projects.length && <p className="oh-empty">No hay proyectos abiertos. Abre uno para que la Bandeja lo vigile.</p>}
      {status === 'ready' && projects.length > 0 && !asks && <p className="oh-empty">Nada te necesita ahora mismo.</p>}
      <Group id="oh-needs" title="Te necesita" tone="attention" projects={projects} pick={p => p.asks} now={now} handlers={handlers} primary />
      {projects.length > 0 && <Projects projects={projects} now={now} handlers={handlers} />}
      {inbox.done.length > 0 && <Done done={inbox.done} now={now} api={api} connected={connected} reload={reload} />}
    </div>
    {target.workspaceId && (chat || connected
      ? <Thread key={threadKey} name={targetName} workspaceId={target.workspaceId} chat={chat} error={connected ? thread.error : ''} connected={connected} answer={thread.answer} reply={thread.reply} api={api} onOpenPanel={onOpenPanel} onSelectWorkspace={onSelectWorkspace} head={agentKnown ? <GlobalHead off={agentOff} onSwitch={switchAgent} autopilot={inbox.autopilot} onAutopilot={setAutopilot} /> : null} />
      : <ThreadLine name={targetName} />)}
    {isGlobal && agentError && <p className="oh-banner" data-tone="danger" role="alert"><AlertCircle size={14} aria-hidden="true" /><span>{agentError}</span></p>}
    {decision && <div className="pc-dock oh-decisions" aria-label={`Decisiones pendientes de ${targetName}`} role="region">{decision.type === 'question'
      ? <QuestionCard key={decision.id} part={decision} onReply={thread.reply} counter={counter} />
      : <PermissionRow key={decision.id} part={decision} onAnswer={thread.answer} counter={counter} />}</div>}
    <Composer inbox={inbox} target={target} name={targetName} onPick={setPicked} send={thread.send} api={api} connected={connected} notify={notify} voiceWorkspaceId={voiceWorkspaceId} off={agentOff} />
  </section>;
}

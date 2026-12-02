import React, { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useComposerSize } from '../hooks/useComposerSize';
import { AgentOpenContext } from '../hooks/useAgentTraces';
import { useSessionSignals } from '../hooks/useSessionSignals';
import { autoNotice } from '../hooks/auto-notice.mjs';
import { AlertCircle, ArrowUp, Bell, Brain, ChevronRight, Clock, Folder, Play, Shuffle, MessageSquarePlus, Pencil, Settings2, Square, X } from 'lucide-react';
import { useChat } from '../hooks/useChat';
import { useVoiceRecorder } from '../hooks/useVoiceRecorder';
import { canSubmit, mergeDictation, sendAction } from '../hooks/voice-send.mjs';
import { VoiceLevel, VoiceTranscript, dictationPreview } from './VoiceActivity';
import { useVoiceDraft } from './VoiceProvider';
import { Mic } from 'lucide-react';
import { RunProgress, locationOf } from './TerminalCard';
import { sessionChipLabel } from '../hooks/sessionChipLabel.mjs';
import { parseSystemNotice } from '../hooks/system-notice.mjs';
import TouchedFiles from './TouchedFiles.jsx';
import { ChangesCanvasContext } from './ChangesCanvasContext.jsx';
import { appendReviewComment } from '../hooks/changes-canvas.mjs';
import Markdown, { CopyButton } from './Markdown';
import { phantomRunIds, turnRunIds } from '../hooks/phantom-run-link.mjs';
import { delegatedRuns, delegationState } from '../hooks/delegated-runs.mjs';
import { livePollDelay } from '../hooks/poll-schedule.mjs';
import { runHealthView } from '../hooks/run-health-view.mjs';
import { runProgressView } from '../hooks/run-progress-view.mjs';
import { sessionGlance, terminalJourney } from '../hooks/terminal-journey.mjs';
import TerminalJourney, { SessionBand, SessionNow, SessionPeek, SessionTile } from './TerminalJourney';
import { plainMarkdown } from '../hooks/markdownTable.mjs';
import { compactionBlocked, terminalContinuationBlocked, terminalDestination, TERMINAL_SUMMARY_LIMIT, validTerminalSummary } from '../hooks/context-view.mjs';
import { AGENT_MODES, AgentChoices, PermissionRow, PermissionSwitch, ProjectPermissions } from './chat/ChatPermissions';
import { ContextMeter, ContextNudge, ModelEffortPicker } from './chat/ChatPickers';
import '../chat-v3-composer.css';
import '../chat-v3-rows.css';
import { PhantomRunCard, QuestionCard, SubagentCard, ToolGroup } from './chat/ChatTools';

export { rememberPolicy, useEnabledProviders, preferredCardMode, permissionLabel, PermissionSwitch, PermissionRow, ProjectPermissions, ProviderChoices, ModeSwitch } from './chat/ChatPermissions';
export { ModelPicker, ReasoningPicker, ContextMeter, ContextNudge } from './chat/ChatPickers';
export { PhantomRunCard, SubagentCard } from './chat/ChatTools';

// Branches Phantom creates per session are named after an id; show the project instead.
const AUTO_BRANCH = /^phantom\/terminal-/;

// Seconds since a turn started, ticking only while it runs.
export function useElapsed(since, active) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active, since]);
  return active && since ? Math.max(0, now - Date.parse(since)) : 0;
}

const isSubagent = part => part.type === 'tool' && Boolean(part.agent);

// Consecutive tool calls read as one activity block between paragraphs of prose.
// The AskUserQuestion call itself is drawn by its question card, not as a tool row.
function groupParts(parts) {
  const groups = [], asked = new Set(parts.filter(p => p.type === 'question' && p.toolUseId).map(p => p.toolUseId));
  for (const part of parts) {
    if (part.type === 'tool' && asked.has(part.id)) continue;
    if (isSubagent(part)) { groups.push({ type: 'subagent', part }); continue; }
    const ids = phantomRunIds(part);
    if (ids.length) { groups.push({ type: 'phantom', part, ids }); continue; }
    const last = groups.at(-1);
    if (part.type === 'tool' && last?.type === 'tools') last.items.push(part);
    else groups.push(part.type === 'tool' ? { type: 'tools', items: [part] } : part);
  }
  return groups;
}
const clock = iso => { const date = new Date(iso); return Number.isNaN(date.getTime()) ? '' : date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }); };

// `docked`: the host draws pending permissions and questions in its decision dock; the thread keeps an attention row.
export const Message = React.memo(function Message({ message, label, provider, model, onAnswer, onReply, api, workspaceId, onOpenPanel, onOpenAgent, docked = false, integration }) {
  if (message.role === 'user') {
    const source = message.parts.map(part => part.text).join('\n');
    // Aviso del host: fila discreta plegable; el resumen (con tono) sale de parseSystemNotice y el detalle es el texto completo.
    const notice = parseSystemNotice(source);
    if (notice) {
      const full = autoNotice(source)?.text ?? source.slice(source.indexOf(']') + 1).trim();
      return <details className="pc-message pc-auto-notice" data-tone={notice.tone}><summary><Bell size={14} aria-hidden="true" /><strong>Aviso de Phantom</strong><span>{notice.text}</span></summary><p>{full}</p></details>;
    }
    return <blockquote className="pc-message is-user"><Markdown source={source} /></blockquote>;
  }
  return <AgentMessage message={message} label={label} provider={provider} model={model} onAnswer={onAnswer} onReply={onReply} api={api} workspaceId={workspaceId} onOpenPanel={onOpenPanel} onOpenAgent={onOpenAgent} docked={docked} integration={integration} />;
});

const QUOTA_ICONS = { rerouted: Shuffle, waiting: Clock, resumed: Play };
// Notas de cuota: hechos del sistema en tinta, no errores.
export function QuotaNotes({ notes }) {
  return notes.map((note, index) => {
    const Icon = QUOTA_ICONS[note.kind] || Clock;
    return <p key={`${note.at}-${index}`} className="pc-note pc-quota-note"><Icon size={14} aria-hidden="true" /><span><strong>{note.title}</strong> {note.text}</span><time className="pc-num" dateTime={new Date(note.at).toISOString()}>{clock(note.at)}</time></p>;
  });
}

// The full command of a Phantom call, with the same well, mono face, own scroll and copy button as a tool's output.
function PhantomCommand({ part }) {
  const command = typeof part.input === 'string' ? part.input : part.input?.command || part.input?.cmd || part.detail;
  if (!command) return null;
  return <details className="pc-phantom-command">
    <summary><ChevronRight size={14} aria-hidden="true" />Comando</summary>
    <div className="pc-tool-output tv"><header className="tv-head"><span className="tv-label">Comando</span><CopyButton value={command} label="Copiar comando" /></header>
      <div className="tv-scroll"><pre className="tv-body">{command}</pre></div></div>
  </details>;
}

function AgentMessage({ message, label, provider, model, onAnswer, onReply, api, workspaceId, onOpenPanel, onOpenAgent, docked, integration }) {
  const streaming = message.status === 'streaming';
  // A decision waiting in the dock is not repeated in the thread: the dock is its only place.
  const groups = groupParts(message.parts.filter(part => !(part.status === 'pending' && (part.type === 'permission' || (docked && part.type === 'question')))));
  const runIds = turnRunIds(message.parts);
  const [, setRunViews] = useState({});
  const reportRun = useCallback((id, tone) => setRunViews(known => {
    if (known[id] === tone || (!tone && !(id in known))) return known;
    const { [id]: gone, ...rest } = known;
    return tone ? { ...rest, [id]: tone } : rest;
  }), []);
  return <article className={`pc-message is-agent is-${message.status}`} aria-label={`Respuesta de ${label || provider}`}>
    {groups.map((group, i) => group.type === 'tools'
      ? <ToolGroup key={i} items={group.items} />
      : group.type === 'phantom'
        ? <div key={group.part.id} className="pc-phantom-link"><ToolGroup items={[group.part]} /><PhantomCommand part={group.part} /></div>
      : group.type === 'subagent'
        ? <SubagentCard key={group.part.id} part={group.part} onOpenAgent={onOpenAgent} />
      : group.type === 'permission'
        ? <PermissionRow key={group.id} part={group} onAnswer={onAnswer} />
      : group.type === 'question'
        ? <QuestionCard key={group.id} part={group} onReply={onReply} />
      : group.type === 'thinking'
        ? <details key={i} className="pc-thinking"><summary><Brain size={14} aria-hidden="true" />Razonamiento<ChevronRight className="pc-tool-caret" size={14} aria-hidden="true" /></summary><p>{group.text}</p></details>
        : <Markdown key={i} source={group.text} streaming={streaming && i === groups.length - 1} />)}
    {runIds.length > 0 && <div className="pc-phantom-final" role="group" aria-label="Estado actual en Phantom">{runIds.map(id => <PhantomRunCard key={id} id={id} api={api} workspaceId={workspaceId} onOpenPanel={onOpenPanel} onTone={reportRun} integration={integration} />)}</div>}
    {message.status === 'stopped' && <p className="pc-note"><Square size={14} aria-hidden="true" /><span><strong>Respuesta detenida</strong> Lo que llegó antes de detenerla se conserva.</span></p>}
    {message.error && <div className="pc-tool is-error pc-turn-error" role="alert"><p className="pc-tool-row"><span className="pc-tool-mark" aria-hidden="true"><AlertCircle size={14} /></span><strong className="pc-tool-label">El turno falló</strong><span className="pc-turn-error-text">{message.error}</span></p></div>}
  </article>;
}

// Messages written while the agent works, sent one by one when it finishes.
// A stopped or failed reply pauses the line until the user resumes it.
export function QueuedMessages({ queue, running, connected = true, unqueue, resume, onEdit, notify }) {
  const [busy, setBusy] = useState(false);
  if (!queue?.length) return null;
  const act = async action => { setBusy(true); try { return await action(); } catch (e) { notify?.(e.message, 'error'); } finally { setBusy(false); } };
  const paused = !running, first = queue[0];
  // One 32 px line over the composer: the count, the next message and its actions; the rest move up as it leaves.
  return <section className={`pc-queue ${paused ? 'is-paused' : ''}`} aria-label="Mensajes en espera">
    <b>{paused ? 'En pausa' : 'En espera'} · {queue.length}</b>
    <p title={first.text}>{first.text}</p>
    {paused && <button type="button" className="pc-queue-resume" disabled={busy || !connected} onClick={() => act(() => resume())}><ArrowUp size={14} aria-hidden="true" />Reanudar</button>}
    <button type="button" className="pc-icon" disabled={busy || !connected} title="Editar" aria-label="Sacar de la cola para editar" onClick={() => act(async () => { const { text } = await unqueue(first.id); onEdit?.(text); })}><Pencil size={14} /></button>
    <button type="button" className="pc-icon" disabled={busy || !connected} title="Quitar" aria-label="Quitar de la cola" onClick={() => act(() => unqueue(first.id))}><X size={14} /></button>
  </section>;
}
// Pulls a queued message back into the composer without losing what was typed.
export const withEdited = text => value => value.trim() ? `${text}\n\n${value}` : text;

// The card's border speaks the same states as a terminal's: working breathes,
// a pending permission or question calls, and a reply that finished or failed
// holds until the user looks at the card. "Looked at" is remembered per card,
// so a reply that lands while Phantom is closed still waits on the next open.
const SEEN_KEY = nodeId => `phantom.chatSeen.${nodeId}`;
const readSeen = nodeId => { try { return localStorage.getItem(SEEN_KEY(nodeId)); } catch { return null; } };
const writeSeen = (nodeId, id) => { try { localStorage.setItem(SEEN_KEY(nodeId), id); } catch { /* Memory only. */ } };
function useChatPulse({ nodeId, chat, running, waitingOn, last, seen }) {
  const [seenId, setSeenId] = useState(() => readSeen(nodeId));
  const settled = !running && last?.role === 'assistant' && (last.status === 'done' || last.status === 'error') ? last.id : null;
  useEffect(() => {
    if (!chat) return;
    // A card met for the first time starts quiet; only replies after that light it.
    if (seenId === null) { const id = settled || ''; writeSeen(nodeId, id); setSeenId(id); return; }
    if (seen && settled && settled !== seenId) { writeSeen(nodeId, settled); setSeenId(settled); }
  }, [chat, settled, seenId, seen, nodeId]);
  if (!chat) return '';
  if (waitingOn) return 'pulse-attention';
  if (running) return 'pulse-working';
  if (settled && settled !== seenId && seenId !== null) return last.status === 'error' ? 'pulse-error' : 'pulse-turn';
  return '';
}

export const configurePermission = (api, workspace, node, notify) => next => api('chat.configure', { workspaceId: workspace.id, nodeId: node.id, permissionMode: next }).catch(e => notify?.(e.message, 'error'));

export function SessionContext({ node, workspace, api, notify, provider, label, model, permissionMode, descriptions, running, ready = true }) {
  const { cwd, branch } = locationOf(node, workspace);
  return <section className="pc-session-section pc-session-context" aria-label="Contexto de la sesión">
    <h3>Contexto</h3>
    <div className="pc-context-rows">
      <details className="pc-folder"><summary className="pc-session-row"><span className="pc-session-badge is-folder"><Folder size={18} aria-hidden="true" /></span><span className="pc-session-label">Carpeta</span><span className="pc-session-value pc-mono" title={cwd}>{cwd}</span><ChevronRight size={16} aria-hidden="true" /></summary><p>{cwd}{branch && <><br />{AUTO_BRANCH.test(branch) ? 'Copia propia de esta sesión' : `Rama: ${branch}`}</>}</p></details>
      <ProjectPermissions key={workspace.id} workspace={workspace} api={api} mode={permissionMode} provider={provider} disabled={!ready} />
    </div>
  </section>;
}

export function ContinuationForms({ terminal, capability, codex }) {
  if (terminal) {
    const { source, summary, error, phase, blocked, prepare, confirm, edit, cancel, focusDraft, drafting, origin, note } = terminal;
    const busy = !!phase;
    return <section className="pc-continuation pc-terminal-continuation" aria-label="Revisar continuidad en terminal" aria-busy={busy}>
      {phase && <p role="status">{phase === 'prepare' ? 'Preparando el borrador…' : 'Abriendo la terminal…'}</p>}
      {drafting && !phase && <p role="status">Redactando el resumen con un modelo económico…</p>}
      {note && <p className="pc-note" role="status">{note}</p>}
      {error && <p className="pc-note is-error" role="alert">{error}</p>}
      {source && <>
        <label>Resumen para la terminal nueva<textarea ref={focusDraft} rows={4} value={summary} disabled={busy} onChange={event => edit(event.target.value)} maxLength={TERMINAL_SUMMARY_LIMIT} /></label>
        {origin && <p>{origin}</p>}
        <p>Se usará la misma carpeta{source.branch ? <> y rama (<b>{source.branch}</b>)</> : null}. El historial de origen seguirá disponible en solo lectura.</p>
        <p title={source.cwd}>{source.cwd}</p>
      </>}
      {blocked && !busy && <p role="status">{blocked}</p>}
      <div className="pc-continuation-actions">
        {source ? <button type="button" className="button primary" disabled={busy || !!blocked || !validTerminalSummary(summary)} onClick={confirm}>Confirmar y abrir terminal</button>
          : !busy && <button type="button" className="button" disabled={!!blocked} onClick={prepare}>Reintentar preparación</button>}
        <button type="button" className="button" disabled={busy} onClick={cancel}>Cancelar</button>
      </div>
    </section>;
  }
  if (capability?.kind !== 'continuation') return null;
  const { summary, busy, blocked, edit, proceed, cancel } = codex;
  return <section className="pc-continuation" aria-label="Continuar Codex con resumen">
    <p>{capability.reason}</p>
    <label>Resumen para la sesión nueva (revísalo antes de enviar)<textarea value={summary} disabled={busy} onChange={event => edit(event.target.value)} maxLength={32768} /></label>
    <p>Se enviará este resumen a una sesión nueva con los mismos permisos y modelo. El historial anterior seguirá visible.</p>
    <button type="button" disabled={!!blocked || busy || !summary.trim()} onClick={proceed}>Crear sesión nueva y enviar resumen</button>
    <button type="button" disabled={busy} onClick={cancel}>Cancelar</button>
  </section>;
}

// Pide el resumen al modelo en segundo plano; solo sustituye el borrador si sigue siendo el mismo y no se editó.
async function requestModelSummary({ identity, source, draft, getReview, setReview, summarizeTerminal }) {
  const settle = (replacement, note) => {
    const latest = getReview();
    if (latest?.identity !== identity || latest.source !== source || latest.phase) return;
    const edited = latest.summary !== draft;
    setReview({ ...latest, drafting: false, ...(replacement && !edited ? replacement : {}), note: replacement && edited ? 'El resumen del modelo no se aplicó porque editaste el borrador.' : note });
  };
  try {
    const value = await summarizeTerminal();
    if (!validTerminalSummary(value?.summary)) throw new Error('El host no devolvió un resumen válido.');
    settle({ summary: value.summary, origin: `Redactado por ${typeof value.model === 'string' && value.model ? value.model : 'haiku'}; revísalo antes de confirmar` }, '');
  } catch (error) { settle(null, `No se pudo redactar con el modelo (${error?.message || 'error desconocido'}); se conserva el borrador por extractos.`); }
}

export function terminalReviewActions({ current, identity, workspaceId, nodeId, blocked, pending, setReview, prepareTerminal, summarizeTerminal, getReview, continueTerminal, closeCodex }) {
  const prepare = async () => {
    if (!prepareTerminal || blocked || pending.current || current?.source) return;
    pending.current = true;
    closeCodex();
    setReview({ identity, phase: 'prepare' });
    try {
      const value = await prepareTerminal();
      if (value?.blocked) throw new Error(value.blocked);
      if (!value?.source || value.source.workspaceId !== workspaceId || value.source.nodeId !== nodeId || typeof value.summary !== 'string' || value.summary.length > TERMINAL_SUMMARY_LIMIT) throw new Error('El host no devolvió un borrador válido.');
      const drafting = !!(summarizeTerminal && getReview);
      setReview({ identity, source: value.source, summary: value.summary, origin: 'Borrador por extractos', drafting });
      if (drafting) requestModelSummary({ identity, source: value.source, draft: value.summary, getReview, setReview, summarizeTerminal });
    } catch (error) { setReview({ identity, error: error?.message || 'No se pudo preparar la continuidad.' }); }
    finally { pending.current = false; }
  };
  const confirm = async () => {
    if (blocked || pending.current || !current?.source || !validTerminalSummary(current.summary)) return;
    pending.current = true;
    setReview({ ...current, phase: 'continue', error: '', drafting: false });
    try { await continueTerminal(current.summary); setReview(null); }
    catch (error) { setReview({ ...current, drafting: false, error: error?.message || 'No se pudo abrir la terminal.' }); }
    finally { pending.current = false; }
  };
  return { prepare, confirm, edit: summary => setReview({ ...current, summary }), cancel: () => setReview(null) };
}

export function useCompaction({ chat, connected, capabilities, compact, continueSession, prepareTerminal, summarizeTerminal, continueTerminal, workspace, nodeId, onOpenPanel, composerBusy }) {
  const [busy, setBusy] = useState(false), [capability, setCapability] = useState(null), [summary, setSummary] = useState('');
  const pending = useRef(false);
  const [review, setReviewState] = useState(null), reviewRef = useRef(null);
  const setReview = useCallback(value => { reviewRef.current = value; setReviewState(value); }, []);
  const getReview = useCallback(() => reviewRef.current, []);
  const identity = JSON.stringify([workspace?.id, nodeId, chat?.provider, chat?.sessionId]);
  const destination = terminalDestination(chat);
  const current = !destination && review?.identity === identity ? review : null;
  const terminalBlocked = terminalContinuationBlocked(chat, connected, composerBusy || busy);
  const locked = !!destination || !!current?.source || !!current?.phase;
  useEffect(() => { setCapability(null); setSummary(''); }, [chat?.provider, chat?.sessionId]);
  const focusDraft = useCallback(input => input?.focus({ preventScroll: true }), []);
  const actions = terminalReviewActions({ current, identity, workspaceId: workspace?.id, nodeId, blocked: terminalBlocked, pending, setReview, prepareTerminal, summarizeTerminal, getReview, continueTerminal, closeCodex: () => setCapability(null) });
  const blocked = compactionBlocked(chat, connected), latest = chat?.compactions?.at(-1), continuation = chat?.continuations?.at(-1);
  const act = async () => {
    if (blocked || locked || pending.current) return;
    pending.current = true; setBusy(true);
    try {
      const value = await capabilities(); setCapability(value);
      if (value.kind === 'native') await compact();
    } catch { /* The hook shows the host error. */ }
    finally { pending.current = false; setBusy(false); }
  };
  const proceed = async () => {
    if (blocked || locked || pending.current || !summary.trim()) return;
    pending.current = true; setBusy(true);
    try { await continueSession(summary); setCapability(null); setSummary(''); }
    catch { /* Keep the reviewed summary for retry. */ }
    finally { pending.current = false; setBusy(false); }
  };
  const status = [
    chat?.operation && `${chat.operation === 'compact' ? 'Compactando con la API nativa…' : 'Comprobando capacidades instaladas…'} Puedes detener la operación.`,
    latest && (latest.status === 'done' ? Number.isFinite(latest.preTokens) && Number.isFinite(latest.postTokens) ? `Compactación nativa verificada: el CLI informó de ${formatTokens(latest.preTokens)} a ${formatTokens(latest.postTokens)} tokens. La medición se actualizará con la próxima petición.` : 'Compactación nativa verificada. La medición se actualizará con la próxima petición; no se calcula ahorro.' : latest.status === 'running' ? 'Compactación en curso.' : `Compactación sin verificar (${latest.status}): ${latest.error || ''}`),
    continuation && (continuation.status === 'done' ? 'Sesión nueva de Codex confirmada; resumen e historial preservados.' : `Continuidad de Codex: ${continuation.status}${continuation.error ? ` · ${continuation.error}` : ''}`),
  ].filter(Boolean).join(' · ');
  const target = workspace?.nodes?.find(node => node.id === destination?.nodeId && node.type === 'terminal');
  const terminalAction = prepareTerminal && !destination && {
    onPrepare: actions.prepare,
    blocked: current?.phase ? (current.phase === 'prepare' ? 'Preparando el borrador…' : 'Abriendo la terminal…') : current?.source ? 'Hay un borrador pendiente de revisión.' : terminalBlocked,
  };
  return {
    locked,
    readOnly: !!destination,
    terminalAction,
    meter: { running: !!chat?.running || !!chat?.operation || busy, blocked: blocked || (locked ? 'Revisa o cancela el borrador primero.' : ''), onCompact: act, terminalAction },
    status: status && <p className="pc-status-line" role="status">{status}</p>,
    // Historial de solo lectura: banda de una línea bajo la cabecera (solo ChatCard continúa en una terminal).
    band: destination && <SessionBand tone="info" lead="Continuación abierta" text={`en «${target?.title || destination.nodeId}». Este historial queda en solo lectura.${target && onOpenPanel ? '' : ' Busca la terminal en la lista de paneles del proyecto.'}`}>
      {target && onOpenPanel && <button type="button" className="tj-band-action" onClick={() => onOpenPanel('terminal', { focusNodeId: target.id })}>Ir a la terminal</button>}
    </SessionBand>,
    form: <ContinuationForms capability={capability} terminal={current && { ...current, ...actions, blocked: terminalBlocked, focusDraft }}
      codex={{ summary, busy, blocked, edit: setSummary, proceed, cancel: () => setCapability(null) }} />,
  };
}

// «Contexto de la sesión» as a chip in the island; its settings open above it.
export function SessionChip({ cwd, branch, workspaceName, children }) {
  const root = useRef(null), pop = useRef(null), [open, setOpen] = useState(false), [place, setPlace] = useState(null);
  useEffect(() => {
    if (!open) return;
    const outside = e => { if (!root.current?.contains(e.target) && !pop.current?.contains(e.target)) { root.current.open = false; setOpen(false); } };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('wheel', outside, { capture: true, passive: true });
    return () => { document.removeEventListener('pointerdown', outside, true); document.removeEventListener('wheel', outside, true); };
  }, [open]);
  // The popover lives on <body> (fixed): the card and canvas node clip and scale their children.
  useLayoutEffect(() => {
    if (!open) { setPlace(null); return; }
    const measure = () => {
      const rect = root.current?.querySelector('summary')?.getBoundingClientRect();
      if (!rect) return;
      const margin = 12, width = Math.min(440, window.innerWidth - margin * 2);
      const left = Math.max(margin, Math.min(rect.left, window.innerWidth - width - margin));
      const above = rect.top - 8 - margin, below = window.innerHeight - rect.bottom - 8 - margin;
      const up = above >= Math.min(420, below);
      const next = { left, width, maxHeight: Math.max(120, up ? above : below), ...(up ? { bottom: window.innerHeight - rect.top + 8 } : { top: rect.bottom + 8 }) };
      setPlace(prev => prev && Object.keys(next).length === Object.keys(prev).length && Object.keys(next).every(k => prev[k] === next[k]) ? prev : next);
    };
    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => { window.removeEventListener('resize', measure); window.removeEventListener('scroll', measure, true); };
  }, [open]);
  const { own } = sessionChipLabel({ cwd, branch, workspaceName });
  return <details ref={root} className="pc-session-settings" onToggle={e => setOpen(e.currentTarget.open)}
    onKeyDown={e => { if (e.key === 'Escape' && root.current.open) { e.preventDefault(); e.stopPropagation(); root.current.open = false; root.current.querySelector('summary')?.focus({ preventScroll: true }); } }}>
    <summary className="pc-session-chip" aria-label={`Contexto de la sesión: ${cwd || 'carpeta desconocida'}${own ? ' · copia propia de esta sesión' : ''}`} title={own ? `${cwd} · copia propia de esta sesión` : cwd || undefined}><Settings2 size={16} aria-hidden="true" /></summary>
    {open && place && createPortal(<div ref={pop} className="pc pc-session-pop" style={place} onPointerDown={e => e.stopPropagation()} onWheel={e => e.stopPropagation()} onDoubleClick={e => e.stopPropagation()}>{children}</div>, document.body)}
  </details>;
}

// One row of 28 px controls under the field: selectors and meter on the left; files, new conversation, voice and send on the right.
export function ComposerControls({ selectors, leading, meter, voice, children }) {
  const discard = event => { event.currentTarget.closest('.pc-composer')?.querySelector('textarea')?.focus({ preventScroll: true }); voice.cancel(); };
  return <>
    {voice.status !== 'idle' && voice.notice && <p className="voice-notice">{voice.notice}</p>}
    <div className="pc-controls">
      {selectors && <div className="pc-selectors" role="group" aria-label="Configuración de la conversación">{selectors}</div>}
      {meter}
      <div className="pc-composer-send">
        {leading}
        {voice.status !== 'idle' && <button type="button" className="pc-icon voice-discard" aria-label="Descartar dictado" title="Descartar dictado · Esc" onClick={discard}><X size={16} /></button>}
        {children}
      </div>
    </div>
  </>;
}

export default function ChatCard({ node, workspace, api, notify, overview = false, lod = 'full', focused = false, connected = true, seen = false, onPulse, onOpen, onOpenPanel, onOpenAgent: openAgentProp }) {
  // The canvas does not pass props down to this card: the app offers the dock opener by context and the card adds
  // its own identity (project, card) to the agent the user clicked. An explicit prop (the dock chat) wins.
  const openAgentContext = useContext(AgentOpenContext), workspaceId = workspace.id, nodeId = node.id;
  const onOpenAgent = useCallback(id => { if (openAgentProp) openAgentProp(id); else openAgentContext?.({ workspaceId, nodeId, id }); }, [openAgentProp, openAgentContext, workspaceId, nodeId]);
  const hasOpenAgent = Boolean(openAgentProp || openAgentContext);
  const provider = node.data.chat.provider, label = AGENT_MODES.find(mode => mode.id === provider)?.label || provider;
  const { chat, error, send, stop, clear, answer, reply, unqueue, resume, capabilities, compact, continueSession, prepareTerminal, summarizeTerminal, continueTerminal } = useChat({ workspaceId: workspace.id, nodeId: node.id, provider, api, connected });
  const [reveal, setReveal] = useState(0);
  const [draft, setDraft] = useVoiceDraft(`${workspace.id}:${node.id}`);
  const [sending, setSending] = useState(false);
  const [armed, setArmed] = useState(false);
  const armedRef = useRef(false), draftRef = useRef(draft), submitRef = useRef(null);
  draftRef.current = draft;
  const arm = value => { armedRef.current = value; setArmed(value); };
  const thread = useRef(null), input = useRef(null), pinned = useRef(true);
  const changesCanvas = useContext(ChangesCanvasContext);
  const recorderVoice = useVoiceRecorder({ api, workspaceId: workspace.id, scopeId: `${node.id}:${provider}`, enabled: connected,
    onText: text => {
      const merged = mergeDictation(draftRef.current, text), pendingSend = armedRef.current;
      arm(false); draftRef.current = merged; setDraft(merged);
      if (pendingSend) submitRef.current(merged, true);
    } });
  const voice = { ...recorderVoice, cancel: () => { arm(false); recorderVoice.cancel(); } };
  const listening = voice.status === 'recording';
  const dictating = listening || voice.status === 'transcribing';
  const commentOnChanges = comment => {
    const next = appendReviewComment(draftRef.current, comment);
    if (next === draftRef.current || !connected || voice.status !== 'idle') return;
    arm(false);
    draftRef.current = next;
    setDraft(next);
    changesCanvas?.close(node.id);
    requestAnimationFrame(() => input.current?.focus({ preventScroll: true }));
  };
  useLayoutEffect(() => { if (voice.status === 'idle' || !connected) arm(false); }, [voice.status, connected]);
  useLayoutEffect(() => { arm(false); }, [workspace.id, node.id, provider]);
  const running = !!chat?.running, messages = chat?.messages || [], meta = chat?.meta || {};
  // Mirrors the host: inside its own worktree the card works on its own by default.
  const chosen = node.data.chat.permissionMode ?? (typeof node.data.chat.autoApprove === 'boolean' ? (node.data.chat.autoApprove ? 'auto' : 'ask') : null);
  const permissionMode = chosen ?? (provider === 'claude' && node.data.worktree ? 'auto' : 'ask');
  const waitingOn = messages.flatMap(message => message.parts || []).find(part => (part.type === 'permission' || part.type === 'question') && part.status === 'pending');
  const waiting = waitingOn ? (waitingOn.type === 'question' ? 'Espera tu respuesta' : 'Espera tu permiso') : '';
  // Permissions and questions waiting on the user: one decision block in the dock, «1 de N» when there are more.
  const pendingAsks = messages.flatMap(message => (message.parts || []).filter(part => (part.type === 'permission' || part.type === 'question') && part.status === 'pending'));
  const decision = pendingAsks[0], counter = { index: 1, total: pendingAsks.length };
  // Announce transitions only, never the state found on mount.
  const [announcement, setAnnouncement] = useState('');
  const turnPhase = waiting ? 'waiting' : running ? 'running' : 'idle', seenPhase = useRef(null);
  // Encargos Phantom lanzados desde este chat: consulta al terminar un turno y cada 3 s mientras haya vivos.
  const [controllers, setControllers] = useState([]);
  const [runHealth, setRunHealth] = useState([]);
  const runs = delegatedRuns(node.id, controllers);
  const delegation = delegationState(turnPhase, runs);
  const phase = delegation.phase, liveRuns = runs.live.length;
  const refreshRuns = useRef(null);
  refreshRuns.current = async () => {
    try {
      const response = await api('phantom.controllers', { workspaceId: workspace.id });
      if (!Array.isArray(response?.items)) return;
      setControllers(response.items);
      const live = delegatedRuns(node.id, response.items).live;
      const health = await Promise.all(live.map(item => api('phantom.events', { workspaceId: workspace.id, id: item.taskId, view: 'health' }).catch(() => null)));
      setRunHealth(health.filter(Boolean));
    } catch { /* Se reintenta en el siguiente ciclo. */ }
  };
  useEffect(() => { if (connected && turnPhase === 'idle' && typeof api === 'function') refreshRuns.current(); }, [connected, turnPhase, workspace.id]);
  useEffect(() => {
    if (!connected || !liveRuns || typeof api !== 'function') return;
    let timer;
    const tick = () => {
      clearTimeout(timer); timer = undefined;
      const delay = livePollDelay({ hidden: document.hidden, base: 5000 });
      if (delay !== null) timer = setTimeout(async () => { await refreshRuns.current(); tick(); }, delay);
    };
    const onVisibility = () => { if (!document.hidden) { refreshRuns.current(); } tick(); };
    document.addEventListener('visibilitychange', onVisibility);
    tick();
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', onVisibility); };
  }, [connected, liveRuns, workspace.id]);
  const [ackedRun, setAckedRun] = useState(null);
  const finishedRun = delegation.outcome === 'attention' ? runs.latest : null;
  useEffect(() => { if (seen && finishedRun) setAckedRun(finishedRun.id); }, [seen, finishedRun?.id]);
  const delegating = phase === 'delegating', healthView = runHealthView(runHealth);
  const progress = runProgressView(node.data?.agent?.run, Date.now());
  const delegatingLabel = progress ? `${progress.label}${progress.activity ? ` · ${progress.activity}` : ''}` : healthView.line;
  // Recorrido del run o plan con los datos que ya llegan. Solo se pinta si hay fases o bloqueo: permisos, preguntas,
  // «Trabajando» y delegaciones ya tienen su sitio en el hilo y el dock.
  const lastReply = messages.findLast(message => message.role !== 'user');
  const signals = useSessionSignals({ workspaceId: workspace.id, nodeId: node.id, taskIds: [node.data?.agent?.run?.taskId, ...(lastReply ? turnRunIds(lastReply.parts) : [])] });
  const quotaView = signals.quota ? { ...signals.quota, notBefore: signals.quota.notBefore ? clock(signals.quota.notBefore) : '' } : undefined;
  const journey = terminalJourney({ node, connected, messages, running, quota: quotaView, integration: signals.integration });
  const showJourney = journey.phases.length > 0, showRun = !!node.data?.agent?.run;
  // Una decisión humana (permiso, pregunta, bloqueo humano o declarado) nunca queda en reposo ni se apaga por «visto».
  // Recuperación automática, espera de dependencia y causa desconocida no se marcan como decisión humana.
  const needsYou = Boolean(waitingOn) || journey.needsAttention || journey.blocker?.kind === 'human';
  useEffect(() => {
    if (!chat) return;
    const before = seenPhase.current; seenPhase.current = phase;
    if (before === null || before === phase) return;
    setAnnouncement(phase === 'running' ? `${label} está respondiendo` : phase === 'waiting' ? `${label} ${waiting.toLowerCase()}` : phase === 'delegating' ? `${label} ${delegatingLabel.toLowerCase()}` : `${label} terminó de responder`);
  }, [phase, chat, label]);
  const last = messages.at(-1);
  // Docks over the composer: «Bloqueada» when Phantom blocked the work on something a person decides, «Lista» when a turn
  // ended and the session's own copy has changes to review.
  const blocked = !decision && journey.blocker && ['human', 'decision', 'unknown'].includes(journey.blocker.kind) ? journey.blocker : null;
  const tree = node.data?.worktree?.path, branch = node.data?.worktree?.branch;
  const finished = !blocked && !decision && !running && !delegating && last?.role === 'assistant' && last.status === 'done';
  const [changed, setChanged] = useState(null);
  useEffect(() => {
    setChanged(null);
    if (!finished || !connected || !tree || typeof api !== 'function') return;
    let live = true;
    Promise.resolve().then(() => api('repo.changes', { workspaceId: workspace.id, tree })).then(value => {
      if (!live || !Array.isArray(value?.files)) return;
      const files = value.files, sum = (key) => files.reduce((total, file) => total + (Number.isFinite(file?.[key]) ? file[key] : 0), 0);
      setChanged({ count: files.length, added: sum('added'), removed: sum('removed') });
    }, () => {});
    return () => { live = false; };
  }, [finished, connected, tree, workspace.id, last?.id]);
  const phantomId = node.data?.agent?.run?.taskId || node.data?.agent?.cardId;
  const openPhantom = target => onOpenPanel?.('phantom-cards', { pluginId: 'phantom', panelId: 'cards', cardId: phantomId, ...target }, node.data?.agent?.cardTitle || node.title);
  const basePulse = useChatPulse({ nodeId: node.id, chat, running: running || delegating, waitingOn: needsYou, last, seen });
  const failing = journey.tone === 'error';
  const pulse = !chat || needsYou || running || delegating ? basePulse : finishedRun && ackedRun !== finishedRun.id ? 'pulse-attention' : failing && !basePulse ? 'pulse-error' : basePulse;
  const panelState = needsYou ? 'attention' : running || delegating ? 'working' : error || failing || last?.status === 'error' || finishedRun ? 'error' : last?.role === 'assistant' && last.status === 'done' || delegation.outcome === 'turn' ? 'finished' : 'rest';
  const summary = { tone: journey.tone, label: journey.state.label, detail: journey.detail, now: journey.activity?.label || '', nowDetail: journey.activity?.detail || '', age: journey.activity?.age || '' };
  const summaryKey = JSON.stringify(summary);
  useEffect(() => { onPulse?.(node.id, pulse, panelState, JSON.parse(summaryKey)); }, [onPulse, node.id, pulse, panelState, summaryKey]);
  useEffect(() => () => onPulse?.(node.id, ''), [onPulse, node.id]);
  // Follow the reply while the reader is at the end; never yank them back up.
  useLayoutEffect(() => { const el = thread.current; if (el && pinned.current) el.scrollTop = el.scrollHeight; }, [messages, overview, lod, focused, pendingAsks.length]);
  useEffect(() => { pinned.current = true; }, [provider]);
  useEffect(() => { if (focused) input.current?.focus({ preventScroll: true }); }, [focused, provider]);
  const preview = dictationPreview(voice, draft);
  // Medio cambia el hilo y el compositor por «Ahora»; lejos y muy lejos son una ficha.
  const mid = !overview && lod === 'mid';
  useComposerSize(input, preview, !overview && !mid);
  const compaction = useCompaction({ chat, connected, capabilities, compact, continueSession, prepareTerminal: node.data.role === 'orchestrator' ? undefined : prepareTerminal, summarizeTerminal, continueTerminal, workspace, nodeId: node.id, onOpenPanel, composerBusy: sending || voice.status !== 'idle' });
  const submit = async (value = draftRef.current, fromVoice = false) => {
    if (sending || !connected || compaction.locked) return;
    if (!fromVoice) {
      const action = sendAction({ status: voice.status, draft: value, armed: armedRef.current });
      if (action === 'none') return;
      if (action === 'stop-and-send' || action === 'await-voice') { arm(true); if (action === 'stop-and-send') voice.stop(); return; }
      if (voice.status !== 'idle') voice.cancel();
    }
    const text = value.trim();
    if (!text) return;
    setSending(true); pinned.current = true;
    try { await send(text); setDraft(''); } catch { /* Shown inline by the hook. */ }
    finally { setSending(false); }
  };
  submitRef.current = submit;
  const model = meta.model;
  const preparing = !chat && node.data?.launchState === 'creating';
  const startNew = () => clear().catch(() => {});
  const context =<SessionContext node={node} workspace={workspace} api={api} notify={notify} provider={provider} label={label} model={model} permissionMode={permissionMode} running={running} ready={!!chat} />;
  const glance = sessionGlance(journey);
  const lastText = lastReply?.parts?.findLast?.(part => part.type === 'text')?.text;
  const said = lastText ? plainMarkdown(lastText).slice(-280) : '';
  // La acción principal de la petición, a tamaño real en la ficha y en la vista rápida.
  const askActions = primaryOnly => decision?.type === 'permission'
    ? <><button type="button" className="pt-card-action is-primary" onClick={() => Promise.resolve(answer(decision.id, 'allow')).catch(() => {})}>Sí, esta vez</button>{!primaryOnly && <button type="button" className="pt-card-action" onClick={() => Promise.resolve(answer(decision.id, 'deny')).catch(() => {})}>No</button>}</>
    : decision ? <button type="button" className="pt-card-action is-primary" onClick={() => onOpen?.()}>Responder</button> : null;
  if (overview) {
    const what = journey.activity ? [journey.activity.label, journey.activity.detail].filter(Boolean).join(' · ') : journey.detail || said;
    return <div className="pt-card pc is-overview" data-lod={lod === 'dot' ? 'dot' : 'far'} data-agent={needsYou ? 'approval' : running ? 'working' : 'idle'}>
      {!waiting && dictating && <span className="pt-state is-turn"><i aria-hidden="true" />{listening ? 'Grabando' : 'Transcribiendo'}</span>}
      <SessionTile level={lod === 'dot' ? 'dot' : 'far'} view={journey} glance={glance} what={what} action={askActions(true)} />
      <SessionPeek title={node.title} view={journey} glance={glance} actions={askActions(false)} />
    </div>;
  }
  if (mid) return <div className="pt-card pc is-mid" data-provider={provider} data-agent={needsYou ? 'approval' : running ? 'working' : 'idle'}>
    {!connected && <SessionBand tone="offline" lead="Sin conexión con el host." text="Lo visible se conserva hasta recuperar la conexión." />}
    {quotaView?.state === 'waiting' && <SessionBand tone="info" lead="Espera cuota." text={quotaView.notBefore ? `Se reanuda sola a las ${quotaView.notBefore}.` : 'Se reanuda sola.'} />}
    {(showJourney || showRun) && <div className="pt-journey" data-tone={journey.tone}>
      {showJourney && <TerminalJourney view={journey} hideStatus />}
      {showRun && <RunProgress run={node.data.agent.run} workspaceId={workspace.id} api={api} notify={notify} />}
    </div>}
    <SessionNow glance={glance} last={said} files={<TouchedFiles node={node} workspace={workspace} api={api} enabled={connected} />}
      need={decision && <div className="pc-dock">{decision.type === 'question'
        ? <QuestionCard key={decision.id} part={decision} onReply={reply} counter={counter} />
        : <PermissionRow key={decision.id} part={decision} onAnswer={answer} counter={counter} />}</div>} />
  </div>;
  return <div className={`pt-card pc ${focused ? 'is-focused' : ''}`} data-provider={provider} data-agent={needsYou ? 'approval' : running ? 'working' : 'idle'}>
    <span className="pc-live" role="status" aria-live="polite" aria-atomic="true">{announcement}</span>
    {!connected && <SessionBand tone="offline" lead="Sin conexión con el host." text="Lo visible se conserva hasta recuperar la conexión." />}
    {quotaView?.state === 'waiting' && <SessionBand tone="info" lead="Espera cuota." text={quotaView.notBefore ? `Se reanuda sola a las ${quotaView.notBefore}.` : 'Se reanuda sola.'} />}
    {compaction.band}
    {(showJourney || showRun) && <div className="pt-journey" data-tone={journey.tone}>
      {showJourney && <TerminalJourney view={journey} hideStatus />}
      {showRun && <RunProgress run={node.data.agent.run} workspaceId={workspace.id} api={api} notify={notify} />}
    </div>}
    <div ref={thread} className="pc-thread" role="log" aria-label={`Conversación con ${label}`} aria-live="off" onScroll={e => { const el = e.currentTarget; pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48; }}>
      <div className="pc-column">
        {preparing && <><div className="pc-skeleton" aria-hidden="true"><i /><i /><i /></div><p className="pc-loading" role="status">Preparando una copia del proyecto para esta sesión…</p></>}
        {!preparing && !messages.length && connected && !chat && <><div className="pc-skeleton" aria-hidden="true"><i /><i /><i /></div><p className="pc-loading" role="status">Cargando la conversación…</p></>}
        {!messages.length && connected && chat && <div className="pc-session-new">
          <p className="pc-session-lead">Escribe qué quieres hacer en {workspace.name}</p>
          <AgentChoices node={node} workspace={workspace} api={api} notify={notify} disabled={running} />
        </div>}
        {messages.map(message => <Message key={message.id} message={message} label={label} provider={provider} model={model} onAnswer={answer} onReply={reply} api={api} workspaceId={workspace.id} onOpenPanel={onOpenPanel} onOpenAgent={hasOpenAgent ? onOpenAgent : undefined} docked integration={signals.integration} />)}
        <QuotaNotes notes={signals.quotaNotes} />
        {delegating && !running && !waiting && (!progress || healthView.warning) && <p className="pc-working pc-run-health" data-level={healthView.level}>{!progress && <span className="pc-run-health-line">{delegatingLabel}</span>}{healthView.warning && <span className="pc-run-health-warning" role="status">{healthView.warning}</span>}</p>}
      </div>
    </div>
    {error && <p className="pc-error" role="alert"><AlertCircle size={14} aria-hidden="true" /><span>{error}</span></p>}
    {decision && <div className="pc-dock">{decision.type === 'question'
      ? <QuestionCard key={decision.id} part={decision} onReply={reply} counter={counter} />
      : <PermissionRow key={decision.id} part={decision} onAnswer={answer} counter={counter} />}</div>}
    {blocked && <div className="pc-dock"><section className="pc-decision pc-state-dock is-blocked" aria-label="Sesión bloqueada">
      <p className="pc-decision-question">Phantom la bloqueó: {blocked.title}</p>
      {(blocked.summary || blocked.commands?.[0]) && <pre className="pc-decision-object" title={blocked.summary || blocked.commands[0]}>{blocked.summary || blocked.commands[0]}</pre>}
      {phantomId && onOpenPanel && <div className="pc-decision-actions"><button type="button" className="is-primary" onClick={() => openPhantom({ resolve: true })}>Resolver bloqueo</button><button type="button" onClick={() => openPhantom({})}>Abrir en Phantom</button></div>}
    </section></div>}
    {finished && changed?.count > 0 && <div className="pc-dock"><section className="pc-decision pc-state-dock is-ready" aria-label="Sesión lista">
      <p className="pc-decision-question">Terminó: {changed.count} {changed.count === 1 ? 'archivo' : 'archivos'}, <span className="pc-num">+{changed.added} −{changed.removed}</span></p>
      <div className="pc-decision-actions">{changesCanvas && <button type="button" className="is-primary" onClick={() => changesCanvas.open(node.id)}>Revisar cambios</button>}{branch && onOpenPanel && <button type="button" onClick={() => onOpenPanel('branches', { branch })}>Incorporar</button>}</div>
    </section></div>}
    {(chat || !connected) && !preparing && <form className="pc-composer" data-dictating={voice.status !== 'idle' || undefined} onSubmit={e => { e.preventDefault(); submit(); }} onKeyDown={e => { if (e.key === 'Escape' && voice.status !== 'idle') { e.preventDefault(); e.stopPropagation(); voice.cancel(); } }}>
      {!compaction.readOnly && <ContextNudge key={`${node.id}.${chat?.messages?.[0]?.id || 'empty'}`} nodeId={node.id} firstMessageId={chat?.messages?.[0]?.id || 'empty'} meta={meta} terminalAction={compaction.terminalAction} onReveal={() => setReveal(n => n + 1)} />}
      <QueuedMessages queue={chat?.queue} running={running} connected={connected && !compaction.locked} unqueue={unqueue} resume={resume} notify={notify} onEdit={text => { setDraft(withEdited(text)); input.current?.focus({ preventScroll: true }); }} />
      {compaction.status}
      <div className="pc-field" onPointerDown={e => { e.stopPropagation(); if (e.target === e.currentTarget) { e.preventDefault(); input.current?.focus(); } }}>
        {voice.error && <p className="voice-inline-error" role="alert">{voice.error}</p>}
        <div className="pc-input" data-preview={voice.status !== 'idle' || undefined}>
          <VoiceLevel voice={voice} />
          <VoiceTranscript voice={voice} draft={draft} />
          <textarea ref={input} rows={1} value={preview} readOnly={voice.status !== 'idle'} disabled={!connected || compaction.locked} aria-label={`Mensaje para ${label}`} placeholder={compaction.readOnly ? 'Historial de solo lectura · no se puede escribir' : !connected ? 'Sin conexión · no se puede escribir' : running ? 'Lo que envíes queda en espera…' : 'Escribe a la sesión…'} onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); } }} />
        </div>
        <ComposerControls voice={voice} selectors={<>
          <SessionChip cwd={locationOf(node, workspace).cwd} branch={locationOf(node, workspace).branch} workspaceName={workspace.name}>{context}</SessionChip>
          <PermissionSwitch mode={permissionMode} provider={provider} disabled={!chat || compaction.locked} onChange={configurePermission(api, workspace, node, notify)} />
          <ModelEffortPicker node={node} workspace={workspace} api={api} notify={notify} provider={provider} label={label} observed={model} disabled={!chat || running || compaction.locked} />
        </>} leading={<><TouchedFiles node={node} workspace={workspace} api={api} enabled={connected} onComment={connected && !compaction.locked && voice.status === 'idle' ? commentOnChanges : undefined} /><button type="button" className="pc-icon pc-new-conversation" title="Conversación nueva" aria-label="Empezar una conversación nueva" disabled={running || compaction.locked || !messages.length || voice.status !== 'idle'} onClick={startNew}><MessageSquarePlus size={16} /></button></>}
          meter={<ContextMeter meta={meta} {...compaction.meter} reveal={reveal} onNew={messages.length && !compaction.locked ? startNew : undefined} />}>
          {voice.status === 'idle' && <button type="button" className="phantom-chat-mic" disabled={!connected || compaction.locked || voice.busyElsewhere} title={voice.busyElsewhere ? 'Otro dictado en curso: detén o cancela su audio' : `Dictar a ${label}`} aria-label={`Dictar a ${label}`} onClick={voice.start}><Mic size={16} /></button>}
          {running && !draft.trim() && !dictating && !armed
            ? <button type="button" className="pc-send is-stop" title="Detener respuesta" aria-label="Detener respuesta" onClick={() => stop().catch(() => {})}><Square size={12} /></button>
            : <button type="submit" className="pc-send" title={armed ? 'Se enviará al terminar la transcripción' : dictating ? 'Terminar dictado y enviar · Enter' : running ? 'Poner en espera · ↵' : 'Enviar · ↵ enviar · ⇧↵ línea'} aria-label={armed ? 'Se enviará al terminar la transcripción' : dictating ? 'Terminar dictado y enviar' : running ? 'Poner mensaje en espera' : 'Enviar mensaje'} aria-busy={armed} disabled={compaction.locked || !canSubmit({ status: voice.status, draft, armed, sending, connected })}><ArrowUp size={16} /></button>}
        </ComposerControls>
      </div>
      {compaction.form}
    </form>}
  </div>;
}

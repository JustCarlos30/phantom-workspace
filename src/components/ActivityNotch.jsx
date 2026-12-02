import React, { useEffect, useRef, useState } from 'react';
import { Ban, Bell, Check, CheckCircle2, CircleDot, Clock, GitBranch, GitMerge, Hand, LoaderCircle, MessageCircleQuestion, OctagonAlert, Save, ShieldAlert, TriangleAlert, X, XCircle } from 'lucide-react';
import TitiGhost from './TitiGhost.jsx';
import EmptyState from './EmptyState.jsx';
import { STUCK_STEPS, ago, excerptLines, freshness, leadNeed, waiting } from '../hooks/activityModel.mjs';
import { titiMoment, titiNotice, titiVoice } from '../hooks/titi-voice.mjs';
import { collapseRows, countTitle, formatCount, groupByReason } from '../hooks/attention-levels.mjs';
import { useTerminalTail } from '../hooks/useTerminalTail';
import { TONES } from '../hooks/session-state.mjs';

// Con `summary` (vocabulario de session-state) pinta punto + palabra, motivo y tiempo; sin él conserva la salida anterior.
export function TerminalActivityStatus({ session, compact = false, panelState, summary }) {
  if (summary) return <>
    <span className="panel-state" data-state={panelState} data-tone={TONES.includes(summary.tone) ? summary.tone : 'idle'} data-offline={summary.offline || undefined} title={summary.label}><i className="panel-state-mark" aria-hidden="true" /><span className="panel-state-word">{summary.label}</span></span>
    {summary.now && <span className="panel-now" title={summary.nowDetail || summary.now}>{summary.now}</span>}
    {summary.age && <span className="panel-age">{summary.age}</span>}
  </>;
  if (panelState) return <span className="panel-state" data-state={panelState} data-tone={({ attention: 'attention', working: 'working', error: 'error' })[panelState] || 'idle'}><i className="panel-state-mark" aria-hidden="true" /><span className="panel-state-word">{({ attention: 'Te necesita', working: 'Trabajando', finished: 'Lista', error: 'Error', rest: 'En espera' })[panelState]}</span></span>;
  const label = session?.label || 'Sin datos';
  return <span className={`terminal-activity-status ${session?.tone || 'unknown'} ${compact ? 'compact' : ''}`} title={label}><i />{label}</span>;
}

export function activityMood(activity) {
  const fresh = freshness(activity);
  const working = activity.inProgress.some(item => item.tone === 'working') || activity.activeSessions.length
    || activity.integrations.active.some(item => ['merging', 'working', 'running', 'verifying', 'recovering'].includes(item.status));
  return fresh.state === 'offline' ? 'asleep' : fresh.state !== 'fresh' ? 'unsure' : activity.needs.length ? 'grin' : working ? 'working' : 'calm';
}

const WORKING = ['merging', 'working', 'running', 'verifying', 'recovering'];
const STALE = 'Algunos datos pueden estar desactualizados';
// How many are working right now. `current` is the model's own list; the
// fallback reads the older fields so a bare fixture still renders.
const workingCount = activity => activity.current ? activity.current.filter(row => row.tone === 'working').length
  : activity.inProgress.filter(item => item.tone === 'working').length + activity.activeSessions.length + activity.integrations.active.filter(item => WORKING.includes(item.status)).length;

// Titi lives outside the bar, to its right on the same baseline. It does what
// the working agent does (titiVoice); every 7 s it glances at the panel that
// needs you; one-off moments come from real changes of the model (titiMoment);
// in Concentración it hides behind the dock.
const NOTICE_MS = 5000;
function DockTiti({ activity, voice: said, concentration, control = null, onCard, onTerminal, onOrchestrator }) {
  const face = useRef(null), last = useRef(null), hidden = useRef(concentration);
  const [moment, setMoment] = useState(null), [cue, setCue] = useState(null), [glance, setGlance] = useState(null), [queue, setQueue] = useState([]);
  const head = concentration ? null : queue[0] || null;
  // While a question from the orchestrator is on screen Titi needs you.
  const voice = head?.kind === 'pregunta' ? { ...said, state: 'necesita' } : said;
  useEffect(() => {
    const kind = titiMoment(last.current, activity), notice = titiNotice(last.current, activity);
    last.current = activity;
    if (kind === 'termino' || kind === 'fallo') setMoment(kind);
    else if (kind) setCue({ name: kind });
    if (notice) setQueue(list => list.some(item => item.key === notice.key) ? list : [...list, notice]);
  }, [activity]);
  useEffect(() => {
    if (!head || head.sticky) return undefined;
    const timer = setTimeout(() => setQueue(list => list.filter(item => item.key !== head.key)), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [head?.key]);
  const drop = () => setQueue(list => list.slice(1));
  const act = () => {
    const { kind, cardId, nodeId } = head.target || {};
    drop();
    if (kind === 'card' && cardId) onCard?.(cardId); else if (kind === 'session' && nodeId) onTerminal?.(nodeId); else onOrchestrator?.();
  };
  useEffect(() => {
    if (!moment) return undefined;
    // «termino» goes back to rest by itself (onState); «fallo» after its scene.
    const timer = setTimeout(() => setMoment(null), moment === 'fallo' ? 5000 : 1600);
    return () => clearTimeout(timer);
  }, [moment]);
  useEffect(() => {
    if (hidden.current === concentration) return;
    hidden.current = concentration;
    setCue({ name: concentration ? 'esconde' : 'sale' });
  }, [concentration]);
  useEffect(() => {
    if (!voice.target) { setGlance(null); return undefined; }
    // Vector from the dock to the centre of the panel on screen.
    const aim = () => {
      const from = face.current?.getBoundingClientRect(), to = document.querySelector(`[data-node-id="${CSS.escape(voice.target)}"]`)?.getBoundingClientRect();
      if (!from || !to) { setGlance(null); return; }
      const dx = to.left + to.width / 2 - (from.left + from.width / 2), dy = to.top + to.height / 2 - (from.top + from.height / 2), len = Math.hypot(dx, dy) || 1;
      setGlance(old => { const next = [Math.round(dx / len * 50) / 100, Math.round(dy / len * 35) / 100]; return old && old[0] === next[0] && old[1] === next[1] ? old : next; });
    };
    aim();
    const timer = setInterval(aim, 7000);
    return () => clearInterval(timer);
  }, [voice.target]);
  const ghost = <TitiGhost state={moment || voice.state} glance={glance} cue={cue} size={48} className="phantom-face titi-ghost" data-identity="dock" onState={key => { if (key === 'esperando') setMoment(current => current === 'termino' ? null : current); }} />;
  const bubble = head && <div key={head.key} className="titi-bubble" role="status" data-tone={head.tone}>
    <i className="titi-bubble-dot" aria-hidden="true" />
    <button type="button" className="titi-bubble-text" onClick={act}><small>Orquestador</small><b>{head.title}</b>{head.sub && <span>{head.sub}</span>}</button>
    <button type="button" className="titi-bubble-x" aria-label="Descartar aviso" onClick={drop}><X size={14} aria-hidden="true" /></button>
    {queue.length > 1 && <span className="titi-bubble-more" aria-label={`${queue.length - 1} avisos más`}>+{queue.length - 1}</span>}
  </div>;
  // When the dock falls silent Titi is the control that opens the tray.
  if (control) {
    const attach = element => { face.current = element; if (typeof control.buttonRef === 'function') control.buttonRef(element); else if (control.buttonRef) control.buttonRef.current = element; };
    return <>{bubble}<button ref={attach} type="button" className="dock-titi" aria-label="Todo en orden. Abrir la bandeja" aria-expanded={!!control.open} aria-controls="activity-tray" onClick={() => control.onToggle('needs')}>{ghost}</button></>;
  }
  return <>{bubble}<span ref={face} className="dock-titi" data-hidden={concentration || undefined}>{ghost}</span></>;
}

// One ghost control: a 6px dot, the count in mono, a word and, when there is
// room, why the first one waits. Colour lives only in the dot.
// With Titi (identity) the dock is silent at rest and, while an agent works,
// says its verb and target; the amber dot and the count say who needs you.
export default function ActivityNotch({ activity, open, onToggle, buttonRef, identity = false, concentration = false, onCard, onTerminal, onOrchestrator }) {
  const fresh = freshness(activity);
  const count = activity.needs.length, working = workingCount(activity);
  const offline = fresh.state === 'offline', loading = !offline && fresh.state === 'loading' && !count;
  const state = offline ? 'offline' : loading ? 'loading' : count ? 'attention' : working ? 'working' : 'rest';
  const shown = state === 'attention', busy = state === 'working', stale = fresh.failing.length > 0;
  const voice = identity ? titiVoice(activity) : null;
  const speaks = !!voice?.word;
  const word = shown ? (count === 1 ? 'te necesita' : 'te necesitan') : busy ? 'en curso' : { offline: 'Sin conexión', loading: 'Cargando…', rest: 'Todo en orden' }[state];
  const status = busy ? `${working} en curso` : word;
  const total = countTitle(count, 'pendiente', 'pendientes');
  const lead = shown ? leadNeed(activity) : null, age = lead?.at ? ago(lead.at, activity.now) : '';
  const leadText = lead ? `${lead.where && lead.where !== lead.headline ? `${lead.where}: ` : ''}${lead.headline}${age ? ` · ${age}` : ''}` : '';
  const said = speaks ? `${voice.word}${voice.lead ? ` ${voice.lead}` : ''}` : '';
  const label = `${shown ? `Te necesitan, ${total}${leadText ? `, ${leadText}` : ''}${said ? `. ${said}` : ''}` : said || status}${stale ? `. ${STALE}` : ''}`;
  // Silent only at rest with the tray closed and Titi on screen: then Titi is the control.
  const quiet = !!voice?.silent && !stale && !open && !concentration;
  // Titi stays first so it keeps its rig (and its moments) when the dock falls silent.
  return <div className="activity-strip" role="group" aria-label="Te necesitan" data-silent={quiet ? '' : undefined}>
    {identity && <DockTiti activity={activity} voice={voice} concentration={concentration} onCard={onCard} onTerminal={onTerminal} onOrchestrator={onOrchestrator} control={quiet ? { open, onToggle, buttonRef } : null} />}
    {!quiet && <button ref={buttonRef} type="button" className={`activity-notch ${shown ? 'needs-you' : ''}`} data-level={shown ? 'blocking' : busy ? 'working' : 'rest'} data-state={state} data-voice={voice ? voice.state : undefined} aria-label={label} title={[shown ? total : '', stale ? STALE : ''].filter(Boolean).join(' · ') || undefined} aria-expanded={!!open} aria-controls="activity-tray" onClick={() => onToggle('needs')}>
      {voice && ((busy && speaks) || shown) ? <>
        {speaks && <strong>{voice.word}</strong>}
        {speaks && voice.lead && <span className="notch-lead" aria-hidden="true">{voice.lead}</span>}
        {shown && <><i className="notch-dot notch-need" aria-hidden="true" /><b className="notch-count" aria-hidden="true">{formatCount(count)}</b></>}
        {stale && <i className="notch-stale" aria-hidden="true" />}
      </> : <>
        <i className="notch-dot" aria-hidden="true" />
        {(shown || busy) && <b className="notch-count" aria-hidden="true">{formatCount(shown ? count : working)}</b>}
        {stale && <i className="notch-stale" aria-hidden="true" />}
        <strong>{word}</strong>
        {lead && <span className="notch-lead" aria-hidden="true">{[lead.headline, lead.where !== lead.headline && lead.where].filter(Boolean).join(' · ')}{age && <time> · {age}</time>}</span>}
      </>}
    </button>}
  </div>;
}

// Why a row is here: its glyph and its ink.
const NEED = {
  permission: [ShieldAlert, 'attention'], approval: [Hand, 'attention'], question: [MessageCircleQuestion, 'attention'], input: [MessageCircleQuestion, 'attention'],
  turn: [MessageCircleQuestion, 'attention'], blocked: [OctagonAlert, 'attention'], conflict: [TriangleAlert, 'danger'], checks: [XCircle, 'danger'],
  failed: [XCircle, 'danger'], returned: [TriangleAlert, 'danger'], lost: [XCircle, 'danger'],
  ready: [GitBranch, 'muted'], unsaved: [Save, 'muted'], queue: [GitMerge, 'muted'],
  working: [CircleDot, 'working'], waiting: [Clock, 'muted'], done: [CheckCircle2, 'success'], cancelled: [Ban, 'muted'], unread: [Bell, 'attention'], read: [Bell, 'muted'],
};
// «Continuación bloqueada para task_X: motivo» → título corto, ID y motivo; si no coincide, se queda el título original.
const WAKE_BLOCKED = /^\s*Continuaci[oó]n bloqueada\s+para\s+(\S+?)\s*[:：]\s*([\s\S]+?)\s*$/i;
function Row({ kind, title, code, meta = [], expanded, onOpen, detail, children, eventKey }) {
  const [Icon, ink] = NEED[kind] || NEED.blocked;
  const wake = String(eventKey || '').startsWith('wake-blocked:') ? WAKE_BLOCKED.exec(String(title || '')) : null;
  if (wake) { code = wake[1]; title = 'Continuación bloqueada'; }
  return <li className="activity-item" data-ink={ink}>
    <span className="activity-item-icon" aria-hidden="true"><Icon size={16} /></span>
    <div className="activity-item-main">
      {onOpen ? <button type="button" className="activity-item-title activity-need-title" aria-expanded={expanded} onClick={onOpen}>{title}{wake && <> <code title={code}>{code}</code></>}</button> : <strong className="activity-item-title" title={title}>{title}{code && <> <code title={code}>{code}</code></>}</strong>}
      {wake && <p className="activity-item-meta activity-item-reason">{wake[2]}</p>}
      {meta.some(Boolean) && <p className="activity-item-meta">{meta.filter(Boolean).map((part, index) => <span key={index}>{part}</span>)}</p>}
      {detail}
    </div>
    {children && <div className="activity-actions">{children}</div>}
  </li>;
}
function Group({ id, title, total, children }) {
  return <section aria-labelledby={id}><h2 id={id}>{title}{total > 0 && <b className="activity-total" title={String(total)}>{formatCount(total)}</b>}</h2><ul className="activity-list">{children}</ul></section>;
}

// Past eight rows a section groups by cause: one header per reason, the first
// open, six rows each and the rest behind «Mostrar N más».
const GROUP_AFTER = 8;
const reasonOf = item => (item.target === 'terminal' ? item.headline : item.label || item.headline) || 'Otros';
function ReasonGroups({ id, items, row }) {
  const [toggled, setToggled] = useState({}), [more, setMore] = useState({});
  return groupByReason(items, reasonOf, (_, key) => key).map((group, index) => {
    const open = group.key in toggled ? toggled[group.key] : index === 0, listId = `${id}-reason-${index}`;
    const { visible, hidden } = collapseRows(group.items, { expanded: !!more[group.key] });
    const total = countTitle(group.items.length, 'elemento', 'elementos');
    return <li key={group.key} className="activity-reason">
      <button type="button" className="activity-reason-head" aria-expanded={open} aria-controls={listId} aria-label={`${group.label}, ${total}`} onClick={() => setToggled(state => ({ ...state, [group.key]: !open }))}>
        <span>{group.label}</span><b className="activity-total" title={total}>{formatCount(group.items.length)}</b>
      </button>
      <ul id={listId} className="activity-list" hidden={!open}>
        {visible.map(row)}
        {hidden > 0 && <li className="activity-more"><button type="button" className="activity-link" aria-expanded={false} onClick={() => setMore(state => ({ ...state, [group.key]: true }))}>Mostrar {hidden} más</button></li>}
      </ul>
    </li>;
  });
}
const byReason = (id, items, row) => items.length > GROUP_AFTER ? <ReasonGroups id={id} items={items} row={row} /> : items.map(row);

const dotsAt = count => { const n = Math.min(count, 4); return Array.from({ length: n }, (_, i) => n === 1 ? 135 : 70 + (i * 130) / (n - 1)); };
function ConflictLanes({ item }) {
  const files = item.files || [], { ahead, behind } = item, base = item.base || 'main';
  const lanes = ahead != null && behind != null;
  return <>
    {lanes && <figure className="need-lanes" aria-label={`La rama lleva ${ahead} ${ahead === 1 ? 'cambio propio' : 'cambios propios'} y ${base} ${behind} ${behind === 1 ? 'nuevo' : 'nuevos'} desde que se separaron; chocan en ${files.length} ${files.length === 1 ? 'archivo' : 'archivos'}`}>
      <svg width="248" height="48" viewBox="0 0 248 48" aria-hidden="true">
        <path className="lane" d="M0 12H240" /><path className="lane" d="M18 12C32 12 28 36 44 36H240" /><path className="clash" d="M240 12V36" />
        <circle className="dot" cx="18" cy="12" r="3" />
        {dotsAt(behind).map(x => <circle key={`b${x}`} className="dot" cx={x} cy="12" r="3" />)}
        {dotsAt(ahead).map(x => <circle key={`a${x}`} className="dot" cx={x} cy="36" r="3" />)}
        <circle className="hit" cx="240" cy="12" r="4" /><circle className="hit" cx="240" cy="36" r="4" />
      </svg>
      <figcaption><span>{base} · {behind} {behind === 1 ? 'nuevo' : 'nuevos'}</span><span>rama · {ahead} {ahead === 1 ? 'propio' : 'propios'}</span></figcaption>
    </figure>}
    {files.length > 0 && <ul className="need-files">{files.slice(0, 6).map(file => <li key={file}><code>{file}</code></li>)}{files.length > 6 && <li className="need-more">y {files.length - 6} más</li>}</ul>}
  </>;
}

const clock = at => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
function TerminalExcerpt({ item, api, activity }) {
  const { tail, error } = useTerminalTail({ sessionId: item.sessionId, api, lines: 24, connected: activity.connected });
  const lines = excerptLines(tail?.lines);
  return error ? <p className="activity-copy">No se pudo leer la pantalla.</p> : lines.length ? <pre className="activity-excerpt" aria-label="Lo último que dijo">{lines.join('\n')}</pre> : null;
}
function TerminalReply({ item, disabled, send }) {
  const [text, setText] = useState('');
  const submit = e => { e.preventDefault(); if (!disabled && text.trim()) send(text, () => setText('')); };
  return <form className="activity-reply" onSubmit={submit}>
    <textarea rows={Math.min(4, text.split('\n').length)} aria-label={`Responder a ${item.title}…`} placeholder={`Responder a ${item.title}…`} value={text} disabled={disabled} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) submit(e); }} />
    <button type="submit" className="is-primary" disabled={disabled || !text.trim()}>Enviar</button>
  </form>;
}

const VIEWS = ['needs', 'progress', 'today'];
export function ActivityTray({ activity, workspace, api, notify, filter = 'needs', onFilter, onClose, onTerminal, onInspector, onPanel, onCard, onRead, onOrchestrator, onPhantom }) {
  const root = useRef(null), restore = useRef(true);
  const [busy, setBusy] = useState('');
  const [openKey, setOpenKey] = useState(''), [sent, setSent] = useState([]);
  const view = VIEWS.includes(filter) ? filter : 'needs';
  const { now, later } = activity.pending, count = now.length, stuck = activity.pending.stuck || [];
  const [allCauses, setAllCauses] = useState(false);
  const shownStuck = allCauses ? stuck : stuck.slice(0, 3), hiddenStuck = stuck.slice(3);
  const opened = [...now, ...shownStuck].some(item => item.key === openKey) ? openKey : '';
  useEffect(() => { setSent(keys => keys.filter(key => now.some(item => item.key === key))); }, [now]);
  const failing = Object.values(activity.sources).some(source => source?.error);
  useEffect(() => {
    const previous = document.activeElement;
    root.current?.querySelector('.activity-filters button[aria-pressed=true]')?.focus();
    return () => { if (restore.current && previous?.isConnected) previous.focus(); };
  }, []);
  const leave = fn => () => { restore.current = false; onClose(); fn(); };
  const isSession = id => !!id && workspace.nodes?.some(node => node.id === id && node.type === 'terminal');
  const run = async (key, fn) => { setBusy(key); try { await fn(); } catch (error) { notify?.(error.message || String(error), 'error'); } finally { setBusy(''); } };
  const answer = (item, decision) => run(item.key, () => api('chat.permission.answer', { workspaceId: workspace.id, nodeId: item.chatId, requestId: item.requestId, decision }));
  const reply = (item, option) => run(item.key, () => api('chat.question.answer', { workspaceId: workspace.id, nodeId: item.chatId, requestId: item.requestId, answers: { [item.question]: option } }));
  const toSession = (item, label = 'Ir a la sesión', primary = true) => {
    const node = [item.nodeId, ...(item.sessions || []).map(session => session.nodeId)].find(isSession);
    return node ? <button type="button" className={primary ? 'is-primary' : undefined} onClick={leave(() => onTerminal(node))}>{label}</button> : null;
  };
  const toCard = (item, primary = true) => item.cardId ? <button type="button" className={primary ? 'is-primary' : undefined} onClick={leave(() => onCard(item.cardId))}>Ver tarea</button> : null;
  // The one thing to do about a row, by what it is waiting for.
  const decide = item => {
    const waiting = busy === item.key || !activity.connected;
    if (item.need === 'permission') return <><button type="button" disabled={waiting} onClick={() => answer(item, 'deny')}>Rechazar</button><button type="button" className="is-primary" disabled={waiting} onClick={() => answer(item, 'allow')}>Aprobar</button></>;
    if (item.need === 'question') return <>{item.options.map(option => <button type="button" key={option} disabled={waiting} onClick={() => reply(item, option)}>{option}</button>)}{item.target === 'phantom' ? <button type="button" className="is-primary" onClick={leave(() => onPhantom?.())}>Responder</button> : toSession(item, 'Responder')}</>;
    if (item.target === 'tasks') return toCard(item) || toSession(item);
    if (item.target === 'integration') return toSession(item) || <button type="button" className="is-primary" onClick={leave(() => onPanel('incorporaciones'))}>Ver la cola</button>;
    if (item.target === 'terminal') return toSession(item, undefined, item.reply !== 'terminal') || <button type="button" className="is-primary" onClick={leave(() => onInspector('sessions'))}>Ver sesiones</button>;
    return toSession(item) || toCard(item);
  };
  const tidy = item => item.need === 'ready' ? <button type="button" onClick={leave(() => onPanel('branches'))}>Revisar</button>
    : item.need === 'unsaved' ? <button type="button" onClick={leave(() => onPanel('branches'))}>Guardar</button>
      : onOrchestrator ? <button type="button" onClick={leave(onOrchestrator)}>Abrir orquestador</button> : <button type="button" onClick={leave(() => onPanel('incorporaciones'))}>Ver la cola</button>;
  const open = item => item.target === 'tasks' ? toCard(item, false) || toSession(item, undefined, false) : toSession(item, undefined, false) || toCard(item, false);
  const seen = item => !item.read && <button type="button" className="icon-button" aria-label="Marcar como visto" title="Marcar como visto" disabled={busy === item.key || !activity.connected} onClick={() => run(item.key, () => onRead(item.id))}>{busy === item.key ? <LoaderCircle size={14} className="spinning" /> : <Check size={14} />}</button>;
  const tabs = [['needs', 'Pendientes', count], ['progress', 'En curso', activity.current.length], ['today', 'Hoy']];
  const keydown = e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); }
    if (e.key !== 'Tab') return;
    const controls = [...root.current.querySelectorAll('button:not(:disabled), textarea:not(:disabled)')].filter(control => control.checkVisibility());
    const first = controls[0], last = controls.at(-1);
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
    if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
  };
  return <><button className="popover-dismiss top-dismiss" aria-label="Cerrar" onClick={onClose} /><section ref={root} id="activity-tray" className="activity-tray needs-tray" role="dialog" aria-modal="true" aria-label="Te necesitan" onKeyDown={keydown}>
    <header className="activity-head">
      <h1 className="sr-only">{count ? <>Te necesitan <b>{count}</b></> : 'Todo en orden'}</h1>
      <button className="icon-button" aria-label="Cerrar" title="Cerrar" onClick={onClose}><X size={16} /></button>
    </header>
    <nav className="activity-filters" aria-label="Vista">{tabs.map(([id, name, total]) => <button key={id} type="button" data-tab={id} aria-pressed={view === id} onClick={() => onFilter(id)}><span>{name}</span>{total > 0 && <b title={String(total)}>{formatCount(total)}</b>}</button>)}</nav>
    <div className="activity-body">
      <div className="activity-tray-scroll">
        {!activity.connected && <p className="activity-note" role="status">Sin conexión.</p>}
        {activity.connected && failing && <p className="activity-note" role="status">{STALE}. <button type="button" className="activity-link" onClick={activity.retry}>Reintentar</button></p>}
        {view === 'needs' && <>
          {count > 0 && <Group id="activity-now" title="Decide ahora">{byReason('activity-now', now, item => <Row key={item.key} eventKey={item.eventKey} kind={item.need} title={item.headline} meta={[item.context, waiting(item.at, activity.now)]} expanded={opened === item.key} onOpen={() => setOpenKey(item.key)} detail={<>
            {item.need === 'conflict' && <ConflictLanes item={item} />}
            {opened === item.key && <>
            {item.excerpt && <TerminalExcerpt item={item} api={api} activity={activity} />}
            {item.need === 'permission' && item.code && <pre className="activity-excerpt activity-command" aria-label="Comando">{item.code}</pre>}
            {item.reply === 'terminal' && <TerminalReply key={item.key} item={item} disabled={!!busy || !activity.connected} send={(text, clear) => run(item.key, async () => {
              await api('terminal.write', { sessionId: item.sessionId, data: text });
              await new Promise(resolve => setTimeout(resolve, 80));
              await api('terminal.write', { sessionId: item.sessionId, data: '\r' });
              clear(); setSent(keys => keys.includes(item.key) ? keys : [...keys, item.key]);
            })} />}
            </>}
          </>}>{sent.includes(item.key) && <span role="status">Enviado</span>}{opened === item.key && decide(item)}</Row>)}</Group>}
          {stuck.length > 0 && <Group id="activity-stuck" title="Se atoraron" total={stuck.reduce((sum, group) => sum + group.count, 0)}>{shownStuck.map(group => <Row key={group.key} kind="failed" title={`${group.label} · ${group.count}`} meta={[group.meaning]} expanded={opened === group.key} onOpen={() => setOpenKey(opened === group.key ? '' : group.key)} detail={<>
            {Number.isInteger(group.step) && <ol className="need-track" aria-label={`Se detuvo en ${STUCK_STEPS[group.step]}, paso ${group.step + 1} de 5`}>{STUCK_STEPS.map((name, index) => <li key={name} data-step={index < group.step ? 'done' : index === group.step ? 'fail' : 'todo'}>{name}</li>)}</ol>}
            {opened === group.key && <>
            <p className="activity-copy">{group.next}</p>
            <ul className="activity-stuck-list">{group.items.slice(0, 5).map(task => <li key={task.key}>
              <span className="activity-stuck-title" title={task.headline}>{task.headline}</span>
              {task.at > 0 && <span className="activity-stuck-age">{ago(task.at, activity.now)}</span>}
              {toCard(task, false) || toSession(task, undefined, false)}
            </li>)}</ul>
            {group.items.length > 5 && <p className="activity-copy">y {group.items.length - 5} más</p>}
            </>}
          </>} />)}{hiddenStuck.length > 0 && <li className="activity-more"><button type="button" className="activity-link" aria-expanded={allCauses} onClick={() => setAllCauses(!allCauses)}>{allCauses ? 'Ver menos' : `${hiddenStuck.length} ${hiddenStuck.length === 1 ? 'causa más' : 'causas más'} · ${hiddenStuck.reduce((sum, group) => sum + group.count, 0)} ${hiddenStuck.reduce((sum, group) => sum + group.count, 0) === 1 ? 'tarea' : 'tareas'}`}</button></li>}</Group>}
          {later.length > 0 && <Group id="activity-later" title="Cuando puedas">{byReason('activity-later', later, item => <Row key={item.key} kind={item.need} title={item.headline} meta={[item.context]}>{tidy(item)}</Row>)}</Group>}
          {!count && !stuck.length && !later.length && <EmptyState className="activity-empty" size="compact" icon={CheckCircle2} description="Aquí aparecerá lo que necesite una decisión tuya." />}
        </>}
        {view === 'progress' && (activity.current.length
          ? <Group id="activity-progress" title="En curso">{activity.current.map(item => <Row key={item.key} kind={item.tone} title={item.headline} meta={[item.state, item.context]}>{open(item)}</Row>)}</Group>
          : <EmptyState className="activity-empty" size="compact" description="Nadie está trabajando ahora mismo." />)}
        {view === 'today' && (activity.today.length
          ? <Group id="activity-today" title="Hoy">{activity.today.map(item => <Row key={item.key} eventKey={item.eventKey} kind={item.tone} title={item.headline} meta={[item.state, item.at ? clock(item.at) : '']}>{open(item)}{item.target === 'notice' && seen(item)}</Row>)}</Group>
          : <EmptyState className="activity-empty" size="compact" description="Hoy todavía no ha terminado nada." />)}
      </div>
    </div>
  </section></>;
}

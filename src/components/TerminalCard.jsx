import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, GitBranch, Folder, Mic, RotateCcw } from 'lucide-react';
import { ProviderTile, providerKey } from './Glyphs';
import { AGENT_LABELS } from './AgentIdentity';
import { useTerminalTail } from '../hooks/useTerminalTail';
import { useSessionSignals } from '../hooks/useSessionSignals';
import { useNow } from '../hooks/terminalPulse.mjs';
import { runProgressView } from '../hooks/run-progress-view.mjs';
import { changeTotals, lastSaid, sessionGlance, terminalJourney } from '../hooks/terminal-journey.mjs';
import { subscribeSession } from '../hooks/useWorkspace';
import { CopyButton } from './CopyButton';
import EmptyState from './EmptyState.jsx';
import TerminalJourney, { SessionBand, SessionNow, SessionPeek, SessionTile, SetupBand, TerminalDelegates } from './TerminalJourney.jsx';
import TouchedFiles from './TouchedFiles.jsx';
import { ChangesCanvasContext } from './ChangesCanvasContext.jsx';
import { useVoiceWorkspace } from './VoiceProvider';

const LINE_HEIGHT = 22;
const DONE = ['done', 'completed', 'finished'];

// Who drives this terminal, and how we know: a live foreground process the
// host recognised wins over a declared OpenCode link; otherwise it is a shell.
export function providerOf(node, foreground) {
  const agent = node.data?.agent || {};
  if (foreground?.agent) return { kind: 'agent', name: foreground.agent, source: `Detectado en ejecución · ${foreground.command}` };
  if (agent.providerSessionId) return { kind: 'agent', name: 'OpenCode', source: `Sesión vinculada · ${agent.providerSessionId}` };
  if (foreground?.command && !foreground.shell) return { kind: 'process', name: foreground.command, source: 'Proceso en primer plano' };
  return { kind: 'shell', name: foreground?.command || 'Shell', source: foreground ? 'Shell en espera' : 'Sin proceso observado' };
}

export function sessionLabel(status, preparing) {
  if (preparing) return 'Preparando la sesión…';
  return { running: 'En ejecución', connecting: 'Conectando…', disconnected: 'Sin conexión', exited: 'Finalizada', lost: 'Sin sesión activa' }[status] || 'Sin sesión activa';
}

export function ProviderBadge({ provider }) {
  return <span className={`pt-provider is-${provider.kind}`} title={provider.source}><ProviderTile provider={providerKey(provider.name, provider.kind)} /><span>{provider.name}</span></span>;
}

const SCREEN_LABELS = { approval: 'Pide permiso', turn: 'Terminó · tu turno' };

// The screen outranks a declared 'working': a visible question means it waits on you.
export function effectiveStatus(agent, screenState) {
  const declared = agent?.status || null;
  if (screenState === 'awaiting_approval') return 'approval';
  if (screenState === 'awaiting_input' && declared !== 'blocked') return 'turn';
  if (declared) return declared;
  return screenState === 'working' ? 'working' : null;
}

export function AgentState({ agent, status = agent?.status || 'idle', reason = null }) {
  if (DONE.includes(status) || (agent?.run?.phase === 'completed' && !['approval', 'turn', 'working', 'blocked', 'failed', 'error'].includes(status))) {
    return <span className="pt-state is-done"><i aria-hidden="true" />Terminó</span>;
  }
  const label = status === 'approval' && reason === 'trust' ? 'Pide confiar en la carpeta' : SCREEN_LABELS[status] || AGENT_LABELS[status] || AGENT_LABELS.idle;
  return <span className={`pt-state is-${status}`}><i aria-hidden="true" />{label}</span>;
}

export function locationOf(node, workspace) {
  const cwd = node.data?.cwd || node.data?.worktree?.path || workspace.canonicalPath || workspace.path || '';
  const folder = cwd.split('/').filter(Boolean).pop() || cwd || 'Carpeta desconocida';
  const branch = node.data?.worktree ? node.data.worktree.branch || 'HEAD separado' : null;
  // A branch Phantom made for the session is named after an id: say the project instead.
  const own = branch && /^phantom\/terminal-/.test(branch);
  const where = !branch || own ? workspace?.name || folder : `${branch} · ${workspace?.name || folder}`;
  return { cwd, folder, branch, where };
}

const HM = new Intl.DateTimeFormat('es', { hour: '2-digit', minute: '2-digit' });
const hm = iso => { const t = Date.parse(iso); return Number.isFinite(t) ? HM.format(t) : ''; };

// Recorrido de la terminal (node.data + tail.screenState/connected). Los datos viven en node; un socket futuro solo cambia las props.
export function useTerminalJourney({ node, tail, connected = true, enabled = true, integration = null }) {
  const agent = node.data?.agent || {};
  const live = !!agent.run && !['completed', 'blocked', 'cancelled'].includes(agent.run.phase);
  const now = useNow(enabled && (live || !!agent.step || !!agent.run), live ? 5000 : 15000);
  return useMemo(() => terminalJourney({ node, screenState: tail?.screenState, connected, now, integration }), [node, tail?.screenState, connected, now, integration]);
}

// Sube al header del nodo la actividad del recorrido; informa solo cuando cambia el contenido.
export function useJourneySummary(journey, onSummary) {
  const activity = journey?.activity;
  const now = activity?.label || '';
  const nowDetail = activity?.detail && activity.detail !== activity.label ? activity.detail : '';
  const age = activity?.age || '';
  useEffect(() => { onSummary?.(now ? { now, nowDetail, age } : null); }, [onSummary, now, nowDetail, age]);
}

// La franja de plan solo aparece con fases (plan del nodo o encargo); la actividad sube a la cabecera.
export const journeyVisible = view => !!view && view.phases.length > 0;

// Preparación de dependencias de la sesión: la última que anuncia el host (evento terminal.setup) o la que lista al montar.
function useSessionSetup({ sessionId, workspaceId, api, enabled }) {
  const [setup, setSetup] = useState(null);
  useEffect(() => {
    setSetup(null);
    if (!sessionId || !enabled) return;
    let live = true;
    const accept = incoming => { if (live && incoming) setSetup(previous => !previous || incoming.updatedAt >= previous.updatedAt ? incoming : previous); };
    const off = subscribeSession(sessionId, event => { if (event.type === 'terminal.setup' && event.sessionId === sessionId) accept(event.setup); });
    Promise.resolve().then(() => api('terminal.list', { workspaceId })).then(list => accept(Array.isArray(list) ? list.find(session => session.id === sessionId)?.setup : null)).catch(() => {});
    return () => { live = false; off(); };
  }, [sessionId, workspaceId, api, enabled]);
  return [setup, setSetup];
}

// Bloqueo de Phantom (título, resumen, remedio, comandos y su acción) y el registro desplegable: bloque de lo que la sesión te pide.
// La fase y el avance los dice la franja (TerminalJourney).
export function RunProgress({ run, workspaceId, api, notify, onOpen }) {
  const view = runProgressView(run, Date.now());
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [flash, setFlash] = useState(false);
  const previous = useRef(run?.phase);
  const log = useRef(null);
  useEffect(() => {
    const before = previous.current; previous.current = run?.phase;
    if (run?.phase !== 'completed' || !before || before === 'completed') return;
    setFlash(true);
    const timer = setTimeout(() => setFlash(false), 1400);
    return () => clearTimeout(timer);
  }, [run?.phase]);
  useEffect(() => { if (open && log.current) log.current.scrollTop = log.current.scrollHeight; }, [open, view?.lines.length, view?.lines.at(-1)?.text]);
  if (!view || (!view.blocker && !view.lines.length)) return null;
  const { blocker } = view;
  async function amend() {
    setBusy(true); setError('');
    try {
      await api('phantom.control', { workspaceId, id: view.taskId, action: 'amend', reason: 'Ampliado por el usuario desde Workspace' });
      setConfirming(false); notify?.('Presupuesto ampliado');
    } catch (err) { setError(err?.message || String(err)); }
    finally { setBusy(false); }
  }
  return <section className={`pt-run${flash ? ' is-flash' : ''}`} data-tone={view.tone} aria-label="Bloqueo y registro del encargo">
    {blocker && <div className="pt-run-blocker" role="alert">
      <strong>{blocker.title}</strong>
      {blocker.summary && <p>{blocker.summary}</p>}
      {blocker.remedy && <p className="pt-run-remedy">{blocker.remedy}</p>}
      {blocker.retryAt && <p className="pt-run-remedy">Reintento: {blocker.retryAt}</p>}
      {blocker.commands.map(command => <div key={command} className="pt-run-command"><code>{command}</code><CopyButton value={command} label="Copiar comando" /></div>)}
      {blocker.action && confirming
        ? <div className="pt-run-confirm"><span>¿Ampliar el presupuesto ×1,5?</span><button type="button" className="pt-card-action is-primary" disabled={busy} onClick={amend}>{busy ? 'Ampliando…' : 'Confirmar'}</button><button type="button" className="pt-card-action" disabled={busy} onClick={() => { setConfirming(false); setError(''); }}>Cancelar</button></div>
        : (blocker.action || onOpen) && <div className="pt-need-actions">
          {blocker.action && <button type="button" className="pt-card-action is-primary" onClick={() => setConfirming(true)}>{blocker.action.label}</button>}
          {onOpen && <button type="button" className="pt-card-action" onClick={onOpen}>Abrir</button>}
        </div>}
      {error && <p className="pt-run-error" role="alert">{error}</p>}
    </div>}
    {view.lines.length > 0 && <>
      <button type="button" className="pt-run-toggle" aria-expanded={open} onClick={() => setOpen(value => !value)}>{open ? 'Ocultar registro' : `Ver registro (${view.lines.length})`}</button>
      {open && <pre ref={log} className="pt-run-log" tabIndex={0} role="log" aria-label="Registro del encargo" aria-live="off">{view.lines.slice(-12).map(line => `${hm(line.at)} ${line.text}`.trim()).join('\n')}</pre>}
    </>}
  </section>;
}

// Lo que la sesión te pide, contestado desde la tarjeta: título, la línea que lo prueba, detalle y sus acciones.
function Need({ title, line, detail, children }) {
  return <section className="pt-need" role="group" aria-label={title}>
    <strong>{title}</strong>
    {line && <code className="pt-need-line" title={line}>{line}</code>}
    {detail && <p>{detail}</p>}
    <div className="pt-need-actions">{children}</div>
  </section>;
}

const lastLine = (lines, test) => [...(lines || [])].reverse().find(line => line.trim() && test(line))?.trim() || '';

// Archivos tocados de la sesión (repo.changes) para «Terminó: N archivos, +A −B» y el +/− de los pasos; solo lee mientras haga falta.
function useChangedFiles({ api, workspaceId, tree, enabled }) {
  const [files, setFiles] = useState([]);
  useEffect(() => {
    if (!enabled || !tree || typeof api !== 'function') return;
    let live = true;
    Promise.resolve().then(() => api('repo.changes', { workspaceId, tree }))
      .then(value => { if (live && Array.isArray(value?.files)) setFiles(value.files); }).catch(() => {});
    return () => { live = false; };
  }, [api, workspaceId, tree, enabled]);
  return files;
}

export default function TerminalCard({ node, workspace, api, notify, overview = false, lod = 'full', connected = true, enabled = true, reviewOnly = false, onOpen, onOpenPanel, onRelaunch, onSummary }) {
  // Medio cambia la salida y el pie por «Ahora»; lejos y muy lejos son una ficha con su vista rápida.
  const mid = !overview && lod === 'mid';
  const card = useRef(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(card.current);
    return () => observer.disconnect();
  }, []);
  const sessionId = node.data?.sessionId;
  const lines = Math.max(4, Math.min(40, Math.floor(((node.height || 400) - 150) / LINE_HEIGHT)));
  // Overview keeps a few lines so the glimpse can skip a blank prompt row.
  const { tail, error } = useTerminalTail({ sessionId, api, lines: overview ? 4 : lines, connected, enabled: enabled && visible });
  const agent = node.data?.agent || {};
  const provider = providerOf(node, tail?.foreground);
  const state = effectiveStatus(agent, tail?.screenState);
  const signals = useSessionSignals({ workspaceId: workspace?.id, nodeId: node.id });
  const journey = useTerminalJourney({ node, tail, connected, enabled: !overview, integration: signals.integration });
  const showJourney = !overview && journeyVisible(journey);
  const showRun = !overview && !!agent.run;
  useJourneySummary(journey, onSummary);
  const preparing = !sessionId && node.data?.launchState === 'creating';
  const status = !connected ? 'disconnected' : !sessionId ? 'lost' : tail?.status || 'connecting';
  const { cwd, branch, where } = locationOf(node, workspace);
  const alternate = tail?.screen === 'alternate';
  const currentLine = tail?.lines?.findLastIndex(line => line.trim()) ?? -1;
  const ended = !preparing && (status === 'lost' || status === 'exited');
  const working = state === 'working' && status === 'running';
  const emptyText = error ? `No se pudo leer la salida: ${error}` : !tail ? 'Leyendo la salida…' : 'Sin salida todavía.';
  const trustAsked = state === 'approval' && tail?.screenReason === 'trust' && status === 'running';
  // Lo que la pantalla pregunta (permiso o tu turno) se contesta abriendo; terminó pide revisar.
  const asked = !trustAsked && status === 'running' && ['awaiting_approval', 'awaiting_input'].includes(tail?.screenState);
  const done = !trustAsked && !asked && !['approval', 'turn', 'working', 'blocked', 'failed', 'error'].includes(state) && (DONE.includes(agent.status) || agent.run?.phase === 'completed');
  const [trusting, setTrusting] = useState(false), [answering, setAnswering] = useState(false);
  const permission = asked && tail.screenState === 'awaiting_approval';
  // Con hooks, el host sabe qué pide (herramienta y detalle) y, mientras retiene la respuesta, contesta desde aquí.
  const hooked = permission ? tail.permission : null;
  const askedTitle = hooked ? `Pide permiso: ${hooked.tool || 'herramienta'}` : permission ? 'Pide permiso en la terminal' : 'Espera tu respuesta en la terminal';
  const blocker = useMemo(() => runProgressView(agent.run, 0)?.blocker || null, [agent.run]);
  const blockedAsk = !trustAsked && !asked && !done && !!blocker;
  const touched = useChangedFiles({ api, workspaceId: workspace?.id, tree: node.data?.worktree?.path, enabled: connected && enabled && visible && (mid || done || (overview && lod !== 'dot')) });
  const project = workspace?.name || 'este proyecto';
  const [setup, setSetup] = useSessionSetup({ sessionId, workspaceId: workspace?.id, api, enabled: !overview && enabled });
  const changes = useContext(ChangesCanvasContext);
  const voice = useVoiceWorkspace();
  const live = useRef({}); live.current = { connected, status };
  // Dictar desde la tarjeta escribe en la misma sesión que la terminal abierta.
  const destination = useMemo(() => sessionId ? { kind: 'terminal', label: `${node.title || 'Terminal'} · ${sessionId}`, sessionId,
    valid: () => !!card.current?.isConnected && !card.current.closest('[inert]') && live.current.connected && live.current.status === 'running',
    insert: async text => {
      if (!(live.current.connected && live.current.status === 'running')) throw new Error('La sesión de destino no admite escritura. Reconecta esa terminal y vuelve a dictar.');
      await api('terminal.write', { sessionId, data: text });
    } } : null, [sessionId, node.title, api]);
  const registerTerminal = voice?.registerTerminal;
  useEffect(() => { if (registerTerminal && destination && !overview) return registerTerminal(card.current, destination); }, [registerTerminal, destination, overview]);
  async function trust() {
    setTrusting(true);
    try { await api('terminal.trust', { sessionId }); notify?.('Proyecto confiado'); }
    catch (err) { notify?.(err?.message || String(err)); }
    finally { setTrusting(false); }
  }
  // El permiso del agente: si el host retiene el PermissionRequest, la decisión va por el hook (allow / always / deny);
  // si no, se contesta en su TUI: «1» es «Yes» (una vez) y Esc rechaza.
  async function answer(yes, always = false) {
    setAnswering(true);
    try {
      if (hooked?.held) await api('terminal.permission.answer', { sessionId, requestId: hooked.id, decision: !yes ? 'deny' : always ? 'always' : 'allow' });
      else await api('terminal.write', { sessionId, data: yes ? '1' : '\x1b' });
    }
    catch (err) { notify?.(err?.message || String(err), 'error'); }
    finally { setAnswering(false); }
  }
  // «Revisar cambios» abre el panel de TouchedFiles: por el lienzo si existe; si no, con su propio botón del pie.
  const review = () => changes ? changes.open(node.id) : card.current?.querySelector('.pt-card-footer .tf-badge')?.click();
  const retrySetup = () => api('terminal.setup.retry', { sessionId }).then(session => setSetup(session?.setup || null)).catch(err => notify?.(err?.message || String(err), 'error'));
  const said = lastSaid(tail?.lines);
  const glance = sessionGlance(journey, touched);
  const totals = changeTotals(touched);
  const glyph = provider.kind !== 'shell' ? <ProviderTile provider={providerKey(provider.name, provider.kind)} /> : null;
  const toPhantom = () => (onOpenPanel && agent.cardId ? onOpenPanel('tasks', { cardId: agent.cardId }, agent.cardTitle) : onOpen());
  const toIncorporate = () => (onOpenPanel ? onOpenPanel('incorporaciones') : review());
  // Las acciones de lo que la sesión pide, iguales en la ficha, la vista rápida y la tarjeta: primaryOnly deja solo la principal.
  const actions = primaryOnly => trustAsked ? <><button type="button" className="pt-card-action is-primary" disabled={trusting} onClick={trust} title={`Confiar en ${project} para Claude Code`} aria-label={`Confiar en el proyecto ${project}`}>Confiar en este proyecto</button>{!primaryOnly && <button type="button" className="pt-card-action" onClick={onOpen}>Abrir</button>}</>
    : permission ? <><button type="button" className="pt-card-action is-primary" disabled={answering} onClick={() => answer(true)}>Sí, esta vez</button>{!primaryOnly && hooked?.held && <button type="button" className="pt-card-action" disabled={answering} onClick={() => answer(true, true)} title="Permite esta regla durante la sesión de Claude">Siempre en esta sesión</button>}{!primaryOnly && <button type="button" className="pt-card-action" disabled={answering} onClick={() => answer(false)}>No</button>}</>
    : asked ? <button type="button" className="pt-card-action is-primary" onClick={onOpen}>Abrir para responder</button>
    : blockedAsk ? <><button type="button" className="pt-card-action is-primary" onClick={onOpen}>Resolver bloqueo</button>{!primaryOnly && <button type="button" className="pt-card-action" onClick={toPhantom}>Abrir en Phantom</button>}</>
    : done ? <><button type="button" className="pt-card-action is-primary" onClick={review}>Revisar cambios</button>{!primaryOnly && <button type="button" className="pt-card-action" onClick={toIncorporate}>Incorporar</button>}</> : null;
  // El estado vive en la cabecera; solo lo que no es obvio (sin conexión, sin sesión) baja a una banda.
  const band = overview || preparing ? null
    : status === 'disconnected' ? { lead: 'Sin conexión con el host.', text: 'Lo visible se conserva hasta recuperar la conexión.' }
    : status === 'lost' ? { lead: 'Sin sesión activa.', text: node.data?.launchError || (tail?.lines?.length ? 'Se conserva la última captura.' : 'Inicia una nueva para continuar.') }
    : null;
  if (overview) {
    // Lo que pide o hace; la petición pone su acción principal en la ficha y todas en la vista rápida.
    const what = trustAsked ? `Pide confiar en ${project}` : asked ? (hooked?.detail ? `${askedTitle} · ${hooked.detail}` : askedTitle)
      : blockedAsk ? `Phantom la bloqueó: ${blocker.title.toLowerCase()}`
      : done ? totals.title : journey.activity ? [journey.activity.label, journey.activity.detail].filter(Boolean).join(' · ') : agent.step || (preparing || ended ? sessionLabel(status, preparing) : said);
    return <div ref={card} className="pt-card is-overview" data-lod={lod === 'dot' ? 'dot' : 'far'} style={reviewOnly ? { display: 'none' } : undefined} data-agent={state || 'idle'} data-session={status} onDoubleClick={e => { if (!e.target.closest('button')) onOpen(); }}>
      <SessionTile level={lod === 'dot' ? 'dot' : 'far'} view={journey} glance={glance} what={what} action={actions(true)} glyph={glyph} />
      <SessionPeek title={node.title} view={journey} glance={glance} actions={actions(false)} glyph={glyph} />
    </div>;
  }
  return <div ref={card} className={`pt-card${mid ? ' is-mid' : ''}`} style={reviewOnly ? { display: 'none' } : undefined} data-agent={state || 'idle'} data-session={status} onDoubleClick={e => { if (!e.target.closest('button')) onOpen(); }}>
    {!overview && <SetupBand setup={setup} running={status === 'running'} onRetry={retrySetup} />}
    {band && <SessionBand tone="offline" lead={band.lead} text={band.text} label="Estado de la sesión" />}
    {showJourney && <div className="pt-journey" data-tone={journey.tone}><TerminalJourney view={journey} hideStatus /></div>}
    {mid && <SessionNow glance={glance} last={said} need={trustAsked || asked || done || blockedAsk}files={<TouchedFiles node={node} workspace={workspace} api={api} enabled={connected && enabled && visible} />} />}
    {!overview && !mid && <div className={`pt-card-screen ${alternate ? 'is-alternate' : ''}`} role="log" aria-label={`Últimas líneas de ${node.title}`} aria-live="off" style={alternate ? { '--rows': tail.lines.length || 1, '--cols': tail.cols || 80 } : undefined}>
      {preparing ? <><div className="pt-card-skel" aria-hidden="true"><i style={{ width: '46%' }} /><i style={{ width: '72%' }} /><i style={{ width: '31%' }} /></div><p className="pt-card-status" role="status">Preparando una copia del proyecto para esta sesión…</p></>
        : tail?.lines?.length ? <pre>{alternate ? tail.lines.join('\n') : tail.lines.map((line, index) => <React.Fragment key={index}><span className={`pt-card-line${index === currentLine ? ' is-current' : ''}`}>{line}{index === currentLine && working && <i className="pt-card-caret" aria-hidden="true" />}</span>{index < tail.lines.length - 1 ? '\n' : null}</React.Fragment>)}</pre>
        : !sessionId ? null
        : error || !tail ? <p className="pt-card-status" role="status">{emptyText}</p> : <EmptyState className="pt-card-empty" description={emptyText} />}
    </div>}
    {!overview && !mid && journey.delegates.total > 0 && <div className="pt-delegates"><TerminalDelegates view={journey} /></div>}
    {!overview && trustAsked && <Need title={`Claude Code pide confiar en ${project}`} line={lastLine(tail?.lines, line => /trust/i.test(line))} detail="Se marca el proyecto como confiable en la configuración de Claude.">
      <button type="button" className="pt-card-action is-primary" disabled={trusting} onClick={trust} title={`Confiar en ${project} para Claude Code`} aria-label={`Confiar en el proyecto ${project}`}>Confiar en este proyecto</button>
      <button type="button" className="pt-card-action" onClick={onOpen}>Abrir</button>
    </Need>}
    {!overview && asked && <Need title={askedTitle} line={hooked ? hooked.detail : lastLine(tail.lines, line => /\?\s*$/.test(line))}>{actions(false)}</Need>}
    {!overview && mid && blockedAsk && <Need title={`Phantom la bloqueó: ${blocker.title.toLowerCase()}`} line={blocker.commands[0] || blocker.summary}>{actions(false)}</Need>}
    {!overview && done && <Need title={totals.title} detail={agent.step && agent.step !== 'Terminó' ? `${agent.step} · Falta tu revisión.` : 'Falta tu revisión.'}>{actions(false)}</Need>}
    {showRun && !(mid && blockedAsk) && <RunProgress run={agent.run} workspaceId={workspace?.id} api={api} notify={notify} onOpen={trustAsked || asked || done ? null : onOpen} />}
    {!overview && !mid && <footer className="pt-card-footer">
      <span className="pt-card-location" title={cwd}>{branch ? <GitBranch size={14} aria-hidden="true" /> : <Folder size={14} aria-hidden="true" />}<span>{where}</span></span>
      <TouchedFiles node={node} workspace={workspace} api={api} enabled={connected && enabled && visible} />
      {voice && !ended && !preparing && <button type="button" className="pt-card-icon" aria-label="Dictar en esta sesión" title="Dictar en esta sesión" disabled={!connected || status !== 'running'} onClick={() => voice.openDictation(destination)}><Mic size={16} aria-hidden="true" /></button>}
      {ended ? <button type="button" className="pt-card-action" onClick={() => onRelaunch(node)}><RotateCcw size={14} aria-hidden="true" />Nueva sesión</button>
        : !preparing && <><kbd className="pt-card-kbd" title="Intro abre la terminal seleccionada">Intro</kbd><button type="button" className="pt-card-action" onClick={onOpen} title="Abrir terminal · doble clic"><span className="pt-card-open-label">Abrir</span><ArrowUpRight size={14} aria-hidden="true" /></button></>}
    </footer>}
  </div>;
}

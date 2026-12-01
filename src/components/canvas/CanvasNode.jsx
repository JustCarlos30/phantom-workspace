import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Bell, Maximize2, MoreHorizontal, X } from 'lucide-react';
import { LayersIcon as Layers } from '../ShellIcons.jsx';
import ActivityTrace from '../ActivityTrace.jsx';
import TerminalPanelContent from '../TerminalPanel';
import TerminalCardContent from '../TerminalCard';
import ChatCardContent from '../ChatCard';
import BrowserPanelContent from '../BrowserPanel';
import { ToolPanel as ToolPanelContent } from '../ToolPanels';
import { TerminalActivityStatus } from '../ActivityNotch';
import { ModeSwitch } from '../chat/ChatPermissions';
import { PANEL_ICONS } from '../PanelIcons';
import { pulseState } from '../../hooks/terminalBorderState.mjs';
import { sessionState, stepState } from '../../hooks/session-state.mjs';
import { ProviderGlyph, providerKey } from '../Glyphs';
import { useSessionAlerts } from '../../hooks/useSessionAlerts';
import { useChat } from '../../hooks/useChat';
import ReferencePanelContent from '../References';
import { HANDLES, minSize } from '../../hooks/canvas-snap.mjs';
import { SHOCK_REACH, haloBox, haloKind, haloLag } from '../../hooks/canvas-halo.mjs';
import '../../canvas-attention.css';
import '../../canvas-motion.css';

const icons = { ...PANEL_ICONS, 'skills-catalog': PANEL_ICONS['phantom-skills'] };
const TerminalPanel = React.memo(function CanvasTerminal({ node, onFocus, ...props }) {
  return <TerminalPanelContent {...props} node={node} onEnlarge={() => onFocus(node.id)} />;
});
// Map shows Phantom's own card; the xterm engine mounts only in focus.
const TerminalCard = React.memo(function CanvasTerminalCard({ node, onFocus, ...props }) {
  return <TerminalCardContent {...props} node={node} onOpen={() => onFocus(node.id)} />;
});
// A card whose agent is chosen talks as a chat, on the map and in focus alike.
const ChatCard = React.memo(ChatCardContent);
const BrowserPanel = React.memo(BrowserPanelContent);
const ToolPanel = React.memo(ToolPanelContent);
const ReferencePanel = React.memo(function ReviewReference(props) {
  const review = React.useContext(ReviewContext);
  return <ReferencePanelContent {...props} {...review} />;
});
export const ReviewContext = React.createContext(null);
const NO_ACTIVITY = {};
const ENGINES = { claude: 'Claude', opencode: 'OpenCode', codex: 'Codex', agent: 'el agente' };
// Palabra y tono del header desde el pulso, con el vocabulario de sessionState.
const PANEL_WORDS = {
  attention: sessionState({ turn: true }),
  working: sessionState({ running: true }),
  finished: sessionState({ run: { phase: 'completed' } }),
  error: { tone: 'error', label: stepState('error').word },
  rest: sessionState({}),
  offline: sessionState({ connected: false }),
};
// El resumen del chat aporta palabra y acción; el pulso decide el tono para no contradecir el borde vivo.
function headerSummary(panelState, chat, offline) {
  if (offline) return { ...PANEL_WORDS.offline, offline: true, now: '', nowDetail: '', age: chat?.age || '' };
  const base = PANEL_WORDS[panelState] || PANEL_WORDS.rest;
  const own = chat && chat.tone === base.tone && panelState !== 'finished';
  return { tone: base.tone, label: own ? chat.label || base.label : base.label, now: chat?.now || '', nowDetail: chat?.nowDetail || '', age: chat?.age || '' };
}

export function ChatAlertWatcher({ node, workspaceId, api, connected, notify }) {
  const { chat } = useChat({ workspaceId, nodeId: node.id, provider: node.data.chat.provider, api, connected });
  const nodes = useMemo(() => [node], [node]);
  useSessionAlerts(nodes, NO_ACTIVITY, connected, notify, chat);
  return null;
}

// One panel on the map. Memoized: camera movement, other panels' edits and
// selection changes elsewhere must not re-render this panel or its terminal.
const CanvasNode = React.memo(function CanvasNode({ node, preview, changesActive, focusSize, anyFocused, selected, single, flash, onFlashEnd, small, compact, magnified, lod = 'full', haloStep, arrival, missionTitle, activity, chatPulse, editing, anyEditing, workspace, handlers, api, refresh, flush, notify, onOpenPanel, onChange, onRelaunch, connected, active, keyboardMode, inputBlocked, obscured, comments, commenting, commentCount }) {
  const panel = useRef(null);
  const [entering, setEntering] = useState(true);
  useEffect(() => { const timer = setTimeout(() => setEntering(false), 400); return () => clearTimeout(timer); }, []);
  useLayoutEffect(() => {
    if (!flash) return;
    panel.current.classList.remove('map-flash');
    void panel.current.offsetWidth;
    panel.current.classList.add('map-flash');
    const animation = panel.current.getAnimations({ subtree: true }).find(animation => animation.animationName === 'map-flash');
    let cancelled = false;
    const finish = () => { if (!cancelled) onFlashEnd(current => current === flash ? null : current); };
    if (animation) animation.finished.then(finish, finish);
    else finish();
    return () => { cancelled = true; };
  }, [flash, onFlashEnd]);
  const Icon = icons[node.type] || Layers, isFocused = !!focusSize;
  const geometry = isFocused ? { x: 12, y: 72, width: Math.max(320, focusSize.width - 24), height: Math.max(240, focusSize.height - 88) } : preview ? { ...node, ...preview } : node;
  const titleRef = useCallback(element => handlers.titleButton(node.id, element), [handlers, node.id]);
  const enlarge = useCallback(() => handlers.focus(node.id), [handlers, node.id]);
  const pulse = pulseState(node, activity, chatPulse?.pulse);
  const provider = node.data?.chat?.provider;
  const state = provider ? chatPulse?.state || 'rest' : ({ 'pulse-attention': 'attention', 'pulse-turn': 'attention', 'pulse-working': 'working', 'pulse-success': 'finished', 'pulse-error': 'error' }[pulse] || 'rest');
  // Terminal sin chat: la actividad del recorrido sube al header; solo hay acción en curso si trabaja o te necesita.
  const [journeySummary, setJourneySummary] = useState(null);
  const onSummary = useCallback(next => setJourneySummary(current => current?.now === next?.now && current?.nowDetail === next?.nowDetail && current?.age === next?.age ? current : next), []);
  const live = state === 'working' || state === 'attention';
  const summary = node.type === 'terminal' ? headerSummary(state, provider ? chatPulse?.summary : live && journeySummary ? { tone: PANEL_WORDS[state].tone, ...journeySummary } : journeySummary ? { tone: PANEL_WORDS[state].tone, age: journeySummary.age } : null, connected === false) : null;
  const engine = provider ? ENGINES[providerKey(provider, 'agent')] || provider : 'la terminal';
  // Nivel de zoom (canvas-lod.mjs): el lienzo reescala cabecera y cuerpo por --lod-k; revisar cambios pide la tarjeta completa.
  const level = isFocused || changesActive ? 'full' : lod;
  // Vida (Sistema v3): nada por debajo del 45 % de zoom ni en foco. El halo y la llegada de un aviso son
  // hermanos del panel en el mundo; su caja cae en la rejilla (canvas-halo.mjs) y solo cambia con el panel o el paso.
  const near = !anyFocused && (level === 'full' || level === 'mid');
  const kind = near && haloStep ? haloKind(state, { selected, dragging: !!preview }) : null;
  const lag = useMemo(() => `${haloLag(node.id)}ms`, [node.id]);
  const halo = useRef(null), haloOn = !!kind;
  useEffect(() => {
    const element = halo.current;
    if (!element) return undefined;
    const watch = new IntersectionObserver(([entry]) => { element.dataset.visible = String(entry.isIntersecting); });
    watch.observe(element);
    return () => watch.disconnect();
  }, [haloOn]);
  useEffect(() => {
    const element = panel.current;
    if (!element) return undefined;
    const watch = new IntersectionObserver(([entry]) => { element.dataset.visible = String(entry.isIntersecting); });
    watch.observe(element);
    return () => watch.disconnect();
  }, []);
  const haloArea = kind ? haloBox(geometry, haloStep) : null;
  const shock = near && haloStep && arrival ? haloBox(geometry, haloStep, SHOCK_REACH) : null;
  return <>
    {haloArea && <span ref={halo} className="canvas-halo" aria-hidden="true" data-kind={kind} style={{ left: haloArea.left, top: haloArea.top, width: haloArea.width, height: haloArea.height, '--halo-step': `${haloStep}px`, '--halo-reach': `${haloArea.reach}px`, '--life-lag': lag }} />}
    {shock && <span key={`shock-${arrival.id}`} className="canvas-shock" aria-hidden="true" data-kind={arrival.kind} style={{ left: shock.left, top: shock.top, width: shock.width, height: shock.height, '--halo-step': `${haloStep}px` }} />}
    {shock && <span key={`burst-${arrival.id}`} className="canvas-burst" aria-hidden="true" data-kind={arrival.kind} style={{ left: geometry.x, top: geometry.y, width: geometry.width, height: geometry.height }} />}
    <article ref={panel} data-node-id={node.id} data-type={node.type} data-panel-state={state} data-lod={level === 'full' ? undefined : level} aria-current={selected || undefined} data-role={node.data?.role || undefined} className={`canvas-node ${selected ? 'selected' : ''} ${single ? 'is-single' : ''} ${flash ? 'map-flash' : ''} ${entering ? 'is-entering' : ''} ${isFocused ? 'focused' : ''} ${small ? 'overview' : ''} ${compact ? 'compact' : ''} ${preview ? 'is-dragging' : ''} ${pulse}`} style={{ left: geometry.x, top: geometry.y, width: geometry.width, height: geometry.height, display: anyFocused && !isFocused ? 'none' : undefined, '--life-lag': lag }} onPointerDownCapture={e => handlers.press(e, node.id)} onClick={e => handlers.click(e, node.id)} onContextMenu={e => { if (e.target.closest('.changes-canvas-world,.changes-canvas-expanded')) return; e.preventDefault(); e.stopPropagation(); handlers.menu(node.id, e.clientX, e.clientY); }}>
    {(level === 'full' || level === 'mid') && (state === 'working' || state === 'finished') && <ActivityTrace key={state} state={state === 'working' ? 'pulse-working' : 'pulse-success'} />}
    <header className="node-header" onPointerDown={e => { if (!e.target.closest('button,input') && !anyFocused) handlers.begin(e, 'move', node); }} onDoubleClick={e => { if (!e.target.closest('button,input')) handlers.focus(isFocused ? null : node.id); }}>
      {node.type === 'terminal' ? <span className="node-glyph" data-type={node.type} data-provider={provider ? providerKey(provider, 'agent') : undefined} role="img" aria-label={`Responde ${engine}`} title={`Responde ${engine}`}>{provider ? <ProviderGlyph provider={providerKey(provider, 'agent')} size={16} /> : <Icon size={16} />}</span> : <span className="node-glyph" data-type={node.type} aria-hidden="true"><Icon size={16} /></span>}<div className="node-title">{editing ? <><input ref={handlers.renameInput} className="inline-name-input" aria-label="Nombre del panel" aria-invalid={!!editing.error} aria-describedby={editing.error ? `name-error-${node.id}` : undefined} value={editing.value} readOnly={editing.saving} onChange={e => handlers.renameChange(e.target.value)} onPointerDown={e => e.stopPropagation()} onBlur={() => handlers.renameCommit(false)} onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); handlers.renameCommit(true); } if (e.key === 'Escape') { e.preventDefault(); handlers.renameCancel(); } }} />{editing.error && <span className="inline-name-error" id={`name-error-${node.id}`} role="alert">{editing.error}</span>}</> : <button ref={titleRef} className="title-button" title="Renombrar panel" onClick={() => handlers.renameStart(node)}>{node.title}</button>}{node.data?.role === 'orchestrator' && !editing && <span className="node-role" title="Sesión orquestadora: ordena e incorpora el trabajo de las terminales">Orquestador</span>}</div>
      {node.groupId && <span className="mission-chip" title={missionTitle}>{missionTitle || 'Misión'}</span>}
      <TerminalActivityStatus key={state} session={activity} panelState={state} summary={summary} />
      <span className="node-actions">
      {node.type === 'terminal' && <button type="button" className="icon-button session-watch" aria-label="Vigilar sesión" aria-pressed={!!node.data?.watchAlerts} title={node.data?.watchAlerts ? 'Desactivar avisos de esta sesión' : 'Activar avisos de esta sesión'} onClick={() => { handlers.watchAudio(node); onChange(node.id, { data: { ...node.data, watchAlerts: !node.data?.watchAlerts } }); }}><Bell size={16} aria-hidden="true" /></button>}
      <button className="icon-button" aria-label={isFocused ? 'Volver al mapa' : 'Enfocar panel'} title={isFocused ? 'Volver al mapa' : 'Enfocar panel'} onClick={() => handlers.focus(isFocused ? null : node.id)}>{isFocused ? <ArrowLeft size={16} /> : <Maximize2 size={16} />}</button>
      <button className="icon-button" aria-label="Opciones del panel" title="Opciones del panel" onClick={e => handlers.menu(node.id, e.clientX, e.clientY)}><MoreHorizontal size={16} /></button>
      {node.type === 'terminal' && <button className="icon-button" aria-label="Cerrar terminal" title="Cerrar terminal y terminar sesión" data-panel-close onPointerDown={e => e.preventDefault()} onClick={() => handlers.closeTerminal(node)}><X size={16} /></button>}
      </span>
      {node.type === 'terminal' && !small && <ModeSwitch node={node} workspace={workspace} api={api} notify={notify} disabled={!!provider && state === 'working'} />}
    </header>
    <div className="node-body">
      {node.type === 'terminal' && node.data?.chat?.provider ? <ChatCard node={node} workspace={workspace} api={api} notify={notify} overview={small && !changesActive} lod={level} focused={isFocused} connected={connected} seen={selected || isFocused} onPulse={handlers.chatPulse} onOpen={enlarge} /> : node.type === 'terminal' ? <>
        {(!isFocused || changesActive) && <TerminalCard node={node} workspace={workspace} api={api} notify={notify} reviewOnly={isFocused} onFocus={handlers.focus} onRelaunch={onRelaunch} onSummary={onSummary} overview={small && !changesActive} lod={level} connected={connected} enabled={!anyFocused} />}
        {isFocused && <TerminalPanel node={node} workspace={workspace} api={api} refresh={refresh} flush={flush} onOpenPanel={onOpenPanel} onEnlarge={enlarge} onFocus={handlers.focus} connected={connected} active={active && keyboardMode === 'interaction'} inputBlocked={inputBlocked || keyboardMode !== 'interaction'} focusRequested={isFocused} overview={small} compact={compact} magnified={magnified} onRelaunch={onRelaunch} onSummary={onSummary} onChange={onChange} notify={notify} />}
      </> : node.type === 'browser' ? <BrowserPanel node={node} workspace={workspace} api={api} active={isFocused && keyboardMode === 'interaction'} obscured={obscured || anyEditing || keyboardMode !== 'interaction'} commenting={commenting} commentCount={commentCount} onComment={handlers.toggleComment} onFocus={handlers.focus} onChange={onChange} /> : node.type === 'reference' ? <ReferencePanel node={node} workspace={workspace} comments={comments} onChange={onChange} onOpenPanel={onOpenPanel} onOpenComment={handlers.openComment} /> : node.type === 'note' ? <textarea className="note-editor" aria-label={`Nota: ${node.title}`} value={node.data?.text || ''} placeholder="Escribe el contexto que quieres recuperar…" onChange={e => onChange(node.id, { data: { ...node.data, text: e.target.value } })} spellCheck /> : <ToolPanel node={node} workspace={workspace} api={api} refresh={refresh} onOpenPanel={onOpenPanel} notify={notify} />}
    </div>
    {!anyFocused && HANDLES.filter(handle => handle !== 'se').map(handle => <span key={handle} className="canvas-handle" data-handle={handle} aria-hidden="true" onPointerDown={e => handlers.begin(e, 'resize', node, handle)} />)}
    {!anyFocused && <button className="resize-handle" data-handle="se" aria-label="Cambiar tamaño del panel" title="Arrastra un borde o una esquina para cambiar tamaño" onPointerDown={e => handlers.begin(e, 'resize', node, 'se')} onKeyDown={e => { if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) { e.preventDefault(); const [minWidth, minHeight] = minSize(node.type); onChange(node.id, { width: Math.max(minWidth, node.width + (e.key === 'ArrowRight' ? 24 : e.key === 'ArrowLeft' ? -24 : 0)), height: Math.max(minHeight, node.height + (e.key === 'ArrowDown' ? 24 : e.key === 'ArrowUp' ? -24 : 0)) }); } }} />}
  </article></>;
});

export default CanvasNode;

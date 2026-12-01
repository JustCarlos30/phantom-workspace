import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowUp, ArrowRight, ArrowDown, X, LoaderCircle } from 'lucide-react';
const MOD = typeof navigator !== 'undefined' && /Mac/i.test(navigator.userAgentData?.platform || navigator.platform || '') ? '⌘' : 'Ctrl';
import { TerminalIcon as TerminalSquare, NoteIcon as StickyNote, LayersIcon as Layers, FitIcon as LocateFixed, SelectIcon as MousePointer2, HandIcon as Hand, MinimapIcon as MapIcon, CommentIcon as MessageCircle, MinusIcon, PlusIcon, HelpIcon } from './ShellIcons.jsx';
import Minimap from './Minimap';
import CanvasNode, { ChatAlertWatcher, ReviewContext } from './canvas/CanvasNode.jsx';
import { useInlineName } from '../hooks/useInlineName';
import { useFitDensity } from '../hooks/useFitDensity';
import { toolForKey } from '../hooks/canvas-tool-keys.mjs';
import { isEditingTarget } from '../hooks/inputOwnership';
import { COMMANDS, formatBinding } from '../hooks/workspace-commands.mjs';
import '../keyboard-navigation.css';
import '../canvas-attention.css';
import { isBlocking, offscreenLabel, panelState, offscreenTargets } from '../hooks/offscreen-attention.mjs';
import { formatCount } from '../hooks/attention-levels.mjs';
import { canScroll, hasScrollable, createWheelGesture, isDiscreteWheel, wheelZoomFactor } from '../hooks/wheelGesture';
import { Presence, PresenceGroup } from './Presence';
import { cameraTier, useCanvasCamera } from '../hooks/useCanvasCamera';
import { lodOf, lodScale } from '../hooks/canvas-lod.mjs';
import { frameFor, reframeOnResize } from '../hooks/panelFraming';
import { ChangesCanvasContext } from './ChangesCanvasContext.jsx';
import { changesLayout, changesSession } from '../hooks/changes-canvas.mjs';
import '../changes-canvas.css';
import { useSessionAlerts } from '../hooks/useSessionAlerts';
import TitiMascot from './TitiMascot.jsx';
import { CommentLayer } from './References';
import { INLINE_LIMIT, readTransfer, toBase64, visibleComments } from '../hooks/references.mjs';
import { fitCapture } from '../hooks/pageCapture';
import { gridFade, gridStep } from '../hooks/canvasGrid.js';
import { haloStep } from '../hooks/canvas-halo.mjs';
import { HANDLES, SNAP, moveBy, resizeBy } from '../hooks/canvas-snap.mjs';
import '../references.css';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const editable = isEditingTarget;
const defaultCamera = { x: 300, y: 84, zoom: 1 };
const GRID = 24;
const NAV_FIT = ['full', 'compact', 'tight'];

// The canvas bars' own label: name and shortcut, shown on hover after 400 ms or
// with focus. display: none at rest, so it never changes the density fit.
export const BarTip = ({ children, kbd, end = false }) => <span className={`bar-tip${end ? ' bar-tip--end' : ''}`} role="tooltip">{children}{kbd && <kbd>{kbd}</kbd>}</span>;

// ← → Inicio Fin walk a bar, as role="toolbar" asks. Menus inside it keep their own keys.
export function roveToolbar(event) {
  const step = { ArrowRight: 1, ArrowLeft: -1, Home: 0, End: 0 }[event.key];
  if (step === undefined || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const items = [...event.currentTarget.querySelectorAll('button:not(:disabled)')].filter(el => !el.closest('[role="menu"]') && el.getClientRects().length);
  const at = items.indexOf(document.activeElement);
  if (at < 0) return;
  event.preventDefault();
  (event.key === 'Home' ? items[0] : event.key === 'End' ? items.at(-1) : items[(at + step + items.length) % items.length]).focus();
}
// Text only stays sharp when the world lands on whole device pixels.
const snap = value => { const ratio = window.devicePixelRatio || 1; return Math.round(value * ratio) / ratio; };
export const ZONE_COLORS = ['iris', 'mint', 'amber', 'rose', 'slate'];
const inside = (n, z) => n.x >= z.x && n.y >= z.y && n.x + n.width <= z.x + z.width && n.y + n.height <= z.y + z.height;
// A brand-new workspace starts at the host origin, which now sits under the floating rail.
const initialCamera = camera => !camera || (camera.x === 0 && camera.y === 0 && camera.zoom === 1) ? defaultCamera : camera;
const readMinimap = () => { try { return localStorage.getItem('phantom.minimap') !== 'off'; } catch { return true; } };
const readMagnet = () => { try { return localStorage.getItem('phantom.magnet') !== 'off'; } catch { return true; } };
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
// The dot grid lives in world space: it pans and scales with the camera and
// doubles its spacing when dots would get too dense, like Figma or Miro.
// The only elements that read --map-label-scale and --overview-scale.
const LABEL_SCALED = '.node-header, .zone-label';
const OVERVIEW_SCALED = '.comment-anchor, .canvas-node.overview';
// k of the zoom rule (canvas-lod.mjs): only panels below the full level read --lod-k.
const LOD_SCALED = '.canvas-node[data-lod]';
function gridStyle(camera) {
  const step = gridStep(GRID, camera.zoom), fade = gridFade(camera.zoom);
  return { '--grid-size': `${step}px`, '--grid-x': `${camera.x}px`, '--grid-y': `${camera.y}px`, '--grid-major': `${step * 4}px`, '--grid-fade-minor': String(fade.minor), '--grid-fade-major': String(fade.major) };
}
const sameIds = (a, b) => a.length === b.length && a.every((id, index) => id === b[index]);
const NO_COMMENTS = [];
const rememberFocus = element => ({ element, label: element?.getAttribute('aria-label'), path: element?.getAttribute('data-path') });
function returnFocus(saved, host, fallback) {
  const target = saved?.element?.isConnected && saved.element.checkVisibility() ? saved.element
    : [...(host?.querySelectorAll('[aria-label],[data-path]') || [])].find(el => saved?.path ? el.getAttribute('data-path') === saved.path : saved?.label && el.getAttribute('aria-label') === saved.label);
  (target || host?.querySelector('[role="dialog"]') || fallback)?.focus({ preventScroll: true });
}
const EDGE_ARROWS = { top: ArrowUp, right: ArrowRight, bottom: ArrowDown, left: ArrowLeft };
// Control-layer marks for blocking sessions outside the viewport, one per edge.
// Arrow and the nearest session's title, truncated; «+N» for the rest on that edge.
function OffscreenMarks({ marks, nodes, onJump }) {
  return marks.map(mark => {
    const Arrow = EDGE_ARROWS[mark.edge], title = nodes.find(n => n.id === mark.nearestId)?.title || '', label = offscreenLabel(mark.edge, mark.count, title);
    return <button key={mark.edge} type="button" className="canvas-offscreen-mark" data-edge={mark.edge} style={{ left: mark.x, top: mark.y }} aria-label={label} title={label} onClick={() => onJump(mark.nearestId)}><Arrow size={16} aria-hidden="true" /><span className="offscreen-title" aria-hidden="true">{title || formatCount(mark.count)}</span>{title && mark.count > 1 && <span className="offscreen-more" aria-hidden="true">+{formatCount(mark.count - 1)}</span>}</button>;
  });
}

export default function Canvas({ workspace, api, refresh, notify, onOpenPanel, onChange, onCamera, focused, onFocus, selected, onSelect, keyboardMode = 'navigation', onKeyboardMode, focusRequest, bindings, onShortcuts, obscured, inputBlocked, navigationBlocked, onMenu, onRelaunch, onCloseTerminal, fitRequest, jumpRequest, connection, renameRequest, flush, registerBeforeFlush, terminalActivity = {}, spaceId = null, showCharacter = false }) {
  const navFit = useFitDensity(NAV_FIT);
  const root = useRef(null);
  const stage = useRef(null);
  const world = useRef(null);
  // The navigation reserves its natural width on the shelf (--nav-width) and rises above the dock only under 900px of free canvas.
  const navShelf = useCallback(node => {
    const cleanup = navFit(node);
    const shell = node?.closest('.app-shell');
    if (!shell) return cleanup;
    const free = stage.current || shell.querySelector('.canvas-stage');
    const measure = () => {
      shell.style.setProperty('--nav-width', `${node.offsetWidth}px`);
      shell.toggleAttribute('data-nav-lift', !!free && free.clientWidth < 900);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    if (free) observer.observe(free);
    measure();
    return () => { cleanup?.(); observer.disconnect(); shell.style.removeProperty('--nav-width'); shell.removeAttribute('data-nav-lift'); };
  }, [navFit]);
  const [changesHost, setChangesHost] = useState(null), [expandedHost, setExpandedHost] = useState(null);
  const [changes, setChanges] = useState(null), changesRef = useRef(null);
  const changesFocusFrame = useRef(null), returningChangesFocus = useRef(false);
  const changesScope = JSON.stringify([workspace.id, workspace.path, workspace.canonicalPath, spaceId]);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (returningChangesFocus.current || changesRef.current) return;
      if (root.current?.closest('[inert]') || [...document.querySelectorAll('[role="dialog"][aria-modal="true"]')].some(dialog => !dialog.closest('[inert]'))) return;
      if (!focused || keyboardMode !== 'interaction') { root.current?.focus({ preventScroll: true }); return; }
      const panel = root.current?.querySelector(`[data-node-id="${CSS.escape(focused)}"]`);
      if (panel?.dataset.type === 'terminal') { panel.querySelector('.xterm-helper-textarea,.pc-field textarea')?.focus({ preventScroll: true }); return; }
      (panel?.querySelector('.node-body input,.node-body textarea,.node-body [contenteditable="true"]') ?? panel?.querySelector('.node-header button'))?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [focusRequest, focused]);
  const zoomLabel = useRef(null);
  const gesture = useRef(null);
  const wheelGesture = useRef(null);
  if (!wheelGesture.current) wheelGesture.current = createWheelGesture();
  const gestureFrame = useRef(null);
  const finishRef = useRef(null);
  const handledJump = useRef(new WeakSet());
  const [flash, setFlash] = useState(null);
  // The panel most recently framed: a stage resize right after a jump (the
  // sidebar or list closing) re-frames it instead of drifting off target.
  const framed = useRef(null);
  const lastPress = useRef(null);
  const [frameRequest, setFrameRequest] = useState(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [preview, setPreview] = useState({});
  const [chatPulses, setChatPulses] = useState({});
  const titleButtons = useRef(new Map());
  const rename = useInlineName({ stage: (id, title) => onChange(id, { title }), flush, registerBeforeFlush });
  const [panning, setPanning] = useState(false);
  const [tool, setTool] = useState('select');
  const [spaceHeld, setSpaceHeld] = useState(false);
  const space = useRef(false);
  const [marquee, setMarquee] = useState(null);
  const [navigationMenu, setNavigationMenu] = useState(null);
  const keyboardHelp = useMemo(() => {
    const groups = new Map();
    for (const command of COMMANDS) {
      const binding = bindings?.[command.id] === undefined ? command.defaultBinding : bindings[command.id];
      if (!binding) continue;
      if (!groups.has(command.group)) groups.set(command.group, []);
      groups.get(command.group).push({ ...command, binding });
    }
    return [...groups];
  }, [bindings]);
  const previewRef = useRef({});
  // Board: where the pointer last was (a paste lands there), the comment being
  // written, the open thread and how many references are still arriving.
  const pointer = useRef(null);
  // Linux pastes the primary selection on middle click; the middle button pans here, so swallow it.
  const middleAt = useRef(0);
  const blockMiddle = e => { if (e.button === 1) { middleAt.current = Date.now(); e.preventDefault(); } };
  const [draft, setDraft] = useState(null);
  const [openComment, setOpenComment] = useState(null);
  const [importing, setImporting] = useState(0);
  const [dataDir, setDataDir] = useState('');
  useEffect(() => { let alive = true; api('desktop.info').then(info => { if (alive) setDataDir(info?.dataDir || ''); }, () => {}); return () => { alive = false; }; }, [api]);
  const inertia = useRef(null);
  const [minimap, setMinimap] = useState(readMinimap);
  const toggleMinimap = () => setMinimap(on => { try { localStorage.setItem('phantom.minimap', on ? 'off' : 'on'); } catch { /* per-viewer preference only */ } return !on; });
  // Imán: rejilla de 8 px y guías al mover o redimensionar. Alt lo suelta durante el gesto.
  const [magnet, setMagnet] = useState(readMagnet);
  const toggleMagnet = () => setMagnet(on => { try { localStorage.setItem('phantom.magnet', on ? 'off' : 'on'); } catch { /* per-viewer preference only */ } return !on; });
  // Guías y etiqueta de medida del gesto en curso, en coordenadas del mundo.
  const [alive, setAlive] = useState(() => { try { return localStorage.getItem('phantom.alive') !== 'off'; } catch { return true; } });
  const toggleAlive = () => setAlive(on => { try { localStorage.setItem('phantom.alive', on ? 'off' : 'on'); } catch { /* per-viewer preference only */ } return !on; });
  const [snapView, setSnapView] = useState(null);
  const cancelRef = useRef(null);
  const stopInertia = useCallback(() => { cancelAnimationFrame(inertia.current); inertia.current = null; }, []);
  useEffect(() => {
    window.addEventListener('blur', stopInertia);
    return () => { window.removeEventListener('blur', stopInertia); stopInertia(); };
  }, [stopInertia]);
  const nodes = useMemo(() => (workspace.nodes || []).filter(n => !n.data?.hidden && !n.hidden).sort((a, b) => Number(b.type === 'zone') - Number(a.type === 'zone')), [workspace.nodes]);
  const connected = !connection || connection.status === 'connected';
  // Llegada de un aviso de una sesión vigilada: el panel lanza un aro y una onda, y su rectángulo del minimapa late, una vez.
  const [arrivals, setArrivals] = useState({}), arrivalSerial = useRef(0);
  const alertNotify = useCallback((text, kind, notice) => {
    if (text && notice?.nodeId && notice.state) {
      const id = ++arrivalSerial.current, nodeId = notice.nodeId;
      setArrivals(all => ({ ...all, [nodeId]: { id, kind: notice.state } }));
      setTimeout(() => setArrivals(all => { if (all[nodeId]?.id !== id) return all; const { [nodeId]: _, ...rest } = all; return rest; }), 1200);
    }
    return notify?.(text, kind, notice);
  }, [notify]);
  const watchAudio = useSessionAlerts(nodes, terminalActivity, connected, alertNotify);
  // Terminals and browsers only read these fields; a stable object keeps
  // edits to other panels from re-rendering every terminal.
  const panelWorkspace = useMemo(() => ({ id: workspace.id, path: workspace.path, canonicalPath: workspace.canonicalPath, missions: workspace.missions }), [workspace.id, workspace.path, workspace.canonicalPath, workspace.missions]);
  const focusedRef = useRef(focused); focusedRef.current = focused;
  // Camera frames are painted straight to the DOM. React re-renders the map
  // only when the zoom tier changes or navigation settles.
  const minimapFrame = useRef(null);
  // The camera's styles are owned here, never by a React style prop, so the
  // cache below always matches the DOM. Only values that changed are written. A write that changes nothing still
  // costs: a custom property re-inherits through every panel, and replacing
  // the zoom label's text node re-evaluates the :has() rules on the shell,
  // which restyles the whole tree on every frame of a pan.
  const painted = useRef({});
  const paintCamera = useCallback((c, settled = false) => {
    minimapFrame.current?.(c);
    const last = painted.current;
    const put = (el, slot, key, value) => { if (last[slot] === el && last[key] === value) return; last[key] = value; el.style.setProperty(key, value); };
    const el = world.current;
    if (el) {
      const unfocused = !focusedRef.current;
      const transform = unfocused ? `translate(${snap(c.x)}px, ${snap(c.y)}px) scale(${c.zoom})` : 'none';
      if (last.world !== el || last.transform !== transform) { last.transform = transform; el.style.transform = transform; }
      // Both scales change on every frame of a zoom. Written on the world they
      // would re-inherit through each panel's whole subtree, so a frame writes
      // them on the few elements that read them. The world only catches up
      // once React renders (settle, tier change), for elements mounted later.
      const labelScale = unfocused ? String(Math.min(2.4, Math.max(1, 1 / c.zoom))) : '1', overview = unfocused ? String(1 / c.zoom) : '1';
      // Each scale goes to its own readers: at 100% and above the label scale
      // is constant, so a zoom there touches no header at all.
      if (last.world !== el || last.labelScale !== labelScale) {
        last.labelScale = labelScale;
        for (const target of el.querySelectorAll(LABEL_SCALED)) target.style.setProperty('--map-label-scale', labelScale);
      }
      if (last.world !== el || last.overview !== overview) {
        last.overview = overview;
        for (const target of el.querySelectorAll(OVERVIEW_SCALED)) target.style.setProperty('--overview-scale', overview);
      }
      const k = unfocused ? String(lodScale(c.zoom)) : '1';
      if (last.world !== el || last.k !== k) {
        last.k = k;
        for (const target of el.querySelectorAll(LOD_SCALED)) target.style.setProperty('--lod-k', k);
      }
      if (settled) {
        put(el, 'world', '--map-label-scale', labelScale);
        put(el, 'world', '--overview-scale', overview);
        put(el, 'world', '--lod-k', k);
        // A card that left the overview keeps no scale of its own.
        for (const card of el.querySelectorAll('.canvas-node:not(.overview)')) { card.style.removeProperty('--map-label-scale'); card.style.removeProperty('--overview-scale'); }
        // The world's k rules every panel once settled, including one that gains data-lod later.
        for (const card of el.querySelectorAll('.canvas-node')) card.style.removeProperty('--lod-k');
      }
      last.world = el;
    }
    if (root.current) {
      for (const [key, value] of Object.entries(gridStyle({ ...c, x: c.x + (stage.current?.offsetLeft || 0) }))) put(root.current, 'root', key, value);
      last.root = root.current;
    }
    const label = zoomLabel.current, percent = `${Math.round(c.zoom * 100)}`;
    if (label && (last.label !== label || last.percent !== percent)) {
      last.label = label; last.percent = percent;
      // Mutate the existing text node: inserting a new one is what :has() sees.
      if (label.firstChild?.nodeType === 3 && label.childNodes.length === 1) label.firstChild.data = percent; else label.textContent = percent;
      label.parentElement?.setAttribute('aria-label', `Zoom ${percent}%. Opciones de zoom`);
    }
  }, []);
  const commitCamera = useCallback(next => onCamera(next, workspace.id, spaceId), [onCamera, workspace.id, spaceId]);
  const { camera, cameraRef, updateCamera, navigate: navigateCamera, flushCamera: settleCamera } = useCanvasCamera(initialCamera(workspace.camera), commitCamera, paintCamera);
  const navigate = useCallback(next => { stopInertia(); navigateCamera(next); }, [stopInertia, navigateCamera]);
  const flushCamera = useCallback(() => { stopInertia(); settleCamera(); }, [stopInertia, settleCamera]);
  // Runs every render: card class changes (e.g. changesActive leaving overview) aren't in any dep list and would leave stale scales.
  useLayoutEffect(() => { paintCamera(cameraRef.current, true); });
  useEffect(() => registerBeforeFlush?.(flushCamera), [registerBeforeFlush, flushCamera]);
  useEffect(() => { wheelGesture.current.reset(); }, [focused]);
  // See studio.css: a layer while panning, never across a zoom change. An
  // attribute, not a class, so React's className updates cannot drop it.
  const settle = useRef(null), seenCamera = useRef(camera);
  useEffect(() => {
    const previous = seenCamera.current; seenCamera.current = camera;
    const el = root.current; if (!el || previous === camera) return;
    clearTimeout(settle.current);
    if (previous.zoom !== camera.zoom) { delete el.dataset.sliding; return; }
    el.dataset.sliding = '';
    settle.current = setTimeout(() => { delete el.dataset.sliding; }, 160);
  }, [camera]);
  useEffect(() => () => clearTimeout(settle.current), []);
  const live = useRef({ camera, nodes, selected, focused }); live.current = { camera, nodes, selected, focused };
  useEffect(() => {
    if (!navigationMenu) return;
    const outside = e => { if (!e.target.closest('.canvas-navigation,.canvas-popover,.agent-editor')) setNavigationMenu(null); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [navigationMenu]);
  useEffect(() => {
    const node = live.current.nodes.find(n => n.id === renameRequest?.id);
    if (node) rename.start(node.id, node.title, () => titleButtons.current.get(node.id));
  }, [renameRequest]);
  useEffect(() => { const obs = new ResizeObserver(([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height })); if (stage.current) obs.observe(stage.current); return () => obs.disconnect(); }, []);
  useLayoutEffect(() => {
    const rect = stage.current?.getBoundingClientRect();
    if (rect) setSize(current => current.width === rect.width && current.height === rect.height ? current : { width: rect.width, height: rect.height });
  }, [focused]);
  // The stage excludes the bottom chrome shelf. Frame within its actual bounds.
  const safeArea = useCallback(() => {
    const canvas = stage.current?.getBoundingClientRect(), area = { left: 0, right: 0, top: 72, bottom: 16 };
    if (!canvas) return area;
    const rail = document.querySelector('.project-rail')?.getBoundingClientRect();
    if (rail && rail.height > 96) area.left = clamp(rail.right - canvas.left, 0, canvas.width / 2);
    const inspector = document.querySelector('.inspector-host')?.getBoundingClientRect();
    if (inspector) area.right = clamp(canvas.right - inspector.left, 0, canvas.width / 2);
    return area;
  }, []);
  // Camera that centers one panel inside the visible (unobstructed) stage.
  const frameCamera = useCallback((id, view = size, zoom) => {
    const found = live.current.nodes.find(n => n.id === id); if (!found) return null;
    return frameFor(found, safeArea(), view, zoom);
  }, [size, safeArea]);
  const changesNode = nodes.find(n => n.id === changes?.id);
  const changesIdentity = JSON.stringify(nodes.filter(n => n.type === 'terminal').map(n => [n.id, changesSession(n)]));
  const currentChanges = changes?.scope === changesScope && changesNode && changes.session === changesSession(changesNode) ? changes : null;
  changesRef.current = currentChanges;
  // Measured once per render; the rail and inspector live outside this tree.
  const area = safeArea();
  const changesPlacement = currentChanges ? changesLayout(changesNode, preview[changesNode.id], area, size)?.placement || null : null;
  const changesLive = useRef(null);
  changesLive.current = { scope: changesScope, identity: changesIdentity, nodes, size, focused, selected, onFocus, onSelect };
  const saveChanges = useCallback(next => { changesRef.current = next; setChanges(next); }, []);
  const focusChanges = useCallback((saved, expanded = false) => {
    cancelAnimationFrame(changesFocusFrame.current);
    returningChangesFocus.current = true;
    changesFocusFrame.current = requestAnimationFrame(() => {
      returnFocus(saved, expanded ? expandedHost : changesHost, root.current);
      changesFocusFrame.current = requestAnimationFrame(() => { returningChangesFocus.current = false; });
    });
  }, [changesHost, expandedHost]);
  const restoreChangesView = useCallback(snapshot => {
    framed.current = null;
    stopInertia();
    updateCamera({ ...snapshot.camera });
    settleCamera();
    changesLive.current.onFocus(snapshot.focused);
    changesLive.current.onSelect(snapshot.selected);
  }, [stopInertia, updateCamera, settleCamera]);
  const openChanges = useCallback(id => {
    const current = changesLive.current;
    if (!current || current.scope !== changesScope || current.identity !== changesIdentity || changesRef.current?.id === id) return;
    const node = current.nodes.find(n => n.id === id && n.type === 'terminal' && n.data?.worktree?.path);
    if (!node || (current.focused && current.focused !== id)) return;
    const layout = changesLayout(node, previewRef.current[id], safeArea(), current.size);
    if (!layout) return;
    flushCamera();
    const before = changesRef.current?.before || { camera: { ...cameraRef.current }, focused: current.focused, selected: [...current.selected], focus: rememberFocus(document.activeElement) };
    const expanded = !!current.focused || layout.expanded;
    const expandedBefore = expanded ? { camera: { ...cameraRef.current }, focused: current.focused, selected: [...current.selected], focus: rememberFocus(document.activeElement) } : null;
    framed.current = null;
    saveChanges({ id, scope: current.scope, session: changesSession(node), expanded, before, expandedBefore });
    if (!expanded) navigate(layout.camera);
    focusChanges(null, expanded);
  }, [changesScope, changesIdentity, safeArea, flushCamera, cameraRef, saveChanges, navigate, focusChanges]);
  const closeChanges = useCallback(id => {
    const current = changesRef.current;
    if (!current || current.scope !== changesScope || changesLive.current?.identity !== changesIdentity || current.id !== id) return;
    saveChanges(null);
    restoreChangesView(current.before);
    focusChanges(current.before.focus);
  }, [changesScope, changesIdentity, saveChanges, restoreChangesView, focusChanges]);
  const expandChanges = useCallback(id => {
    const current = changesRef.current, live = changesLive.current;
    if (!current || current.scope !== changesScope || live?.identity !== changesIdentity || current.id !== id || current.expanded) return;
    flushCamera();
    const expandedBefore = { camera: { ...cameraRef.current }, focused: live.focused, selected: [...live.selected], focus: rememberFocus(document.activeElement) };
    saveChanges({ ...current, expanded: true, expandedBefore });
    focusChanges(null, true);
  }, [changesScope, changesIdentity, flushCamera, cameraRef, saveChanges, focusChanges]);
  const restoreChanges = useCallback(id => {
    const current = changesRef.current;
    if (!current || current.scope !== changesScope || changesLive.current?.identity !== changesIdentity || current.id !== id || !current.expanded) return;
    const snapshot = current.expandedBefore;
    saveChanges({ ...current, expanded: false, expandedBefore: null });
    restoreChangesView(snapshot);
    focusChanges(snapshot.focus);
  }, [changesScope, changesIdentity, saveChanges, restoreChangesView, focusChanges]);
  const previousChangesView = useRef({ focused, size });
  useLayoutEffect(() => {
    const previous = previousChangesView.current; previousChangesView.current = { focused, size };
    if (changes && !currentChanges) {
      saveChanges(null);
      cancelAnimationFrame(changesFocusFrame.current);
      returningChangesFocus.current = false;
      if (changes.scope === changesScope) root.current?.focus({ preventScroll: true });
      return;
    }
    if (!currentChanges) return;
    if (focused && focused !== currentChanges.id) {
      saveChanges(null);
      cancelAnimationFrame(changesFocusFrame.current);
      returningChangesFocus.current = false;
      return;
    }
    const changedView = previous.focused !== focused || previous.size.width !== size.width || previous.size.height !== size.height;
    if (!currentChanges.expanded && changedView && (focused || changesLayout(changesNode, previewRef.current[changesNode.id], safeArea(), size)?.expanded)) {
      expandChanges(currentChanges.id);
      if (focused !== previous.focused && changesRef.current?.expandedBefore) changesRef.current.expandedBefore.focused = previous.focused;
    }
  }, [changes, currentChanges, changesScope, changesNode, size, focused, safeArea, saveChanges, expandChanges]);
  useEffect(() => () => {
    cancelAnimationFrame(changesFocusFrame.current);
    changesRef.current = null;
    changesLive.current = null;
  }, []);
  const changesContext = useMemo(() => ({ host: changesHost, expandedHost, activeId: currentChanges?.id || null, expandedId: currentChanges?.expanded ? currentChanges.id : null, placement: changesPlacement, open: openChanges, close: closeChanges, expand: expandChanges, restore: restoreChanges }), [changesHost, expandedHost, currentChanges, changesPlacement, openChanges, closeChanges, expandChanges, restoreChanges]);
  const fit = useCallback((selectionOnly = false) => {
    const targets = selectionOnly === true ? nodes.filter(n => selected.includes(n.id)) : nodes;
    if (!targets.length) { if (!selectionOnly) navigate(defaultCamera); return; }
    const left = Math.min(...targets.map(n => n.x)), top = Math.min(...targets.map(n => n.y - (n.type === 'zone' ? 44 : 0)));
    const right = Math.max(...targets.map(n => n.x + n.width)), bottom = Math.max(...targets.map(n => n.y + n.height));
    const a = safeArea(), w = Math.max(160, size.width - a.left - a.right), h = Math.max(120, size.height - a.top - a.bottom);
    const zoom = clamp(Math.min((w - 64) / (right - left), (h - 32) / (bottom - top)), .15, 1);
    navigate({ x: a.left + (w - (right - left) * zoom) / 2 - left * zoom, y: a.top + (h - (bottom - top) * zoom) / 2 - top * zoom, zoom });
  }, [nodes, selected, size, navigate, safeArea]);
  const fitRef = useRef(fit); fitRef.current = fit;
  const mapSize = useRef(null);
  useEffect(() => {
    if (focused || !size.width || !size.height) return;
    // Rail/focus transitions produce intermediate widths. Only reframe the
    // settled stage, so a round trip through focus keeps the map camera.
    const scheduled = cameraRef.current;
    const timer = setTimeout(() => {
      if (changesRef.current) return;
      const measured = stage.current?.getBoundingClientRect();
      // Native UI zoom can round the DOM rect and ResizeObserver's content
      // rect differently. Subpixel noise must not suppress every reframe;
      // still reject a stage that has actually resized since this callback.
      if (!measured || Math.abs(measured.width - size.width) > .5 || Math.abs(measured.height - size.height) > .5) return;
      const previous = mapSize.current;
      if (previous?.width === size.width && previous?.height === size.height) return;
      mapSize.current = size;
      // Deliberate input or navigation during the settle window owns the camera.
      if (cameraRef.current !== scheduled) return;
      if (framed.current && performance.now() - framed.current.at < 1500) {
        const next = frameCamera(framed.current.id, size);
        if (next) { navigate(next); return; }
      }
      const c = cameraRef.current, a = safeArea();
      // Resize only the view, never persisted panel geometry. Leave deliberate
      // offscreen panels alone; bring previously visible work clear of the shelf.
      const visible = nodes.filter(n => n.type !== 'zone' && n.x * c.zoom + c.x < size.width - a.right && (n.x + n.width) * c.zoom + c.x > a.left && n.y * c.zoom + c.y < (previous?.height || size.height) && (n.y + n.height) * c.zoom + c.y > a.top);
      if (!visible.length) return;
      const left = Math.min(...visible.map(n => n.x)), top = Math.min(...visible.map(n => n.y));
      const right = Math.max(...visible.map(n => n.x + n.width)), bottom = Math.max(...visible.map(n => n.y + n.height));
      const next = reframeOnResize(c, { left, top, right, bottom }, a, size);
      if (next) updateCamera(next);
    }, 260);
    return () => clearTimeout(timer);
  }, [size, focused, nodes, cameraRef, safeArea, updateCamera, frameCamera, navigate]);
  const clipped = panel => {
    const r = panel.getBoundingClientRect(), view = stage.current.getBoundingClientRect(), a = safeArea();
    return r.left < view.left + a.left || r.right > view.right - a.right || r.top < view.top + a.top || r.bottom > view.bottom - a.bottom;
  };
  const handledFit = useRef(fitRequest);
  useEffect(() => {
    if (handledFit.current === fitRequest || !size.width || !size.height || focused) return;
    handledFit.current = fitRequest;
    framed.current = null;
    fitRef.current();
  }, [fitRequest, size, focused]);
  // A jump can arrive before the stage is measured, before a hidden panel is
  // revealed, or while focus mode is closing. Keep it pending until it can
  // land, instead of framing against a zero-sized stage and dropping it.
  useEffect(() => {
    if (focused) return;
    for (const request of [jumpRequest, frameRequest]) {
      if (!request?.id || handledJump.current.has(request)) continue;
      if (!size.width || !size.height) continue;
      const next = frameCamera(request.id, size, request.keepZoom ? cameraRef.current.zoom : undefined); if (!next) continue;
      handledJump.current.add(request);
      framed.current = { id: request.id, at: performance.now() };
      stopInertia();
      navigate(next);
      if (request === jumpRequest && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        setFlash(request);
      }
    }
  }, [jumpRequest, frameRequest, frameCamera, focused, nodes, navigate, stopInertia, size, cameraRef]);
  const zoomAt = useCallback((zoom, x = size.width / 2, y = size.height / 2, smooth = true) => {
    const old = cameraRef.current, next = clamp(zoom, .15, 1.8);
    (smooth ? navigate : updateCamera)({ x: x - (x - old.x) * next / old.zoom, y: y - (y - old.y) * next / old.zoom, zoom: next });
  }, [navigate, updateCamera, size, cameraRef]);
  useEffect(() => {
    const el = root.current;
    const wheel = e => {
      if (e.target.closest('.changes-canvas-world,.changes-canvas-expanded')) return;
      if (navigationBlocked || live.current.focused) return;
      const zooming = e.ctrlKey || e.metaKey || e.altKey;
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? size.height : 1;
      const dx = e.deltaX * unit, dy = e.deltaY * unit;
      const nodeBody = e.target.closest('.node-body');
      const bodyId = nodeBody?.closest('[data-node-id]')?.dataset.nodeId;
      const terminal = e.target.closest('.terminal-host');
      const terminalId = terminal?.closest('[data-node-id]')?.dataset.nodeId;
      const bodyCanScroll = !!nodeBody && canScroll(e.target, dx, dy, nodeBody);
      const route = wheelGesture.current.route({
        zooming,
        overCanvasChrome: !!e.target.closest('.canvas-navigation,.canvas-popover,.agent-editor'),
        overTerminal: !!terminal,
        terminalActive: !!terminalId && live.current.selected.includes(terminalId),
        overMinimap: !!e.target.closest('.canvas-minimap'),
        overBody: !!nodeBody,
        bodyActive: !!bodyId && live.current.selected.includes(bodyId),
        bodyCanScroll,
        bodyScrollable: !!nodeBody && hasScrollable(e.target, dx, dy, nodeBody),
      });
      if (route === 'element' && nodeBody && !bodyCanScroll) e.preventDefault();
      if (route !== 'canvas') return;
      stopInertia();
      e.preventDefault();
      if (zooming) e.stopPropagation();
      const r = stage.current.getBoundingClientRect();
      if (zooming) zoomAt(cameraRef.current.zoom * wheelZoomFactor(dy, { discrete: isDiscreteWheel(e), pinch: e.ctrlKey }), e.clientX - r.left, e.clientY - r.top, false);
      else updateCamera({ ...cameraRef.current, x: cameraRef.current.x - (e.shiftKey && !dx ? dy : dx), y: cameraRef.current.y - (e.shiftKey && !dx ? 0 : dy) });
    };
    el?.addEventListener('wheel', wheel, { passive: false, capture: true }); return () => el?.removeEventListener('wheel', wheel, true);
  }, [updateCamera, zoomAt, navigationBlocked, size.height, stopInertia]);
  useEffect(() => {
    const key = e => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229 || e.getModifierState?.('AltGraph') || inputBlocked || !root.current?.contains(e.target)) return;
      // Esc durante un gesto lo deshace: paneles, selección y cámara como al empezar.
      if (e.key === 'Escape' && cancelRef.current?.()) { e.preventDefault(); return; }
      if (editable(e.target)) return;
      if (e.key === 'Escape' && (navigationBlocked || obscured)) return;
      if (e.key === 'Escape' && navigationMenu) { e.preventDefault(); setNavigationMenu(null); return; }
      if (e.target.closest('button,.canvas-popover')) return;
      if (e.key === 'Escape' && (draft || openComment || tool === 'comment')) { e.preventDefault(); setDraft(null); setOpenComment(null); setTool('select'); return; }
      if (e.key === 'Escape') { e.preventDefault(); setNavigationMenu(null); if (focused) onFocus(null); else onSelect([]); return; }
      const next = toolForKey(e, { tool, focused: !!focused });
      if (next) { setTool(next); if (e.key.toLowerCase() !== 'h') return; }
      // Las flechas solas eligen vecino (modo navegación); Alt + flechas mueve la selección 8 px, con Mayús 24 px.
      if (ARROWS[e.key] && e.altKey && !e.ctrlKey && !e.metaKey && !focused && selected.length && !gesture.current) {
        e.preventDefault();
        const [ax, ay] = ARROWS[e.key], distance = e.shiftKey ? GRID : SNAP, carried = moving(selected);
        for (const n of nodes) if (carried.has(n.id)) onChange(n.id, { x: n.x + ax * distance, y: n.y + ay * distance });
        return;
      }
      if (focused || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'Space') { e.preventDefault(); space.current = true; setSpaceHeld(true); }
      if (e.key === '+' || e.key === '=') { e.preventDefault(); zoomAt(cameraRef.current.zoom * 1.2); }
      if (e.key === '-') { e.preventDefault(); zoomAt(cameraRef.current.zoom / 1.2); }
      if (e.key === '1') { e.preventDefault(); zoomAt(1); }
      if (e.key === '2') { e.preventDefault(); fitRef.current(true); }
      if (e.key === '?') setNavigationMenu(menu => menu === 'help' ? null : 'help');
      if ((e.key === 'Delete' || e.key === 'Backspace') && selected[0]) { e.preventDefault(); const r = stage.current.getBoundingClientRect(); onMenu(selected[0], r.x + size.width / 2, r.y + 100); }
      if (e.key === 'Tab' && e.target === root.current && nodes.length) { e.preventDefault(); const index = nodes.findIndex(n => n.id === selected[0]); const n = nodes[(index + (e.shiftKey ? nodes.length - 1 : 1)) % nodes.length]; onSelect([n.id]); }
    };
    const release = e => { if (!e || e.type === 'blur' || e.code === 'Space') { space.current = false; setSpaceHeld(false); } if (e?.type === 'blur') finishRef.current?.(); };
    window.addEventListener('keydown', key); window.addEventListener('keyup', release); window.addEventListener('blur', release);
    return () => { window.removeEventListener('keydown', key); window.removeEventListener('keyup', release); window.removeEventListener('blur', release); };
  }, [focused, selected, nodes, onFocus, onSelect, onChange, inputBlocked, navigationBlocked, obscured, onMenu, size, zoomAt, navigationMenu, draft, openComment, tool]);
  // Moving a zone carries every panel that lies fully inside it.
  const moving = ids => {
    const set = new Set(ids);
    for (const z of nodes) if (set.has(z.id) && z.type === 'zone') for (const n of nodes) if (n.id !== z.id && inside(n, z)) set.add(n.id);
    return set;
  };
  const begin = (e, kind, node, handle = 'se') => {
    if (e.button !== 0 && e.button !== 1) return;
    if (inputBlocked || focused || e.target.closest('.agent-editor')) return;
    wheelGesture.current.reset();
    e.preventDefault(); e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId);
    stopInertia();
    const ids = node && selected.includes(node.id) ? selected : node ? [node.id] : [];
    if (node) onSelect(e.shiftKey ? [...new Set([...selected, node.id])] : ids);
    else if (kind !== 'pan' && !e.shiftKey) onSelect([]);
    root.current.focus({ preventScroll: true });
    setNavigationMenu(null);
    const carried = moving(ids);
    // Lo que no se mueve atrae: paneles quietos, no zonas.
    const others = kind === 'move' || kind === 'resize' ? nodes.filter(n => n.type !== 'zone' && (kind === 'resize' ? n.id !== node.id : !carried.has(n.id))) : [];
    gesture.current = { kind, handle, startX: e.clientX, startY: e.clientY, camera: { ...cameraRef.current }, originals: nodes.filter(n => carried.has(n.id)).map(n => ({ ...n })), others, node, selection: e.shiftKey ? selected : [], before: selected, target: e.currentTarget, pointerId: e.pointerId, last: null, samples: [{ x: e.clientX, y: e.clientY, t: performance.now() }] };
    if (kind === 'pan') setPanning(true);
  };
  const worldPoint = (clientX, clientY) => { const r = stage.current.getBoundingClientRect(), c = cameraRef.current; return { x: (clientX - r.left - c.x) / c.zoom, y: (clientY - r.top - c.y) / c.zoom }; };
  // A paste or drop becomes panels: files and image URLs as references, links
  // as link cards, anything else as a note. Each lands where the pointer is.
  const addItems = async (items, point) => {
    const made = [], place = { center: true, ...(spaceId ? { spaceId } : {}) };
    setImporting(n => n + items.length);
    for (const [index, item] of items.entries()) {
      const at = { ...place, x: Math.round(point.x + index * 32), y: Math.round(point.y + index * 32) };
      try {
        let node;
        if (item.kind === 'file') {
          const image = item.file.type.startsWith('image/'), filePath = window.phantom?.pathForFile?.(item.file) || '';
          if (!filePath && !(image && item.file.size <= INLINE_LIMIT)) throw new Error(image ? 'La imagen supera el límite de 12 MB' : 'Arrastra el video desde tus archivos para añadirlo');
          const named = item.file.name && !/^image\.\w+$/i.test(item.file.name) ? { title: item.file.name.replace(/\.[^.]+$/, '').slice(0, 200) } : {};
          node = await api('reference.add', { workspaceId: workspace.id, ...(filePath ? { path: filePath } : { data: await toBase64(item.file) }), ...named, ...at });
        } else if (item.kind === 'link') node = await api('reference.link', { workspaceId: workspace.id, url: item.url, ...at });
        else node = await api('node.create', { workspaceId: workspace.id, type: 'note', title: 'Nota', x: at.x - 210, y: at.y - 170, width: 420, height: 340, data: { text: item.text.slice(0, 60000), ...(spaceId ? { spaceId } : {}) } });
        made.push(node.id);
      } catch (error) { notify(`No se pudo añadir la referencia: ${error.message}`, 'error'); }
      finally { setImporting(n => n - 1); }
    }
    if (made.length) { await refresh(); onSelect(made); }
  };
  const addItemsRef = useRef(addItems); addItemsRef.current = addItems;
  useEffect(() => {
    const paste = e => {
      if (inputBlocked || live.current.focused || (e.target instanceof Element && editable(e.target))) return;
      if (Date.now() - middleAt.current < 800) return; // middle-click primary-selection paste, not Ctrl+V
      const owner = document.activeElement;
      if (owner && owner !== document.body && !root.current?.contains(owner)) return;
      const items = readTransfer(e.clipboardData); if (!items.length) return;
      e.preventDefault();
      const r = stage.current.getBoundingClientRect(), p = pointer.current && pointer.current.x >= r.left && pointer.current.x <= r.right && pointer.current.y >= r.top && pointer.current.y <= r.bottom ? pointer.current : { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      addItemsRef.current(items, worldPoint(p.x, p.y));
    };
    window.addEventListener('paste', paste); return () => window.removeEventListener('paste', paste);
  }, [inputBlocked]);
  const droppable = e => !inputBlocked && !focused && ['Files', 'text/uri-list'].some(type => e.dataTransfer?.types?.includes(type));
  // Destination marker: the box the dropped reference will take, snapped to the magnet.
  const [dropMark, setDropMark] = useState(null);
  const landing = e => {
    const p = worldPoint(e.clientX, e.clientY), unit = magnet && !e.altKey ? SNAP : 1;
    return { x: Math.round((p.x - 152) / unit) * unit, y: Math.round((p.y - 120) / unit) * unit, width: 304, height: 240 };
  };
  const drop = e => { if (!droppable(e)) return; e.preventDefault(); const items = readTransfer(e.dataTransfer); if (items.length) addItems(items, worldPoint(e.clientX, e.clientY)); else notify('Suelta imágenes, videos o enlaces para añadirlos como referencias.'); };
  // Comment tool: a click drops a pin on the panel under it (as a fraction of
  // its box, so the pin follows the panel) or on the canvas itself.
  const placeComment = e => {
    const element = e.target.closest('[data-node-id]');
    // Rich media owns its marking controls even while the board comment tool
    // is selected. Do not swallow their pointer event in the capture phase.
    if (element?.dataset.type === 'reference' && element.querySelector('[data-review-media]')) return;
    e.preventDefault(); e.stopPropagation();
    if (element?.dataset.type === 'browser') { placeBrowserComment(e, element); return; }
    if (element) {
      const r = element.getBoundingClientRect(), media = element.querySelector('[data-reference-video]');
      media?.pause();
      setDraft({ nodeId: element.dataset.nodeId, x: clamp((e.clientX - r.left) / r.width, 0, 1), y: clamp((e.clientY - r.top) / r.height, 0, 1), ...(media && media.currentTime > 0 ? { time: Math.round(media.currentTime * 10) / 10 } : {}) });
    } else if (!focused) { const p = worldPoint(e.clientX, e.clientY); setDraft({ nodeId: null, x: Math.round(p.x), y: Math.round(p.y), ...(spaceId ? { spaceId } : {}) }); }
    setOpenComment(null);
  };
  // A web preview pin: the native page is frozen as a capture while commenting,
  // so the click lands on that image. Keep where in the page it was and ask the
  // page (fixed browser.inspect) which element sits there, for the agent.
  const placeBrowserComment = (e, element) => {
    const r = element.getBoundingClientRect(), id = element.dataset.nodeId, node = nodes.find(n => n.id === id);
    const frozen = e.target.closest('[data-browser-page]'), token = crypto.randomUUID();
    const base = { nodeId: id, x: clamp((e.clientX - r.left) / r.width, 0, 1), y: clamp((e.clientY - r.top) / r.height, 0, 1), token };
    const site = frozen?.dataset.browserPage || node?.data?.url;
    if (!/^https?:\/\//i.test(site || '')) { setDraft(base); setOpenComment(null); return; }
    const page = { url: site, ...(frozen?.dataset.browserTitle ? { title: frozen.dataset.browserTitle.slice(0, 1024) } : {}) };
    if (frozen) {
      const b = frozen.getBoundingClientRect(), point = { x: clamp((e.clientX - b.left) / b.width, 0, 1), y: clamp((e.clientY - b.top) / b.height, 0, 1) };
      page.point = point;
      const capture = frozen.currentSrc || frozen.src;
      api('browser.inspect', { id, workspaceId: workspace.id, ...point }).then(found => {
        if (found?.element) setDraft(current => current?.token === token ? { ...current, page: { ...current.page, element: found.element } } : current);
      }).catch(() => {});
      fitCapture(capture).then(png => {
        if (png) setDraft(current => current?.token === token ? { ...current, pageCapture: png } : current);
      });
    }
    setDraft({ ...base, page }); setOpenComment(null);
  };
  const seek = (nodeId, time) => { const media = root.current?.querySelector(`[data-node-id="${nodeId}"] [data-reference-video]`); if (media) { media.pause(); media.currentTime = time; } };
  const comments = useMemo(() => visibleComments(workspace.comments, nodes, spaceId).filter(c => !focused || c.nodeId === focused), [workspace.comments, nodes, spaceId, focused]);
  const commentsByNode = useMemo(() => { const map = new Map(); for (const c of comments) if (c.nodeId) map.set(c.nodeId, [...(map.get(c.nodeId) || []), c]); return map; }, [comments]);
  const geometryOf = id => { const n = nodes.find(node => node.id === id); if (!n) return null; if (focused) return focused === id ? { x: 12, y: 72, width: Math.max(320, size.width - 24), height: Math.max(240, size.height - 88) } : null; return { ...n, ...preview[id] }; };
  // Pointer events can outpace the display; apply at most one gesture step per frame.
  const step = () => {
    gestureFrame.current = null;
    const g = gesture.current; if (!g?.last) return;
    const { clientX, clientY } = g.last;
    const dx = clientX - g.startX, dy = clientY - g.startY;
    if (g.kind === 'select') {
      const r = stage.current.getBoundingClientRect();
      const box = { x: Math.min(g.startX, clientX) - r.left, y: Math.min(g.startY, clientY) - r.top, width: Math.abs(dx), height: Math.abs(dy) };
      setMarquee(box);
      const c = g.camera;
      const next = [...new Set([...g.selection, ...nodes.filter(n => n.type === 'zone' ? n.x * c.zoom + c.x >= box.x && (n.x + n.width) * c.zoom + c.x <= box.x + box.width && n.y * c.zoom + c.y >= box.y && (n.y + n.height) * c.zoom + c.y <= box.y + box.height : n.x * c.zoom + c.x < box.x + box.width && (n.x + n.width) * c.zoom + c.x > box.x && n.y * c.zoom + c.y < box.y + box.height && (n.y + n.height) * c.zoom + c.y > box.y).map(n => n.id)])];
      if (!sameIds(next, live.current.selected)) onSelect(next);
    } else {
      // Un clic en la cabecera no es un arrastre: el imán solo actúa pasados 3 px.
      if (!g.started && Math.hypot(dx, dy) < 3) return;
      g.started = true;
      const zoom = g.camera.zoom, snapping = magnet && !g.last.altKey;
      let label;
      if (g.kind === 'move') {
        const lead = g.originals.find(n => n.id === g.node?.id) || g.originals[0];
        const found = moveBy({ items: g.originals, others: g.others, lead, dx: dx / zoom, dy: dy / zoom, zoom, snapping });
        previewRef.current = Object.fromEntries(g.originals.map(n => [n.id, { x: Math.round(n.x + found.dx), y: Math.round(n.y + found.dy) }]));
        const at = previewRef.current[lead.id];
        label = { x: at.x + lead.width / 2, y: at.y + lead.height, text: `x ${at.x} · y ${at.y}`, guides: found.guides };
      } else {
        // Images and videos keep their ratio while resizing (Shift frees it), like a design tool.
        const box = resizeBy({ node: g.node, handle: g.handle, dx: dx / zoom, dy: dy / zoom, zoom, snapping, others: g.others, free: g.last.shiftKey });
        previewRef.current = { [g.node.id]: { x: box.x, y: box.y, width: box.width, height: box.height } };
        label = { x: box.x + box.width / 2, y: box.y + box.height, text: `${box.width} × ${box.height}`, guides: box.guides };
      }
      setPreview(previewRef.current);
      setSnapView(label);
    }
  };
  // Release with momentum: keep gliding with the last pointer velocity and decay smoothly.
  const glide = g => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const first = g.samples[0], last = g.samples[g.samples.length - 1], dt = last.t - first.t;
    if (dt <= 0 || performance.now() - last.t > 60) return;
    let vx = (last.x - first.x) / dt, vy = (last.y - first.y) / dt;
    if (Math.hypot(vx, vy) < .25) return;
    let previous = performance.now();
    const tick = now => {
      const step = Math.min(32, now - previous); previous = now;
      const decay = Math.pow(.9935, step);
      vx *= decay; vy *= decay;
      const c = cameraRef.current, next = { ...c, x: c.x + vx * step, y: c.y + vy * step };
      // Already inside a frame: paint now instead of one frame behind the camera.
      updateCamera(next); paintCamera(next);
      inertia.current = Math.hypot(vx, vy) > .02 ? requestAnimationFrame(tick) : null;
    };
    inertia.current = requestAnimationFrame(tick);
  };
  const move = e => {
    const g = gesture.current; if (!g) return;
    // Panning already coalesces per frame inside the camera hook.
    if (g.kind === 'pan') {
      updateCamera({ ...g.camera, x: g.camera.x + e.clientX - g.startX, y: g.camera.y + e.clientY - g.startY });
      const now = performance.now();
      g.samples.push({ x: e.clientX, y: e.clientY, t: now });
      while (g.samples.length > 2 && now - g.samples[0].t > 90) g.samples.shift();
      return;
    }
    g.last = { clientX: e.clientX, clientY: e.clientY, shiftKey: e.shiftKey, altKey: e.altKey };
    if (gestureFrame.current === null) gestureFrame.current = requestAnimationFrame(step);
  };
  const finish = e => {
    if (!gesture.current) return;
    if (gestureFrame.current !== null) { cancelAnimationFrame(gestureFrame.current); step(); }
    const released = gesture.current;
    Object.entries(previewRef.current).forEach(([id, patch]) => onChange(id, patch)); previewRef.current = {}; setPreview({}); setSnapView(null); gesture.current = null; setPanning(false); setMarquee(null); flushCamera();
    if (released.kind === 'pan' && e?.type === 'pointerup') glide(released);
    if (e?.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  };
  finishRef.current = finish;
  // Esc: descarta la vista previa sin guardar y devuelve selección y cámara a como estaban al empezar.
  const cancel = () => {
    const g = gesture.current; if (!g) return false;
    cancelAnimationFrame(gestureFrame.current); gestureFrame.current = null;
    gesture.current = null; previewRef.current = {}; setPreview({}); setSnapView(null); setPanning(false); setMarquee(null);
    stopInertia();
    const c = cameraRef.current;
    if (c.x !== g.camera.x || c.y !== g.camera.y || c.zoom !== g.camera.zoom) { updateCamera(g.camera); flushCamera(); }
    if (!sameIds(g.before, live.current.selected)) onSelect(g.before);
    if (g.target?.hasPointerCapture?.(g.pointerId)) g.target.releasePointerCapture(g.pointerId);
    return true;
  };
  cancelRef.current = cancel;
  useEffect(() => () => { cancelAnimationFrame(gestureFrame.current); gestureFrame.current = null; }, []);
  // Stable callbacks for memoized nodes; they always call the latest closure.
  // Selecting a card happens in the capture phase, so content that stops
  // propagation (menus, pickers, the composer) can no longer swallow it.
  // A plain click brings a clipped or poorly scaled card into working view;
  // a drag or an action button never does.
  const press = (e, id) => {
    if (e.target.closest('.changes-canvas-world,.changes-canvas-expanded')) return;
    if (e.target.closest('[data-panel-close]')) return;
    if (e.button !== 0 || inputBlocked) return;
    lastPress.current = { id, x: e.clientX, y: e.clientY, t: performance.now() };
    if (focused) return;
    if (e.shiftKey) { if (!selected.includes(id)) onSelect([...selected, id]); return; }
    // A header drag of a multi-selection moves the whole group.
    if (selected.includes(id) && e.target.closest('.node-header')) return;
    if (!(selected.length === 1 && selected[0] === id)) onSelect([id]);
  };
  const click = (e, id) => {
    if (e.target.closest('.changes-canvas-world,.changes-canvas-expanded')) return;
    const p = lastPress.current;
    if (focused || e.button !== 0 || e.shiftKey || !p || p.id !== id || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 5) return;
    if (e.target.closest('button,a,[role="menuitem"],[role="option"],[role="radio"]')) return;
    const panel = root.current?.querySelector(`[data-node-id="${CSS.escape(id)}"]`);
    // Respect the user's zoom: a click only recenters a clipped card.
    if (panel && clipped(panel)) frameNode(id, true);
  };
  const latest = useRef({}); latest.current = { begin, onMenu, onFocus, onSelect, onCloseTerminal, rename, press, click, watchAudio };
  // Closing a thread or a draft hands the keyboard back to the canvas, so Esc, C and V keep working.
  const openThread = useCallback(id => { setDraft(null); setOpenComment(id); if (!id) root.current?.focus({ preventScroll: true }); }, []);
  const writeDraft = useCallback(next => { setDraft(next); if (!next) root.current?.focus({ preventScroll: true }); }, []);
  const reviewDraft = useCallback(next => { setTool('select'); setOpenComment(null); setDraft(next); }, []);
  const reviewContext = useMemo(() => ({ workspace, api, notify, onReviewDraft: reviewDraft }), [workspace, api, notify, reviewDraft]);
  const handlers = useMemo(() => ({
    begin: (...args) => latest.current.begin(...args),
    menu: (...args) => latest.current.onMenu(...args),
    focus: id => latest.current.onFocus(id),
    watchAudio: node => latest.current.watchAudio(node),
    chatPulse: (id, pulse, state = 'rest', summary = null) => setChatPulses(current => current[id]?.pulse === pulse && current[id]?.state === state && JSON.stringify(current[id]?.summary ?? null) === JSON.stringify(summary) ? current : { ...current, [id]: { pulse, state, summary } }),
    select: ids => latest.current.onSelect(ids),
    press: (...args) => latest.current.press(...args),
    click: (...args) => latest.current.click(...args),
    closeTerminal: node => { root.current?.focus({ preventScroll: true }); latest.current.onCloseTerminal(node); },
    openComment: id => { setDraft(null); setOpenComment(id); },
    toggleComment: () => { setDraft(null); setOpenComment(null); setTool(current => current === 'comment' ? 'select' : 'comment'); root.current?.focus({ preventScroll: true }); },
    titleButton: (id, element) => { if (element) titleButtons.current.set(id, element); else titleButtons.current.delete(id); },
    renameStart: node => latest.current.rename.start(node.id, node.title, () => titleButtons.current.get(node.id)),
    renameChange: value => latest.current.rename.change(value),
    renameCommit: returnFocus => latest.current.rename.commit(returnFocus),
    renameCancel: () => latest.current.rename.cancel(),
    renameInput: element => { latest.current.rename.inputRef.current = element; },
  }), []);
  const focusedNode = nodes.find(n => n.id === focused);
  const frameNode = useCallback((id, keepZoom = false) => setFrameRequest({ id, keepZoom, nonce: Date.now() }), []);
  useEffect(() => { if (focusedNode?.type === 'zone') { onFocus(null); frameNode(focusedNode.id); } }, [focusedNode, onFocus, frameNode]);
  const tier = focused ? 0 : cameraTier(camera.zoom);
  // Four levels (canvas-lod.mjs): full ≥ 70 %, mid 45–70 %, far 25–45 %, dot < 25 %. Each panel paints its own.
  const level = focused ? 'full' : lodOf(camera.zoom);
  const lod = level === 'full' ? undefined : level;
  // Paso de la rejilla en el mundo para el fondo vivo: solo cambia cuando la rejilla dobla su espaciado.
  const worldStep = focused ? undefined : haloStep(GRID, camera.zoom);
  const blocking = useMemo(() => nodes.filter(n => isBlocking(n, terminalActivity[n.id], chatPulses[n.id])), [nodes, terminalActivity, chatPulses]);
  const blockingIds = useMemo(() => blocking.map(n => n.id), [blocking]);
  const failedIds = useMemo(() => nodes.filter(n => n.type !== 'zone' && panelState(n, terminalActivity[n.id], chatPulses[n.id]) === 'error').map(n => n.id), [nodes, terminalActivity, chatPulses]);
  const [offscreen, setOffscreen] = useState([]), offscreenKey = useRef('[]');
  // Measured after commit so the marks avoid the minimap and zoom bar as laid out.
  useLayoutEffect(() => {
    let next = [];
    const view = !focused && blocking.length ? stage.current?.getBoundingClientRect() : null;
    if (view?.width && view.height) {
      const avoid = [...(root.current?.querySelector('.canvas-view-controls')?.children || [])].map(el => el.getBoundingClientRect()).filter(r => r.width && r.height).map(r => ({ x: r.left - view.left, y: r.top - view.top, width: r.width, height: r.height }));
      next = offscreenTargets(blocking.map(n => preview[n.id] ? { ...n, ...preview[n.id] } : n), { width: view.width, height: view.height, ...safeArea(), avoid }, cameraRef.current);
    }
    const key = JSON.stringify(next);
    if (key !== offscreenKey.current) { offscreenKey.current = key; setOffscreen(next); }
  }, [focused, blocking, preview, camera, size, minimap, navigationMenu, area.left, area.right, area.top, area.bottom, cameraRef]);
  return <ChangesCanvasContext.Provider value={changesContext}><section ref={root} tabIndex={0} data-keyboard-mode={keyboardMode} data-alive={alive ? undefined : 'off'} data-gesture={Object.keys(preview).length ? gesture.current?.kind : undefined} onFocusCapture={e => { if (e.target === root.current) onKeyboardMode?.('navigation'); else if (e.target.closest('.canvas-node') && editable(e.target)) onKeyboardMode?.('interaction', e.target.closest('.canvas-node').dataset.nodeId); }} className={`canvas ${focused ? 'focus-mode' : ''} ${panning ? 'is-panning' : ''} ${tool === 'hand' || spaceHeld ? 'hand-tool' : ''} ${tool === 'comment' ? 'comment-tool' : ''}`} aria-label="Lienzo espacial del proyecto" onPointerMove={e => { pointer.current = { x: e.clientX, y: e.clientY }; move(e); }} onDragOver={e => { if (droppable(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; const next = landing(e); setDropMark(old => old && old.x === next.x && old.y === next.y ? old : next); } }} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget)) setDropMark(null); }} onDrop={e => { setDropMark(null); drop(e); }}onMouseDown={blockMiddle} onMouseUp={blockMiddle} onAuxClick={blockMiddle} onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish} onPointerDownCapture={e => { if (e.target.closest('.changes-canvas-world,.changes-canvas-expanded')) return; if (tool === 'comment' && e.button === 0 && !inputBlocked && !e.target.closest('.canvas-navigation,.canvas-popover,.focus-return,.canvas-minimap,.canvas-offscreen-mark,.comment-anchor,.node-header,.zone-label,.browser-toolbar')) { placeComment(e); return; } if (!e.target.closest('.canvas-navigation,.canvas-popover,.focus-return,.canvas-minimap,.canvas-offscreen-mark,.comment-anchor') && (e.button === 1 || tool === 'hand' || space.current)) begin(e, 'pan'); }} onPointerDown={e => { if (e.target === e.currentTarget || e.target.closest('.canvas-world') === e.target || (e.target.closest('.canvas-empty') && !e.target.closest('button'))) begin(e, 'select'); }} onContextMenu={e => { if (!e.target.closest('.canvas-node,.changes-canvas-world,.changes-canvas-expanded')) { e.preventDefault(); onMenu(null, e.clientX, e.clientY); } }}>
    {nodes.filter(node => node.type === 'terminal' && node.data?.chat?.provider && node.data?.watchAlerts && connected).map(node => <ChatAlertWatcher key={`${node.id}:${node.data.chat.provider}`} node={node} workspaceId={workspace.id} api={api} connected={connected} notify={alertNotify} />)}
    <Presence>{focusedNode && <div className="focus-return"><button onClick={() => onFocus(null)}><ArrowLeft size={14} /> Volver al mapa</button><span>{focusedNode.title}</span><kbd>{formatBinding(bindings?.['leave-panel'])}</kbd></div>}</Presence>
    <div ref={stage} className="canvas-stage" onPointerDown={e => { if (e.target === e.currentTarget && tool === 'select' && !space.current && e.button === 0) begin(e, 'select'); }} onFocusCapture={e => {
      // Keyboard focus (Tab) reveals the panel. Pointer focus is handled on
      // click, so the map never slides away while a button is still held.
      if (focused || returningChangesFocus.current || changesRef.current || performance.now() - (lastPress.current?.t || -Infinity) < 800) return;
      const panel = e.target.closest('.canvas-node');
      if (!panel) return;
      if (clipped(panel)) frameNode(panel.dataset.nodeId, true);
    }}>
    {!nodes.length && <EmptyState className="canvas-empty" size="hero" icon={showCharacter ? <TitiMascot /> : Layers} heading="h2" title="Tu mesa de trabajo, en un lugar" description="Abre una terminal, toma una nota o pega una imagen, un video o un enlace. Cada panel conserva su lugar en este proyecto." actions={<><button className="button primary" onClick={() => onOpenPanel('terminal')}><TerminalSquare size={16} /> Crear terminal</button><button className="button" onClick={() => onOpenPanel('note')}><StickyNote size={16} /> Escribir nota</button></>} hint="Arrastra una cabecera para organizar · Ctrl + V pega referencias · C comenta" />}
    <div ref={world} className="canvas-world" data-lod={lod} style={{ transitionProperty: 'none' }}>
      <div ref={setChangesHost} className="changes-canvas-world" hidden={!currentChanges || currentChanges.expanded} />
      <ReviewContext.Provider value={reviewContext}><PresenceGroup key={changesScope}>{nodes.map(node => {
        const isFocused = focused === node.id;
        if (node.type === 'zone') {
          if (focused) return null;
          const g = { ...node, ...preview[node.id] }, color = ZONE_COLORS.includes(node.data?.color) ? node.data.color : 'iris';
          return <section key={node.id} className={`canvas-zone zone-${color} ${selected.includes(node.id) ? 'selected' : ''} ${selected.length === 1 && selected[0] === node.id ? 'is-single' : ''} ${preview[node.id] ? 'is-dragging' : ''}`} aria-label={`Zona: ${node.title}`} style={{ left: g.x, top: g.y, width: g.width, height: g.height, '--map-label-scale': Math.min(3, Math.max(1, 1 / camera.zoom)) }} onContextMenu={e => { e.preventDefault(); e.stopPropagation(); onMenu(node.id, e.clientX, e.clientY); }}>
            <header className="zone-label" onPointerDown={e => { if (!e.target.closest('button,input')) begin(e, 'move', node); }} onDoubleClick={e => { if (!e.target.closest('button,input')) frameNode(node.id); }}>
              <button className="zone-swatch" aria-label={`Color de la zona: ${color}. Cambiar`} title="Cambiar color" onClick={() => onChange(node.id, { data: { ...node.data, color: ZONE_COLORS[(ZONE_COLORS.indexOf(color) + 1) % ZONE_COLORS.length] } })} />
              {rename.editing?.id === node.id ? <input ref={rename.inputRef} className="inline-name-input" aria-label="Nombre de la zona" value={rename.editing.value} readOnly={rename.editing.saving} onChange={e => rename.change(e.target.value)} onPointerDown={e => e.stopPropagation()} onBlur={() => rename.commit(false)} onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); rename.commit(true); } if (e.key === 'Escape') { e.preventDefault(); rename.cancel(); } }} /> : <button ref={element => { if (element) titleButtons.current.set(node.id, element); else titleButtons.current.delete(node.id); }} className="zone-title" title="Renombrar zona" onClick={() => rename.start(node.id, node.title, () => titleButtons.current.get(node.id))}>{node.title}</button>}
              <span className="zone-count">{nodes.filter(n => n.id !== node.id && n.type !== 'zone' && inside(n, g)).length}</span>
            </header>
            {HANDLES.filter(handle => handle !== 'se').map(handle => <span key={handle} className="canvas-handle" data-handle={handle} aria-hidden="true" onPointerDown={e => begin(e, 'resize', node, handle)} />)}
            <button className="resize-handle zone-resize" data-handle="se" aria-label="Cambiar tamaño de la zona" title="Arrastra para cambiar tamaño" onPointerDown={e => begin(e, 'resize', node, 'se')} />
          </section>;
        }
        const editing = rename.editing?.id === node.id ? rename.editing : null;
        const sharedWorkspace = node.type === 'terminal' || node.type === 'browser' || node.type === 'note' || node.type === 'reference' ? panelWorkspace : workspace;
        return <CanvasNode key={node.id} node={node} preview={preview[node.id]} changesActive={currentChanges?.id === node.id} focusSize={isFocused ? size : null} anyFocused={!!focused} selected={selected.includes(node.id)} single={selected.length === 1 && selected[0] === node.id} flash={flash?.id === node.id ? flash : null} onFlashEnd={setFlash} small={tier > 0} compact={tier > 1} magnified={tier < 0} lod={level} haloStep={worldStep} arrival={arrivals[node.id]} missionTitle={node.groupId ? workspace.missions?.find(m => m.id === node.groupId)?.title : undefined} activity={node.type === 'terminal' ? terminalActivity[node.id] : undefined} chatPulse={chatPulses[node.id]} editing={editing} anyEditing={!!rename.editing} workspace={sharedWorkspace} handlers={handlers} api={api} refresh={refresh} flush={flush} notify={notify} onOpenPanel={onOpenPanel} onChange={onChange} onRelaunch={onRelaunch} connected={connected} active={!inputBlocked && (isFocused || (!focused && selected.length === 1 && selected[0] === node.id))} keyboardMode={keyboardMode} inputBlocked={inputBlocked} obscured={obscured} comments={node.type === 'reference' ? commentsByNode.get(node.id) || NO_COMMENTS : undefined} commenting={node.type === 'browser' && isFocused && (tool === 'comment' || draft?.nodeId === node.id || (!!openComment && commentsByNode.get(node.id)?.some(c => c.id === openComment)))} commentCount={node.type === 'browser' ? (commentsByNode.get(node.id) || NO_COMMENTS).filter(c => !c.resolved).length : undefined} />;
      })}</PresenceGroup></ReviewContext.Provider>
      {snapView?.guides.map(guide => <span key={guide.axis} className="canvas-guide" data-axis={guide.axis} aria-hidden="true" style={guide.axis === 'x' ? { left: guide.at, top: guide.from, height: guide.to - guide.from } : { top: guide.at, left: guide.from, width: guide.to - guide.from }} />)}
      {dropMark && <span className="canvas-drop" aria-hidden="true" style={{ left: dropMark.x, top: dropMark.y, width: dropMark.width, height: dropMark.height }} />}
      {snapView && <span className="canvas-measure" aria-hidden="true" style={{ left: snapView.x, top: snapView.y }}>{snapView.text}</span>}
      <CommentLayer comments={comments} draft={draft} open={openComment} active={tool === 'comment'} geometryOf={geometryOf} nodeOf={id => nodes.find(n => n.id === id)} pathOf={node => node.data?.file && dataDir ? `${dataDir}/references/${workspace.id}/${node.data.file}` : null} api={api} workspaceId={workspace.id} notify={notify} onOpen={openThread} onDraft={writeDraft} seek={seek} />
    </div>
    <div ref={setExpandedHost} className="changes-canvas-expanded" hidden={!currentChanges?.expanded} style={{ left: area.left + 12, right: area.right + 12, top: area.top, bottom: area.bottom }} />
    {importing > 0 && <div className="reference-importing" role="status"><LoaderCircle size={14} className="spinning" />Añadiendo {importing === 1 ? 'referencia' : `${importing} referencias`}…</div>}
    {tool === 'comment' && <div className="comment-hint" role="status"><MessageCircle size={14} />Haz clic donde quieras comentar<kbd>Esc</kbd></div>}
    {marquee && <div className="canvas-marquee" style={{ left: marquee.x, top: marquee.y, width: marquee.width, height: marquee.height }} />}
    {!focused && <OffscreenMarks marks={offscreen} nodes={nodes} onJump={frameNode} />}
    </div>
    <div className="canvas-view-controls">
    {!focused && minimap && <Minimap nodes={nodes} camera={camera} cameraRef={cameraRef} frameRef={minimapFrame} size={size} selected={selected} attention={blockingIds} failed={failedIds} arrivals={arrivals} onUpdate={next => { stopInertia(); updateCamera(next); }} />}
    {!focused && <><div ref={navShelf} className="canvas-navigation" role="toolbar" aria-label="Navegación del canvas" onKeyDown={roveToolbar}>
      <div className="nav-tools" role="radiogroup" aria-label="Herramientas del canvas">{[['select', 'Herramienta de selección', 'Seleccionar', 'V', MousePointer2], ['hand', 'Herramienta de mano', 'Mover el mapa · mantén Espacio', 'H', Hand], ['comment', 'Herramienta de comentarios', 'Comentar', 'C', MessageCircle]].map(([id, label, name, key, Icon]) => {
        const open = id === 'comment' ? comments.filter(c => !c.resolved).length : 0;
        return <button key={id} type="button" role="radio" className={`nav-tool${id === 'hand' ? ' nav-extra' : ''}`} aria-label={open ? `${label}, ${open} sin resolver` : label} aria-checked={tool === id} onClick={() => { setTool(current => id === 'comment' && current === 'comment' ? 'select' : id); root.current.focus(); }}><Icon size={16} />{open > 0 && <b className="comment-count" aria-hidden="true">{formatCount(open)}</b>}<BarTip kbd={key}>{name}</BarTip></button>;
      })}</div><i aria-hidden="true" />
      <button type="button" className="nav-step" aria-label="Alejar" disabled={camera.zoom <= .15} onClick={() => zoomAt(cameraRef.current.zoom / 1.2)}><MinusIcon size={16} /><BarTip kbd="−">Alejar</BarTip></button>
      <button type="button" className="zoom-value" aria-label={`Zoom ${Math.round(camera.zoom * 100)}%. Opciones de zoom`} aria-expanded={navigationMenu === 'zoom'} aria-controls="canvas-zoom-options" onClick={() => setNavigationMenu(menu => menu === 'zoom' ? null : 'zoom')}><span ref={zoomLabel}>{Math.round(camera.zoom * 100)}</span>{' '}%</button>
      <button type="button" className="nav-step" aria-label="Acercar" disabled={camera.zoom >= 1.8} onClick={() => zoomAt(cameraRef.current.zoom * 1.2)}><PlusIcon size={16} /><BarTip kbd="+">Acercar</BarTip></button><i aria-hidden="true" />
      <button type="button" aria-label="Ajustar todos los paneles" onClick={() => fit()}><LocateFixed size={16} /><BarTip kbd={formatBinding(bindings?.['fit-all'])}>Ajustar todos los paneles</BarTip></button>
      <button type="button" className="view-toggle" aria-label="Mostrar minimapa" aria-pressed={minimap} onClick={toggleMinimap}><MapIcon size={16} /><BarTip>{minimap ? 'Ocultar minimapa' : 'Mostrar minimapa'}</BarTip></button>
      <button type="button" className="nav-extra" aria-label="Gestos y atajos del canvas" aria-expanded={navigationMenu === 'help'} aria-controls="canvas-gesture-help" onClick={() => setNavigationMenu(menu => menu === 'help' ? null : 'help')}><HelpIcon size={16} /><BarTip kbd="?" end>Gestos y atajos</BarTip></button>
    </div>
    {navigationMenu && <div className="canvas-popover" id={navigationMenu === 'zoom' ? 'canvas-zoom-options' : 'canvas-gesture-help'} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setNavigationMenu(null); root.current.querySelector(`[aria-controls="${e.currentTarget.id}"]`)?.focus(); } }}>
      <div className="canvas-popover-heading"><strong>{navigationMenu === 'zoom' ? 'Vista del canvas' : 'Muévete por tu espacio'}</strong><button aria-label="Cerrar controles del canvas" onClick={() => setNavigationMenu(null)}><X size={14} /></button></div>
      {navigationMenu === 'zoom' ? <><button onClick={() => { fit(); setNavigationMenu(null); }}>Ajustar todos los paneles<kbd>{formatBinding(bindings?.['fit-all'])}</kbd></button><button disabled={!selected.length} onClick={() => { fit(true); setNavigationMenu(null); }}>Acercar a la selección<kbd>2</kbd></button><button className="canvas-magnet" aria-pressed={magnet} title="Rejilla de 8 px y guías de alineación al mover o cambiar tamaño. Alt lo suelta mientras arrastras." onClick={toggleMagnet}>Imán<span className="canvas-popover-state" aria-hidden="true">{magnet ? '8 px' : 'Desactivado'}</span></button><button className="canvas-magnet canvas-alive" aria-pressed={alive} title="El fondo y los paneles reaccionan a los estados: halo, ondas y movimiento. Apagado, la rejilla queda igual." onClick={toggleAlive}>Vivo<span className="canvas-popover-state" aria-hidden="true">{alive ? 'Activado' : 'Apagado'}</span></button><div className="canvas-zoom-presets">{[.25, .5, 1, 1.5].map(zoom => <button key={zoom} onClick={() => { zoomAt(zoom); setNavigationMenu(null); }}>{zoom * 100}%</button>)}</div></> : <dl><div><dt>Mover mapa</dt><dd><kbd>Espacio</kbd> + arrastrar</dd></div><div><dt>Desplazar</dt><dd>Trackpad / rueda central</dd></div><div><dt>Zoom al cursor</dt><dd><kbd>{MOD}</kbd> + rueda / pellizco</dd></div><div><dt>Seleccionar varios</dt><dd>Arrastrar en el fondo</dd></div><div><dt>Sumar selección</dt><dd><kbd>Shift</kbd> + arrastrar</dd></div><div><dt>Cambiar tamaño</dt><dd>Arrastrar un borde o esquina</dd></div><div><dt>Mover sin imán</dt><dd><kbd>Alt</kbd> + arrastrar</dd></div><div><dt>Mover la selección</dt><dd><kbd>Alt</kbd> + flechas · <kbd>Shift</kbd> 24 px</dd></div><div><dt>Cancelar el gesto</dt><dd><kbd>Esc</kbd></dd></div><div><dt>Zoom real / ajustar</dt><dd><kbd>1</kbd> / <kbd>{formatBinding(bindings?.['fit-all'])}</kbd></dd></div><div><dt>Pegar imagen, video o enlace</dt><dd><kbd>{MOD}</kbd> + <kbd>V</kbd> / soltar</dd></div><div><dt>Comentar</dt><dd><kbd>C</kbd> + clic</dd></div></dl>}
      {navigationMenu === 'help' && <>
        <div className="canvas-keyboard-help">
          <strong>Teclado</strong>
          {keyboardHelp.map(([group, commands]) => <section key={group} aria-label={group}>
            <h4>{group}</h4>
            <dl>{commands.map(command => <div key={command.id}><dt>{command.title}</dt><dd><kbd>{formatBinding(command.binding)}</kbd></dd></div>)}</dl>
          </section>)}
        </div>
        {onShortcuts && <button onClick={() => { setNavigationMenu(null); onShortcuts(); }}>Configurar atajos</button>}
      </>}
    </div>}</>}
    </div>
  </section></ChangesCanvasContext.Provider>;
}
import EmptyState from './EmptyState.jsx';

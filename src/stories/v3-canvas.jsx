import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, X, Hand, Image as ImageIcon, Magnet, Map as MapIcon, Maximize2, Minus, MoreHorizontal, MousePointer2, Navigation2, Plus, RotateCcw, Scan, SquareTerminal, StickyNote } from 'lucide-react';
import '../../design-system/v3/tokens.css';
import '../../design-system/v3/primitives.css';
import '../../design-system/v3/states.css';
import '../../design-system/v3/canvas.css';
import { gridStep } from '../hooks/canvasGrid.js';
import { V3Page } from './v3-portal';

/* Maqueta del lienzo v3. No usa components/Canvas.jsx: reproduce sus gestos
   (mismos mínimos, niveles de detalle y reglas de selección) y añade lo
   propuesto: imán a 8 px, guías de alineación, ocho asas, flechas y Esc. */

const GRID = 24, GUIDE = 6, MIN_ZOOM = .15, MAX_ZOOM = 1.8;
const MIN = { terminal: [400, 240], note: [320, 240], reference: [180, 150], zone: [240, 160] };
const WORDS = { working: 'Trabajando', attention: 'Te necesita', blocked: 'Bloqueada', done: 'Lista', idle: 'En reposo' };
const ICONS = { terminal: SquareTerminal, note: StickyNote, reference: ImageIcon };
const HANDLES = ['n', 'e', 's', 'w', 'nw', 'ne', 'sw', 'se'];
const NEXT_STATE = { working: 'attention', attention: 'done', done: 'blocked', blocked: 'idle', idle: 'working' };
// Avisos. FIRE: los tres que dispara producción (useSessionAlerts): te necesita, terminó y falló.
const FIRE = [['attention', 'Te necesita'], ['done', 'Terminó'], ['blocked', 'Falló']];
const REASONS = { attention: 'espera tu respuesta', done: 'terminó sin errores', blocked: 'falló la verificación' };
// Texto literal del aviso de hoy (labels de src/hooks/useSessionAlerts.js).
const TODAY_TEXT = { attention: 'necesita tu atención', done: 'ha terminado correctamente', blocked: 'ha terminado con error' };
const TOAST_MS = 6500;
// Hoy: un único tono (660 Hz, 180 ms) para todo. v3: una firma corta por estado.
const TONES = { hoy: [[660, 0, .18]], attention: [[660, 0, .09], [880, .11, .12]], done: [[523, 0, .16]], blocked: [[330, 0, .1], [330, .16, .14]] };
let audio;
function beep(notes) {
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
    for (const [frequency, at, length] of notes) {
      const oscillator = audio.createOscillator(), gain = audio.createGain(), start = audio.currentTime + at;
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(.07, start); gain.gain.exponentialRampToValueAtTime(.001, start + length);
      oscillator.connect(gain); gain.connect(audio.destination);
      oscillator.start(start); oscillator.stop(start + length);
    }
  } catch { /* El sonido es opcional. */ }
}
// Colores de proyecto de ejemplo para el matiz del fondo; en producción sería el acento del proyecto.
const TINTS = [null, '#7c8cff', '#4fb8a0', '#d98a5f'];
const BACKGROUNDS = [['liso', 'Liso'], ['puntos', 'Puntos'], ['escala', 'Escala']];
const START = { x: 24, y: 40, zoom: .85 };
const NODES = [
  { id: 'zona', type: 'zone', title: 'Sistema v3', x: 40, y: 96, width: 1000, height: 648 },
  { id: 't1', type: 'terminal', title: 'Refinar primitivas v3', state: 'working', now: 'editando src/chat.css', x: 72, y: 128, width: 456, height: 320, lines: ['$ phantom run 8f2c', 'leyendo design-system/v3/primitives.css', 'editando src/chat.css'] },
  { id: 't2', type: 'terminal', title: 'Migrar tipografía a Geist', state: 'attention', now: 'elige la fuente mono', x: 552, y: 128, width: 456, height: 320, lines: ['Geist Mono cubre el terminal.', 'JetBrains Mono conserva las ligaduras.', '¿Cuál dejamos como fuente mono?'] },
  { id: 'n1', type: 'note', title: 'Decisiones pendientes', x: 72, y: 472, width: 360, height: 240, text: 'Trabajando en lima o en gris claro. Tinta de selección por dirección. Imán a 8 px o a la rejilla de 24.' },
  { id: 'r1', type: 'reference', title: 'Captura del portal', x: 456, y: 472, width: 304, height: 240, caption: 'portal-antes-despues.png' },
  { id: 't3', type: 'terminal', title: 'fix/terminal-resize', state: 'done', now: '6 archivos · 36 pruebas en verde', x: 1120, y: 128, width: 456, height: 320, lines: ['✔ 36 pruebas', '6 archivos cambiados', 'Lista para revisar'] },
  { id: 't4', type: 'terminal', title: 'Resolver conflicto de ramas', state: 'attention', now: 'conflicto en src/shell.css', x: 2040, y: 960, width: 456, height: 320, lines: ['git merge main', 'CONFLICT (content): src/shell.css', '¿Conservo tu versión o la de main?'] },
];

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const inside = (n, z) => n.x >= z.x && n.y >= z.y && n.x + n.width <= z.x + z.width && n.y + n.height <= z.y + z.height;
const bounds = list => {
  const x = Math.min(...list.map(n => n.x)), y = Math.min(...list.map(n => n.y));
  return { x, y, width: Math.max(...list.map(n => n.x + n.width)) - x, height: Math.max(...list.map(n => n.y + n.height)) - y };
};
const lodOf = zoom => zoom < .45 ? 'overview' : zoom < .7 ? 'mid' : undefined;
const labelScale = zoom => Math.min(2.4, Math.max(1, 1 / zoom));

/* Guías: bordes con bordes y centros con centros, dentro de GUIDE px de pantalla. */
function align(box, others, zoom) {
  const out = { dx: 0, dy: 0, guides: [] };
  for (const axis of ['x', 'y']) {
    const size = axis === 'x' ? 'width' : 'height', cross = axis === 'x' ? 'y' : 'x', crossSize = axis === 'x' ? 'height' : 'width';
    let best = null;
    for (const other of others) for (const a of [0, .5, 1]) for (const b of [0, .5, 1]) {
      if ((a === .5) !== (b === .5)) continue;
      const at = other[axis] + other[size] * b, diff = at - (box[axis] + box[size] * a);
      if (Math.abs(diff) * zoom <= GUIDE && (!best || Math.abs(diff) < Math.abs(best.diff))) best = { diff, at, other, edge: b };
    }
    if (!best) continue;
    out[axis === 'x' ? 'dx' : 'dy'] = best.diff;
    const from = Math.min(box[cross], best.other[cross]), to = Math.max(box[cross] + box[crossSize], best.other[cross] + best.other[crossSize]);
    out.guides.push({ axis, at: best.at, from, to, title: best.other.title, edge: best.edge === .5 ? 'centro' : axis === 'x' ? (best.edge ? 'borde derecho' : 'borde izquierdo') : (best.edge ? 'borde inferior' : 'borde superior') });
  }
  return out;
}

function State({ state, onCycle }) {
  const content = <><span className="ds-dot ds-state-dot" data-state={state} aria-hidden="true" />{WORDS[state]}</>;
  return onCycle ? <button type="button" className="ds-state-inline cv-state" title="Cambiar de estado (solo en la maqueta)" onClick={onCycle}>{content}</button> : <span className="ds-state-inline">{content}</span>;
}

/* Un panel. `force` fija un estado para la matriz de «Comportamiento». */
export function PanelView({ node, selected, single, dragging, fresh, force = '', measure, style, onCycle }) {
  const Icon = ICONS[node.type];
  return <article className={`cv-node ${selected ? 'is-selected' : ''} ${single ? 'is-single' : ''} ${dragging ? 'is-dragging' : ''} ${fresh ? 'is-fresh' : ''} ${force}`} data-id={node.id} data-state={node.state} aria-label={node.title} style={style || { left: node.x, top: node.y, width: node.width, height: node.height }}>
    <header className="cv-head">
      <Icon aria-hidden="true" />
      <span className="cv-title">{node.title}</span>
      {node.state && <State state={node.state} onCycle={onCycle} />}
      {node.now && <span className="cv-now">{node.now}</span>}
      <span className="cv-actions">
        <button type="button" className="ds-btn ds-btn--ghost ds-btn--icon ds-btn--sm" aria-label="Enfocar panel"><Maximize2 /></button>
        <button type="button" className="ds-btn ds-btn--ghost ds-btn--icon ds-btn--sm" aria-label="Opciones del panel"><MoreHorizontal /></button>
      </span>
    </header>
    <div className="cv-body">
      {node.type === 'terminal' && <div className="cv-term">{node.lines.map(line => <span key={line}>{line}</span>)}</div>}
      {node.type === 'note' && <p className="cv-note">{node.text}</p>}
      {node.type === 'reference' && <div className="cv-ref"><div><ImageIcon size={24} aria-hidden="true" /></div><span>{node.caption}</span></div>}
      <div className="cv-overview">{node.state ? <><span className="ds-dot ds-state-dot" data-state={node.state} aria-hidden="true" />{WORDS[node.state]}</> : node.type === 'note' ? 'Nota' : 'Referencia'}</div>
    </div>
    {HANDLES.map(handle => <span key={handle} className="cv-handle" data-handle={handle} />)}
    {measure && <span className="cv-measure">{measure}</span>}
  </article>;
}

function Minimap({ nodes, camera, size, selected, events, onCenter }) {
  const W = 176, H = 112;
  const view = { x: -camera.x / camera.zoom, y: -camera.y / camera.zoom, width: size.width / camera.zoom, height: size.height / camera.zoom };
  const all = bounds([...nodes, view]), scale = Math.min((W - 16) / all.width, (H - 16) / all.height);
  const ox = (W - all.width * scale) / 2 - all.x * scale, oy = (H - all.height * scale) / 2 - all.y * scale;
  const center = e => { const r = e.currentTarget.getBoundingClientRect(); onCenter((e.clientX - r.left - ox) / scale, (e.clientY - r.top - oy) / scale); };
  return <div className="cv-minimap" data-cv-ui onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); center(e); }} onPointerMove={e => { if (e.buttons === 1) center(e); }}>
    <svg width={W} height={H} role="img" aria-label="Minimapa">
      {nodes.map(n => <rect key={`${n.id}:${events[n.id]?.id || 0}`} data-pulse={events[n.id] ? '' : undefined} x={n.x * scale + ox} y={n.y * scale + oy} width={n.width * scale} height={n.height * scale} rx="1.5" data-zone={n.type === 'zone' || undefined} data-state={n.state} data-selected={selected.includes(n.id) || undefined} />)}
      <rect data-view x={view.x * scale + ox} y={view.y * scale + oy} width={view.width * scale} height={view.height * scale} rx="2" />
    </svg>
  </div>;
}

const NO_EVENTS = {};

export function LienzoPage({ dir = 'a' }) {
  const root = useRef(null), gesture = useRef(null), space = useRef(false), navTimer = useRef(null), serial = useRef(0);
  const [nodes, setNodes] = useState(NODES), [camera, setCamera] = useState(START), [selected, setSelected] = useState([]);
  const [tool, setTool] = useState('select'), [spaceHeld, setSpaceHeld] = useState(false), [magnet, setMagnet] = useState(true), [minimap, setMinimap] = useState(true);
  const [live, setLive] = useState(null), [marquee, setMarquee] = useState(null), [size, setSize] = useState({ width: 1280, height: 720 });
  const [navigating, setNavigating] = useState(false), [fresh, setFresh] = useState(null), [keyboard, setKeyboard] = useState(false);
  const [background, setBackground] = useState('escala'), [alive, setAlive] = useState(true), [tint, setTint] = useState(0), [snapStep, setSnapStep] = useState(8), [drop, setDrop] = useState(null);
  const state = useRef({}); state.current = { nodes, camera, selected, tool, magnet, size, snapStep };

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height }));
    observer.observe(root.current);
    return () => { observer.disconnect(); clearTimeout(navTimer.current); };
  }, []);

  const navigate = useCallback(next => {
    setNavigating(true); setCamera(next);
    clearTimeout(navTimer.current); navTimer.current = setTimeout(() => setNavigating(false), 220);
  }, []);
  const zoomAt = useCallback((zoom, x, y, smooth = true) => {
    const { camera: old, size: view } = state.current, next = clamp(zoom, MIN_ZOOM, MAX_ZOOM), px = x ?? view.width / 2, py = y ?? view.height / 2;
    (smooth ? navigate : setCamera)({ x: px - (px - old.x) * next / old.zoom, y: py - (py - old.y) * next / old.zoom, zoom: next });
  }, [navigate]);
  const frame = useCallback((targets, keepZoom = false) => {
    if (!targets.length) return;
    const { size: view, camera: old } = state.current, box = bounds(targets), top = 72, pad = 48;
    const zoom = keepZoom ? old.zoom : clamp(Math.min((view.width - pad * 2) / box.width, (view.height - top - pad * 2) / box.height), MIN_ZOOM, 1);
    navigate({ x: (view.width - box.width * zoom) / 2 - box.x * zoom, y: top + (view.height - top - box.height * zoom) / 2 - box.y * zoom, zoom });
  }, [navigate]);

  // La rueda necesita un listener no pasivo para poder frenar el scroll de la página.
  useEffect(() => {
    const el = root.current;
    const wheel = e => {
      if (e.target.closest('[data-cv-ui]')) return;
      e.preventDefault();
      const r = el.getBoundingClientRect(), c = state.current.camera;
      if (e.ctrlKey || e.metaKey) zoomAt(c.zoom * Math.exp(-e.deltaY * .0025), e.clientX - r.left, e.clientY - r.top, false);
      else setCamera({ ...c, x: c.x - (e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX), y: c.y - (e.shiftKey && !e.deltaX ? 0 : e.deltaY) });
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [zoomAt]);

  const down = e => {
    if (e.target.closest('[data-cv-ui]') || (e.button !== 0 && e.button !== 1)) return;
    const { nodes: all, camera: c, selected: current, tool: active } = state.current;
    const el = root.current, base = { sx: e.clientX, sy: e.clientY, camera: c, before: all, beforeSelected: current };
    const capture = () => { el.setPointerCapture(e.pointerId); el.focus({ preventScroll: true }); setKeyboard(false); };
    if (e.button === 1 || active === 'hand' || space.current) { e.preventDefault(); capture(); gesture.current = { ...base, kind: 'pan' }; setLive({ kind: 'pan' }); return; }
    const handle = e.target.closest('[data-handle]'), owner = e.target.closest('[data-id]'), node = owner && all.find(n => n.id === owner.dataset.id);
    if (node && e.target.closest('button')) { setSelected([node.id]); return; }
    if (node && handle) {
      e.preventDefault(); capture(); setSelected([node.id]);
      gesture.current = { ...base, kind: 'resize', lead: node, handle: handle.dataset.handle };
      setLive({ kind: 'resize', ids: [node.id], text: `${node.width} × ${node.height}` });
      return;
    }
    if (node) {
      const ids = e.shiftKey ? [...new Set([...current, node.id])] : current.includes(node.id) ? current : [node.id];
      setSelected(ids);
      if (!e.target.closest('.cv-head, .cv-zone-label')) return;
      e.preventDefault(); capture();
      // Mover una zona arrastra los paneles que contiene por completo.
      const moving = new Set(ids);
      for (const zone of all) if (moving.has(zone.id) && zone.type === 'zone') for (const n of all) if (n.id !== zone.id && inside(n, zone)) moving.add(n.id);
      gesture.current = { ...base, kind: 'move', lead: node, moving, originals: all.filter(n => moving.has(n.id)), statics: all.filter(n => !moving.has(n.id) && n.type !== 'zone'), started: false };
      return;
    }
    e.preventDefault(); capture();
    if (!e.shiftKey) setSelected([]);
    gesture.current = { ...base, kind: 'select', kept: e.shiftKey ? current : [] };
  };

  const move = e => {
    const g = gesture.current; if (!g) return;
    const sx = e.clientX - g.sx, sy = e.clientY - g.sy, zoom = g.camera.zoom, snapping = state.current.magnet && !e.altKey;
    const unit = state.current.snapStep, snap = value => snapping ? Math.round(value / unit) * unit : Math.round(value);
    if (g.kind === 'pan') { setCamera({ ...g.camera, x: g.camera.x + sx, y: g.camera.y + sy }); return; }
    if (g.kind === 'select') {
      const r = root.current.getBoundingClientRect(), box = { x: Math.min(g.sx, e.clientX) - r.left, y: Math.min(g.sy, e.clientY) - r.top, width: Math.abs(sx), height: Math.abs(sy) };
      setMarquee(box);
      const world = { x: (box.x - g.camera.x) / zoom, y: (box.y - g.camera.y) / zoom, width: box.width / zoom, height: box.height / zoom };
      // Paneles por intersección; zonas solo si quedan completas dentro del marco.
      const hit = g.before.filter(n => n.type === 'zone' ? inside(n, world) : n.x < world.x + world.width && n.x + n.width > world.x && n.y < world.y + world.height && n.y + n.height > world.y).map(n => n.id);
      setSelected([...new Set([...g.kept, ...hit])]);
      setLive({ kind: 'select', count: hit.length });
      return;
    }
    if (g.kind === 'move') {
      if (!g.started && Math.hypot(sx, sy) < 3) return;
      g.started = true;
      let dx = snap(g.lead.x + sx / zoom) - g.lead.x, dy = snap(g.lead.y + sy / zoom) - g.lead.y, guides = [];
      if (snapping) {
        const box = bounds(g.originals.filter(n => n.type !== 'zone').length ? g.originals.filter(n => n.type !== 'zone') : g.originals);
        const found = align({ ...box, x: box.x + dx, y: box.y + dy }, g.statics, zoom);
        dx += found.dx; dy += found.dy; guides = found.guides;
      }
      const placed = new Map(g.originals.map(n => [n.id, { x: n.x + dx, y: n.y + dy }]));
      setNodes(g.before.map(n => placed.has(n.id) ? { ...n, ...placed.get(n.id) } : n));
      setLive({ kind: 'move', ids: [...g.moving], lead: g.lead.id, guides, text: `x ${g.lead.x + dx} · y ${g.lead.y + dy}`, free: !snapping });
      return;
    }
    const o = g.lead, [minWidth, minHeight] = MIN[o.type];
    let left = o.x, top = o.y, right = o.x + o.width, bottom = o.y + o.height;
    if (g.handle.includes('e')) right = Math.max(left + minWidth, snap(right + sx / zoom));
    if (g.handle.includes('w')) left = Math.min(right - minWidth, snap(left + sx / zoom));
    if (g.handle.includes('s')) bottom = Math.max(top + minHeight, snap(bottom + sy / zoom));
    if (g.handle.includes('n')) top = Math.min(bottom - minHeight, snap(top + sy / zoom));
    setNodes(g.before.map(n => n.id === o.id ? { ...n, x: left, y: top, width: right - left, height: bottom - top } : n));
    setLive({ kind: 'resize', ids: [o.id], text: `${right - left} × ${bottom - top}`, free: !snapping });
  };

  const end = () => { gesture.current = null; setLive(null); setMarquee(null); };
  const cancel = () => { const g = gesture.current; if (!g) return false; setNodes(g.before); setSelected(g.beforeSelected); setCamera(g.camera); end(); return true; };

  const key = e => {
    if (e.target.closest('button') && e.key !== 'Escape') return;
    const { nodes: all, selected: current, camera: c } = state.current, panels = all.filter(n => n.type !== 'zone');
    if (e.key === 'Escape') { e.preventDefault(); if (!cancel()) setSelected([]); root.current.focus({ preventScroll: true }); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Space') { e.preventDefault(); space.current = true; setSpaceHeld(true); return; }
    const lower = e.key.toLowerCase();
    if (lower === 'v') setTool('select');
    if (lower === 'h') setTool('hand');
    if (e.key === '+' || e.key === '=') zoomAt(c.zoom * 1.2);
    if (e.key === '-') zoomAt(c.zoom / 1.2);
    if (e.key === '1') zoomAt(1);
    if (e.key === '2') frame(all.filter(n => current.includes(n.id)));
    if (e.key === 'Tab') {
      e.preventDefault(); setKeyboard(true);
      const index = panels.findIndex(n => n.id === current[0]), next = panels[(index + (e.shiftKey ? panels.length - 1 : 1) + (index < 0 && e.shiftKey ? 1 : 0)) % panels.length];
      setSelected([next.id]);
      const { size: view } = state.current, visible = next.x * c.zoom + c.x >= 0 && (next.x + next.width) * c.zoom + c.x <= view.width && next.y * c.zoom + c.y >= 56 && (next.y + next.height) * c.zoom + c.y <= view.height;
      if (!visible) frame([next], true);
    }
    const arrow = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (arrow && current.length) {
      e.preventDefault(); setKeyboard(true);
      const step = e.shiftKey ? GRID : state.current.snapStep;
      setNodes(all.map(n => current.includes(n.id) ? { ...n, x: n.x + arrow[0] * step, y: n.y + arrow[1] * step } : n));
    }
  };
  const keyUp = e => { if (e.code === 'Space') { space.current = false; setSpaceHeld(false); } };

  const addNote = () => {
    const { camera: c, size: view } = state.current, id = `nota-${++serial.current}`;
    const unit = state.current.snapStep, x = Math.round(((view.width / 2 - c.x) / c.zoom - 180) / unit) * unit, y = Math.round(((view.height / 2 - c.y) / c.zoom - 120) / unit) * unit;
    setNodes(all => [...all, { id, type: 'note', title: 'Nota nueva', x, y, width: 360, height: 240, text: 'Entra con opacidad y 4 px de recorrido, y queda seleccionada.' }]);
    setSelected([id]); setFresh(id);
  };
  const [mode, setMode] = useState('v3'), [sound, setSound] = useState(false), [toasts, setToasts] = useState([]), [events, setEvents] = useState(NO_EVENTS);
  const turn = useRef(0), toastTimers = useRef(new Map());
  const dismiss = useCallback(id => { clearTimeout(toastTimers.current.get(id)); toastTimers.current.delete(id); setToasts(list => list.filter(t => t.id !== id)); }, []);
  useEffect(() => () => toastTimers.current.forEach(clearTimeout), []);
  // Dispara un aviso sobre la terminal seleccionada o, si no hay, sobre la siguiente.
  const fire = kind => {
    const { nodes: all, selected: current } = state.current, terminals = all.filter(n => n.type === 'terminal');
    const target = terminals.find(n => current.includes(n.id)) || terminals[turn.current++ % terminals.length], id = ++serial.current;
    setNodes(list => list.map(n => n.id === target.id ? { ...n, state: kind, now: REASONS[kind] } : n));
    setEvents(old => ({ ...old, [target.id]: { id, kind } }));
    setToasts(list => [...list.slice(-2), { id, kind, nodeId: target.id, title: target.title, mode }]);
    // Hoy todo aviso se va a los 6,5 s. En v3 solo «Terminó»: lo que te bloquea espera a que lo atiendas.
    if (mode === 'hoy' || kind === 'done') toastTimers.current.set(id, setTimeout(() => dismiss(id), TOAST_MS));
    if (sound) beep(mode === 'hoy' ? TONES.hoy : TONES[kind]);
  };
  const visit = toast => { const node = state.current.nodes.find(n => n.id === toast.nodeId); if (node) { setSelected([node.id]); frame([node], true); } dismiss(toast.id); };
  const cycle = id => setNodes(all => all.map(n => n.id === id ? { ...n, state: NEXT_STATE[n.state], now: '' } : n));
  // Soltar archivos: el fondo marca dónde caerá la referencia, ya ajustada al imán.
  const landing = e => {
    const r = root.current.getBoundingClientRect(), { camera: c, snapStep: unit } = state.current;
    return { x: Math.round(((e.clientX - r.left - c.x) / c.zoom - 152) / unit) * unit, y: Math.round(((e.clientY - r.top - c.y) / c.zoom - 120) / unit) * unit, width: 304, height: 240 };
  };
  const dragOver = e => { if (!e.dataTransfer?.types?.includes('Files')) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; const next = landing(e); setDrop(old => old?.x === next.x && old?.y === next.y ? old : next); };
  const dropFiles = e => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    const id = `ref-${++serial.current}`, name = e.dataTransfer.files[0]?.name || 'archivo';
    setNodes(all => [...all, { id, type: 'reference', title: name.replace(/\.[^.]+$/, ''), caption: name, ...landing(e) }]);
    setSelected([id]); setFresh(id); setDrop(null);
  };
  const reset = () => { setNodes(NODES); setSelected([]); setFresh(null); setEvents(NO_EVENTS); setToasts([]); navigate(START); };

  const step = gridStep(GRID, camera.zoom), lod = lodOf(camera.zoom), worldStep = step / camera.zoom, halo = worldStep * 4;
  // La rejilla se retira al alejar: primero los puntos finos, después los mayores.
  const fadeMinor = clamp((camera.zoom - .3) / .3, 0, 1), fadeMajor = clamp((camera.zoom - .15) / .2, 0, 1);
  const mod = value => ((value % worldStep) + worldStep) % worldStep;
  const marks = useMemo(() => nodes.filter(n => n.state === 'attention').map(n => {
    const left = n.x * camera.zoom + camera.x, top = n.y * camera.zoom + camera.y, w = n.width * camera.zoom, h = n.height * camera.zoom;
    if (left < size.width && left + w > 0 && top < size.height && top + h > 0) return null;
    const cx = left + w / 2, cy = top + h / 2;
    const x = clamp(cx, 132, size.width - 132);
    // La esquina inferior derecha es del minimapa y la barra de zoom.
    return { node: n, x, y: clamp(cy, 80, size.height - (x > size.width - 340 ? 216 : 32)), angle: Math.atan2(cy - size.height / 2, cx - size.width / 2) * 180 / Math.PI + 90 };
  }).filter(Boolean), [nodes, camera, size]);

  const picked = nodes.filter(n => selected.includes(n.id)), one = picked.length === 1 ? picked[0] : null;
  const hud = live?.kind === 'move' ? <><b>Moviendo{live.ids.length > 1 ? ` ${live.ids.length} elementos` : ''}</b> · {live.text}{live.guides.map(g => ` · alineado al ${g.edge} de «${g.title}»`).join('')}{live.free ? ' · libre' : ''}</>
    : live?.kind === 'resize' ? <><b>Redimensionando</b> · {live.text}{live.free ? ' · libre' : ''}</>
    : live?.kind === 'select' ? <><b>Marco de selección</b> · {live.count} {live.count === 1 ? 'panel' : 'paneles'}</>
    : live?.kind === 'pan' ? <b>Moviendo el mapa</b>
    : one ? <><b>{one.title}</b> · {one.width} × {one.height} · x {one.x} · y {one.y}</>
    : picked.length ? <><b>{picked.length} elementos</b> · arrastra una cabecera para moverlos juntos</>
    : <>Arrastra una cabecera · arrastra el fondo para seleccionar · <b>Espacio</b> mueve el mapa</>;

  // El contenedor lleva data-v3 para que las reglas «[data-v3] .cv» alcancen a la raíz.
  return <><div data-v3={dir} style={{ display: 'contents' }}><div ref={root} tabIndex={0} className="cv" data-mode={mode} data-bg={background} data-alive={alive || undefined} data-tint={TINTS[tint] ? '' : undefined} onDragOver={dragOver} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget)) setDrop(null); }} onDrop={dropFiles} data-tool={tool === 'hand' || spaceHeld ? 'hand' : 'select'} data-gesture={live?.kind} data-navigating={navigating || undefined} aria-label="Lienzo v3 de ejemplo"
    style={{ '--cv-inv': 1 / camera.zoom, '--cv-label': labelScale(camera.zoom), '--cv-grid': `${step}px`, '--cv-gx': `${camera.x}px`, '--cv-gy': `${camera.y}px`, '--cv-wstep': `${worldStep}px`, '--cv-halo': `${halo}px`, '--cv-fade-minor': fadeMinor, '--cv-fade-major': fadeMajor, ...(TINTS[tint] ? { '--cv-project': TINTS[tint] } : {}) }}
    onPointerDown={down} onPointerMove={move} onPointerUp={end} onPointerCancel={cancel} onKeyDown={key} onKeyUp={keyUp} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) { space.current = false; setSpaceHeld(false); } }}>
    <div className="cv-world" data-lod={lod} style={{ transform: `translate(${Math.round(camera.x)}px, ${Math.round(camera.y)}px) scale(${camera.zoom})` }}>
      {[...nodes.filter(n => n.type === 'zone'), ...nodes.filter(n => n.type !== 'zone')].map(node => {
        const isSelected = selected.includes(node.id), dragging = live?.kind === 'move' && live.ids.includes(node.id), single = isSelected && selected.length === 1 && !live;
        const measure = live?.ids?.[0] === node.id && live.kind === 'resize' ? live.text : live?.kind === 'move' && live.lead === node.id ? live.text : null;
        if (node.type === 'zone') return <section key={node.id} className={`cv-zone ${isSelected ? 'is-selected' : ''} ${single ? 'is-single' : ''} ${dragging ? 'is-dragging' : ''}`} data-id={node.id} aria-label={`Zona: ${node.title}`} style={{ left: node.x, top: node.y, width: node.width, height: node.height }}>
          <header className="cv-zone-label"><i aria-hidden="true" />{node.title}<b>{nodes.filter(n => n.type !== 'zone' && inside(n, node)).length}</b></header>
          {HANDLES.map(handle => <span key={handle} className="cv-handle" data-handle={handle} />)}
          {measure && <span className="cv-measure">{measure}</span>}
        </section>;
        // Halo: los puntos del fondo alrededor del panel, alineados con la rejilla del mundo.
        const left = node.x - halo, top = node.y - halo;
        return <React.Fragment key={node.id}>
          {mode === 'v3' && alive && events[node.id] && <>
            <span key={`onda-${events[node.id].id}`} className="cv-shock" aria-hidden="true" data-state={events[node.id].kind} style={{ left: left - halo * 2, top: top - halo * 2, width: node.width + halo * 6, height: node.height + halo * 6, backgroundPosition: `${-mod(left - halo * 2)}px ${-mod(top - halo * 2)}px` }} />
            <span key={`aro-${events[node.id].id}`} className="cv-burst" aria-hidden="true" data-state={events[node.id].kind} style={{ left: node.x, top: node.y, width: node.width, height: node.height }} />
          </>}
          <span className="cv-aura" aria-hidden="true" data-state={node.state} data-selected={isSelected || undefined} data-dragging={dragging || undefined} style={{ left, top, width: node.width + halo * 2, height: node.height + halo * 2, backgroundPosition: `${-mod(left)}px ${-mod(top)}px` }} />
          <PanelView node={node} selected={isSelected} single={single} dragging={dragging} fresh={fresh === node.id} force={isSelected && keyboard && !live ? 'is-focus' : ''} measure={measure} onCycle={() => cycle(node.id)} />
        </React.Fragment>;
      })}
      {drop && <span className="cv-drop" aria-hidden="true" style={{ left: drop.x, top: drop.y, width: drop.width, height: drop.height }} />}
      {live?.guides?.map(g => <span key={g.axis} className="cv-guide" data-axis={g.axis} style={g.axis === 'x' ? { left: g.at, top: g.from, height: g.to - g.from } : { top: g.at, left: g.from, width: g.to - g.from }} />)}
    </div>
    {marquee && <div className="cv-marquee" style={{ left: marquee.x, top: marquee.y, width: marquee.width, height: marquee.height }} />}
    {marks.map(mark => <button key={mark.node.id} type="button" className="cv-mark" data-cv-ui style={{ left: mark.x, top: mark.y }} title={`${WORDS.attention} · ${mark.node.now}`} onClick={() => { setSelected([mark.node.id]); frame([mark.node], true); }}>
      <Navigation2 style={{ transform: `rotate(${mark.angle}deg)` }} aria-hidden="true" /><span>{mark.node.title}</span>
    </button>)}

    <div className="cv-bar cv-top" data-cv-ui>
      <button type="button" className="ds-btn ds-btn--ghost ds-btn--sm" onClick={addNote}><Plus />Nota</button>
      <button type="button" className="ds-btn ds-btn--ghost ds-btn--sm" aria-pressed={magnet} title="Imán: rejilla de 8 px y guías de alineación. Alt lo suelta mientras arrastras." onClick={() => setMagnet(on => !on)}><Magnet />Imán</button>
      <div className="ds-seg cv-seg-text" role="radiogroup" aria-label="Paso del imán">
        {[8, 24].map(value => <button key={value} type="button" role="radio" aria-checked={snapStep === value} disabled={!magnet} title={value === 24 ? 'El imán cae en los puntos de la rejilla' : 'Imán fino, tres pasos por punto'} onClick={() => setSnapStep(value)}>{value} px</button>)}
      </div>
      <button type="button" className="ds-btn ds-btn--ghost ds-btn--icon ds-btn--sm" aria-label="Restablecer el ejemplo" title="Restablecer" onClick={reset}><RotateCcw /></button>
      <i aria-hidden="true" />
      <span className="cv-hud" role="status">{hud}</span>
    </div>

    <div className="cv-bar cv-alerts" data-cv-ui role="toolbar" aria-label="Avisos">
      <span className="cv-hud">Avisos</span>
      <div className="ds-seg cv-seg-text" role="radiogroup" aria-label="Versión de los avisos">
        {[['hoy', 'Hoy'], ['v3', 'v3']].map(([value, label]) => <button key={value} type="button" role="radio" aria-checked={mode === value} title={value === 'hoy' ? 'Reproduce el aviso de producción: mismo marcado, estilos, texto, duración y tono' : 'Propuesta v3'} onClick={() => { setMode(value); setToasts([]); }}>{label}</button>)}
      </div>
      <i aria-hidden="true" />
      {FIRE.map(([kind, label]) => <button key={kind} type="button" className="ds-btn ds-btn--ghost ds-btn--sm" title="Dispara el aviso sobre la terminal seleccionada, o sobre la siguiente" onClick={() => fire(kind)}><span className="ds-dot ds-state-dot" data-state={kind} aria-hidden="true" />{label}</button>)}
      <i aria-hidden="true" />
      <button type="button" className="ds-btn ds-btn--ghost ds-btn--sm" aria-pressed={sound} onClick={() => setSound(on => !on)}>Sonido</button>
    </div>
    {mode === 'v3' && <div className="cv-toasts" data-cv-ui aria-live="polite">
      {toasts.map(toast => <div key={toast.id} className="cv-toast" data-state={toast.kind}>
        <span className="ds-dot ds-state-dot" data-state={toast.kind} aria-hidden="true" />
        <span className="cv-toast-text"><b>{toast.title}</b><span>{WORDS[toast.kind]} · {REASONS[toast.kind]}</span></span>
        <button type="button" className="ds-btn ds-btn--secondary ds-btn--sm" onClick={() => visit(toast)}>Ir</button>
        <button type="button" className="ds-btn ds-btn--ghost ds-btn--icon ds-btn--sm" aria-label="Cerrar aviso" onClick={() => dismiss(toast.id)}><X /></button>
        {toast.kind === 'done' && <i className="cv-toast-time" aria-hidden="true" />}
      </div>)}
    </div>}
    <div className="cv-bar cv-ground" data-cv-ui role="toolbar" aria-label="Fondo del lienzo">
      <span className="cv-hud">Fondo</span>
      <div className="ds-seg cv-seg-text" role="radiogroup" aria-label="Rejilla">
        {BACKGROUNDS.map(([value, label]) => <button key={value} type="button" role="radio" aria-checked={background === value} onClick={() => setBackground(value)}>{label}</button>)}
      </div>
      <i aria-hidden="true" />
      <button type="button" className="ds-btn ds-btn--ghost ds-btn--sm" aria-pressed={alive} title="Fondo y paneles reaccionan a los estados: luz que recorre el borde, aro que respira, ondas y latidos" onClick={() => setAlive(on => !on)}>Vivo</button>
      <button type="button" className="ds-btn ds-btn--ghost ds-btn--sm" aria-pressed={!!TINTS[tint]} title="Matiz del proyecto en el fondo. Cada clic prueba otro color de ejemplo" onClick={() => setTint(index => (index + 1) % TINTS.length)}>Matiz</button>
    </div>
    {minimap && <Minimap events={mode === 'v3' ? events : NO_EVENTS} nodes={nodes} camera={camera} size={size} selected={selected} onCenter={(x, y) => setCamera(c => ({ ...c, x: size.width / 2 - x * c.zoom, y: size.height / 2 - y * c.zoom }))} />}
    <div className="cv-bar cv-tools" data-cv-ui role="toolbar" aria-label="Navegación del lienzo">
      <div className="ds-seg" role="radiogroup" aria-label="Herramienta">
        <button type="button" role="radio" aria-checked={tool === 'select'} aria-label="Seleccionar" title="Seleccionar · V" onClick={() => setTool('select')}><MousePointer2 /></button>
        <button type="button" role="radio" aria-checked={tool === 'hand'} aria-label="Mover mapa" title="Mover mapa · H · mantén Espacio" onClick={() => setTool('hand')}><Hand /></button>
      </div>
      <i aria-hidden="true" />
      <button type="button" className="ds-btn ds-btn--ghost ds-btn--icon" aria-label="Alejar" title="Alejar · −" disabled={camera.zoom <= MIN_ZOOM} onClick={() => zoomAt(camera.zoom / 1.2)}><Minus /></button>
      <button type="button" className="ds-btn ds-btn--ghost cv-zoom" title="Zoom real · 1" aria-label={`Zoom ${Math.round(camera.zoom * 100)} %. Volver al 100 %`} onClick={() => zoomAt(1)}>{Math.round(camera.zoom * 100)} %</button>
      <button type="button" className="ds-btn ds-btn--ghost ds-btn--icon" aria-label="Acercar" title="Acercar · +" disabled={camera.zoom >= MAX_ZOOM} onClick={() => zoomAt(camera.zoom * 1.2)}><Plus /></button>
      <i aria-hidden="true" />
      <button type="button" className="ds-btn ds-btn--ghost ds-btn--icon" aria-label="Ajustar todos los paneles" title="Ajustar todo" onClick={() => frame(nodes)}><Scan /></button>
      <button type="button" className="ds-btn ds-btn--ghost ds-btn--icon" aria-label="Minimapa" aria-pressed={minimap} title="Minimapa" onClick={() => setMinimap(on => !on)}><MapIcon /></button>
    </div>
  </div></div>
    {mode === 'hoy' && <div className="toast-stack cv-today" aria-live="polite">
      {toasts.map(toast => <div className={`toast ${toast.kind === 'blocked' ? 'error' : ''}`} key={toast.id}>{toast.kind === 'blocked' ? <X size={16} /> : <Check size={16} />}<span>{toast.title}: {TODAY_TEXT[toast.kind]}.</span><button className="icon-button" aria-label="Cerrar aviso" onClick={() => dismiss(toast.id)}><X size={14} /></button></div>)}
    </div>}
  </>;
}

/* ---------- Comportamiento ---------- */

const SAMPLE = { id: 'muestra', type: 'terminal', title: 'Primitivas', state: 'idle', lines: ['$ phantom run 8f2c', 'editando src/chat.css'] };
const BOX = { left: 30, top: 36, width: 290, height: 170 };
const SPECS = [
  ['Reposo', 'Borde fino al 8 % sobre --surface. Sin sombra: el panel se separa del fondo por el gris, no por el brillo.', {}],
  ['Puntero encima', 'El borde sube al 16 % y aparecen las acciones de la cabecera, que ya tenían su hueco reservado.', { force: 'is-hover' }],
  ['Seleccionado', 'Aro de 1,5 px con la tinta de foco de la dirección y cuatro asas. No lleva sombra.', { selected: true, single: true }],
  ['Arrastrando', 'La única sombra del lienzo. Las guías aparecen al alinear bordes o centros; la etiqueta da la posición.', { selected: true, dragging: true, measure: 'x 72 · y 128', guide: true }],
  ['Redimensionando', 'Desde cualquier borde o esquina. La etiqueta muestra la medida y respeta el mínimo del tipo de panel.', { selected: true, single: true, measure: '456 × 320' }],
  ['Foco de teclado', 'Con Tab o flechas la selección suma un halo, para distinguir quién recibe el teclado.', { selected: true, single: true, force: 'is-focus' }],
  ['Trabajando', 'Una luz recorre el borde, el cursor parpadea y el punto late. Es el único estado con movimiento continuo en el panel.', { node: { state: 'working' } }],
  ['Te necesita', 'El aro ámbar respira y el punto emite un anillo cada 2,4 s. Si queda fuera de pantalla deja una marca en el borde.', { node: { state: 'attention' } }],
  ['Vista general', 'Por debajo del 45 % el panel se resume: título y estado crecen para seguir siendo legibles.', { lod: 'overview', node: { state: 'done' } }],
];
const CHANGES = [
  ['Fondo y panel', 'Negro sobre negro: el panel casi no se separa del lienzo.', '--bg #0a0a0a bajo --surface #141414, con borde fino al 8 %.'],
  ['Puntero y selección', 'El borde al pasar el puntero y el de selección usan el mismo blanco al 22 %; la selección añade sombra.', 'Puntero 16 %, selección aro de 1,5 px con tinta de foco y asas. Tres estados que no se confunden.'],
  ['Sombras', 'Sombra en reposo, al seleccionar y al arrastrar.', 'Solo al arrastrar: la sombra significa «esto está en el aire».'],
  ['Cambiar tamaño', 'Un asa de 22 px abajo a la derecha, invisible hasta pasar el puntero.', 'Ocho asas: cuatro bordes y cuatro esquinas, con etiqueta de medida.'],
  ['Rejilla', 'Decorativa: los puntos no intervienen al mover.', 'Imán a 8 px y guías de alineación con otros paneles. Alt lo suelta.'],
  ['Estado del panel', 'La palabra de estado se tiñe y «Trabajando» anima el borde entero.', 'Punto de color y palabra en tinta normal. Solo «Te necesita» tiñe el aro.'],
  ['Zona', 'Etiqueta en píldora y contorno doble al seleccionar.', 'Etiqueta de texto con punto y el mismo aro de selección que un panel.'],
  ['Teclado', 'Tab recorre los paneles; no se pueden mover sin ratón.', 'Flechas mueven 8 px (Mayús, 24 px) y Esc cancela el gesto en curso.'],
];
const GESTURES = [
  ['Arrastrar la cabecera', 'Mueve el panel. Con varios seleccionados se mueven juntos; una zona arrastra los paneles que contiene por completo.', 'Hoy'],
  ['Arrastrar con el imán', 'La posición cae en múltiplos de 8 px y se pega a bordes y centros de otros paneles a menos de 6 px de pantalla.', 'En producción (interruptor «Imán» en Vista del canvas)'],
  [<><kbd>Alt</kbd> al arrastrar</>, 'Suelta el imán: movimiento libre al píxel.', 'En producción'],
  [<><kbd>Esc</kbd> durante un gesto</>, 'Devuelve paneles, selección y cámara a como estaban al empezar.', 'En producción'],
  ['Arrastrar un borde o esquina', 'Cambia el tamaño. Mínimos: terminal 400 × 240, nota 320 × 240, referencia 180 × 150, zona 240 × 160.', 'En producción: ocho asas; los bordes solo cambian el cursor'],
  ['Clic en un panel', 'Lo selecciona. Si queda recortado por el borde, la cámara lo centra sin cambiar el zoom.', 'Hoy'],
  [<><kbd>Mayús</kbd> + clic</>, 'Suma el panel a la selección.', 'Hoy'],
  ['Arrastrar el fondo', 'Marco de selección: los paneles entran por intersección; las zonas, solo si caben enteras.', 'Hoy'],
  [<><kbd>Espacio</kbd> + arrastrar · botón central · <kbd>H</kbd></>, 'Mueve el mapa. En producción suelta con inercia.', 'Hoy'],
  ['Rueda o trackpad', <>Desplaza el mapa. Con <kbd>Ctrl</kbd> o pellizco, zoom hacia el cursor entre 15 % y 180 %.</>, 'Hoy'],
  ['Doble clic en la cabecera', 'Enfoca el panel a pantalla completa; Esc vuelve al mapa.', 'Hoy · no está en la maqueta'],
  [<><kbd>Tab</kbd></>, 'Selecciona el siguiente panel y lo trae a la vista si no cabe.', 'Hoy'],
  ['Flechas', <>Mueven la selección 8 px; con <kbd>Mayús</kbd>, 24 px.</>, 'En producción con <kbd>Alt</kbd> + flechas'],
  [<><kbd>1</kbd> · <kbd>2</kbd> · <kbd>+</kbd> <kbd>−</kbd></>, 'Zoom real, ajustar a la selección, acercar y alejar.', 'Hoy'],
  ['Pegar o soltar', 'Archivos y enlaces entran como referencias y el texto como nota, donde está el puntero.', 'Hoy · no está en la maqueta'],
  ['Alejar el zoom', 'Cuatro niveles: completo desde 70 %, medio 45–70 %, lejos 25–45 % y muy lejos bajo 25 %. Cabecera y cuerpo se reescalan para leerse a tamaño real.', 'Hoy'],
  ['Sesión que te necesita fuera de pantalla', 'Marca en el borde más cercano; un clic lleva la cámara hasta ella.', 'Hoy · ahora con el título'],
];

const GROUND = [
  ['Plano y más oscuro', 'El fondo es --bg, un paso por debajo de los paneles, sin viñeta ni degradados.'],
  ['Rejilla con escala', 'Puntos finos y uno mayor cada cuatro. Con el imán a 24 px, el panel cae donde hay un punto.'],
  ['Se retira al alejar', 'Bajo 60 % los puntos finos se apagan; bajo 35 %, también los mayores. La vista general queda limpia.'],
  ['Responde al gesto', 'Al mover o redimensionar la rejilla sube un paso; al soltar archivos marca dónde caerá la referencia.'],
  ['Zonas como suelo', 'Un tinte al 4 % dentro de la zona; al arrastrarla sube al 8 %.'],
  ['Matiz del proyecto', 'El color del proyecto al 5 % en el fondo y en la tinta de los puntos. Opcional.'],
];
const GROUND_STATES = [
  ['Seleccionado', 'Los puntos alrededor del panel se encienden en tinta clara.', 'Fijo'],
  ['Arrastrando', 'El halo va con el panel a plena intensidad y la rejilla entera sube.', 'Mientras dura el gesto'],
  ['Trabajando', 'Los puntos de alrededor toman el color de trabajo y laten despacio.', 'Latido de 2 s'],
  ['Te necesita', 'Halo ámbar tenue y una onda de puntos que sale del panel hacia fuera.', 'Onda cada 2,4 s'],
  ['Lista', 'Dos ondas verdes al terminar y después silencio.', 'Dos veces'],
  ['En reposo', 'Nada: el fondo no se mueve si no hay nada que decir.', '—'],
];
const ALERTS = [
  ['Aviso', 'Arriba a la derecha. Mismo icono de visto verde para «te necesita» y para «terminó»; solo el error cambia.', 'Punto del color del estado, título, palabra y motivo, y un botón «Ir» que lleva la cámara al panel.'],
  ['Duración', 'Todos se van solos a los 6,5 s, también los que te bloquean.', '«Terminó» se va a los 6,5 s con una línea de tiempo. «Te necesita» y «Falló» esperan a que los atiendas.'],
  ['Sonido', 'Un único tono (660 Hz, 180 ms) para todo.', 'Una firma por estado: dos notas que suben, una nota suave, dos notas graves.'],
  ['Panel', 'El aro ámbar aparece sin transición; no hay gesto de llegada.', 'Un aro del color del estado sale del panel una vez y después queda el gesto continuo del estado.'],
  ['Fondo', 'No participa.', 'Una onda de puntos más amplia que el halo sale del panel una vez.'],
  ['Minimapa', 'El panel queda en ámbar, sin movimiento.', 'El rectángulo del panel late una vez al llegar el aviso.'],
];
const PANEL_MOTION = [
  ['Activo (seleccionado)', 'El aro aparece y las cuatro asas entran con un salto corto; el halo del fondo se enciende.', 'Una vez, 180 ms'],
  ['Trabajando', 'Una luz recorre el borde del panel, el cursor de la última línea parpadea y el punto late.', 'Continuo, vuelta de 3,2 s'],
  ['Te necesita', 'El aro ámbar respira hacia fuera y el punto emite un anillo, al compás de la onda del fondo.', 'Continuo, 2,4 s'],
  ['Lista', 'Un destello verde del borde y el punto salta una vez.', 'Una vez, 0,9 s'],
  ['Cambio de estado', 'La palabra nueva entra con un fundido de 2 px.', 'Una vez, 180 ms'],
  ['En reposo', 'Quieto.', '—'],
];

function Spec({ title, text, node, lod, guide, ...view }) {
  const scale = lod ? .42 : .8, label = labelScale(scale);
  return <figure className="cv-spec">
    <div className="cv-spec-stage cv" data-alive="" style={{ '--cv-inv': 1 / scale, '--cv-label': label }}>
      <div className="cv-world" data-lod={lod} style={{ transform: `scale(${scale})` }}>
        <PanelView node={{ ...SAMPLE, ...node }} {...view} style={lod ? { left: 56, top: 64, width: 552, height: 320 } : BOX} />
        {guide && <span className="cv-guide" data-axis="x" style={{ left: BOX.left, top: 0, height: 260 }} />}
      </div>
    </div>
    <figcaption><h3>{title}</h3><p>{text}</p></figcaption>
  </figure>;
}

export function ComportamientoPage({ dir = 'a' }) {
  return <V3Page dir={dir}>
    <header className="v3p-head">
      <h1>Lienzo · comportamiento</h1>
      <p>Qué cambia en el lienzo con el sistema v3 y cómo responde cada elemento. La historia «Lienzo» es la maqueta interactiva de esta página; desde el 2026-12-01 están en producción el aspecto del panel y de la zona (aro de 1,5 px en tinta de foco, sin sombra al seleccionar), la rejilla «escala», las ocho asas, el imán de 8 px, Esc, Alt + flechas y los avisos de `.app-notice`. También lo están el fondo vivo y el movimiento por estado. La columna «Hoy» de las tablas describe el estado anterior a esas entregas.</p>
    </header>

    <section className="v3p-section">
      <h2>Qué mejora</h2>
      <table className="cv-table">
        <thead><tr><th>Aspecto</th><th>Hoy</th><th>Con v3</th></tr></thead>
        <tbody>{CHANGES.map(([name, before, after]) => <tr key={name}><td>{name}</td><td>{before}</td><td style={{ whiteSpace: 'normal' }}>{after}</td></tr>)}</tbody>
      </table>
    </section>

    <section className="v3p-section">
      <h2>Estados de un panel</h2>
      <p className="v3p-note">Cada estado cambia una sola cosa: el borde, el aro, la sombra o el punto.</p>
      <div className="cv-specs">{SPECS.map(([title, text, view]) => <Spec key={title} title={title} text={text} {...view} />)}</div>
    </section>

    <section className="v3p-section">
      <h2>El fondo</h2>
      <p className="v3p-note">Lo más quieto de la pantalla, pero no inerte. En la maqueta, la barra «Fondo» cambia la rejilla y apaga o enciende cada efecto; un clic en la palabra de estado de un panel lo hace pasar al siguiente.</p>
      <table className="cv-table">
        <thead><tr><th>Mejora</th><th>Cómo queda</th></tr></thead>
        <tbody>{GROUND.map(([name, text]) => <tr key={name}><td>{name}</td><td style={{ whiteSpace: 'normal' }}>{text}</td></tr>)}</tbody>
      </table>
      <h3>Los estados llegan al fondo</h3>
      <table className="cv-table">
        <thead><tr><th>Estado</th><th>Qué hace el fondo alrededor del panel</th><th>Movimiento</th></tr></thead>
        <tbody>{GROUND_STATES.map(([name, text, motion]) => <tr key={name}><td>{name}</td><td>{text}</td><td>{motion}</td></tr>)}</tbody>
      </table>
      <h3>Y el panel se mueve con ellos</h3>
      <table className="cv-table">
        <thead><tr><th>Estado</th><th>Qué hace el panel</th><th>Movimiento</th></tr></thead>
        <tbody>{PANEL_MOTION.map(([name, text, motion]) => <tr key={name}><td>{name}</td><td>{text}</td><td>{motion}</td></tr>)}</tbody>
      </table>
      <p className="v3p-note">El movimiento solo anima opacidad y máscara, nunca medidas. Con «reducir movimiento» el halo queda fijo y no hay ondas.</p>
    </section>

    <section className="v3p-section">
      <h2>Avisos</h2>
      <p className="v3p-note">Qué pasa cuando una sesión vigilada cambia de estado. En la maqueta, la barra «Avisos» los dispara; «Hoy» reproduce el aviso anterior (un solo tono de 660 Hz, `.toast`), que producción ya sustituyó por `.app-notice` (src/notices.css: punto de estado, «palabra · motivo», «Ir», cerrar; «Terminó» a los 6,5 s, «Te necesita» y «Falló» esperan; firma de sonido por estado). Aquí «v3» es la propuesta y producción la sigue sin el trazo de tiempo animado de la maqueta.</p>
      <table className="cv-table">
        <thead><tr><th>Pieza</th><th>Hoy</th><th>Con v3</th></tr></thead>
        <tbody>{ALERTS.map(([name, before, after]) => <tr key={name}><td>{name}</td><td>{before}</td><td style={{ whiteSpace: 'normal' }}>{after}</td></tr>)}</tbody>
      </table>
    </section>

    <section className="v3p-section">
      <h2>Gestos</h2>
      <table className="cv-table">
        <thead><tr><th>Gesto</th><th>Qué pasa</th><th>Estado</th></tr></thead>
        <tbody>{GESTURES.map(([gesture, result, status], index) => <tr key={index}><td>{gesture}</td><td>{result}</td><td>{status}</td></tr>)}</tbody>
      </table>
    </section>

    <section className="v3p-section">
      <h2>Decisiones pendientes</h2>
      <ol className="ds-state-rules">
        <li><span>1</span><span>Paso del imán: decidido y en producción, 8 px.</span></li>
        <li><span>2</span><span>«Trabajando»: decidido y en producción, lima solo en el punto con pulso; el borde lleva una luz fina en tinta.</span></li>
        <li><span>3</span><span>Tinta de selección: decidido y en producción, blanco al 60 % (`--focus-ink`).</span></li>
        <li><span>4</span><span>Sombra al seleccionar: decidido y en producción, se retira; solo flota el panel arrastrado o enfocado.</span></li>
        <li><span>5</span><span>Fondo vivo: en producción, cada panel con su desfase; fuera de pantalla se pausa y bajo el 45 % de zoom no se pinta.</span></li>
        <li><span>6</span><span>Color en el fondo: el halo usa el color del estado, lo que estira la regla «el color va solo en el punto». Se conserva así en producción.</span></li>
      </ol>
    </section>
  </V3Page>;
}

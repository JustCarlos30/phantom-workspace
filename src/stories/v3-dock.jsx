import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CircleHelp, Hand, Layers, Map as MapIcon, Maximize, MessageCircle, Minus, MoreHorizontal, MousePointer2, Plus } from 'lucide-react';
import '../../design-system/v3/tokens.css';
import '../../design-system/v3/primitives.css';
import '../../design-system/v3/sidebar-page.css';
import '../../design-system/v3/dock.css';
import '../../design-system/v3/dock-page.css';
import ActivityNotch from '../components/ActivityNotch';
import { PhantomFace } from '../components/Glyphs';
import { PANEL_ICONS } from '../components/PanelIcons';
import { CommentIcon, FitIcon, HandIcon, HelpIcon, MinimapIcon, MinusIcon, PlusIcon, SelectIcon } from '../components/ShellIcons.jsx';
import { HUBS, HUB_DOCK, HUB_MORE } from '../hooks/hubs.mjs';
import { COMMANDS, formatBinding } from '../hooks/workspace-commands.mjs';
import { useFitDensity } from '../hooks/useFitDensity';
import { activity as baseActivity, need } from './fixtures';
import { Select } from './v3-select';

const noop = () => {};
const FIT = ['full', 'compact', 'tight'];
const QUICK = [['browser', 'Navegador'], ['note', 'Nota'], ['zone', 'Zona']];
const NEW_KBD = 'Ctrl T';

/* ---------- Escenarios (SYNTHETIC) ----------
   state: lo que dice el control de estado. lead: el primero que te necesita. */
export const DOCK_SETS = {
  'en-orden': { label: 'Todo en orden', state: 'rest' },
  trabajando: { label: '3 en curso', state: 'working', working: 3 },
  'te-necesita': { label: '1 te necesita', state: 'attention', count: 1, lead: { what: 'Pide permiso', where: 'Sesión de ejemplo', age: 'hace 4 min' } },
  'te-necesitan': { label: '12 te necesitan', state: 'attention', count: 12, working: 2, lead: { what: 'Pregunta cómo seguir', where: 'Migración sintética de datos con un nombre largo', age: 'hace 21 min' } },
  muchos: { label: '140 te necesitan', state: 'attention', count: 140, lead: { what: 'Conflicto al integrar', where: 'rama-sintetica', age: 'hace 2 h' } },
  desactualizado: { label: 'Dato desactualizado', state: 'attention', count: 2, stale: true, lead: { what: 'Pide permiso', where: 'Sesión de ejemplo', age: 'hace 9 min' } },
  cargando: { label: 'Cargando', state: 'loading' },
  'sin-conexion': { label: 'Sin conexión', state: 'offline' },
};
const WORD = { rest: 'Todo en orden', loading: 'Cargando…', offline: 'Sin conexión' };
const MOOD = { rest: 'calm', working: 'working', attention: 'grin', loading: 'unsure', offline: 'asleep' };
const countText = n => (n > 99 ? '99+' : String(n));
const statusWord = s => s.state === 'attention' ? (s.count === 1 ? 'te necesita' : 'te necesitan') : s.state === 'working' ? 'en curso' : WORD[s.state];

// El mismo escenario como modelo de actividad de producción, para ActivityNotch.
function activityOf(s) {
  const now = baseActivity.now, at = { at: now };
  const fresh = { tasks: at, sessions: at, merges: at };
  return {
    ...baseActivity,
    connected: s.state !== 'offline',
    sources: s.state === 'loading' ? {} : s.stale ? { ...fresh, sessions: { error: 'SYNTHETIC' } } : fresh,
    needs: Array.from({ length: s.count || 0 }, (_, i) => ({ ...need, key: `need-${i}`, headline: s.lead?.what, title: s.lead?.where, at: now - 4 * 60000 })),
    // `step`: the step in progress the model publishes; with Titi the dock says it («Leyendo …»).
    current: Array.from({ length: s.working || 0 }, (_, i) => ({ id: `w-${i}`, key: `session:w-${i}`, tone: 'working', step: i ? '' : 'Read design-system/v3/dock.css' })),
  };
}

/* ---------- Hoy: la franja inferior de producción ----------
   Mismo DOM que src/App.jsx (.create-dock) y src/components/Canvas.jsx
   (.canvas-navigation) tras «barras del lienzo» (2026-11-30); el CSS es el de
   producción (shell.css). BarTip y roveToolbar se copian para no montar Canvas. */
const kbdOf = id => formatBinding(COMMANDS.find(command => command.id === id)?.defaultBinding);
const BarTipToday = ({ children, kbd, end = false }) => <span className={`bar-tip${end ? ' bar-tip--end' : ''}`} role="tooltip">{children}{kbd && <kbd>{kbd}</kbd>}</span>;
function roveToday(event) {
  const step = { ArrowRight: 1, ArrowLeft: -1, Home: 0, End: 0 }[event.key];
  if (step === undefined || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const items = [...event.currentTarget.querySelectorAll('button:not(:disabled)')].filter(el => !el.closest('[role="menu"]') && el.getClientRects().length);
  const at = items.indexOf(document.activeElement);
  if (at < 0) return;
  event.preventDefault();
  (event.key === 'Home' ? items[0] : event.key === 'End' ? items.at(-1) : items[(at + step + items.length) % items.length]).focus();
}

export function DockToday({ scenario = DOCK_SETS['te-necesita'], identity = false }) {
  const fit = useFitDensity(FIT);
  return <div ref={fit} role="toolbar" aria-label="Crear panel · hoy" onKeyDown={roveToday} className="create-dock activity-dock">
    <ActivityNotch activity={activityOf(scenario)} open={false} onToggle={noop} identity={identity} />
    <div className="dock-main">
      <i aria-hidden="true" />
      <button className="dock-action dock-primary" data-type="terminal" aria-label="Nueva sesión"><PlusIcon size={16} aria-hidden="true" /><span>Nueva sesión</span><kbd className="dock-kbd" aria-hidden="true">{kbdOf('create-terminal')}</kbd></button>
      <span className="dock-group" role="group" aria-label="Colocar en el mapa">{QUICK.map(([type, name]) => { const Icon = PANEL_ICONS[type]; return <button key={type} className="dock-action" data-type={type} aria-label={name}><Icon size={16} aria-hidden="true" /><BarTipToday kbd={kbdOf(`create-${type}`)}>{name}</BarTipToday></button>; })}</span>
      <i aria-hidden="true" />
      <span className="dock-group" role="group" aria-label="Hubs del proyecto">{HUB_DOCK.map(type => { const Icon = PANEL_ICONS[type]; return <button key={type} className="dock-action dock-hub" data-hub={type} aria-label={HUBS[type].name}><Icon size={16} aria-hidden="true" /><span>{HUBS[type].name}</span><BarTipToday>{HUBS[type].hint}</BarTipToday></button>; })}<button className="dock-action dock-hub dock-more" aria-label="Más" aria-haspopup="menu" aria-expanded={false}><MoreHorizontal size={16} aria-hidden="true" /><BarTipToday end>Más hubs y herramientas</BarTipToday></button></span>
    </div>
  </div>;
}

const TOOLS_TODAY = [['select', 'Herramienta de selección', 'Seleccionar', 'V', SelectIcon], ['hand', 'Herramienta de mano', 'Mover el mapa · mantén Espacio', 'H', HandIcon], ['comment', 'Herramienta de comentarios', 'Comentar', 'C', CommentIcon]];
export function NavToday({ comments = 0, zoom = 79 }) {
  const fit = useFitDensity(FIT);
  const [tool, setTool] = useState('select'), [minimap, setMinimap] = useState(false);
  return <section className="canvas"><div className="canvas-view-controls">
    <div ref={fit} className="canvas-navigation" role="toolbar" aria-label="Navegación del canvas · hoy" onKeyDown={roveToday}>
      <div className="nav-tools" role="radiogroup" aria-label="Herramientas del canvas · hoy">{TOOLS_TODAY.map(([id, label, name, key, Icon]) => {
        const open = id === 'comment' ? comments : 0;
        return <button key={id} type="button" role="radio" className={`nav-tool${id === 'hand' ? ' nav-extra' : ''}`} aria-label={open ? `${label}, ${open} sin resolver` : label} aria-checked={tool === id} onClick={() => setTool(id)}><Icon size={16} />{open > 0 && <b className="comment-count" aria-hidden="true">{countText(open)}</b>}<BarTipToday kbd={key}>{name}</BarTipToday></button>;
      })}</div><i aria-hidden="true" />
      <button type="button" className="nav-step" aria-label="Alejar" disabled={zoom <= 15}><MinusIcon size={16} /><BarTipToday kbd="−">Alejar</BarTipToday></button>
      <button type="button" className="zoom-value" aria-label={`Zoom ${zoom}%. Opciones de zoom`} aria-expanded={false}><span>{zoom}</span>{' '}%</button>
      <button type="button" className="nav-step" aria-label="Acercar" disabled={zoom >= 180}><PlusIcon size={16} /><BarTipToday kbd="+">Acercar</BarTipToday></button><i aria-hidden="true" />
      <button type="button" aria-label="Ajustar todos los paneles"><FitIcon size={16} /><BarTipToday kbd={kbdOf('fit-all')}>Ajustar todos los paneles</BarTipToday></button>
      <button type="button" className="view-toggle" aria-label="Mostrar minimapa" aria-pressed={minimap} onClick={() => setMinimap(v => !v)}><MinimapIcon size={16} /><BarTipToday>{minimap ? 'Ocultar minimapa' : 'Mostrar minimapa'}</BarTipToday></button>
      <button type="button" className="nav-extra" aria-label="Gestos y atajos del canvas" aria-expanded={false}><HelpIcon size={16} /><BarTipToday kbd="?" end>Gestos y atajos</BarTipToday></button>
    </div>
  </div></section>;
}

/* ---------- Después: las dos barras v3 ---------- */

const Tip = ({ children, kbd, end = false }) => <span className={`ds-tip${end ? ' ds-tip--end' : ''}`} role="tooltip">{children}{kbd && <kbd>{kbd}</kbd>}</span>;

// ← → Inicio Fin recorren la barra, como pide role="toolbar".
function roving(event) {
  const step = { ArrowRight: 1, ArrowLeft: -1, Home: 0, End: 0 }[event.key];
  if (step === undefined || event.altKey || event.ctrlKey || event.metaKey) return;
  const items = [...event.currentTarget.querySelectorAll(':scope > button:not(:disabled), :scope > .ds-bar-group > button:not(:disabled)')].filter(el => el.offsetParent);
  const at = items.indexOf(document.activeElement);
  if (at < 0) return;
  event.preventDefault();
  (event.key === 'Home' ? items[0] : event.key === 'End' ? items.at(-1) : items[(at + step + items.length) % items.length]).focus();
}

function useFit(forced) {
  const auto = useFitDensity(FIT), node = useRef(null);
  return el => {
    node.current = el;
    if (!el) return;
    if (forced) el.dataset.fit = forced; else auto(el);
  };
}

/* Barra de crear. Un control de estado («Te necesitan»), el primario
   «Nueva sesión», lo que se coloca en el mapa y los hubs del proyecto. */
export function DockV3({ scenario = DOCK_SETS['te-necesita'], identity = false, busy = false, fit, defaultMenu = false, defaultTray = false, tip = null }) {
  const s = scenario;
  const [menu, setMenu] = useState(defaultMenu), [tray, setTray] = useState(defaultTray);
  const root = useRef(null), more = useRef(null), list = useRef(null), byUser = useRef(false), ref = useFit(fit);
  useEffect(() => {
    if (!menu) return undefined;
    // Abierto por la persona: el foco entra al menú. Abierto de fábrica (casos): no se roba.
    if (byUser.current) list.current?.querySelector('button')?.focus();
    const outside = e => { if (!root.current?.contains(e.target)) setMenu(false); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [menu]);
  const closeMenu = () => { setMenu(false); more.current?.focus(); };
  const word = statusWord(s);
  const spoken = s.state === 'attention' ? `${s.count} ${word}${s.lead ? `. ${s.lead.where}: ${s.lead.what}, ${s.lead.age}` : ''}` : s.state === 'working' ? `${s.working} en curso` : word;
  return <div ref={el => { root.current = el; ref(el); }} className="ds-bar ds-dock" role="toolbar" aria-label="Crear y atender" onKeyDown={e => { if (e.key === 'Escape' && menu) closeMenu(); else roving(e); }}>
    <button type="button" className="ds-btn ds-btn--ghost ds-dock-status" data-state={s.state} aria-label={`${spoken}${s.stale ? '. Algunos datos pueden estar desactualizados' : ''}`} aria-expanded={tray} onClick={() => setTray(v => !v)}>
      {identity ? <span className="ds-dock-face" aria-hidden="true"><PhantomFace mood={MOOD[s.state]} size={16} /></span> : <i className="ds-dock-dot" aria-hidden="true" />}
      {(s.state === 'working' || s.state === 'attention') && <b className="ds-dock-count">{s.state === 'working' ? s.working : countText(s.count)}</b>}
      <span className="ds-dock-word">{word}</span>
      {s.stale && <i className="ds-dock-stale" aria-hidden="true" />}
      {s.state === 'attention' && s.lead && <span className="ds-dock-lead" aria-hidden="true">{s.lead.what} · {s.lead.where} <time>· {s.lead.age}</time></span>}
      <Tip>{s.state === 'attention' ? 'Abrir lo que te necesita' : 'Abrir actividad'}{s.stale ? ' · dato de hace más de 45 s' : ''}</Tip>
    </button>
    <i className="ds-bar-sep" aria-hidden="true" />
    <button type="button" className="ds-btn ds-btn--primary ds-dock-new" disabled={busy}><Plus aria-hidden="true" />Nueva sesión<kbd className="ds-dock-kbd" aria-hidden="true">{NEW_KBD}</kbd></button>
    <span className="ds-bar-group" role="group" aria-label="Colocar en el mapa">
      {QUICK.map(([type, name]) => { const Icon = PANEL_ICONS[type]; return <button key={type} type="button" className={`ds-btn ds-btn--ghost ds-btn--icon${tip === type ? ' is-tip' : ''}`} aria-label={name} disabled={busy}><Icon aria-hidden="true" /><Tip>{name}</Tip></button>; })}
    </span>
    <i className="ds-bar-sep" aria-hidden="true" />
    <span className="ds-bar-group" role="group" aria-label="Hubs del proyecto">
      {HUB_DOCK.map(type => { const Icon = PANEL_ICONS[type]; return <button key={type} type="button" className="ds-btn ds-btn--ghost ds-dock-hub" aria-label={HUBS[type].name} disabled={busy}><Icon aria-hidden="true" /><span>{HUBS[type].name}</span><Tip>{HUBS[type].hint}</Tip></button>; })}
      <button ref={more} type="button" className="ds-btn ds-btn--ghost ds-btn--icon" aria-label="Más" aria-haspopup="menu" aria-expanded={menu} disabled={busy} onClick={() => { byUser.current = true; setMenu(v => !v); }}><MoreHorizontal aria-hidden="true" /><Tip end>Más hubs y herramientas</Tip></button>
    </span>
    {menu && <div ref={list} className="ds-dock-menu" role="menu" aria-label="Más hubs" onKeyDown={e => {
      if (e.key === 'Escape' || e.key === 'Tab') { e.stopPropagation(); if (e.key === 'Escape') closeMenu(); else setMenu(false); return; }
      const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (!step) return;
      e.preventDefault(); e.stopPropagation();
      const items = [...e.currentTarget.querySelectorAll('button')], at = items.indexOf(document.activeElement);
      items[(at + step + items.length) % items.length].focus();
    }}>
      {HUB_MORE.map(type => { const Icon = PANEL_ICONS[type]; return <button key={type} type="button" role="menuitem" title={HUBS[type].hint} onClick={closeMenu}><Icon aria-hidden="true" />{HUBS[type].name}</button>; })}
      <hr />
      <button type="button" role="menuitem" onClick={closeMenu}><Layers aria-hidden="true" />Todas las herramientas</button>
    </div>}
  </div>;
}

const TOOLS = [['select', 'Seleccionar', 'V', MousePointer2], ['hand', 'Mover el mapa', 'H', Hand], ['comment', 'Comentar', 'C', MessageCircle]];

/* Barra de navegación del lienzo: herramienta, zoom y vista. */
export function CanvasNavV3({ zoom: initial = 79, comments = 0, defaultTool = 'select', defaultMinimap = false, fit, tip = null }) {
  const [tool, setTool] = useState(defaultTool), [zoom, setZoom] = useState(initial), [minimap, setMinimap] = useState(defaultMinimap);
  const ref = useFit(fit);
  const step = factor => setZoom(z => Math.max(15, Math.min(180, Math.round(z * factor))));
  return <div ref={ref} className="ds-bar ds-nav" role="toolbar" aria-label="Navegación del lienzo" onKeyDown={roving}>
    <span className="ds-bar-group" role="radiogroup" aria-label="Herramienta">
      {TOOLS.map(([id, name, key, Icon]) => { const n = id === 'comment' ? comments : 0; return <button key={id} type="button" role="radio" aria-checked={tool === id} aria-label={`${name}${n ? `, ${n} sin resolver` : ''}`} className={`ds-btn ds-btn--ghost ds-nav-tool${n ? '' : ' ds-btn--icon'}${id === 'hand' ? ' ds-nav-extra' : ''}${tip === id ? ' is-tip' : ''}`} onClick={() => setTool(id)}><Icon aria-hidden="true" />{n > 0 && <b className="ds-nav-n" aria-hidden="true">{countText(n)}</b>}<Tip kbd={key}>{name}</Tip></button>; })}
    </span>
    <i className="ds-bar-sep" aria-hidden="true" />
    <button type="button" className="ds-btn ds-btn--ghost ds-btn--icon ds-nav-step" aria-label="Alejar" disabled={zoom <= 15} onClick={() => step(1 / 1.2)}><Minus aria-hidden="true" /><Tip kbd="−">Alejar</Tip></button>
    <button type="button" className="ds-btn ds-btn--ghost ds-nav-zoom" aria-label={`Zoom ${zoom} %. Opciones de zoom`} aria-haspopup="menu">{zoom} %<Tip>Opciones de zoom</Tip></button>
    <button type="button" className="ds-btn ds-btn--ghost ds-btn--icon ds-nav-step" aria-label="Acercar" disabled={zoom >= 180} onClick={() => step(1.2)}><Plus aria-hidden="true" /><Tip kbd="+">Acercar</Tip></button>
    <i className="ds-bar-sep" aria-hidden="true" />
    <button type="button" className="ds-btn ds-btn--ghost ds-btn--icon" aria-label="Ajustar todos los paneles"><Maximize aria-hidden="true" /><Tip kbd="1">Ver todo el mapa</Tip></button>
    <button type="button" className="ds-btn ds-btn--ghost ds-btn--icon" aria-label="Minimapa" aria-pressed={minimap} onClick={() => setMinimap(v => !v)}><MapIcon aria-hidden="true" /><Tip>{minimap ? 'Ocultar minimapa' : 'Mostrar minimapa'}</Tip></button>
    <button type="button" className="ds-btn ds-btn--ghost ds-btn--icon ds-nav-extra" aria-label="Gestos y atajos del lienzo" aria-haspopup="dialog"><CircleHelp aria-hidden="true" /><Tip kbd="?" end>Gestos y atajos</Tip></button>
  </div>;
}

/* ---------- Página Antes / Después ---------- */

// Producción tras «barras del lienzo» (2026-11-30). Antes: píldora de 64 px y caja de 48 px,
// siete iconos sin nombre, herramienta activa en blanco y − + ? ▾ como caracteres.
const OBSERVED = [
  'Una receta para las dos barras, con tokens de producción (shell.css): caja de 40 px, controles de 32 px, radio 10 por fuera y 6 por dentro, hairline con sombra interior y --shadow-chrome.',
  'El estado es un solo botón fantasma: punto de 6 px, número en mono, palabra y el motivo del primero tras un hairline. El color vive solo en el punto.',
  '«Nueva sesión» es el único botón lleno, con su atajo dentro en mono; ocupado pasa a plano gris.',
  'Lo que se coloca en el mapa va solo con icono y su etiqueta; los hubs con icono y nombre; «Más» abre el menú de filas de 32 px.',
  'La herramienta activa es un plano gris; V, H y C viven en la etiqueta.',
  'Menos, más, ajustar, minimapa y ayuda son iconos del mismo trazo; el zoom va en mono («79 %»).',
  'Titi vive fuera del dock, a su derecha y sobre su línea de base (36 px), y el dock calla en reposo; Concentración lo esconde. La navegación sube 8 px solo si el lienzo libre mide menos de 900 px (data-nav-lift).',
  'Diferencias con «Después»: el atajo usa el formato de producción (Ctrl+Shift+T), los nombres accesibles siguen siendo los de producción («Herramienta de selección», «Gestos y atajos del canvas») y la etiqueta de «Ajustar» dice «Ajustar todos los paneles».',
];
const CHANGES = [
  'Una sola receta para las dos barras: 40 px de alto, controles de 32 px, radio 10 por fuera y 6 por dentro, hairline y la sombra de lo que flota.',
  'El estado dice lo que pasa: punto, «2 te necesitan» y el primero de la lista (qué pide, dónde y desde cuándo). Un clic abre la bandeja.',
  'El ámbar vive solo en el punto. En curso: punto lima que late. Sin conexión o dato viejo: punto hueco.',
  '«Nueva sesión» es el único botón lleno, con su atajo dentro.',
  'Dos grupos separados por un hairline: lo que colocas en el mapa (solo icono) y los hubs del proyecto (icono y nombre).',
  'Cada botón de solo icono dice su nombre y su atajo al pasar el ratón o al enfocarlo.',
  'La herramienta activa se marca con un plano gris, no con blanco. Los atajos pasan a la etiqueta.',
  'Menos, más, ajustar y ayuda son iconos del mismo trazo; el zoom va en mono y no baila.',
  'Con poco ancho la barra no hace scroll: suelta primero el motivo y los nombres de los hubs, luego la palabra de estado y el atajo.',
];

const px = n => `${Math.round(n)} px`;
function measure(stage, bars) {
  const [dock, nav] = bars.map(sel => stage.querySelector(sel));
  if (!dock || !nav) return null;
  const controls = [...dock.querySelectorAll('button'), ...nav.querySelectorAll('button')].filter(el => el.getClientRects().length);
  const heights = new Set(), radii = new Set();
  let glyphs = 0, named = 0;
  for (const el of controls) {
    const style = getComputedStyle(el);
    heights.add(Math.round(el.getBoundingClientRect().height));
    radii.add(style.borderTopLeftRadius);
    const text = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) || [...el.children].some(c => c.tagName !== 'svg' && c.getClientRects().length && getComputedStyle(c).position !== 'absolute' && c.textContent.trim());
    if (!el.querySelector('svg') && el.textContent.trim().length <= 1) glyphs++;
    if (text || el.querySelector('.ds-tip')) named++;
  }
  return { dock: px(dock.getBoundingClientRect().height), nav: px(nav.getBoundingClientRect().height), dockRadius: getComputedStyle(dock).borderTopLeftRadius, heights: [...heights].sort((a, b) => a - b).join(' · '), radii: radii.size, glyphs, named: `${named} de ${controls.length}` };
}

function Reading({ title, data, list, listTitle }) {
  return <div className="v3dk-read">
    <h3 className="v3sp-h">{title}</h3>
    <dl className="v3sp-dl">
      <dt>Alto del dock</dt><dd>{data?.dock ?? '—'}</dd>
      <dt>Alto de la navegación</dt><dd>{data?.nav ?? '—'}</dd>
      <dt>Radio del dock</dt><dd>{data?.dockRadius ?? '—'}</dd>
      <dt>Altos de control (px)</dt><dd>{data?.heights ?? '—'}</dd>
      <dt>Radios de control distintos</dt><dd>{data?.radii ?? '—'}</dd>
      <dt>Caracteres usados como icono</dt><dd>{data?.glyphs ?? '—'}</dd>
      <dt>Botones que dicen su nombre</dt><dd>{data?.named ?? '—'}</dd>
    </dl>
    <h3 className="v3sp-h v3dk-read-h">{listTitle}</h3>
    <ul className="v3sp-list">{list.map(item => <li key={item}>{item}</li>)}</ul>
  </div>;
}

// Dos paneles apagados bajo las barras: el borde y la sombra se juzgan sobre contenido, no sobre negro.
const Ghosts = () => <><div className="v3dk-ghost v3dk-ghost--a" aria-hidden="true" /><div className="v3dk-ghost v3dk-ghost--b" aria-hidden="true" /></>;

export function StageToday({ scenario, identity, comments }) {
  return <div className="app-shell v3dk-today"><div className="canvas-region"><Ghosts /><DockToday scenario={scenario} identity={identity} /><NavToday comments={comments} /></div></div>;
}
export function StageV3({ scenario, identity, comments, dir = 'a', ...rest }) {
  return <div className="v3dk-after" data-v3={dir}><Ghosts /><div className="v3dk-strip"><DockV3 scenario={scenario} identity={identity} {...rest} /><CanvasNavV3 comments={comments} /></div></div>;
}

const WIDTHS = [{ value: 'full', label: 'Todo el ancho' }, { value: '1100', label: '1100 px' }, { value: '860', label: '860 px' }, { value: '640', label: '640 px' }];

export function DockPage({ dir = 'a' }) {
  const [set, setSet] = useState('te-necesita'), [width, setWidth] = useState('full'), [titi, setTiti] = useState('no');
  const [data, setData] = useState({ before: null, after: null });
  const before = useRef(null), after = useRef(null);
  const scenario = DOCK_SETS[set], identity = titi === 'si', comments = set === 'te-necesitan' ? 3 : 0;
  useLayoutEffect(() => {
    const read = () => setData({ before: before.current && measure(before.current, ['.create-dock', '.canvas-navigation']), after: after.current && measure(after.current, ['.ds-dock', '.ds-nav']) });
    const frame = requestAnimationFrame(() => requestAnimationFrame(read));
    return () => cancelAnimationFrame(frame);
  }, [set, width, titi, dir]);
  const style = width === 'full' ? undefined : { maxWidth: `${width}px` };
  return <div className="v3sp v3dk">
    <div className="v3sp-bar" data-v3={dir}>
      <h1 className="v3sp-title">Barras del lienzo · antes y después</h1>
      <label className="v3sp-ctl"><span className="v3sp-ctl-label">Estado</span><Select aria-label="Estado" size="sm" value={set} onChange={setSet} options={Object.entries(DOCK_SETS).map(([value, s]) => ({ value, label: s.label }))} /></label>
      <label className="v3sp-ctl"><span className="v3sp-ctl-label">Ancho del lienzo</span><Select aria-label="Ancho del lienzo" size="sm" value={width} onChange={setWidth} options={WIDTHS} /></label>
      <label className="v3sp-ctl"><span className="v3sp-ctl-label">Titi</span><Select aria-label="Titi" size="sm" value={titi} onChange={setTiti} options={[{ value: 'no', label: 'Sin Titi' }, { value: 'si', label: 'Con Titi' }]} /></label>
      <p className="v3sp-notes"><span>Datos <b>SYNTHETIC</b>.</span><span>«Hoy» monta el dock y la navegación de producción con su CSS.</span><span>«Hoy» es ya la producción (barras del lienzo, 2026-11-30; una sola fila con --nav-width y Titi fuera del dock, 2026-12-01). Difiere de «Después»: el hueco del dock lo marca el ancho natural de la navegación y la voz del dock sale de titi-voice.mjs. La bandeja que se abre al pulsar el estado no cambia.</span></p>
    </div>
    <section className="v3dk-row">
      <header className="v3sp-col-head" data-v3={dir}>Hoy <small>producción · src/App.jsx y src/components/Canvas.jsx</small></header>
      <div ref={before} className="v3dk-stage" style={style}><StageToday scenario={scenario} identity={identity} comments={comments} /></div>
    </section>
    <section className="v3dk-row">
      <header className="v3sp-col-head" data-v3={dir}>Después <small>sistema v3 · design-system/v3/dock.css</small></header>
      <div ref={after} className="v3dk-stage" style={style}><StageV3 scenario={scenario} identity={identity} comments={comments} dir={dir} /></div>
    </section>
    <div className="v3dk-reads" data-v3={dir}>
      <Reading title="Hoy · medido" data={data.before} listTitle="Lo observado" list={OBSERVED} />
      <Reading title="Después · medido" data={data.after} listTitle="Qué cambia" list={CHANGES} />
    </div>
  </div>;
}

/* ---------- Casos ---------- */

const Case = ({ title, note, children }) => <article className="v3dk-case"><header className="v3sp-cell-head">{title}{note && <small>{note}</small>}</header><div className="v3dk-case-body">{children}</div></article>;

export function DockCasesPage({ dir = 'a' }) {
  return <div className="v3sp v3dk" data-v3={dir}>
    <div className="v3sp-bar"><h1 className="v3sp-title">Barras del lienzo · casos</h1><p className="v3sp-notes"><span>Datos <b>SYNTHETIC</b>.</span><span>Cada estado del control «Te necesitan», las tres densidades y los estados de la navegación.</span></p></div>
    <div className="v3dk-cases">
      <h2 className="v3dk-h">Estado</h2>
      {Object.entries(DOCK_SETS).map(([key, s]) => <Case key={key} title={s.label} note={{ desactualizado: 'Punto hueco tras el número: alguna fuente no respondió.', muchos: 'El número se detiene en 99+.', trabajando: 'Punto lima que late; texto en gris: no pide nada.', 'te-necesitan': 'El motivo trunca; el número nunca.' }[key]}><DockV3 scenario={s} fit="full" /></Case>)}
      <Case title="Con Titi" note="La cara sustituye al punto y lleva el ánimo; el número sigue en tinta."><DockV3 scenario={DOCK_SETS['te-necesita']} identity fit="full" /></Case>
      <Case title="Bandeja abierta" note="El control queda marcado mientras la bandeja está abierta."><DockV3 scenario={DOCK_SETS['te-necesita']} defaultTray fit="full" /></Case>

      <h2 className="v3dk-h">Densidad</h2>
      <Case title="Completa" note="Motivo del primero y nombres de los hubs."><DockV3 scenario={DOCK_SETS['te-necesitan']} fit="full" /></Case>
      <Case title="Compacta" note="Sin motivo; hubs solo con icono."><DockV3 scenario={DOCK_SETS['te-necesitan']} fit="compact" /></Case>
      <Case title="Ajustada" note="Punto y número; el primario pierde el atajo."><DockV3 scenario={DOCK_SETS['te-necesitan']} fit="tight" /></Case>

      <h2 className="v3dk-h">Crear y hubs</h2>
      <Case title="Etiqueta de un botón de icono" note="Aparece al pasar el ratón o con el foco."><div className="v3dk-room"><DockV3 scenario={DOCK_SETS['en-orden']} fit="compact" tip="note" /></div></Case>
      <Case title="Menú «Más» abierto" note="Esc cierra y devuelve el foco; ↑ ↓ recorren."><div className="v3dk-room v3dk-room--menu"><DockV3 scenario={DOCK_SETS['en-orden']} fit="full" defaultMenu /></div></Case>
      <Case title="Ocupado" note="Mientras se prepara un panel no se puede crear otro."><DockV3 scenario={DOCK_SETS.trabajando} fit="full" busy /></Case>

      <h2 className="v3dk-h">Navegación del lienzo</h2>
      <Case title="Seleccionar"><CanvasNavV3 fit="full" /></Case>
      <Case title="Mover el mapa, con minimapa"><CanvasNavV3 fit="full" defaultTool="hand" defaultMinimap /></Case>
      <Case title="Comentar, 3 sin resolver"><CanvasNavV3 fit="full" defaultTool="comment" comments={3} /></Case>
      <Case title="Zoom al mínimo" note="Alejar se apaga."><CanvasNavV3 fit="full" zoom={15} /></Case>
      <Case title="Zoom al máximo" note="Acercar se apaga."><CanvasNavV3 fit="full" zoom={180} /></Case>
      <Case title="Etiqueta con atajo"><div className="v3dk-room v3dk-room--in"><CanvasNavV3 fit="full" tip="hand" /></div></Case>
      <Case title="Compacta" note="Sin los pasos de zoom."><CanvasNavV3 fit="compact" comments={3} /></Case>
      <Case title="Ajustada" note="Sin mano ni ayuda."><CanvasNavV3 fit="tight" /></Case>
    </div>
  </div>;
}

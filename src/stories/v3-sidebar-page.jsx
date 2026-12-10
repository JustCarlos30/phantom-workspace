import React, { useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { PanelLeftClose, PanelLeftOpen, Search, Settings2, X } from 'lucide-react';
import '../../design-system/v3/tokens.css';
import '../../design-system/v3/primitives.css';
import '../../design-system/v3/states.css';
import '../../design-system/v3/sidebar.css';
import '../../design-system/v3/sidebar-page.css';
import ProjectSwitcher, { ProjectMark } from '../components/ProjectSwitcher';
import Spaces from '../components/Spaces';
import SidebarPanels from '../components/SidebarPanels';
import RailUsage from '../components/RailUsage';
import { OrchestratorRailEntry } from '../components/OrchestratorHub';
import { VoiceLauncher } from '../components/VoiceProvider';
import { buildSessionRows } from '../hooks/sidebarModel.mjs';
import { SidebarV3 } from './v3-sidebar';
import { Select } from './v3-select';
import { buildScenario, LIMIT_SETS, PROJECT_SETS, SESSION_SETS } from './v3-sidebar-scenarios';

const noop = () => {};
// Mismas etiquetas que src/App.jsx (connectionLabel).
const HOST_LABEL = { connected: 'Host local conectado', reconnecting: 'Reconectando con el host…', disconnected: 'Host desconectado' };
// SidebarV3 llama «offline» a lo que el escenario llama «disconnected».
const AFTER_STATUS = { disconnected: 'offline' };
const forAfter = s => (AFTER_STATUS[s.connection.status] ? { ...s, connection: { ...s.connection, status: AFTER_STATUS[s.connection.status] } } : s);
const countRows = s => buildSessionRows(s.nodes, s.sessions).rows.length;

const BEFORE = { rail: '.project-rail', scroll: '.rail-panel-scroll', rows: '.rail-session-row' };
const AFTER = { rail: '.ds-sb', scroll: '.ds-sb-scroll, .ds-sb-rail-list', rows: '.ds-sb-session, .ds-sb-rail-list > .ds-sb-tile:not(.ds-sb-tile-more)' };

const OBSERVED = [
  'Cada sesión ocupa dos líneas: título y, debajo, estado y hora, aunque no pase nada.',
  'El estado se escribe en cada fila («Trabajando», «En espera»…), no solo cuando importa.',
  'Antes de la primera sesión se apilan proyecto, espacio, Bandeja y el rótulo «Sesiones».',
  'Cada fila tiene dos destinos: ir al panel y el botón Enfocar.',
  '«En el mapa» lista todos los paneles sueltos y compite por el alto con las sesiones.',
  'Los límites muestran todos los proveedores y ventanas: con cinco, el pie crece.',
  'Solo aparecen las sesiones del proyecto activo; las de otros proyectos no se ven.',
];
const CHANGES = [
  'Sin columna de puntos: marca del proveedor, título y meta. El reposo en gris y sin hora hasta pasar el ratón.',
  'Trabajando: tinta plena y marca que respira muy leve; te necesita: título en negrita, motivo debajo y un punto ámbar, el único color de la lista.',
  'Aire: filas de 36 px (56 px con motivo), 24 px entre grupos; la compacta (32/48 px) solo si se pide.',
  'Agrupar por estado (Te necesitan, Trabajando, Resto) o por proyecto.',
  'Máximo 5 filas por grupo y «Mostrar N más»; con más de 10 sesiones «Resto» arranca plegado.',
  'Cabecera de proyecto de 52 px con el espacio en segunda línea; Buscar y Bandeja a 36 px, atajo solo al pasar el ratón.',
  'Solo la lista hace scroll: barra fina que aparece al pasar el ratón y desvanecido de 16 px donde hay contenido oculto.',
  'Pie: filas de 32 px; el porcentaje solo toma color por encima del 70 %.',
  'Los paneles de una sesión cuelgan de ella al seleccionarla; el resto se pliega en «En el mapa».',
  'Límites al pie, una línea por proveedor; con más de 3, solo los 2 más cargados.',
  'Proyecto y espacio en un solo selector; Buscar y Bandeja son filas.',
];

/* ---------- Hoy: el rail de producción ---------- */

// Mismo montaje que src/App.jsx (aside#project-rail): cabecera, Buscar y Bandeja, lista y pie.
export function RailToday({ scenario: s, collapsed = false, onCollapse, frameRef, className = '', initialMenu = null }) {
  const [menu, setMenu] = useState(initialMenu);
  const workspace = s.workspace;
  const status = s.connection.status;
  const label = HOST_LABEL[status] || 'Conexión no disponible';
  const activeSpace = s.spaces.spaces.find(space => space.id === s.spaces.active) || null;
  const toggle = () => onCollapse?.(!collapsed);
  return <div ref={frameRef} className={`v3sp-frame v3sp-before ${className}`}>
    <div className={`app-shell${collapsed ? ' rail-collapsed' : ''}`}>
      <aside className="project-rail rail-open" aria-label="Navegación del espacio · hoy" onClickCapture={stopVoice}>
        <div className="brand rail-head">
          <ProjectSwitcher projects={s.workspaces} active={workspace} open={menu === 'project'} onOpenChange={value => setMenu(value ? 'project' : null)} onSelect={noop} onOpenFolder={noop} busy={false} />
          <Spaces key={workspace.id} spaces={s.spaces.spaces} active={s.spaces.active} nodes={workspace.nodes || []} open={menu === 'space'} onOpenChange={value => setMenu(value ? 'space' : null)} onSelect={noop} onCreate={noop} onRename={noop} onRemove={noop} />
          <button className="rail-collapse icon-button" aria-label={collapsed ? 'Expandir barra lateral' : 'Contraer barra lateral'} title={collapsed ? 'Expandir barra lateral' : 'Contraer barra lateral'} aria-expanded={!collapsed} onClick={toggle}>{collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}</button>
          <button className="rail-close icon-button" aria-label="Cerrar proyectos" onClick={noop}><X size={16} /></button>
        </div>
        {collapsed && <button className="rail-collapsed-project" onClick={toggle} title={workspace.path} aria-label={`${workspace.name}${activeSpace ? ` / ${activeSpace.name}` : ''} · Expandir barra lateral`}><ProjectMark project={workspace} small /></button>}
        <div className="rail-actions">
          <button type="button" className="rail-search rail-action" title="Buscar paneles · Ctrl Mayús F" onClick={noop}><span className="rail-action-icon" aria-hidden="true"><Search size={16} /></span><span>Buscar</span><kbd aria-hidden="true">Ctrl Mayús F</kbd></button>
          <OrchestratorRailEntry pending={s.hubPending} active={false} onClick={noop} />
        </div>
        <SidebarPanels nodes={s.nodes} types={s.types} selected={s.selected} focused={s.focused} sessions={s.sessions} onJump={noop} onFocus={noop} onMap={noop} />
        <RailFoot scenario={s} hostLabel={label} />
      </aside>
    </div>
  </div>;
}

// El pie real (RailUsage) con sus hijos de App: Voz y Configuración.
export function RailFoot({ scenario: s, hostLabel }) {
  const status = s.connection.status;
  return <RailUsage data={s.limits.data} loading={s.limits.loading} error={s.limits.error} onRefresh={noop} connection={s.connection} hostLabel={hostLabel} onRetryHost={noop}>
    <VoiceLauncher disabled={status !== 'connected'} />
    <button className="icon-button" title="Configuración" aria-label="Configuración" onClick={noop}><Settings2 size={16} /></button>
  </RailUsage>;
}

// El dictado real abriría el micrófono: se corta el clic antes de llegar al botón.
export const stopVoice = e => { if (e.target.closest?.('.voice-launcher')) e.stopPropagation(); };

/* ---------- Lectura en vivo ---------- */

function hasText(el) {
  for (const node of el.childNodes) if (node.nodeType === 3 && node.textContent.trim()) return true;
  return false;
}

// Color con alfa visible y saturación HSL > 15 %.
function isColored(css) {
  const m = css.match(/rgba?\(([^)]+)\)/);
  if (!m) return false;
  const [r, g, b, a = 1] = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
  if (!(a > 0)) return false;
  const max = Math.max(r, g, b) / 255, min = Math.min(r, g, b) / 255, l = (max + min) / 2;
  if (max === min) return false;
  return (max - min) / (1 - Math.abs(2 * l - 1)) > 0.15;
}

function measure(frame, sel) {
  const rail = frame.querySelector(sel.rail);
  if (!rail) return null;
  const r = rail.getBoundingClientRect();
  const scroll = [...frame.querySelectorAll(sel.scroll)].find(el => el.getClientRects().length);
  const s = scroll?.getBoundingClientRect();
  const top = Math.max(r.top, s?.top ?? r.top), bottom = Math.min(r.bottom, s?.bottom ?? r.bottom);
  const rows = [...frame.querySelectorAll(sel.rows)].map(el => el.getBoundingClientRect()).filter(b => b.height > 0);
  const sizes = new Set(), colors = new Set();
  let colored = 0;
  for (const el of [rail, ...rail.querySelectorAll('*')]) {
    const box = el.getBoundingClientRect();
    if (box.width <= 1 || box.height <= 1) continue;
    const style = getComputedStyle(el);
    if (style.visibility === 'hidden' || Number(style.opacity) === 0) continue;
    const text = hasText(el);
    if (text) {
      sizes.add(Math.round(parseFloat(style.fontSize) * 10) / 10);
      colors.add(style.color);
    }
    if ((text && isColored(style.color)) || isColored(style.backgroundColor)) colored += 1;
  }
  return {
    visible: rows.filter(b => b.top >= top - 0.5 && b.bottom <= bottom + 0.5).length,
    heights: [...new Set(rows.map(b => Math.round(b.height)))].sort((a, b) => a - b),
    height: r.height,
    head: s ? s.top - r.top : null,
    list: s ? s.height : null,
    foot: s ? r.bottom - s.bottom : null,
    sizes: [...sizes].sort((a, b) => a - b),
    colors: colors.size,
    colored,
  };
}

function useMeasure(frameRef, sel, deps) {
  const [m, setM] = useState(null);
  useLayoutEffect(() => {
    const frame = frameRef.current;
    if (!frame) return undefined;
    let raf = 0;
    const run = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => setM(measure(frame, sel))); };
    setM(measure(frame, sel));
    const resize = new ResizeObserver(run);
    resize.observe(frame);
    const mutation = new MutationObserver(run);
    mutation.observe(frame, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-expanded', 'hidden', 'class', 'open'] });
    return () => { cancelAnimationFrame(raf); resize.disconnect(); mutation.disconnect(); };
  }, deps);
  return m;
}

const px = v => (v == null ? '—' : `${Math.round(v)} px`);

function Lectura({ dir, frameRef, sel, deps, total, title, items }) {
  const m = useMeasure(frameRef, sel, deps);
  const rowText = !m?.heights.length ? '—' : m.heights.length === 1 ? `${m.heights[0]} px` : `${m.heights[0]}–${m.heights[m.heights.length - 1]} px`;
  const chrome = m?.head != null && m.height ? `${Math.round(((m.head + m.foot) / m.height) * 100)} %` : '—';
  return <aside data-v3={dir} className="v3sp-read" aria-label={`Lectura · ${title}`}>
    <section className="v3sp-section">
      <h3 className="v3sp-h">Lectura</h3>
      <p className="v3sp-sub">Medido en vivo en esta columna</p>
      <dl className="v3sp-dl">
        <dt>Sesiones a la vista</dt><dd data-measure="visible">{m ? `${m.visible} / ${total}` : '—'}</dd>
        <dt>Alto de fila</dt><dd>{rowText}</dd>
        <dt>Cabecera</dt><dd>{px(m?.head)}</dd>
        <dt>Lista</dt><dd>{px(m?.list)}</dd>
        <dt>Pie</dt><dd>{px(m?.foot)}</dd>
        <dt>Cabecera y pie</dt><dd>{chrome}</dd>
        <dt>Tamaños de letra</dt><dd>{m ? m.sizes.length : '—'}</dd>
        <dt>Colores de texto</dt><dd>{m ? m.colors : '—'}</dd>
        <dt>Elementos con color</dt><dd data-measure="colored">{m ? m.colored : '—'}</dd>
      </dl>
      {m?.sizes.length > 0 && <p className="v3sp-sizes">{m.sizes.join(' · ')} px</p>}
    </section>
    <section className="v3sp-section">
      <h3 className="v3sp-h">{title}</h3>
      <ul className="v3sp-list">{items.map(text => <li key={text}>{text}</li>)}</ul>
    </section>
  </aside>;
}

/* ---------- Controles ---------- */

function Seg({ label, value, options, onChange }) {
  return <div className="v3sp-ctl">
    <span className="v3sp-ctl-label" aria-hidden="true">{label}</span>
    <div className="ds-seg" role="radiogroup" aria-label={label}>
      {options.map(([v, text]) => <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)}>{text}</button>)}
    </div>
  </div>;
}

function Pick({ label, value, sets, onChange }) {
  const id = useId();
  const options = useMemo(() => sets.map(set => ({ value: set.id, label: set.label })), [sets]);
  return <div className="v3sp-ctl">
    <label className="v3sp-ctl-label" htmlFor={id}>{label}</label>
    <Select id={id} size="sm" searchable={false} value={value} options={options} onChange={onChange} />
  </div>;
}

const noteOf = (sets, id) => sets.find(set => set.id === id)?.note;

/* ---------- Página Antes / Después ---------- */

export function SidebarPage({ dir = 'a' }) {
  const [sessions, setSessions] = useState('tipico');
  const [limits, setLimits] = useState('claude-codex');
  const [projects, setProjects] = useState('seis');
  const [connection, setConnection] = useState('connected');
  const [grouping, setGrouping] = useState('estado');
  const [rail, setRail] = useState('abierto');
  const [indicator, setIndicator] = useState('calma');
  const [density, setDensity] = useState('aire');
  const collapsed = rail === 'contraido';
  const scenario = useMemo(() => buildScenario({ sessions, limits, projects, connection }), [sessions, limits, projects, connection]);
  const after = useMemo(() => forAfter(scenario), [scenario]);
  const total = useMemo(() => countRows(scenario), [scenario]);
  const totalAll = useMemo(() => total + scenario.otherProjects.reduce((n, o) => n + countRows(o), 0), [scenario, total]);
  const beforeRef = useRef(null), afterRef = useRef(null);

  return <div className="v3sp">
    <div data-v3={dir} className="v3sp-bar">
      <h1 className="v3sp-title">Sidebar · antes y después</h1>
      <Pick label="Sesiones" value={sessions} sets={SESSION_SETS} onChange={setSessions} />
      <Pick label="Límites" value={limits} sets={LIMIT_SETS} onChange={setLimits} />
      <Seg label="Proyectos" value={projects} options={PROJECT_SETS.map(set => [set.id, set.label])} onChange={setProjects} />
      <Seg label="Conexión" value={connection} options={[['connected', 'Conectado'], ['reconnecting', 'Reconectando'], ['disconnected', 'Sin conexión']]} onChange={setConnection} />
      <Seg label="Agrupar" value={grouping} options={[['estado', 'Estado'], ['proyecto', 'Proyecto']]} onChange={setGrouping} />
      <Seg label="Rail" value={rail} options={[['abierto', 'Abierto'], ['contraido', 'Contraído']]} onChange={setRail} />
      <Seg label="Indicador" value={indicator} options={[['calma', 'Calma'], ['marca', 'Marca'], ['punto', 'Punto']]} onChange={setIndicator} />
      <Seg label="Densidad" value={density} options={[['aire', 'Aire'], ['compacta', 'Compacta']]} onChange={setDensity} />
    </div>
    <p data-v3={dir} className="v3sp-notes v3sp-notes--row">
      <span><b>Sesiones</b> · {noteOf(SESSION_SETS, sessions)}</span>
      <span><b>Límites</b> · {noteOf(LIMIT_SETS, limits)}</span>
      <span><b>Proyectos</b> · {noteOf(PROJECT_SETS, projects)}</span>
    </p>
    <div className="v3sp-cols">
      <section className="v3sp-col" aria-label="Hoy · producción">
        <div data-v3={dir} className="v3sp-col-head"><span>Hoy · producción</span><small>El rail real con los mismos datos</small></div>
        <div className="v3sp-stage">
          <RailToday scenario={scenario} collapsed={collapsed} onCollapse={value => setRail(value ? 'contraido' : 'abierto')} frameRef={beforeRef} />
          <Lectura dir={dir} frameRef={beforeRef} sel={BEFORE} deps={[scenario, collapsed]} total={total} title="Qué se observa" items={OBSERVED} />
        </div>
      </section>
      <section className="v3sp-col" aria-label="Después · v3">
        <div data-v3={dir} className="v3sp-col-head"><span>Después · v3</span><small>{grouping === 'proyecto' ? 'Agrupado por proyecto' : 'Agrupado por estado'}</small></div>
        <div className="v3sp-stage">
          <div ref={afterRef} data-v3={dir} className="v3sp-frame v3sp-after">
            <SidebarV3 scenario={after} grouping={grouping} collapsed={collapsed} onGrouping={setGrouping} indicator={indicator} density={density} />
          </div>
          <Lectura dir={dir} frameRef={afterRef} sel={AFTER} deps={[after, collapsed, grouping, indicator, density]} total={grouping === 'proyecto' ? totalAll : total} title="Qué cambia" items={CHANGES} />
        </div>
      </section>
    </div>
  </div>;
}

/* ---------- Límites: todos los conjuntos ---------- */

export function LimitsPage({ dir = 'a' }) {
  const cells = useMemo(() => LIMIT_SETS.map(set => ({ set, scenario: buildScenario({ sessions: 'vacio', limits: set.id, projects: 'uno' }) })), []);
  return <div className="v3sp">
    <div data-v3={dir} className="v3sp-bar">
      <h1 className="v3sp-title">Sidebar · límites</h1>
      <p className="v3sp-notes"><span>Arriba el bloque de hoy, cerrado y con su detalle abierto; abajo el pie de la v3.</span></p>
    </div>
    <div className="v3sp-grid">
      {cells.map(({ set, scenario: s }) => {
        const shown = s.limits.data || s.limits.error;
        const usage = <RailUsage data={s.limits.data} loading={s.limits.loading} error={s.limits.error} onRefresh={noop} />;
        return <section key={set.id} className="v3sp-cell" data-limits={set.id} aria-label={set.label}>
          <div data-v3={dir} className="v3sp-cell-head"><span>{set.label}</span><small>{set.note}</small></div>
          <p data-v3={dir} className="v3sp-tag">Hoy · cerrado</p>
          {shown ? <div className="v3sp-before"><div className="project-rail v3sp-crop">{usage}</div></div> : <p data-v3={dir} className="v3sp-empty">No se muestra ningún bloque.</p>}
          {s.limits.data && <>
            <p data-v3={dir} className="v3sp-tag">Hoy · detalle abierto</p>
            <div className="v3sp-before"><div className="project-rail v3sp-crop v3sp-crop--open">{usage}</div></div>
          </>}
          <p data-v3={dir} className="v3sp-tag">Después · v3</p>
          <div data-v3={dir} className="v3sp-foot-only"><SidebarV3 scenario={forAfter(s)} /></div>
          {!shown && <p data-v3={dir} className="v3sp-empty">Sin bloque de límites.</p>}
        </section>;
      })}
    </div>
  </div>;
}

/* ---------- Proyectos: tres conjuntos ---------- */

export function ProjectsPage({ dir = 'a' }) {
  const columns = useMemo(() => PROJECT_SETS.map(set => {
    const scenario = buildScenario({ sessions: 'muchas', limits: 'claude-codex', projects: set.id });
    return { set, scenario, after: forAfter(scenario) };
  }), []);
  return <div className="v3sp">
    <div data-v3={dir} className="v3sp-bar">
      <h1 className="v3sp-title">Sidebar · proyectos</h1>
      <p className="v3sp-notes"><span>32 sesiones en el proyecto activo. El rail de producción también agrupa por proyecto (segmentado Estado | Proyecto).</span></p>
    </div>
    <div className="v3sp-trio">
      {columns.map(({ set, scenario, after }) => <section key={set.id} className="v3sp-trio-col" aria-label={set.label}>
        <div data-v3={dir} className="v3sp-cell-head"><span>{set.label}</span><small>{set.note}</small></div>
        <div className="v3sp-pair">
          <div className="v3sp-pair-side">
            <p data-v3={dir} className="v3sp-tag">Hoy · producción</p>
            <RailToday scenario={scenario} className="v3sp-frame--fixed" initialMenu="project" />
          </div>
          <div className="v3sp-pair-side">
            <p data-v3={dir} className="v3sp-tag">Después · v3</p>
            <div data-v3={dir} className="v3sp-frame v3sp-after v3sp-frame--fixed"><SidebarV3 scenario={after} grouping="proyecto" projectsOpen /></div>
          </div>
        </div>
      </section>)}
    </div>
  </div>;
}

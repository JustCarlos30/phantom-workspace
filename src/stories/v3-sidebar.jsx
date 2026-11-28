import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Inbox, Layers, Mic, PanelLeftClose, Plus, Search, Settings, WifiOff } from 'lucide-react';
import '../../design-system/v3/tokens.css';
import '../../design-system/v3/primitives.css';
import '../../design-system/v3/states.css';
import '../../design-system/v3/sidebar.css';
import { buildSessionRows, groupSessionRows, projectStatus, statusWord, visibleSessionRows } from '../hooks/sidebarModel.mjs';
import { freshness, summarize } from '../hooks/limits-view.mjs';
import { countTitle, formatCount } from '../hooks/attention-levels.mjs';
import { ProviderGlyph, providerKey } from '../components/Glyphs';
import { ProjectMark } from '../components/ProjectSwitcher';

const GROUP_LABELS = { attention: 'Te necesitan', working: 'Trabajando', rest: 'Resto' };
const SHORTCUT = 'Ctrl ⇧ F';
const RAIL_MARKS = 8;
const GROUP_LIMIT = 5;

const glyphOf = provider => (provider === 'terminal' ? 'shell' : provider);
const shortTime = time => (time || '').replace(/^hace /, '');
const firstId = selected => (Array.isArray(selected) ? selected[0] : selected) || null;

function dotState(row) {
  if (row.needsYou) return ['danger', 'error', 'blocked', 'failed'].includes(row.tone) ? 'blocked' : 'attention';
  if (row.tone === 'working') return 'working';
  if (['done', 'success', 'finished'].includes(row.tone)) return 'done';
  if (row.tone === 'unknown') return 'offline';
  return 'idle';
}

function Dot({ state, pulse }) {
  return <span className="ds-dot ds-state-dot" data-state={state} data-pulse={pulse || undefined} aria-hidden="true" />;
}

function planText(plan) {
  if (!plan) return null;
  return plan.tone === 'done' ? `${plan.total}/${plan.total}` : `${plan.index}/${plan.total}`;
}

function TypeIcon({ types, type }) {
  const Icon = types?.find(t => t[0] === type)?.[2] || Layers;
  return <Icon size={16} aria-hidden="true" />;
}

function ResourceRow({ node, types, onSelect, selected }) {
  return <li>
    <button type="button" className="ds-sb-row ds-sb-res" data-sb-nav="" aria-current={selected ? 'true' : undefined} title={node.title} onClick={() => onSelect(node.id)}>
      <span className="ds-sb-ic"><TypeIcon types={types} type={node.type} /></span>
      <span className="ds-sb-title">{node.title}</span>
    </button>
  </li>;
}

function SessionRow({ row, sessions, types, selected, onSelect, indicator }) {
  const state = dotState(row);
  const session = sessions?.[row.id];
  const reason = row.needsYou ? session?.reason || session?.detail || row.statusLabel : null;
  const plan = planText(row.plan);
  const label = [row.fullTitle || row.title, statusWord(row), reason, row.plan?.label, row.time].filter(Boolean).join(' · ');
  const punto = indicator === 'punto';
  const needs = state === 'attention' || state === 'blocked';
  const time = [plan, row.time && shortTime(row.time)].filter(Boolean).join(' · ');
  const meta = punto ? time : state === 'offline' ? 'sin datos' : time;
  return <li>
    <button type="button" className="ds-sb-row ds-sb-session" data-sb-nav="" data-state={state} data-two={row.needsYou || undefined} aria-current={selected ? 'true' : undefined} aria-label={label} title={row.fullTitle || row.title} onClick={() => onSelect(row.id)}>
      <span className="ds-sb-line">
        {punto && <Dot state={state} />}
        <span className="ds-sb-glyph" data-working={!punto && state === 'working' ? '' : undefined}><ProviderGlyph provider={glyphOf(row.provider)} size={16} /></span>
        <span className="ds-sb-title">{row.title}</span>
        {!punto && indicator === 'calma' && needs
          ? <span className="ds-sb-flag" aria-hidden="true" />
          : <span className="ds-sb-meta">{meta}</span>}
      </span>
      {reason && <span className="ds-sb-reason">{reason}</span>}
    </button>
    {selected && row.resources.length > 0 && <ul className="ds-sb-list ds-sb-children" aria-label={`Paneles de ${row.title}`}>
      {row.resources.map(node => <ResourceRow key={node.id} node={node} types={types} onSelect={onSelect} />)}
    </ul>}
  </li>;
}

function Rows({ id, rows, ctx }) {
  const [more, setMore] = useState(false);
  const { visible, hidden, collapsible } = visibleSessionRows(rows, { expanded: more, selected: [ctx.selected], limit: GROUP_LIMIT });
  return <ul id={id} className="ds-sb-list">
    {visible.map(row => <SessionRow key={row.id} row={row} sessions={ctx.sessions} types={ctx.types} selected={ctx.selected === row.id} onSelect={ctx.onSelect} indicator={ctx.indicator} />)}
    {collapsible && (more || hidden > 0) && <li>
      <button type="button" className="ds-sb-row ds-sb-more" data-sb-nav="" aria-expanded={more} aria-controls={id} onClick={() => setMore(v => !v)}>{more ? 'Mostrar menos' : `Mostrar ${hidden} más`}</button>
    </li>}
  </ul>;
}

function Group({ label, rows, ctx, defaultOpen = true }) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  return <section className="ds-sb-group">
    <button type="button" className="ds-sb-row ds-sb-group-head" data-sb-nav="" aria-expanded={open} aria-controls={id} aria-label={`${label}: ${countTitle(rows.length, 'sesión', 'sesiones')}`} onClick={() => setOpen(v => !v)}>
      <span>{label}</span><span className="ds-sb-count">{formatCount(rows.length)}</span><ChevronDown size={16} className="ds-sb-chev" aria-hidden="true" />
    </button>
    {open && <Rows id={id} rows={rows} ctx={ctx} />}
  </section>;
}

function ProjectNode({ project, rows, needs, defaultOpen, ctx, empty }) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  return <section className="ds-sb-group ds-sb-proj">
    <button type="button" className="ds-sb-row ds-sb-proj-head" data-quiet={needs > 0 ? undefined : ''} data-sb-nav="" aria-expanded={open} aria-controls={id} aria-label={`${project?.name || 'Proyecto'}: ${countTitle(rows.length, 'sesión', 'sesiones') || 'sin sesiones'}${needs ? `, ${needs} te ${needs === 1 ? 'necesita' : 'necesitan'}` : ''}`} onClick={() => setOpen(v => !v)}>
      <span className="ds-sb-mark ds-sb-mark--sm"><ProjectMark project={project} /></span>
      <span className="ds-sb-title">{project?.name}</span>
      {needs > 0 && <span className="ds-sb-needs"><Dot state="attention" />{formatCount(needs)}</span>}
      <ChevronDown size={16} className="ds-sb-chev" aria-hidden="true" />
    </button>
    {open && (rows.length ? <Rows id={id} rows={rows} ctx={ctx} /> : empty)}
  </section>;
}

function Empty() {
  return <div className="ds-sb-empty">
    <p>Sin sesiones en este espacio</p>
    <button type="button" className="ds-btn ds-btn--secondary ds-btn--sm" data-sb-nav=""><Plus size={16} aria-hidden="true" />Nueva sesión</button>
  </div>;
}

function MapSection({ resources, types, selected, onSelect }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  if (!resources.length) return null;
  return <section className="ds-sb-group ds-sb-map">
    <button type="button" className="ds-sb-row ds-sb-group-head" data-sb-nav="" aria-expanded={open} aria-controls={id} aria-label={`En el mapa: ${countTitle(resources.length, 'panel', 'paneles')}`} onClick={() => setOpen(v => !v)}>
      <span>En el mapa</span><span className="ds-sb-count">{formatCount(resources.length)}</span><ChevronDown size={16} className="ds-sb-chev" aria-hidden="true" />
    </button>
    {open && <ul id={id} className="ds-sb-list">{resources.map(node => <ResourceRow key={node.id} node={node} types={types} selected={selected === node.id} onSelect={onSelect} />)}</ul>}
  </section>;
}

/* ---------- Límites ---------- */

function windowName(key) {
  return key === 'session' ? '5 h' : key === 'weekly' ? 'Sem' : '';
}

function LimitRow({ row, staleText }) {
  const off = !row.available || row.percent == null;
  const full = off ? null : row.windows.find(w => w.percent >= 100);
  const meters = row.rail.length ? row.rail : [{ key: 'peak', label: '', percent: row.percent, tone: row.tone }];
  const stale = row.stale ? row.staleSince || 'sin lectura' : staleText;
  const title = off ? row.retry || row.reason || undefined : row.windows.map(w => `${w.label}: ${w.percent} %${w.reset ? ` · reinicia ${w.reset}` : ''}`).join('\n');
  return <li className="ds-sb-limit" title={title}>
    <span className="ds-sb-ic"><ProviderGlyph provider={providerKey(row.id, 'agent')} size={16} /></span>
    <span className="ds-sb-limit-name" data-full={full ? true : undefined}>{row.label}</span>
    {off ? <span className="ds-sb-limit-none">{row.status === 'rate_limited' ? 'En espera' : row.status === 'error' ? 'Error' : 'Sin sesión'}</span>
      : full ? <span className="ds-sb-limit-full">{full.reset ? `Límite · reinicia ${full.reset}` : 'Límite alcanzado'}</span>
      : <span className="ds-sb-meters">{meters.map(w => <span key={w.key} className="ds-sb-meter">
        {windowName(w.key) && <span className="ds-sb-meter-label">{windowName(w.key)}</span>}
        <span className="ds-sb-track" data-tone={w.tone} role="img" aria-label={`${w.label || 'Uso'}: ${w.percent} %`}><i style={{ '--p': `${Math.min(100, Math.max(0, w.percent))}%` }} /></span>
      </span>)}</span>}
    {!off && !full && (stale
      ? <span className="ds-sb-limit-stale" aria-label={`Dato desactualizado, ${stale}`}><Dot state="offline" />{stale}</span>
      : <span className="ds-sb-pct" data-tone={row.percent > 70 ? row.tone : undefined}>{row.percent}%</span>)}
  </li>;
}

function Limits({ limits, onRetry }) {
  const { data, loading, error } = limits || {};
  const [more, setMore] = useState(false);
  const rows = useMemo(() => summarize(data), [data]);
  const fresh = useMemo(() => freshness(data), [data]);
  if (error) return <div className="ds-sb-limit-error" role="alert">
    <span>No se pudieron leer los límites</span>
    <button type="button" className="ds-btn ds-btn--ghost ds-btn--sm" data-sb-nav="" onClick={onRetry}>Reintentar</button>
  </div>;
  if (!data) return loading ? <p className="ds-sb-limit-error" role="status">Leyendo límites…</p> : null;
  const staleText = fresh.stale && !rows.some(r => r.stale) ? (fresh.text || '').replace(/^Actualizado /, '') : null;
  const many = rows.length > 3;
  const ordered = many ? [...rows].sort((a, b) => (b.percent ?? -1) - (a.percent ?? -1)) : rows;
  const shown = many && !more ? ordered.slice(0, 2) : ordered;
  return <div className="ds-sb-limits" aria-busy={loading || undefined} aria-label="Límites de proveedores">
    <ul className="ds-sb-list">{shown.map(row => <LimitRow key={row.id} row={row} staleText={staleText} />)}</ul>
    {many && <button type="button" className="ds-sb-row ds-sb-more ds-sb-more--limits" data-sb-nav="" aria-expanded={more} onClick={() => setMore(v => !v)}>{more ? 'Mostrar menos' : `+${rows.length - 2} proveedores`}</button>}
  </div>;
}

function worstLimit(limits) {
  if (!limits?.data || limits.error) return null;
  return summarize(limits.data).reduce((m, r) => (r.available && r.percent != null && (!m || r.percent > m.percent) ? r : m), null);
}

const CONNECTION = {
  connected: { label: 'Conectado', dot: 'done' },
  reconnecting: { label: 'Reconectando…', dot: 'idle', pulse: true },
  offline: { label: 'Sin conexión', dot: 'offline' },
};

/* ---------- Sidebar ---------- */

export function SidebarV3({ scenario, grouping = 'estado', collapsed = false, onGrouping, projectsOpen = false, indicator = 'calma', density = 'aire' }) {
  const s = scenario || {};
  const scrollRef = useRef(null);
  const [fade, setFade] = useState({ top: false, bottom: false });
  const [mode, setMode] = useState(grouping);
  const [narrow, setNarrow] = useState(collapsed);
  const [selected, setSelected] = useState(() => firstId(s.selected));
  useEffect(() => setMode(grouping), [grouping]);
  useEffect(() => setNarrow(collapsed), [collapsed]);
  useEffect(() => setSelected(firstId(s.selected)), [scenario]);

  const now = Date.now();
  const workspace = s.workspace || null;
  /* active null = espacio por defecto: se muestra como «Principal». */
  const space = s.spaces ? (s.spaces.spaces || []).find(item => item.id === s.spaces.active) || { name: 'Principal' } : null;
  const { rows, resources } = useMemo(() => buildSessionRows(s.nodes || [], s.sessions || {}, now), [scenario]);
  const others = useMemo(() => (s.otherProjects || []).map(item => ({
    project: item.project,
    rows: buildSessionRows(item.nodes || [], item.sessions || {}, now).rows,
    needs: projectStatus({ ...item.project, nodes: item.nodes || [] }, item.sessions || {}).needs,
  })), [scenario]);
  const pending = Number(s.hubPending) || 0;
  const connection = CONNECTION[s.connection?.status] || CONNECTION.connected;
  const offline = s.connection?.status === 'offline';
  const total = rows.length + (mode === 'proyecto' ? others.reduce((n, p) => n + p.rows.length, 0) : 0);
  const ctx = { sessions: s.sessions || {}, types: s.types || [], selected, onSelect: setSelected, indicator };
  const updateFade = () => {
    const el = scrollRef.current;
    if (!el) return;
    const top = el.scrollTop > 1, bottom = el.scrollTop + el.clientHeight < el.scrollHeight - 1;
    setFade(f => (f.top === top && f.bottom === bottom ? f : { top, bottom }));
  };
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return undefined;
    updateFade();
    const ro = new ResizeObserver(updateFade);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => ro.disconnect();
  });
  const switchMode = value => { setMode(value); onGrouping?.(value); };
  const worst = worstLimit(s.limits);
  const place = `${workspace?.name || 'Sin proyecto'}${space ? ` / ${space.name}` : ''}`;

  const onKeyDown = e => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key) || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const items = [...e.currentTarget.querySelectorAll('[data-sb-nav]')].filter(el => !el.disabled && el.offsetParent !== null);
    const index = items.indexOf(document.activeElement);
    if (index < 0) return;
    e.preventDefault();
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : Math.max(0, Math.min(items.length - 1, index + (e.key === 'ArrowDown' ? 1 : -1)));
    items[next].focus();
    items[next].scrollIntoView({ block: 'nearest' });
  };

  if (narrow) {
    const marks = rows.filter(row => row.needsYou || row.tone === 'working');
    const extra = marks.length - RAIL_MARKS;
    return <aside className="ds-sb" data-collapsed="" aria-label="Navegación del espacio" onKeyDown={onKeyDown}>
      <div className="ds-sb-rail-zone">
        <button type="button" className="ds-sb-tile" data-sb-nav="" title={`${place} · Expandir`} aria-label={`${place}. Expandir barra lateral`} onClick={() => setNarrow(false)}>
          <span className="ds-sb-mark ds-sb-mark--md"><ProjectMark project={workspace} /></span>
        </button>
        <button type="button" className="ds-sb-tile" data-sb-nav="" title={`Buscar · ${SHORTCUT}`} aria-label="Buscar"><Search size={20} aria-hidden="true" /></button>
        <button type="button" className="ds-sb-tile" data-sb-nav="" title={`Bandeja · ${countTitle(pending, 'pendiente', 'pendientes') || 'sin pendientes'}`} aria-label={`Bandeja: ${countTitle(pending, 'pendiente', 'pendientes') || 'sin pendientes'}`}>
          <Inbox size={20} aria-hidden="true" />
        </button>
      </div>
      <div className="ds-sb-rail-zone ds-sb-rail-list" data-dim={offline || undefined}>
        {marks.slice(0, RAIL_MARKS).map(row => <button key={row.id} type="button" className="ds-sb-tile" data-sb-nav="" aria-current={selected === row.id ? 'true' : undefined} title={`${row.title} · ${statusWord(row)}${row.time ? ` · ${shortTime(row.time)}` : ''}`} aria-label={`${row.fullTitle || row.title} · ${statusWord(row)}`} onClick={() => setSelected(row.id)}>
          <span className="ds-sb-rm"><ProviderGlyph provider={glyphOf(row.provider)} size={20} />{row.needsYou && <span className="ds-sb-flag" aria-hidden="true" />}</span>
        </button>)}
        {extra > 0 && <button type="button" className="ds-sb-tile ds-sb-tile-more" data-sb-nav="" title={`${extra} sesiones más · Expandir`} onClick={() => setNarrow(false)}>+{extra}</button>}
      </div>
      <div className="ds-sb-rail-zone">
        {worst && <button type="button" className="ds-sb-tile ds-sb-pct" data-sb-nav="" data-tone={worst.tone} title={`Límite más cargado · ${worst.label} ${worst.percent} %`} aria-label={`Límite más cargado: ${worst.label} ${worst.percent} %`}>{worst.percent}%</button>}
        <button type="button" className="ds-sb-tile" data-sb-nav="" title={`Configuración · ${connection.label}`} aria-label="Configuración"><Settings size={20} aria-hidden="true" /></button>
      </div>
    </aside>;
  }

  const groups = groupSessionRows(rows);
  const list = mode === 'proyecto'
    ? <>
      <ProjectNode project={workspace} rows={rows} needs={projectStatus({ ...workspace, nodes: s.nodes || [] }, s.sessions || {}).needs} defaultOpen ctx={ctx} empty={<Empty />} />
      {others.map(p => <ProjectNode key={p.project?.id || p.project?.name} project={p.project} rows={p.rows} needs={p.needs} defaultOpen={false} ctx={ctx} empty={<p className="ds-sb-note">Sin sesiones</p>} />)}
    </>
    : groups.length ? groups.map(group => <Group key={group.key} label={GROUP_LABELS[group.key]} rows={group.rows} ctx={ctx} defaultOpen={!(group.key === 'rest' && total > 10)} />) : <Empty />;

  return <aside className="ds-sb" data-density={density} data-indicator={indicator} aria-label="Navegación del espacio" onKeyDown={onKeyDown}>
    <header className="ds-sb-head">
      <div className="ds-sb-brand">
        <button type="button" className="ds-sb-switch" data-sb-nav="" aria-haspopup="menu" title={`${place} · Cambiar proyecto o espacio`}>
          <span className="ds-sb-mark ds-sb-mark--lg"><ProjectMark project={workspace} /></span>
          <span className="ds-sb-switch-text">
            <span className="ds-sb-project">{workspace?.name || 'Sin proyecto'}</span>
            {space && <span className="ds-sb-space">{space.name}</span>}
          </span>
          <ChevronDown size={16} className="ds-sb-chev" aria-hidden="true" />
        </button>
        <button type="button" className="ds-btn ds-btn--ghost ds-btn--icon ds-btn--sm ds-sb-collapse" title="Contraer" aria-label="Contraer barra lateral" onClick={() => setNarrow(true)}><PanelLeftClose size={16} aria-hidden="true" /></button>
      </div>
      {projectsOpen && <ul className="ds-sb-list ds-sb-projects" role="menu" aria-label="Proyectos">
        {(s.workspaces || []).map(p => <li key={p.id || p.name} role="none">
          <button type="button" role="menuitem" className="ds-sb-row" data-sb-nav="" aria-current={p.id === workspace?.id ? 'true' : undefined}>
            <span className="ds-sb-mark ds-sb-mark--md"><ProjectMark project={p} /></span>
            <span className="ds-sb-title">{p.name}</span>
          </button>
        </li>)}
      </ul>}
      <button type="button" className="ds-sb-row ds-sb-action" data-sb-nav=""><span className="ds-sb-ic"><Search size={16} aria-hidden="true" /></span><span>Buscar</span><kbd className="ds-sb-kbd">{SHORTCUT}</kbd></button>
      <button type="button" className="ds-sb-row ds-sb-action" data-sb-nav="" aria-label={`Bandeja: ${countTitle(pending, 'pendiente', 'pendientes') || 'sin pendientes'}`}>
        <span className="ds-sb-ic"><Inbox size={16} aria-hidden="true" /></span><span>Bandeja</span>{pending > 0 && <span className="ds-sb-inbox-count">{formatCount(pending)}</span>}
      </button>
    </header>

    <div className="ds-sb-body">
      {offline && <div className="ds-state-band ds-sb-band" role="status">
        <WifiOff size={16} aria-hidden="true" />
        <span className="ds-state-band-text"><span className="ds-state-word">Sin conexión</span> · lo último que llegó</span>
      </div>}
      <div ref={scrollRef} className="ds-sb-scroll" data-dim={offline || undefined} data-fade-top={fade.top || undefined} data-fade-bottom={fade.bottom || undefined} onScroll={updateFade}>
        <div className="ds-sb-tools">
          <span className="ds-sb-count">{countTitle(total, 'sesión', 'sesiones') || 'Sin sesiones'}</span>
          <div className="ds-seg ds-sb-seg" role="radiogroup" aria-label="Agrupar sesiones">
            {[['estado', 'Estado'], ['proyecto', 'Proyecto']].map(([value, label]) => <button key={value} type="button" role="radio" aria-checked={mode === value} onClick={() => switchMode(value)}>{label}</button>)}
          </div>
        </div>
        <nav aria-label="Sesiones" key={mode}>{list}</nav>
        <MapSection resources={resources} types={s.types || []} selected={selected} onSelect={setSelected} />
      </div>
    </div>

    <footer className="ds-sb-foot">
      <Limits limits={s.limits} />
      <div className="ds-sb-system">
        <span className="ds-sb-ic"><Dot state={connection.dot} pulse={connection.pulse} /></span>
        <span>{s.connection?.label || connection.label}</span>
        <span className="ds-sb-sys-actions">
          <button type="button" className="ds-btn ds-btn--ghost ds-btn--icon ds-btn--sm" data-sb-nav="" title="Voz" aria-label="Voz"><Mic size={16} aria-hidden="true" /></button>
          <button type="button" className="ds-btn ds-btn--ghost ds-btn--icon ds-btn--sm" data-sb-nav="" title="Configuración" aria-label="Configuración"><Settings size={16} aria-hidden="true" /></button>
        </span>
      </div>
    </footer>
  </aside>;
}

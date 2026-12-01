import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Maximize2 } from 'lucide-react';
import { LayersIcon as Layers, MapIcon } from './ShellIcons.jsx';
import { buildSessionRows, groupProjectRows, groupSessionRows, visibleSessionRows } from '../hooks/sidebarModel.mjs';
import { countTitle, formatCount } from '../hooks/attention-levels.mjs';
import EmptyState from './EmptyState.jsx';
import { ProviderGlyph } from './Glyphs';
import { ProjectMark } from './ProjectSwitcher.jsx';

const toggle = (set, key) => {
  const next = new Set(set);
  if (next.has(key)) next.delete(key); else next.add(key);
  return next;
};
const shortTime = time => (time || '').replace(/^hace /, '');
const planText = plan => (plan ? `${plan.tone === 'done' ? plan.total : plan.index}/${plan.total}` : '');
const GROUPINGS = [['status', 'Estado'], ['project', 'Proyecto']];

export default function SidebarPanels({ nodes = [], types, selected, focused, sessions, onJump, onFocus, onMap, projects = [], workspace = null, onOpenProject }) {
  const [folds, setFolds] = useState(() => ({}));
  const [expanded, setExpanded] = useState(() => new Set());
  const [mapOpen, setMapOpen] = useState(false);
  const [grouping, setGrouping] = useState(() => { try { return localStorage.getItem('phantom.rail.grouping') === 'project' ? 'project' : 'status'; } catch { return 'status'; } });
  const changeGrouping = value => { setGrouping(value); try { localStorage.setItem('phantom.rail.grouping', value); } catch { /* per-viewer preference only */ } };
  const scrollRef = useRef(null);
  const [fade, setFade] = useState({ top: false, bottom: false });
  const updateFade = () => {
    const el = scrollRef.current;
    if (!el) return;
    const top = el.scrollTop > 1, bottom = el.scrollTop + el.clientHeight < el.scrollHeight - 1;
    setFade(f => (f.top === top && f.bottom === bottom ? f : { top, bottom }));
  };
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return undefined;
    updateFade();
    const ro = new ResizeObserver(updateFade);
    ro.observe(el);
    for (const child of el.children) ro.observe(child);
    return () => ro.disconnect();
  }, []);
  const { rows, resources } = buildSessionRows(nodes, sessions);
  const groups = groupSessionRows(rows);
  const byProject = grouping === 'project' ? groupProjectRows(projects, workspace, { nodes, sessions }) : [];
  const total = grouping === 'project' ? byProject.reduce((n, group) => n + group.rows.length, 0) : rows.length;
  const showGroupLabels = groups.some(group => group.key !== 'rest');
  const count = (n, singular, plural) => {
    const total = countTitle(n, singular, plural);
    return <span className="rail-count" title={total || undefined} aria-label={total || undefined}>{formatCount(n)}</span>;
  };
  const focusButton = node => <button className="rail-panel-focus" title={`Enfocar ${node.title}`} aria-label={`Enfocar ${node.title}`} aria-pressed={focused === node.id} onClick={() => onFocus(node.id)}><Maximize2 size={16} /></button>;
  const resourceRow = node => {
    const Icon = types.find(t => t[0] === node.type)?.[2] || Layers;
    const active = selected.includes(node.id);
    return <div key={node.id} className={`rail-panel-row rail-resource-row ${active ? 'selected' : ''}`}>
      <button onClick={() => onJump(node.id)} title={`${node.title} · Ver en el mapa`} aria-label={`Ver ${node.title} en el mapa`} aria-current={active ? 'true' : undefined}><span className="rail-agent-mark" aria-hidden="true"><Icon size={16} variant="line" /></span><span className="rail-panel-label">{node.title}</span></button>
      {focusButton(node)}
    </div>;
  };
  // A row of another project opens that project instead of jumping on this map.
  const sessionRow = (row, project) => {
    const active = !project && selected.includes(row.id);
    const meta = [planText(row.plan), shortTime(row.time)].filter(Boolean).join(' · ');
    const open = project && { title: `Abrir ${project.name} · ${row.title}`, 'aria-label': `Abrir ${project.name} · ${row.title}`, onClick: () => onOpenProject?.(project.id) };
    return <div key={row.id} className="rail-session">
      <div className={`rail-panel-row rail-session-row ${active ? 'selected' : ''} ${row.needsYou ? 'needs-you' : ''}`} data-state={row.needsYou ? 'attention' : row.tone === 'working' ? 'working' : 'rest'}>
        <button onClick={() => onJump(row.id)} title={`${row.fullTitle} · Ver en el mapa`} aria-label={`Ver ${row.fullTitle} en el mapa`} aria-describedby={`rail-meta-${row.id}`} aria-current={active ? 'true' : undefined} {...open}>
          <span className="rail-agent-mark" aria-hidden="true"><ProviderGlyph provider={row.provider === 'terminal' ? 'shell' : row.provider} size={16} /></span>
          {project && <ProjectMark project={project} small />}
          <span className="rail-panel-label" title={row.fullTitle}>{row.title}</span>
          {row.needsYou ? <span className="rail-session-flag" aria-hidden="true" /> : meta && <span className="rail-session-meta" aria-hidden="true">{meta}</span>}
          {row.needsYou && <span className="rail-session-reason" aria-hidden="true">{row.statusLabel}</span>}
          <span id={`rail-meta-${row.id}`} className="rail-sr">{[row.providerLabel, row.statusLabel, row.plan?.label, row.time].filter(Boolean).join(' · ')}</span>
        </button>
        {!project && focusButton(row.node)}
      </div>
      {active && row.resources.length > 0 && <div className="rail-session-resources">{row.resources.map(resourceRow)}</div>}
    </div>;
  };
  const projectNode = (group, index) => {
    const key = `project:${group.project.id ?? index}`;
    const open = folds[key] ?? group.active;
    const more = expanded.has(key);
    const { visible, hidden, collapsible } = visibleSessionRows(group.rows, { expanded: more, selected, limit: 5 });
    const id = `rail-project-${index}`;
    const sessionsText = countTitle(group.rows.length, 'sesión', 'sesiones') || 'sin sesiones';
    const needsText = group.needs ? `, ${group.needs} te ${group.needs === 1 ? 'necesita' : 'necesitan'}` : '';
    return <section key={key} className="rail-project" data-open={open || undefined}>
      <h3 className="rail-project-label"><button type="button" className="rail-project-head" data-quiet={group.needs > 0 ? undefined : ''} aria-expanded={open} aria-controls={id} aria-label={`${group.project.name || 'Proyecto'}: ${sessionsText}${needsText}`} onClick={() => setFolds(state => ({ ...state, [key]: !open }))}>
        <ProjectMark project={group.project} small />
        <span className="rail-project-name">{group.project.name}</span>
        {group.needs > 0 && <span className="rail-project-needs" aria-hidden="true"><i className="rail-project-needs-dot" />{formatCount(group.needs)}</span>}
        <ChevronDown size={16} aria-hidden="true" />
      </button></h3>
      <div id={id} className="rail-session-list rail-project-list" hidden={!open}>
        {open && visible.map(row => sessionRow(row, group.active ? null : group.project))}
        {open && collapsible && (more || hidden > 0) && <button type="button" className="rail-more" aria-expanded={more} aria-controls={id} onClick={() => setExpanded(set => toggle(set, key))}>{more ? 'Mostrar menos' : `Mostrar ${hidden} más`}</button>}
        {open && !group.rows.length && <p className="rail-project-empty">Sin sesiones</p>}
      </div>
    </section>;
  };
  return <section className="rail-panels" aria-label="Paneles del proyecto">
    <div ref={scrollRef} className="rail-panel-scroll" data-fade-top={fade.top || undefined} data-fade-bottom={fade.bottom || undefined} onScroll={updateFade}>
      <section className="rail-panel-group">
        <div className="rail-heading"><span>{countTitle(total, 'sesión', 'sesiones') || 'Sin sesiones'}</span>
          <div className="control-segmented rail-seg" role="radiogroup" aria-label="Agrupar sesiones">{GROUPINGS.map(([value, label], index) => <button key={value} type="button" role="radio" aria-checked={grouping === value} tabIndex={grouping === value ? 0 : -1} onClick={() => changeGrouping(value)} onKeyDown={event => {
            const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
            if (!step) return;
            event.preventDefault();
            const next = (index + step + GROUPINGS.length) % GROUPINGS.length;
            changeGrouping(GROUPINGS[next][0]);
            event.currentTarget.parentElement.children[next]?.focus();
          }}>{label}</button>)}</div>
        </div>
        <nav aria-label="Sesiones">{grouping === 'project' ? byProject.map(projectNode) : <>{groups.map(group => {
          const open = !showGroupLabels || (folds[group.key] ?? !(group.key === 'rest' && rows.length > 10));
          const more = expanded.has(group.key);
          const { visible, hidden, collapsible } = visibleSessionRows(group.rows, { expanded: more, selected, limit: 5 });
          const id = `rail-group-${group.key}`;
          return <div key={group.key} className="rail-session-group">
            {showGroupLabels && <h3 className="rail-group-label"><button type="button" aria-expanded={open} aria-controls={id} aria-label={`${group.label}: ${countTitle(group.rows.length, 'sesión', 'sesiones')}`} onClick={() => setFolds(state => ({ ...state, [group.key]: !open }))}><span>{group.label}</span>{count(group.rows.length, 'sesión', 'sesiones')}<ChevronDown size={14} aria-hidden="true" /></button></h3>}
            <div id={id} className="rail-session-list" hidden={!open}>
              {open && visible.map(row => sessionRow(row))}
              {open && collapsible && (more || hidden > 0) && <button type="button" className="rail-more" aria-expanded={more} aria-controls={id} onClick={() => setExpanded(set => toggle(set, group.key))}>{more ? 'Mostrar menos' : `Mostrar ${hidden} más`}</button>}
            </div>
          </div>;
        })}{!rows.length && <EmptyState className="rail-empty" size="compact" description="Sin terminales en este espacio." />}</>}</nav>
      </section>
      <section className="rail-panel-group">
        <h3 className="rail-group-label"><button type="button" aria-expanded={mapOpen} aria-controls="rail-map-list" aria-label={`En el mapa: ${countTitle(resources.length, 'panel', 'paneles') || 'sin paneles'}`} onClick={() => setMapOpen(open => !open)}><span>En el mapa</span>{count(resources.length, 'panel', 'paneles')}<ChevronDown size={14} aria-hidden="true" /></button></h3>
        <nav id="rail-map-list" aria-label="En el mapa" hidden={!mapOpen}>{mapOpen && resources.map(resourceRow)}{mapOpen && !resources.length && <EmptyState className="rail-empty" size="compact" description="Aún no hay notas, navegadores ni paneles." />}</nav>
      </section>
    </div>
    <button className="rail-map-action" aria-pressed={!focused && !selected.length} onClick={onMap}><MapIcon size={16} /> Ver todo el mapa <kbd>0</kbd></button>
  </section>;
}

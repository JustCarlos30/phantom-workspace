import React, { useState } from 'react';
import { ChevronDown, Maximize2, Search } from 'lucide-react';
import { LayersIcon as Layers, SessionsIcon, ResourcesIcon, MapIcon } from './ShellIcons.jsx';
import { buildSessionRows, groupSessionRows, railDensity, statusWord, visibleSessionRows } from '../hooks/sidebarModel.mjs';
import { countTitle, formatCount } from '../hooks/attention-levels.mjs';
import EmptyState from './EmptyState.jsx';
import { ProviderGlyph } from './Glyphs';

const toggle = (set, key) => {
  const next = new Set(set);
  if (next.has(key)) next.delete(key); else next.add(key);
  return next;
};

export default function SidebarPanels({ nodes = [], types, selected, focused, sessions, onJump, onFocus, onSearch, onMap }) {
  const [closed, setClosed] = useState(() => new Set());
  const [expanded, setExpanded] = useState(() => new Set());
  const { rows, resources } = buildSessionRows(nodes, sessions);
  const groups = groupSessionRows(rows);
  const showGroupLabels = groups.some(group => group.key !== 'rest');
  const density = railDensity(rows.length);
  const compact = density === 'compact';
  const count = (n, singular, plural) => {
    const total = countTitle(n, singular, plural);
    return <span className="rail-count" title={total || undefined} aria-label={total || undefined}>{formatCount(n)}</span>;
  };
  const focusButton = node => <button className="rail-panel-focus" title={`Enfocar ${node.title}`} aria-label={`Enfocar ${node.title}`} aria-pressed={focused === node.id} onClick={() => onFocus(node.id)}><Maximize2 size={16} /></button>;
  const resourceRow = node => {
    const Icon = types.find(t => t[0] === node.type)?.[2] || Layers;
    const active = selected.includes(node.id);
    return <div key={node.id} className={`rail-panel-row rail-resource-row ${active ? 'selected' : ''}`}>
      <button onClick={() => onJump(node.id)} title={`${node.title} · Ver en el mapa`} aria-label={`Ver ${node.title} en el mapa`} aria-current={active ? 'true' : undefined}><span className="rail-agent-mark" aria-hidden="true"><Icon size={18} variant="line" /></span><span>{node.title}</span></button>
      {focusButton(node)}
    </div>;
  };
  const sessionRow = row => {
    const active = selected.includes(row.id);
    const meta = [row.providerLabel, row.statusLabel, row.plan?.label, row.time].filter(Boolean).join(' · ');
    return <div key={row.id} className="rail-session">
      <div className={`rail-panel-row rail-session-row ${active ? 'selected' : ''} ${row.needsYou ? 'needs-you' : ''}`} data-state={row.needsYou ? 'attention' : row.tone === 'working' ? 'working' : 'rest'}>
        <button onClick={() => onJump(row.id)} title={compact ? `${row.fullTitle} · ${meta} · Ver en el mapa` : `${row.fullTitle} · Ver en el mapa`} aria-label={`Ver ${row.fullTitle} en el mapa`} aria-describedby={`rail-meta-${row.id}`} aria-current={active ? 'true' : undefined}>
          <span className="rail-agent-mark" aria-hidden="true">{row.provider === 'terminal' && row.monogram ? <span className="rail-monogram">{row.monogram}</span> : <ProviderGlyph provider={row.provider === 'terminal' ? 'shell' : row.provider} size={18} />}</span>
          <span className="rail-panel-label"><span title={row.fullTitle}>{row.title}</span>{row.progress && <span className="rail-session-progress" role="progressbar" aria-valuemin={0} aria-valuemax={row.progress.total} aria-valuenow={row.progress.done} aria-label={row.progress.label}><span style={{ width: `${row.progress.ratio * 100}%` }} /></span>}<span id={`rail-meta-${row.id}`} className="rail-session-meta" title={meta}><span className="rail-session-status">{row.statusLabel}</span>{row.time && <span className="rail-session-time">{row.time}</span>}{row.plan && <span className="rail-session-plan" title={row.plan.label}>{row.plan.tone === 'done' ? 'Plan completo' : `Fase ${row.plan.index} de ${row.plan.total}`}</span>}</span>{compact && (row.needsYou || !row.progress) && <span className="rail-session-word" aria-hidden="true">{statusWord(row)}</span>}</span>
        </button>
        {focusButton(row.node)}
      </div>
      {row.resources.length > 0 && <div className="rail-session-resources">{row.resources.map(resourceRow)}</div>}
    </div>;
  };
  return <section className="rail-panels" aria-label="Paneles del proyecto" data-density={density}>
    <div className="rail-panel-scroll">
      <section className="rail-panel-group">
        <div className="rail-heading"><span><SessionsIcon size={16} /> Sesiones {count(rows.length, 'sesión', 'sesiones')}</span><button aria-label="Buscar en paneles" title="Buscar paneles · Ctrl Mayús F" onClick={onSearch}><Search size={14} /></button></div>
        <nav aria-label="Sesiones">{groups.map(group => {
          const open = !showGroupLabels || !closed.has(group.key);
          const more = expanded.has(group.key);
          const { visible, hidden, collapsible } = visibleSessionRows(group.rows, { expanded: more, selected });
          const id = `rail-group-${group.key}`;
          return <div key={group.key} className="rail-session-group">
            {showGroupLabels && <h3 className="rail-group-label"><button type="button" aria-expanded={open} aria-controls={id} aria-label={`${group.label}: ${countTitle(group.rows.length, 'sesión', 'sesiones')}`} onClick={() => setClosed(set => toggle(set, group.key))}><ChevronDown size={14} aria-hidden="true" />{group.label} {count(group.rows.length, 'sesión', 'sesiones')}</button></h3>}
            <div id={id} className="rail-session-list" hidden={!open}>
              {open && visible.map(sessionRow)}
              {open && collapsible && (more || hidden > 0) && <button type="button" className="rail-more" aria-expanded={more} aria-controls={id} onClick={() => setExpanded(set => toggle(set, group.key))}>{more ? 'Mostrar menos' : `Mostrar ${hidden} más`}</button>}
            </div>
          </div>;
        })}{!rows.length && <EmptyState className="rail-empty" size="compact" description="Sin terminales en este espacio." />}</nav>
      </section>
      <section className="rail-panel-group">
        <div className="rail-heading"><span><ResourcesIcon size={16} /> En el mapa {count(resources.length, 'panel', 'paneles')}</span></div>
        <nav aria-label="En el mapa">{resources.map(resourceRow)}{!resources.length && <EmptyState className="rail-empty" size="compact" description="Aún no hay notas, navegadores ni paneles." />}</nav>
      </section>
    </div>
    <button className="rail-map-action" aria-pressed={!focused && !selected.length} onClick={onMap}><MapIcon size={20} /> Ver todo el mapa <kbd>0</kbd></button>
  </section>;
}

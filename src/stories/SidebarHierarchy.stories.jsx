import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Mic, PanelLeftClose, Settings2 } from 'lucide-react';
import ProjectSwitcher from '../components/ProjectSwitcher';
import Spaces from '../components/Spaces';
import { OrchestratorRailEntry } from '../components/OrchestratorHub';
import SidebarPanels from '../components/SidebarPanels';
import RailUsage from '../components/RailUsage';
import { ActivityIcon, SiteIcon } from '../components/ShellIcons';
import { workspace } from './fixtures';
import './sidebar-hierarchy.css';

const titles = [
  'Codex',
  'Propuesta visual · jerarquía de Phantom',
  'Fase A1 de «eventos en tiempo real para orquestadores»: bus de eventos del host…',
  'Rediseño del chat de terminal · Fase 1 de 5: vocabulario único de estado y espe…',
  'Encargo: ODD: objetivos persistentes, eventos y recuperación en canvas',
  'Encargo: Continuar ODD: reconciliar encargo bloqueado, eventos y canvas',
  'Continuar manualmente en otra terminal cuando el contexto está alto',
  'Permisos Mobile en Workspace: aplicación conjunta explícita y confirmación fiable',
  'Preview de código con temas y lectura tipo VS Code',
];
const providers = ['codex', 'codex', 'claude', 'claude', 'shell', 'shell', 'codex', 'codex', 'codex'];
const fixture = [
  ...titles.map((title, i) => ({ id: `sesion-${i}`, type: 'terminal', title, data: { chat: { provider: providers[i] } } })),
  { id: 'browser-1', type: 'browser', title: 'Vista previa de Phantom', data: {} },
  { id: 'browser-2', type: 'browser', title: 'Vista previa de código', data: {} },
];
const limits = { providers: [
  { id: 'claude', label: 'Claude', available: true, windows: [{ label: 'Uso', percent: 100 }] },
  { id: 'codex', label: 'Codex', available: true, windows: [{ label: 'Uso', percent: 8 }] },
] };
const types = [['browser', 'Navegador', SiteIcon]];

function Rail({ side, selected, focused, select, focus, note }) {
  const root = useRef(null);
  const [menu, setMenu] = useState(null);
  const [spaces, setSpaces] = useState([]);
  const [space, setSpace] = useState(null);
  const nodes = fixture.map(n => ({ ...n, id: `${n.id}-${side}` }));
  const sessions = Object.fromEntries(nodes.filter(n => n.type === 'terminal').map((n, i) => [n.id, { tone: i < 2 ? 'working' : 'rest', label: i < 2 ? 'Trabajando' : 'Bloqueada', needsYou: false }]));
  const logical = id => id.slice(0, -(side.length + 1));
  useLayoutEffect(() => {
    const rail = root.current;
    for (const id of ['project-context-menu', 'space-context-menu']) {
      rail.querySelectorAll(`[aria-controls="${id}"]`).forEach(el => el.setAttribute('aria-controls', `${id}-${side}`));
      const target = rail.querySelector(`[id="${id}"]`);
      if (target) target.id = `${id}-${side}`;
    }
  });
  return <aside ref={root} className={`project-rail hierarchy-rail hierarchy-${side}`} aria-label={`Sidebar ${side === 'actual' ? 'actual' : 'propuesta'}`}>
    <div className="brand rail-head">
      <ProjectSwitcher projects={[workspace]} active={workspace} open={menu === 'project'} onOpenChange={v => setMenu(v ? 'project' : null)} onSelect={() => note('Proyecto de revisión seleccionado.')} onOpenFolder={() => note('Abrir carpeta: acción de revisión.')} />
      <Spaces spaces={spaces} nodes={nodes} active={space} open={menu === 'space'} onOpenChange={v => setMenu(v ? 'space' : null)} onSelect={setSpace} onCreate={name => { const id = `espacio-${Date.now()}`; setSpaces(s => [...s, { id, name }]); setSpace(id); }} onRename={(id, name) => setSpaces(s => s.map(item => item.id === id ? { ...item, name } : item))} onRemove={id => { setSpaces(s => s.filter(item => item.id !== id)); setSpace(null); }} />
      <button className="rail-collapse icon-button" aria-label="Contraer barra lateral" title="Contraer barra lateral" aria-expanded="true" onClick={() => note('Contraer barra lateral: acción de revisión.')}><PanelLeftClose size={16} /></button>
    </div>
    <OrchestratorRailEntry pending={0} broken={62} onClick={() => note('Orquestador global: 62 bloqueados en los datos de revisión.')} />
    <button className="rail-attention needs-you" aria-expanded="false" onClick={() => note('Te necesitan: 14 pendientes globales de revisión.')}><ActivityIcon size={20} /><span>Te necesitan</span><b>14</b></button>
    <SidebarPanels nodes={nodes} types={types} selected={selected ? [`${selected}-${side}`] : []} focused={focused ? `${focused}-${side}` : null} sessions={sessions} onJump={id => { select(logical(id)); note('Selección sincronizada entre columnas.'); }} onFocus={id => { focus(logical(id)); note('Enfoque sincronizado: demostración sin abrir panel.'); }} onSearch={() => note('Buscar paneles: acción de revisión.')} onMap={() => { select(null); focus(null); note('Mapa completo: selección y enfoque borrados.'); }} projects={[workspace]} workspace={workspace} onOpenProject={() => note('Abrir otro proyecto: acción de revisión.')} />
    <RailUsage data={limits} onRefresh={() => note('Cuotas de revisión: no se consultaron proveedores.')} />
    <div className="rail-bottom"><div className="rail-system"><span className="host-indicator" role="status"><i />Host de revisión</span><button aria-label="Dictado" title="Dictado" onClick={() => note('Dictado de demostración: micrófono no solicitado.')}><Mic size={16} /></button><button className="icon-button" aria-label="Configuración" title="Configuración" onClick={() => note('Configuración: acción de revisión.')}><Settings2 size={16} /></button></div></div>
  </aside>;
}

function measure(root) {
  const box = el => { if (!el) return null; const r = el.getBoundingClientRect(); return { width: r.width, height: r.height }; };
  const font = el => el ? { size: getComputedStyle(el).fontSize, color: getComputedStyle(el).color } : null;
  const rails = [...root.querySelectorAll('.hierarchy-rail')].map(rail => {
    const row = rail.querySelector('.rail-session-row:not(:hover):not(:focus-within):not(:has(.rail-panel-focus[aria-pressed="true"]))') || rail.querySelector('.rail-session-row');
    const q = selector => row?.querySelector(selector);
    return { side: rail.classList.contains('hierarchy-actual') ? 'actual' : 'propuesta', rail: box(rail), sessionRow: box(row), resourceRow: box(rail.querySelector('.rail-resource-row')), badge: box(q('.rail-agent-mark')), glyph: box(q('.rail-agent-mark svg')), title: font(q('.rail-panel-label > span:first-child')), meta: font(q('.rail-session-meta')), label: box(q('.rail-panel-label')), focusButton: box(q('.rail-panel-focus')), focusOpacity: q('.rail-panel-focus') ? getComputedStyle(q('.rail-panel-focus')).opacity : null, sessions: rail.querySelectorAll('.rail-session-row').length, resources: rail.querySelectorAll('.rail-resource-row').length, selected: [...rail.querySelectorAll('.rail-panel-row.selected button:first-child')].map(el => el.getAttribute('aria-label')), describedBy: [...rail.querySelectorAll('[aria-describedby]')].map(el => ({ id: el.getAttribute('aria-describedby'), exists: !!document.getElementById(el.getAttribute('aria-describedby')) })) };
  });
  const ids = [...root.querySelectorAll('[id]')].map(el => el.id);
  return { rails, labelWidthDifference: rails[1]?.label?.width - rails[0]?.label?.width, duplicateIds: ids.filter((id, i) => ids.indexOf(id) !== i) };
}

function Scene() {
  const root = useRef(null);
  const [selected, setSelected] = useState('sesion-1');
  const [focused, setFocused] = useState(null);
  const [message, setMessage] = useState('Datos de revisión; los contadores globales no se derivan de estas sesiones.');
  const [proof, setProof] = useState(null);
  const verify = useCallback(() => { if (root.current) setProof(measure(root.current)); }, []);
  useEffect(() => { let cancelled = false; document.fonts.ready.then(() => requestAnimationFrame(() => requestAnimationFrame(() => { if (!cancelled) verify(); }))); return () => { cancelled = true; }; }, [verify]);
  return <main ref={root} className="sidebar-hierarchy">
    <header><h1>Sidebar · Actual / Propuesta</h1><p>Componentes reales · datos de revisión</p></header>
    <div className="hierarchy-scroll"><div className="hierarchy-columns">{['actual', 'propuesta'].map(side => <section className="hierarchy-column" key={side}><h2>{side === 'actual' ? 'Actual' : 'Propuesta'}</h2><Rail side={side} selected={selected} focused={focused} select={setSelected} focus={setFocused} note={setMessage} /></section>)}</div></div>
    <p>La propuesta prioriza la selección y recupera espacio de lectura en reposo.</p><p>Hipótesis visual pendiente de revisión; contadores globales y sesiones del proyecto son independientes.</p>
    <p role="status">{message}</p>
    <details><summary>Medición de diseño</summary><button type="button" onClick={verify}>Verificar diseño</button><output id="sidebar-proof"><pre>{proof ? JSON.stringify(proof, null, 2) : 'Midiendo…'}</pre></output></details>
  </main>;
}

export default { title: 'Sidebar · comparación de diseño', id: 'sidebar-design-comparison', parameters: { layout: 'fullscreen' } };
export const Comparacion = { render: () => <Scene /> };

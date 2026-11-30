import React, { useEffect, useMemo, useRef, useState } from 'react';
import '../../design-system/v3/tokens.css';
import '../../design-system/v3/primitives.css';
import '../../design-system/v3/states.css';
import '../../design-system/v3/sidebar-page.css';
import '../../design-system/v3/sidebar-foot.css';
import SidebarPanels from '../components/SidebarPanels';
import { summarize } from '../hooks/limits-view.mjs';
import { RailFoot, stopVoice } from './v3-sidebar-page';
import { SidebarFootV3 } from './v3-sidebar-foot';
import { buildScenario, LIMIT_SETS } from './v3-sidebar-scenarios';

export default {
  title: 'Sistema v3/Sidebar pie',
  tags: ['!autodocs'],
  parameters: { layout: 'fullscreen', docs: { source: { code: null } } },
};

const noop = () => {};
// Mismas etiquetas que src/App.jsx (connectionLabel).
const HOST_LABEL = { connected: 'Host local conectado', reconnecting: 'Reconectando con el host…', disconnected: 'Host desconectado' };
const CONNECTIONS = [['connected', 'Conectado'], ['reconnecting', 'Reconectando'], ['disconnected', 'Sin conexión']];
const DETAILS = [['panel', 'Panel'], ['pie', 'En el pie'], ['ventana', 'Ventana']];
const OPEN = [['cerrado', 'Cerrado'], ['proveedor', 'Proveedor'], ['host', 'Host']];

const OBSERVED = [
  'El texto del host se corta: «Host local conecta…».',
  'El estado del host no se puede abrir: no hay detalle de la conexión.',
  'El detalle de límites es una ventana que tapa las sesiones.',
  'Dentro de la ventana, tarjetas dentro de tarjetas.',
];
const CHANGES = [
  'Estado en una palabra corta que nunca se corta; la fila abre el detalle del host.',
  'Cada proveedor es una fila de 32 px que abre su detalle; el nombre no se corta.',
  'Panel: el rail se abre hacia el lado, sin sombra ni tarjetas; no tapa la lista.',
  'Ritmo, reinicio y esperas en palabras; color solo a partir del 70 %.',
  'Esc cierra y devuelve el foco a la fila que lo abrió.',
];

const firstProvider = s => summarize(s.limits.data)[0]?.id ?? null;
const openKey = (abrir, s) => (abrir === 'host' ? 'host' : abrir === 'proveedor' ? firstProvider(s) : null);

function Seg({ label, value, options, onChange }) {
  return <div className="v3sp-ctl">
    <span className="v3sp-ctl-label" aria-hidden="true">{label}</span>
    <div className="ds-seg" role="group" aria-label={label}>
      {options.map(([v, text]) => <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>{text}</button>)}
    </div>
  </div>;
}

// Selectores vigentes del pie real: fila de proveedor y fila del host.
const OPENERS = { proveedor: '.rail-usage-row:not(.rail-usage-more)', host: '.rail-host' };

function RailTodayFoot({ scenario: s, open }) {
  const frame = useRef(null);
  const label = HOST_LABEL[s.connection.status] || 'Conexión no disponible';
  useEffect(() => { if (OPENERS[open]) frame.current?.querySelector(OPENERS[open])?.click(); }, [open]);
  return <div ref={frame} className="v3sp-frame v3sp-before">
    <div className="app-shell">
      <aside className="project-rail rail-open" aria-label="Pie del rail · hoy" onClickCapture={stopVoice}>
        <SidebarPanels nodes={[]} types={s.types} selected={[]} focused={null} sessions={{}} onJump={noop} onFocus={noop} onMap={noop} />
        <RailFoot scenario={s} hostLabel={label} />
      </aside>
    </div>
  </div>;
}

function RailAfter({ dir, scenario, detail, defaultOpen }) {
  return <div data-v3={dir} className="ds-sbf-rail">
    <ul className="ds-sbf-fill" aria-hidden="true">{Array.from({ length: 6 }, (_, i) => <li key={i} />)}</ul>
    <SidebarFootV3 scenario={scenario} detail={detail} defaultOpen={defaultOpen} />
  </div>;
}

function Notes({ title, items }) {
  return <ul className="ds-sbf-notes" aria-label={title}><li><b>{title}</b></li>{items.map(t => <li key={t}>{t}</li>)}</ul>;
}

function FootPage({ dir }) {
  const [limits, setLimits] = useState('claude-codex');
  const [connection, setConnection] = useState('connected');
  const [detail, setDetail] = useState('panel');
  const [abrir, setAbrir] = useState('cerrado');
  const scenario = useMemo(() => buildScenario({ sessions: 'vacio', limits, projects: 'uno', connection }), [limits, connection]);
  const key = `${limits}-${connection}-${detail}-${abrir}`;
  return <div className="ds-sbf-page">
    <div data-v3={dir} className="v3sp-bar">
      <h1 className="v3sp-title">Sidebar · pie</h1>
      <Seg label="Límites" value={limits} options={LIMIT_SETS.map(set => [set.id, set.label])} onChange={setLimits} />
      <Seg label="Conexión" value={connection} options={CONNECTIONS} onChange={setConnection} />
      <Seg label="Detalle" value={detail} options={DETAILS} onChange={setDetail} />
      <Seg label="Abrir" value={abrir} options={OPEN} onChange={setAbrir} />
    </div>
    <div className="ds-sbf-cols">
      <section className="ds-sbf-col" aria-label="Hoy · producción">
        <div data-v3={dir} className="ds-sbf-head"><span>Hoy · producción</span><small>El rail real, recortado a su parte baja</small></div>
        <div className="ds-sbf-stage"><RailTodayFoot key={key} scenario={scenario} open={abrir} /></div>
        <div data-v3={dir}><Notes title="Qué se observa" items={OBSERVED} /></div>
      </section>
      <section className="ds-sbf-col" aria-label="Después · v3">
        <div data-v3={dir} className="ds-sbf-head"><span>Después · v3</span><small>{DETAILS.find(d => d[0] === detail)[1]}</small></div>
        <div className="ds-sbf-stage"><RailAfter key={key} dir={dir} scenario={scenario} detail={detail} defaultOpen={openKey(abrir, scenario)} /></div>
        <div data-v3={dir}><Notes title="Qué cambia" items={CHANGES} /></div>
      </section>
    </div>
  </div>;
}

function CasesPage({ dir }) {
  const limitCells = useMemo(() => LIMIT_SETS.map(set => ({ set, scenario: buildScenario({ sessions: 'vacio', limits: set.id, projects: 'uno' }) })), []);
  const hostCells = useMemo(() => CONNECTIONS.map(([id, label]) => ({ id, label, scenario: buildScenario({ sessions: 'vacio', limits: 'claude-codex', projects: 'uno', connection: id }) })), []);
  return <div className="ds-sbf-page" data-v3={dir}>
    <h2 className="ds-sbf-h2">Límites · panel abierto en el primer proveedor</h2>
    <div className="ds-sbf-grid">
      {limitCells.map(({ set, scenario }) => <section key={set.id} className="ds-sbf-cell" aria-label={set.label}>
        <div className="ds-sbf-head"><span>{set.label}</span><small>{set.note}</small></div>
        <div className="ds-sbf-stage ds-sbf-stage--sm"><RailAfter dir={dir} scenario={scenario} detail="panel" defaultOpen={firstProvider(scenario)} /></div>
      </section>)}
    </div>
    <h2 className="ds-sbf-h2">Conexión · detalle del host abierto</h2>
    <div className="ds-sbf-grid">
      {hostCells.map(({ id, label, scenario }) => <section key={id} className="ds-sbf-cell" aria-label={label}>
        <div className="ds-sbf-head"><span>{label}</span></div>
        <div className="ds-sbf-stage ds-sbf-stage--sm"><RailAfter dir={dir} scenario={scenario} detail="panel" defaultOpen="host" /></div>
      </section>)}
    </div>
  </div>;
}

export const AntesDespues = {
  render: (args, context) => <FootPage dir={context.globals.v3dir || 'a'} />,
};

export const Casos = {
  render: (args, context) => <CasesPage dir={context.globals.v3dir || 'a'} />,
};

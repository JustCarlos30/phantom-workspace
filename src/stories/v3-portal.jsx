import React, { useLayoutEffect, useRef, useState } from 'react';
import { ChevronRight, MoreHorizontal as Ellipsis, FileText, Folder, GitBranch, GitMerge, Inbox, LoaderCircle, Plus, RefreshCw, Search, SquareTerminal, X } from 'lucide-react';
import '../../design-system/v3/tokens.css';
import '../../design-system/v3/primitives.css';
import '../../design-system/v3/portal.css';

const storyHref = (id, side = true) => `?path=/story/${id}${side ? '&globals=v3view:lado' : ''}`;

export function V3Page({ context, rootRef, children }) {
  return <div ref={rootRef} className="v3p" data-v3={context.globals.v3dir || 'a'}><main className="v3p-main">{children}</main></div>;
}

function Chip({ tone, children }) {
  return <span className="ds-chip"><span className="ds-dot" data-tone={tone} aria-hidden="true" />{children}</span>;
}

/* ---------- Portal ---------- */

const STATUS = { done: ['success', 'Resuelto en la capa'], partial: ['attention', 'Parcial'], component: ['danger', 'Necesita cambiar el componente'] };
const FINDINGS = [
  [1, 'Superficies', 'Negro sobre negro (#020203, #0b0b0c, #111113), sin estructura.', 'Cuatro grises separados y un pozo.', 'done'],
  [2, 'Bordes y sombras', 'Sin bordes; 190 sombras y 72 degradados para compensar.', 'Borde de 1 px al 8 % y superficies planas. Sombra solo en lo flotante.', 'done'],
  [3, 'Radios', '24 px y píldoras en todo.', '6 px en controles y 10 px en paneles. Píldora solo en chips, interruptores y avatares.', 'done'],
  [4, 'Tipografía', '29 tamaños y mucho texto a 9–11 px.', 'Estilos fijos, mínimo 11 px. Jerarquía por peso y tres tintas.', 'done'],
  [5, 'Color de estado', 'Ámbar y lima pintan frases enteras.', 'Color solo en el punto, el icono o la palabra de estado.', 'partial'],
  [6, 'Controles', 'El mismo control con varias formas: 4 botones primarios, 3 segmentados, 3 buscadores.', 'Una forma por control.', 'partial'],
  [7, 'Datos crudos', 'Se ve el dato sin preparar: «## Título», «Fuente: blocked», «hace 331 días».', 'Títulos con formato, estados en palabras y fechas legibles.', 'component'],
  [8, 'Ancho', 'Filas de 1400 px sin ancho máximo.', 'Ancho de lectura en listas y detalle.', 'partial'],
  [9, 'Marcadores', 'Triángulos nativos de los desplegables y marcas ✔ ✖.', 'Chevron propio y punto de estado.', 'done'],
  [10, 'Iconos de Configuración', 'Círculos de color azul y morado.', 'Iconos neutros.', 'done'],
];

const FAMILIES = [
  ['Primitivas', [['primitivas--panel', 'Panel'], ['primitivas--controles', 'Controles']]],
  ['Identidad', [['identidad--agente', 'Agente'], ['identidad--marcas', 'Marcas'], ['identidad--iconos', 'Iconos']]],
  ['Navegación', [['navegación--lienzo', 'Lienzo'], ['navegación--espacios', 'Espacios'], ['navegación--comandos', 'Comandos']]],
  ['Actividad', [['actividad--resumen', 'Resumen'], ['actividad--plan', 'Plan'], ['actividad--trabajando', 'Recorrido trabajando']]],
  ['Conversaciones', [['conversaciones--chat-trabajando', 'Chat trabajando'], ['conversaciones--terminal', 'Terminal'], ['conversaciones--orquestador-global', 'Bandeja']]],
  ['Herramientas', [['herramientas--centro-de-mando', 'Centro de mando'], ['herramientas--codigo', 'Código'], ['herramientas--plugins-centro', 'Centro de plugins']]],
  ['Phantom', [['phantom--cards', 'Cards'], ['phantom--contrato-card', 'Contrato de card'], ['phantom--skills', 'Skills']]],
  ['Git', [['git--repositorio', 'Repositorio'], ['git--ramas', 'Ramas'], ['git--grafo', 'Grafo'], ['git--cola', 'Incorporaciones']]],
  ['Contenido', [['contenido--texto', 'Texto'], ['contenido--navegador', 'Navegador'], ['contenido--lector', 'Lector']]],
  ['Ajustes', [['ajustes--configuracion', 'Configuración'], ['ajustes--apariencia', 'Apariencia'], ['ajustes--movil', 'Móvil']]],
  ['Voz', [['voz--indicador', 'Indicador'], ['voz--captura', 'Captura'], ['voz--dictado', 'Dictado']]],
  ['Fondos', [['fondos--ascii', 'ASCII'], ['fondos--pixeles', 'Píxeles']]],
];

export function PortalPage() {
  return <>
    <header className="v3p-head">
      <h1>Sistema v3</h1>
      <p>Propuesta de sistema de diseño para Phantom Workspace, aplicada como una capa que solo carga Storybook. Producción no cambia: aquí comparas cada componente antes y después para decidir.</p>
      <p className="v3p-links"><a href={storyHref('sistema-v3--reglas', false)} target="_top">Reglas</a><a href={storyHref('sistema-v3--primitivas', false)} target="_top">Primitivas</a></p>
    </header>

    <section className="v3p-section">
      <h2>Cómo usar la barra</h2>
      <div className="v3p-bar">
        <div><h3>Vista</h3><dl>
          <dt>Hoy</dt><dd>El componente tal como está en producción.</dd>
          <dt>Después</dt><dd>El mismo componente con la capa v3.</dd>
          <dt>Lado a lado</dt><dd>Hoy y después en dos columnas.</dd>
          <dt>Apilado</dt><dd>Hoy encima, después debajo. Útil en paneles anchos.</dd>
        </dl></div>
        <div><h3>Dirección</h3><dl>
          <dt>A</dt><dd>Monocromo quieto.</dd>
          <dt>B</dt><dd>Lienzo con atmósfera: el acento del proyecto es el primario.</dd>
          <dt>C</dt><dd>Editorial cálido: títulos con serifa y acento cálido.</dd>
        </dl></div>
      </div>
      <p className="v3p-note">Estas tres páginas se ven siempre después, en la dirección elegida.</p>
    </section>

    <section className="v3p-section">
      <h2>Hallazgos</h2>
      <table className="v3p-table">
        <thead><tr><th scope="col">N.º</th><th scope="col">Hoy</th><th scope="col">Después</th><th scope="col">Estado</th></tr></thead>
        <tbody>{FINDINGS.map(([n, name, today, after, status]) => <tr key={n}>
          <td className="v3p-num">{n}</td>
          <td><strong>{name}</strong><span>{today}</span></td>
          <td>{after}</td>
          <td><Chip tone={STATUS[status][0]}>{STATUS[status][1]}</Chip></td>
        </tr>)}</tbody>
      </table>
    </section>

    <section className="v3p-section">
      <h2>Catálogo</h2>
      <p className="v3p-note">Cada enlace abre la story en vista lado a lado.</p>
      <ul className="v3p-families">{FAMILIES.map(([family, stories]) => <li key={family}>
        <h3>{family}</h3>
        <ul>{stories.map(([id, label]) => <li key={id}><a href={storyHref(id)} target="_top">{label}</a></li>)}</ul>
      </li>)}</ul>
    </section>
  </>;
}

/* ---------- Reglas ---------- */

const SURFACES = [['--bg', 'Fondo'], ['--surface', 'Superficie'], ['--surface-2', 'Superficie 2'], ['--surface-3', 'Superficie 3'], ['--well', 'Pozo']];
const INKS = [['--ink', 'Tinta'], ['--muted', 'Tinta atenuada'], ['--ink-3', 'Tinta tenue']];
const RADII = ['--r-mark', '--r-ctl', '--r-row', '--r-group', '--r-obj', '--r-isle', '--r-pill'];
const TYPE = [
  ['--t-display', 'Centro de mando'],
  ['--t-title', 'Repositorio phantom-workspace'],
  ['--t-headline', 'feature/plugins-phantom lista para incorporar'],
  ['--t-body', 'El agente terminó el contrato y espera tu revisión antes de integrar.'],
  ['--t-control', 'Incorporar rama'],
  ['--t-support', 'Actualizado hace 4 min · 3 archivos cambiados'],
  ['--t-micro', '12 pruebas · 2 pendientes'],
  ['--t-code', 'src/components/CommandCenter.jsx:142'],
];
const STATES = [['--working', 'Trabajando'], ['--attention', 'Te necesita'], ['--danger', 'Bloqueada'], ['--success', 'Lista'], ['--ink-3', 'En reposo']];
const TOKENS = [...SURFACES.map(s => s[0]), ...INKS.map(i => i[0]), '--hairline', ...RADII, ...TYPE.map(t => t[0]), ...STATES.map(s => s[0])];

function channels(probe, value) {
  probe.style.color = '';
  probe.style.color = value;
  const color = getComputedStyle(probe).color;
  const numbers = (color.match(/-?[\d.]+/g) || []).map(Number).slice(0, 3);
  return color.startsWith('color(') ? numbers.map(n => n * 255) : numbers;
}
function luminance(rgb) {
  const [r, g, b] = rgb.map(c => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a, b) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };

export function ReglasPage({ context }) {
  const rootRef = useRef(null), probeRef = useRef(null);
  const dir = context.globals.v3dir || 'a';
  const [values, setValues] = useState({});
  const [ratios, setRatios] = useState({});
  useLayoutEffect(() => {
    const style = getComputedStyle(rootRef.current);
    const read = Object.fromEntries(TOKENS.map(name => [name, style.getPropertyValue(name).trim()]));
    const surface = channels(probeRef.current, read['--surface']);
    setValues(read);
    setRatios(Object.fromEntries(INKS.map(([name]) => [name, contrast(channels(probeRef.current, read[name]), surface)])));
  }, [dir]);
  const value = name => <code className="v3r-value">{values[name] || '—'}</code>;
  return <V3Page context={context} rootRef={rootRef}>
    <span ref={probeRef} hidden />
    <header className="v3p-head">
      <h1>Reglas · dirección {dir.toUpperCase()}</h1>
      <p>Valores leídos en vivo de la capa activa. Cambia la dirección en la barra para compararlas.</p>
    </header>

    <section className="v3p-section">
      <h2>Superficies</h2>
      <ul className="v3r-swatches">{SURFACES.map(([name, label]) => <li key={name}>
        <span className="v3r-swatch" style={{ background: `var(${name})` }} />
        <strong>{label}</strong><code>{name}</code>{value(name)}
      </li>)}</ul>
    </section>

    <section className="v3p-section">
      <h2>Tintas</h2>
      <ul className="v3r-inks">{INKS.map(([name, label]) => <li key={name}>
        <span style={{ color: `var(${name})` }}>{label}: el agente espera tu revisión.</span>
        <code>{name}</code>{value(name)}
        <span className="v3r-ratio">{ratios[name] ? `${ratios[name].toFixed(1)}:1 sobre --surface` : '—'}</span>
      </li>)}</ul>
    </section>

    <section className="v3p-section">
      <h2>Borde</h2>
      <div className="v3r-border"><span className="v3r-border-box">Panel con borde de 1 px</span><code>--hairline</code>{value('--hairline')}</div>
    </section>

    <section className="v3p-section">
      <h2>Radios</h2>
      <ul className="v3r-radii">{RADII.map(name => <li key={name}>
        <span className="v3r-radius" style={{ borderRadius: `var(${name})` }} />
        <code>{name}</code>{value(name)}
      </li>)}</ul>
    </section>

    <section className="v3p-section">
      <h2>Texto</h2>
      <ul className="v3r-type">{TYPE.map(([name, sample]) => <li key={name}>
        <span style={{ font: `var(${name})` }}>{sample}</span>
        <code>{name}</code>{value(name)}
      </li>)}</ul>
    </section>

    <section className="v3p-section">
      <h2>Estados</h2>
      <p className="v3p-note">El color va solo en el punto; la palabra queda en tinta normal.</p>
      <ul className="v3r-states">{STATES.map(([name, label]) => <li key={name}>
        <span className="ds-chip"><span className="ds-dot" style={{ background: `var(${name})` }} aria-hidden="true" />{label}</span>
        <code>{name}</code>{value(name)}
      </li>)}</ul>
    </section>
  </V3Page>;
}

/* ---------- Primitivas ---------- */

function Spec({ label, children }) {
  return <figure className="ds-spec"><div className="ds-spec-body">{children}</div><figcaption>{label}</figcaption></figure>;
}
function Block({ title, children }) {
  return <section className="v3p-section"><h2>{title}</h2><div className="ds-specs">{children}</div></section>;
}

function Segmented({ options, initial, label }) {
  const [value, setValue] = useState(initial);
  return <div className="ds-seg" role="radiogroup" aria-label={label}>{options.map(option => <button key={option} type="button" role="radio" aria-checked={value === option} onClick={() => setValue(option)}>{option}</button>)}</div>;
}
function Switch({ initial, label, disabled, className = '' }) {
  const [on, setOn] = useState(initial);
  return <label className="ds-switch-field"><button type="button" role="switch" aria-checked={on} disabled={disabled} className={`ds-switch ${className}`} onClick={() => setOn(v => !v)}><span /></button>{label}</label>;
}
function Row({ icon: Icon, title, support, meta, state }) {
  return <button type="button" className={`ds-row${state === 'hover' ? ' is-hover' : ''}${state === 'focus' ? ' is-focus' : ''}`} aria-current={state === 'selected' ? 'true' : undefined}>
    <Icon size={16} aria-hidden="true" /><span className="ds-row-text"><span className="ds-row-title">{title}</span><span className="ds-row-support">{support}</span></span><span className="ds-row-meta">{meta}</span>
  </button>;
}

export function PrimitivasPage({ context }) {
  return <V3Page context={context}>
    <header className="v3p-head">
      <h1>Primitivas</h1>
      <p>Piezas base del sistema v3, con todos sus estados a la vez. Pulsa Tab para ver el foco real de teclado.</p>
    </header>

    <Block title="Botón">
      <Spec label="Primario"><button type="button" className="ds-btn ds-btn--primary">Incorporar rama</button></Spec>
      <Spec label="Secundario"><button type="button" className="ds-btn ds-btn--secondary">Ver cambios</button></Spec>
      <Spec label="Fantasma"><button type="button" className="ds-btn ds-btn--ghost">Descartar</button></Spec>
      <Spec label="Peligro"><button type="button" className="ds-btn ds-btn--danger">Eliminar worktree</button></Spec>
      <Spec label="28 px"><button type="button" className="ds-btn ds-btn--primary ds-btn--sm">Reintentar</button><button type="button" className="ds-btn ds-btn--secondary ds-btn--sm">Cancelar</button></Spec>
      <Spec label="32 px"><button type="button" className="ds-btn ds-btn--primary">Reintentar</button><button type="button" className="ds-btn ds-btn--secondary">Cancelar</button></Spec>
      <Spec label="Con icono"><button type="button" className="ds-btn ds-btn--primary"><GitMerge size={16} aria-hidden="true" />Incorporar</button><button type="button" className="ds-btn ds-btn--secondary"><Plus size={16} aria-hidden="true" />Nueva card</button></Spec>
      <Spec label="Solo icono"><button type="button" className="ds-btn ds-btn--ghost ds-btn--icon" aria-label="Actualizar"><RefreshCw size={16} /></button><button type="button" className="ds-btn ds-btn--secondary ds-btn--icon" aria-label="Más acciones"><Ellipsis size={16} /></button><button type="button" className="ds-btn ds-btn--ghost ds-btn--icon ds-btn--sm" aria-label="Cerrar"><X size={16} /></button></Spec>
      <Spec label="Deshabilitado"><button type="button" className="ds-btn ds-btn--primary" disabled>Incorporar rama</button><button type="button" className="ds-btn ds-btn--secondary" disabled>Ver cambios</button></Spec>
      <Spec label="Cargando"><button type="button" className="ds-btn ds-btn--primary" aria-busy="true" disabled><LoaderCircle size={16} className="ds-spin" aria-hidden="true" />Incorporando…</button></Spec>
      <Spec label="Hover"><button type="button" className="ds-btn ds-btn--primary is-hover">Incorporar rama</button><button type="button" className="ds-btn ds-btn--secondary is-hover">Ver cambios</button></Spec>
      <Spec label="Foco de teclado"><button type="button" className="ds-btn ds-btn--primary is-focus">Incorporar rama</button><button type="button" className="ds-btn ds-btn--ghost ds-btn--icon is-focus" aria-label="Actualizar"><RefreshCw size={16} /></button></Spec>
    </Block>

    <Block title="Campo de texto">
      <Spec label="Reposo"><label className="ds-field"><span className="ds-label">Nombre de la rama</span><input className="ds-input" defaultValue="feature/plugins-phantom" /></label></Spec>
      <Spec label="Foco"><label className="ds-field"><span className="ds-label">Nombre de la rama</span><input className="ds-input is-focus" defaultValue="fix/terminal-resize" /></label></Spec>
      <Spec label="Error"><label className="ds-field"><span className="ds-label">Nombre de la rama</span><input className="ds-input" aria-invalid="true" aria-describedby="ds-branch-error" defaultValue="main" /><span className="ds-field-msg" id="ds-branch-error">Ya existe una rama con ese nombre.</span></label></Spec>
      <Spec label="Deshabilitado"><label className="ds-field"><span className="ds-label">Rama base</span><input className="ds-input" disabled defaultValue="main" /></label></Spec>
    </Block>

    <Block title="Buscador">
      <Spec label="Reposo"><label className="ds-search"><Search size={16} aria-hidden="true" /><input type="search" aria-label="Buscar archivos" placeholder="Buscar archivos" /></label></Spec>
      <Spec label="Foco"><label className="ds-search is-focus"><Search size={16} aria-hidden="true" /><input type="search" aria-label="Buscar archivos" defaultValue="CommandCenter" /></label></Spec>
      <Spec label="Error"><div className="ds-field"><label className="ds-search" data-invalid="true"><Search size={16} aria-hidden="true" /><input type="search" aria-label="Buscar commits" aria-invalid="true" aria-describedby="ds-search-error" defaultValue="sha:zz91" /></label><span className="ds-field-msg" id="ds-search-error">Ese identificador de commit no es válido.</span></div></Spec>
      <Spec label="Deshabilitado"><label className="ds-search" data-disabled="true"><Search size={16} aria-hidden="true" /><input type="search" aria-label="Buscar ramas" placeholder="Buscar ramas" disabled /></label></Spec>
    </Block>

    <Block title="Select">
      <Spec label="Reposo"><label className="ds-field"><span className="ds-label">Modelo</span><select className="ds-select" defaultValue="opus"><option value="opus">Opus 5.5</option><option value="sonnet">Sonnet 5.5</option><option value="haiku">Haiku 5.5</option></select></label></Spec>
      <Spec label="Foco"><label className="ds-field"><span className="ds-label">Rama base</span><select className="ds-select is-focus" defaultValue="main"><option>main</option><option>develop</option></select></label></Spec>
      <Spec label="Deshabilitado"><label className="ds-field"><span className="ds-label">Proyecto</span><select className="ds-select" disabled defaultValue="pw"><option value="pw">phantom-workspace</option></select></label></Spec>
    </Block>

    <Block title="Segmentado">
      <Spec label="Interactivo"><Segmented label="Vista de cards" options={['Mesa', 'Tablero']} initial="Mesa" /></Spec>
      <Spec label="Tres opciones"><Segmented label="Filtro" options={['Pendientes', 'En curso', 'Hoy']} initial="En curso" /></Spec>
    </Block>

    <Block title="Interruptor">
      <Spec label="Apagado"><Switch label="Notificaciones" initial={false} /></Spec>
      <Spec label="Encendido"><Switch label="Guardar al salir" initial /></Spec>
      <Spec label="Foco de teclado"><Switch label="Modo seguro" initial className="is-focus" /></Spec>
      <Spec label="Deshabilitado"><Switch label="Sincronizar móvil" initial={false} disabled /></Spec>
    </Block>

    <Block title="Chip de estado">
      <Spec label="Punto y palabra"><Chip tone="working">Trabajando</Chip><Chip tone="attention">Te necesita</Chip><Chip tone="danger">Bloqueada</Chip><Chip tone="success">Lista</Chip><Chip tone="idle">En reposo</Chip></Spec>
    </Block>

    <Block title="Fila de lista">
      <div className="ds-list">
        <Row icon={GitBranch} title="feature/plugins-phantom" support="Centro de plugins con ficha, activación y preferencias por proyecto" meta="hace 4 min" />
        <Row icon={GitBranch} title="fix/terminal-resize" support="Recalcula columnas al cambiar el ancho del panel" meta="hace 2 h" state="selected" />
        <Row icon={FileText} title="src/components/CommandCenter.jsx" support="+48 −12 · filtros de tareas bloqueadas" meta="+48 −12" state="hover" />
        <Row icon={SquareTerminal} title="npm run build-storybook" support="Terminó sin errores en 38 s" meta="12:41" state="focus" />
      </div>
      <p className="v3p-note">Reposo · seleccionada · hover · foco de teclado.</p>
    </Block>

    <Block title="Cabecera de panel">
      <div className="ds-panel">
        <header className="ds-panel-head">
          <Folder size={16} aria-hidden="true" />
          <h3>Repositorio</h3>
          <span className="ds-panel-path">~/Carlos_World/phantom-workspace</span>
          <span className="ds-panel-actions">
            <button type="button" className="ds-btn ds-btn--ghost ds-btn--icon ds-btn--sm" aria-label="Actualizar"><RefreshCw size={16} /></button>
            <button type="button" className="ds-btn ds-btn--ghost ds-btn--icon ds-btn--sm" aria-label="Más acciones"><Ellipsis size={16} /></button>
            <button type="button" className="ds-btn ds-btn--ghost ds-btn--icon ds-btn--sm" aria-label="Cerrar panel"><X size={16} /></button>
          </span>
        </header>
      </div>
    </Block>

    <Block title="Disclosure">
      <Spec label="Cerrado"><details className="ds-disclosure"><summary><ChevronRight size={16} aria-hidden="true" />3 archivos cambiados</summary><ul><li>src/components/Branches.jsx</li><li>src/branches.css</li><li>test/branches.test.mjs</li></ul></details></Spec>
      <Spec label="Abierto"><details className="ds-disclosure" open><summary><ChevronRight size={16} aria-hidden="true" />Checks del contrato</summary><ul><li>tokens-e-inventario · 36 pruebas</li><li>build-storybook · 38 s</li></ul></details></Spec>
    </Block>

    <Block title="Estado vacío">
      <div className="ds-empty">
        <Inbox size={16} aria-hidden="true" />
        <h3>Nada te espera</h3>
        <p>Cuando un agente necesite una decisión, aparecerá aquí.</p>
        <button type="button" className="ds-btn ds-btn--secondary ds-btn--sm"><Plus size={16} aria-hidden="true" />Nueva card</button>
      </div>
      <div className="ds-empty">
        <GitBranch size={16} aria-hidden="true" />
        <h3>Sin worktrees</h3>
        <p>Los worktrees aparecen al lanzar una tarea en paralelo.</p>
      </div>
    </Block>
  </V3Page>;
}

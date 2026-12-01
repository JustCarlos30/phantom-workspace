import React, { Fragment, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { ChevronRight, MoreHorizontal as Ellipsis, FileText, Folder, GitBranch, GitMerge, Inbox, LoaderCircle, Plus, RefreshCw, Search, SquareTerminal, X } from 'lucide-react';
import '../../design-system/v3/tokens.css';
import '../../design-system/v3/primitives.css';
import '../../design-system/v3/portal.css';

const storyHref = (id, side = true) => `?path=/story/${id}${side ? '&globals=v3view:lado' : ''}`;

export function V3Page({ dir = 'a', focus, rootRef, children }) {
  return <div ref={rootRef} className="v3p" data-v3={dir} data-focus={focus}><main className="v3p-main">{children}</main></div>;
}

function Chip({ tone, children }) {
  return <span className="ds-chip"><span className="ds-dot" data-tone={tone} aria-hidden="true" />{children}</span>;
}

/* ---------- Portal ---------- */

const STATUS = { done: ['success', 'En producción'], partial: ['attention', 'Parcial'], component: ['danger', 'Necesita cambiar el componente'] };
const FINDINGS = [
  [1, 'Superficies', 'Negro sobre negro (#020203, #0b0b0c, #111113), sin estructura.', 'Cuatro grises separados y un pozo.', 'done'],
  [2, 'Bordes y sombras', 'Sin bordes; 190 sombras y 72 degradados para compensar.', 'Borde de 1 px al 8 % y superficies planas. Sombra solo en lo flotante.', 'done'],
  [3, 'Radios', '24 px y píldoras en todo.', '6 px en controles y 10 px en paneles. Píldora solo en chips, interruptores y avatares.', 'done'],
  [4, 'Tipografía', '29 tamaños y mucho texto a 9–11 px.', 'Estilos fijos, mínimo 11 px. Jerarquía por peso y tres tintas.', 'done'],
  [5, 'Color de estado', 'Ámbar y lima pintan frases enteras.', 'Color solo en el punto, el icono o la palabra de estado.', 'done'],
  [6, 'Controles', 'El mismo control con varias formas: 4 botones primarios, 3 segmentados, 3 buscadores.', 'Una forma por control.', 'done'],
  [7, 'Datos crudos', 'Se ve el dato sin preparar: «## Título», «Fuente: blocked», «hace 331 días».', 'Estados en palabras y fechas legibles, en producción. El «## » de Markdown sin renderizar no se localizó en los componentes revisados.', 'partial'],
  [8, 'Ancho', 'Filas de 1400 px sin ancho máximo.', 'Ancho de lectura de 880 px en el Centro de mando y el contrato.', 'done'],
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
      <p>Sistema de diseño de Phantom Workspace, en producción desde el 2026-11-30. La capa «Después» de Storybook ya no difiere de «Hoy»; el portal sigue sirviendo para ver cada componente y su especificación.</p>
      <p className="v3p-links"><a href={storyHref('sistema-v3--reglas', false)} target="_top">Reglas</a><a href={storyHref('sistema-v3--primitivas', false)} target="_top">Primitivas</a></p>
    </header>

    <section className="v3p-section">
      <h2>Cómo usar la barra</h2>
      <div className="v3p-bar">
        <div><h3>Vista</h3><dl>
          <dt>Hoy</dt><dd>El componente tal como está en producción.</dd>
          <dt>Después</dt><dd>El mismo componente con la capa v3, hoy vacía: coincide con «Hoy».</dd>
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
const STATES = [['--ds-state-working', 'Trabajando', 'working'], ['--ds-state-attention', 'Te necesita', 'attention'], ['--ds-state-blocked', 'Bloqueada', 'danger'], ['--ds-state-done', 'Lista', 'success'], ['--ds-state-idle', 'En reposo', 'idle']];
const SPACE = [1, 2, 3, 4, 5, 6, 7].map(n => `--ds-space-${n}`);
const BOXES = [
  ['--ds-ctl-h', 'Alto de control'],
  ['--ds-ctl-h-sm', 'Alto de control pequeño'],
  ['--ds-ctl-px', 'Relleno horizontal de control'],
  ['--ds-row-h', 'Fila compacta'],
  ['--ds-row-h-lg', 'Fila y cabecera de panel'],
  ['--ds-box-pad', 'Relleno de caja'],
  ['--ds-box-pad-sm', 'Relleno de caja pequeña'],
  ['--ds-field-gap', 'Etiqueta → control'],
  ['--ds-help-gap', 'Control → ayuda'],
];
const MOTION = [['--ds-dur-1', 'Hover, pulsado y color'], ['--ds-dur-2', 'Foco, entrada de menús y mensajes'], ['--ds-ease', 'Arranca rápido y llega suave']];
const FOCUS = [['suave', 'Suave'], ['borde', 'Solo borde'], ['marcado', 'Marcado']];
const FOCUS_NOTE = {
  suave: 'Borde con el acento al 55 % y halo de 3 px al 18 %, con transición. Por defecto.',
  borde: 'Solo el borde con el acento al 55 %, sin halo.',
  marcado: 'Contorno de 2 px con el acento, separado 2 px.',
};
const TOKENS = [...SURFACES.map(s => s[0]), ...INKS.map(i => i[0]), '--hairline', ...RADII, ...TYPE.map(t => t[0]), ...STATES.map(s => s[0]), ...SPACE, ...BOXES.map(b => b[0]), ...MOTION.map(m => m[0])];

/* Cotas: cada una parte del borde medido de un elemento y mide lo que vale su
   token en vivo; si la pieza no respetara el token, la cota no encajaría. */
const FIELD_SPECS = [
  { label: 'Alto del control', token: '--ds-ctl-h', sel: '[data-a="ctl"]', axis: 'y', at: 'start', place: 'left' },
  { label: 'Relleno horizontal', token: '--ds-ctl-px', sel: '[data-a="ctl"]', axis: 'x', at: 'end', place: 'top' },
  { label: 'Etiqueta → control', token: '--ds-field-gap', sel: '[data-a="label"]', axis: 'y', at: 'after', place: 'right' },
  { label: 'Control → ayuda', token: '--ds-help-gap', sel: '[data-a="ctl"]', axis: 'y', at: 'after', place: 'right' },
  { label: 'Radio', token: '--r-ctl', sel: '[data-a="ctl"]', axis: 'r' },
];
const BUTTON_SPECS = [
  { label: 'Alto', token: '--ds-ctl-h', sel: '[data-a="ctl"]', axis: 'y', at: 'start', place: 'left' },
  { label: 'Relleno del lado del icono', token: '--ds-ctl-px', sel: '[data-a="ctl"]', axis: 'x', at: 'start', place: 'bottom' },
  { label: 'Icono → texto', token: '--ds-space-2', sel: '[data-a="icon"]', axis: 'x', at: 'after', place: 'top' },
  { label: 'Relleno del lado del texto', token: '--ds-space-3', sel: '[data-a="ctl"]', axis: 'x', at: 'end', place: 'bottom' },
  { label: 'Radio', token: '--r-ctl', sel: '[data-a="ctl"]', axis: 'r' },
];
const ROW_SPECS = [
  { label: 'Alto', token: '--ds-row-h-lg', sel: '[data-a="row"]', axis: 'y', at: 'start', place: 'left' },
  { label: 'Relleno horizontal', token: '--ds-space-3', sel: '[data-a="row"]', axis: 'x', at: 'start', place: 'bottom' },
  { label: 'Icono → texto', token: '--ds-space-3', sel: '[data-a="icon"]', axis: 'x', at: 'after', place: 'top' },
  { label: 'Radio', token: '--r-row', sel: '[data-a="row"]', axis: 'r' },
];
const PANEL_SPECS = [
  { label: 'Alto de la cabecera', token: '--ds-row-h-lg', sel: '[data-a="head"]', axis: 'y', at: 'start', place: 'left' },
  { label: 'Relleno de caja', token: '--ds-box-pad', sel: '[data-a="body"]', axis: 'x', at: 'start', place: 'bottom' },
  { label: 'Relleno de caja (vertical)', token: '--ds-box-pad', sel: '[data-a="body"]', axis: 'y', at: 'start', place: 'right' },
  { label: 'Acción → borde (derivado)', token: '(--ds-row-h-lg − --ds-ctl-h-sm) / 2', len: px => (px('--ds-row-h-lg') - px('--ds-ctl-h-sm')) / 2, sel: '[data-a="action"]', axis: 'x', at: 'after', place: 'top' },
  { label: 'Radio exterior', token: '--r-obj', sel: '[data-a="panel"]', axis: 'r' },
  { label: 'Radio interior (exterior − 6)', token: '--r-mark', sel: '[data-a="action"]', axis: 'r' },
];

function Anatomy({ title, specs, dir, children }) {
  const ref = useRef(null);
  const [marks, setMarks] = useState([]);
  useLayoutEffect(() => {
    const box = ref.current;
    const measure = () => {
      const base = box.getBoundingClientRect();
      const style = getComputedStyle(box);
      const px = name => parseFloat(style.getPropertyValue(name)) || 0;
      const gap = px('--ds-space-3');
      setMarks(specs.map((spec, index) => {
        const el = box.querySelector(spec.sel);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        const x = r.left - base.left, y = r.top - base.top;
        const len = spec.len ? spec.len(px) : px(spec.token);
        const value = spec.len ? `${len}px` : style.getPropertyValue(spec.token).trim();
        let geo;
        if (spec.axis === 'r') geo = { left: x, top: y };
        else if (spec.axis === 'y') geo = { left: spec.place === 'left' ? x - gap : x + r.width + gap, top: spec.at === 'start' ? y : spec.at === 'end' ? y + r.height - len : y + r.height, height: len };
        else geo = { left: spec.at === 'start' ? x : spec.at === 'end' ? x + r.width - len : x + r.width, top: spec.place === 'top' ? y - gap : y + r.height + gap, width: len };
        return { n: index + 1, axis: spec.axis, place: spec.place || 'corner', label: spec.label, token: spec.token, value, geo };
      }).filter(Boolean));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    document.fonts?.ready.then(measure);
    return () => observer.disconnect();
  }, [specs, dir]);
  return <figure className="v3p-anat">
    <div ref={ref} className="v3p-anat-stage">
      {children}
      {marks.map(m => <span key={m.n} className={`v3p-cota v3p-cota--${m.axis} is-${m.place}`} style={m.geo} aria-hidden="true"><b>{m.n}</b></span>)}
    </div>
    <figcaption>
      <h3>{title}</h3>
      <ol className="v3p-legend">{marks.map(m => <li key={m.n}><b>{m.n}</b><span>{m.label}</span><code className="v3r-value">{m.value}</code><code className="v3p-legend-token">{m.token}</code></li>)}</ol>
    </figcaption>
  </figure>;
}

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

export function ReglasPage({ dir = 'a' }) {
  const rootRef = useRef(null), probeRef = useRef(null);
  const [values, setValues] = useState({});
  const [ratios, setRatios] = useState({});
  const [focusRatios, setFocusRatios] = useState({});
  useLayoutEffect(() => {
    const style = getComputedStyle(rootRef.current);
    const read = Object.fromEntries(TOKENS.map(name => [name, style.getPropertyValue(name).trim()]));
    const surface = channels(probeRef.current, read['--surface']);
    const surface2 = channels(probeRef.current, read['--surface-2']);
    setValues(read);
    setRatios(Object.fromEntries(INKS.map(([name]) => [name, contrast(channels(probeRef.current, read[name]), surface)])));
    /* El borde de foco es el acento al 55 % sobre transparente: equivale a
       mezclarlo con la superficie que tiene debajo. */
    setFocusRatios({
      edge: contrast(channels(probeRef.current, 'color-mix(in srgb, var(--accent) 55%, var(--surface-2))'), surface2),
      mark: contrast(channels(probeRef.current, 'var(--accent)'), surface),
    });
  }, [dir]);
  const value = name => <code className="v3r-value">{values[name] || '—'}</code>;
  return <V3Page dir={dir} rootRef={rootRef}>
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
      <ul className="v3r-states">{STATES.map(([name, label, tone]) => <li key={name}>
        <span className="ds-chip"><span className="ds-dot" data-tone={tone} aria-hidden="true" />{label}</span>
        <code>{name}</code>{value(name)}
      </li>)}</ul>
    </section>

    <section className="v3p-section">
      <h2>Espaciado y cajas</h2>
      <p className="v3p-note">Única escala para padding, gap y margin, dibujada a tamaño real.</p>
      <ul className="v3p-scale">{SPACE.map(name => <li key={name}>
        <span className="v3p-scale-box" style={{ width: `var(${name})`, height: `var(${name})` }} />
        <code>{name}</code>{value(name)}
      </li>)}</ul>
      <h3>Cajas</h3>
      <ul className="v3r-type">{BOXES.map(([name, label]) => <li key={name}><span>{label}</span><code>{name}</code>{value(name)}</li>)}</ul>
      <h3>Anatomía</h3>
      <div className="v3p-anats">
        <Anatomy title="Campo con etiqueta y ayuda" specs={FIELD_SPECS} dir={dir}>
          <label className="ds-field v3p-anat-field">
            <span className="ds-label" data-a="label">Nombre de la rama</span>
            <input className="ds-input" data-a="ctl" defaultValue="feature/plugins-phantom" />
            <span className="ds-help">Se creará desde main.</span>
          </label>
        </Anatomy>
        <Anatomy title="Botón con icono" specs={BUTTON_SPECS} dir={dir}>
          <button type="button" className="ds-btn ds-btn--secondary" data-a="ctl"><GitMerge size={16} data-a="icon" aria-hidden="true" />Incorporar</button>
        </Anatomy>
        <Anatomy title="Fila" specs={ROW_SPECS} dir={dir}>
          <div className="v3p-anat-row">
            <button type="button" className="ds-row" data-a="row" aria-current="true"><GitBranch size={16} data-a="icon" aria-hidden="true" /><span className="ds-row-text"><span className="ds-row-title">fix/terminal-resize</span></span><span className="ds-row-meta">hace 2 h</span></button>
          </div>
        </Anatomy>
        <Anatomy title="Panel" specs={PANEL_SPECS} dir={dir}>
          <section className="ds-panel v3p-anat-panel" data-a="panel">
            <header className="ds-panel-head" data-a="head">
              <Folder size={16} aria-hidden="true" /><h3>Repositorio</h3>
              <span className="ds-panel-actions"><button type="button" className="ds-btn ds-btn--ghost ds-btn--icon ds-btn--sm" data-a="action" aria-label="Cerrar panel"><X size={16} /></button></span>
            </header>
            <div className="ds-panel-body" data-a="body">3 archivos cambiados en fix/terminal-resize · hace 4 min</div>
          </section>
        </Anatomy>
      </div>
      <h3>Radios concéntricos</h3>
      <p className="v3p-note">El radio interior es el exterior menos el relleno (mínimo 4 px). Una caja dentro de otra nunca repite el radio de fuera.</p>
      <div className="v3p-nests" inert>
        <figure className="v3p-nest-case">
          <div className="v3p-nest"><button type="button" className="ds-row" aria-current="true"><GitBranch size={16} aria-hidden="true" /><span className="ds-row-text"><span className="ds-row-title">fix/terminal-resize</span></span></button></div>
          <figcaption><Chip tone="success">Correcto</Chip><span>--r-obj {values['--r-obj'] || '—'} − --ds-space-1 {values['--ds-space-1'] || '—'} = --r-row {values['--r-row'] || '—'}</span></figcaption>
        </figure>
        <figure className="v3p-nest-case">
          <div className="v3p-nest"><button type="button" className="ds-row is-bad" aria-current="true"><GitBranch size={16} aria-hidden="true" /><span className="ds-row-text"><span className="ds-row-title">fix/terminal-resize</span></span></button></div>
          <figcaption><Chip tone="danger">Incorrecto</Chip><span>Repite --r-obj {values['--r-obj'] || '—'} dentro: el hueco de la esquina engorda y la caja interior parece desplazada.</span></figcaption>
        </figure>
      </div>
    </section>

    <section className="v3p-section">
      <h2>Movimiento</h2>
      <p className="v3p-note">Solo se animan color, borde, sombra, opacidad y desplazamientos de hasta 4 px; nunca alto, ancho ni posición. Con «reducir movimiento» del sistema todas las duraciones valen 0.</p>
      <ul className="v3r-type">{MOTION.map(([name, label]) => <li key={name}><span>{label}</span><code>{name}</code>{value(name)}</li>)}</ul>
      <div className="v3p-motion">
        <figure className="v3p-motion-case"><span className="v3p-motion-1">Pasa el ratón</span><figcaption>Fondo y tinta · --ds-dur-1</figcaption></figure>
        <figure className="v3p-motion-case"><span className="v3p-motion-2">Pasa el ratón</span><figcaption>Borde, halo y 4 px · --ds-dur-2</figcaption></figure>
        <figure className="v3p-motion-case">
          <svg className="v3p-curve" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M0 100 C20 100 0 0 100 0" /></svg>
          <figcaption>Curva --ds-ease</figcaption>
        </figure>
      </div>
    </section>

    <section className="v3p-section">
      <h2>Foco</h2>
      <p className="v3p-note">Arriba, el foco forzado; abajo, pulsa Tab para verlo con su transición. En Primitivas puedes cambiar la variante de toda la página.</p>
      <div className="v3p-focus">{FOCUS.map(([id, label]) => <div key={id} className="v3p-focus-case" data-focus={id}>
        <h3>{label}</h3>
        <div className="v3p-focus-row" inert>
          <button type="button" className="ds-btn ds-btn--secondary is-focus">Ver cambios</button>
          <input className="ds-input is-focus" defaultValue="fix/terminal-resize" aria-label="Rama" />
        </div>
        <div className="v3p-focus-row">
          <button type="button" className="ds-btn ds-btn--secondary">Prueba con Tab</button>
          <input className="ds-input" placeholder="feature/nombre-corto" aria-label={`Rama · foco ${label.toLowerCase()}`} />
        </div>
        <p className="v3p-note">{FOCUS_NOTE[id]}</p>
      </div>)}</div>
      <p className="v3p-note">Borde de foco sobre --surface-2: {focusRatios.edge ? `${focusRatios.edge.toFixed(1)}:1` : '—'} · contorno marcado sobre --surface: {focusRatios.mark ? `${focusRatios.mark.toFixed(1)}:1` : '—'} (mínimo 3:1).</p>
    </section>
  </V3Page>;
}

/* ---------- Primitivas ---------- */

/* La matriz fuerza cada estado con clases (is-hover, is-active, is-focus) o
   atributos (disabled, aria-*). Es inerte: el teclado y el ratón van a la
   muestra viva de debajo, sin clases forzadas. */
const FORCED = { hover: 'is-hover', pulsado: 'is-active', foco: 'is-focus' };
const STATE_LABEL = { reposo: 'Reposo', hover: 'Hover', pulsado: 'Pulsado', foco: 'Foco de teclado', seleccionado: 'Seleccionado', deshabilitado: 'Deshabilitado', cargando: 'Cargando', error: 'Error' };
const cx = (...names) => names.filter(Boolean).join(' ');
const rowsOf = (...keys) => keys.map(key => [key, STATE_LABEL[key]]);

function Matrix({ cols, rows, cell }) {
  return <div className="v3p-matrix" style={{ '--v3p-cols': cols.length }} inert>
    <span className="v3p-matrix-col" />
    {cols.map(col => <span key={col} className="v3p-matrix-col">{col}</span>)}
    {rows.map(([key, label]) => <Fragment key={key}>
      <span className="v3p-matrix-row">{label}</span>
      {cols.map((col, index) => <div key={col} className="v3p-matrix-cell">{cell(key, index)}</div>)}
    </Fragment>)}
  </div>;
}

function Piece({ title, note, live, children }) {
  return <section className="v3p-section">
    <h2>{title}</h2>
    {note && <p className="v3p-note">{note}</p>}
    {children}
    <div className="v3p-live">
      <span className="v3p-live-label">Muestra viva · ratón y teclado</span>
      <div className="v3p-live-body">{live}</div>
    </div>
  </section>;
}

function Segmented({ options, value, onChange, label }) {
  const refs = useRef([]);
  const move = (event, index) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = (index + step + options.length) % options.length;
    onChange(options[next][0]);
    refs.current[next]?.focus();
  };
  return <div className="ds-seg" role="radiogroup" aria-label={label}>{options.map(([id, text], index) => <button
    key={id} ref={el => { refs.current[index] = el; }} type="button" role="radio" aria-checked={value === id}
    tabIndex={value === id ? 0 : -1} onClick={() => onChange(id)} onKeyDown={event => move(event, index)}
  >{text}</button>)}</div>;
}
function Switch({ initial, label, disabled }) {
  const [on, setOn] = useState(initial);
  return <label className="ds-switch-field"><button type="button" role="switch" aria-checked={on} disabled={disabled} className="ds-switch" onClick={() => setOn(v => !v)}><span /></button>{label}</label>;
}

/* Botón */
const BUTTONS = [['Primario', 'primary', 'Incorporar', 'Incorporando…'], ['Secundario', 'secondary', 'Ver cambios', 'Cargando…'], ['Fantasma', 'ghost', 'Descartar', 'Descartando…'], ['Peligro', 'danger', 'Eliminar', 'Eliminando…']];
function buttonCell(state, index) {
  const [, variant, label, busyLabel] = BUTTONS[index];
  const busy = state === 'cargando';
  return <button type="button" className={cx('ds-btn', `ds-btn--${variant}`, FORCED[state])} disabled={busy || state === 'deshabilitado'} aria-busy={busy || undefined}>
    {busy && <LoaderCircle size={16} className="ds-spin" aria-hidden="true" />}{busy ? busyLabel : label}
  </button>;
}
const SHAPES = [['texto', 'Texto'], ['icono', 'Con icono'], ['solo', 'Solo icono']];
function shapeCell(shape, index) {
  const sm = index === 1 && 'ds-btn--sm';
  if (shape === 'solo') return <span className="v3p-inline">
    <button type="button" className={cx('ds-btn ds-btn--ghost ds-btn--icon', sm)} aria-label="Actualizar"><RefreshCw size={16} /></button>
    <button type="button" className={cx('ds-btn ds-btn--secondary ds-btn--icon', sm)} aria-label="Más acciones"><Ellipsis size={16} /></button>
  </span>;
  if (shape === 'icono') return <span className="v3p-inline">
    <button type="button" className={cx('ds-btn ds-btn--primary', sm)}><GitMerge size={16} aria-hidden="true" />Incorporar</button>
    <button type="button" className={cx('ds-btn ds-btn--secondary', sm)}><Plus size={16} aria-hidden="true" />Nueva card</button>
  </span>;
  return <span className="v3p-inline">
    <button type="button" className={cx('ds-btn ds-btn--primary', sm)}>Reintentar</button>
    <button type="button" className={cx('ds-btn ds-btn--secondary', sm)}>Cancelar</button>
  </span>;
}
function LiveButtons() {
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!busy) return undefined;
    const timer = setTimeout(() => setBusy(false), 1800);
    return () => clearTimeout(timer);
  }, [busy]);
  return <>
    <button type="button" className="ds-btn ds-btn--primary" disabled={busy} aria-busy={busy || undefined} onClick={() => setBusy(true)}>
      {busy ? <LoaderCircle size={16} className="ds-spin" aria-hidden="true" /> : <GitMerge size={16} aria-hidden="true" />}{busy ? 'Incorporando…' : 'Incorporar rama'}
    </button>
    <button type="button" className="ds-btn ds-btn--secondary">Ver cambios</button>
    <button type="button" className="ds-btn ds-btn--ghost">Descartar</button>
    <button type="button" className="ds-btn ds-btn--danger">Eliminar worktree</button>
    <button type="button" className="ds-btn ds-btn--secondary ds-btn--sm"><Plus size={16} aria-hidden="true" />Nueva card</button>
    <button type="button" className="ds-btn ds-btn--ghost ds-btn--icon" aria-label="Actualizar"><RefreshCw size={16} /></button>
    <button type="button" className="ds-btn ds-btn--secondary ds-btn--icon ds-btn--sm" aria-label="Más acciones"><Ellipsis size={16} /></button>
    <button type="button" className="ds-btn ds-btn--primary" disabled>Incorporar rama</button>
  </>;
}

/* Campo de texto */
function fieldCell(state, index) {
  const error = state === 'error';
  const value = index === 0 ? (error ? 'main' : 'feature/plugins-phantom') : undefined;
  return <label className="ds-field">
    <span className="ds-label">Nombre de la rama</span>
    <input className={cx('ds-input', FORCED[state])} defaultValue={value} placeholder="feature/nombre-corto" disabled={state === 'deshabilitado'} aria-invalid={error || undefined} />
    {error
      ? <span className="ds-field-msg">{index === 0 ? 'Ya existe una rama con ese nombre.' : 'Escribe un nombre para la rama.'}</span>
      : <span className="ds-help">Se creará desde main.</span>}
  </label>;
}
const TAKEN = ['main', 'develop', 'fix/terminal-resize'];
function LiveField() {
  const id = useId();
  const [value, setValue] = useState('');
  const [touched, setTouched] = useState(false);
  const name = value.trim();
  const error = !name ? 'Escribe un nombre para la rama.' : /\s/.test(value) ? 'Sin espacios: usa guiones.' : TAKEN.includes(name) ? 'Ya existe una rama con ese nombre.' : '';
  const show = touched && error;
  return <label className="ds-field v3p-live-field">
    <span className="ds-label">Nombre de la rama</span>
    <input className="ds-input" value={value} placeholder="feature/nombre-corto" aria-invalid={show ? true : undefined} aria-describedby={id}
      onChange={event => setValue(event.target.value)} onBlur={() => setTouched(true)} />
    {show
      ? <span key={error} className="ds-field-msg" id={id}>{error}</span>
      : <span className="ds-help" id={id}>Se creará desde main. Prueba «main» o deja un espacio.</span>}
  </label>;
}

/* Buscador */
function searchCell(state, index) {
  const error = state === 'error', disabled = state === 'deshabilitado';
  const value = index === 1 ? (error ? 'sha:zz91' : 'CommandCenter') : undefined;
  const box = <label className={cx('ds-search', FORCED[state])} data-invalid={error || undefined} data-disabled={disabled || undefined}>
    <Search size={16} aria-hidden="true" />
    <input type="search" aria-label="Buscar archivos o commits" placeholder="Buscar archivos o commits" defaultValue={value} disabled={disabled} aria-invalid={error || undefined} />
  </label>;
  return error ? <div className="ds-field">{box}<span className="ds-field-msg">{index === 1 ? 'Ese identificador de commit no es válido.' : 'Escribe al menos dos caracteres.'}</span></div> : box;
}
const FILES = ['src/components/CommandCenter.jsx', 'src/components/Branches.jsx', 'src/branches.css', 'src/stories/v3-portal.jsx', 'design-system/v3/tokens.css', 'test/branches.test.mjs', 'desktop/main.mjs', 'scripts/storybook-inventory.mjs'];
function LiveSearch() {
  const id = useId();
  const [query, setQuery] = useState('');
  const term = query.trim().toLowerCase();
  const short = term.length === 1;
  const hits = FILES.filter(file => file.toLowerCase().includes(term)).length;
  return <div className="ds-field v3p-live-field">
    <label className="ds-search" data-invalid={short || undefined}>
      <Search size={16} aria-hidden="true" />
      <input type="search" aria-label="Buscar archivos" placeholder="Buscar archivos" value={query} onChange={event => setQuery(event.target.value)} aria-invalid={short || undefined} aria-describedby={id} />
    </label>
    {short
      ? <span key="corto" className="ds-field-msg" id={id}>Escribe al menos dos caracteres.</span>
      : <span className="ds-help" id={id}>{term ? `${hits} de ${FILES.length} archivos` : `${FILES.length} archivos en phantom-workspace`}</span>}
  </div>;
}

/* Segmentado */
const SEGS = [[['mesa', 'Mesa'], ['tablero', 'Tablero']], [['pendientes', 'Pendientes'], ['curso', 'En curso'], ['hoy', 'Hoy']]];
const SEG_ON = [0, 1];
function segCell(state, index) {
  const options = SEGS[index], on = SEG_ON[index], disabled = state === 'deshabilitado';
  const target = state === 'foco' ? on : options.findIndex((_, k) => k !== on);
  return <div className="ds-seg" role="radiogroup" aria-label="Vista" aria-disabled={disabled || undefined}>{options.map(([id, text], k) => <button
    key={id} type="button" role="radio" aria-checked={k === on} disabled={disabled} className={k === target ? FORCED[state] : undefined}
  >{text}</button>)}</div>;
}
function LiveSegs() {
  const [view, setView] = useState('mesa');
  const [filter, setFilter] = useState('curso');
  return <>
    <Segmented label="Vista de cards" options={SEGS[0]} value={view} onChange={setView} />
    <Segmented label="Filtro de cards" options={SEGS[1]} value={filter} onChange={setFilter} />
  </>;
}

/* Interruptor */
function switchCell(state, index) {
  return <label className="ds-switch-field">
    <button type="button" role="switch" aria-checked={index === 1} disabled={state === 'deshabilitado'} className={cx('ds-switch', FORCED[state])}><span /></button>
    {index ? 'Guardar al salir' : 'Notificaciones'}
  </label>;
}

/* Chip */
const FILTERS = [['working', 'Trabajando', 2], ['attention', 'Te necesita', 3], ['danger', 'Bloqueada', 1], ['success', 'Lista', 5], ['idle', 'En reposo', 4]];
function chipCell(state, index) {
  return <button type="button" className={cx('ds-chip', FORCED[state])} aria-pressed={index === 1} disabled={state === 'deshabilitado'}>
    <span className="ds-dot" data-tone="attention" aria-hidden="true" />Te necesita<span className="ds-chip-count">3</span>
  </button>;
}
function LiveChips() {
  const [on, setOn] = useState(['attention']);
  const toggle = tone => setOn(list => list.includes(tone) ? list.filter(t => t !== tone) : [...list, tone]);
  return <div className="v3p-inline" role="group" aria-label="Filtrar sesiones">{FILTERS.map(([tone, label, count]) => <button key={tone} type="button" className="ds-chip" aria-pressed={on.includes(tone)} onClick={() => toggle(tone)}>
    <span className="ds-dot" data-tone={tone} aria-hidden="true" />{label}<span className="ds-chip-count">{count}</span>
  </button>)}</div>;
}

/* Fila */
const ROW_COLS = ['Dos líneas · 44 px', 'Una línea · 40 px', 'Compacta · 32 px'];
function rowCell(state, index) {
  return <button type="button" className={cx('ds-row', index === 2 && 'ds-row--sm', FORCED[state])} aria-current={state === 'seleccionado' ? 'true' : undefined} disabled={state === 'deshabilitado'}>
    <GitBranch size={16} aria-hidden="true" />
    <span className="ds-row-text"><span className="ds-row-title">fix/terminal-resize</span>{index === 0 && <span className="ds-row-support">Recalcula columnas al cambiar el ancho</span>}</span>
    <span className="ds-row-meta">2 h</span>
  </button>;
}
const ROWS = [
  [GitBranch, 'feature/plugins-phantom', 'Centro de plugins con ficha y preferencias por proyecto', 'hace 4 min'],
  [GitBranch, 'fix/terminal-resize', 'Recalcula columnas al cambiar el ancho del panel', 'hace 2 h'],
  [FileText, 'src/components/CommandCenter.jsx', 'Filtros de tareas bloqueadas', '+48 −12'],
  [SquareTerminal, 'npm run build-storybook', 'Terminó sin errores en 38 s', '12:41'],
];
function LiveList({ compact }) {
  const [current, setCurrent] = useState(1);
  return <div className="ds-list">{ROWS.map(([Icon, title, support, meta], index) => <button key={title} type="button" className={cx('ds-row', compact && 'ds-row--sm')} aria-current={current === index ? 'true' : undefined} onClick={() => setCurrent(index)}>
    <Icon size={16} aria-hidden="true" />
    <span className="ds-row-text"><span className="ds-row-title">{title}</span>{!compact && <span className="ds-row-support">{support}</span>}</span>
    <span className="ds-row-meta">{meta}</span>
  </button>)}</div>;
}

/* Cabecera de panel */
const HEAD_ROWS = [['reposo', 'Reposo'], ['hover', 'Acción · hover'], ['pulsado', 'Acción · pulsado'], ['foco', 'Acción · foco de teclado'], ['deshabilitado', 'Acción · deshabilitada']];
function PanelHead({ state }) {
  const action = cx('ds-btn ds-btn--ghost ds-btn--icon ds-btn--sm');
  return <header className="ds-panel-head">
    <Folder size={16} aria-hidden="true" />
    <h3>Repositorio</h3>
    <span className="ds-panel-path">~/Carlos_World/phantom-workspace</span>
    <span className="ds-panel-actions">
      <button type="button" className={cx(action, FORCED[state])} disabled={state === 'deshabilitado'} aria-label="Actualizar"><RefreshCw size={16} /></button>
      <button type="button" className={action} aria-label="Más acciones"><Ellipsis size={16} /></button>
      <button type="button" className={action} aria-label="Cerrar panel"><X size={16} /></button>
    </span>
  </header>;
}

/* Disclosure */
function disclosureCell(state, index) {
  return <details className="ds-disclosure" open={index === 1}>
    <summary className={FORCED[state]}><ChevronRight size={16} aria-hidden="true" />Checks del contrato</summary>
    <ul><li>tokens-e-inventario · 36 pruebas</li><li>build-storybook · 38 s</li></ul>
  </details>;
}

/* Estado vacío */
function Empty({ action }) {
  return action
    ? <div className="ds-empty">
      <span className="ds-empty-icon"><Inbox size={16} aria-hidden="true" /></span>
      <h3>Nada te espera</h3>
      <p>Cuando un agente necesite una decisión, aparecerá aquí.</p>
      <button type="button" className="ds-btn ds-btn--secondary ds-btn--sm"><Plus size={16} aria-hidden="true" />Nueva card</button>
    </div>
    : <div className="ds-empty">
      <span className="ds-empty-icon"><GitBranch size={16} aria-hidden="true" /></span>
      <h3>Sin worktrees</h3>
      <p>Los worktrees aparecen al lanzar una tarea en paralelo.</p>
    </div>;
}

export function PrimitivasPage({ dir = 'a' }) {
  const [focus, setFocus] = useState('suave');
  return <V3Page dir={dir} focus={focus}>
    <header className="v3p-head">
      <h1>Primitivas</h1>
      <p>Cada pieza con su matriz de estados forzados y, debajo, una muestra viva para probar la animación real con ratón y teclado (Tab, flechas y Espacio).</p>
    </header>
    <div className="v3p-toolbar">
      <span className="v3p-toolbar-label">Foco</span>
      <Segmented label="Variante de foco" options={FOCUS} value={focus} onChange={setFocus} />
      <span className="v3p-note">{FOCUS_NOTE[focus]}</span>
    </div>

    <Piece title="Botón" note="El primario baja a --on-press al pulsar, sin escalar. Cargando conserva la opacidad y el icono gira." live={<LiveButtons />}>
      <Matrix cols={BUTTONS.map(b => b[0])} rows={rowsOf('reposo', 'hover', 'pulsado', 'foco', 'deshabilitado', 'cargando')} cell={buttonCell} />
      <Matrix cols={['32 px', '28 px']} rows={SHAPES} cell={shapeCell} />
    </Piece>

    <Piece title="Campo de texto" note="Foco: borde, halo y fondo un paso más claro. Error: borde al 60 % y mensaje que entra desde 4 px." live={<><LiveField /><label className="ds-field v3p-live-field"><span className="ds-label">Rama base</span><input className="ds-input" defaultValue="main" disabled /><span className="ds-help">La fija el proyecto.</span></label></>}>
      <Matrix cols={['Con valor', 'Vacío']} rows={rowsOf('reposo', 'hover', 'foco', 'error', 'deshabilitado')} cell={fieldCell} />
    </Piece>

    <Piece title="Buscador" live={<><LiveSearch /><label className="ds-search" data-disabled="true"><Search size={16} aria-hidden="true" /><input type="search" aria-label="Buscar ramas" placeholder="Buscar ramas" disabled /></label></>}>
      <Matrix cols={['Vacío', 'Con texto']} rows={rowsOf('reposo', 'hover', 'foco', 'error', 'deshabilitado')} cell={searchCell} />
    </Piece>

    <Piece title="Segmentado" note="La opción marcada es el estado seleccionado. Hover y pulsado se muestran sobre una opción sin marcar; con flechas cambias de opción." live={<LiveSegs />}>
      <Matrix cols={['Dos opciones', 'Tres opciones']} rows={rowsOf('reposo', 'hover', 'pulsado', 'foco', 'deshabilitado')} cell={segCell} />
    </Piece>

    <Piece title="Interruptor" live={<><Switch label="Notificaciones" initial={false} /><Switch label="Guardar al salir" initial /><Switch label="Sincronizar móvil" initial={false} disabled /></>}>
      <Matrix cols={['Apagado', 'Encendido']} rows={rowsOf('reposo', 'hover', 'pulsado', 'foco', 'deshabilitado')} cell={switchCell} />
    </Piece>

    <Piece title="Chip" note="De estado (solo lectura) y de filtro (seleccionable). El color va solo en el punto; Trabajando late suave." live={<LiveChips />}>
      <div className="v3p-inline">{FILTERS.map(([tone, label]) => <Chip key={tone} tone={tone}>{label}</Chip>)}</div>
      <Matrix cols={['Filtro', 'Filtro seleccionado']} rows={rowsOf('reposo', 'hover', 'pulsado', 'foco', 'deshabilitado')} cell={chipCell} />
    </Piece>

    <Piece title="Fila" live={<LiveList />}>
      <Matrix cols={ROW_COLS} rows={rowsOf('reposo', 'hover', 'pulsado', 'foco', 'seleccionado', 'deshabilitado')} cell={rowCell} />
    </Piece>

    <Piece title="Cabecera de panel" note="Icono, filas y cuerpo caen en la misma vertical (--ds-box-pad). Las acciones quedan a 6 px del borde superior y del derecho, con radio --r-mark." live={<section className="ds-panel"><PanelHead state="reposo" /><LiveList compact /></section>}>
      <Matrix cols={['Cabecera']} rows={HEAD_ROWS} cell={state => <section className="ds-panel"><PanelHead state={state} /></section>} />
    </Piece>

    <Piece title="Disclosure" note="El chevron gira y la lista entra con opacidad y 4 px." live={<>
      <details className="ds-disclosure"><summary><ChevronRight size={16} aria-hidden="true" />3 archivos cambiados</summary><ul><li>src/components/Branches.jsx</li><li>src/branches.css</li><li>test/branches.test.mjs</li></ul></details>
      <details className="ds-disclosure" open><summary><ChevronRight size={16} aria-hidden="true" />Checks del contrato</summary><ul><li>tokens-e-inventario · 36 pruebas</li><li>build-storybook · 38 s</li></ul></details>
    </>}>
      <Matrix cols={['Cerrado', 'Abierto']} rows={rowsOf('reposo', 'hover', 'pulsado', 'foco')} cell={disclosureCell} />
    </Piece>

    <Piece title="Estado vacío" live={<Empty action />}>
      <Matrix cols={['Con acción', 'Sin acción']} rows={rowsOf('reposo')} cell={(state, index) => <Empty action={index === 0} />} />
    </Piece>
  </V3Page>;
}

import React, { useMemo } from 'react';
import { Bell, Maximize2, MoreHorizontal, X } from 'lucide-react';
import '../../design-system/v3/refine.css';
import '../../design-system/v3/refine-page.css';
import TerminalCard from '../components/TerminalCard';
import Incorporaciones from '../components/Incorporaciones';
import { SHELL_ICONS as TODAY_ICONS } from '../components/ShellIcons.jsx';
import { SHELL_ICONS as NEXT_ICONS } from './v3-refine-icons';
import { RailToday } from './v3-sidebar-page';
import { buildScenario } from './v3-sidebar-scenarios';
import { demo } from './decorators';
import { terminalNode, noop } from './fixtures';

// Refinamiento · antes y después. La columna «Hoy» monta producción tal cual;
// «Propuesta» monta los mismos componentes bajo data-refine (design-system/v3/refine.css).

const ICON_LABELS = [
  ['terminal', 'Terminal'], ['chat', 'Chat'], ['comment', 'Comentario'], ['note', 'Nota'], ['site', 'Navegador'], ['image', 'Referencia'],
  ['zone', 'Zona'], ['select', 'Seleccionar'], ['hand', 'Mover'], ['minimap', 'Minimapa'], ['fit', 'Ajustar'], ['plus', 'Acercar'],
  ['minus', 'Alejar'], ['help', 'Ayuda'], ['activity', 'Actividad'], ['resources', 'Recursos'], ['map', 'Mapa'], ['plugins', 'Plugins'],
  ['commands', 'Comandos'], ['book', 'Contexto'], ['tasks', 'Tareas'], ['mission', 'Misión'], ['git', 'Git'], ['repo', 'Repositorio'],
  ['incorporaciones', 'Cola'], ['branches', 'Ramas'], ['services', 'Servicios'], ['docker', 'Docker'], ['workflows', 'Secuencias'], ['playwright', 'Navegador automático'],
  ['playground', 'Código'], ['command-center', 'Centro de mando'], ['phantom-cards', 'Cards'], ['phantom-skills', 'Skills'], ['video-log', 'Bitácora'], ['convencions-base', 'Convenciones base'],
  ['convencions-project', 'Convenciones del proyecto'],
];
const DOCK = ['select', 'hand', 'comment', 'terminal', 'chat', 'note', 'site', 'zone', 'fit', 'minimap', 'help'];
const NAV = [['terminal', 'Sesiones'], ['git', 'Git'], ['branches', 'Ramas'], ['incorporaciones', 'Cola'], ['phantom-cards', 'Cards'], ['phantom-skills', 'Skills'], ['convencions-base', 'Convenciones'], ['video-log', 'Bitácora']];

function Section({ id, title, lede, changes, children }) {
  return <section className="rf-sec" aria-labelledby={`rf-${id}`}>
    <header className="rf-sec-head">
      <h2 id={`rf-${id}`}>{title}</h2>
      <p>{lede}</p>
    </header>
    <div className="rf-pair">
      <div className="rf-col rf-today"><h3 className="rf-col-label">Hoy · producción</h3>{children(false)}</div>
      <div className="rf-col rf-next" data-refine=""><h3 className="rf-col-label">Propuesta</h3>{children(true)}</div>
    </div>
    {changes && <ul className="rf-changes">{changes.map(([what, how]) => <li key={what}><b>{what}</b><span>{how}</span></li>)}</ul>}
  </section>;
}

/* ---------- Iconos ---------- */

function IconSet({ icons }) {
  return <div className="rf-icons">
    <ul className="rf-icon-grid">{ICON_LABELS.map(([key, label]) => { const Icon = icons[key]; return <li key={key}><Icon size={20} variant="line" /><Icon size={20} variant="solid" /><span>{label}</span></li>; })}</ul>
    <div className="rf-icon-use">
      <div className="rf-dock" role="toolbar" aria-label="Herramientas del lienzo">{DOCK.map((key, i) => { const Icon = icons[key]; return <button key={key} type="button" aria-pressed={i === 0} aria-label={key}><Icon size={16} /></button>; })}</div>
      <ul className="rf-nav">{NAV.map(([key, label], i) => { const Icon = icons[key]; return <li key={key} data-s={i === 3 ? 'selected' : undefined}><Icon size={16} variant={i === 3 ? 'solid' : 'line'} /><span>{label}</span></li>; })}</ul>
    </div>
  </div>;
}

/* ---------- Hover y borde ---------- */

const ROW_STATES = [['rest', 'Reposo'], ['hover', 'Con el puntero'], ['press', 'Pulsada'], ['selected', 'Seleccionada']];
const EDGE_STATES = [['rest', 'Reposo'], ['hover', 'Con el puntero'], ['selected', 'Seleccionado']];

function States({ icons }) {
  const Icon = icons.terminal;
  return <div className="rf-states">
    <ul className="rf-rows">{ROW_STATES.map(([state, label]) => <li key={state} className="rf-row" data-s={state}><Icon size={16} variant={state === 'selected' ? 'solid' : 'line'} /><span>Migrar pagos a Stripe</span><small>{label}</small></li>)}</ul>
    <div className="rf-objs">{EDGE_STATES.map(([state, label]) => <div key={state} className="rf-obj" data-s={state}><span>{label}</span></div>)}</div>
  </div>;
}

/* ---------- Terminal ---------- */

const ANSI = {
  today: { bg: '#0f0f0f', fg: '#ededed', colors: ['#232040', '#ff86b7', '#7aeec4', '#f5cf8a', '#7da8ff', '#c39bff', '#6fe3f2', '#a9a6cf', '#5d5888', '#ffa3c8', '#9df4d4', '#f8dca8', '#a0c0ff', '#d6b8ff', '#98ecf6', '#e4e2f7'] },
  next: { bg: '#070707', fg: '#e4e4e4', colors: ['#1a1a1a', '#f27670', '#65ba83', '#f5c04a', '#7aa7f7', '#c08df0', '#5fc3d2', '#c9c9c9', '#7c7c7c', '#ff9d97', '#8fd6a8', '#ffd77e', '#a3c3ff', '#d7b3ff', '#8fdbe6', '#ffffff'] },
};
const ANSI_NAMES = ['negro', 'rojo', 'verde', 'amarillo', 'azul', 'magenta', 'cian', 'blanco'];

function AnsiSample({ palette }) {
  const c = i => ({ color: palette.colors[i] });
  return <figure className="rf-ansi" style={{ background: palette.bg, color: palette.fg }}>
    <pre>
      <span style={c(4)}>~/phantom-workspace</span> <span style={c(5)}>main</span> <span style={c(2)}>$</span> npm test{'\n'}
      <span style={c(2)}>pass</span> design-tokens <span style={c(8)}>48 pruebas · 1,2 s</span>{'\n'}
      <span style={c(2)}>pass</span> storybook-inventory <span style={c(8)}>12 pruebas · 0,8 s</span>{'\n'}
      <span style={c(1)}>fail</span> icon-scale <span style={c(8)}>1 de 3</span>{'\n'}
      <span style={c(3)}>aviso</span> 2 archivos sin story{'\n'}
      <span style={c(6)}>modificado</span> src/terminal.css{'\n'}
      <span style={c(8)}># Storybook en</span> <span style={c(12)}>http://127.0.0.1:6006</span>
    </pre>
    <figcaption>{palette.colors.map((color, i) => <i key={i} style={{ background: color }} title={`${ANSI_NAMES[i % 8]}${i > 7 ? ' vivo' : ''} ${color}`} />)}</figcaption>
  </figure>;
}

function TerminalSpecimen({ refined }) {
  const node = useMemo(() => ({ ...terminalNode, id: `terminal-refine-${refined ? 'next' : 'today'}`, title: 'Rediseño del header' }), [refined]);
  return <div className="rf-terminal">
    <article className="canvas-node" data-type="terminal" data-panel-state="working" style={{ position: 'relative', left: 0, top: 0, width: '100%', height: 300 }}>
      <header className="node-header">
        <span className="node-glyph" data-type="terminal" aria-hidden="true">{refined ? <NEXT_ICONS.terminal size={14} variant="line" /> : <TODAY_ICONS.terminal size={14} variant="line" />}</span>
        <div className="node-title"><button type="button" className="title-button">{node.title}</button></div>
        <span className="panel-state" data-tone="working"><span className="panel-state-mark" aria-hidden="true" /><span className="panel-state-word">Trabajando</span></span>
        <span className="panel-age">2 min</span>
        <button type="button" className="icon-button" aria-label="Vigilar sesión"><Bell size={14} aria-hidden="true" /></button>
        <button type="button" className="icon-button" aria-label="Enfocar panel"><Maximize2 size={14} /></button>
        <button type="button" className="icon-button" aria-label="Opciones del panel"><MoreHorizontal size={16} /></button>
        <button type="button" className="icon-button" aria-label="Cerrar terminal"><X size={14} /></button>
      </header>
      <div className="node-body"><TerminalCard {...demo} node={node} onOpen={noop} /></div>
    </article>
    <AnsiSample palette={refined ? ANSI.next : ANSI.today} />
  </div>;
}

/* ---------- Página ---------- */

export function RefinePage() {
  const scenario = useMemo(() => buildScenario({ sessions: 'tipico', limits: 'claude-codex', projects: 'seis' }), []);
  return <div className="rf">
    <header className="rf-head">
      <h1>Refinamiento · antes y después</h1>
      <p>Misma composición y misma paleta. Cambia lo que hoy casi no se ve: el borde de los objetos, la respuesta al puntero, la pantalla de la terminal, la Cola y el set de iconos.</p>
    </header>

    <Section id="iconos" title="Iconos" lede="Set redibujado en una sola rejilla: trazo de 1 px a 16 px, dos contenedores para todo el set y la variante sólida derivada de la misma silueta."
      changes={[
        ['Peso', 'Trazo de 1,5 en rejilla de 24 (hoy 1,75): a 16 px cae en 1 px exacto y deja de verse más grueso que el texto.'],
        ['Un glifo por función', 'Skills, Bitácora y las dos Convenciones compartían el libro de Contexto; Ramas usaba la carpeta de Recursos. Ahora cada una tiene el suyo.'],
        ['Menos cajas', 'Zona, Tareas, Plugins y Ajustar dejan el cuadro redondeado: hoy nueve iconos son la misma caja con algo dentro.'],
        ['Sólida exacta', 'La variante activa se recorta con máscara sobre la misma geometría; antes era un segundo dibujo y no siempre coincidía.'],
      ]}>
      {refined => <IconSet icons={refined ? NEXT_ICONS : TODAY_ICONS} />}
    </Section>

    <Section id="estados" title="Hover y borde" lede="Los dos se leían como ausentes: el velo de 4 % no se distingue en un monitor normal y el aro de 8 % no separa el objeto del lienzo."
      changes={[
        ['Hover', 'Velo de 8 % (hoy 4 %); el título y la marca suben a tinta. Entra en 70 ms y sale en 200 ms.'],
        ['Pulsado y seleccionado', 'Pulsado 5 % claro en lugar de negro al 25 %; seleccionado 12 % con la barra de acento.'],
        ['Borde', 'Un solo aro, 20 % en el canto superior que cae a 10 % en 32 px; con el puntero sube a 34 % → 26 %. Los separadores interiores siguen en 8 %.'],
      ]}>
      {refined => <States icons={refined ? NEXT_ICONS : TODAY_ICONS} />}
    </Section>

    <Section id="sidebar" title="Sidebar" lede="El rail real con los mismos datos. Pasa el puntero por las filas de ambas columnas."
      changes={[
        ['Filas', 'Hover visible y con tinta; la seleccionada gana contraste.'],
        ['Ritmo', '16 px entre grupos (hoy 24): entra una sesión más a la vista. La cuenta de cada grupo va en mono.'],
        ['Bordes', 'El rail toma el aro iluminado; el segmentado Estado | Proyecto y el pie ganan su hairline.'],
      ]}>
      {refined => <div className="rf-rail"><RailToday scenario={scenario} className="v3sp-frame--fixed" /></div>}
    </Section>

    <Section id="terminal" title="Terminal" lede="La pantalla era un gris a 5 niveles de la tarjeta y la paleta ANSI era lavanda sobre una interfaz neutra."
      changes={[
        ['Pantalla', '#070707, más oscura que el lienzo, con una línea de sombra bajo la cabecera (hoy #0f0f0f).'],
        ['Texto', 'Línea actual #e4e4e4, anteriores #8c8c8c; el cursor en lima mientras trabaja.'],
        ['Paleta ANSI', 'Negro y blanco neutros (hoy #232040 y #a9a6cf, violáceos); rojo, verde y amarillo son los de estado de la app.'],
      ]}>
      {refined => <TerminalSpecimen refined={refined} />}
    </Section>

    <Section id="cola" title="Cola de integración" lede="Era la pantalla más lejos del sistema: losas grises, píldoras de estado y un aviso entero en ámbar."
      changes={[
        ['Resumen', 'Cifras en mono sobre el panel, sin losa.'],
        ['Filas', 'Un grupo con aro y filas separadas por hairline (hoy losas a 2 px).'],
        ['Estado', 'Punto con tono y palabra en tinta: sin píldora y sin frases en color.'],
        ['Acciones', 'Una principal por fila; las demás bajan a relleno. Interruptor de 32 × 18, el de Configuración.'],
      ]}>
      {() => <div className="rf-panel"><Incorporaciones {...demo} /></div>}
    </Section>
  </div>;
}

import React, { useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Bell, FileDiff, Folder, GitBranch, Maximize2, Mic, MoreHorizontal as Ellipsis, RotateCcw, Square, SquareTerminal, X } from 'lucide-react';
import '../../design-system/v3/tokens.css';
import '../../design-system/v3/primitives.css';
import '../../design-system/v3/states.css';
import '../../design-system/v3/sidebar-page.css';
import '../../design-system/v3/terminal.css';
import CanvasNode from '../components/canvas/CanvasNode';
import { ProviderGlyph } from '../components/Glyphs';
import { demo } from './decorators';
import { noop } from './fixtures';

/* ---------- Escenarios: los mismos datos para las dos columnas ---------- */

// Entrada usa un panel reducido para que quepan dos columnas a 100 %; Zoom usa el tamaño con el que nace una terminal.
const SMALL = { width: 540, height: 360 }, BORN = { width: 960, height: 720 };
const PROJECT = 'taller-fantasma';
const FILES = [{ path: 'src/terminal.css', status: 'modified', added: 14, removed: 6 }, { path: 'src/components/TerminalCard.jsx', status: 'modified', added: 9, removed: 3 }];
const CWD = '/synthetic/taller-fantasma';
const WORKTREE = { branch: 'phantom/terminal-db28abfa', path: `${CWD}/.worktrees/db28abfa` };
const CLAUDE = { command: 'claude', agent: 'Claude Code', shell: false };
const ZSH = { command: 'zsh', agent: null, shell: true };

// state/word/reason/time: lo que dibuja «Después». node/tail/activity: lo que recibe producción.
const SCENARIOS = [
  { id: 'creando', label: 'Creando', note: 'Acabas de pulsar Terminal: el panel existe, el proceso aún no.',
    data: { launchState: 'creating', cwd: CWD }, tail: null, activity: null,
    state: 'idle', word: 'Preparando', reason: 'copia del proyecto para esta sesión', time: '', lines: null, provider: null },
  { id: 'nueva', label: 'Recién abierta', note: 'El shell ya responde y nadie ha escrito todavía.',
    data: { sessionId: 'v3t-nueva', cwd: WORKTREE.path, worktree: WORKTREE },
    tail: { status: 'running', screen: 'normal', lines: ['taller-fantasma on  phantom/terminal-db28abfa', '❯'], foreground: ZSH, screenState: null },
    activity: { status: 'running' },
    state: 'idle', word: 'En reposo', reason: 'zsh', time: '', lines: ['taller-fantasma on  phantom/terminal-db28abfa', '❯'], provider: null },
  { id: 'trabajando', label: 'Trabajando', note: 'Un agente detectado en primer plano está ejecutando.',
    data: { sessionId: 'v3t-trabajando', cwd: WORKTREE.path, worktree: WORKTREE, agent: { status: 'working', step: 'Editando src/terminal.css' } },
    tail: { status: 'running', screen: 'normal', lines: ['● Leyendo src/components/TerminalCard.jsx', '● Editando src/terminal.css', '  ⎿ 14 líneas cambiadas', '✻ Trabajando… (esc to interrupt)'], foreground: CLAUDE, screenState: 'working' },
    activity: { status: 'running', screenState: 'working' },
    state: 'working', word: 'Trabajando', reason: 'Editando src/terminal.css', time: '12 s', lines: ['● Leyendo src/components/TerminalCard.jsx', '● Editando src/terminal.css', '  ⎿ 14 líneas cambiadas', '✻ Trabajando… (esc to interrupt)'], provider: 'claude', files: FILES },
  { id: 'atencion', label: 'Te necesita', note: 'El agente pregunta en pantalla y espera tu respuesta.',
    data: { sessionId: 'v3t-atencion', cwd: WORKTREE.path, worktree: WORKTREE, agent: { status: 'working', step: 'Borrar test/terminal-old.mjs' } },
    tail: { status: 'running', screen: 'normal', lines: ['Bash(rm test/terminal-old.mjs)', 'Do you want to proceed?', '❯ 1. Yes', '  2. No, and tell Claude what to do differently'], foreground: CLAUDE, screenState: 'awaiting_approval' },
    activity: { status: 'running', screenState: 'awaiting_approval' },
    state: 'attention', word: 'Te necesita', reason: 'pide permiso: rm test/terminal-old.mjs', time: '3 min', lines: ['Bash(rm test/terminal-old.mjs)', 'Do you want to proceed?', '❯ 1. Yes', '  2. No, and tell Claude what to do differently'], provider: 'claude', files: FILES },
  { id: 'finalizada', label: 'Finalizada', note: 'El proceso terminó; queda el historial.',
    data: { sessionId: 'v3t-finalizada', cwd: WORKTREE.path, worktree: WORKTREE },
    tail: { status: 'exited', screen: 'normal', lines: ['❯ npm test', 'ℹ pass 41', 'ℹ fail 0', '❯ exit'], foreground: null, screenState: null },
    activity: { status: 'exited', exitCode: 0 },
    state: 'offline', word: 'Finalizada', reason: 'el historial se conserva', time: '', lines: ['❯ npm test', 'ℹ pass 41', 'ℹ fail 0', '❯ exit'], provider: null, ended: true, files: FILES },
];
const byId = id => SCENARIOS.find(s => s.id === id) || SCENARIOS[0];

const ZOOMS = [
  { z: .6, label: '60 %', range: '45 – 70 %', name: 'Medio' },
  { z: .35, label: '35 %', range: '25 – 45 %', name: 'Vista general' },
  { z: .18, label: '18 %', range: '< 25 %', name: 'Muy lejos' },
];
const tierOf = z => z >= .7 ? 'full' : z >= .45 ? 'mid' : z >= .25 ? 'far' : 'dot';

/* ---------- Hoy: el panel real del lienzo ---------- */

const HANDLERS = { titleButton: noop, press: noop, click: noop, menu: noop, begin: noop, focus: noop, renameInput: noop, renameChange: noop, renameCommit: noop, renameCancel: noop, renameStart: noop, watchAudio: noop, closeTerminal: noop, chatPulse: noop, toggleComment: noop, openComment: noop };

function nodeOf(scenario, size) {
  return { id: `v3t-node-${scenario.id}`, type: 'terminal', title: 'Refinar tarjeta de terminal', x: 0, y: 0, ...size, groupId: null, data: scenario.data };
}

// Mismo montaje que Canvas.jsx: mundo escalado, clases de nivel y las dos escalas de etiqueta.
function Today({ scenario, zoom = 1, open = false, size = SMALL }) {
  const W = size.width, H = size.height;
  const node = useMemo(() => nodeOf(scenario, size), [scenario, size]);
  const host = demo.api;
  const api = useMemo(() => (method, payload) => method === 'terminal.tail' ? Promise.resolve(scenario.tail) : method === 'repo.changes' ? Promise.resolve({ files: scenario.files || [], base: 'main' }) : host(method, payload), [scenario, host]);
  const workspace = useMemo(() => ({ ...demo.workspace, name: PROJECT }), [host]);
  const tier = open ? 0 : zoom > 1 ? -1 : zoom < .25 ? 2 : zoom < .45 ? 1 : 0;
  const panel = <CanvasNode node={node} workspace={workspace} api={api} handlers={HANDLERS} activity={scenario.activity} focusSize={open ? { width: W + 24, height: H + 88 } : null} anyFocused={open}
    selected={false} small={tier > 0} compact={tier > 1} magnified={tier < 0} refresh={demo.refresh} flush={demo.flush} notify={noop} onOpenPanel={noop} onChange={noop} onRelaunch={noop}
    connected active={open} keyboardMode={open ? 'interaction' : 'navigation'} inputBlocked={false} obscured={false} />;
  if (open) return <div className="v3tp-view v3tp-before" style={{ width: W + 24, height: H + 88 }}>{panel}</div>;
  const world = { transform: `scale(${zoom})`, width: W, height: H, '--map-label-scale': String(Math.min(2.4, Math.max(1, 1 / zoom))), '--overview-scale': String(1 / zoom) };
  return <div className="v3tp-view v3tp-before" style={{ width: W * zoom, height: H * zoom }}>
    <div className="canvas-world" data-lod={tier === 0 && zoom < .7 ? 'mid' : undefined} style={world}>{panel}</div>
  </div>;
}

/* ---------- Después: la tarjeta v3 ---------- */

function Icon({ label, children }) {
  return <button type="button" className="ds-btn ds-btn--ghost ds-btn--icon ds-btn--sm" aria-label={label} title={label}>{children}</button>;
}

export function TerminalV3({ scenario: s, tier = 'full', k = 1, open = false, selected = false, size = SMALL }) {
  const creating = s.id === 'creando';
  return <article className={`ds-term${selected ? ' is-selected' : ''}${open ? ' is-open' : ''}`} data-tier={tier} data-state={s.state} style={{ '--k': k, ...size }} aria-label={`Terminal: Refinar tarjeta de terminal · ${s.word}`}>
    <header className="ds-term-head">
      <span className="ds-term-glyph" aria-hidden="true">{s.provider ? <ProviderGlyph provider={s.provider} /> : <SquareTerminal />}</span>
      <span className="ds-term-title">Refinar tarjeta de terminal</span>
      <span className="ds-term-state"><span className="ds-dot ds-state-dot" data-state={s.state} aria-hidden="true" /><span>{s.word}</span></span>
      {s.reason && <span className="ds-term-reason">{s.reason}</span>}
      {s.time && <span className="ds-term-time">{s.time}</span>}
      <span className="ds-term-actions">
        <Icon label="Avisarme de esta sesión"><Bell size={16} /></Icon>
        <Icon label={open ? 'Volver al mapa' : 'Abrir terminal'}><Maximize2 size={16} /></Icon>
        <Icon label="Más acciones"><Ellipsis size={16} /></Icon>
        <Icon label="Cerrar terminal"><X size={16} /></Icon>
      </span>
    </header>
    {open && <div className="ds-term-bar">
      <span className="ds-term-where"><GitBranch size={14} aria-hidden="true" /><span>{PROJECT} · copia propia</span></span>
      <span className="ds-term-size">96 × 24</span>
      <Icon label="Dictar en esta terminal"><Mic size={16} /></Icon>
      <Icon label="Tamaño del texto: 16"><span className="ds-term-size">16</span></Icon>
      <Icon label="Terminar proceso"><Square size={14} /></Icon>
    </div>}
    <p className="ds-term-far">{s.reason}</p>
    <div className="ds-term-well">
      <p className="ds-term-brief">{s.reason}</p>
      {creating ? <><div className="ds-term-skel" aria-hidden="true"><i style={{ width: '46%' }} /><i style={{ width: '72%' }} /><i style={{ width: '31%' }} /></div><p className="ds-term-note" role="status">Preparando una copia del proyecto para esta sesión…</p></>
        : <pre>{s.lines.map((line, index, all) => index === all.length - 1 ? <b key={index}>{line}{open && <> <i className="ds-term-caret" aria-hidden="true" /></>}</b> : <React.Fragment key={index}>{line}{'\n'}</React.Fragment>)}</pre>}
    </div>
    {!open && <footer className="ds-term-foot">
      <span className="ds-term-where">{s.data.worktree ? <GitBranch size={14} aria-hidden="true" /> : <Folder size={14} aria-hidden="true" />}<span>{PROJECT}{s.data.worktree ? ' · copia propia' : ''}</span></span>
      {s.files && <button type="button" className="ds-btn ds-btn--ghost ds-btn--sm ds-term-files"><FileDiff size={14} aria-hidden="true" />{s.files.length} archivos<span className="ds-term-size">+23 −9</span></button>}
      {s.ended ? <button type="button" className="ds-btn ds-btn--secondary ds-btn--sm"><RotateCcw size={14} aria-hidden="true" />Nueva sesión</button>
        : !creating && <><span className="ds-term-kbd">Intro</span><button type="button" className="ds-btn ds-btn--secondary ds-btn--sm">Abrir<ArrowUpRight size={14} aria-hidden="true" /></button></>}
    </footer>}
  </article>;
}

function After({ dir, scenario, zoom = 1, open = false, size = SMALL }) {
  const W = size.width, H = size.height;
  const tier = open ? 'full' : tierOf(zoom), k = tier === 'full' ? 1 : 1 / zoom;
  return <div data-v3={dir} className="v3tp-view" style={{ width: W * zoom, height: H * zoom }}>
    <div className="v3tp-world" style={{ transform: `scale(${zoom})`, width: W, height: H }}><TerminalV3 scenario={scenario} tier={tier} k={k} open={open} size={size} /></div>
  </div>;
}

/* ---------- Controles de la página ---------- */

function Seg({ label, value, options, onChange }) {
  const refs = useRef([]);
  const move = (event, index) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = (index + step + options.length) % options.length;
    onChange(options[next][0]); refs.current[next]?.focus();
  };
  return <div className="v3sp-ctl"><span className="v3sp-ctl-label">{label}</span>
    <div className="ds-seg" role="radiogroup" aria-label={label}>{options.map(([id, text], index) => <button key={id} ref={el => { refs.current[index] = el; }} type="button" role="radio" aria-checked={value === id} tabIndex={value === id ? 0 : -1} onClick={() => onChange(id)} onKeyDown={event => move(event, index)}>{text}</button>)}</div>
  </div>;
}

function Read({ dir, title, items }) {
  return <div data-v3={dir} className="v3tp-read"><h2>{title}</h2><ul>{items.map(([lead, rest]) => <li key={lead}><b>{lead}</b> {rest}</li>)}</ul></div>;
}

/* ---------- Página 1 · Entrada y píldoras ---------- */

const OBSERVED = [
  ['Tres filas de cromo antes de la salida.', 'Cabecera (48 px), fila con el selector Chat · Terminal y el proveedor, y la línea del recorrido; debajo, un pie de 44 px.'],
  ['El estado se dice hasta tres veces.', 'Palabra en la cabecera, el paso otra vez a la derecha y «En ejecución» en el pie, que habla del proceso y no del agente.'],
  ['Chat · Terminal ocupa sitio siempre.', 'Es una elección que se hace una vez y se queda fija en cada tarjeta.'],
  ['Mientras se crea, la tarjeta se contradice.', 'La cabecera dice «En reposo», el pie «Preparando la sesión…» y Abrir ya está ofrecido como acción principal. La instalación de dependencias solo se ve con la terminal abierta.'],
  ['Para escribir hace falta un segundo gesto.', 'La terminal entra como tarjeta; el motor xterm se monta al pulsar Abrir o con doble clic.'],
  ['Al abrir, tres barras más.', 'Selector y carpeta, «Identidad y card» y el recorrido: unos 110 px antes de la primera línea.'],
  ['Cuatro iconos fijos en cada cabecera.', 'Campana, enfocar, opciones y cerrar siempre visibles, también en las tarjetas que no miras.'],
];
const CHANGES = [
  ['Una cabecera de 40 px que lo dice todo.', 'Quién responde, nombre, estado (punto y palabra), motivo y tiempo, en ese orden.'],
  ['El estado vive en un solo sitio.', 'Con el vocabulario v3; el color solo en el punto y «Te necesita» es el único que tiñe el aro.'],
  ['Chat · Terminal sale de la tarjeta.', 'Se elige al crear la sesión y después queda en «Más acciones».'],
  ['La salida sube pegada a la cabecera.', 'Sin fila de identidad ni línea de recorrido: el motivo ya está arriba.'],
  ['Crear muestra un esqueleto y qué se prepara.', 'El mismo sitio dirá «Instalando dependencias…» sin tener que abrir.'],
  ['Las acciones aparecen al pasar el ratón, con foco o al seleccionar.', 'En reposo la cabecera queda limpia.'],
  ['Abrir es Intro sobre la tarjeta seleccionada.', 'El botón sigue en el pie, secundario, con la tecla al lado.'],
  ['Abierta: una sola barra.', 'Dónde trabaja, tamaño en columnas × filas, dictar, texto y detener.'],
];
const SCENARIO_OPTIONS = [...SCENARIOS.map(s => [s.id, s.label]), ['abierta', 'Abierta']];

export function EntradaPage({ dir = 'a' }) {
  const [pick, setPick] = useState('trabajando');
  const open = pick === 'abierta';
  const scenario = byId(open ? 'trabajando' : pick);
  return <div className="v3sp">
    <div data-v3={dir} className="v3sp-bar">
      <h1 className="v3sp-title">Terminal · entrada y píldoras</h1>
      <Seg label="Momento" value={pick} options={SCENARIO_OPTIONS} onChange={setPick} />
    </div>
    <p data-v3={dir} className="v3sp-notes v3sp-notes--row"><span><b>{open ? 'Abierta' : scenario.label}</b> · {open ? 'Doble clic o Abrir: la tarjeta pasa a ocupar el lienzo y monta el motor.' : scenario.note}</span><span>Datos sintéticos; la columna «Hoy» es el panel real de producción a 100 %.</span></p>
    <div className="v3tp-cols">
      <section className="v3tp-col" aria-label="Hoy · producción">
        <div data-v3={dir} className="v3sp-col-head"><span>Hoy · producción</span><small>CanvasNode con {open ? 'TerminalPanel' : 'TerminalCard'} · panel de {SMALL.width} px</small></div>
        <div className="v3tp-stage"><Today key={`${pick}`} scenario={scenario} open={open} /></div>
        <Read dir={dir} title="Qué se observa" items={OBSERVED} />
      </section>
      <section className="v3tp-col" aria-label="Después · v3">
        <div data-v3={dir} className="v3sp-col-head"><span>Después · v3</span><small>Propuesta: maqueta, sin motor ni datos reales</small></div>
        <div className="v3tp-stage"><After dir={dir} scenario={scenario} open={open} /></div>
        <Read dir={dir} title="Qué cambia" items={CHANGES} />
      </section>
    </div>
  </div>;
}

/* ---------- Página 2 · Zoom y lienzo ---------- */

const TODAY_ZOOM = {
  0.6: 'Desaparecen iconos, selector, recorrido y pie. La salida y el proveedor siguen ahí, a unos 7 px: no se leen.',
  0.35: 'Cambia a ficha, sin botones ni salida. La palabra de estado de la cabecera queda en unos 4 px, «En ejecución» habla del proceso y el paso sale cortado por arriba.',
  0.18: 'El nombre cae a unos 5 px y el estado de la cabecera ya no se distingue. Lo legible es el proveedor y «En ejecución».',
};
const AFTER_ZOOM = {
  0.6: 'Sin pie ni acciones. El motivo pasa a ser el titular y la salida conserva tamaño de lectura: se ven menos líneas, pero se leen.',
  0.35: 'Ficha: nombre, estado y motivo. Sin salida: a esta distancia no informa.',
  0.18: 'Punto y nombre. La palabra solo aparece si te necesita.',
};
const GESTURES = [
  ['Arrastrar', 'Solo la cabecera mueve el panel. Arrastrar sobre la salida selecciona texto.', <>Cualquier punto de la tarjeta la mueve. El texto se selecciona con la terminal <b>abierta</b>.</>],
  ['Rueda', 'Sobre la tarjeta mueve el mapa. Abierta, la rueda es de xterm.', 'Igual. La tarjeta nunca hace scroll propio en el mapa.'],
  ['Doble clic', 'Abre desde la cabecera o el cuerpo.', <>Igual, y además <b>Intro</b> con la tarjeta seleccionada.</>],
  ['Botones', 'Visibles hasta 70 %; por debajo quedan doble clic y menú contextual.', 'Al pasar el ratón hasta 70 %; por debajo, lo mismo que hoy.'],
  ['Crear', 'El panel aparece, el proceso arranca y solo entonces la cámara viaja a él.', <>La cámara viaja <b>al aparecer</b> el panel; el esqueleto cubre la espera.</>],
  ['Abrir', 'Monta xterm, pide la captura y cambia el tamaño del proceso de 80 × 24 al del panel.', 'Sin cambios aquí: es el siguiente caso (historial y tamaño al abrir).'],
];

export function ZoomPage({ dir = 'a' }) {
  const [pick, setPick] = useState('trabajando');
  const scenario = byId(pick);
  return <div className="v3sp">
    <div data-v3={dir} className="v3sp-bar">
      <h1 className="v3sp-title">Terminal · zoom y lienzo</h1>
      <Seg label="Momento" value={pick} options={SCENARIOS.map(s => [s.id, s.label])} onChange={setPick} />
    </div>
    <p data-v3={dir} className="v3sp-notes v3sp-notes--row"><span><b>Regla propuesta</b> · un texto se lee a su tamaño o no se dibuja; el estado nunca desaparece.</span><span>Cada fila es el mismo panel de {BORN.width} × {BORN.height}, el tamaño con el que nace una terminal. A 70 % o más se ve como en «Entrada».</span></p>
    <div className="v3tp-rows">
      {ZOOMS.map(level => <div key={level.z} className="v3tp-row">
        <div data-v3={dir} className="v3tp-row-head"><span>{level.label}</span><small>{level.name}</small><code>{level.range}</code></div>
        <div className="v3tp-cell"><span data-v3={dir} className="v3tp-tag">Hoy · producción</span><Today key={`${pick}:${level.z}`} scenario={scenario} zoom={level.z} size={BORN} /><p data-v3={dir}>{TODAY_ZOOM[level.z]}</p></div>
        <div data-v3={dir} className="v3tp-cell"><span className="v3tp-tag">Después · v3</span><After dir={dir} scenario={scenario} zoom={level.z} size={BORN} /><p>{AFTER_ZOOM[level.z]}</p></div>
      </div>)}
    </div>
    <div data-v3={dir} className="v3tp-read">
      <h2>Gestos sobre el lienzo</h2>
      <table className="v3tp-table"><thead><tr><th scope="col">Gesto</th><th scope="col">Hoy</th><th scope="col">Después</th></tr></thead>
        <tbody>{GESTURES.map(([gesture, today, after]) => <tr key={gesture}><td>{gesture}</td><td>{today}</td><td>{after}</td></tr>)}</tbody></table>
    </div>
  </div>;
}

import React, { useMemo, useRef, useState } from 'react';
import { ArrowUp, ArrowUpRight, Bell, FileDiff, Folder, GitBranch, Maximize2, MessageSquare, Mic, MoreHorizontal as Ellipsis, RotateCcw, Square, SquareTerminal, X } from 'lucide-react';
import '../../design-system/v3/tokens.css';
import '../../design-system/v3/primitives.css';
import '../../design-system/v3/states.css';
import '../../design-system/v3/sidebar-page.css';
import '../../design-system/v3/session.css';
import CanvasNode from '../components/canvas/CanvasNode';
import { ProviderGlyph } from '../components/Glyphs';
import { demo } from './decorators';
import { noop } from './fixtures';

/* Una sesión es un solo panel con dos interfaces: Chat (data.chat.provider) o
   Terminal. Las dos columnas reciben los mismos datos; «Hoy» monta el
   CanvasNode de producción y «Después» la tarjeta v3. */

// Entrada usa un panel reducido para que quepan dos columnas a 100 %; Zoom usa el tamaño con el que nace una sesión.
const SMALL = { width: 540, height: 360 }, BORN = { width: 960, height: 720 }, TILE = { width: 400, height: 280 };
const PROJECT = 'taller-fantasma';
const CWD = '/synthetic/taller-fantasma';
const FILES = [{ path: 'src/terminal.css', status: 'modified', added: 14, removed: 6 }, { path: 'src/components/TerminalCard.jsx', status: 'modified', added: 9, removed: 3 }];
const CLAUDE = { command: 'claude', agent: 'Claude Code', shell: false };
const ZSH = { command: 'zsh', agent: null, shell: true };
const recent = new Date(Date.now() - 3 * 60000).toISOString();
const say = (id, role, text, extra = []) => ({ id, role, createdAt: recent, ...(role === 'assistant' ? { status: 'done' } : {}), parts: [{ type: 'text', text }, ...extra] });
const running = (lines, screenState = null, foreground = CLAUDE) => ({ status: 'running', screen: 'normal', lines, foreground, screenState });

// state/word/reason/time/need: lo que dibuja «Después». agent/tail/activity/chat: lo que recibe producción.
const SESSIONS = [
  { id: 'creando', label: 'Creando', title: 'Sesión nueva', note: 'Acabas de pulsar: el panel existe, el proceso aún no.',
    state: 'idle', word: 'Preparando', reason: 'copia del proyecto para esta sesión', time: '' },
  { id: 'nueva', label: 'Recién abierta', title: 'Sesión nueva', note: 'La sesión ya responde y nadie ha escrito todavía.',
    state: 'idle', word: 'En reposo', reason: '', time: '', lines: [`${PROJECT} on  phantom/terminal-db28abfa`, '❯'],
    tail: running([`${PROJECT} on  phantom/terminal-db28abfa`, '❯'], null, ZSH), activity: { status: 'running' } },
  { id: 'trabajando', label: 'Trabajando', title: 'Refinar tarjeta de sesión', note: 'El agente está ejecutando ahora.', provider: 'claude', files: FILES,
    state: 'working', word: 'Trabajando', reason: 'Editando src/terminal.css', time: '12 s',
    lines: ['● Leyendo src/components/TerminalCard.jsx', '● Editando src/terminal.css', '  ⎿ 14 líneas cambiadas', '✻ Trabajando… (esc to interrupt)'],
    ask: 'Deja la cabecera en una sola fila', answer: 'Estoy unificando cabecera y fila de identidad en src/terminal.css.',
    agent: { status: 'working', step: 'Editando src/terminal.css' }, activity: { status: 'running', screenState: 'working' }, chatRunning: true },
  { id: 'atencion', label: 'Te necesita', title: 'Limpiar pruebas antiguas', note: 'Espera una decisión tuya para seguir.', provider: 'claude', files: FILES,
    state: 'attention', word: 'Te necesita', reason: 'pide permiso para borrar un archivo', time: '3 min',
    lines: ['Bash(rm test/terminal-old.mjs)', 'Do you want to proceed?', '❯ 1. Yes', '  2. No, and tell Claude what to do differently'],
    ask: 'Quita las pruebas que ya no se usan', answer: 'test/terminal-old.mjs no lo importa nadie. Necesito permiso para borrarlo.',
    need: { title: '¿Permitir borrar test/terminal-old.mjs?', code: 'rm test/terminal-old.mjs', actions: ['Permitir', 'Denegar'] },
    agent: { status: 'working', step: 'Borrar test/terminal-old.mjs' }, activity: { status: 'running', screenState: 'awaiting_approval' }, screenState: 'awaiting_approval',
    permission: { id: 'v3s-permission', type: 'permission', status: 'pending', tool: 'bash', detail: 'rm test/terminal-old.mjs', reason: 'Borrar una prueba que nadie importa' } },
  { id: 'bloqueada', label: 'Bloqueada', title: 'Migrar tipografía a Geist', note: 'No puede seguir sin ayuda.', provider: 'claude', files: FILES,
    state: 'blocked', word: 'Bloqueada', reason: 'falló la verificación: 2 pruebas en rojo', time: '6 min',
    lines: ['❯ npm test', 'ℹ pass 39', 'ℹ fail 2', '✖ radii come from the three shapes'],
    ask: 'Pasa los títulos a Geist', answer: 'Cambié la familia, pero la verificación falla: dos reglas de radios no pasan.',
    need: { title: 'npm test terminó con 2 fallos', code: '✖ radii come from the three shapes', actions: ['Ver registro', 'Reintentar'] },
    agent: { status: 'failed', step: 'Falló npm test' }, activity: { status: 'running' } },
  { id: 'lista', label: 'Lista', title: 'Arreglar tamaño al abrir', note: 'Terminó y espera tu revisión.', provider: 'claude', files: FILES,
    state: 'done', word: 'Lista', reason: '2 archivos · 41 pruebas en verde', time: '4 min',
    lines: ['❯ npm test', 'ℹ pass 41', 'ℹ fail 0', '✔ Hecho: el panel ya no cambia el tamaño al abrir'],
    ask: 'Que abrir no redimensione el proceso', answer: 'Hecho: el panel ya no cambia el tamaño al abrir. 41 pruebas en verde.',
    need: { title: 'Terminó: 2 archivos, +23 −9', detail: '41 pruebas en verde. Falta tu revisión.', actions: ['Revisar cambios', 'Incorporar'] },
    agent: { status: 'done', step: 'Terminó' }, activity: { status: 'running' } },
  { id: 'reposo', label: 'En reposo', title: 'Explorar grafo de ramas', note: 'Abierta, sin actividad.', provider: 'claude',
    state: 'idle', word: 'En reposo', reason: 'sin actividad desde las 11:02', time: '2 h',
    lines: ['● Leí host/branches.mjs y src/hooks/branches-model.mjs', '❯'],
    ask: '¿Cómo se calcula el grafo?', answer: 'Sale de host/branches.mjs: una pasada por git log y otra por los worktrees.',
    activity: { status: 'running' } },
  { id: 'finalizada', label: 'Finalizada', title: 'Servidor de pruebas', note: 'El proceso terminó; queda el historial.', ended: true,
    state: 'offline', word: 'Finalizada', reason: 'el historial se conserva', time: '',
    lines: ['❯ npm run dev', 'VITE ready in 412 ms', '^C', '❯ exit'], activity: { status: 'exited', exitCode: 0 },
    ask: 'Levanta el servidor', answer: 'El servidor se detuvo. Abre una sesión nueva para volver a lanzarlo.' },
];
for (const s of SESSIONS) if (s.lines && !s.tail) s.tail = s.ended ? { status: 'exited', screen: 'normal', lines: s.lines, foreground: null, screenState: null } : running(s.lines, s.screenState ?? (s.state === 'working' ? 'working' : null), s.provider ? CLAUDE : ZSH);
const byId = id => SESSIONS.find(s => s.id === id) || SESSIONS[0];
const tierOf = z => z >= .7 ? 'full' : z >= .45 ? 'mid' : z >= .25 ? 'far' : 'dot';
const worktreeOf = s => ({ branch: `phantom/terminal-${s.id}`, path: `${CWD}/.worktrees/${s.id}` });

/* ---------- Hoy: los paneles reales del lienzo ---------- */

const HANDLERS = { titleButton: noop, press: noop, click: noop, menu: noop, begin: noop, focus: noop, renameInput: noop, renameChange: noop, renameCommit: noop, renameCancel: noop, renameStart: noop, watchAudio: noop, closeTerminal: noop, toggleComment: noop, openComment: noop };
const nodeId = (s, iface) => `v3s-node-${s.id}-${iface}`;
const ofNode = id => SESSIONS.find(s => String(id).startsWith(`v3s-node-${s.id}-`));

function nodeOf({ s, iface, x = 0, y = 0, size }) {
  const creating = s.id === 'creando';
  return { id: nodeId(s, iface), type: 'terminal', title: s.title, x, y, ...size, groupId: null, data: {
    ...(creating ? { launchState: 'creating', cwd: CWD } : { sessionId: `v3s-${s.id}`, cwd: worktreeOf(s).path, worktree: worktreeOf(s) }),
    ...(s.agent ? { agent: s.agent } : {}), ...(iface === 'chat' ? { chat: { provider: 'claude', permissionMode: 'ask' } } : {}) } };
}
const chatOf = s => ({ messages: s?.ask ? [say(`${s.id}-u`, 'user', s.ask), say(`${s.id}-a`, 'assistant', s.answer, s.permission ? [s.permission] : [])] : [], running: !!s?.chatRunning, queue: [], meta: { model: 'Modelo sintético', inputTokens: 1200, outputTokens: 240 } });

// Mismo montaje que Canvas.jsx: mundo escalado, clases de nivel, las dos escalas de etiqueta y el pulso que cada chat reporta.
function Today({ items, zoom = 1, open = false, width, height }) {
  const host = demo.api;
  const api = useMemo(() => (method, p) => method === 'terminal.tail' ? Promise.resolve(SESSIONS.find(s => `v3s-${s.id}` === p.sessionId)?.tail)
    : method === 'chat.get' ? Promise.resolve(chatOf(ofNode(p.nodeId)))
    : method === 'repo.changes' ? Promise.resolve({ files: SESSIONS.find(s => JSON.stringify(p.tree ?? '').includes(`/${s.id}`))?.files || [], base: 'main' })
    : host(method, p), [host]);
  const workspace = useMemo(() => ({ ...demo.workspace, name: PROJECT }), [host]);
  const [pulses, setPulses] = useState({});
  const handlers = useMemo(() => ({ ...HANDLERS, chatPulse: (id, pulse, state, summary) => setPulses(prev => {
    const next = { pulse, state, summary };
    return JSON.stringify(prev[id]) === JSON.stringify(next) ? prev : { ...prev, [id]: next };
  }) }), []);
  const nodes = useMemo(() => items.map(nodeOf), [items]);
  const tier = open ? 0 : zoom > 1 ? -1 : zoom < .25 ? 2 : zoom < .45 ? 1 : 0;
  const panels = nodes.map((node, index) => <CanvasNode key={node.id} node={node} workspace={workspace} api={api} handlers={handlers} activity={items[index].s.activity} chatPulse={pulses[node.id]}
    focusSize={open ? { width: width + 24, height: height + 88 } : null} anyFocused={open} selected={false} small={tier > 0} compact={tier > 1} magnified={tier < 0}
    refresh={demo.refresh} flush={demo.flush} notify={noop} onOpenPanel={noop} onChange={noop} onRelaunch={noop} connected active={open} keyboardMode={open ? 'interaction' : 'navigation'} inputBlocked={false} obscured={false} />);
  if (open) return <div className="v3ss-view v3ss-before" style={{ width: width + 24, height: height + 88 }}>{panels}</div>;
  const world = { transform: `scale(${zoom})`, width, height, '--map-label-scale': String(Math.min(2.4, Math.max(1, 1 / zoom))), '--overview-scale': String(1 / zoom) };
  return <div className="v3ss-view v3ss-before" style={{ width: width * zoom, height: height * zoom }}>
    <div className="canvas-world" data-lod={tier === 0 && zoom < .7 ? 'mid' : undefined} style={world}>{panels}</div>
  </div>;
}

/* ---------- Después: la tarjeta de sesión v3 ---------- */

function Icon({ label, children }) {
  return <button type="button" className="ds-btn ds-btn--ghost ds-btn--icon ds-btn--sm" aria-label={label} title={label}>{children}</button>;
}

// variant: 'a' solo señal · 'b' contenido por estado · 'c' además presencia (lo quieto se pliega y se apaga).
export function SessionV3({ s, iface = 'terminal', tier = 'full', k = 1, x = 0, y = 0, size = SMALL, open = false, variant = 'b' }) {
  const creating = s.id === 'creando', near = tier === 'full' || tier === 'mid';
  const quiet = variant === 'c' && ['idle', 'offline'].includes(s.state) && !creating && s.id !== 'nueva';
  const folded = quiet && near && !open;
  const need = variant !== 'a' && s.need && !open ? s.need : null;
  const loud = variant === 'c' && s.state === 'blocked';
  const where = <span className="ds-ses-where">{creating ? <Folder size={14} aria-hidden="true" /> : <GitBranch size={14} aria-hidden="true" />}<span>{PROJECT}{creating ? '' : ' · copia propia'}</span></span>;
  return <div className="ds-ses-slot" style={{ '--k': k, left: x, top: y, width: size.width }}>
    <article className={`ds-ses${open ? ' is-open' : ''}${need ? ' has-need' : ''}${folded ? ' is-folded' : ''}${quiet ? ' is-quiet' : ''}${loud ? ' is-loud' : ''}`} data-tier={tier} data-state={s.state} data-iface={iface}
      style={{ '--k': k, height: folded ? `calc(40px * ${k})` : size.height }} aria-label={`Sesión: ${s.title} · ${s.word}`}>
      <header className="ds-ses-head">
        <span className="ds-ses-glyph" aria-hidden="true">{s.provider || iface === 'chat' ? <ProviderGlyph provider="claude" /> : <SquareTerminal />}</span>
        <span className="ds-ses-title">{s.title}</span>
        <span className="ds-ses-state"><span className="ds-dot ds-state-dot" data-state={s.state} aria-hidden="true" /><span>{s.word}</span></span>
        {s.reason && <span className="ds-ses-reason">{s.reason}</span>}
        {s.time && <span className="ds-ses-time">{s.time}</span>}
        <span className="ds-ses-actions">
          <Icon label="Avisarme de esta sesión"><Bell size={16} /></Icon>
          <Icon label={open ? 'Volver al mapa' : 'Abrir sesión'}><Maximize2 size={16} /></Icon>
          <Icon label="Más acciones"><Ellipsis size={16} /></Icon>
          <Icon label="Cerrar sesión"><X size={16} /></Icon>
        </span>
        <span className="ds-ses-iface" role="radiogroup" aria-label="Interfaz de la sesión">
          <button type="button" role="radio" aria-checked={iface === 'chat'} aria-label="Chat" title="Chat"><MessageSquare size={14} /></button>
          <button type="button" role="radio" aria-checked={iface === 'terminal'} aria-label="Terminal" title="Terminal"><SquareTerminal size={14} /></button>
        </span>
      </header>
      {open && iface === 'terminal' && <div className="ds-ses-bar">{where}<span className="ds-ses-size">96 × 24</span>
        <Icon label="Dictar en esta sesión"><Mic size={16} /></Icon><Icon label="Tamaño del texto: 16"><span className="ds-ses-size">16</span></Icon><Icon label="Terminar proceso"><Square size={14} /></Icon>
      </div>}
      <p className="ds-ses-far">{s.reason}</p>
      {iface === 'chat' ? <div className="ds-ses-chat">
        <p className="ds-ses-brief">{s.reason}</p>
        {creating ? <p className="ds-ses-empty" role="status">Preparando una copia del proyecto para esta sesión…</p>
          : s.ask ? <><p className="is-user">{s.ask}</p><p>{s.answer}</p></> : <p className="ds-ses-empty">Escribe qué quieres hacer en {PROJECT}.</p>}
      </div> : <div className="ds-ses-well">
        <p className="ds-ses-brief">{s.reason}</p>
        {creating ? <><div className="ds-ses-skel" aria-hidden="true"><i style={{ width: '46%' }} /><i style={{ width: '72%' }} /><i style={{ width: '31%' }} /></div><p className="ds-ses-note" role="status">Preparando una copia del proyecto para esta sesión…</p></>
          : <pre>{s.lines.map((line, index, all) => index === all.length - 1 ? <b key={index}>{line}{open && <> <i className="ds-ses-caret" aria-hidden="true" /></>}</b> : <React.Fragment key={index}>{line}{'\n'}</React.Fragment>)}</pre>}
      </div>}
      {need && <div className="ds-ses-need" role="group" aria-label={need.title}>
        <strong>{need.title}</strong>
        {need.code && <code>{need.code}</code>}
        {need.detail && <p>{need.detail}</p>}
        <div><button type="button" className="ds-btn ds-btn--primary ds-btn--sm">{need.actions[0]}</button><button type="button" className="ds-btn ds-btn--secondary ds-btn--sm">{need.actions[1]}</button></div>
      </div>}
      {iface === 'chat' ? !s.ended && !creating && <div className="ds-ses-compose"><span>Escribe a la sesión…</span><Icon label="Dictar"><Mic size={16} /></Icon><Icon label="Enviar"><ArrowUp size={16} /></Icon></div>
        : !open && <footer className="ds-ses-foot">{where}
          {s.files && <button type="button" className="ds-btn ds-btn--ghost ds-btn--sm"><FileDiff size={14} aria-hidden="true" />{s.files.length} archivos<span className="ds-ses-size">+23 −9</span></button>}
          {s.ended ? <button type="button" className="ds-btn ds-btn--secondary ds-btn--sm"><RotateCcw size={14} aria-hidden="true" />Nueva sesión</button>
            : !creating && <><span className="ds-ses-kbd">Intro</span><button type="button" className="ds-btn ds-btn--secondary ds-btn--sm">Abrir<ArrowUpRight size={14} aria-hidden="true" /></button></>}
        </footer>}
    </article>
  </div>;
}

function After({ dir, items, zoom = 1, open = false, width, height, variant }) {
  const tier = open ? 'full' : tierOf(zoom), k = tier === 'full' ? 1 : 1 / zoom;
  return <div data-v3={dir} className="v3ss-view" style={{ width: width * zoom, height: height * zoom }}>
    <div className="v3ss-world" style={{ transform: `scale(${zoom})`, width, height }}>{items.map(item => <SessionV3 key={nodeId(item.s, item.iface)} {...item} tier={tier} k={k} open={open} variant={variant} />)}</div>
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
const IFACES = [['chat', 'Chat'], ['terminal', 'Terminal']];
const MOMENTS = ['creando', 'nueva', 'trabajando', 'atencion', 'bloqueada', 'lista'].map(id => [id, byId(id).label]);

function Read({ dir, title, items }) {
  return <div data-v3={dir} className="v3ss-read"><h2>{title}</h2><ul>{items.map(([lead, rest]) => <li key={lead}><b>{lead}</b> {rest}</li>)}</ul></div>;
}

/* ---------- Página 1 · Entrada ---------- */

const OBSERVED = [
  ['La misma sesión tiene dos cromos distintos.', 'En Chat, el selector vive en el menú de la sesión; en Terminal ocupa una fila propia con el proveedor.'],
  ['En Terminal hay tres filas antes de la salida.', 'Cabecera (48 px), fila de identidad y línea del recorrido; debajo, un pie de 44 px.'],
  ['El estado se dice varias veces y no siempre coincide.', 'Recién abierta: «En reposo» arriba y «En ejecución» en el pie, que habla del proceso y no del agente.'],
  ['Mientras se crea, la tarjeta se contradice.', 'La cabecera dice «En reposo», el pie «Preparando la sesión…» y Abrir ya está ofrecido.'],
  ['En Terminal, lo que te pide solo se lee en la salida.', 'Para contestar hay que abrir; en Chat el permiso sí se contesta desde la tarjeta.'],
  ['Cuatro iconos fijos en cada cabecera.', 'Campana, enfocar, opciones y cerrar, también en las sesiones que no miras.'],
];
const CHANGES = [
  ['Una sola cabecera para las dos interfaces.', 'Quién responde, nombre, estado (punto y palabra), motivo y tiempo.'],
  ['Chat · Terminal es un interruptor en la cabecera.', 'Siempre a la vista, sin fila propia: cambia el cuerpo, no la sesión.'],
  ['El estado vive en un solo sitio.', 'Vocabulario v3; el color solo en el punto y «Te necesita» es el único que tiñe el aro.'],
  ['Lo que la sesión te pide se contesta desde la tarjeta.', 'Igual en Chat y en Terminal: la pregunta, el comando y dos botones.'],
  ['Crear muestra qué se está preparando.', 'Un esqueleto en lugar de un pozo vacío, y sin Abrir hasta que haya sesión.'],
  ['Las acciones aparecen al pasar el ratón, con foco o al seleccionar.', 'En reposo la cabecera queda limpia.'],
];

export function EntradaPage({ dir = 'a' }) {
  const [iface, setIface] = useState('chat');
  const [pick, setPick] = useState('trabajando');
  const open = pick === 'abierta';
  const s = byId(open ? 'trabajando' : pick);
  const items = useMemo(() => [{ s, iface, size: SMALL }], [s, iface]);
  return <div className="v3sp">
    <div data-v3={dir} className="v3sp-bar">
      <h1 className="v3sp-title">Sesión · entrada</h1>
      <Seg label="Interfaz" value={iface} options={IFACES} onChange={setIface} />
      <Seg label="Momento" value={pick} options={[...MOMENTS, ['abierta', 'Abierta']]} onChange={setPick} />
    </div>
    <p data-v3={dir} className="v3sp-notes v3sp-notes--row"><span><b>{open ? 'Abierta' : s.label}</b> · {open ? 'Doble clic o Abrir: la sesión ocupa el lienzo.' : s.note}</span><span>Una sesión, dos interfaces. Datos sintéticos; «Hoy» es el panel real de producción a 100 %.</span></p>
    <div className="v3ss-cols">
      <section className="v3ss-col" aria-label="Hoy · producción">
        <div data-v3={dir} className="v3sp-col-head"><span>Hoy · producción</span><small>CanvasNode con {iface === 'chat' ? 'ChatCard' : open ? 'TerminalPanel' : 'TerminalCard'} · panel de {SMALL.width} px</small></div>
        <div className="v3ss-stage"><Today key={`${pick}:${iface}`} items={items} open={open} {...SMALL} /></div>
        <Read dir={dir} title="Qué se observa" items={OBSERVED} />
      </section>
      <section className="v3ss-col" aria-label="Después · v3">
        <div data-v3={dir} className="v3sp-col-head"><span>Después · v3</span><small>Propuesta: maqueta, sin motor ni datos reales</small></div>
        <div className="v3ss-stage"><After dir={dir} items={items} open={open} variant="b" {...SMALL} /></div>
        <Read dir={dir} title="Qué cambia" items={CHANGES} />
      </section>
    </div>
  </div>;
}

/* ---------- Página 2 · Zoom ---------- */

const ZOOMS = [
  { z: .6, label: '60 %', range: '45 – 70 %', name: 'Medio' },
  { z: .35, label: '35 %', range: '25 – 45 %', name: 'Vista general' },
  { z: .18, label: '18 %', range: '< 25 %', name: 'Muy lejos' },
];
const AFTER_ZOOM = {
  0.6: 'Sin pie, compositor ni acciones. El motivo pasa a ser el titular y lo último dicho conserva tamaño de lectura.',
  0.35: 'Ficha: nombre, estado y motivo. Da igual la interfaz: a esta distancia Chat y Terminal son la misma ficha.',
  0.18: 'Punto y nombre. La palabra solo aparece si te necesita.',
};

export function ZoomPage({ dir = 'a' }) {
  const [iface, setIface] = useState('terminal');
  const [pick, setPick] = useState('trabajando');
  const s = byId(pick);
  const items = useMemo(() => [{ s, iface, size: BORN }], [s, iface]);
  return <div className="v3sp">
    <div data-v3={dir} className="v3sp-bar">
      <h1 className="v3sp-title">Sesión · zoom</h1>
      <Seg label="Interfaz" value={iface} options={IFACES} onChange={setIface} />
      <Seg label="Momento" value={pick} options={MOMENTS} onChange={setPick} />
    </div>
    <p data-v3={dir} className="v3sp-notes v3sp-notes--row"><span><b>Regla propuesta</b> · un texto se lee a su tamaño o no se dibuja; el estado nunca desaparece.</span><span>Cada fila es el mismo panel de {BORN.width} × {BORN.height}, el tamaño con el que nace. A 70 % o más se ve como en «Entrada».</span></p>
    <div className="v3ss-rows">
      {ZOOMS.map(level => <div key={level.z} className="v3ss-row">
        <div data-v3={dir} className="v3ss-row-head"><span>{level.label}</span><small>{level.name}</small><code>{level.range}</code></div>
        <div className="v3ss-cell"><span data-v3={dir} className="v3ss-tag">Hoy · producción</span><Today key={`${pick}:${iface}:${level.z}`} items={items} zoom={level.z} {...BORN} /></div>
        <div data-v3={dir} className="v3ss-cell"><span className="v3ss-tag">Después · v3</span><After dir={dir} items={items} zoom={level.z} variant="b" {...BORN} /><p>{AFTER_ZOOM[level.z]}</p></div>
      </div>)}
    </div>
  </div>;
}

/* ---------- Página 3 · Estados en el lienzo ---------- */

const GAP = 28, ROW_GAP = 56;
const MESA = [['trabajando', 'terminal'], ['atencion', 'chat'], ['bloqueada', 'terminal'], ['lista', 'chat'], ['reposo', 'chat'], ['finalizada', 'terminal']]
  .map(([id, iface], index) => ({ s: byId(id), iface, size: TILE, x: (index % 3) * (TILE.width + GAP), y: Math.floor(index / 3) * (TILE.height + ROW_GAP) }));
const MESA_SIZE = { width: 3 * TILE.width + 2 * GAP, height: 2 * TILE.height + ROW_GAP };
const VARIANTS = [
  ['a', 'A · Señal', 'Todas las tarjetas son iguales. Cambian el punto, la palabra y el motivo, y «Te necesita» tiñe el aro. Es lo más quieto.'],
  ['b', 'B · Contenido', 'La tarjeta enseña lo que toca en cada estado: la pregunta con sus botones, el fallo con su salida, el resumen con Revisar. Se resuelve sin abrir.'],
  ['c', 'C · Presencia', 'Lo de B y además el espacio: lo que está en reposo o terminó se pliega a su cabecera, y de lejos pierde el relleno, así lo que te espera es lo único que destaca.'],
];
const BEHAVIOUR = [
  ['working', 'Trabajando', 'Palabra en lima y una traza animada en el borde.', 'Punto con pulso lento; el motivo dice qué hace.', 'Igual que A: no pide nada, no cambia de forma.', 'Igual que B.'],
  ['attention', 'Te necesita', 'Palabra y aro en ámbar. En Terminal hay que abrir para contestar.', 'Punto ámbar y aro teñido.', 'La pregunta, el comando y Permitir / Denegar en la tarjeta.', 'Igual que B. De lejos destaca sola: las fichas quietas se apagan a su alrededor.'],
  ['blocked', 'Bloqueada', '«Falló» en rojo en la cabecera.', 'Punto rojo y el motivo detrás de la palabra.', 'Qué falló, la línea que lo prueba y Ver registro / Reintentar.', 'Además conserva la palabra muy de lejos, como «Te necesita». No tiñe el aro: eso sigue siendo solo de «Te necesita».'],
  ['done', 'Lista', '«Terminó» en verde en la cabecera.', 'Punto verde y el resumen como motivo.', 'Resumen de cambios y pruebas con Revisar cambios / Incorporar.', 'Igual que B; al revisarla pasa a reposo y se pliega.'],
  ['idle', 'En reposo', 'Misma tarjeta a tamaño completo.', 'Punto gris; sin hora salvo al pasar el ratón.', 'Igual que A.', 'Se pliega a su cabecera (40 px) y se despliega al seleccionarla. De lejos pierde el relleno.'],
  ['offline', 'Finalizada', '«Terminó» o error según el código de salida.', 'Punto hueco y Nueva sesión.', 'Igual que A.', 'Plegada, como el reposo.'],
];

export function EstadosPage({ dir = 'a' }) {
  const [variant, setVariant] = useState('b');
  const [zoom, setZoom] = useState('1');
  const z = Number(zoom);
  const column = { a: 3, b: 4, c: 5 }[variant];
  return <div className="v3sp">
    <div data-v3={dir} className="v3sp-bar">
      <h1 className="v3sp-title">Sesión · estados en el lienzo</h1>
      <Seg label="Propuesta" value={variant} options={VARIANTS.map(([id, label]) => [id, label])} onChange={setVariant} />
      <Seg label="Zoom" value={zoom} options={[['1', '100 %'], ['0.6', '60 %'], ['0.35', '35 %'], ['0.18', '18 %']]} onChange={setZoom} />
    </div>
    <p data-v3={dir} className="v3sp-notes v3sp-notes--row"><span><b>{VARIANTS.find(v => v[0] === variant)[1]}</b> · {VARIANTS.find(v => v[0] === variant)[2]}</span></p>
    <section className="v3ss-scene" aria-label="Hoy · producción">
      <header data-v3={dir}><span>Hoy · producción</span><small>Seis sesiones reales con datos sintéticos. La tarjeta es la misma en todos los estados.</small></header>
      <Today key={zoom} items={MESA} zoom={z} {...MESA_SIZE} />
    </section>
    <section className="v3ss-scene" aria-label="Después · v3">
      <header data-v3={dir}><span>Después · v3</span><small>Las mismas seis sesiones. Maqueta: los botones no hacen nada.</small></header>
      <After dir={dir} items={MESA} zoom={z} variant={variant} {...MESA_SIZE} />
    </section>
    <div data-v3={dir} className="v3ss-read">
      <h2>Cómo se comporta cada estado</h2>
      <table className="v3ss-table"><thead><tr><th scope="col">Estado</th><th scope="col">Hoy</th><th scope="col">{VARIANTS.find(v => v[0] === variant)[1]}</th></tr></thead>
        <tbody>{BEHAVIOUR.map(row => <tr key={row[0]}><td><span className="ds-state-inline"><span className="ds-dot ds-state-dot" data-state={row[0]} aria-hidden="true" />{row[1]}</span></td><td>{row[2]}</td><td>{row[column]}</td></tr>)}</tbody></table>
    </div>
  </div>;
}

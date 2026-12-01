import React, { useState } from 'react';
import { Check, ChevronRight, GitBranch, Inbox, LayoutGrid, MoreHorizontal as Ellipsis, Plus, RefreshCw, Smartphone, SquareTerminal, TriangleAlert, WifiOff, X } from 'lucide-react';
import '../../design-system/v3/tokens.css';
import '../../design-system/v3/primitives.css';
import '../../design-system/v3/states.css';
import { V3Page } from './v3-portal';

const STATES = [
  { key: 'working', word: 'Trabajando', color: '#c6f135 · solo el punto, con pulso', when: 'El agente está ejecutando ahora.', where: 'Punto en chip, fila, cabecera y línea viva',
    icon: SquareTerminal, title: 'Refinar primitivas v3', reason: 'editando src/chat.css', meta: '12 s', live: 'Editando src/chat.css', time: '12 s' },
  { key: 'attention', word: 'Te necesita', color: '#f5c04a', when: 'Espera una decisión tuya para seguir.', where: 'Punto o icono, y el aro del panel',
    icon: SquareTerminal, title: 'Migrar tipografía a Geist', reason: 'elige la fuente mono', meta: '3 min', live: 'Espera tu respuesta sobre la fuente mono', time: '3 min' },
  { key: 'blocked', word: 'Bloqueada', color: '#f27670', when: 'No puede seguir sin ayuda.', where: 'Punto o icono',
    icon: GitBranch, title: 'feature/plugins-phantom', reason: 'falló la verificación', meta: '6 min', live: 'Falló build-storybook: 2 stories sin título', time: '41 s' },
  { key: 'done', word: 'Lista', color: '#65ba83', when: 'Terminó y espera tu revisión.', where: 'Punto',
    icon: GitBranch, title: 'fix/terminal-resize', reason: '6 archivos · 36 pruebas en verde', meta: '4 min', live: 'Terminó: 6 archivos cambiados', time: '4 min' },
  { key: 'idle', word: 'En reposo', color: '--ink-3', when: 'Abierta, sin actividad.', where: 'Punto',
    icon: SquareTerminal, title: 'Explorar grafo de ramas', reason: 'sin actividad desde las 11:02', meta: '2 h', live: 'Sin actividad desde las 11:02', time: '2 h' },
  { key: 'offline', word: 'Sin conexión', color: '--ink-3 · punto hueco', when: 'Se perdió el enlace con el host.', where: 'Punto, y banda en la pantalla',
    icon: Smartphone, title: 'Galaxy S23 Ultra', reason: 'reintentando en 5 s', meta: '40 s', live: 'Reconectando con el host', time: '5 s' },
];

function Dot({ state }) {
  return <span className="ds-dot ds-state-dot" data-state={state} aria-hidden="true" />;
}
function Inline({ state, word }) {
  return <span className="ds-state-inline"><Dot state={state} />{word}</span>;
}
function Chip({ state, word }) {
  return <span className="ds-chip"><Dot state={state} />{word}</span>;
}
function Place({ label, w, children }) {
  return <figure className="ds-state-place" data-w={w}><figcaption>{label}</figcaption><div>{children}</div></figure>;
}
function HeadActions() {
  return <span className="ds-panel-actions">
    <button type="button" className="ds-btn ds-btn--ghost ds-btn--icon ds-btn--sm" aria-label="Actualizar"><RefreshCw size={16} /></button>
    <button type="button" className="ds-btn ds-btn--ghost ds-btn--icon ds-btn--sm" aria-label="Más acciones"><Ellipsis size={16} /></button>
  </span>;
}
function StateRow({ s }) {
  const Icon = s.icon;
  return <button type="button" className="ds-row">
    <span className="ds-state-icon"><Icon size={16} aria-hidden="true" /><Dot state={s.key} /></span>
    <span className="ds-row-text"><span className="ds-row-title">{s.title}</span><span className="ds-row-support"><span className="ds-state-word">{s.word}</span> · {s.reason}</span></span>
    <span className="ds-row-meta">{s.meta}</span>
  </button>;
}

/* ---------- Sesión ---------- */

export function SesionPage({ dir = 'a' }) {
  const [working, setWorking] = useState('lime');
  return <V3Page dir={dir}>
    <div className="ds-state-page" data-working={working}>
      <header className="v3p-head">
        <h1>Estados de sesión</h1>
        <p>Un solo vocabulario para sesiones, terminales y cards. Cada estado tiene un punto y una palabra, y se ve igual en los cuatro sitios donde aparece.</p>
        <div className="ds-state-toggle">
          <span className="ds-label">Trabajando en</span>
          <div className="ds-seg" role="radiogroup" aria-label="Color de Trabajando">
            {[['lime', 'Lima'], ['gray', 'Gris claro']].map(([value, label]) => <button key={value} type="button" role="radio" aria-checked={working === value} onClick={() => setWorking(value)}>{label}</button>)}
          </div>
          <span className="v3p-note">Decidido por Carlos: en producción es lima.</span>
        </div>
      </header>

      <section className="v3p-section">
        <h2>Reglas</h2>
        <ol className="ds-state-rules">
          <li><span>1</span><span>El color vive solo en el punto, el icono o la palabra. Nunca en frases ni fondos.</span></li>
          <li><span>2</span><span>El motivo va detrás de la palabra, en tinta normal: «Bloqueada · falló la verificación».</span></li>
          <li><span>3</span><span>Trabajando lleva el color solo en el punto, con un pulso lento de 2 s. Con movimiento reducido, quieto.</span></li>
          <li><span>4</span><span>Te necesita es el único que además puede teñir el aro del panel.</span></li>
          <li><span>5</span><span>Sin conexión no tiene color: punto hueco.</span></li>
        </ol>
      </section>

      <section className="v3p-section">
        <h2>Vocabulario</h2>
        <table className="v3p-table">
          <thead><tr><th scope="col">Estado</th><th scope="col">Color</th><th scope="col">Cuándo</th><th scope="col">Dónde lleva color</th></tr></thead>
          <tbody>{STATES.map(s => <tr key={s.key}>
            <td><Chip state={s.key} word={s.word} /></td>
            <td><span className="ds-state-swatch">{s.key === 'working' && working === 'gray' ? '#d4d4d4 · solo el punto, con pulso' : s.color}</span></td>
            <td>{s.when}</td>
            <td>{s.where}</td>
          </tr>)}</tbody>
        </table>
      </section>

      <section className="v3p-section">
        <h2>En los cuatro sitios</h2>
        {STATES.map(s => <article key={s.key} className="ds-state-spec">
          <header className="ds-state-spec-head"><Inline state={s.key} word={s.word} /><p>{s.when}</p></header>
          <div className="ds-state-places">
            <Place label="Chip"><Chip state={s.key} word={s.word} /></Place>
            <Place label="Fila de lista"><StateRow s={s} /></Place>
            <Place label="Cabecera de panel">
              <div className="ds-panel ds-state-panel" data-state={s.key}>
                <header className="ds-panel-head">
                  <s.icon size={16} aria-hidden="true" />
                  <h3>{s.title}</h3>
                  <Inline state={s.key} word={s.word} />
                  <span className="ds-state-reason">{s.reason}</span>
                  <HeadActions />
                </header>
              </div>
            </Place>
            <Place label="Línea viva del hilo">
              <p className="ds-state-live"><Dot state={s.key} /><span className="ds-state-live-text">{s.live}</span><span className="ds-state-time">· {s.time}</span></p>
            </Place>
          </div>
        </article>)}
      </section>

      <section className="v3p-section">
        <h2>Así no</h2>
        <p className="v3p-note">Dos casos que salían en la app antes del v3, con su versión correcta, ya en producción.</p>
        <div className="ds-state-dont">
          <figure className="ds-state-case">
            <figcaption><X size={14} aria-hidden="true" />Así no · frase entera en ámbar</figcaption>
            <div className="ds-state-case-body"><span className="ds-state-bad-amber">El agente necesita tu aprobación para continuar con la migración de tokens</span></div>
          </figure>
          <figure className="ds-state-case">
            <figcaption><Check size={14} aria-hidden="true" />Así sí</figcaption>
            <div className="ds-state-case-body"><Inline state="attention" word="Te necesita" /><span className="ds-state-reason">aprobar la migración de tokens</span><button type="button" className="ds-btn ds-btn--secondary ds-btn--sm">Responder</button></div>
          </figure>
          <figure className="ds-state-case">
            <figcaption><X size={14} aria-hidden="true" />Así no · dato crudo</figcaption>
            <div className="ds-state-case-body"><span className="ds-state-bad-raw">Fuente: blocked · Controlador: Sin controlador local</span></div>
          </figure>
          <figure className="ds-state-case">
            <figcaption><Check size={14} aria-hidden="true" />Así sí</figcaption>
            <div className="ds-state-case-body"><Inline state="blocked" word="Bloqueada" /><span className="ds-state-reason">falló la verificación</span><button type="button" className="ds-btn ds-btn--secondary ds-btn--sm">Ver por qué</button></div>
          </figure>
        </div>
      </section>
    </div>
  </V3Page>;
}

/* ---------- Pantalla ---------- */

const CARDS = [
  { key: 'working', word: 'Trabajando', icon: LayoutGrid, title: 'Refinar primitivas v3', reason: 'editando src/chat.css', meta: '12 s' },
  { key: 'attention', word: 'Te necesita', icon: LayoutGrid, title: 'Migrar tipografía a Geist', reason: 'elige la fuente mono', meta: '3 min' },
  { key: 'done', word: 'Lista', icon: LayoutGrid, title: 'Corregir redimensionado de terminal', reason: '36 pruebas en verde', meta: '4 min' },
  { key: 'idle', word: 'En reposo', icon: LayoutGrid, title: 'Explorar grafo de ramas', reason: 'sin actividad desde las 11:02', meta: '2 h' },
];
const BONES = [['46%', '72%'], ['38%', '60%'], ['52%', '80%'], ['30%', '54%']];

function Panel({ icon: Icon, title, path, children }) {
  return <div className="ds-panel ds-state-panel">
    <header className="ds-panel-head"><Icon size={16} aria-hidden="true" /><h3>{title}</h3><span className="ds-panel-path">{path}</span><HeadActions /></header>
    {children}
  </div>;
}

function Empty() {
  return <Panel icon={LayoutGrid} title="Cards" path="phantom-workspace">
    <div className="ds-state-body"><div className="ds-state-empty">
      <Inbox size={20} aria-hidden="true" />
      <h3>Sin cards en curso</h3>
      <p>Las cards que lances desde una terminal aparecerán aquí con su estado.</p>
      <button type="button" className="ds-btn ds-btn--primary ds-btn--sm"><Plus size={16} aria-hidden="true" />Nueva card</button>
    </div></div>
  </Panel>;
}

function Loading() {
  return <Panel icon={GitBranch} title="Ramas" path="~/Carlos_World/phantom-workspace">
    <div className="ds-state-body" aria-busy="true">
      <span className="ds-state-sr" role="status">Cargando ramas…</span>
      <div className="ds-state-skel" aria-hidden="true">{BONES.map(([title, support], i) => <div key={i} className="ds-state-skel-row">
        <span className="ds-state-bone" data-shape="icon" style={{ '--i': i }} />
        <span className="ds-state-skel-text"><span className="ds-state-bone" style={{ '--i': i, '--w': title }} /><span className="ds-state-bone" style={{ '--i': i, '--w': support }} /></span>
        <span className="ds-state-bone" data-shape="meta" style={{ '--i': i }} />
      </div>)}</div>
    </div>
  </Panel>;
}

function Failed() {
  return <Panel icon={SquareTerminal} title="Sesiones" path="3 terminales">
    <div className="ds-state-body"><div className="ds-state-error" role="alert">
      <div className="ds-state-error-head"><TriangleAlert size={16} aria-hidden="true" /><h3>No se pudieron cargar las sesiones</h3></div>
      <p>El host no respondió a tiempo. Tus 3 terminales siguen abiertas y no se ha perdido nada.</p>
      <div className="ds-state-actions"><button type="button" className="ds-btn ds-btn--primary ds-btn--sm"><RefreshCw size={16} aria-hidden="true" />Reintentar</button></div>
      <details className="ds-disclosure">
        <summary><ChevronRight size={16} aria-hidden="true" />Ver detalle</summary>
        <pre className="ds-state-trace">{"Error: connect ECONNREFUSED 127.0.0.1:47321\n  at host.invoke('sessions.list')\n  12:41:07 · intento 3 de 3"}</pre>
      </details>
    </div></div>
  </Panel>;
}

function Offline() {
  return <Panel icon={LayoutGrid} title="Cards" path="phantom-workspace">
    <div className="ds-state-body">
      <div className="ds-state-band" role="status">
        <WifiOff size={16} aria-hidden="true" />
        <span className="ds-state-band-text"><span className="ds-state-word">Sin conexión</span> · Reintentando en <span className="ds-state-time">5 s</span></span>
        <button type="button" className="ds-btn ds-btn--ghost ds-btn--sm">Reintentar ahora</button>
      </div>
      <div className="ds-state-list ds-state-dim" inert>{CARDS.map(s => <StateRow key={s.key} s={s} />)}</div>
    </div>
  </Panel>;
}

const SCREENS = [
  ['Vacío', 'Qué aparecerá aquí y una acción para empezar.', Empty],
  ['Cargando', 'Esqueleto con la forma de la lista real. Sin spinner a pantalla completa.', Loading],
  ['Error', 'Qué falló en lenguaje llano, qué se conserva y cómo seguir. El mensaje técnico queda plegado.', Failed],
  ['Sin conexión', 'Una banda sobre el contenido atenuado. Lo último que llegó sigue a la vista.', Offline],
];

export function PantallaPage({ dir = 'a' }) {
  return <V3Page dir={dir}>
    <header className="v3p-head">
      <h1>Estados de pantalla</h1>
      <p>Los cuatro estados de un panel, siempre dentro de su panel real y a 360 px y 720 px de ancho.</p>
    </header>
    {SCREENS.map(([title, note, Screen]) => <section key={title} className="v3p-section">
      <h2>{title}</h2>
      <p className="v3p-note">{note}</p>
      <div className="ds-state-pair">
        <Place label="360 px" w="360"><Screen /></Place>
        <Place label="720 px" w="720"><Screen /></Place>
      </div>
    </section>)}
  </V3Page>;
}

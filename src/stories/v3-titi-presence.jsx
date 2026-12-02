import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUp, Check, FileText, Ghost, Pencil, Play, Plus, Search, Square, X } from 'lucide-react';
import '../../design-system/v3/tokens.css';
import '../../design-system/v3/primitives.css';
import '../../design-system/v3/sidebar-page.css';
import '../../design-system/v3/dock.css';
import '../../design-system/v3/titi.css';
import '../../design-system/v3/titi-presence.css';
import TitiGhost from '../components/TitiGhost.jsx';
import { Select } from './v3-select';

/* Titi más presente: en la conversación con Phantom y, a la derecha del dock,
   como la voz que avisa lo que hace la sesión orquestadora. Rig de producción
   (src/components/TitiGhost.jsx). Datos SYNTHETIC. Solo Storybook. */

const Titi = ({ state = 'esperando', className = '', ...props }) => <TitiGhost {...props} state={state} className={`titi-ghost v3t-titi ${className}`} />;

/* ---------- Avisos del orquestador (SYNTHETIC) ---------- */

const EVENTS = {
  termino: { label: 'Encargo terminó', tone: 'success', title: 'Terminó el encargo 8f2c', sub: 'Refinar primitivas v3 · 36 pruebas', action: 'Revisar', titi: { state: 'termino' } },
  integro: { label: 'Integró en main', tone: 'success', title: 'Integré phantom/terminal-26 en main', sub: 'Cola de incorporaciones · quedan 2', action: 'Ver cola', titi: { cue: 'asiente' } },
  encarga: { label: 'Lanzó subagentes', tone: 'working', title: 'Lancé 2 subagentes', sub: 'Pruebas y capturas · sonnet', titi: { cue: 'encarga' } },
  conflicto: { label: 'Conflicto en la cola', tone: 'danger', title: 'Conflicto al integrar', sub: 'phantom/terminal-39 · src/shell.css', action: 'Abrir orquestador', sticky: true, titi: { state: 'fallo' } },
  pregunta: { label: 'Te pregunta', tone: 'attention', title: 'El orquestador te pregunta', sub: '¿Integro las 3 ramas listas en main?', choices: ['Ahora no', 'Integrar'], sticky: true, titi: { state: 'necesita' } },
};
const SHOW_MS = 5200;

/* ---------- Un turno del chat (SYNTHETIC) ---------- */

const TURN = [
  [0, 'pensando', null],
  [2200, 'leyendo', { icon: FileText, verb: 'Leyó', target: 'design-system/v3/dock.css' }],
  [4600, 'buscando', { icon: Search, verb: 'Buscó', target: '«--dock-h» en src/ · 14' }],
  [7000, 'escribiendo', { icon: Pencil, verb: 'Editó', target: 'src/shell.css · +18 −6' }],
  [10400, 'termino', null],
];
const VERB = {
  esperando: ['En reposo', ''], pensando: ['Pensando', 'cómo repartir el cambio'], leyendo: ['Leyendo', 'design-system/v3/dock.css'],
  buscando: ['Buscando', '«--dock-h» en src/'], escribiendo: ['Escribiendo', 'src/shell.css'], termino: ['Terminó', '3 pasos · 1 archivo'],
  necesita: ['Te necesita', 'una decisión del orquestador'], fallo: ['Algo falló', 'conflicto en la cola'],
};

const SIZE_OPTIONS = [{ value: '36', label: '36 px (hoy)' }, { value: '48', label: '48 px' }, { value: '56', label: '56 px' }];
const PLACE_OPTIONS = [{ value: 'junto', label: 'Junto a la barra' }, { value: 'esquina', label: 'Esquina derecha' }];
const CHAT_OPTIONS = [{ value: 'hoy', label: 'Hoy: glifo quieto' }, { value: 'cabecera', label: 'Cabecera viva' }, { value: 'plena', label: 'Plena' }];
const BUBBLE_OPTIONS = [{ value: 'globo', label: 'Globo sobre Titi' }, { value: 'nada', label: 'Solo gesto' }];

function useOrchestratorQueue() {
  const [queue, setQueue] = useState([]);
  const head = queue[0] || null;
  useEffect(() => {
    if (!head || EVENTS[head.kind].sticky) return undefined;
    const timer = setTimeout(() => setQueue(q => q.slice(1)), SHOW_MS);
    return () => clearTimeout(timer);
  }, [head]);
  return { head, rest: Math.max(queue.length - 1, 0), push: kind => setQueue(q => [...q, { kind, id: Math.random() }]), drop: () => setQueue(q => q.slice(1)), clear: () => setQueue([]) };
}


function Bubble({ head, rest, onDrop, onAct }) {
  const e = EVENTS[head.kind];
  return <div className="v3tp-bubble" role="status" data-tone={e.tone} key={head.id}>
    <span className="ds-dot" data-tone={e.tone} aria-hidden="true" />
    <div className="v3tp-bubble-text"><small>Orquestador</small><b>{e.title}</b><p>{e.sub}</p>
      {(e.action || e.choices) && <div className="v3tp-bubble-actions">
        {e.choices ? e.choices.map((c, i) => <button key={c} type="button" className={`ds-btn ds-btn--sm ${i ? 'ds-btn--primary' : 'ds-btn--secondary'}`} onClick={() => onAct(c)}>{i ? <Check aria-hidden="true" /> : null}{c}</button>)
          : <button type="button" className="ds-btn ds-btn--secondary ds-btn--sm" onClick={() => onAct(e.action)}>{e.action}</button>}
      </div>}
    </div>
    <button type="button" className="v3tp-bubble-x" aria-label="Descartar aviso" onClick={onDrop}><X aria-hidden="true" /></button>
    {rest > 0 && <span className="v3tp-bubble-more" aria-label={`${rest} avisos más`}>+{rest}</span>}
  </div>;
}

/* ---------- Chat ---------- */

function ChatPanel({ mode, state, cue, running, steps, done, empty, head, onDrop, onAct }) {
  const [word, lead] = VERB[state] || VERB.esperando;
  const live = mode !== 'hoy';
  const askHere = head && EVENTS[head.kind].choices;
  return <aside className="v3tp-chat" data-mode={mode} aria-label="Conversación con Phantom">
    <header className="v3tp-chat-head">
      {live ? <span className="v3tp-chat-face"><Titi state={state} cue={cue} size={mode === 'plena' ? 40 : 32} /></span> : <span className="v3tp-chat-ghost" aria-hidden="true"><Ghost size={16} /></span>}
      <div className="v3tp-chat-who"><b>Phantom</b>{live ? <span data-state={state}><i className="ds-dot" data-tone={state === 'necesita' ? 'attention' : state === 'fallo' ? 'danger' : running ? 'working' : 'idle'} aria-hidden="true" />{word}{lead && <em> · {lead}</em>}</span> : <span>Chat · Orquestador</span>}</div>
    </header>
    {live && head && !askHere && <button type="button" className="v3tp-notice" data-tone={EVENTS[head.kind].tone} onClick={onDrop}><i className="ds-dot" data-tone={EVENTS[head.kind].tone} aria-hidden="true" /><b>{EVENTS[head.kind].title}</b><span>{EVENTS[head.kind].sub}</span></button>}
    <div className="v3tp-thread">
      {empty ? (live
        ? <div className="v3tp-hello"><Titi state="esperando" size={mode === 'plena' ? 88 : 64} /><b>¿Qué hacemos en phantom-workspace?</b><p>Te sigo con la mirada mientras escribes. Cuando trabajo, verás aquí lo que hago.</p></div>
        : <p className="v3tp-today-empty">Escribe qué quieres hacer en phantom-workspace.</p>)
        : <>
          <div className="v3tp-msg v3tp-msg--you"><p>Ajusta la altura del dock para que Titi no tape la barra.</p></div>
          <div className="v3tp-msg v3tp-msg--titi">
            <div className="v3tp-sign">{live ? <Titi still state="esperando" size={mode === 'plena' ? 24 : 20} /> : <span className="v3tp-glyph"><Titi still state="esperando" size={14} /></span>}<b>Phantom</b></div>
            <ul className="v3tp-tools">{steps.map(s => <li key={s.target}><s.icon aria-hidden="true" /><span>{s.verb}</span><code>{s.target}</code></li>)}</ul>
            {done && <p>Listo: la barra sube 4 px y Titi queda sobre la misma línea de base. 1 archivo cambiado.</p>}
          </div>
          {running && mode === 'plena' && !askHere && <div className="v3tp-live" role="status"><Titi state={state} size={40} /><div><b>{word}</b><span>{lead}</span></div></div>}
          {running && mode !== 'plena' && <p className="v3tp-dots" role="status">{word}…</p>}
        </>}
      {askHere && <div className="v3tp-ask" role="group" aria-label="Decisión del orquestador">
        {live && <Titi state="necesita" size={32} />}
        <div><small>Orquestador</small><b>{EVENTS[head.kind].sub}</b>
          <div className="v3tp-bubble-actions">{EVENTS[head.kind].choices.map((c, i) => <button key={c} type="button" className={`ds-btn ds-btn--sm ${i ? 'ds-btn--primary' : 'ds-btn--secondary'}`} onClick={() => onAct(c)}>{c}</button>)}</div>
        </div>
      </div>}
    </div>
    <div className="v3tp-composer"><span>Escribe a Phantom…</span><button type="button" className="ds-btn ds-btn--primary ds-btn--sm" aria-label="Enviar"><ArrowUp aria-hidden="true" /></button></div>
  </aside>;
}

/* ---------- Escena ---------- */

export function TitiPresencePage({ dir = 'a' }) {
  const [size, setSize] = useState('48');
  const [place, setPlace] = useState('junto');
  const [mode, setMode] = useState('plena');
  const [bubble, setBubble] = useState('globo');
  const [chat, setChat] = useState(false);
  const [empty, setEmpty] = useState(false);
  const [turn, setTurn] = useState({ state: 'esperando', steps: [], running: false, done: false });
  const playing = useRef([]);
  const { head, rest, push, drop, clear } = useOrchestratorQueue();
  const [acted, setActed] = useState('');

  const play = () => {
    playing.current.forEach(clearTimeout);
    setEmpty(false);
    setTurn({ state: 'pensando', steps: [], running: true, done: false });
    playing.current = TURN.map(([ms, state, step]) => setTimeout(() => setTurn(t => ({
      state, steps: step ? [...t.steps, step] : t.steps, running: state !== 'termino', done: state === 'termino',
    })), ms));
    playing.current.push(setTimeout(() => setTurn(t => ({ ...t, state: 'esperando' })), 12000));
  };
  useEffect(() => () => playing.current.forEach(clearTimeout), []);
  const act = label => { setActed(label); drop(); };

  // Estado del rig: el aviso en curso gana al turno del chat. El gesto se crea una vez por aviso.
  const event = head ? EVENTS[head.kind].titi : null;
  const state = event?.state || turn.state;
  const cue = useMemo(() => (event?.cue ? { name: event.cue } : null), [head?.id]);
  // Una sola mascota animada: con el chat abierto Titi se muda a su cabecera y el dock lo esconde.
  const moved = chat && mode !== 'hoy';
  const [hideCue, setHideCue] = useState(null);
  const wasMoved = useRef(moved);
  useEffect(() => {
    if (wasMoved.current === moved) return;
    wasMoved.current = moved;
    setHideCue({ name: moved ? 'esconde' : 'sale' });
  }, [moved]);
  const px = Number(size);
  const face = <span className="v3tp-face" data-place={place} data-moved={moved || undefined} style={{ '--v3tp-size': `${px}px` }}>
    {head && bubble === 'globo' && !moved && <Bubble head={head} rest={rest} onDrop={drop} onAct={act} />}
    <button type="button" className="v3tp-face-btn" aria-label={head ? `Titi: ${EVENTS[head.kind].title}` : 'Titi: abrir la bandeja'}>
      <Titi state={moved ? 'esperando' : state} cue={moved ? hideCue : cue || hideCue} size={px} />
    </button>
  </span>;

  return <div className="v3sp v3t v3tp" data-v3={dir}>
    <div className="v3sp-bar">
      <h1 className="v3sp-title">Titi · más presente</h1>
      <div className="v3sp-ctl"><span className="v3sp-ctl-label">Tamaño en el dock</span><Select aria-label="Tamaño en el dock" size="sm" searchable={false} value={size} onChange={setSize} options={SIZE_OPTIONS} /></div>
      <div className="v3sp-ctl"><span className="v3sp-ctl-label">Lugar</span><Select aria-label="Lugar" size="sm" searchable={false} value={place} onChange={setPlace} options={PLACE_OPTIONS} /></div>
      <div className="v3sp-ctl"><span className="v3sp-ctl-label">Avisos del orquestador</span><Select aria-label="Avisos del orquestador" size="sm" searchable={false} value={bubble} onChange={setBubble} options={BUBBLE_OPTIONS} /></div>
      <div className="v3sp-ctl"><span className="v3sp-ctl-label">Titi en el chat</span><Select aria-label="Titi en el chat" size="sm" searchable={false} value={mode} onChange={setMode} options={CHAT_OPTIONS} /></div>
      <button type="button" className="ds-btn ds-btn--secondary ds-btn--sm" aria-pressed={chat} onClick={() => setChat(v => !v)}>{chat ? 'Cerrar chat' : 'Abrir chat'}</button>
      <button type="button" className="ds-btn ds-btn--secondary ds-btn--sm" aria-pressed={empty} onClick={() => setEmpty(v => !v)}>Conversación vacía</button>
      <button type="button" className="ds-btn ds-btn--secondary ds-btn--sm" aria-pressed={turn.running} onClick={play}>{turn.running ? <Square aria-hidden="true" /> : <Play aria-hidden="true" />}Reproducir un turno</button>
      <p className="v3sp-notes"><span>Datos <b>SYNTHETIC</b>.</span><span>Dispara avisos del orquestador:</span></p>
      <div className="v3tp-events">{Object.entries(EVENTS).map(([kind, e]) => <button key={kind} type="button" className="ds-btn ds-btn--ghost ds-btn--sm" onClick={() => push(kind)}><i className="ds-dot" data-tone={e.tone} aria-hidden="true" />{e.label}</button>)}
        <button type="button" className="ds-btn ds-btn--ghost ds-btn--sm" onClick={clear}>Limpiar</button>
        {acted && <span className="v3tp-acted" role="status">Elegiste «{acted}»</span>}
      </div>
    </div>

    <section className="v3tp-stage" data-chat={chat || undefined}>
      <div className="v3tp-canvas">
        {['Migrar tipografía a Geist', 'Refinar primitivas v3', 'Resolver conflicto de ramas'].map((title, i) => <article key={title} className="v3t-panel v3tp-panel" data-slot={'abc'[i]}><header><h3>{title}</h3></header><p className="v3t-line">{i === 1 && turn.running ? `${VERB[turn.state][0]} ${VERB[turn.state][1]}` : 'Sin actividad.'}</p></article>)}
        <div className="v3tp-dockwrap" data-place={place} style={{ '--v3tp-size': `${px}px` }}>
          <div className="ds-bar ds-dock" role="toolbar" aria-label="Crear y atender">
            <button type="button" className="ds-btn ds-btn--primary"><Plus aria-hidden="true" />Nueva sesión</button>
          </div>
          {place === 'junto' && face}
        </div>
        {place === 'esquina' && face}
      </div>
      {chat && <ChatPanel mode={mode} state={state} cue={cue} running={turn.running} steps={turn.steps} done={turn.done} empty={empty} head={moved ? head : null} onDrop={drop} onAct={act} />}
    </section>

    <div className="v3t-reads">
      <div><h2 className="v3sp-h">Qué propone</h2><ul className="v3sp-list">
        <li>Dock: Titi crece de 36 a 48 px y es quien te cuenta lo que hace la sesión orquestadora con un globo encima: terminó un encargo, integró en main, lanzó subagentes, chocó en la cola o te pregunta algo.</li>
        <li>Los avisos informativos se van solos a los 5 s; los que piden decisión (conflicto, pregunta) se quedan hasta que los atiendas. Si llegan varios, el globo muestra «+N».</li>
        <li>Cada aviso trae su gesto: termina celebra, integrar asiente, lanzar encarga, conflicto falla, pregunta pone los ojos en ámbar.</li>
        <li>Chat «Cabecera viva»: Titi animado de 32 px en la cabecera hace lo que hace el agente, con el verbo y su destino al lado.</li>
        <li>Chat «Plena»: además, Titi de 40 px trabajando al pie del hilo mientras corre el turno, firma de 24 px en cada respuesta y saludo grande con la conversación vacía.</li>
        <li>Con el chat abierto Titi se muda: se esconde del dock y los avisos del orquestador aparecen bajo la cabecera del chat; las preguntas, como bloque de decisión en el hilo.</li>
      </ul></div>
      <div><h2 className="v3sp-h">Decisiones para ti</h2><ul className="v3sp-list">
        <li>La regla vigente es «una sola mascota animada por escena». Esta propuesta la conserva mudando a Titi entre dock y chat. La alternativa es permitir dos (dock y chat a la vez).</li>
        <li>Tamaño en el dock: 48 px queda a la altura de la barra (40) sin taparla; 56 px ya pesa más que «Nueva sesión».</li>
        <li>Lugar: junto a la barra (hoy) o en la esquina derecha, separado de los controles.</li>
        <li>Los avisos del orquestador hoy solo llegan como cuenta en la bandeja. Llevarlos a producción exige leer sus eventos (encargo terminado, integrado, conflicto) del modelo de actividad.</li>
      </ul></div>
    </div>
  </div>;
}

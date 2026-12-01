import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check, Play, Plus, Square } from 'lucide-react';
import '../../design-system/v3/tokens.css';
import '../../design-system/v3/primitives.css';
import '../../design-system/v3/sidebar-page.css';
import '../../design-system/v3/dock.css';
import '../../design-system/v3/titi.css';
import { ACT } from '../components/titi/ghost.js';
import TitiGhost from '../components/TitiGhost.jsx';
import { ClaudeGlyph, CodexGlyph, PhantomFace } from '../components/Glyphs';
import { Select } from './v3-select';

/* Titi como voz de Phantom. Usa el Titi de producción (src/components/TitiGhost.jsx):
   el mismo rig (components/titi) con estado, mirada dirigida (gaze), vistazo (glance),
   gestos de una vez (cue) y onState. Aquí solo se le pone la clase de la página. */

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const Titi = ({ state = 'esperando', className = '', ...props }) => <TitiGhost {...props} state={state} className={`titi-ghost v3t-titi ${className}`} />;

/* ---------- Escena: el dock y tres sesiones (SYNTHETIC) ---------- */

const VERBS = {
  esperando: { word: 'Todo en orden', mood: 'calm', tone: 'idle', chip: 'En reposo', line: 'Esperando instrucciones.' },
  pensando: { word: 'Pensando', lead: 'cómo repartir el cambio', mood: 'working', tone: 'working', chip: 'Trabajando', line: 'Planeando el cambio…' },
  leyendo: { word: 'Leyendo', lead: 'design-system/v3/dock.css', mood: 'working', tone: 'working', chip: 'Trabajando', line: 'Read design-system/v3/dock.css' },
  buscando: { word: 'Buscando', lead: '«--dock-h» en src/', mood: 'working', tone: 'working', chip: 'Trabajando', line: 'Grep «--dock-h» · 14 resultados' },
  escribiendo: { word: 'Escribiendo', lead: 'src/shell.css', mood: 'working', tone: 'working', chip: 'Trabajando', line: 'Edit src/shell.css · +18 −6' },
  delegando: { word: 'Delegando', lead: '2 subagentes', mood: 'working', tone: 'working', chip: 'Trabajando', line: 'Encargo a 2 subagentes: pruebas y capturas' },
  termino: { word: 'Terminó', lead: '6 archivos · 36 pruebas', mood: 'calm', tone: 'success', chip: 'Lista', line: '✔ 36 pruebas · 6 archivos cambiados' },
  fallo: { word: 'Falló', lead: '2 pruebas en rojo', mood: 'unsure', tone: 'danger', chip: 'Bloqueada', line: '✖ npm test · 2 pruebas en rojo' },
  idle: { word: 'En reposo', lead: 'sin actividad hace 20 min', mood: 'asleep', tone: 'idle', chip: 'En reposo', line: 'Sin actividad hace 20 min.' },
};
const VERB_OPTIONS = Object.entries(VERBS).map(([value, v]) => ({ value, label: v.word }));
const TODAY_WORD = { calm: 'Todo en orden', working: '1 en curso', grin: '1 te necesita', unsure: 'Dato desactualizado', asleep: 'Sin conexión' };
const TURN = [[0, 'pensando'], [2600, 'leyendo'], [5800, 'buscando'], [8400, 'escribiendo'], [12600, 'delegando'], [17400, 'termino']];
const PANELS = [
  { id: 'a', title: 'Migrar tipografía a Geist', ask: 'Pide permiso para escribir en src/shell.css' },
  { id: 'b', title: 'Refinar primitivas v3' },
  { id: 'c', title: 'Resolver conflicto de ramas', ask: 'Pregunta qué versión conservar' },
];
const NEED_OPTIONS = [{ value: 'nadie', label: 'Nadie' }, { value: 'a', label: 'La sesión de la izquierda' }, { value: 'c', label: 'La sesión de la derecha' }];
const NOTICE_OPTIONS = [{ value: 'mira', label: 'Echa un vistazo' }, { value: 'llama', label: 'Te llama' }, { value: 'nada', label: 'No cambia' }];
const LABEL_OPTIONS = [{ value: 'cuando', label: 'Solo si pasa algo' }, { value: 'siempre', label: 'Siempre' }];
const PLACE_OPTIONS = [{ value: 'lado', label: 'A la derecha de la barra' }, { value: 'sobre', label: 'Sobre el dock' }, { value: 'dentro', label: 'Dentro del dock' }];

function Chip({ tone, children }) {
  return <span className="ds-chip"><span className="ds-dot" data-tone={tone} aria-hidden="true" />{children}</span>;
}

function Scene({ verb, need, notice, label, place, hidden, located, onLocate, onAllow, onState }) {
  const stage = useRef(null), face = useRef(null), panels = useRef({});
  const [gaze, setGaze] = useState(null);
  const [cue, setCue] = useState(null);
  const wasHidden = useRef(hidden);
  // La mirada apunta al panel que te necesita: vector del dock al centro del panel.
  useLayoutEffect(() => {
    const from = face.current?.getBoundingClientRect(), to = panels.current[need]?.getBoundingClientRect();
    if (!from || !to) { setGaze(null); return; }
    const dx = to.left + to.width / 2 - (from.left + from.width / 2), dy = to.top + to.height / 2 - (from.top + from.height / 2), len = Math.hypot(dx, dy) || 1;
    setGaze([dx / len * .5, dy / len * .35]);
  }, [need, place]);
  useEffect(() => {
    if (wasHidden.current === hidden) return;
    wasHidden.current = hidden;
    setCue({ name: hidden ? 'esconde' : 'sale' });
  }, [hidden]);
  const v = VERBS[verb], asking = PANELS.find(p => p.id === need);
  // «llama»: Titi cambia a su estado «necesita». «mira» y «nada»: sigue con lo suyo y el dock lleva la cuenta.
  const calls = need && notice === 'llama', quiet = need && !calls;
  const state = calls ? 'necesita' : verb;
  // En reposo el dock calla: sin «Todo en orden». El texto aparece solo cuando hay algo que decir.
  const silent = label === 'cuando' && !calls && (verb === 'esperando' || verb === 'idle');
  const hasStatus = place === 'dentro' || !silent || quiet;
  const word = calls ? 'Te necesita' : v.word, lead = calls ? `${asking.ask} · ${asking.title}` : v.lead;
  const titi = <span ref={face} className="v3t-face" data-place={place} data-hidden={hidden || undefined}><Titi state={state} gaze={calls ? gaze : null} glance={quiet && notice === 'mira' ? gaze : null} cue={cue} size={place === 'dentro' ? 27 : 36} onState={onState} /></span>;
  return <div ref={stage} className="v3t-stage" data-hidden={hidden || undefined}>
    {PANELS.map(p => {
      const needs = need === p.id, own = p.id === 'b';
      const tone = needs ? 'attention' : own ? v.tone : 'idle', chip = needs ? 'Te necesita' : own ? v.chip : 'En reposo';
      return <article key={p.id} ref={el => { panels.current[p.id] = el; }} className="v3t-panel" data-slot={p.id} data-state={tone} data-located={located === p.id || undefined}>
        <header><h3>{p.title}</h3><Chip tone={tone}>{chip}</Chip></header>
        <p className="v3t-line">{needs ? p.ask : own ? v.line : 'Sin actividad.'}</p>
        {needs && <div className="v3t-ask"><button type="button" className="ds-btn ds-btn--primary ds-btn--sm" onClick={onAllow}><Check aria-hidden="true" />Permitir</button><button type="button" className="ds-btn ds-btn--secondary ds-btn--sm" onClick={onAllow}>Denegar</button></div>}
      </article>;
    })}
    <div className="v3t-dockwrap" data-place={place}>
      {place !== 'dentro' && titi}
      <div className="ds-bar ds-dock" role="toolbar" aria-label="Crear y atender">
        {hasStatus && <><button type="button" className="ds-btn ds-btn--ghost ds-dock-status v3t-status" data-silent={silent || undefined} data-state={calls ? 'attention' : v.tone} data-place={place} aria-label={need ? `Ir a ${asking.title}: ${asking.ask}` : `${word}${lead ? `: ${lead}` : ''}`} onClick={() => need && onLocate(need)}>
          {place === 'dentro' && titi}
          {!silent && <span className="ds-dock-word">{word}</span>}
          {!silent && lead && <span className="ds-dock-lead" aria-hidden="true">{lead}</span>}
          {quiet && <span className="v3t-need" aria-hidden="true"><i className="ds-dot" data-tone="attention" />1</span>}
        </button>
        <i className="ds-bar-sep" aria-hidden="true" /></>}
        <button type="button" className="ds-btn ds-btn--primary"><Plus aria-hidden="true" />Nueva sesión</button>
      </div>
    </div>
  </div>;
}

/* ---------- Tres niveles ---------- */

function Hero() {
  const box = useRef(null);
  const [gaze, setGaze] = useState(null);
  const follow = event => {
    const r = box.current.querySelector('canvas').getBoundingClientRect();
    const dx = event.clientX - (r.left + r.width / 2), dy = event.clientY - (r.top + r.height / 2);
    setGaze([clamp(dx / 240, -.5, .5), clamp(dy / 240, -.35, .35)]);
  };
  return <div ref={box} className="v3t-hero" onPointerMove={follow} onPointerLeave={() => setGaze(null)}>
    <Titi state="esperando" gaze={gaze} size={72} />
    <strong>Lienzo vacío</strong>
    <p>Crea una sesión y Titi se va al dock a trabajar contigo.</p>
    <button type="button" className="ds-btn ds-btn--primary"><Plus aria-hidden="true" />Nueva sesión</button>
  </div>;
}

const THREAD = [
  ['claude', 'Claude', 'Editó src/shell.css', '+18 −6'],
  ['titi', 'Phantom', 'Registró el encargo 8f2c-41ab', '2 subagentes'],
  ['codex', 'Codex', 'Ejecutó npm test', '36 pruebas'],
  ['titi', 'Phantom', 'Pide permiso para integrar en main', 'ahora'],
];
function Thread() {
  return <ul className="v3t-thread" aria-label="Hilo de ejemplo">{THREAD.map(([who, name, what, meta]) => <li key={what}>
    <span className="v3t-mark" aria-hidden="true">{who === 'titi' ? <Titi still size={18} /> : who === 'claude' ? <ClaudeGlyph size={14} /> : <CodexGlyph size={14} />}</span>
    <b>{name}</b><span>{what}</span><small>{meta}</small>
  </li>)}</ul>;
}

const TRAY = [['esperando', 'En orden'], ['pensando', 'Trabajando'], ['necesita', 'Te necesita']];
function Outside() {
  return <div className="v3t-outside">
    <ul className="v3t-tray" aria-label="Icono de bandeja por estado">{TRAY.map(([state, label]) => <li key={state}><span className="v3t-tray-icon"><Titi still state={state} size={18} /></span><small>{label}</small></li>)}</ul>
    <div className="v3t-toast" role="img" aria-label="Notificación del sistema con la cara de Titi">
      <span className="v3t-toast-face"><Titi still state="necesita" size={36} /></span>
      <div><b>Migrar tipografía a Geist te necesita</b><p>Pide permiso para escribir en src/shell.css</p></div>
    </div>
  </div>;
}

/* ---------- Momentos: gestos de una vez ---------- */

const MOMENTS = [
  ['Encargo terminado', { state: 'termino' }, 'termino'],
  ['Algo falló', { state: 'fallo' }, 'fallo'],
  ['Permiso concedido', { cue: 'asiente' }, 'asiente'],
  ['Encargo lanzado', { cue: 'encarga' }, 'encarga'],
  ['Entra en Concentración', { cue: 'esconde' }, null],
  ['Sale de Concentración', { cue: 'sale' }, 'sale'],
];
function Moments() {
  const [state, setState] = useState('esperando');
  const [cue, setCue] = useState(null);
  const fire = action => {
    if (action.state) { setCue(null); setState(action.state); } else { setState('esperando'); setCue({ name: action.cue }); }
  };
  return <div className="v3t-moments">
    <div className="v3t-moments-stage"><Titi state={state} cue={cue} size={72} onState={key => { if (key === 'esperando') setState('esperando'); }} /></div>
    <div className="v3t-moments-list">
      {MOMENTS.map(([label, action, act]) => <button key={label} type="button" className="ds-btn ds-btn--secondary ds-btn--sm" onClick={() => fire(action)}>{label}{act && <small>{ACT[act].dur.toFixed(1)} s</small>}</button>)}
      <button type="button" className="ds-btn ds-btn--ghost ds-btn--sm" onClick={() => fire({ state: 'esperando' })}>Volver a reposo</button>
    </div>
  </div>;
}

/* ---------- Página ---------- */

const CHANGES = [
  'En reposo el dock no dice nada: sin «Todo en orden». Titi tranquilo ya es esa señal, y el texto aparece solo cuando pasa algo.',
  'El dock dice qué hace el agente con un verbo y su destino: leyendo, buscando, escribiendo, delegando. Ya está en producción (titi-voice.mjs); antes todo era el mismo «trabajando».',
  'Cuando una sesión te necesita, Titi no interrumpe: sigue con lo suyo y le echa un vistazo de vez en cuando. Pulsar el estado te lleva a ella. «Te llama» y «No cambia» quedan como variantes para comparar.',
  'Terminar, fallar y aprobar son gestos de una vez; después vuelve a reposo.',
  'En Concentración Titi se esconde tras el dock en vez de atenuarse al 12 %. Ya está en producción.',
  'Titi firma lo que hace Phantom en el hilo. Claude y Codex conservan su marca: son el motor.',
  'Fuera de la ventana: bandeja y notificaciones con su cara y ojos ámbar cuando te necesita.',
];
const RULES = [
  'Una sola mascota animada por escena: la del dock (o la del lienzo vacío, nunca las dos).',
  'En filas y bandeja, glifo quieto de 18 px: sin rig animado por fila.',
  'Sin bucles en reposo. Con movimiento reducido se dibuja un solo cuadro por estado.',
  'Titi nunca insiste: el vistazo no lleva gesto, sonido ni color. En la variante «Te llama» el recordatorio tiene tope de tres toques (ya está en el rig).',
  'Mismo rig de producción (src/components/titi): no hay segunda mascota ni assets nuevos.',
  'El color sigue reservado al estado: solo los ojos pasan a ámbar.',
];

export function TitiPage({ dir = 'a' }) {
  const [verb, setVerb] = useState('esperando');
  const [need, setNeed] = useState('nadie');
  const [place, setPlace] = useState('lado');
  const [notice, setNotice] = useState('mira');
  const [label, setLabel] = useState('cuando');
  const [hidden, setHidden] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [located, setLocated] = useState(null);
  useEffect(() => {
    if (!playing) return undefined;
    const timers = TURN.map(([ms, key]) => setTimeout(() => setVerb(key), ms));
    timers.push(setTimeout(() => setPlaying(false), 20200));
    return () => timers.forEach(clearTimeout);
  }, [playing]);
  const active = need === 'nadie' ? null : need;
  const mood = active ? 'grin' : VERBS[verb].mood;
  const noticeNote = { mira: 'Titi sigue con lo suyo y cada 7 s mira un momento hacia la sesión. La cuenta va en el dock.', llama: 'Titi deja lo que hace: ojos ámbar, gesto de llamada y mirada fija en la sesión.', nada: 'Titi no reacciona. Solo el punto ámbar y la cuenta en el dock.' }[notice];
  const pick = key => { setPlaying(false); setVerb(key); };
  const choose = value => { setNeed(value); setLocated(null); };
  return <div className="v3sp v3t" data-v3={dir}>
    <div className="v3sp-bar">
      <h1 className="v3sp-title">Titi · la voz de Phantom</h1>
      <div className="v3sp-ctl"><span className="v3sp-ctl-label">El agente está</span><Select aria-label="El agente está" size="sm" searchable={false} value={verb} onChange={pick} options={VERB_OPTIONS} /></div>
      <div className="v3sp-ctl"><span className="v3sp-ctl-label">Te necesita</span><Select aria-label="Te necesita" size="sm" value={need} onChange={choose} options={NEED_OPTIONS} /></div>
      <div className="v3sp-ctl"><span className="v3sp-ctl-label">Cuando te necesitan</span><Select aria-label="Cuando te necesitan" size="sm" value={notice} onChange={setNotice} options={NOTICE_OPTIONS} /></div>
      <div className="v3sp-ctl"><span className="v3sp-ctl-label">Texto del dock</span><Select aria-label="Texto del dock" size="sm" value={label} onChange={setLabel} options={LABEL_OPTIONS} /></div>
      <div className="v3sp-ctl"><span className="v3sp-ctl-label">Lugar de Titi</span><Select aria-label="Lugar de Titi" size="sm" value={place} onChange={setPlace} options={PLACE_OPTIONS} /></div>
      <button type="button" className="ds-btn ds-btn--secondary ds-btn--sm" aria-pressed={playing} onClick={() => { setNeed('nadie'); setPlaying(v => !v); }}>{playing ? <Square aria-hidden="true" /> : <Play aria-hidden="true" />}{playing ? 'Detener' : 'Reproducir un turno'}</button>
      <button type="button" className="ds-btn ds-btn--secondary ds-btn--sm" aria-pressed={hidden} onClick={() => setHidden(v => !v)}>Concentración</button>
      <p className="v3sp-notes"><span>Datos <b>SYNTHETIC</b>.</span><span>En producción desde 2026-12-01: Titi fuera del dock (36 px), dock callado en reposo, verbo y destino (titi-voice.mjs) y Concentración que lo esconde. Pendiente: bandeja y notificaciones con su cara, y «Te llama».</span><span>Usa el rig de producción con sus estados ya dibujados.</span></p>
    </div>

    <section className="v3t-row">
      <header className="v3sp-col-head">Antes <small>el Titi anterior a la voz de Phantom · 5 moods en src/components/TitiGhost.jsx</small></header>
      <div className="v3t-today">
        <span className="v3t-today-face"><PhantomFace mood={mood} size={36} /></span>
        <div><b>{TODAY_WORD[mood]}</b><p>mood «{mood}». Leer, buscar, escribir y delegar se ven igual; terminar no se distingue del reposo.</p></div>
      </div>
    </section>

    <section className="v3t-row">
      <header className="v3sp-col-head">Producción y variantes <small>Titi hace lo que hace el agente (en producción: «Te necesita» es el punto ámbar y la cuenta; «Mira» y «Te llama» siguen siendo variantes de comparación). Cuando te necesitan: {noticeNote}</small></header>
      <Scene verb={verb} need={active} notice={notice} label={label} place={place} hidden={hidden} located={located} onLocate={setLocated} onAllow={() => choose('nadie')} onState={key => { if (key === 'esperando') setVerb(current => (current === 'termino' ? 'esperando' : current)); }} />
    </section>

    <section className="v3t-row">
      <header className="v3sp-col-head">Tres niveles <small>mascota, glifo y marca</small></header>
      <div className="v3t-levels">
        <article><header className="v3sp-cell-head">Mascota<small>Una por escena, animada. Mueve el cursor: te sigue con la mirada.</small></header><Hero /></article>
        <article><header className="v3sp-cell-head">Glifo<small>Quieto, 18 px. Firma lo que hace Phantom; el motor conserva su marca.</small></header><Thread /></article>
        <article><header className="v3sp-cell-head">Marca<small>Fuera de la ventana: bandeja y notificaciones.</small></header><Outside /></article>
      </div>
    </section>

    <section className="v3t-row">
      <header className="v3sp-col-head">Momentos <small>gestos de una vez; después vuelve a reposo</small></header>
      <Moments />
    </section>

    <div className="v3t-reads">
      <div><h2 className="v3sp-h">Qué cambia</h2><ul className="v3sp-list">{CHANGES.map(item => <li key={item}>{item}</li>)}</ul></div>
      <div><h2 className="v3sp-h">Reglas que respeta</h2><ul className="v3sp-list">{RULES.map(item => <li key={item}>{item}</li>)}</ul></div>
    </div>
  </div>;
}

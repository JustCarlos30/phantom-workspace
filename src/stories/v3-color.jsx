import React, { useLayoutEffect, useRef, useState } from 'react';
import { ArrowUp, Check, Circle, CircleDot, FileText, GitBranch, Inbox, Pencil, Plus, Search, TriangleAlert } from 'lucide-react';
import '../../design-system/v3/tokens.css';
import '../../design-system/v3/primitives.css';
import '../../design-system/v3/sidebar-page.css';
import '../../design-system/v3/color.css';
import { ProviderGlyph, PhantomFace } from '../components/Glyphs';
import { Select } from './v3-select';

/* Propuesta: devolverle color al v3 sin perder el oficio. No toca producción.
   Una misma escena (SYNTHETIC) en cuatro dosis; solo cambian tokens --k-. */

const DOSES = [
  ['0', 'Hoy', 'El v3 actual: color solo en el estado.'],
  ['1', 'Contenido', 'El color llega con lo que el agente produce: cambios, código, enlaces y la marca de cada motor. El marco sigue gris.'],
  ['2', 'Identidad', 'Además, el acento del proyecto marca dónde estás: su marca, la fila seleccionada, el foco, el progreso y Titi.'],
  ['3', 'Atmósfera', 'Además, el acento sale al marco: lavado del lienzo, estados con tinte, aro del panel y botón primario. Es el límite; más allá vuelve el ruido.'],
];
const ACCENTS = [['azul', 'Azul'], ['violeta', 'Violeta'], ['terracota', 'Terracota'], ['verde', 'Verde'], ['turquesa', 'Turquesa'], ['rosa', 'Rosa'], ['marfil', 'Marfil (hoy)']].map(([value, label]) => ({ value, label }));
const HUES = ['rojo', 'terracota', 'ambar', 'lima', 'verde', 'turquesa', 'azul', 'violeta', 'rosa'];
const HUE_NAME = { ambar: 'ámbar' };

const TONE = { working: ['Trabajando', '--ds-state-working'], attention: ['Te necesita', '--ds-state-attention'], done: ['Lista', '--ds-state-done'], idle: ['En reposo', '--ds-state-idle'] };
const GROUPS = [
  ['Te necesitan', [{ p: 'claude', t: 'Resolver conflicto de ramas', tone: 'attention', time: '2 min', reason: 'Pregunta qué versión conservar' }]],
  ['Trabajando', [{ p: 'claude', t: 'Migrar tipografía a Geist', tone: 'working', time: '14 min', current: true }, { p: 'codex', t: 'Pruebas del desplegable', tone: 'working', time: '6 min' }]],
  ['En reposo', [{ p: 'claude', t: 'Auditar contraste AA', tone: 'idle', time: '1 h' }, { p: 'shell', t: 'npm run storybook', tone: 'idle', time: '3 h' }]],
];
const PROJECTS = [['H', 'harness-engineer', 'terracota', 2], ['T', 'titi-rig', 'verde', 0], ['D', 'docs-publicos', 'violeta', 1]];
const LIMITS = [['Claude', 71], ['Codex', 23]];
const DIFF = [
  [12, '', '.app-shell {'],
  [13, 'del', '  font-family: "Inter", system-ui, sans-serif;'],
  [14, 'del', '  font-size: 10px;'],
  [13, 'add', '  font-family: var(--sans);'],
  [14, 'add', '  font: var(--t-body);'],
  [15, 'add', '  font-feature-settings: "ss01";'],
  [16, '', '}'],
];
const PLAN = [['done', 'Empaquetar Geist y Geist Mono'], ['done', 'Cambiar --sans en los tokens'], ['now', 'Subir los textos por debajo de 11 px'], ['todo', 'Capturas de antes y después']];
const FILES = [['M', 'src/shell.css', 18, 6], ['M', 'design-system/v3/tokens.css', 9, 2], ['A', 'assets/fonts/Geist-Variable.woff2', null, null], ['D', 'src/legacy-type.css', 0, 41], ['M', 'test/design-tokens.test.mjs', 12, 3]];
const KIND = { M: 'Modificado', A: 'Nuevo', D: 'Eliminado' };
const CODE = [
  [['c', '// Ningún texto del shell baja de 11 px']],
  [['k', 'export const '], ['', 'MIN_TEXT = '], ['n', '11'], ['', ';']],
  [['k', 'function '], ['f', 'clampText'], ['', '(size, unit = '], ['s', "'px'"], ['', ') {']],
  [['k', '  return '], ['', '`${Math.'], ['f', 'max'], ['', '(MIN_TEXT, size)}${unit}`;']],
  [['', '}']],
];

const ROLES = [
  ['Estado', 'Punto, icono o palabra de estado. Ya es así en el v3; no cambia.', 'Siempre', 0],
  ['Cambios', 'Líneas añadidas y quitadas, sus cuentas (+18 −6) y la letra del archivo (M, A, D). Siempre con signo o letra además del color.', 'Contenido', 1],
  ['Código', 'Cuatro tintas de sintaxis de la misma familia; comentarios y puntuación en gris.', 'Contenido', 1],
  ['Enlaces', 'Enlaces y archivos citados en la prosa, subrayados.', 'Contenido', 1],
  ['Motores', 'Cada motor conserva el color de su marca, solo en su glifo.', 'Contenido', 1],
  ['Proyecto', 'Un acento por proyecto: su marca, la fila seleccionada, el foco, la barra de progreso y Titi.', 'Identidad', 2],
  ['Temperatura', 'Los grises llevan entre 2 y 5 % del acento. No se nota como color; se nota que no es gris muerto.', 'Identidad · opcional', 2],
  ['Marco', 'Lavado del lienzo, estados con tinte, aro del panel seleccionado y primario con el acento.', 'Atmósfera', 3],
];
const WHY = [
  'Una sola familia: los nueve tonos comparten claridad y saturación (OKLCH 0,76 / 0,13). Ninguno grita más que otro.',
  'El color lo trae el contenido. Bordes, cabeceras y fondos de panel siguen grises.',
  'Tinte, no pintura: un fondo de color nunca pasa del 13 % del tono y el texto encima sigue en tinta.',
  'Sin degradados de adorno, brillos ni sombras de color.',
  'Un solo acento por proyecto. El resto de los tonos significa algo: estado, cambio o sintaxis.',
  'El color nunca va solo: lo acompaña un signo, una letra o una palabra.',
];
const KEEPS = [
  'Superficies, borde de 1 px, radios, Geist y la escala de texto del v3.',
  'El primario claro (salvo en Atmósfera).',
  'Los cuatro colores de estado y su regla: punto, icono o palabra.',
  'Producción: esta página solo propone. Los tokens --k- viven en design-system/v3/color.css.',
  'Pendiente si se aprueba: afinar el lima de «Trabajando» (#c6f135) a la familia; hoy satura bastante más que el resto.',
];

const lum = hex => { const v = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(x => (x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4)); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)]; return ((Math.max(x, y) + .05) / (Math.min(x, y) + .05)).toFixed(1).replace('.', ','); };

function Dot({ tone }) { return <span className="ds-dot" data-tone={tone === 'done' ? 'success' : tone} aria-hidden="true" />; }
function Glyph({ provider }) { return <span className="v3k-glyph" data-provider={provider}><ProviderGlyph provider={provider} size={14} /></span>; }
function Counts({ add, del }) { return <>{add ? <span className="v3k-add v3k-num">+{add}</span> : <span />}{del ? <span className="v3k-del v3k-num">−{del}</span> : <span />}</>; }

function Rail() {
  return <aside className="v3k-rail" aria-label="Sesiones">
    <div className="v3k-head"><span className="v3k-mark" aria-hidden="true">PW</span><div><b>phantom-workspace</b><small>Sistema v3</small></div></div>
    <div className="v3k-list">
      <ul>
        <li className="v3k-item"><Search aria-hidden="true" /><span className="v3k-item-title">Buscar</span></li>
        <li className="v3k-item"><Inbox aria-hidden="true" /><span className="v3k-item-title">Bandeja</span><span className="v3k-count v3k-num" aria-label="2 pendientes">2</span></li>
      </ul>
      {GROUPS.map(([name, rows]) => <section className="v3k-group" key={name}>
        <h3>{name}</h3>
        <ul>{rows.map(row => <li className="v3k-item" key={row.t} data-tone={row.tone} aria-current={row.current ? 'true' : undefined}>
          <Glyph provider={row.p} /><span className="v3k-item-title">{row.t}</span>
          {row.tone === 'attention' ? <Dot tone="attention" /> : <span className="v3k-item-meta">{row.time}</span>}
          {row.reason && <span className="v3k-item-reason">{row.reason}</span>}
        </li>)}</ul>
      </section>)}
      <section className="v3k-group">
        <h3>Otros proyectos</h3>
        <ul>{PROJECTS.map(([initial, name, hue, need]) => <li className="v3k-item" key={name} data-tone="idle">
          <span className="v3k-mark" data-size="sm" aria-hidden="true" style={{ '--k-proj': `var(--k-${hue})`, '--k-proj-ink': `var(--k-${hue}-ink)` }}>{initial}</span>
          <span className="v3k-item-title">{name}</span>{need > 0 && <span className="v3k-item-meta">{need}</span>}
        </li>)}</ul>
      </section>
    </div>
    <div className="v3k-foot">
      {LIMITS.map(([name, pct]) => <div className="v3k-limit" key={name} data-level={pct >= 70 ? 'high' : 'ok'}><span>{name}</span><span className="v3k-track"><i style={{ width: `${pct}%` }} /></span><span className="v3k-num">{pct} %</span></div>)}
      <div className="v3k-host"><Dot tone="done" />Conectado</div>
    </div>
  </aside>;
}

function State({ tone }) {
  const [word, token] = TONE[tone];
  return <span className="v3k-state" style={{ '--k-state': `var(${token})` }}><Dot tone={tone} />{word}</span>;
}

function Session() {
  return <article className="v3k-panel" data-selected="">
    <header><Glyph provider="claude" /><h3>Migrar tipografía a Geist</h3><State tone="working" /></header>
    <div className="v3k-body">
      <p className="v3k-user">Cambia la tipografía del shell a Geist y revisa que nada baje de 11 px.</p>
      <p className="v3k-prose">Geist ya está empaquetada en <code>assets/fonts</code>. Cambio <code>--sans</code> en los tokens y subo los tamaños que quedan por debajo; las reglas están en <a href="#reglas" onClick={e => e.preventDefault()}>docs/design-system-v3.md</a>.</p>
      <ul className="v3k-tools">
        <li className="v3k-tool"><FileText aria-hidden="true" /><b>Read</b><span>design-system/v3/tokens.css</span></li>
        <li className="v3k-tool"><Search aria-hidden="true" /><b>Grep</b><span>«font-size: 10px» · 14 resultados</span></li>
        <li className="v3k-tool"><Pencil aria-hidden="true" /><b>Edit</b><span>src/shell.css</span><Counts add={18} del={6} /></li>
      </ul>
      <div className="v3k-diff">
        <header><span>src/shell.css</span><Counts add={3} del={2} /></header>
        <ol>{DIFF.map(([n, op, text], i) => <li key={i} data-op={op || undefined}><span>{n}</span><span>{op === 'add' ? '+' : op === 'del' ? '−' : ''}</span><span>{text}</span></li>)}</ol>
      </div>
      <div className="v3k-plan">
        <header><b>Plan</b><span className="v3k-track"><i style={{ width: '50%' }} /></span><span className="v3k-num">2/4</span></header>
        <ul>{PLAN.map(([step, text]) => <li key={text} data-step={step}>{step === 'done' ? <Check aria-hidden="true" /> : step === 'now' ? <CircleDot aria-hidden="true" /> : <Circle aria-hidden="true" />}{text}</li>)}</ul>
      </div>
    </div>
    <div className="v3k-composer"><span>Responder a Claude…</span><span>Opus 5.5</span><button type="button" className="ds-btn ds-btn--primary ds-btn--sm ds-btn--icon" aria-label="Enviar"><ArrowUp aria-hidden="true" /></button></div>
  </article>;
}

function Changes() {
  return <article className="v3k-panel" data-slot="changes">
    <header><h3>Cambios</h3><span className="v3k-branch"><GitBranch aria-hidden="true" />feat/geist</span></header>
    <div className="v3k-body">
      <ul className="v3k-files">{FILES.map(([kind, path, add, del]) => <li key={path}>
        <span className="v3k-letter" data-kind={kind} title={KIND[kind]}>{kind}</span><bdi>{path}</bdi><Counts add={add} del={del} />
      </li>)}</ul>
      <pre className="v3k-code">{CODE.map((line, i) => <React.Fragment key={i}>{line.map(([t, text], j) => <span key={j} data-t={t || undefined}>{text}</span>)}{'\n'}</React.Fragment>)}</pre>
      <ul className="v3k-checks">
        <li data-tone="done"><Check aria-hidden="true" /><b>36 pruebas</b>tokens e inventario</li>
        <li data-tone="attention"><TriangleAlert aria-hidden="true" /><b>1 captura</b>por revisar</li>
      </ul>
    </div>
    <div className="v3k-actions"><button type="button" className="ds-btn ds-btn--primary ds-btn--sm">Incorporar a main</button><button type="button" className="ds-btn ds-btn--secondary ds-btn--sm">Ver diff</button></div>
  </article>;
}

function Palette() {
  const ref = useRef(null);
  const [hex, setHex] = useState({});
  useLayoutEffect(() => {
    const css = getComputedStyle(ref.current);
    setHex(Object.fromEntries(HUES.map(h => [h, [css.getPropertyValue(`--k-${h}`).trim(), css.getPropertyValue(`--k-${h}-ink`).trim()]])));
  }, []);
  return <div ref={ref} className="v3k-palette">{HUES.map(h => {
    const [solid, ink] = hex[h] || [];
    return <div className="v3k-hue" key={h} style={{ '--h': `var(--k-${h})`, '--h-ink': `var(--k-${h}-ink)` }}>
      <div className="v3k-hue-chips" aria-hidden="true"><span /><span>Aa</span><span /></div>
      <div><b>{HUE_NAME[h] || h}</b>{solid && <><code>{solid} · {ratio(solid, '#141414')}:1</code><code>{ink} · {ratio(ink, '#141414')}:1</code></>}</div>
    </div>;
  })}</div>;
}

export function ColorPage({ dir = 'a' }) {
  const [dose, setDose] = useState('2');
  const [accent, setAccent] = useState('azul');
  const [temp, setTemp] = useState(true);
  const level = Number(dose);
  return <div className="v3sp v3k" data-v3={dir} data-dose={dose} data-accent={accent} data-temp={temp ? 'on' : 'off'}>
    <div className="v3sp-bar">
      <h1 className="v3sp-title">Color · con oficio</h1>
      <div className="v3sp-ctl"><span className="v3sp-ctl-label" id="v3k-dose">Dosis de color</span>
        <div className="ds-seg" role="radiogroup" aria-labelledby="v3k-dose">{DOSES.map(([value, label]) => <button key={value} type="button" role="radio" aria-checked={dose === value} onClick={() => setDose(value)}>{label}</button>)}</div>
      </div>
      <div className="v3sp-ctl"><span className="v3sp-ctl-label">Acento del proyecto</span><Select aria-label="Acento del proyecto" size="sm" searchable={false} disabled={level < 2} value={accent} onChange={setAccent} options={ACCENTS} /></div>
      <button type="button" className="ds-btn ds-btn--secondary ds-btn--sm" aria-pressed={temp && level >= 2} disabled={level < 2} onClick={() => setTemp(v => !v)}>Grises con temperatura</button>
      <p className="v3sp-notes"><span>Datos <b>SYNTHETIC</b>.</span><span>Propuesta: no cambia producción.</span><span>La misma escena en las cuatro dosis; solo cambian tokens.</span></p>
    </div>

    <section className="v3k-row">
      <header className="v3sp-col-head">{DOSES[level][1]} <small>{DOSES[level][2]}</small></header>
      <div className="v3k-stage">
        <Rail />
        <div className="v3k-canvas">
          <Session />
          <Changes />
          <div className="v3k-dock"><PhantomFace key={`${dose}-${accent}`} mood="working" size={28} /><span><b>2 trabajando</b> · 1 te necesita</span><button type="button" className="ds-btn ds-btn--secondary ds-btn--sm"><Plus aria-hidden="true" />Nueva sesión</button></div>
        </div>
      </div>
    </section>

    <section className="v3k-row">
      <header className="v3sp-col-head">Dónde vive el color <small>cada color tiene un trabajo; en gris, lo que la dosis elegida deja apagado</small></header>
      <table className="v3k-roles">
        <thead><tr><th scope="col">Rol</th><th scope="col">Dónde aparece</th><th scope="col">Desde</th></tr></thead>
        <tbody>{ROLES.map(([role, where, from, min]) => <tr key={role} data-off={level < min ? '' : undefined}><td>{role}</td><td>{where}</td><td>{from}</td></tr>)}</tbody>
      </table>
    </section>

    <section className="v3k-row">
      <header className="v3sp-col-head">Paleta calibrada <small>relleno · palabra · tinte al 13 %. Contraste sobre la superficie #141414</small></header>
      <Palette />
    </section>

    <div className="v3t-reads">
      <div><h2 className="v3sp-h">Por qué no se ve genérico</h2><ul className="v3sp-list">{WHY.map(item => <li key={item}>{item}</li>)}</ul></div>
      <div><h2 className="v3sp-h">Qué no cambia</h2><ul className="v3sp-list">{KEEPS.map(item => <li key={item}>{item}</li>)}</ul></div>
    </div>
  </div>;
}

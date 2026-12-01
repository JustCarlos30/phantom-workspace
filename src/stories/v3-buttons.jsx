import React, { useLayoutEffect, useRef, useState } from 'react';
import { GitMerge, LoaderCircle, Plus, RefreshCw, Trash2 } from 'lucide-react';
import '../../design-system/v3/tokens.css';
import '../../design-system/v3/primitives.css';
import '../../design-system/v3/sidebar-page.css';
import '../../design-system/v3/buttons-page.css';

/* ---------- Hoy: las recetas de botón de producción ----------
   Cada fila usa las clases reales, tal como las escribe su pantalla. */
const FAMILIES = [
  ['.button', 'canvas-ui.css', 'button primary', 'button'],
  ['.tw-button', 'tools.css', 'tw-button tw-primary', 'tw-button'],
  ['.br-button', 'branches.css', 'br-button is-primary', 'br-button'],
  ['.inc-button', 'incorporaciones.css', 'inc-button is-primary', 'inc-button'],
  ['.fh-button', 'incorporaciones.css', 'fh-button is-primary', 'fh-button'],
  ['.rp-button', 'repository.css', 'rp-button is-primary', 'rp-button'],
  ['.st-btn', 'settings.css', 'st-btn is-primary', 'st-btn'],
  ['.oh-action', 'orchestrator-hub.css', 'oh-action is-primary', 'oh-action'],
];
const V3 = ['.ds-btn', 'design-system/v3/primitives.css', 'ds-btn ds-btn--primary', 'ds-btn ds-btn--secondary'];

const round = n => Math.round(n * 10) / 10;
function read(el) {
  if (!el) return null;
  const s = getComputedStyle(el);
  const radius = parseFloat(s.borderTopLeftRadius);
  return { height: Math.round(el.getBoundingClientRect().height), radius: radius >= el.getBoundingClientRect().height / 2 ? 'píldora' : `${round(radius)}`, weight: s.fontWeight, size: `${round(parseFloat(s.fontSize))}`, pad: `${round(parseFloat(s.paddingLeft) + parseFloat(s.borderLeftWidth))}` };
}
const distinct = (rows, key) => [...new Set(rows.filter(Boolean).map(r => r[key]))];

function FamilyRow({ family: [name, sheet, primary, secondary], data, v3 = false, dir }) {
  return <tr className={v3 ? 'v3bt-v3' : undefined} data-v3={v3 ? dir : undefined}>
    <th scope="row"><code>{name}</code><small>{sheet}</small></th>
    <td><button type="button" className={primary} data-sample={name}>Incorporar</button></td>
    <td><button type="button" className={secondary}>Ver cambios</button></td>
    <td className="v3bt-n">{data?.height ?? '—'}</td>
    <td className="v3bt-n">{data?.radius ?? '—'}</td>
    <td className="v3bt-n">{data?.pad ?? '—'}</td>
    <td className="v3bt-n">{data?.size ?? '—'}</td>
    <td className="v3bt-n">{data?.weight ?? '—'}</td>
  </tr>;
}

/* ---------- La misma acción, antes y después ---------- */
const PAIRS = [
  ['Primario', 'La acción principal de la pantalla. Una sola por vista.',
    <button type="button" className="br-button is-primary">Incorporar</button>,
    <button type="button" className="ds-btn ds-btn--primary">Incorporar</button>],
  ['Secundario', 'Acciones al lado del primario.',
    <button type="button" className="button">Ver cambios</button>,
    <button type="button" className="ds-btn ds-btn--secondary">Ver cambios</button>],
  ['Fantasma', 'Acciones de poco peso: no llevan caja hasta pasar el ratón.',
    <button type="button" className="inc-button is-quiet">Descartar</button>,
    <button type="button" className="ds-btn ds-btn--ghost">Descartar</button>],
  ['Peligro', 'Lo que borra o no se puede deshacer.',
    <button type="button" className="tw-button tw-danger"><Trash2 size={16} aria-hidden="true" />Eliminar worktree</button>,
    <button type="button" className="ds-btn ds-btn--danger"><Trash2 size={16} aria-hidden="true" />Eliminar worktree</button>],
  ['Con icono', 'Icono de 16 px delante del texto.',
    <button type="button" className="tw-button"><Plus size={16} aria-hidden="true" />Nueva card</button>,
    <button type="button" className="ds-btn ds-btn--secondary"><Plus size={16} aria-hidden="true" />Nueva card</button>],
  ['Solo icono', 'Desde las barras del lienzo (2026-11-30), .icon-button ya es en producción el cuadrado fantasma de 32 px de v3 (28 px en cabeceras de panel).',
    <button type="button" className="icon-button" aria-label="Actualizar"><RefreshCw size={16} /></button>,
    <button type="button" className="ds-btn ds-btn--ghost ds-btn--icon" aria-label="Actualizar"><RefreshCw size={16} /></button>],
  ['Pequeño', 'Para barras de panel y filas densas.',
    <button type="button" className="br-button is-quiet is-small">Ver rama</button>,
    <button type="button" className="ds-btn ds-btn--secondary ds-btn--sm">Ver rama</button>],
  ['Deshabilitado', 'Hoy cada receta apaga distinto (55 % o 50 %); en v3 siempre 45 % y cursor de prohibido.',
    <><button type="button" className="tw-button tw-primary" disabled>Incorporar</button><button type="button" className="br-button is-primary" disabled>Incorporar</button></>,
    <><button type="button" className="ds-btn ds-btn--primary" disabled>Incorporar</button><button type="button" className="ds-btn ds-btn--secondary" disabled>Ver cambios</button></>],
  ['Cargando', 'Hoy no hay estado propio: cada pantalla cambia el icono a mano. En v3 el botón conserva su ancho y el icono gira.',
    <button type="button" className="button primary" disabled><LoaderCircle size={16} className="spinning" aria-hidden="true" /> Incorporando…</button>,
    <button type="button" className="ds-btn ds-btn--primary" disabled aria-busy="true"><LoaderCircle size={16} className="ds-spin" aria-hidden="true" />Incorporando…</button>],
  ['Foco con teclado', 'Hoy el contorno depende de la pantalla. En v3, siempre borde con el acento y halo suave. Prueba con Tab.',
    <button type="button" className="button">Ver cambios</button>,
    <button type="button" className="ds-btn ds-btn--secondary is-focus">Ver cambios</button>],
];

const WHY = [
  ['Un solo botón en vez de ocho recetas', 'Hoy cada pantalla trae su propio botón (Ramas, Incorporaciones, Repositorio, Configuración, Orquestador…). El mismo «Incorporar» cambia de alto, de forma y de peso según dónde estés.'],
  ['Mismo alto que campos y desplegables', '32 px (28 px en pequeño). Un botón al lado de un campo queda alineado sin ajustes; hoy conviven cinco altos.'],
  ['Radio de 6 px, sin píldoras', 'La píldora se reserva para chips de estado y switches. El botón deja de parecerse a una etiqueta.'],
  ['Cuatro pesos claros', 'Primario (lleno), secundario (caja con borde), fantasma (sin caja) y peligro. Hoy «secundario» es a veces una caja gris, a veces texto suelto.'],
  ['El peligro se reconoce antes de leer', 'Hoy es el mismo botón con el texto en rojo. En v3 lleva fondo y borde propios.'],
  ['Todos los estados definidos', 'Hover, pulsado, foco, deshabilitado y cargando están en la pieza, no en cada pantalla.'],
  ['Cambiar uno cambia todos', 'Con una sola clase, un ajuste de diseño llega a toda la app y deja de hacer falta vigilarlo con tests por archivo.'],
];

export function ButtonsPage({ dir = 'a' }) {
  const table = useRef(null);
  const [rows, setRows] = useState({});
  useLayoutEffect(() => {
    const frame = requestAnimationFrame(() => {
      const next = {};
      for (const el of table.current.querySelectorAll('[data-sample]')) next[el.dataset.sample] = read(el);
      setRows(next);
    });
    return () => cancelAnimationFrame(frame);
  }, [dir]);
  const today = FAMILIES.map(f => rows[f[0]]), after = [rows[V3[0]]];
  const count = (list, key) => { const d = distinct(list, key); return d.length ? `${d.length} (${d.join(' · ')})` : '—'; };
  return <div className="v3sp v3bt">
    <div className="v3sp-bar" data-v3={dir}>
      <h1 className="v3sp-title">Botones · antes y después</h1>
      <p className="v3sp-notes"><span>«Hoy» usa las clases de producción con su CSS; las medidas se leen del navegador.</span><span>La receta v3 ya está en producción (2026-11-30): las ocho clases la comparten y `.icon-button` es el cuadrado fantasma de 32 px. La tabla muestra cuánto se parecen las familias hoy; el primario usa `--primary-ink #0a0a0a` desde «Señal» (2026-12-01).</span></p>
    </div>

    <section className="v3bt-section">
      <h2 className="v3bt-h" data-v3={dir}>Ocho clases de producción para el mismo botón</h2>
      <div className="v3bt-scroll">
        <table ref={table} className="v3bt-table">
          <thead data-v3={dir}><tr><th scope="col">Receta</th><th scope="col">Primario</th><th scope="col">Secundario</th><th scope="col">Alto</th><th scope="col">Radio</th><th scope="col">Relleno</th><th scope="col">Letra</th><th scope="col">Peso</th></tr></thead>
          <tbody>{FAMILIES.map(family => <FamilyRow key={family[0]} family={family} data={rows[family[0]]} />)}</tbody>
          <tbody><FamilyRow family={V3} data={rows[V3[0]]} v3 dir={dir} /></tbody>
        </table>
      </div>
      <dl className="v3bt-sum" data-v3={dir}>
        <div><dt>Altos distintos</dt><dd>{count(today, 'height')}</dd><dd>{count(after, 'height')}</dd></div>
        <div><dt>Radios distintos</dt><dd>{count(today, 'radius')}</dd><dd>{count(after, 'radius')}</dd></div>
        <div><dt>Rellenos laterales</dt><dd>{count(today, 'pad')}</dd><dd>{count(after, 'pad')}</dd></div>
        <div><dt>Tamaños de letra</dt><dd>{count(today, 'size')}</dd><dd>{count(after, 'size')}</dd></div>
        <div><dt>Pesos de letra</dt><dd>{count(today, 'weight')}</dd><dd>{count(after, 'weight')}</dd></div>
      </dl>
      <p className="v3bt-note" data-v3={dir}>Medido sobre el primario de cada receta. Izquierda, hoy; derecha, v3. <code>.icon-button</code> y el primario del dock siguen la misma receta desde las barras del lienzo (2026-11-30).</p>
    </section>

    <section className="v3bt-section">
      <h2 className="v3bt-h" data-v3={dir}>La misma acción, antes y después</h2>
      <div className="v3bt-pairs">
        <div className="v3bt-pair v3bt-pair--head" data-v3={dir}><span /><span>Hoy</span><span>Después</span></div>
        {PAIRS.map(([name, note, before, after]) => <div className="v3bt-pair" key={name}>
          <div className="v3bt-pair-name" data-v3={dir}><strong>{name}</strong><small>{note}</small></div>
          <div className="v3bt-cell">{before}</div>
          <div className="v3bt-cell" data-v3={dir}>{after}</div>
        </div>)}
      </div>
    </section>

    <section className="v3bt-section" data-v3={dir}>
      <h2 className="v3bt-h">Por qué es mejor</h2>
      <dl className="v3bt-why">{WHY.map(([title, body]) => <div key={title}><dt>{title}</dt><dd>{body}</dd></div>)}</dl>
    </section>
  </div>;
}

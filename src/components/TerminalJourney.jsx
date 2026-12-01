import React, { useState } from 'react';
import { Activity, AlertCircle, Bot, ChevronRight, Cpu, Hourglass, WifiOff } from 'lucide-react';
import '../terminal-journey.css';

// Franja de plan bajo la cabecera, a partir de terminalJourney(): rótulo, fase actual con su nota, una marca por fase y el recuento.
// Nada se despliega: cada marca dice su fase, su estado, su encargo y su nota al pasar el cursor.
// La palabra y el tono salen de sessionState (session-state.mjs) y se pintan en la cabecera; aquí quedan para lectores de pantalla.
const MARK_WORD = { done: 'Hecha', running: 'En curso', blocked: 'Bloqueada', failed: 'Falló', pending: 'Pendiente', stopped: 'Detenida' };
const DONE_LINE = { Plan: 'Plan completo', Encargo: 'Encargo completo', Cola: 'Cola completa' };
const SOURCE_LABEL = { subagent: 'Subagente', child: 'Hijo', task: 'Encargo' };

// Lo bloqueado espera (ámbar); si la sesión falló, la misma marca es un fallo (rojo).
const markOf = (phase, tone) => phase.status === 'done' ? 'done' : phase.status === 'current' ? 'running' : phase.status === 'blocked' ? (tone === 'error' ? 'failed' : 'blocked') : phase.status === 'stopped' ? 'stopped' : 'pending';

// «Fase 2 de 4 · Implementar», «Plan completo», «Cancelado» o «Sin empezar».
export function planLine(view) {
  const phases = view?.phases || [];
  if (!phases.length) return '';
  const index = phases.findIndex(phase => phase.current), at = phases[index];
  const done = phases.filter(phase => phase.status === 'done').length;
  return at ? `Fase ${index + 1} de ${phases.length} · ${at.label}` : done === phases.length ? DONE_LINE[view.track || 'Encargo'] : phases.some(phase => phase.status === 'stopped') ? 'Cancelado' : 'Sin empezar';
}

// Una marca por fase y, si se pide, el recuento: la franja, la ficha de lejos y la de muy lejos.
export function JourneyTicks({ view, count = true }) {
  const phases = view?.phases || [];
  if (!phases.length) return null;
  const done = phases.filter(phase => phase.status === 'done').length;
  return <>
    <span className="tj-ticks" role="img" aria-label={`${done} de ${phases.length} fases hechas`}>
      {phases.map(phase => { const mark = markOf(phase, view.tone); return <i key={phase.key} data-s={mark} title={[phase.label, MARK_WORD[mark], phase.taskId, phase.note].filter(Boolean).join(' · ')} />; })}
    </span>
    {count && <span className="tj-count" aria-hidden="true">{done}/{phases.length}</span>}
  </>;
}

export default function TerminalJourney({ view, hideStatus = false }) {
  const phases = view?.phases || [];
  if (!phases.length) return null;
  const { tone, statusLabel } = view;
  const label = view.track || 'Encargo';
  const index = phases.findIndex(phase => phase.current), at = phases[index];
  const line = planLine(view);
  const note = at?.note || view.activity?.warning || '';
  const shown = statusLabel;
  return <section className="tj" data-tone={tone} aria-label={label}>
    <strong className={shown && !hideStatus ? 'tj-status' : 'tj-status tj-sr'} role="status">{shown}</strong>
    <b className="tj-label">{label}</b>
    <span className="tj-current" title={note ? `${line} · ${note}` : line}>{line}{note && <small className="tj-note"> · {note}</small>}</span>
    <JourneyTicks view={view} />
  </section>;
}

// Aviso de panel en una línea: icono, texto que trunca y, si existe, su acción (botones .tj-band-action como hijos).
const BAND_ICON = { offline: WifiOff, error: AlertCircle, attention: AlertCircle, info: Hourglass };
export function SessionBand({ tone = 'info', lead, text, label, children }) {
  const Glyph = BAND_ICON[tone] || Hourglass;
  return <div className="tj-band" data-tone={tone} role="status" aria-label={label}>
    <Glyph size={14} strokeWidth={1.75} aria-hidden="true" />
    <span title={[lead, text].filter(Boolean).join(' ')}>{lead && <b>{lead}</b>}{lead && text ? ' ' : null}{text}</span>
    {children}
  </div>;
}

// Preparación de dependencias en una banda: avance o fallo, su salida desplegable y «Reintentar» sin abrir la terminal.
export function SetupBand({ setup, running, onRetry }) {
  const [log, setLog] = useState(false);
  const active = !!setup && ['queued', 'checking', 'installing'].includes(setup.status);
  const failed = !!setup && ['failed', 'cancelled'].includes(setup.status);
  if (!active && !failed) return null;
  const output = setup.error || setup.output || '';
  return <>
    <SessionBand tone={failed ? 'error' : 'info'} label="Preparación de dependencias"
      lead={active ? (setup.status === 'installing' ? 'Instalando dependencias…' : 'Preparando dependencias…') : setup.status === 'cancelled' ? 'Preparación cancelada.' : 'No se pudieron instalar las dependencias.'}
      text="La terminal y el agente ya están disponibles. Los comandos del proyecto pueden requerir que termine la instalación.">
      {active && <progress aria-label="Instalación en curso" />}
      {output && <button type="button" className="tj-band-action" aria-expanded={log} onClick={() => setLog(value => !value)}>{failed ? 'Ver error y salida' : 'Ver avance'}</button>}
      {failed && running && <button type="button" className="tj-band-action" aria-label="Reintentar instalación" onClick={onRetry}>Reintentar</button>}
    </SessionBand>
    {log && output && <pre className="tj-band-log">{output}</pre>}
  </>;
}

// Delegaciones: la fila de paso del hilo (icono, verbo, objeto, dato); lo que hace ahora cuelga anidado de su fila.
const STEP_OF = { working: 'running', error: 'failed', attention: 'blocked' };
export function TerminalDelegates({ view }) {
  const delegates = view?.delegates;
  if (!delegates || !delegates.total) return null;
  return <div className="tj-steps" role="list" aria-label="Delegaciones">
    {delegates.items.map(item => { const s = STEP_OF[item.tone] || 'done'; return <React.Fragment key={item.key}>
      <div className="tj-step" role="listitem" data-s={s} data-status={item.status}>
        <Cpu size={14} strokeWidth={1.75} aria-hidden="true" /><b>{s === 'running' ? 'Delegando a' : 'Delegó a'}</b>
        <code>{item.type || SOURCE_LABEL[item.source]}</code><span title={item.label}>{item.label}</span>
        <small>{item.statusLabel}</small>
      </div>
      {item.activity && <div className="tj-step is-child" role="listitem" data-s={s}><ChevronRight size={14} strokeWidth={1.75} aria-hidden="true" /><span title={item.activity}>{item.activity}</span></div>}
    </React.Fragment>; })}
  </div>;
}

/* Niveles de zoom de una sesión (canvas-lod.mjs). El lienzo reescala cabecera y cuerpo por k, así que todo
   esto se dibuja a tamaño de lectura. Los datos son los que la tarjeta ya calcula: sessionGlance(journey),
   la petición pendiente, lo último dicho y los archivos tocados. */

// Pasos en curso con la fila de paso: icono, verbo, objeto y dato.
export function GlanceSteps({ steps }) {
  if (!steps?.length) return null;
  return <div className="tj-steps" role="list" aria-label="En curso">
    {steps.map(step => { const Glyph = step.kind === 'delegate' ? Cpu : Activity; return <div key={step.key} className="tj-step" role="listitem" data-s={step.s}>
      <Glyph size={14} strokeWidth={1.75} aria-hidden="true" /><b>{step.verb}</b>
      {step.target && <code title={step.target}>{step.target}</code>}{step.text && <span title={step.text}>{step.text}</span>}
      {Number.isFinite(step.added) && <small className="tj-diff"><span className="tf-add">+{step.added}</span> <span className="tf-del">−{step.removed}</span></small>}
      {step.meta && <small>{step.meta}</small>}
    </div>; })}
  </div>;
}

// Cifras: subagentes, encargos y, si se pasa, el botón de archivos tocados con su +/−.
export function GlanceChips({ glance, files }) {
  if (!glance?.subagents && !glance?.runs && !files) return null;
  return <div className="ses-chips">
    {glance?.subagents > 0 && <span><Cpu size={14} strokeWidth={1.75} aria-hidden="true" />{glance.subagents} {glance.subagents === 1 ? 'subagente' : 'subagentes'}</span>}
    {glance?.runs > 0 && <span><Bot size={14} strokeWidth={1.75} aria-hidden="true" />{glance.runs} {glance.runs === 1 ? 'encargo' : 'encargos'}</span>}
    {files}
  </div>;
}

// Medio (45–70 %): «Ahora» en lugar del hilo y el compositor. Si te necesita, la petición con sus botones sustituye al texto.
export function SessionNow({ glance, last, need, files }) {
  return <>
    <section className="ses-now" aria-label="Ahora">
      {glance.steps.length > 0 && <><h4>Ahora</h4><GlanceSteps steps={glance.steps} /></>}
      {!need && last && <p className="ses-now-last" title={last}>{last}</p>}
      <GlanceChips glance={glance} files={files} />
    </section>
    {need}
  </>;
}

// Lejos (25–45 %): bajo la cabecera (glifo, nombre y estado), lo que pide o hace, el primer paso y, al pie, el plan o las cifras y la acción.
// Muy lejos (< 25 %): la cabecera dice estado y nombre; aquí solo quedan las marcas del plan a todo el ancho.
export function SessionTile({ level, view, glance, what, action, files, glyph }) {
  if (level === 'dot') return <div className="ses-mark">{view?.phases?.length > 0 && <span className="ses-plan"><JourneyTicks view={view} count={false} /></span>}</div>;
  return <div className="ses-tile">
    {(glyph || what) && <p className="ses-tile-what" title={what}>{glyph && <span className="ses-glyph">{glyph}</span>}{what}</p>}
    {!action && glance.steps[0] && <GlanceSteps steps={glance.steps.slice(0, 1)} />}
    <footer>{view?.phases?.length > 0 ? <span className="ses-plan"><JourneyTicks view={view} /></span> : <GlanceChips glance={glance} files={files} />}{action}</footer>
  </div>;
}

// Vista rápida de lejos y muy lejos: sale con el puntero o el foco, a 320 px de pantalla, sin acercarse.
export function SessionPeek({ title, view, glance, actions, glyph }) {
  const line = planLine(view), reason = view?.detail || view?.activity?.label || '';
  return <aside className="ses-peek" aria-label={`Vista rápida de ${title}`}>
    <header><i className="ses-peek-dot" data-tone={view?.tone || 'idle'} aria-hidden="true" />{glyph && <span className="ses-glyph">{glyph}</span>}<b title={title}>{title}</b>{view?.activity?.age && <span className="ses-peek-time">{view.activity.age}</span>}</header>
    <div>
      <p><b>{view?.state?.label || ''}</b>{reason ? ` · ${reason}` : ''}</p>
      {line && <p>{line}</p>}
      {glance.steps[0] && <GlanceSteps steps={glance.steps.slice(0, 1)} />}
      {actions && <div className="ses-peek-acts">{actions}</div>}
      <span className="ses-peek-hint">Clic para ir · doble clic para abrir</span>
    </div>
  </aside>;
}

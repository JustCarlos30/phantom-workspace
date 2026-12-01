import React from 'react';
import { AlertCircle, ChevronRight, Cpu, Hourglass, WifiOff } from 'lucide-react';
import '../terminal-journey.css';

// Franja de plan bajo la cabecera, a partir de terminalJourney(): rótulo, fase actual con su nota, una marca por fase y el recuento.
// Nada se despliega: cada marca dice su fase, su estado, su encargo y su nota al pasar el cursor.
// La palabra y el tono salen de sessionState (session-state.mjs) y se pintan en la cabecera; aquí quedan para lectores de pantalla.
const MARK_WORD = { done: 'Hecha', running: 'En curso', blocked: 'Bloqueada', failed: 'Falló', pending: 'Pendiente', stopped: 'Detenida' };
const DONE_LINE = { Plan: 'Plan completo', Encargo: 'Encargo completo', Cola: 'Cola completa' };
const SOURCE_LABEL = { subagent: 'Subagente', child: 'Hijo', task: 'Encargo' };

// Lo bloqueado espera (ámbar); si la sesión falló, la misma marca es un fallo (rojo).
const markOf = (phase, tone) => phase.status === 'done' ? 'done' : phase.status === 'current' ? 'running' : phase.status === 'blocked' ? (tone === 'error' ? 'failed' : 'blocked') : phase.status === 'stopped' ? 'stopped' : 'pending';

export default function TerminalJourney({ view, hideStatus = false }) {
  const phases = view?.phases || [];
  if (!phases.length) return null;
  const { tone, statusLabel } = view;
  const label = view.track || 'Encargo';
  const index = phases.findIndex(phase => phase.current), at = phases[index];
  const done = phases.filter(phase => phase.status === 'done').length;
  const line = at ? `Fase ${index + 1} de ${phases.length} · ${at.label}` : done === phases.length ? DONE_LINE[label] : phases.some(phase => phase.status === 'stopped') ? 'Cancelado' : 'Sin empezar';
  const note = at?.note || view.activity?.warning || '';
  const shown = statusLabel;
  return <section className="tj" data-tone={tone} aria-label={label}>
    <strong className={shown && !hideStatus ? 'tj-status' : 'tj-status tj-sr'} role="status">{shown}</strong>
    <b className="tj-label">{label}</b>
    <span className="tj-current" title={note ? `${line} · ${note}` : line}>{line}{note && <small className="tj-note"> · {note}</small>}</span>
    <span className="tj-ticks" role="img" aria-label={`${done} de ${phases.length} fases hechas`}>
      {phases.map(phase => { const mark = markOf(phase, tone); return <i key={phase.key} data-s={mark} title={[phase.label, MARK_WORD[mark], phase.taskId, phase.note].filter(Boolean).join(' · ')} />; })}
    </span>
    <span className="tj-count" aria-hidden="true">{done}/{phases.length}</span>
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

// Delegaciones de la terminal para el pie: una línea resumen que se despliega en la lista.
export function TerminalDelegates({ view }) {
  const delegates = view?.delegates;
  if (!delegates || !delegates.total) return null;
  const { total, running, items } = delegates;
  const summary = `${total === 1 ? '1 delegación' : `${total} delegaciones`}${running ? ` · ${running} en curso` : ''}`;
  return <details className="tj-delegates" data-running={running > 0 ? 'true' : undefined}>
    <summary><Cpu size={14} strokeWidth={1.75} aria-hidden="true" /><span className="tj-delegates-summary">{summary}</span><ChevronRight className="tj-caret" size={14} aria-hidden="true" /></summary>
    <ul className="tj-delegate-list" aria-label="Delegaciones">
      {items.map(item => <li key={item.key} className="tj-delegate" data-status={item.status} data-tone={item.tone}>
        <i className="tj-delegate-dot" aria-hidden="true" />
        <span className="tj-delegate-main"><strong title={item.label}>{item.label}</strong><em>{item.type || SOURCE_LABEL[item.source]}</em></span>
        <span className="tj-delegate-state">{item.statusLabel}</span>
        {item.activity && <small className="tj-delegate-activity" title={item.activity}>{item.activity}</small>}
      </li>)}
    </ul>
  </details>;
}

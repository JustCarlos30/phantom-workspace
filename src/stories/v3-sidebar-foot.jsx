import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Mic, RefreshCw, Settings, X } from 'lucide-react';
import '../../design-system/v3/tokens.css';
import '../../design-system/v3/primitives.css';
import '../../design-system/v3/states.css';
import '../../design-system/v3/sidebar-foot.css';
import { freshness, summarize } from '../hooks/limits-view.mjs';
import { ProviderGlyph, providerKey } from '../components/Glyphs';

// Pie del rail v3: proveedores + host, con tres formas de mostrar el detalle.
// detail: 'panel' (columna pegada al rail) | 'pie' (acordeón) | 'ventana' (flotante).
// defaultOpen: null | 'host' | id de proveedor | 'todos'.
// En 'panel' y 'pie' el contenedor del rail debe ser position: relative (y, para
// el alto máximo, container-type: size); ver .ds-sbf-rail en sidebar-foot.css.

const LOGIN = { claude: 'claude login', codex: 'codex login', opencode: 'opencode auth login', gemini: 'gemini auth login', copilot: 'gh auth login' };
const HOST = {
  connected: { word: 'Conectado', dot: 'done', title: 'Conectado al host local', since: 'Desde hace 2 h' },
  connecting: { word: 'Conectando…', dot: 'attention', pulse: true, title: 'Conectando con el host local', since: 'Primer intento' },
  reconnecting: { word: 'Reconectando…', dot: 'attention', pulse: true, title: 'Reconectando con el host local', since: 'Conectado hasta hace 40 s', attempt: 'Intento 3 · siguiente en 5 s', action: 'Reintentar ahora' },
  disconnected: { word: 'Sin conexión', dot: 'blocked', hollow: true, title: 'Sin conexión con el host local', since: 'Desde hace 6 min', keep: 'Tus sesiones siguen abiertas; lo que escribas se envía al reconectar', action: 'Reintentar' },
};
HOST.offline = HOST.disconnected;
const ADDRESS = 'ws://127.0.0.1:4317';

const pct = n => withNbsp(n).replace(/[  ]/, ' '); //' ', ' ');
const withNbsp = n => `${n} %`;
const minutesTo = (at, now) => Math.max(1, Math.ceil((Date.parse(at) - now) / 60000));

function Dot({ state, pulse, hollow }) {
  return <span className="ds-state-dot ds-sbf-dot" data-state={state} data-pulse={pulse || undefined} data-hollow={hollow || undefined} aria-hidden="true" />;
}

function paceText(w) {
  if (w.pace == null) return null;
  if (w.percent < w.pace - 5) return `Vas holgado: ${pct(w.percent)} usado con el ${pct(w.pace)} del periodo transcurrido`;
  if (w.percent > w.pace + 5) return 'Vas rápido: a este ritmo llegas al límite antes del reinicio';
  return 'Vas al ritmo';
}

function rowStatus(r, raw) {
  if (r.status === 'rate_limited') return 'En espera';
  if (!r.available) return r.status === 'error' ? 'Error' : 'Sin sesión';
  if (raw?.limitReached) return 'Límite';
  return null;
}

/* ---------- Reposo ---------- */

function Meter({ percent, tone, label }) {
  return <span className="ds-sbf-meter">
    {label && <span className="ds-sbf-mlabel">{label}</span>}
    <span className="ds-sbf-track" data-tone={tone}><i style={{ width: `${Math.min(100, Math.max(0, percent))}%` }} /></span>
  </span>;
}

function ProviderRow({ r, raw, expanded, controls, onToggle }) {
  const status = rowStatus(r, raw);
  const peakLabel = r.windows?.find(w => w.percent === r.percent)?.label || '';
  const short = /5\s?h/i.test(peakLabel) ? '5 h' : /sem/i.test(peakLabel) ? 'Sem' : '';
  const meters = r.rail.length ? r.rail : r.percent != null ? [{ key: 'peak', label: '', short, percent: r.percent, tone: r.tone }] : [];
  return <li>
    <button type="button" className="ds-sbf-row" data-sbf-key={r.id} aria-expanded={expanded} aria-controls={controls} onClick={e => onToggle(r.id, e.currentTarget)}>
      <span className="ds-sbf-ic"><ProviderGlyph provider={providerKey(r.id, 'agent')} size={16} /></span>
      <span className="ds-sbf-name">{r.label}</span>
      {status && status !== 'Límite' ? <span className="ds-sbf-off">{status}</span>
        : <span className="ds-sbf-meters" aria-hidden="true">{meters.map(w => <Meter key={w.key} percent={w.percent} tone={w.tone} label={w.key === 'session' ? '5 h' : w.key === 'weekly' ? 'Sem' : w.short || ''} />)}</span>}
      {r.stale && <Dot state="offline" />}
      {r.percent != null && (!status || status === 'Límite') && <span className="ds-sbf-pct" data-tone={r.tone}>{pct(r.percent)}</span>}
    </button>
  </li>;
}

/* ---------- Detalle ---------- */

function ProviderDetail({ r, raw, now, id, flash }) {
  const full = r.windows.find(w => w.percent >= 100);
  return <section id={id} className="ds-sbf-item" data-flash={flash || undefined} aria-label={r.label}>
    <h3 className="ds-sbf-ph">
      <span className="ds-sbf-ic"><ProviderGlyph provider={providerKey(r.id, 'agent')} size={16} /></span>
      <span className="ds-sbf-pname">{r.label}</span>
      {r.plan && <span className="ds-sbf-plan">{r.plan}</span>}
    </h3>
    {r.status === 'rate_limited' && <p className="ds-sbf-line"><Dot state="attention" />En espera {r.retryAt ? `${minutesTo(r.retryAt, now)} min` : ''}: demasiadas consultas</p>}
    {!r.available && r.status !== 'rate_limited' && <>
      <p className="ds-sbf-line">{r.reason && r.reason !== 'Sin sesión iniciada' ? r.reason : 'Sin sesión iniciada'}</p>
      {LOGIN[r.id] && <p className="ds-sbf-code">{LOGIN[r.id]}</p>}
    </>}
    {(raw?.limitReached || full) && <p className="ds-sbf-line"><Dot state="blocked" />Límite alcanzado{full?.reset ? ` · vuelve ${full.reset}` : ''}</p>}
    {r.stale && <p className="ds-sbf-line"><Dot state="offline" />Leído {r.staleSince}{r.reason ? ` · ${r.reason}` : ''}</p>}
    {r.windows.map((w, i) => {
      const pace = paceText(w);
      return <div key={i} className="ds-sbf-win">
        <div className="ds-sbf-whead"><span>{w.label}</span><span className="ds-sbf-pct" data-tone={w.tone}>{pct(w.percent)}</span></div>
        <span className="ds-sbf-bar" data-tone={w.tone} role="img" aria-label={`${w.label}: ${w.percent} % usado${w.pace != null ? `, ${w.pace} % del tiempo transcurrido` : ''}`}>
          <i style={{ width: `${Math.min(100, Math.max(0, w.percent))}%` }} />
          {w.pace != null && <u style={{ left: `${w.pace}%` }} />}
        </span>
        {pace && <p className="ds-sbf-line ds-sbf-pace">{pace}</p>}
        {w.resetLabel && <p className="ds-sbf-meta">Reinicia {w.resetLabel}</p>}
      </div>;
    })}
    {raw?.credits != null && <p className="ds-sbf-meta">Créditos: {typeof raw.credits === 'object' ? (raw.credits.balance ?? '—') : String(raw.credits)}</p>}
    {raw?.extra != null && <p className="ds-sbf-meta">Uso extra: {typeof raw.extra === 'object' ? (raw.extra.label ?? raw.extra.used ?? '—') : String(raw.extra)}</p>}
  </section>;
}

function Refresh({ data, target, loading, now }) {
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!busy) return undefined; const t = setTimeout(() => setBusy(false), 1200); return () => clearTimeout(t); }, [busy]);
  const fresh = useMemo(() => freshness(target ? { providers: [target.raw] } : data, now), [data, target, now]);
  const waiting = target?.row.status === 'rate_limited';
  const reason = waiting ? `${target.row.label} está en espera: no se consulta hasta dentro de ${target.row.retryAt ? minutesTo(target.row.retryAt, now) : 'unos'} min` : null;
  const spinning = loading || busy;
  return <div className="ds-sbf-fresh">
    <span className="ds-sbf-meta">{fresh.text || 'Sin lecturas'}</span>
    <button type="button" className="ds-sbf-btn" disabled={waiting || spinning} title={reason || undefined} onClick={() => setBusy(true)}>
      <RefreshCw size={16} aria-hidden="true" className={spinning ? 'ds-sbf-spin' : undefined} />Actualizar
    </button>
    {reason && <p className="ds-sbf-meta ds-sbf-why">{reason}</p>}
  </div>;
}

function HostDetail({ connection, id, flash }) {
  const h = HOST[connection.status] || HOST.disconnected;
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!busy) return undefined; const t = setTimeout(() => setBusy(false), 1200); return () => clearTimeout(t); }, [busy]);
  return <section id={id} className="ds-sbf-item" data-flash={flash || undefined} aria-label="Host local">
    <h3 className="ds-sbf-ph"><span className="ds-sbf-ic"><Dot state={h.dot} pulse={h.pulse} hollow={h.hollow} /></span><span className="ds-sbf-pname">{h.title}</span></h3>
    <p className="ds-sbf-meta">{h.since}</p>
    {h.attempt && <p className="ds-sbf-line">{h.attempt}</p>}
    {h.keep && <p className="ds-sbf-line">{h.keep}</p>}
    {h.action && <button type="button" className="ds-sbf-btn" disabled={busy} onClick={() => setBusy(true)}><RefreshCw size={16} aria-hidden="true" className={busy ? 'ds-sbf-spin' : undefined} />{h.action}</button>}
    <p className="ds-sbf-code">{connection.address || ADDRESS}</p>
  </section>;
}

/* ---------- Componente ---------- */

export function SidebarFootV3({ scenario, detail = 'panel', defaultOpen = null }) {
  const base = useId();
  const root = useRef(null), surface = useRef(null), body = useRef(null), opener = useRef(null), moveFocus = useRef(false);
  const [open, setOpen] = useState(defaultOpen);
  const [flash, setFlash] = useState(defaultOpen);
  const { data, loading, error } = scenario.limits;
  const connection = scenario.connection;
  const now = useMemo(() => Date.now(), [data]);
  const rows = useMemo(() => summarize(data, now), [data, now]);
  const rawById = useMemo(() => Object.fromEntries((data?.providers || []).map(p => [p.id, p])), [data]);
  const host = HOST[connection.status] || HOST.disconnected;
  const floating = detail !== 'pie';
  const surfaceId = `${base}-detalle`;
  const itemId = key => `${base}-${key}`;

  const shown = rows.length > 3 ? [...rows].sort((a, b) => (b.percent ?? -1) - (a.percent ?? -1)).slice(0, 2) : rows;
  const hidden = rows.length - shown.length;

  const close = () => {
    setOpen(null);
    (opener.current || root.current?.querySelector('[data-sbf-key="host"]'))?.focus();
  };
  const toggle = (key, el) => {
    opener.current = el;
    if (open === key) { setOpen(null); return; }
    moveFocus.current = true;
    setOpen(key);
    setFlash(key);
  };

  useEffect(() => {
    if (!open || !floating) return undefined;
    const down = e => { if (!root.current?.contains(e.target)) setOpen(null); };
    document.addEventListener('pointerdown', down, true);
    return () => document.removeEventListener('pointerdown', down, true);
  }, [open, floating]);

  useEffect(() => {
    if (!open) return;
    if (floating && moveFocus.current) surface.current?.focus({ preventScroll: true });
    moveFocus.current = false;
    const scroller = floating ? body.current : null;
    const target = open === 'todos' ? null : document.getElementById(itemId(open));
    if (scroller) scroller.scrollTop = target ? target.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop : 0;
  }, [open]);

  useEffect(() => {
    if (!flash) return undefined;
    const t = setTimeout(() => setFlash(null), 900);
    return () => clearTimeout(t);
  }, [flash]);

  const onKeyDown = e => { if (e.key === 'Escape' && open) { e.stopPropagation(); close(); } };
  const expanded = key => open === key || (open === 'todos' && key !== 'host');
  const controls = key => (floating ? surfaceId : itemId(`acc-${key}`));
  const target = open && open !== 'host' && open !== 'todos' && rawById[open] ? { row: rows.find(r => r.id === open), raw: rawById[open] } : null;

  const providerDetail = r => <ProviderDetail key={r.id} r={r} raw={rawById[r.id]} now={now} id={itemId(r.id)} flash={flash === r.id} />;
  const accordion = (key, children) => open === key && <div id={itemId(`acc-${key}`)} className="ds-sbf-acc" role="region" aria-label={key === 'host' ? 'Detalle del host' : 'Detalle de uso'}>{children}</div>;

  return <div ref={root} className="ds-sbf" data-detail={detail} onKeyDown={onKeyDown}>
    {floating && open && <div ref={surface} id={surfaceId} className="ds-sbf-surface" role={detail === 'ventana' ? 'dialog' : 'region'} aria-modal={detail === 'ventana' ? false : undefined} aria-label="Uso y conexión" tabIndex={-1}>
      <header className="ds-sbf-sh">
        <h2>Uso y conexión</h2>
        <button type="button" className="ds-sbf-icon" aria-label="Cerrar" title="Cerrar" onClick={close}><X size={16} aria-hidden="true" /></button>
      </header>
      <div ref={body} className="ds-sbf-body">
        {error && !data && <p className="ds-sbf-item ds-sbf-line">Límites no disponibles</p>}
        {rows.map(providerDetail)}
        {data && <Refresh data={data} target={target} loading={loading} now={now} />}
        <HostDetail connection={connection} id={itemId('host')} flash={flash === 'host'} />
      </div>
    </div>}

    {error && !data && <p className="ds-sbf-error">Límites no disponibles</p>}
    {data && rows.length > 0 && <ul className="ds-sbf-list" aria-label="Uso de proveedores" aria-busy={loading || undefined}>
      {shown.map(r => <React.Fragment key={r.id}>
        <ProviderRow r={r} raw={rawById[r.id]} expanded={expanded(r.id)} controls={controls(r.id)} onToggle={toggle} />
        {!floating && accordion(r.id, <>{providerDetail(r)}<Refresh data={data} target={{ row: r, raw: rawById[r.id] }} loading={loading} now={now} /></>)}
      </React.Fragment>)}
      {hidden > 0 && <li>
        <button type="button" className="ds-sbf-row ds-sbf-more" data-sbf-key="todos" aria-expanded={open === 'todos'} aria-controls={controls('todos')} onClick={e => toggle('todos', e.currentTarget)}>
          <span className="ds-sbf-ic" aria-hidden="true" /><span className="ds-sbf-name">+{hidden} proveedores</span>
        </button>
        {!floating && accordion('todos', <>{rows.map(providerDetail)}<Refresh data={data} target={null} loading={loading} now={now} /></>)}
      </li>}
    </ul>}

    <div className="ds-sbf-system">
      <button type="button" className="ds-sbf-row ds-sbf-host" data-sbf-key="host" aria-expanded={expanded('host')} aria-controls={controls('host')} aria-label={`Host local: ${host.word}`} onClick={e => toggle('host', e.currentTarget)}>
        <span className="ds-sbf-ic"><Dot state={host.dot} pulse={host.pulse} hollow={host.hollow} /></span>
        <span className="ds-sbf-word">{host.word}</span>
      </button>
      <button type="button" className="ds-sbf-icon" aria-label="Dictado por voz" title="Dictado por voz" disabled={connection.status !== 'connected'}><Mic size={16} aria-hidden="true" /></button>
      <button type="button" className="ds-sbf-icon" aria-label="Configuración" title="Configuración"><Settings size={16} aria-hidden="true" /></button>
    </div>
    {!floating && accordion('host', <HostDetail connection={connection} id={itemId('host')} flash={flash === 'host'} />)}
  </div>;
}

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { summarize, freshness, pctText, paceText, railSelection } from '../hooks/limits-view.mjs';
import { ProviderGlyph, providerKey } from './Glyphs';

// Pie del rail (sistema v3, entrega 2): una fila por proveedor, la fila de sistema
// con el host y, al pulsar cualquiera, el detalle «Uso y conexión» pegado al rail.
const HOST_WORD = { connected: 'Conectado', connecting: 'Conectando…', reconnecting: 'Reconectando…', disconnected: 'Sin conexión', error: 'Error de host' };
const minutesTo = (at, now) => Math.max(1, Math.ceil((Date.parse(at) - now) / 60000));
const fullWindow = (r, raw) => r.windows.find(w => w.percent >= 100) || (raw?.limitReached ? {} : null);

function restState(r, raw, now) {
  if (r.status === 'rate_limited') return r.retryAt && Number.isFinite(Date.parse(r.retryAt)) ? `En espera ${minutesTo(r.retryAt, now)} min` : 'En espera';
  if (!r.available) return r.status === 'error' ? 'Error' : 'Sin sesión';
  const full = fullWindow(r, raw);
  if (full) return full.reset && full.reset !== 'ya' ? `Límite · vuelve ${full.reset}` : 'Límite';
  return null;
}

function ProviderRow({ r, raw, now, expanded, controls, onToggle }) {
  const off = restState(r, raw, now);
  const meters = r.rail.length ? r.rail : r.percent != null ? [{ key: 'peak', percent: r.percent, tone: r.tone }] : [];
  const said = off || [r.stale && `dato ${r.staleSince || 'viejo'}`, ...(r.rail.length ? r.rail.map(w => `${w.key === 'session' ? '5 h' : 'Sem'} ${pctText(w.percent)}`) : r.percent != null ? [pctText(r.percent)] : [])].filter(Boolean).join(', ');
  return <li>
    <button type="button" className="rail-usage-row" data-usage-key={r.id} aria-expanded={expanded} aria-controls={controls} aria-label={`${r.label}: ${said || 'sin datos'}`} title={off || undefined} onClick={e => onToggle(r.id, e.currentTarget)}>
      <span className="rail-usage-ic"><ProviderGlyph provider={providerKey(r.id, 'agent')} size={16} /></span>
      <span className="rail-usage-name">{r.label}</span>
      {off ? <span className="rail-usage-off">{off}</span>
        : r.stale ? <span className="rail-usage-stale"><i className="rail-usage-hollow" aria-hidden="true" />{r.staleSince || 'Dato viejo'}</span>
        : <span className="rail-usage-meters" aria-hidden="true">{meters.map(w => <span key={w.key} className="rail-usage-meter">
          {w.key !== 'peak' && <span className="rail-usage-mlabel">{w.key === 'session' ? '5 h' : 'Sem'}</span>}
          <span className="rail-usage-track" data-tone={w.tone}><i style={{ width: `${Math.min(100, Math.max(0, w.percent))}%` }} /></span>
        </span>)}</span>}
      {!off && r.percent != null && <span className="rail-usage-pct" data-tone={r.percent >= 70 ? r.tone : undefined}>{pctText(r.percent)}</span>}
    </button>
  </li>;
}

function ProviderDetail({ r, raw, now, id }) {
  const full = fullWindow(r, raw);
  return <section id={id} className="rail-usage-item" aria-label={r.label}>
    <h3 className="rail-usage-ph"><span className="rail-usage-ic"><ProviderGlyph provider={providerKey(r.id, 'agent')} size={16} /></span><span>{r.label}</span>{r.plan && <span className="rail-usage-plan">{r.plan}</span>}</h3>
    {r.status === 'rate_limited' && <p className="rail-usage-line">En espera{r.retryAt && Number.isFinite(Date.parse(r.retryAt)) ? ` ${minutesTo(r.retryAt, now)} min` : ''}: demasiadas consultas (429)</p>}
    {!r.available && r.status !== 'rate_limited' && <p className="rail-usage-line">{r.reason || 'Sin sesión iniciada'}</p>}
    {full && <p className="rail-usage-line">Límite alcanzado{full.reset && full.reset !== 'ya' ? ` · vuelve ${full.reset}` : ''}</p>}
    {r.stale && <p className="rail-usage-line"><i className="rail-usage-hollow" aria-hidden="true" />Leído {r.staleSince || 'hace tiempo'}{r.reason ? ` · ${r.reason}` : ''}</p>}
    {r.windows.map((w, i) => {
      const pace = paceText(w);
      return <div key={i} className="rail-usage-win">
        <div className="rail-usage-whead"><span>{w.label}</span><span className="rail-usage-pct" data-tone={w.percent >= 70 ? w.tone : undefined}>{pctText(w.percent)}</span></div>
        <span className="rail-usage-bar" data-tone={w.tone} role="img" aria-label={`${w.label}: ${pctText(w.percent)} usado${w.pace != null ? `, ${pctText(w.pace)} del periodo transcurrido` : ''}`}>
          <i style={{ width: `${Math.min(100, Math.max(0, w.percent))}%` }} />
          {w.pace != null && <u style={{ left: `${w.pace}%` }} />}
        </span>
        {pace && <p className="rail-usage-line rail-usage-pace">{pace}</p>}
        {w.resetLabel && <p className="rail-usage-meta">Reinicia {w.resetLabel}</p>}
      </div>;
    })}
    {raw?.credits != null && <p className="rail-usage-meta">Créditos: {typeof raw.credits === 'object' ? (raw.credits.balance ?? '—') : String(raw.credits)}</p>}
    {raw?.extra != null && <p className="rail-usage-meta">Uso extra: {typeof raw.extra === 'object' ? (raw.extra.label ?? raw.extra.used ?? '—') : String(raw.extra)}</p>}
  </section>;
}

function HostDetail({ connection, label, onRetry, id }) {
  const [busy, setBusy] = useState(false);
  const retry = () => { setBusy(true); Promise.resolve().then(onRetry).catch(() => {}).finally(() => setBusy(false)); };
  return <section id={id} className="rail-usage-item" aria-label="Host local">
    <h3 className="rail-usage-ph"><span className="rail-usage-ic"><span className={`host-indicator ${connection.status}`} aria-hidden="true"><i /></span></span><span>Host local</span></h3>
    <p className="rail-usage-line">{label}</p>
    {connection.message && <p className="rail-usage-code">{connection.message}</p>}
    {connection.status !== 'connected' && onRetry && <button type="button" className="rail-usage-btn" disabled={busy} onClick={retry}><RefreshCw size={16} aria-hidden="true" className={busy ? 'rail-usage-spin' : undefined} />Reintentar</button>}
  </section>;
}

export default function RailUsage({ data, loading, error, onRefresh, connection, hostLabel, onRetryHost, children }) {
  const base = useId();
  const panelId = `${base}-detalle`;
  const itemId = key => `${base}-${key}`;
  const panel = useRef(null), body = useRef(null), opener = useRef(null);
  const [open, setOpen] = useState(null);
  const [more, setMore] = useState(false);
  const now = useMemo(() => Date.now(), [data, open]);
  const rows = useMemo(() => summarize(data, now), [data, now]);
  const fresh = useMemo(() => freshness(data, now), [data, now]);
  const rawById = useMemo(() => Object.fromEntries((data?.providers || []).map(p => [p.id, p])), [data]);
  const { shown, hidden } = railSelection(rows);
  const waiting = rows.filter(r => r.status === 'rate_limited');
  const status = connection?.status;
  const word = HOST_WORD[status] || 'Sin conexión';

  const close = (focus = true) => { setOpen(null); if (focus) opener.current?.focus(); };
  const toggle = (key, el) => { opener.current = el; setOpen(v => (v === key ? null : key)); };

  useEffect(() => {
    if (!open) return undefined;
    const key = e => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); } };
    const down = e => { if (!panel.current?.contains(e.target) && !e.target.closest?.('[data-usage-key]')) close(false); };
    document.addEventListener('keydown', key, true);
    document.addEventListener('pointerdown', down, true);
    return () => { document.removeEventListener('keydown', key, true); document.removeEventListener('pointerdown', down, true); };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    panel.current?.focus({ preventScroll: true });
    const target = document.getElementById(itemId(open));
    if (body.current && target) body.current.scrollTop = target.getBoundingClientRect().top - body.current.getBoundingClientRect().top + body.current.scrollTop;
  }, [open]);

  const row = r => <ProviderRow key={r.id} r={r} raw={rawById[r.id]} now={now} expanded={open === r.id} controls={panelId} onToggle={toggle} />;

  return <>
    {data && rows.length > 0 && <div className="rail-usage">
      <ul id={itemId('lista')} className="rail-usage-list" aria-label="Uso de proveedores" aria-busy={loading || undefined}>
        {shown.map(row)}
        {more && hidden.map(row)}
        {hidden.length > 0 && <li>
          <button type="button" className="rail-usage-row rail-usage-more" aria-expanded={more} aria-controls={itemId('lista')} onClick={() => setMore(v => !v)}>
            <span className="rail-usage-ic" aria-hidden="true" /><span className="rail-usage-name">{more ? 'Menos proveedores' : `+${hidden.length} proveedores`}</span>
          </button>
        </li>}
      </ul>
    </div>}
    {error && !data && <div className="rail-usage rail-usage-error" role="status">
      <span>No se pudieron leer los límites</span>
      <button type="button" className="rail-usage-btn" disabled={loading} onClick={() => onRefresh?.()}>Reintentar</button>
    </div>}
    {connection && <div className="rail-bottom">
      <div className="rail-system">
        <button type="button" className="rail-host" data-usage-key="host" aria-expanded={open === 'host'} aria-controls={panelId} title={connection.message || hostLabel} onClick={e => toggle('host', e.currentTarget)}>
          <span className={`host-indicator ${status}`} role="status"><i aria-hidden="true" />{word}</span>
        </button>
        {children}
      </div>
    </div>}
    {open && <section ref={panel} id={panelId} className="rail-usage-panel" role="region" aria-label="Uso y conexión" tabIndex={-1}>
      <header className="rail-usage-head">
        <h2>Uso y conexión</h2>
        <button type="button" className="rail-usage-close" aria-label="Cerrar" title="Cerrar" onClick={() => close()}><X size={16} aria-hidden="true" /></button>
      </header>
      <div ref={body} className="rail-usage-body">
        {rows.map(r => <ProviderDetail key={r.id} r={r} raw={rawById[r.id]} now={now} id={itemId(r.id)} />)}
        {data && <div className="rail-usage-fresh">
          <span className="rail-usage-meta">{fresh.text || 'Sin lecturas'}</span>
          <button type="button" className="rail-usage-btn" disabled={loading} onClick={() => onRefresh?.()}><RefreshCw size={16} aria-hidden="true" className={loading ? 'rail-usage-spin' : undefined} />Actualizar</button>
          {waiting.length > 0 && <p className="rail-usage-meta rail-usage-why">Actualizar no consulta a {waiting.map(r => `${r.label}${r.retry ? ` (${r.retry})` : ''}`).join(', ')}: está en espera por 429.</p>}
        </div>}
        {connection && <HostDetail connection={connection} label={hostLabel || word} onRetry={onRetryHost} id={itemId('host')} />}
      </div>
    </section>}
  </>;
}

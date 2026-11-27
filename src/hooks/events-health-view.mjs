// Pure view of workspace.events.status for the Environment panel; tolerant of missing fields.
const WAIT_WARN_MS = 5 * 60 * 1000;
const num = value => Number.isFinite(value) ? value : 0;
const time = value => { const t = typeof value === 'number' ? value : Date.parse(value); return Number.isFinite(t) ? t : null; };
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function sourceView(client) {
  if (!client) return { tone: 'none', label: 'Sin actividad en vivo en este proyecto', detail: '' };
  const state = client.state;
  const extra = [];
  if (num(client.reconnects) > 0) extra.push(plural(client.reconnects, 'reconexión', 'reconexiones'));
  const last = time(client.lastEventAt);
  if (last != null) extra.push(`último evento ${new Date(last).toLocaleString()}`);
  const detail = extra.join(' · ');
  if (state === 'streaming') return { tone: 'ok', label: 'En vivo', detail };
  if (state === 'connecting' || state === 'idle') return { tone: 'warn', label: 'Conectando', detail };
  if (state === 'unsupported') return { tone: 'warn', label: 'El harness instalado no envía actividad en vivo', detail };
  return { tone: 'warn', label: String(state || 'Estado desconocido'), detail };
}

function rowView(sub, nodes, now) {
  const queued = num(sub.queued) + num(sub.inflight);
  const dropped = num(sub.dropped), throttled = Boolean(sub.throttled);
  const oldest = time(sub.oldestQueuedAt);
  const waitingMs = oldest == null ? null : Math.max(0, now - oldest);
  const node = nodes.find(item => item?.id === sub.id);
  const id = String(sub.id ?? '');
  const name = node?.title || (id.startsWith('phantom:') ? 'Chat principal' : 'Sesión cerrada');
  let tone = 'ok', label = 'Al día';
  if (dropped > 0) { tone = 'bad'; label = plural(dropped, 'descartado', 'descartados'); }
  else if (throttled) { tone = 'warn'; label = 'Tope de avisos alcanzado'; }
  else if (queued > 0) { tone = waitingMs != null && waitingMs >= WAIT_WARN_MS ? 'warn' : 'none'; label = `${queued} en espera`; }
  return { id, name, role: sub.role, queued, delivered: num(sub.delivered), escalated: num(sub.escalated), dropped, throttled, lastDeliveredAt: sub.lastDeliveredAt ?? null, waitingMs, tone, label };
}

const rank = row => [row.dropped > 0 ? 1 : 0, row.throttled ? 1 : 0, row.waitingMs ?? -1];

export function eventsHealthView(status, workspaceId, nodes = [], now = Date.now()) {
  const list = Array.isArray(nodes) ? nodes : [];
  const subs = (Array.isArray(status?.delivery?.subscribers) ? status.delivery.subscribers : []).filter(sub => sub && sub.workspaceId === workspaceId);
  const entry = (Array.isArray(status?.workspaces) ? status.workspaces : []).find(item => item?.workspaceId === workspaceId);
  const rows = subs.map(sub => rowView(sub, list, now)).sort((a, b) => {
    const ra = rank(a), rb = rank(b);
    for (let i = 0; i < ra.length; i++) if (ra[i] !== rb[i]) return rb[i] - ra[i];
    return (time(b.lastDeliveredAt) ?? 0) - (time(a.lastDeliveredAt) ?? 0);
  });
  const sum = key => rows.reduce((total, row) => total + row[key], 0);
  const counts = { delivered: sum('delivered'), queued: sum('queued'), retried: subs.reduce((t, s) => t + num(s.retried), 0), escalated: sum('escalated'), dropped: sum('dropped'), unknown: num(entry?.mapping?.unknown) };
  const source = sourceView(entry?.client ?? null);

  let lead;
  if (!status) lead = { tone: 'none', text: 'Sin datos de avisos.', why: '' };
  else if (counts.dropped > 0) lead = { tone: 'bad', text: `${counts.dropped === 1 ? 'Se descartó' : 'Se descartaron'} ${plural(counts.dropped, 'aviso', 'avisos')}.`, why: 'Se superó el tope de la cola de un agente. El estado real sigue en las tarjetas.' };
  else if (counts.escalated > 0) lead = { tone: 'warn', text: `${plural(counts.escalated, 'aviso se pasó', 'avisos se pasaron')} al agente padre.`, why: 'El agente no pudo recibirlos directamente.' };
  else if (rows.some(row => row.waitingMs != null && row.waitingMs >= WAIT_WARN_MS)) lead = { tone: 'warn', text: 'Hay avisos esperando a un agente.', why: 'Se entregan cuando haya un agente en primer plano o el chat quede libre.' };
  else if (source.tone === 'warn') lead = { tone: 'warn', text: source.label, why: 'Los avisos siguen llegando por la consulta periódica de respaldo.' };
  else lead = { tone: 'ok', text: 'Los avisos a los agentes están al día.', why: counts.delivered ? `Se han entregado ${plural(counts.delivered, 'aviso', 'avisos')}.` : 'Todavía no se ha entregado ningún aviso.' };
  return { lead, source, counts, rows };
}

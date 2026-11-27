// Pure view of workspace.events.status for the Environment panel; tolerant of missing fields.
const WAIT_WARN_MS = 5 * 60 * 1000;
const num = value => Number.isFinite(value) ? value : 0;
const time = value => { const t = typeof value === 'number' ? value : Date.parse(value); return Number.isFinite(t) ? t : null; };
const stamp = value => { const t = time(value); return t ? t : null; };
const plural =(n, one, many) => `${n} ${n === 1 ? one : many}`;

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
  const oldest = stamp(sub.oldestQueuedAt);
  const waitingMs = oldest == null ? null : Math.max(0, now - oldest);
  const node = nodes.find(item => item?.id === sub.id);
  const id = String(sub.id ?? '');
  const name = node?.title || (id.startsWith('phantom:') ? 'Chat principal' : 'Sesión cerrada');
  let tone = 'ok', label = 'Al día';
  if (throttled) { tone = 'warn'; label = 'Tope de avisos alcanzado'; }
  else if (queued > 0) { tone = waitingMs != null && waitingMs >= WAIT_WARN_MS ? 'warn' : 'none'; label = `${queued} en espera`; }
  else if (dropped > 0) { tone = 'none'; label = `${plural(dropped, 'descartado', 'descartados')} en total`; }
  return { id, name, role: sub.role, queued, delivered: num(sub.delivered), escalated: num(sub.escalated), dropped, throttled, lastDeliveredAt: stamp(sub.lastDeliveredAt), waitingMs, tone, label };
}

const rank = row => [row.throttled ? 1 : 0, row.waitingMs ?? -1];

export function eventsHealthView(status, workspaceId, nodes = [], now = Date.now()) {
  const list = Array.isArray(nodes) ? nodes : [];
  const subs = (Array.isArray(status?.delivery?.subscribers) ? status.delivery.subscribers : []).filter(sub => sub && sub.workspaceId === workspaceId);
  const entry = (Array.isArray(status?.workspaces) ? status.workspaces : []).find(item => item?.workspaceId === workspaceId);
  const rows = subs.map(sub => rowView(sub, list, now)).sort((a, b) => {
    const ra = rank(a), rb = rank(b);
    for (let i = 0; i < ra.length; i++) if (ra[i] !== rb[i]) return rb[i] - ra[i];
    return (b.lastDeliveredAt ?? 0) - (a.lastDeliveredAt ?? 0);
  });
  const sum = key => rows.reduce((total, row) => total + row[key], 0);
  const counts = { delivered: sum('delivered'), queued: sum('queued'), retried: subs.reduce((t, s) => t + num(s.retried), 0), escalated: sum('escalated'), dropped: sum('dropped'), unknown: num(entry?.mapping?.unknown) };
  const source = sourceView(entry?.client ?? null);

  const throttledCount = rows.filter(row => row.throttled).length;
  let lead;
  if (!status) lead = { tone: 'none', text: 'Sin datos de avisos.', why: '' };
  else if (throttledCount > 0) lead = { tone: 'warn', text: throttledCount === 1 ? 'Un agente llegó al tope de avisos.' : `${throttledCount} agentes llegaron al tope de avisos.`, why: 'El envío se reanuda solo o cuando escribas en esa sesión.' };
  else if (rows.some(row => row.waitingMs != null && row.waitingMs >= WAIT_WARN_MS)) lead = { tone: 'warn', text: 'Hay avisos esperando a un agente.', why: 'Se entregan cuando haya un agente en primer plano o el chat quede libre.' };
  else if (source.tone === 'warn') lead = { tone: 'warn', text: source.label, why: 'Los avisos siguen llegando por la consulta periódica de respaldo.' };
  else {
    const parts = [counts.delivered ? plural(counts.delivered, 'entregado', 'entregados') : 'Todavía no se ha entregado ningún aviso'];
    if (counts.queued > 0) parts.push(`${counts.queued} en espera`);
    if (counts.dropped > 0) parts.push(`${plural(counts.dropped, 'descartado', 'descartados')} en total`);
    if (counts.escalated > 0) parts.push(`${plural(counts.escalated, 'pasado', 'pasados')} al agente padre en total`);
    lead = { tone: 'ok', text: 'Los avisos a los agentes están al día.', why: `${parts.join(' · ')}.` };
  }
  return { lead, source, counts, rows };
}

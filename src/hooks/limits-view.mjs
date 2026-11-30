export function peakWindow(provider) {
  const windows = Array.isArray(provider?.windows) ? provider.windows : [];
  let peak = null;
  for (const w of windows) if (Number.isFinite(w?.percent) && (!peak || w.percent > peak.percent)) peak = w;
  return peak;
}

const RAIL_WINDOWS = [['session', 'Sesión 5 h', ['Sesión · 5 h']], ['weekly', 'Semanal', ['Semanal · todos los modelos', 'Semanal']]];
export function railWindows(provider) {
  const windows = Array.isArray(provider?.windows) ? provider.windows : [];
  const out = [];
  for (const [key, short, labels] of RAIL_WINDOWS) {
    const w = windows.find(x => labels.includes(x?.label) && Number.isFinite(x.percent));
    if (w) { const percent = Math.round(w.percent); out.push({ key, label: short, percent, tone: toneOf(percent) }); }
  }
  return out;
}

export function toneOf(percent) {
  if (percent >= 90) return 'danger';
  if (percent >= 70) return 'warn';
  return 'ok';
}

export function resetIn(resetsAt, now = Date.now()) {
  const t = typeof resetsAt === 'number' ? resetsAt : Date.parse(resetsAt);
  if (!Number.isFinite(t)) return '';
  const min = Math.ceil((t - now) / 60000);
  if (min <= 0) return 'ya';
  if (min < 60) return `en ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return min % 60 ? `en ${h} h ${min % 60} min` : `en ${h} h`;
  return `en ${Math.floor(h / 24)} d`;
}

const toMs = value => (typeof value === 'number' ? value : Date.parse(value));
const DAYS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];

export function resetAbsolute(resetsAt, now = Date.now()) {
  const t = toMs(resetsAt);
  if (!Number.isFinite(t)) return '';
  const d = new Date(t), n = new Date(now);
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return d.toDateString() === n.toDateString() ? hm : `${DAYS[d.getDay()]} ${hm}`;
}

export function resetLabel(resetsAt, now = Date.now()) {
  const abs = resetAbsolute(resetsAt, now);
  return abs ? `${abs} · ${resetIn(resetsAt, now)}` : '';
}

export function paceOf(resetsAt, windowSeconds, now = Date.now()) {
  const t = toMs(resetsAt);
  if (!Number.isFinite(t) || !Number.isFinite(windowSeconds) || windowSeconds <= 0) return null;
  const total = windowSeconds * 1000;
  return Math.round(Math.min(100, Math.max(0, ((now - (t - total)) / total) * 100)));
}

const STALE_AFTER_MS = 5 * 60000;
const shortAge = ms => {
  const s = Math.max(0, Math.floor(ms / 1000));
  if (s < 60) return `hace ${s} s`;
  const min = Math.floor(s / 60);
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  return h < 24 ? `hace ${h} h` : `hace ${Math.floor(h / 24)} d`;
};

export function freshness(data, now = Date.now()) {
  const providers = Array.isArray(data?.providers) ? data.providers : [];
  const times = providers.map(p => Date.parse(p?.updatedAt)).filter(Number.isFinite);
  if (!times.length) return { text: null, stale: false, reason: null };
  const age = now - Math.min(...times);
  const stale = age > STALE_AFTER_MS;
  const reasons = providers.filter(p => p?.reason).map(p => `${p.label}: ${p.reason}${p.retryAt ? ` · ${retryText(p.retryAt, now)}` : ''}`);
  return { text: `Actualizado ${shortAge(age)}`, stale, reason: stale ? (reasons.join(' ') || 'Sin lectura reciente de los proveedores') : null };
}

const agoText = (value, now) => {
  const t = Date.parse(value);
  if (!Number.isFinite(t)) return null;
  const min = Math.max(0, Math.floor((now - t) / 60000));
  if (min < 1) return 'hace un momento';
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  return h < 24 ? `hace ${h} h` : `hace ${Math.floor(h / 24)} d`;
};

const retryText = (value, now) => {
  const t = Date.parse(value);
  if (!Number.isFinite(t)) return null;
  return `reintenta en ${Math.max(1, Math.ceil((t - now) / 60000))} min`;
};

export function summarize(data, now = Date.now()) {
  const providers = Array.isArray(data?.providers) ? data.providers : [];
  return providers.map(p => {
    const peak = peakWindow(p);
    const percent = peak ? Math.round(peak.percent) : null;
    return {
      id: p.id,
      label: p.label,
      plan: p.plan ?? null,
      available: !!p.available,
      reason: p.reason ?? null,
      status: p.status ?? null,
      stale: p.stale === true,
      staleSince: p.stale ? agoText(p.staleSince, now) : null,
      retryAt: p.retryAt ?? null,
      retry: p.retryAt ? retryText(p.retryAt, now) : null,
      percent,
      rail: railWindows(p),
      tone: percent == null ? 'ok' : toneOf(percent),
      windows: (Array.isArray(p.windows) ? p.windows : []).map(w => {
        const pc = Math.round(Number.isFinite(w.percent) ? w.percent : 0);
        return { label: w.label, percent: pc, tone: toneOf(pc), reset: resetIn(w.resetsAt, now), resetAt: resetAbsolute(w.resetsAt, now), resetLabel: resetLabel(w.resetsAt, now), pace: paceOf(w.resetsAt, w.windowSeconds, now) };
      })
    };
  });
}

// «71 %» con espacio fino no separable (U+202F).
export const pctText = n => `${n} %`;

// Frase de ritmo de una ventana resumida: uso frente a tiempo transcurrido (±5 puntos).
export function paceText(w) {
  if (w?.pace == null || !Number.isFinite(w.percent)) return null;
  if (w.percent < w.pace - 5) return `Vas holgado: ${pctText(w.percent)} usado con el ${pctText(w.pace)} del periodo`;
  if (w.percent > w.pace + 5) return 'Vas rápido: a este ritmo llegas al límite antes del reinicio';
  return 'Vas al ritmo';
}

// Filas del reposo: hasta 3 proveedores todos; con más, los 2 más cargados y el resto oculto.
export function railSelection(rows) {
  const list = Array.isArray(rows) ? rows : [];
  if (list.length <= 3) return { shown: list, hidden: [] };
  const sorted = [...list].sort((a, b) => (b.percent ?? -1) - (a.percent ?? -1));
  return { shown: sorted.slice(0, 2), hidden: sorted.slice(2) };
}

const hhmm = value => {
  const t = typeof value === 'number' ? value : Date.parse(value);
  if (!Number.isFinite(t)) return null;
  const d = new Date(t);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

const accountName = (id, limits) => {
  const providers = Array.isArray(limits?.providers) ? limits.providers : [];
  return providers.find(p => p.id === id)?.label ?? id;
};

export function queueNote(entry, limits = null) {
  if (entry?.state === 'waiting') {
    const hora = hhmm(entry.notBefore);
    return hora ? `en espera de cuota hasta ${hora}` : 'en espera de cuota';
  }
  if ((entry?.state === 'moved' || entry?.state === 'rerouted') && entry.to) return `movida a cuenta ${accountName(entry.to, limits)}`;
  return null;
}

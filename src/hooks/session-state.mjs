// Fuente única del vocabulario de estado de una sesión de terminal.
// Módulo puro: sin React, sin DOM, sin imports.

/** Tonos: working lima, attention ámbar (solo "te necesita"), error rojo, success verde verificado, idle tinta. */
export const TONES = Object.freeze(['working', 'attention', 'error', 'success', 'idle']);

const obj = value => (value && typeof value === 'object' ? value : {});
const str = value => (typeof value === 'string' ? value : '');

const result = (tone, label, detail = '') => ({ tone, label, detail, needsYou: tone === 'attention' });

/**
 * Estado visible de una sesión. La primera regla que aplica gana.
 * @param {object} [input]
 * @returns {{tone: string, label: string, detail: string, needsYou: boolean}}
 */
export function sessionState(input) {
  const i = obj(input);
  const run = obj(i.run);
  const blocker = i.blocker && typeof i.blocker === 'object' ? i.blocker : null;
  const quota = obj(i.quota);
  const integration = obj(i.integration);
  const title = blocker ? str(blocker.title) : '';

  if (i.connected === false) return result('idle', 'Sin conexión');
  if (i.permission) return result('attention', 'Te necesita', 'Pide permiso');
  if (i.question) return result('attention', 'Te necesita', 'Hace una pregunta');
  if (blocker && blocker.autonomy === 'ask_user') return result('attention', 'Te necesita', title);
  if (quota.state === 'waiting') {
    return result('idle', 'En espera', quota.notBefore ? `Cuota · se reanuda ${quota.notBefore}` : 'Cuota');
  }
  if (blocker && blocker.autonomy === 'orchestrator') return result('idle', 'En espera', title);
  if (blocker || run.phase === 'blocked') return result('error', 'Bloqueada', title);
  if (integration.status === 'conflict') return result('error', 'Bloqueada', 'Conflicto al integrar');
  if (integration.status === 'rejected') return result('error', 'Bloqueada', 'Integración rechazada');

  switch (run.phase) {
    case 'agent': return result('working', 'Trabajando');
    case 'checks': return result('working', 'Verificando');
    case 'repair': return result('working', 'Reparando');
    case 'judge': return result('working', 'Juzgando');
    case 'children': return result('working', 'Coordinando');
    case 'waiting': return result('idle', 'En espera');
    case 'cancelled': return result('idle', 'Cancelado');
    default:
  }
  switch (integration.status) {
    case 'queued': return result('idle', 'En cola');
    case 'merging': return result('working', 'Integrando');
    case 'merged': return result('success', 'Integrada');
    default:
  }
  if (run.phase === 'completed') return result('success', 'Lista', str(i.summary));
  if (i.preparing) return result('working', 'Preparando');
  if (i.delegating) return result('working', 'Esperando');
  if (i.running || i.declared === 'working') return result('working', 'Trabajando');
  if (i.turn) return result('attention', 'Te necesita', 'Terminó · tu turno');
  if (i.declared === 'review') return result('idle', 'Lista para revisar');
  if (i.declared === 'blocked') return result('attention', 'Te necesita', 'Declaró un bloqueo');
  return result('idle', 'En espera');
}

/** Pares [en curso, hecho] por tipo de paso. */
export const STEP_VERBS = Object.freeze({
  read: Object.freeze(['Leyendo', 'Leyó']),
  edit: Object.freeze(['Editando', 'Editó']),
  shell: Object.freeze(['Ejecutando', 'Ejecutó']),
  search: Object.freeze(['Buscando', 'Buscó']),
  web: Object.freeze(['Consultando', 'Consultó']),
  agent: Object.freeze(['Delegando a', 'Delegó a']),
  todo: Object.freeze(['Actualizando el plan', 'Actualizó el plan']),
  other: Object.freeze(['Usando', 'Usó']),
});

/** Verbo de un paso: 'running' devuelve el gerundio, otro estado el pasado. */
export function stepVerb(kind, status) {
  const pair = Object.hasOwn(STEP_VERBS, kind) ? STEP_VERBS[kind] : STEP_VERBS.other;
  return status === 'running' ? pair[0] : pair[1];
}

/** Tono y palabra de un paso; solo lo que no salió bien añade palabra. */
export function stepState(status) {
  switch (status) {
    case 'running': return { tone: 'working', word: '' };
    case 'error': return { tone: 'error', word: 'Falló' };
    case 'stopped': return { tone: 'idle', word: 'Detenida' };
    case 'pending':
    case 'waiting': return { tone: 'attention', word: 'En espera' };
    default: return { tone: 'idle', word: '' };
  }
}

/** Tono y etiqueta de un hijo de delegación. */
export function childState(status, options) {
  if (obj(options).reused) return { tone: 'idle', label: 'Reutilizado' };
  switch (status) {
    case 'pending': return { tone: 'idle', label: 'En cola' };
    case 'running': return { tone: 'working', label: 'En curso' };
    case 'done':
    case 'completed': return { tone: 'success', label: 'Aceptado' };
    case 'blocked': return { tone: 'attention', label: 'Bloqueado' };
    case 'failed':
    case 'error': return { tone: 'error', label: 'Falló' };
    case 'skipped': return { tone: 'idle', label: 'Omitido' };
    case 'cancelled': return { tone: 'idle', label: 'Cancelado' };
    default: return { tone: 'idle', label: 'Sin estado' };
  }
}

/** Clasifica un bloqueo: 'needs-you' | 'self' | 'failed' | null. */
export function blockerKind(blocker) {
  if (!blocker || typeof blocker !== 'object') return null;
  if (blocker.autonomy === 'ask_user') return 'needs-you';
  if (blocker.autonomy === 'orchestrator') return 'self';
  if (blocker.category === 'rate_limit' && blocker.retryAt) return 'self';
  return 'failed';
}

const engine = side => {
  const s = obj(side);
  return str(s.model) || str(s.client);
};

/** Nota de sistema para un evento quota.queue, o null. */
export function quotaNote(event) {
  if (!event || typeof event !== 'object') return null;
  const state = event.state === 'moved' ? 'rerouted' : event.state;
  if (state === 'rerouted') {
    return { kind: 'rerouted', title: 'Cambió de motor', text: `${engine(event.from)} → ${engine(event.to)}` };
  }
  if (state === 'waiting') {
    return {
      kind: 'waiting',
      title: 'Espera cuota',
      text: event.notBefore ? `Se reanuda sola ${event.notBefore}` : 'Sin hora de reanudación',
    };
  }
  if (state === 'resumed') {
    const to = obj(event.to).model;
    return { kind: 'resumed', title: 'Reanudó', text: to ? `Con ${to}` : 'Reanudó' };
  }
  return null;
}

const flag = value => (value === true ? 'success' : value === false ? 'error' : 'idle');

/** Cierre en tres partes: ejecución, aceptación, integración. */
export function closure(input) {
  const i = obj(input);
  let integration;
  switch (i.integration) {
    case 'merged': integration = { tone: 'success', label: 'Integrada en main' }; break;
    case 'queued':
    case 'merging': integration = { tone: 'idle', label: 'Integración en cola' }; break;
    case 'conflict': integration = { tone: 'error', label: 'Integración con conflicto' }; break;
    case 'rejected': integration = { tone: 'error', label: 'Integración rechazada' }; break;
    default: integration = { tone: 'idle', label: 'Integración sin enviar' };
  }
  return [
    { key: 'execution', label: 'Ejecución', tone: flag(i.execution) },
    { key: 'acceptance', label: 'Aceptación', tone: flag(i.acceptance) },
    { key: 'integration', ...integration },
  ];
}

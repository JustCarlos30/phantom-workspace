export function pinnedRef(contextRefs, path) {
  if (typeof path !== 'string' || !path) return null;
  return (Array.isArray(contextRefs) ? contextRefs : []).find(ref => ref && (ref.path === path || ref.ref?.path === path)) || null;
}

export function readerKind(path) {
  return typeof path === 'string' && /\.(md|markdown)$/i.test(path) ? 'markdown' : 'code';
}

export function emptyMessage(tab, query) {
  const text = typeof query === 'string' ? query.trim() : '';
  if (text) return `Sin resultados para “${text}”.`;
  return tab === 'decisions' ? 'Aún no hay decisiones. Declara la primera para que los agentes la recuerden.' : 'Este proyecto no tiene documentos Markdown.';
}

export function compactionBlocked(chat, connected = true) {
  if (!connected || !chat) return 'Conecta con el host para consultar la compactación.';
  if (terminalDestination(chat)) return 'La conversación de origen quedó en solo lectura.';
  if (!['opencode', 'codex'].includes(chat.provider)) return 'Compactación explícita no integrada para este proveedor; el historial se conserva.';
  if (chat.running || chat.operation) return 'Espera a que termine la operación en curso.';
  if (chat.queue?.length) return 'Resuelve la cola antes de compactar o abrir otra sesión.';
  if (!chat.sessionId) return 'Primero inicia una conversación con este proveedor.';
  return '';
}

export const TERMINAL_SUMMARY_LIMIT = 32768;

export function validTerminalSummary(summary) {
  return typeof summary === 'string' && summary.length <= TERMINAL_SUMMARY_LIMIT && !!summary.trim();
}

export function terminalDestination(chat) {
  const destination = chat?.terminalContinuation ?? chat?.meta?.terminalContinuation;
  return destination?.status === 'done' ? destination : null;
}

export function terminalContinuationBlocked(chat, connected, busy = false) {
  if (!connected || !chat) return 'Conecta con el host para continuar en otra terminal.';
  if (terminalDestination(chat)) return 'La conversación de origen quedó en solo lectura.';
  if (chat.running || chat.operation || busy) return 'Espera a que termine la operación en curso.';
  if (chat.queue?.length) return 'Resuelve la cola antes de continuar en otra terminal.';
  return '';
}

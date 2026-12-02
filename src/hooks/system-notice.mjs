const HEADS = ['[Aviso automático de Phantom Workspace; no es un mensaje del usuario]', '[Relevo de sesión de Phantom Workspace; no es un mensaje del usuario]'];
const STATUS = { completed: 'completado', blocked: 'bloqueado', failed: 'falló', review: 'en revisión' };

export function parseSystemNotice(text) {
  const raw = String(text ?? '').trimStart();
  const head = HEADS.find(h => raw.startsWith(h) || raw.startsWith(h.slice(0, h.indexOf(';') + 1)));
  if (!head) return null;
  const body = raw.slice(raw.indexOf(']') + 1).trim();
  const wake = /^El encargo Phantom (\S+) terminó\. Estado en Phantom: ([^.\s]+)\./.exec(body);
  if (wake) {
    const status = wake[2];
    const tone = status === 'completed' ? 'done' : status === 'blocked' || status === 'failed' ? 'error' : 'info';
    return { tone, text: `Encargo ${wake[1].slice(0, 13)} · ${STATUS[status] ?? status}` };
  }
  const first = (/^.*?[.!?](?=\s|$)/.exec(body)?.[0] ?? body).replace(/`/g, '').trim();
  const sentence = first || 'Aviso automático';
  const tone = /se bloqueó|falló/.test(sentence) ? 'error' : /atascó|atorado|sin eventos|bucle|reparación|esperando/.test(sentence) ? 'live' : 'info';
  return { tone, text: sentence };
}

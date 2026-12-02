export const AUTO_NOTICE_HEAD = '[Aviso automático de Phantom Workspace; no es un mensaje del usuario]';

export function autoNotice(text) {
  const value = String(text ?? '').trimStart();
  if (!value.startsWith(AUTO_NOTICE_HEAD)) return null;
  return { text: value.slice(AUTO_NOTICE_HEAD.length).trim() };
}

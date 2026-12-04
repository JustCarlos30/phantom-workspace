// Claude Code trata un write único texto+'\r' como pegado: el Enter queda dentro del campo.
// Se envía el texto, una pausa y el Enter aparte; si el texto sigue en el prompt se reintenta solo el Enter.
const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function submitToPty({ write, id, text, pending, delayMs = 150, confirmMs = 500, retries = 2, sleep = defaultSleep }) {
  write(id, text);
  await sleep(delayMs);
  write(id, '\r');
  if (typeof pending !== 'function') return;
  for (let left = retries; left > 0; left--) {
    await sleep(confirmMs);
    if (!pending()) return;
    write(id, '\r');
  }
}

export function promptHolds(lines, text) {
  const probe = String(text ?? '').trim().slice(0, 24);
  if (!probe || !Array.isArray(lines)) return false;
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = String(lines[i] ?? '').trimStart();
    if (line.startsWith('❯') || line.startsWith('>')) return line.includes(probe);
  }
  return false;
}

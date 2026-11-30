import os from 'node:os';

export function resolveNice(env = process.env) {
  const raw = env.PHANTOM_AGENT_NICE;
  if (raw === undefined || raw === '') return 10;
  const text = String(raw).trim();
  if (!/^\d+$/.test(text)) return null;
  const value = Number(text);
  return value >= 0 && value <= 19 ? value : null;
}

export function resetOwnPriority({ getPriority, setPriority } = os) {
  try {
    if (getPriority(0) >= 0) return false;
    setPriority(0, 0);
    return true;
  } catch { return false; }
}

export function lowerPriority(pid, nice = resolveNice(process.env)) {
  if (nice === null || nice === undefined || !Number.isInteger(pid) || pid <= 0) return false;
  try {
    const current = os.getPriority(pid);
    if (current >= nice) return false;
    os.setPriority(pid, nice);
    return true;
  } catch { return false; }
}

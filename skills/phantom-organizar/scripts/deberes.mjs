// Deberes sin cerrar: tareas del harness bloqueadas, sin correr o en recuperación (skill phantom-organizar, «Medir»).
// Solo lectura: usa `phantom list --json`.
// Uso: node skills/phantom-organizar/scripts/deberes.mjs [--dias N]   N es la antigüedad mínima en días (por defecto 1).
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const flag = process.argv.indexOf('--dias');
const minDays = flag > -1 ? Number(process.argv[flag + 1]) : 1;
const OPEN = { blocked: 'bloqueada', ready: 'sin correr', recovering: 'en recuperación' };

const raw = JSON.parse(execFileSync('phantom', ['list', '--json'], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 }));
const tasks = Array.isArray(raw) ? raw : raw.tasks ?? [];
const now = Date.now();
const days = (task) => (now - Date.parse(task.updatedAt ?? task.createdAt)) / 864e5;
const repo = (task) => {
  const common = task.project?.commonDir;
  if (common) return path.basename(common.endsWith('.git') ? path.dirname(common) : common);
  return path.basename(String(task.contract?.workspace ?? '?'));
};

const open = tasks.filter((task) => task.status in OPEN && days(task) >= minDays);
const byStatus = {};
const byRepo = {};
for (const task of open) {
  const age = Number(days(task).toFixed(1));
  const entry = (byStatus[OPEN[task.status]] ??= { tareas: 0, diasMin: age, diasMax: age });
  entry.tareas += 1;
  entry.diasMin = Math.min(entry.diasMin, age);
  entry.diasMax = Math.max(entry.diasMax, age);
  byRepo[repo(task)] = (byRepo[repo(task)] ?? 0) + 1;
}

console.log(JSON.stringify({
  tareas: tasks.length,
  sinCerrar: open.length,
  antiguedadMinimaDias: minDays,
  porEstado: byStatus,
  porRepositorio: Object.fromEntries(Object.entries(byRepo).sort((a, b) => b[1] - a[1])),
}, null, 2));

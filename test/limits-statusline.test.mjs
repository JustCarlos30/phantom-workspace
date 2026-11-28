import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createLimits } from '../host/limits.mjs';

const script = fileURLToPath(new URL('../scripts/statusline-limits.mjs', import.meta.url));
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'phantom-sl-'));
const stateFile = xdg => path.join(xdg, 'phantom-workspace', 'claude-rate-limits.json');
const run = (input, xdg, extra = {}) => spawnSync(process.execPath, [script], { input, encoding: 'utf8', env: { ...process.env, XDG_STATE_HOME: xdg, ...extra } });

test('payload completo escribe ambas ventanas y imprime resumen', () => {
  const xdg = tmp();
  const r = run(JSON.stringify({ rate_limits: { five_hour: { used_percentage: 12, resets_at: 1800000000 }, seven_day: { used_percentage: 40, resets_at: 1800500000 } } }), xdg);
  assert.equal(r.status, 0);
  assert.equal(r.stdout.trim(), '5h 12% · 7d 40%');
  const data = JSON.parse(fs.readFileSync(stateFile(xdg), 'utf8'));
  assert.deepEqual(data.windows.map(w => w.id), ['five_hour', 'seven_day']);
  assert.equal(data.windows[0].resetsAt, new Date(1800000000 * 1000).toISOString());
  assert.ok(Date.parse(data.observedAt));
});

test('payload parcial solo guarda la ventana presente', () => {
  const xdg = tmp();
  const r = run(JSON.stringify({ rate_limits: { seven_day: { used_percentage: 7, resets_at: 1800000000 } } }), xdg);
  assert.equal(r.stdout.trim(), '7d 7%');
  assert.deepEqual(JSON.parse(fs.readFileSync(stateFile(xdg), 'utf8')).windows.map(w => w.id), ['seven_day']);
});

test('sin rate_limits no escribe y sale 0', () => {
  const xdg = tmp();
  const r = run(JSON.stringify({ model: 'x' }), xdg);
  assert.equal(r.status, 0);
  assert.equal(r.stdout.trim(), '');
  assert.equal(fs.existsSync(stateFile(xdg)), false);
});

test('JSON inválido no falla', () => {
  const xdg = tmp();
  const r = run('{no json', xdg);
  assert.equal(r.status, 0);
  assert.equal(r.stdout.trim(), '');
  assert.equal(fs.existsSync(stateFile(xdg)), false);
});

test('escritura atómica, sin tokens ni restos tmp, y cadena antepone salida', () => {
  const xdg = tmp();
  const payload = { session_id: 'SECRET-TOKEN', access_token: 'sk-secret', rate_limits: { five_hour: { used_percentage: 1, resets_at: 1800000000, token: 'sk-secret' } } };
  const r = run(JSON.stringify(payload), xdg, { PHANTOM_STATUSLINE_CHAIN: 'echo prev' });
  assert.equal(r.stdout.trim(), 'prev 5h 1%');
  const raw = fs.readFileSync(stateFile(xdg), 'utf8');
  assert.ok(!raw.includes('secret') && !raw.includes('SECRET'));
  assert.deepEqual(Object.keys(JSON.parse(raw)).sort(), ['observedAt', 'windows']);
  assert.deepEqual(fs.readdirSync(path.dirname(stateFile(xdg))), ['claude-rate-limits.json']);
});

// --- limits ---
const usage = { five_hour: { utilization: 10, resets_at: '2030-01-01T00:00:00Z' }, seven_day: { utilization: 20, resets_at: '2030-01-02T00:00:00Z' }, seven_day_opus: { utilization: 30, resets_at: '2030-01-02T00:00:00Z' } };
function setup(file) {
  const home = tmp();
  fs.mkdirSync(path.join(home, '.claude'));
  fs.writeFileSync(path.join(home, '.claude', '.credentials.json'), JSON.stringify({ claudeAiOauth: { accessToken: 't', expiresAt: Date.now() + 3600000 } }));
  const xdg = tmp();
  const statePath = stateFile(xdg);
  const fetchImpl = async () => ({ ok: true, status: 200, json: async () => usage });
  return { limits: createLimits({ home, env: {}, fetchImpl, statePath }), statePath };
}
const writeState = (p, obj) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, typeof obj === 'string' ? obj : JSON.stringify(obj)); };
const fresh = (offset = 1000) => ({ observedAt: new Date(Date.now() + offset).toISOString(), windows: [{ id: 'five_hour', percent: 55, resetsAt: '2030-01-01T05:00:00.000Z' }, { id: 'seven_day', percent: 66, resetsAt: '2030-01-03T00:00:00.000Z' }] });
const claudeWins = r => Object.fromEntries(r.providers.find(p => p.id === 'claude').windows.map(w => [w.label, w.percent]));

test('limits fusiona archivo fresco y conserva ventanas por modelo', async () => {
  const { limits, statePath } = setup();
  await limits.read();
  writeState(statePath, fresh());
  const w = claudeWins(await limits.read());
  assert.equal(w['Sesión · 5 h'], 55);
  assert.equal(w['Semanal · todos los modelos'], 66);
  assert.equal(w['Semanal · Opus'], 30);
});

test('limits ignora archivo viejo o corrupto', async () => {
  const { limits, statePath } = setup();
  await limits.read();
  writeState(statePath, { ...fresh(), observedAt: new Date(Date.now() - 11 * 60000).toISOString() });
  assert.equal(claudeWins(await limits.read())['Sesión · 5 h'], 10);
  writeState(statePath, '{corrupto');
  assert.equal(claudeWins(await limits.read())['Sesión · 5 h'], 10);
});

test('limits emite limits.changed al escribir el archivo y stop cierra el watcher', async () => {
  const { limits, statePath } = setup();
  await limits.read();
  const seen = [];
  limits.subscribe(d => seen.push(d));
  limits.start();
  await new Promise(r => setTimeout(r, 300));
  const before = seen.length;
  writeState(statePath, fresh());
  const deadline = Date.now() + 3000;
  while (seen.length === before && Date.now() < deadline) await new Promise(r => setTimeout(r, 50));
  assert.ok(seen.length > before);
  assert.equal(claudeWins(seen.at(-1))['Sesión · 5 h'], 55);
  limits.stop();
  const after = seen.length;
  writeState(statePath, { ...fresh(2000), windows: [{ id: 'five_hour', percent: 77, resetsAt: null }] });
  await new Promise(r => setTimeout(r, 400));
  assert.equal(seen.length, after);
});

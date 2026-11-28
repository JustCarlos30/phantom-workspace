#!/usr/bin/env node
// Claude Code status line hook: stores only the plan rate-limit windows for
// Phantom's live rail and prints a short summary. Never fails the status line.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const stdin = (() => { try { return fs.readFileSync(0, 'utf8'); } catch { return ''; } })();

const IDS = [['five_hour', '5h'], ['seven_day', '7d']];
let line = '';
try {
  const limits = JSON.parse(stdin)?.rate_limits;
  const windows = [];
  const parts = [];
  for (const [id, short] of IDS) {
    const w = limits?.[id];
    const percent = Number(w?.used_percentage);
    if (!w || w.used_percentage == null || !Number.isFinite(percent)) continue;
    const resets = Number(w.resets_at);
    const resetsAt = w.resets_at != null && Number.isFinite(resets) ? new Date(resets * 1000) : null;
    windows.push({ id, percent: Math.min(100, Math.max(0, percent)), resetsAt: resetsAt && !Number.isNaN(resetsAt.getTime()) ? resetsAt.toISOString() : null });
    parts.push(`${short} ${Math.round(percent)}%`);
  }
  line = parts.join(' · ');
  if (windows.length) {
    const file = path.join(process.env.XDG_STATE_HOME || path.join(os.homedir(), '.local', 'state'), 'phantom-workspace', 'claude-rate-limits.json');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ observedAt: new Date().toISOString(), windows }));
    fs.renameSync(tmp, file);
  }
} catch {}

let prefix = '';
const chain = process.env.PHANTOM_STATUSLINE_CHAIN;
if (chain) {
  try {
    const result = spawnSync(chain, { input: stdin, shell: true, encoding: 'utf8', timeout: 5000 });
    prefix = String(result.stdout || '').trim();
  } catch {}
}
process.stdout.write([prefix, line].filter(Boolean).join(' ') + '\n');
process.exit(0);

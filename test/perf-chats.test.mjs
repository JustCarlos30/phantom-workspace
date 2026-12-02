import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./perf-chats.mjs', import.meta.url));
const run = (...args) => JSON.parse(execFileSync(process.execPath, [script, ...args], { encoding: 'utf8' }));

test('--quick produce el JSON esperado', () => {
  const report = run('--quick');
  assert.equal(report.schemaVersion, 1);
  assert.equal(report.kind, 'phantom-perf-chats');
  assert.equal(report.config.quick, true);
  assert.equal(report.perChat.length, report.config.chats);
  for (const c of report.perChat) {
    assert.ok(c.bytes > 0);
    assert.ok(c.encodeApplyMs >= 0 && c.hubMs >= 0 && c.mergeMs >= 0);
    assert.equal(c.finalMessages, 1);
  }
  for (const m of ['encodeApplyMs', 'hubMs', 'mergeMs', 'bytes']) assert.equal(report.summary[m].count, report.config.chats);
  assert.ok(report.total.bytes > 0);
  assert.ok('eventLoopDelayMs' in report);
});

test('--chats ajusta el número de chats y los bytes son reproducibles', () => {
  const a = run('--quick', '--chats', '2'), b = run('--quick', '--chats', '2');
  assert.equal(a.perChat.length, 2);
  assert.equal(a.total.bytes, b.total.bytes);
});

test('--compare calcula ratios p50/p95', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pw-perf-chats-'));
  try {
    const a = run('--quick'), b = structuredClone(a);
    b.summary.bytes.p50 = a.summary.bytes.p50 * 2;
    const fa = path.join(dir, 'a.json'), fb = path.join(dir, 'b.json');
    fs.writeFileSync(fa, JSON.stringify(a)); fs.writeFileSync(fb, JSON.stringify(b));
    const out = run('--compare', fa, fb);
    assert.equal(out['bytes.p50'].ratio, 2);
    assert.equal(out['bytes.p95'].ratio, 1);
    assert.ok('hubMs.p95' in out && 'mergeMs.p50' in out);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

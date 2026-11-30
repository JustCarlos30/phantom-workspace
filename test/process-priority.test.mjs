import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { lowerPriority, resolveNice, resetOwnPriority } from '../host/process-priority.mjs';

function sleeper() { return spawn(process.execPath, ['-e', 'setTimeout(()=>{},30000)'], { stdio: 'ignore' }); }

test('default nice is 10', () => assert.equal(resolveNice({}), 10));
test('env override', () => assert.equal(resolveNice({ PHANTOM_AGENT_NICE: '5' }), 5));
test("'off' disables", () => assert.equal(resolveNice({ PHANTOM_AGENT_NICE: 'off' }), null));
test('invalid values disable', () => {
  for (const v of ['abc', '-1', '20', '1.5']) assert.equal(resolveNice({ PHANTOM_AGENT_NICE: v }), null, v);
});
test('nonexistent pid does not throw', () => assert.doesNotThrow(() => lowerPriority(2 ** 22 + 12345, 10)));
test('lowers priority of a child and never lowers a higher nice', () => {
  const child = sleeper();
  try {
    const base = os.getPriority(child.pid);
    assert.equal(lowerPriority(child.pid, 15), base < 15);
    const after = os.getPriority(child.pid);
    assert.ok(after >= base);
    assert.equal(lowerPriority(child.pid, 12), false);
    assert.equal(os.getPriority(child.pid), after);
  } finally { child.kill('SIGKILL'); }
});
test('resetOwnPriority sets negative priority to 0', () => {
  const calls = [];
  assert.equal(resetOwnPriority({ getPriority: () => -8, setPriority: (...a) => calls.push(a) }), true);
  assert.deepEqual(calls, [[0, 0]]);
});
test('resetOwnPriority leaves priority >= 0 untouched', () => {
  for (const value of [0, 5]) {
    const calls = [];
    assert.equal(resetOwnPriority({ getPriority: () => value, setPriority: (...a) => calls.push(a) }), false);
    assert.equal(calls.length, 0);
  }
});
test('resetOwnPriority does not throw when setPriority fails', () => {
  const failing = { getPriority: () => -8, setPriority: () => { throw new Error('EACCES'); } };
  assert.doesNotThrow(() => assert.equal(resetOwnPriority(failing), false));
});
test('null nice does nothing', () => assert.equal(lowerPriority(process.pid, null), false));

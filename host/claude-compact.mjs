import { execFile } from 'node:child_process';

const MAX_LINE = 8 * 1024 * 1024;
const UNVERIFIED = 'Claude no confirmó una compactación nativa completa; el resultado queda sin verificar';

export const claudeCompactArgs = ({ sessionId, model }) => ['-p', '--output-format', 'stream-json', '--verbose', '--resume', sessionId, ...(model ? ['--model', model] : [])];

const textOf = content => typeof content === 'string' ? content : Array.isArray(content) ? content.map(part => typeof part?.text === 'string' ? part.text : '').join('') : '';
const tokens = value => Number.isFinite(value) ? value : undefined;

export function claudeCompactResult(events) {
  const list = Array.isArray(events) ? events.filter(event => event && typeof event === 'object') : [];
  const result = list.findLast(event => event.type === 'result');
  const fail = detail => { throw new Error(`${UNVERIFIED}${detail ? `: ${detail}` : ''}`); };
  if (!list.some(event => event.type === 'system' && event.subtype === 'status' && event.compact_result === 'success')) fail(result?.is_error ? textOf(result.result) : '');
  const boundary = list.findIndex(event => event.type === 'system' && event.subtype === 'compact_boundary' && event.compact_metadata?.trigger === 'manual');
  if (boundary < 0) fail();
  const summary = list.slice(boundary + 1).filter(event => event.type === 'user').map(event => textOf(event.message?.content).trim()).find(Boolean);
  if (!summary) fail();
  if (!result || result.is_error) fail(result?.is_error ? textOf(result.result) || String(result.subtype || '') : '');
  const metadata = list[boundary].compact_metadata;
  const sessionId = [list[boundary].session_id, result.session_id].find(id => typeof id === 'string' && id);
  const out = { kind: 'native', source: 'claude -p /compact', sessionId, summary };
  const pre = tokens(metadata.pre_tokens), post = tokens(metadata.post_tokens);
  if (pre !== undefined) out.preTokens = pre;
  if (post !== undefined) out.postTokens = post;
  return out;
}

export function driveClaudeCompaction(child, { signal } = {}) {
  return new Promise((resolve, reject) => {
    const events = [];
    let buffer = '', done = false, code;
    const kill = name => { try { process.kill(-child.pid, name); } catch { try { child.kill(name); } catch { /* Already gone. */ } } };
    const finish = fn => value => { if (done) return; done = true; signal?.removeEventListener('abort', onAbort); fn(value); };
    const ok = finish(resolve), bad = finish(reject);
    const onAbort = () => { kill('SIGTERM'); setTimeout(() => kill('SIGKILL'), 1500).unref(); bad(signal.reason ?? new Error('Operación cancelada')); };
    const line = raw => { if (!raw.trim()) return; try { events.push(JSON.parse(raw)); } catch { /* Not JSON. */ } };
    if (signal?.aborted) return onAbort();
    signal?.addEventListener('abort', onAbort, { once: true });
    child.stdout.setEncoding?.('utf8');
    child.stdout.on('data', chunk => {
      buffer += chunk;
      let index;
      while ((index = buffer.indexOf('\n')) >= 0) { line(buffer.slice(0, index)); buffer = buffer.slice(index + 1); }
      if (buffer.length > MAX_LINE) buffer = '';
    });
    child.stderr?.resume();
    child.stdin.on('error', () => {});
    child.on('error', error => bad(error));
    child.on('close', exitCode => {
      line(buffer);
      code = exitCode;
      if (code !== 0) return bad(new Error(`Claude terminó con código ${code}; el resultado queda sin verificar`));
      try { ok(claudeCompactResult(events)); } catch (error) { bad(error); }
    });
    child.stdin.end('/compact\n');
  });
}

export function probeClaudeCompaction(bin, cwd, signal) {
  return new Promise((resolve, reject) => {
    execFile(bin, ['--version'], { cwd, signal, timeout: 15000, maxBuffer: 1024 * 1024 }, (error, stdout) => {
      if (error) return reject(error);
      resolve({ kind: 'native', source: 'claude --version', version: String(stdout).trim() });
    });
  });
}

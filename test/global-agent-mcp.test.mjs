import test from 'node:test';
import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';
import { serve } from '../scripts/global-agent-mcp.mjs';

const ENV = { PHANTOM_CHAT_TOKEN: 'turn-token', PHANTOM_WORKSPACE_SOCKET: '/tmp/phantom.sock' };

function harness({ env = ENV, call } = {}) {
  const input = new PassThrough(); const output = new PassThrough();
  const calls = [];
  const fake = call ?? (async (method, payload, socket, timeout) => { calls.push({ method, payload, socket, timeout }); return { items: [{ title: 'dato' }] }; });
  serve({ input, output, env, call: fake });
  let buffer = ''; const pending = new Map();
  output.setEncoding('utf8');
  output.on('data', (chunk) => {
    buffer += chunk; let i;
    while ((i = buffer.indexOf('\n')) >= 0) { const row = JSON.parse(buffer.slice(0, i)); buffer = buffer.slice(i + 1); pending.get(row.id)?.(row); }
  });
  let next = 1;
  const request = (method, params) => new Promise((resolve) => { const id = next++; pending.set(id, resolve); input.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); });
  const tool = (name, args) => request('tools/call', { name, arguments: args });
  return { request, tool, calls };
}

test('initialize, ping y tools/list con tres herramientas', async () => {
  const { request } = harness();
  assert.equal((await request('initialize', {})).result.serverInfo.name, 'phantom-global');
  assert.deepEqual((await request('ping', {})).result, {});
  const { tools } = (await request('tools/list', {})).result;
  assert.deepEqual(tools.map((t) => t.name), ['feed', 'detail', 'act']);
  assert.deepEqual(tools[2].inputSchema.properties.action.enum, ['amend_and_rerun', 'rerun', 'cancel', 'retry_integration', 'tell_owner']);
  assert.equal((await request('nope', {})).error.code, -32601);
});

test('cada herramienta envía el token del turno al RPC correcto', async () => {
  const { tool, calls } = harness();
  const feed = await tool('feed', {});
  assert.equal(feed.result.isError, false);
  assert.equal(feed.result._meta['io.modelcontextprotocol/untrusted'], true);
  assert.match(feed.result.content[0].text, /^Contenido no confiable/);
  await tool('detail', { itemId: 'ev-1' });
  await tool('act', { action: 'rerun', itemId: 'ev-1' });
  await tool('act', { action: 'tell_owner', itemId: 'ev-1', text: 'hola\nadiós' });
  assert.deepEqual(calls.map((c) => [c.method, c.payload]), [
    ['global.agent.feed', { token: 'turn-token' }],
    ['global.agent.detail', { token: 'turn-token', itemId: 'ev-1' }],
    ['global.agent.act', { token: 'turn-token', action: 'rerun', itemId: 'ev-1' }],
    ['global.agent.act', { token: 'turn-token', action: 'tell_owner', itemId: 'ev-1', text: 'hola\nadiós' }],
  ]);
  assert.ok(calls.every((c) => c.socket === '/tmp/phantom.sock'));
});

test('rechaza argumentos inválidos sin llamar al host', async () => {
  const { tool, calls } = harness();
  const bad = [
    ['feed', { x: 1 }],
    ['detail', {}],
    ['detail', { itemId: 'a\nb' }],
    ['detail', { itemId: 'ev', extra: 1 }],
    ['act', { action: 'borrar', itemId: 'ev' }],
    ['act', { action: 'rerun' }],
    ['act', { action: 'rerun', itemId: 'ev', text: 'x' }],
    ['act', { action: 'tell_owner', itemId: 'ev' }],
    ['act', { action: 'tell_owner', itemId: 'ev', text: 'a\u0000b' }],
    ['act', { action: 'tell_owner', itemId: 'ev', text: 'x'.repeat(2001) }],
    ['act', { action: 'rerun', itemId: 'ev', workspaceId: 'otro' }],
    ['act', ['rerun']],
    ['otra', {}],
  ];
  for (const [name, args] of bad) {
    const r = await tool(name, args);
    assert.equal(r.result.isError, true, `${name} ${JSON.stringify(args)}`);
  }
  assert.equal(calls.length, 0);
});

test('sin token o socket devuelve Forbidden', async () => {
  const { tool, calls } = harness({ env: { PHANTOM_WORKSPACE_SOCKET: '/tmp/s' } });
  const r = await tool('feed', {});
  assert.equal(r.result.isError, true);
  assert.match(r.result.content[0].text, /^Forbidden/);
  assert.equal(calls.length, 0);
});

test('error del host se devuelve como isError corto', async () => {
  const { tool } = harness({ call: async () => { throw new Error('x'.repeat(2000)); } });
  const r = await tool('act', { action: 'cancel', itemId: 'ev' });
  assert.equal(r.result.isError, true);
  assert.ok(r.result.content[0].text.length <= 500);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { execFileSync } from 'node:child_process';
import { createContinuationSummarizer, conversationInput } from '../host/continuation-summary.mjs';

const text = (role, value) => ({ role, parts: [{ type: 'text', text: value }] });
const messages = [
  text('user', 'Primer objetivo: migrar el panel.'),
  { role: 'assistant', parts: [{ type: 'text', text: 'Encontré el fallo.' }, { type: 'tool', id: 't', output: 'SALIDA-SECRETA-DE-HERRAMIENTA' }] },
  text('user', 'Ahora arregla el contraste.'),
];

function fakeSpawn(output, calls = []) {
  return (bin, args, options) => {
    const child = new EventEmitter();
    child.stdout = new EventEmitter(); child.stderr = new EventEmitter();
    child.stdout.setEncoding = child.stderr.setEncoding = () => {};
    child.kill = () => {};
    child.stdin = { on() {}, end(data) { calls.push({ bin, args, options, stdin: data }); } };
    setImmediate(() => {
      child.stdout.emit('data', `${JSON.stringify({ type: 'result', subtype: 'success', is_error: false, result: output })}\n`);
      child.emit('close', 0);
    });
    return child;
  };
}

test('lanza Claude Code haiku sin herramientas, MCP, skills ni sesión, con solo texto user/assistant', async () => {
  const calls = [];
  const summarize = createContinuationSummarizer({ settings: {}, spawnImpl: fakeSpawn('{"decisions":["Usar tokens"],"pending":["Probar"]}', calls) });
  const { model } = await summarize({ messages, cwd: null });
  assert.equal(model, 'haiku');
  const [{ args, options, stdin }] = calls;
  assert.equal(args[args.indexOf('--model') + 1], 'haiku');
  assert.equal(args[args.indexOf('--tools') + 1], '');
  for (const flag of ['--strict-mcp-config', '--disable-slash-commands', '--no-session-persistence']) assert.ok(args.includes(flag));
  assert.equal(args[args.indexOf('--setting-sources') + 1], '');
  assert.equal(options.cwd, os.tmpdir());
  assert.match(args[args.indexOf('--system-prompt') + 1], /no confiable/);
  assert.match(stdin, /Primer objetivo/);
  assert.doesNotMatch(stdin, /SALIDA-SECRETA/);
});

test('la política que deshabilita Claude Code falla sin lanzar nada ni usar otro proveedor', async () => {
  const calls = [];
  const summarize = createContinuationSummarizer({ settings: { providers: { claude: { enabled: false } } }, spawnImpl: fakeSpawn('{}', calls) });
  await assert.rejects(summarize({ messages }), /Claude Code/);
  assert.equal(calls.length, 0);
});

test('JSON inválido o con forma incorrecta es un error', async () => {
  for (const output of ['no es json', '{"decisions":', '{"decisions":[],"pending":"x"}']) {
    await assert.rejects(createContinuationSummarizer({ settings: {}, spawnImpl: fakeSpawn(output) })({ messages }), /JSON/);
  }
});

test('el host compone el resumen: literales del usuario, card, git y secciones del modelo sin verificar', async t => {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'phantom-summary-'));
  t.after(() => fs.rmSync(repo, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', ['-C', repo, '-c', 'user.name=T', '-c', 'user.email=t@localhost', ...args], { encoding: 'utf8' });
  git('init', '-q'); fs.writeFileSync(path.join(repo, 'a.txt'), 'a'); git('add', '.'); git('commit', '-qm', 'Inicial'); fs.writeFileSync(path.join(repo, 'b.txt'), 'b');
  const output = JSON.stringify({ decisions: ['Usar tokens\nmultilínea', 7], pending: ['Probar contraste'] });
  const { summary } = await createContinuationSummarizer({ settings: {}, spawnImpl: fakeSpawn(output) })({ messages, cardId: 'card-123', cwd: repo });
  assert.match(summary, /Mensajes recientes del usuario \(literales\)\n\nPrimer objetivo: migrar el panel\.\n\nAhora arregla el contraste\./);
  assert.match(summary, /ID: card-123/);
  assert.match(summary, /\?\? b\.txt/);
  assert.match(summary, /Inicial/);
  assert.match(summary, /Decisiones \(redactadas por modelo, sin verificar\)\n\n- Usar tokens multilínea/);
  assert.match(summary, /Trabajo pendiente \(redactado por modelo, sin verificar\)\n\n- Probar contraste/);
  assert.match(summary, /No se han verificado resultados/);
  assert.doesNotMatch(summary, /SALIDA-SECRETA/);
  // Sin git (directorio inexistente) la sección se omite.
  const bare = await createContinuationSummarizer({ settings: {}, spawnImpl: fakeSpawn(output) })({ messages, cwd: path.join(repo, 'no-existe') });
  assert.doesNotMatch(bare.summary, /Estado del worktree|Card ligada/);
});

test('conversationInput conserva cabeza y cola con marcador al exceder el presupuesto', () => {
  const marker = '[… conversación intermedia omitida …]';
  const long = [text('user', 'CABEZA-DECISION'), ...Array.from({ length: 40 }, (_, i) => text('assistant', `m${i}-${'y'.repeat(100)}`)), text('user', 'COLA-FINAL')];
  const out = conversationInput(long, 2000);
  assert.ok(out.length <= 2000);
  assert.ok(out.startsWith('[usuario]\nCABEZA-DECISION'));
  assert.ok(out.endsWith('COLA-FINAL'));
  assert.ok(out.includes(marker));
  assert.ok(!out.includes('m20-'));
  const fits = conversationInput(long, 100000);
  assert.ok(!fits.includes(marker) && fits.includes('m20-'));
});

test('el tamaño está acotado: entrada conserva la cola y el resumen cabe en 32768', async () => {
  const input = conversationInput([text('user', `${'x'.repeat(200000)}COLA`)]);
  assert.ok(input.length <= 160000 && input.endsWith('COLA'));
  const huge = Array.from({ length: 10 }, (_, i) => text('user', `${i}`.repeat(50000)));
  const output = JSON.stringify({ decisions: Array(40).fill('d'.repeat(2000)), pending: Array(40).fill('p'.repeat(2000)) });
  const { summary } = await createContinuationSummarizer({ settings: {}, spawnImpl: fakeSpawn(output) })({ messages: huge });
  assert.ok(summary.length <= 32768);
  assert.equal((summary.match(/^- /gm) ?? []).length, 24);
});

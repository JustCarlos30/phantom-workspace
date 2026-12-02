import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSystemNotice } from './system-notice.mjs';

const H = '[Aviso automático de Phantom Workspace; no es un mensaje del usuario]';

test('texto normal -> null', () => assert.equal(parseSystemNotice('hola'), null));

test('wake completado', () => {
  const r = parseSystemNotice(`${H} El encargo Phantom task_b6ded3a9abcdef terminó. Estado en Phantom: completed. Controlador: ok. Revisa \`phantom show x\`.`);
  assert.deepEqual(r, { tone: 'done', text: 'Encargo task_b6ded3a9 · completado' });
});

test('wake bloqueado', () => {
  const r = parseSystemNotice(`${H} El encargo Phantom task_1 terminó. Estado en Phantom: blocked. Otra cosa.`);
  assert.deepEqual(r, { tone: 'error', text: 'Encargo task_1 · bloqueado' });
});

test('aviso stalled', () => {
  const r = parseSystemNotice(`${H} El encargo Phantom task_1 lleva 5 min sin eventos nuevos. Revisa \`phantom show task_1\`.`);
  assert.equal(r.tone, 'live');
  assert.equal(r.text, 'El encargo Phantom task_1 lleva 5 min sin eventos nuevos.');
});

test('cabecera sola', () => {
  const r = parseSystemNotice(H);
  assert.equal(r.tone, 'info');
  assert.ok(r.text);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { submitToPty, promptHolds } from '../host/pty-submit.mjs';

const rig = () => {
  const log = [];
  return { log, write: (id, d) => log.push(['w', id, d]), sleep: async (ms) => { log.push(['s', ms]); } };
};

test('el Enter va en un write separado después del texto', async () => {
  const r = rig();
  await submitToPty({ write: r.write, id: 's1', text: 'hola', sleep: r.sleep });
  assert.deepEqual(r.log, [['w', 's1', 'hola'], ['s', 150], ['w', 's1', '\r']]);
});

test('reintenta solo \\r mientras pending sea true y para al quedar false', async () => {
  const r = rig();
  const answers = [true, false];
  await submitToPty({ write: r.write, id: 's1', text: 'hola', pending: () => answers.shift(), sleep: r.sleep });
  assert.deepEqual(r.log.filter((e) => e[0] === 'w'), [['w', 's1', 'hola'], ['w', 's1', '\r'], ['w', 's1', '\r']]);
});

test('agota los reintentos si pending sigue true', async () => {
  const r = rig();
  await submitToPty({ write: r.write, id: 's1', text: 'hola', pending: () => true, retries: 2, sleep: r.sleep });
  assert.equal(r.log.filter((e) => e[0] === 'w' && e[2] === '\r').length, 3);
});

test('promptHolds: prompt vacío, pendiente y transcripción previa', () => {
  const text = 'Aviso automático de Phantom Workspace: tarea bloqueada';
  assert.equal(promptHolds(['❯ '], text), false);
  assert.equal(promptHolds(['salida', '❯ Aviso automático de Phantom Workspace: tarea'], text), true);
  assert.equal(promptHolds(['> Aviso automático de Phantom Workspace', ''], text), true);
  assert.equal(promptHolds(['❯ Aviso automático de Phantom Workspace: tarea bloqueada', 'respuesta', '❯ '], text), false);
});

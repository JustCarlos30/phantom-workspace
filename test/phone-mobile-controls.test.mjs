import test from 'node:test';
import assert from 'node:assert/strict';
import { standardGrants, grantsFromSelection, selectionFromGrants, needsAcknowledgement, nodeActions, projectActions, chatActions, nodeControlActions, projectGroups, chatControlActions, fullGrants } from '../src/phone-permissions.mjs';
import { AndroidGateway } from '../host/android-gateway.mjs';

const ws = [{ id: '11111111-1111-4111-8111-111111111111', name: 'Uno', nodes: [
  { id: 'term', type: 'terminal' },
  { id: 'termchat', type: 'terminal', data: { chat: { provider: 'claude' } } },
  { id: 'chat', type: 'chat' },
  { id: 'note', type: 'note' },
] }];
const caps = node => nodeActions(node).map(action => action.capability);

test('catálogo de proyecto: crear terminales suelto y el resto por áreas, sin capabilities que el gateway rechaza', () => {
  assert.deepEqual(projectActions().map(a => a.capability), ['terminal.create']);
  assert.ok(projectActions().every(a => a.label.length > 3));
  const groups = projectGroups(), all = groups.flatMap(g => g.capabilities);
  assert.deepEqual(groups.map(g => g.id), ['cards', 'local', 'git', 'files', 'environment', 'automation', 'board', 'orchestrator', 'panels']);
  assert.ok(groups.every(g => g.label.length > 2 && g.hint.length > 3 && g.capabilities.length));
  assert.equal(new Set(all).size, all.length, 'ninguna acción en dos áreas');
  for (const retired of ['terminal.agent.handoff', 'limits.read']) assert.ok(![...all, ...projectActions().map(a => a.capability)].includes(retired));
  for (const wanted of ['phantom.control', 'branch.integrate', 'repo.file.write', 'docker.action', 'attention.ack']) assert.ok(all.includes(wanted));
});

test('gobierno de panel: tamaño y cierre de terminal, cola y configuración de chat, renombrar y eliminar', () => {
  const control = node => nodeControlActions(node).map(action => action.capability);
  assert.deepEqual(control(ws[0].nodes[0]), ['terminal.setup.retry', 'terminal.resize', 'terminal.close', 'node.update', 'node.remove']);
  assert.deepEqual(control(ws[0].nodes[2]), ['chat.queue.send', 'chat.queue.remove', 'chat.clear', 'chat.compact', 'chat.continue', 'chat.configure', 'chat.permission.mode', 'node.update', 'node.remove']);
  assert.deepEqual(control(ws[0].nodes[3]), ['node.update', 'node.remove']);
  assert.deepEqual(chatControlActions().map(a => a.capability), ['chat.queue.send', 'chat.queue.remove', 'chat.clear', 'chat.compact', 'chat.continue', 'chat.configure', 'chat.permission.mode']);
  // Conceder el orquestador exige el reconocimiento aunque no se toque el chat principal.
  const only = { grants: [{ workspaceId: ws[0].id, nodeId: null, capabilities: ['workspace.read', 'orchestrator.send'] }] };
  assert.equal(needsAcknowledgement(only, ws), true);
  assert.equal(needsAcknowledgement({ grants: [{ workspaceId: ws[0].id, nodeId: null, capabilities: ['workspace.read', 'phantom.control'] }] }, ws), false);
  for (const cap of ['playground.run', 'automation.start']) assert.equal(needsAcknowledgement({ grants: [{ workspaceId: ws[0].id, nodeId: null, capabilities: ['workspace.read', cap] }] }, ws), true, cap);
});

test('acceso completo concede todo lo ofrecido en los proyectos elegidos y conserva lo demás', () => {
  const id = ws[0].id, other = '99999999-9999-4999-8999-999999999999';
  const keep = { workspaceId: other, nodeId: null, capabilities: ['workspace.read'] };
  const all = [...ws, { id: other, name: 'Otro', nodes: [] }];
  const { grants } = fullGrants({ grants: [keep] }, all, [id]);
  const project = grants.find(g => g.workspaceId === id && g.nodeId === null).capabilities;
  assert.deepEqual([...project].sort(), ['workspace.read', 'terminal.create', ...projectGroups().flatMap(g => g.capabilities)].sort());
  assert.deepEqual(grants.find(g => g.workspaceId === other), keep);
  for (const node of ws[0].nodes) {
    const got = grants.find(g => g.workspaceId === id && g.nodeId === node.id).capabilities;
    assert.deepEqual(got, ['read', ...caps(node), ...nodeControlActions(node).map(a => a.capability)]);
  }
  assert.ok(grants.find(g => g.nodeId === `phantom:${id}`).capabilities.includes('chat.configure'));
  assert.equal(grants.every(g => new Set(g.capabilities).size === g.capabilities.length), true);
});

test('terminal ofrece write/stop y no chat', () => {
  assert.deepEqual(caps(ws[0].nodes[0]), ['terminal.write', 'terminal.stop']);
});

test('chat ofrece las cuatro acciones de chat', () => {
  assert.deepEqual(caps(ws[0].nodes[2]), ['chat.send', 'chat.stop', 'chat.question.answer', 'chat.permission.answer']);
});

test('terminal con data.chat suma acciones de chat; nodo desconocido no ofrece nada', () => {
  assert.deepEqual(caps(ws[0].nodes[1]), ['terminal.write', 'terminal.stop', 'chat.send', 'chat.stop', 'chat.question.answer', 'chat.permission.answer']);
  assert.deepEqual(caps(ws[0].nodes[3]), []);
  assert.deepEqual(caps(undefined), []);
});

test('selección explícita de acciones de proyecto y nodo se conserva', () => {
  const id = ws[0].id;
  const selection = { grants: [
    { workspaceId: id, nodeId: null, capabilities: ['workspace.read', 'terminal.create', 'phantom.control'] },
    { workspaceId: id, nodeId: 'termchat', capabilities: ['read', 'terminal.stop', 'chat.question.answer'] },
  ] };
  assert.deepEqual(grantsFromSelection(selection, ws), selection.grants);
  // Un borrador antiguo con capabilities que el gateway nunca aceptó se limpia en vez de hacer fallar la aprobación.
  const stale = { grants: [{ workspaceId: id, nodeId: null, capabilities: ['workspace.read', 'terminal.create', 'limits.read', 'terminal.agent.handoff'] }] };
  assert.deepEqual(grantsFromSelection(stale, ws)[0].capabilities, ['workspace.read', 'terminal.create']);
});

test('quitar lectura elimina acciones de proyecto y nodo dependientes', () => {
  const id = ws[0].id;
  const selection = { grants: [
    { workspaceId: id, nodeId: null, capabilities: ['terminal.create', 'terminal.agent.handoff'] },
    { workspaceId: id, nodeId: 'chat', capabilities: ['chat.permission.answer'] },
  ] };
  assert.deepEqual(grantsFromSelection(selection, ws), []);
});

const statusFor = async nodes => {
  const gateway = new AndroidGateway({ hostDataDir: '/phantom-controls-sin-datos', gatewayDataDir: '/phantom-controls-gateway',
    repoPath: '/phantom-controls-sin-repo', listWorkspaces: () => [{ id: ws[0].id, name: 'Uno', nodes }],
    execFile: (bin, args, options, callback) => callback(null, 'v26.0.0', '') });
  return (await gateway.status()).workspaces[0].nodes;
};

test('status del host conectado a nodeActions: terminal y chat con hasChat, sin configuración de chat', async () => {
  const nodes = await statusFor([
    { id: 'termchat', title: 'Agente', type: 'terminal', data: { chat: { provider: 'claude', secret: 'no-exponer' } } },
    { id: 'term', title: 'Shell', type: 'terminal', data: {} },
    { id: 'chat', title: 'Chat', type: 'chat', data: {} },
    { id: 'note', title: 'Nota', type: 'note', data: {} },
  ]);
  assert.deepEqual(nodes.map(node => node.hasChat), [true, false, true, false]);
  assert.ok(!JSON.stringify(nodes).includes('no-exponer') && !JSON.stringify(nodes).includes('provider'));
  assert.deepEqual(nodes.map(node => Object.keys(node).sort()), [
    ['hasChat', 'id', 'role', 'title', 'type'], ['hasChat', 'id', 'role', 'title', 'type'], ['hasChat', 'id', 'role', 'title', 'type'], ['hasChat', 'id', 'role', 'title', 'type']]);
  assert.deepEqual(caps(nodes[0]), ['terminal.write', 'terminal.stop', 'chat.send', 'chat.stop', 'chat.question.answer', 'chat.permission.answer']);
  assert.deepEqual(caps(nodes[1]), ['terminal.write', 'terminal.stop']);
  assert.deepEqual(caps(nodes[2]), ['chat.send', 'chat.stop', 'chat.question.answer', 'chat.permission.answer']);
});

test('status→nodeActions: nota con data.chat conserva hasChat true sin exponer configuración', async () => {
  const nodes = await statusFor([
    { id: 'note', title: 'Nota chat', type: 'note', data: { chat: { provider: 'claude', secret: 'no-exponer' } } },
    { id: 'plain', title: 'Nota', type: 'note', data: {} },
  ]);
  assert.deepEqual(nodes.map(node => node.id), ['note', 'plain']);
  assert.equal(nodes[0].hasChat, true);
  assert.deepEqual(Object.keys(nodes[0]).sort(), ['hasChat', 'id', 'role', 'title', 'type']);
  assert.ok(!JSON.stringify(nodes).includes('no-exponer'));
  assert.deepEqual(caps(nodes[0]), ['chat.send', 'chat.stop', 'chat.question.answer', 'chat.permission.answer']);
});

test('chat principal de la UI usa el catálogo de chat completo, igual que un nodo chat', () => {
  assert.deepEqual(chatActions().map(a => a.capability), ['chat.send', 'chat.stop', 'chat.question.answer', 'chat.permission.answer']);
  assert.deepEqual(chatActions().map(a => a.capability), caps({ type: 'chat' }));
  assert.ok(chatActions().every(a => a.label.length > 3));
});

test('el estándar del chat principal no se amplía con respuestas de agente', () => {
  const main = standardGrants(ws).find(grant => grant.nodeId === `phantom:${ws[0].id}`);
  assert.deepEqual(main.capabilities, ['read', 'chat.send', 'chat.stop']);
});

test('un grant de respuesta de agente en el chat principal se conserva al editar', () => {
  const id = ws[0].id;
  const selection = { grants: [{ workspaceId: id, nodeId: `phantom:${id}`, capabilities: ['read', 'chat.question.answer', 'chat.permission.answer'] }] };
  assert.deepEqual(grantsFromSelection(selection, ws), selection.grants);
});

test('grants desconocidos existentes se preservan y estándar no se amplía', () => {
  const id = ws[0].id;
  const device = { grants: [{ workspaceId: id, nodeId: 'term', capabilities: ['read', 'futuro.cap'] }] };
  assert.deepEqual(selectionFromGrants(device, ws).grants, device.grants);
  for (const grant of standardGrants(ws)) assert.ok(!grant.capabilities.some(c => c.startsWith('terminal.') || c === 'limits.read' || c.startsWith('chat.question') || c.startsWith('chat.permission')));
  assert.equal(needsAcknowledgement(device, ws), false);
});

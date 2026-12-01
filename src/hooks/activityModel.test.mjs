import test from 'node:test';
import assert from 'node:assert/strict';
import { STUCK_STEPS, ago, buildActivity,branchState, classifyNotice, classifyTask, excerptLines, freshness, integrationState, leadNeed, pendingChat, rowKind, sessionState, taskLinks, timeOf, waiting } from './activityModel.mjs';

test('Un shell abierto no acredita actividad del agente y salir no acredita éxito', () => {
  assert.equal(sessionState({ status: 'running' }).label, 'En espera');
  assert.equal(sessionState({ status: 'exited', exitCode: 0 }).label, 'Cerrada');
  assert.equal(sessionState({ status: 'exited', exitCode: 2 }).label, 'Cerrada · código 2');
  assert.deepEqual(sessionState({ status: 'lost' }), { label: 'Sesión perdida', needsYou: false, tone: 'unknown' });
  assert.equal(sessionState({ status: 'running', agentState: 'running' }).label, 'Trabajando');
  assert.equal(sessionState({ status: 'running' }, false).label, 'Sin conexión');
  assert.equal(sessionState(null).label, 'Sin datos');
});

test('Estados explícitos de tareas y desconocidos no se convierten en progreso', () => {
  for (const status of ['blocked', 'awaiting_approval', 'awaiting_input', 'failed']) assert.equal(classifyTask({ status }).needsYou, true);
  for (const status of ['running', 'queued', 'done', 'alien', undefined]) assert.equal(classifyTask({ status }).needsYou, false);
  assert.equal(classifyTask({}).label, 'Sin datos');
  assert.equal(classifyTask({ status: 'alien' }).label, 'Sin datos');
});

test('Un aviso acusado no cuenta; leerlo no lo aprueba', () => {
  const notice = { status: 'awaiting_approval', acknowledgedAt: '2026-11-11' };
  assert.deepEqual(classifyNotice(notice), { read: true, approved: false, needsYou: false });
  assert.deepEqual(classifyNotice({ approved: true }), { read: false, approved: true, needsYou: false });
  const before = buildActivity({ workspace: { attention: [{ id: 'n', status: 'blocked' }] } });
  const after = buildActivity({ workspace: { attention: [{ id: 'n', status: 'blocked', acknowledgedAt: 'now' }] } });
  assert.equal(before.needs.length, 1);
  assert.equal(after.needs.length, 0);
  assert.equal(after.unread, 0);
});

test('Contador: avisos de tareas ya resueltas, sesiones perdidas e incorporaciones integradas no cuentan', () => {
  const notice = { id: 'w', status: 'failed', source: 'phantom', eventKey: 'wake-blocked:x', cardId: 'k' };
  const count = tasks => buildActivity({ workspace: { attention: [notice] }, tasks }).needs.length;
  assert.equal(count([{ id: 'k', status: 'completed' }]), 0);
  assert.equal(count([{ id: 'k', status: 'blocked' }]), 1);
  assert.equal(count([]), 1);
  const merges = integrated => ({ available: true, queue: [{ id: 'm', status: 'failed', title: 'r', integrated }], active: [] });
  assert.equal(buildActivity({ workspace: {}, merges: merges(true) }).needs.length, 0);
  assert.equal(buildActivity({ workspace: {}, merges: merges(false) }).needs.length, 1);
  assert.equal(buildActivity({ workspace: {}, merges: merges(null) }).needs.length, 1);
});

test('Los avisos de fin de proceso Phantom no requieren intervención', () => {
  for (const eventKey of ['tool:r1:failed', 'terminal:r1:failed']) {
    const notice = { id: 'n', eventKey, source: 'phantom', status: 'failed' };
    for (const acknowledgedAt of [undefined, '2026-11-11']) {
      assert.deepEqual(buildActivity({ workspace: { attention: [{ ...notice, acknowledgedAt }] } }).needs, []);
    }
  }
});

test('Leer un aviso de proceso de otra fuente lo retira de necesidades', () => {
  for (const eventKey of ['tool:r2:failed', 'terminal:r2:failed']) {
    const notice = { id: 'n', eventKey, source: 'tool', status: 'failed' };
    assert.deepEqual(buildActivity({ workspace: { attention: [notice] } }).needs.map(item => item.id), ['n']);
    assert.deepEqual(buildActivity({ workspace: { attention: [{ ...notice, acknowledgedAt: '2026-11-11' }] } }).needs, []);
  }
});

test('Un aviso bloqueado sin eventKey deja de requerir intervención una vez leído', () => {
  const notice = { id: 'n', status: 'blocked', acknowledgedAt: '2026-11-11' };
  assert.deepEqual(buildActivity({ workspace: { attention: [notice] } }).needs, []);
});

const nodes = [{ id: 'n', type: 'terminal', title: 'Oculta', data: { sessionId: 's', hidden: true, worktree: { branch: 'feature' } } }];
const sessions = [{ id: 's', nodeId: 'n', status: 'running' }];

test('Vínculos por identidad real; títulos, PID, rama y carpeta no unen tareas a sesiones', () => {
  assert.equal(taskLinks({ raw: { sessionId: 's' } }, sessions, nodes).length, 1);
  assert.equal(taskLinks({ raw: { refs: [{ kind: 'terminal', id: 'n' }] } }, sessions, nodes).length, 1);
  assert.equal(taskLinks({ raw: { nodeId: 'n' } }, sessions, nodes).length, 1);
  assert.equal(taskLinks({ title: 'Oculta', raw: { branch: 'feature', pid: 2, contract: { workspace: '/same' } } }, sessions, nodes).length, 0);
  assert.equal(taskLinks({ raw: { refs: [{ kind: 'card', id: 's' }] } }, sessions, nodes).length, 0);
});

test('Un estado de agente en curso devuelve tone working', () => {
  for (const agentState of ['running', 'working', 'doing', 'verifying', 'recovering']) {
    const state = sessionState({ status: 'running', agentState });
    assert.equal(state.tone, 'working');
    assert.equal(state.needsYou, false);
  }
});

test('Bloqueada o fallida no es needsYou, ni por agente ni por tarea ligada', () => {
  for (const agentState of ['blocked', 'failed', 'error']) {
    const state = sessionState({ status: 'running', agentState });
    assert.equal(state.needsYou, false);
    assert.equal(state.tone, 'neutral');
  }
  const linked = sessionState({ status: 'running' }, true, [{ id: 't', status: 'blocked' }]);
  assert.deepEqual([linked.needsYou, linked.label, linked.tone], [false, 'Bloqueada', 'neutral']);
  assert.equal(sessionState({ status: 'running' }, true, [{ id: 't', status: 'failed' }]).label, 'Falló');
  assert.equal(sessionState({ status: 'running' }, true, [{ id: 't', status: 'awaiting_input' }]).needsYou, true);
});

test('Sesiones ocultas son operativas y estados de tareas solo se propagan con vínculo real', () => {
  const model = buildActivity({ workspace: { nodes }, sessions, tasks: [{ id: 't', status: 'blocked', raw: { sessionId: 's' } }] });
  assert.equal(model.sessions[0].hidden, true);
  assert.equal(model.sessions[0].nodeId, 'n');
  assert.equal(model.sessions[0].label, 'Bloqueada');
  assert.equal(model.needs.length, 0, 'Una tarea atorada no es una decisión ni se duplica como intervención de sesión');
  assert.deepEqual(model.stuck[0].items.map(item => [item.id, item.nodeId, item.context]), [['t', 'n', 'Oculta']]);
  const unrelated = buildActivity({ workspace: { nodes }, sessions, tasks: [{ id: 't', status: 'blocked' }] });
  assert.equal(unrelated.sessions[0].label, 'En espera');
});

test('Las filas de sesión omiten contadores de salida para que una carga sin cambios no las renueve', () => {
  const read = seq => buildActivity({ workspace: { nodes: [{ id: 'n', type: 'terminal', title: 'T', data: { sessionId: 's' } }] }, sessions: [{ id: 's', status: 'running', seq, snapshotSeq: seq - 1, screenStateAt: 5 }] }).sessions;
  const [before, after] = [read(10), read(11)];
  assert.equal('seq' in before[0], false);
  assert.equal('snapshotSeq' in before[0], false);
  assert.equal(before[0].screenStateAt, 5);
  assert.deepEqual(after, before);
});

test('Historial relanzado no navega a una sesión diferente; panel sin descriptor permanece desconocido', () => {
  const model = buildActivity({ workspace: { nodes }, sessions: [{ id: 'old', nodeId: 'n', status: 'exited' }] });
  assert.equal(model.sessions.find(s => s.id === 'old').nodeId, null);
  assert.equal(model.sessions.find(s => s.nodeId === 'n').label, 'Sin datos');
  assert.equal(model.sessions.find(s => s.id === 'old').title, 'Sesión anterior', 'Un identificador nunca hace de título');
  assert.equal(model.sessionCount, 1);
  assert.equal(model.unknownViews, 1);
  assert.equal(taskLinks({ raw: { nodeId: 'n' } }, [{ id: 'old', nodeId: 'n' }], nodes).length, 0);
  assert.equal(taskLinks({ raw: { refs: [{ kind: 'terminal', id: 'n' }] } }, [{ id: 'old', nodeId: 'n' }], nodes).length, 0);
});

test('Integración exige base explícita y comparación válida; no integrada nunca significa lista', () => {
  const git = { available: true, base: 'main', comparison: { baseOid: 'abc' }, branches: [{ name: 'feature', merged: false, ahead: 2, behind: 1 }, { name: 'other', merged: true }] };
  assert.equal(branchState(git.branches[0], { ...git, comparison: null }), 'Integración desconocida');
  assert.equal(branchState(git.branches[0], { ...git, base: null }), 'Integración desconocida');
  assert.equal(branchState(git.branches[0], { ...git, available: false }), 'Integración desconocida');
  const model = buildActivity({ workspace: { nodes }, sessions, git });
  assert.equal(model.pendingBranches, 1);
  assert.equal(model.branches[0].label, 'No integrada');
  assert.equal(model.branches[0].sessions[0].id, 's');
  assert.equal(model.branches[1].sessions.length, 0);
  assert.equal(buildActivity({ workspace: { nodes }, git: { branches: git.branches } }).unknownBranches, 2);
});

test('El diálogo de confianza se nombra como tal y no como un permiso cualquiera', () => {
  assert.deepEqual(sessionState({ status: 'running', screenState: 'awaiting_approval', screenReason: 'trust' }), { needsYou: true, label: 'Pide confiar en la carpeta', tone: 'warning', screen: 'awaiting_approval' });
  assert.equal(sessionState({ status: 'running', screenState: 'awaiting_approval', screenReason: null }).label, 'Pide permiso');
  assert.equal(sessionState({ status: 'running', screenState: 'awaiting_approval' }).label, 'Pide permiso');
});

test('screen state turns a quiet agent terminal into a needs-you signal', () => {
  assert.deepEqual(sessionState({ status: 'running', screenState: 'awaiting_approval', agentState: 'working' }), { needsYou: true, label: 'Pide permiso', tone: 'warning', screen: 'awaiting_approval' });
  assert.equal(sessionState({ status: 'running', screenState: 'awaiting_input' }).needsYou, true);
  assert.deepEqual(sessionState({ status: 'running', screenState: 'working' }), { needsYou: false, label: 'Trabajando', tone: 'working', screen: 'working' });
  assert.equal(sessionState({ status: 'running', screenState: 'awaiting_input' }, false).needsYou, false);
});

test('Terminadas reúne tareas cerradas e incorporaciones, lo más reciente primero; lo no empezado no es progreso', () => {
  const activity = buildActivity({
    tasks: [
      { id: 'old', status: 'completed', raw: { updatedAt: '2026-11-10T10:00:00Z' } },
      { id: 'run', status: 'running' }, { id: 'wait', status: 'ready' }, { id: 'stuck', status: 'blocked' },
      { id: 'drop', status: 'cancelled', raw: { updatedAt: '2026-11-12T10:00:00Z' } },
    ],
    merges: { available: true, queue: [], active: [], history: [{ id: 'm', title: 'Rama', status: 'merged', finishedAt: '2026-11-13T10:00:00Z' }, { id: 'r', status: 'rejected', finishedAt: '2026-11-11T10:00:00Z' }] },
  });
  assert.deepEqual(activity.finished.map(item => [item.key, item.tone]), [['merge:m', 'done'], ['task:drop', 'cancelled'], ['merge:r', 'cancelled'], ['task:old', 'done']]);
  assert.deepEqual(activity.inProgress.map(item => [item.id, item.tone, item.label]), [['run', 'working', 'Trabajando'], ['wait', 'waiting', 'Sin empezar']]);
  assert.deepEqual(activity.needs, []);
  assert.deepEqual(activity.stuck.flatMap(group => group.items.map(item => item.id)), ['stuck']);
  assert.deepEqual(buildActivity({ merges: { available: false, history: [{ id: 'x', status: 'merged' }] } }).finished, []);
});

test('El conteo solo se marca desactualizado por las fuentes que lo alimentan', () => {
  const now = 1_000_000, ok = { at: now - 1000 };
  assert.equal(freshness({ sources: { tasks: ok, sessions: ok, merges: ok, limits: { error: 'sin plan' }, git: { at: now - 900000 } }, now }).state, 'fresh');
  assert.deepEqual(freshness({ sources: { tasks: { at: now - 1000, error: 'falló' }, sessions: ok, merges: ok }, now }), { state: 'stale', failing: ['tareas de Phantom'] });
  assert.equal(freshness({ sources: { tasks: ok, sessions: { at: now - 60000 }, merges: ok }, now }).state, 'stale');
  assert.equal(freshness({ sources: { tasks: ok, sessions: ok, merges: {} }, now }).state, 'loading');
  assert.equal(freshness({ sources: { tasks: { error: 'Phantom no instalado' }, sessions: ok, merges: ok }, now }).state, 'stale');
  assert.equal(freshness({ sources: {}, connected: false, now }).state, 'offline');
});

test('Cada fila dice por qué está ahí y hace cuánto', () => {
  assert.equal(rowKind({ status: 'awaiting_approval' }), 'approval');
  assert.equal(rowKind({ status: 'running', screen: 'awaiting_input', needsYou: true }), 'input');
  assert.equal(rowKind({ status: 'blocked' }), 'blocked');
  assert.equal(rowKind({ status: 'failed' }), 'failed');
  assert.equal(rowKind({ target: 'integration', status: 'conflict' }), 'returned');
  assert.equal(rowKind({ target: 'integration', status: 'blocked' }), 'blocked');
  assert.equal(rowKind({ status: 'completed', tone: 'done' }), 'done');
  const now = Date.parse('2026-11-13T12:00:00Z');
  assert.deepEqual(['2026-11-13T11:59:40Z', '2026-11-13T11:15:00Z', '2026-11-13T07:00:00Z', '2026-11-10T12:00:00Z'].map(value => ago(Date.parse(value), now)), ['ahora', 'hace 45 min', 'hace 5 h', 'hace 3 d']);
  assert.equal(ago(0, now), '');
  assert.equal(timeOf({ createdAt: '2026-11-10T12:00:00Z', updatedAt: '2026-11-13T12:00:00Z' }), now);
  assert.equal(timeOf({}), 0);
});

const chatNodes = [
  { id: 'c1', type: 'terminal', title: 'Phantom Mobile', data: { chat: { provider: 'codex' } } },
  { id: 'c2', type: 'terminal', title: 'Tests de cámara', data: { chat: { provider: 'claude' } } },
  { id: 't1', type: 'terminal', title: 'Navegación', data: { sessionId: 's1', worktree: { branch: 'phantom/terminal-1' } } },
];
const permission = { type: 'permission', id: 'p1', tool: 'Bash', detail: 'npm i expo-camera', status: 'pending' };
const question = { type: 'question', id: 'q1', status: 'pending', questions: [{ question: '¿Mantengo la duración adaptativa?', multiSelect: false, options: [{ label: 'Sí' }, { label: 'No' }] }] };

test('Solo un turno en curso tiene permisos o preguntas pendientes', () => {
  const messages = [{ id: 'm', parts: [{ type: 'text', text: 'hola' }, permission, { ...permission, id: 'p0', status: 'allowed' }, question] }];
  assert.deepEqual(pendingChat({ running: true, messages }).map(part => part.id), ['p1', 'q1']);
  assert.deepEqual(pendingChat({ running: false, messages }), []);
  assert.deepEqual(pendingChat(null), []);
});

test('Permisos y preguntas de chat encabezan «Decide ahora» con lo necesario para responder en la fila', () => {
  const model = buildActivity({
    workspace: { id: 'w', nodes: chatNodes },
    chats: [{ nodeId: 'c2', running: true, pending: [question] }, { nodeId: 'c1', running: true, pending: [permission, { ...permission, id: 'p2' }] }, { nodeId: 'phantom:w', running: true, pending: [{ ...permission, id: 'p3', tool: 'mcp__x__y', detail: '' }] }, { nodeId: 'gone', running: true, pending: [permission] }],
  });
  assert.deepEqual(model.pending.now.map(row => [row.need, row.chatId, row.requestId]), [['permission', 'c1', 'p1'], ['permission', 'phantom:w', 'p3'], ['question', 'c2', 'q1']]);
  const [ask, main, asked] = model.pending.now;
  assert.deepEqual([ask.headline, ask.code, ask.context, ask.nodeId, ask.target], ['Ejecutar', 'npm i expo-camera', 'Phantom Mobile · Codex pide permiso · 1 más', 'c1', 'chat']);
  assert.deepEqual([main.headline, main.code, main.context, main.nodeId, main.target], ['Usar una herramienta', 'mcp__x__y', 'Phantom · Phantom pide permiso', null, 'phantom']);
  assert.deepEqual([asked.headline, asked.options, asked.context], ['¿Mantengo la duración adaptativa?', ['Sí', 'No'], 'Tests de cámara · Claude espera tu respuesta']);
  assert.equal(model.count, 3);
  assert.equal(model.needs, model.pending.now);
  assert.deepEqual(model.sessions.filter(s => s.nodeId !== 't1').map(s => [s.nodeId, s.label, s.needsYou]), [['c1', 'Pide permiso', true], ['c2', 'Te hizo una pregunta', true]]);
  const long = buildActivity({ workspace: { id: 'w', nodes: chatNodes }, chats: [{ nodeId: 'c2', running: true, pending: [{ ...question, questions: [{ question: '¿Cuál?', options: [{ label: 'Una opción bastante larga' }, { label: 'No' }] }] }] }] });
  assert.deepEqual(long.pending.now[0].options, ['Una opción bastante larga', 'No']);
  assert.equal(buildActivity({ workspace: { id: 'w', nodes: chatNodes }, chats: [{ nodeId: 'c1', running: true, pending: [permission] }], connected: false }).count, 0);
});

test('Una sesión aparece una sola vez: el permiso del chat calla a su rama y a su pantalla', () => {
  const merges = { available: true, base: { branch: 'main', uncommitted: 0 }, active: [], history: [], queue: [{ id: 'r1', nodeId: 'c1', title: 'Phantom Mobile', status: 'conflict', conflicts: ['Canvas.jsx'] }, { id: 'r2', nodeId: 't1', title: 'Navegación', status: 'conflict', conflicts: ['Canvas.jsx', 'App.jsx', 'x.js'] }, { id: 'r3', nodeId: 'c2', title: 'Tests de cámara', status: 'failed' }] };
  const model = buildActivity({
    workspace: { id: 'w', nodes: chatNodes }, merges,
    sessions: [{ id: 's1', status: 'running', screenState: 'awaiting_approval' }],
    chats: [{ nodeId: 'c1', running: true, pending: [permission] }],
  });
  assert.deepEqual(model.pending.now.map(row => [row.key, row.need]), [['chat:c1', 'permission'], ['session:s1', 'approval'], ['merge:r3', 'checks']]);
  assert.deepEqual(model.pending.now.map(row => row.nodeId), ['c1', 't1', 'c2']);
  assert.deepEqual([model.pending.now[1].headline, model.pending.now[1].context], ['Pide permiso para continuar', 'Navegación']);
  assert.equal(model.pending.now[2].headline, 'Tests de cámara: tests fallidos');
  const alone = buildActivity({ workspace: { id: 'w', nodes: chatNodes }, merges });
  assert.deepEqual(alone.pending.now.map(row => [row.headline, row.context]), [['Phantom Mobile choca con main', 'No se puede integrar hasta resolverlo'], ['Navegación choca con main', 'No se puede integrar hasta resolverlo'], ['Tests de cámara: tests fallidos', 'Hay que corregirlos y volver a enviarla']]);
});

test('«Cuando puedas»: ramas listas, main sin guardar y cola sin nadie integrando; nada de esto cuenta', () => {
  const merges = {
    available: true, base: { branch: 'main', uncommitted: 1 }, orchestrator: null, history: [],
    queue: [{ id: 'q', nodeId: 'a', title: 'Glifos', status: 'queued' }, { id: 'q2', nodeId: 'b', title: 'Mapa', status: 'queued' }],
    active: [{ nodeId: 'x', title: 'Tests de cámara', ahead: 2, uncommitted: 0, status: 'idle' }, { nodeId: 'y', title: 'Sucia', ahead: 1, uncommitted: 3, status: 'idle' }, { nodeId: 'z', title: 'Viva', ahead: 1, uncommitted: 0, status: 'working' }],
  };
  const model = buildActivity({ merges });
  assert.deepEqual(model.pending.later.map(row => [row.need, row.count, row.headline]), [['ready', 1, '1 rama lista para main'], ['unsaved', 1, 'main tiene 1 archivo sin guardar'], ['queue', 2, 'Hay 2 ramas en cola y nadie integrando']]);
  assert.equal(model.pending.later[0].context, 'Tests de cámara');
  assert.equal(model.count, 0);
  const tended = buildActivity({ merges: { ...merges, base: { branch: 'main', uncommitted: 0 }, orchestrator: { nodeId: 'o', running: true } } });
  assert.deepEqual(tended.pending.later.map(row => row.need), ['ready']);
  assert.deepEqual(buildActivity({ merges: { ...merges, orchestrator: { nodeId: 'o', running: false } } }).pending.later.map(row => row.need), ['ready', 'unsaved', 'queue']);
  assert.deepEqual(buildActivity({ merges: { ...merges, available: false } }).pending.later, []);
  assert.deepEqual(buildActivity({}).pending, { now: [], later: [], stuck: [] });
});

test('«En curso» y «Hoy»: quien trabaja una vez, lo cerrado hoy y los avisos nuevos', () => {
  const now = new Date(2026, 10, 13, 15, 0).getTime(), at = (day, hour) => new Date(2026, 10, day, hour, 0).toISOString();
  const model = buildActivity({
    now,
    workspace: { id: 'w', nodes: chatNodes, attention: [{ id: 'viejo', title: 'Aviso viejo', createdAt: at(10, 9) }, { id: 'visto', title: 'Ya visto', createdAt: at(10, 9), acknowledgedAt: at(10, 10) }, { id: 'hoy', title: 'Visto hoy', createdAt: at(13, 9), acknowledgedAt: at(13, 10) }] },
    sessions: [{ id: 's1', status: 'running', screenState: 'working' }],
    chats: [{ nodeId: 'c1', running: true, pending: [] }, { nodeId: 'c2', running: true, pending: [question] }],
    tasks: [{ id: 'run', title: 'Tarea viva', status: 'running' }, { id: 'ayer', status: 'completed', raw: { updatedAt: at(12, 9) } }, { id: 'hecha', title: 'Hecha', status: 'completed', raw: { updatedAt: at(13, 11) } }],
    merges: { available: true, base: { branch: 'main' }, queue: [{ id: 'm', nodeId: 't1', title: 'Navegación', status: 'merging' }], active: [], history: [{ id: 'h', title: 'Glifos', status: 'merged', finishedAt: at(13, 12) }] },
  });
  assert.deepEqual(model.current.map(row => [row.headline, row.state]), [['Tarea viva', 'Trabajando'], ['Navegación', 'Integrando'], ['Phantom Mobile', 'Trabajando']]);
  assert.deepEqual(model.today.map(row => [row.headline, row.state]), [['Glifos', 'En main'], ['Hecha', 'Terminada'], ['Visto hoy', ''], ['Aviso viejo', 'Nuevo']]);
});

test('Etiquetas en lenguaje llano', () => {
  assert.deepEqual(['queued', 'merging', 'conflict', 'failed', 'merged'].map(status => integrationState({ status })), ['En cola', 'Integrando', 'Conflicto', 'Tests fallidos', 'En main']);
  assert.deepEqual(['blocked', 'awaiting_approval', 'awaiting_input', 'running', 'completed'].map(status => classifyTask({ status }).label), ['Bloqueada', 'Pide permiso', 'Te hizo una pregunta', 'Trabajando', 'Terminada']);
  assert.equal(sessionState({ status: 'running', screenState: 'awaiting_input' }).label, 'Terminó · tu turno');
});

test('Las pantallas conservan la espera y solo las sesiones vivas admiten texto y extracto', () => {
  const row = session => buildActivity({ workspace: { nodes }, sessions: [{ id: 's', ...session }] }).needs[0];
  const turn = row({ status: 'running', screenState: 'awaiting_input', screenStateAt: 123 });
  assert.deepEqual([turn.at, turn.sessionId, turn.live, turn.reply, turn.excerpt, turn.context], [123, 's', true, 'terminal', true, 'Oculta']);
  const approval = row({ status: 'running', screenState: 'awaiting_approval' });
  assert.deepEqual([approval.at, approval.reply, approval.excerpt], [0, null, true]);
  const input = row({ status: 'running', agentState: 'awaiting_input' });
  assert.deepEqual([input.need, input.reply, input.excerpt], ['input', 'terminal', true]);
  assert.equal(row({ status: 'lost' }), undefined);
  const historical = row({ status: 'exited', agentState: 'awaiting_input' });
  assert.equal(historical, undefined);
  const synthetic = buildActivity({ workspace: { nodes: chatNodes }, chats: [{ nodeId: 'c1', running: true, pending: [permission] }] });
  assert.equal(synthetic.needs.some(item => item.sessionId?.startsWith('node:')), false);
});

test('La prioridad conserva rangos y pone primero la espera más antigua, desconocidas al final', () => {
  const model = buildActivity({ workspace: { id: 'w', nodes: chatNodes },
    chats: [{ nodeId: 'c1', pending: [{ ...permission, requestedAt: 300 }] }, { nodeId: 'phantom:w', pending: [{ ...permission, requestedAt: 100 }] }, { nodeId: 'c2', pending: [{ ...question, createdAt: 50 }] }],
    tasks: [{ id: 'new', status: 'blocked', updatedAt: 500 }, { id: 'unknown', status: 'blocked' }, { id: 'old', status: 'blocked', updatedAt: 200 }, { id: 'approval', status: 'awaiting_approval', updatedAt: 600 }],
  });
  assert.deepEqual(model.needs.map(item => item.key), ['chat:phantom:w', 'chat:c1', 'chat:c2', 'task:approval']);
  assert.deepEqual(model.stuck[0].items.map(item => item.key), ['task:new', 'task:old', 'task:unknown']);
  assert.deepEqual(model.needs.slice(0, 3).map(item => item.at), [100, 300, 50]);
  assert.equal(buildActivity({ workspace: { nodes: chatNodes }, chats: [{ nodeId: 'c1', pending: [permission] }] }).needs[0].at, 0);
});

test('Opciones rápidas: entre dos y cuatro, hasta 28 caracteres y una sola selección', () => {
  const options = (labels, extra = {}, questions) => buildActivity({ workspace: { nodes: chatNodes }, chats: [{ nodeId: 'c2', pending: [{ ...question, questions: questions || [{ question: '¿Cuál?', options: labels.map(label => ({ label })), ...extra }] }] }] }).needs[0].options;
  assert.deepEqual(options(['a'.repeat(28), 'B', 'C', 'D']), ['a'.repeat(28), 'B', 'C', 'D']);
  for (const labels of [['A'], ['A', 'B', 'C', 'D', 'E'], ['a'.repeat(29), 'B']]) assert.deepEqual(options(labels), []);
  assert.deepEqual(options(['A', 'B'], { multiSelect: true }), []);
  assert.deepEqual(options([], {}, [...question.questions, ...question.questions]), []);
});

test('La espera distingue recién, minutos, horas y fechas ausentes', () => {
  const now = 10_000_000;
  assert.equal(waiting(0, now), '');
  assert.equal(waiting(undefined, now), '');
  assert.equal(waiting(now - 59999, now), 'Recién');
  assert.equal(waiting(now - 60000, now), 'Espera hace 1 min');
  assert.equal(waiting(now - 14 * 60000, now), 'Espera hace 14 min');
  assert.equal(waiting(now - 3600000, now), 'Espera hace 1 h');
});

test('El extracto elimina cromo y dibujo, recorta espacios y conserva las últimas líneas útiles', () => {
  assert.deepEqual(excerptLines([' ', '╭────╮', '│    │', '-----', 'esc to interrupt', '? for shortcuts', 'ctrl+c to quit', '>', '❯', '  ¿Qué entorno uso?  ', '  1. Desarrollo', '2. Producción']), ['¿Qué entorno uso?', '1. Desarrollo', '2. Producción']);
  assert.deepEqual(excerptLines(['1', '2', '3', '4', '5', '6', '7']), ['2', '3', '4', '5', '6', '7']);
  assert.deepEqual(excerptLines(['uno', 'dos', 'tres'], 2), ['dos', 'tres']);
  assert.deepEqual(excerptLines(undefined), []);
  assert.deepEqual(excerptLines(['> npm test', 'Resultado: listo']), ['> npm test', 'Resultado: listo']);
});

test('Una tarea blocked, failed o error no cuenta como decisión y aparece en stuck', () => {
  const tasks = ['blocked', 'failed', 'error'].map(status => ({ id: status, status, title: `Tarea ${status}`, updatedAt: 100 }));
  const model = buildActivity({ tasks });
  assert.equal(model.count, 0);
  assert.deepEqual(model.needs, []);
  assert.deepEqual(model.pending.now, []);
  assert.equal(model.stuck, model.pending.stuck);
  assert.deepEqual(model.stuck.map(group => [group.key, group.group, group.need, group.count]), [['stuck:other', 'stuck', 'failed', 3]]);
  assert.deepEqual(model.stuck[0].items.map(item => [item.key, item.cardId, item.headline, item.context, item.nodeId]), tasks.map(t => [`task:${t.id}`, t.id, t.title, '', null]));
  assert.deepEqual(buildActivity({ tasks: [] }).stuck, []);
});

test('Las atoradas se agrupan por causa con etiqueta humana: más tareas primero, empate por la más reciente', () => {
  const tasks = [
    { id: 'a', status: 'blocked', raw: { reason: 'Verificación fallida tras reparar', updatedAt: 100 } },
    { id: 'b', status: 'failed', reason: 'verificación fallida', updatedAt: 300 },
    { id: 'c', status: 'blocked', raw: { reason: 'Hijo h1: presupuesto de tiempo agotado', updatedAt: 900 } },
    { id: 'd', status: 'blocked', raw: { reason: 'Presupuesto de tokens agotado', updatedAt: 200 } },
    { id: 'e', status: 'error', updatedAt: 50 },
  ];
  const { stuck } = buildActivity({ tasks });
  assert.deepEqual(stuck.map(group => [group.key, group.label, group.count, group.at]), [
    ['stuck:budget', 'Se quedó sin tiempo/tokens', 2, 900], ['stuck:verification', 'Tests en rojo', 2, 300], ['stuck:other', 'Phantom la bloqueó', 1, 50],
  ]);
  assert.deepEqual(stuck.map(group => group.items.map(item => item.id)), [['c', 'd'], ['b', 'a'], ['e']]);
  assert.equal(stuck[0].items[0].child, 'h1');
  assert.equal('child' in stuck[0].items[1], false);
  assert.ok(stuck.every(group => group.meaning && group.next));
});

test('Cada causa atorada dice en qué paso se detuvo', () => {
  const tasks = [
    { id: 'a', status: 'blocked', reason: 'verificación fallida' },
    { id: 'b', status: 'blocked', reason: 'Presupuesto de tokens agotado' },
    { id: 'c', status: 'blocked', reason: 'judge_rejected' },
    { id: 'd', status: 'blocked', reason: 'regresión previa en un check' },
  ];
  const { stuck } = buildActivity({ tasks });
  assert.deepEqual(Object.fromEntries(stuck.map(group => [group.cause, group.step])), { verification: 2, budget: 1, judge: 3, baseline: 0 });
  assert.deepEqual(STUCK_STEPS, ['Preparar', 'Agente', 'Checks', 'Revisor', 'Listo']);
});

test('Una causa desconocida no tiene paso', () => {
  const { stuck } = buildActivity({ tasks: [{ id: 'x', status: 'error', updatedAt: 5 }] });
  assert.equal(stuck[0].cause, 'other');
  assert.equal(stuck[0].step, null);
});

test('Un conflicto con rama activa del mismo nodo trae archivos y distancia', () => {
  const merges = { available: true, base: { branch: 'main', uncommitted: 0 }, history: [], active: [{ id: 'a1', nodeId: 'n1', status: 'working', ahead: 3, behind: 5 }], queue: [{ id: 'r1', nodeId: 'n1', title: 'Rama', status: 'conflict', conflicts: ['a.js', '', 'b.js', 'c.js'] }] };
  const [row] = buildActivity({ merges }).pending.now;
  assert.deepEqual([row.files, row.ahead, row.behind, row.context], [['a.js', 'b.js', 'c.js'], 3, 5, 'No se puede integrar hasta resolverlo']);
});

test('Un conflicto sin rama activa o sin números deja ahead y behind en null', () => {
  const queue = [{ id: 'r1', nodeId: 'n1', title: 'Rama', status: 'conflict', conflicts: ['a.js'] }];
  const base = { available: true, base: { branch: 'main', uncommitted: 0 }, history: [], queue };
  for (const active of [[], [{ id: 'a1', nodeId: 'n1', status: 'working', ahead: 'x', behind: 2 }], [{ id: 'a1', nodeId: 'otro', status: 'working', ahead: 1, behind: 2 }]]) {
    const [row] = buildActivity({ merges: { ...base, active } }).pending.now;
    assert.deepEqual([row.files, row.ahead, row.behind], [['a.js'], null, null]);
  }
});

test('El titular de una atorada sale de «## Título» o de la primera frase, con tope de 90', () => {
  const tasks = [
    { id: 'a', status: 'blocked', raw: { contract: { goal: '## Título\nArreglar el login\n## Propósito\nMucho texto' } } },
    { id: 'b', status: 'blocked', raw: { contract: { goal: 'Primera frase. Segunda frase larga.' } } },
    { id: 'c', status: 'blocked', raw: { contract: { goal: 'x'.repeat(300) } } },
  ];
  const items = buildActivity({ tasks }).stuck[0].items;
  assert.equal(items.find(item => item.id === 'a').headline, 'Arreglar el login');
  assert.equal(items.find(item => item.id === 'b').headline, 'Primera frase.');
  assert.ok(items.every(item => item.headline.length <= 90));
  assert.equal(items.find(item => item.id === 'c').headline.length, 90);
});

test('El grupo «other» usa un significado genérico, nunca el motivo crudo de una tarea', () => {
  const tasks = [
    { id: 'a', status: 'blocked', raw: { reason: 'claude_code_error: success You hit your 5-hour limit' } },
    { id: 'b', status: 'failed', reason: 'algo totalmente distinto' },
  ];
  const { stuck } = buildActivity({ tasks });
  assert.equal(stuck.length, 1);
  assert.equal(stuck[0].cause, 'other');
  assert.equal(stuck[0].meaning, 'Motivos distintos; abre cada tarea para leer el suyo.');
});

test('Una atorada con sucesora o con commits ya integrados desaparece de stuck', () => {
  const tasks = [
    { id: 'sucedida', status: 'blocked', resolution: { supersededBy: 'nueva', landed: 0 } },
    { id: 'integrada', status: 'blocked', resolution: { supersededBy: null, landed: 2 } },
    { id: 'viva', status: 'blocked', resolution: { supersededBy: null, landed: 0 } },
    { id: 'sin', status: 'failed' },
  ];
  const model = buildActivity({ tasks });
  assert.deepEqual(model.stuck.flatMap(group => group.items.map(item => item.id)).sort(), ['sin', 'viva']);
  assert.equal(model.count, 0);
  assert.deepEqual(buildActivity({ tasks: tasks.slice(0, 2) }).stuck, []);
});

test('Una tarea que espera respuesta sigue siendo una decisión aunque haya atoradas', () => {
  const tasks = [{ id: 'asks', status: 'awaiting_input', title: 'Pregunta' }, { id: 'perm', status: 'needs_approval' }, { id: 'stuck', status: 'blocked' }];
  const model = buildActivity({ tasks });
  assert.deepEqual(model.needs.map(item => [item.key, item.need]), [['task:perm', 'approval'], ['task:asks', 'input']]);
  assert.equal(model.count, 2);
  assert.deepEqual(model.stuck.flatMap(group => group.items.map(item => item.id)), ['stuck']);
});

test('Un permiso de chat y un conflicto de integración cuentan junto a tareas atoradas', () => {
  const merges = { available: true, base: { branch: 'main', uncommitted: 0 }, active: [], history: [], queue: [{ id: 'r', nodeId: 't1', title: 'Navegación', status: 'conflict', conflicts: ['a.js'] }] };
  const model = buildActivity({
    workspace: { id: 'w', nodes: chatNodes }, merges,
    sessions: [{ id: 's1', nodeId: 't1', status: 'running' }],
    chats: [{ nodeId: 'c1', running: true, pending: [permission] }],
    tasks: [{ id: 'k1', status: 'blocked', raw: { sessionId: 's1' } }, { id: 'k2', status: 'failed' }],
  });
  assert.deepEqual(model.needs.map(row => row.key), ['chat:c1', 'merge:r']);
  assert.equal(model.count, 2);
  assert.equal(model.stuck[0].count, 2);
  assert.equal(model.stuck[0].items.find(item => item.id === 'k1').nodeId, 't1');
});

test('El día a día no pierde filas: las atoradas no ocultan lo que está en curso ni lo de hoy', () => {
  const now = new Date(2026, 10, 13, 15, 0).getTime();
  const base = { now, tasks: [{ id: 'run', title: 'Viva', status: 'running' }, { id: 'hecha', title: 'Hecha', status: 'completed', raw: { updatedAt: new Date(2026, 10, 13, 11, 0).toISOString() } }] };
  const withStuck = buildActivity({ ...base, tasks: [...base.tasks, { id: 'x', status: 'blocked' }, { id: 'y', status: 'failed' }] });
  const plain = buildActivity(base);
  assert.deepEqual(withStuck.current, plain.current);
  assert.deepEqual(withStuck.today, plain.today);
});

test('El dock toma la primera necesidad del modelo', () => {
  assert.equal(leadNeed({ needs: [] }), null);
  const first = { headline: 'Pide permiso', title: 'Sesión', at: 123 };
  assert.deepEqual(leadNeed({ needs: [first, { headline: 'Otra' }] }), { headline: 'Pide permiso', where: 'Sesión', at: 123 });
});

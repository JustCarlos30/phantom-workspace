import test from 'node:test';
import assert from 'node:assert/strict';
import { sessionMonogram, buildSessionRows, groupSessionRows, groupProjectRows, providerOf, sessionTitle, railDensity, statusWord, visibleSessionRows, RAIL_ROW_LIMIT } from './sidebarModel.mjs';

const terminal = (id, provider = 'claude', title = 'Terminal', data = {}) => ({
  id, type: 'terminal', title, data: { chat: { provider }, ...data },
});
const browser = (id, agentTerminal) => ({ id, type: 'browser', title: id, data: { agentTerminal } });

test('providers are recognized explicitly and everything else is terminal', () => {
  for (const provider of ['claude', 'opencode', 'codex']) {
    assert.equal(providerOf(terminal('a', provider)), provider);
  }
  for (const provider of ['other', 'Claude', '', null]) {
    assert.equal(providerOf(terminal('a', provider)), 'terminal');
  }
  assert.equal(providerOf({}), 'terminal');
});

test('empty and default titles use the agent label', () => {
  for (const [provider, label] of [['claude', 'Claude'], ['opencode', 'OpenCode'], ['codex', 'Codex'], ['other', 'Terminal']]) {
    for (const title of ['', 'Terminal', '   ']) assert.equal(sessionTitle(terminal('a', provider, title)), label);
  }
});

test('default titles fall back to the bound card title before the provider', () => {
  const node = terminal('a', 'claude', 'Terminal', { agent: { cardTitle: 'Arreglar el sidebar' } });
  assert.equal(sessionTitle(node), 'Arreglar el sidebar');
  assert.equal(sessionTitle({ ...node, title: '' }), 'Arreglar el sidebar');
});

test('an own title wins over the card title and blank card titles are ignored', () => {
  assert.equal(sessionTitle(terminal('a', 'claude', 'Mi sesión', { agent: { cardTitle: 'Otra' } })), 'Mi sesión');
  assert.equal(sessionTitle(terminal('a', 'codex', 'Terminal', { agent: { cardTitle: '  ' } })), 'Codex');
});

test('short titles remain intact, including balanced parentheses', () => {
  assert.equal(sessionTitle({ title: 'Revisar sidebar' }), 'Revisar sidebar');
  assert.equal(sessionTitle({ title: 'Revisar (sidebar)' }), 'Revisar (sidebar)');
});

test('titles drop trailing ellipsis and dangling punctuation and stop at the first sentence', () => {
  assert.equal(sessionTitle({ title: 'Revisar sidebar (…' }), 'Revisar sidebar');
  assert.equal(sessionTitle({ title: 'Revisar sidebar )…' }), 'Revisar sidebar');
  assert.equal(sessionTitle({ title: 'Primera frase. Segunda frase. Tercera' }), 'Primera frase');
  assert.equal(
    sessionTitle({ title: 'Corregir el listado de modelos de OpenCode y Codex en las cards de chat. El usu…' }),
    'Corregir el listado de modelos de OpenCode y Codex en las cards de chat',
  );
});

test('long titles truncate at a word boundary, with a fallback for single words', () => {
  const prefix = 'Una conversación sobre los recursos del proyecto';
  assert.equal(sessionTitle({ title: `${prefix} y sesiones adicionales` }), `${prefix} y sesiones…`);
  assert.equal(sessionTitle({ title: 'a'.repeat(61) }), `${'a'.repeat(60)}…`);
  assert.equal(sessionTitle({ title: 'a'.repeat(60) }), 'a'.repeat(60));
});

test('rows expose defaults, original node and title, status and model basename', () => {
  const node = terminal('a', 'opencode', 'Una tarea. Detalle', {
    chat: { provider: 'opencode', models: { opencode: 'vendor/family/model', claude: 'different' } },
  });
  const { rows, resources } = buildSessionRows([node]);
  assert.deepEqual(rows, [{
    id: 'a', node, provider: 'opencode', providerLabel: 'OpenCode', title: 'Una tarea',
    fullTitle: 'Una tarea. Detalle', tone: 'unknown', statusLabel: 'Estado desconocido',
    needsYou: false, time: '', model: 'model', resources: [], plan: null,
    monogram: 'UT', progress: null,
  }]);
  assert.deepEqual(resources, []);
  const row = buildSessionRows([node], { a: { tone: 'warning', label: 'Necesita permiso', needsYou: true } }).rows[0];
  assert.equal(row.tone, 'warning');
  assert.equal(row.statusLabel, 'Necesita permiso');
  assert.equal(row.needsYou, true);
  assert.equal(buildSessionRows([terminal('b')]).rows[0].model, '');
  const now = Date.parse('2026-11-21T12:00:00Z');
  for (const [timestamp, expected] of [[now - 120000, 'hace 2 min'], ['2026-11-21T10:00:00Z', 'hace 2 h'], ['invalid', ''], [undefined, ''], [null, '']]) {
    const sessions = { a: { tone: 'working', label: 'Trabajando', updatedAt: timestamp } };
    const timed = buildSessionRows([node], sessions, now).rows[0];
    assert.equal(timed.time, expected);
    assert.equal(timed.node, node);
    assert.equal(timed.statusLabel, 'Trabajando');
  }
  assert.equal(buildSessionRows([node], { a: { updatedAt: 'invalid', createdAt: now - 60000 } }, now).rows[0].time, 'hace 1 min');
  assert.equal(buildSessionRows([{ ...node, createdAt: now - 60000 }], {}, now).rows[0].time, '', 'Node age is not session activity');
});

test('rows summarize the agent plan', () => {
  const plan = { title: 'P', phases: [{ key: 'a', title: 'Uno', status: 'done' }, { key: 'b', title: 'Dos', status: 'running' }] };
  const row = buildSessionRows([terminal('a', 'claude', 'X', { plan })]).rows[0];
  assert.equal(row.plan.label, 'Fase 2 de 2 · Dos');
  assert.equal(row.plan.index, 2);
});

test('monograms use the trailing number when present', () => {
  assert.equal(sessionMonogram('Sesión 3'), 'S3');
  assert.equal(sessionMonogram('Sesión 12'), '12');
  assert.equal(sessionMonogram('Terminal 125'), '25');
  assert.equal(sessionMonogram('7'), '7');
  assert.equal(sessionMonogram('ánimo 4'), 'Á4');
});

test('monograms take initials of significant words', () => {
  assert.equal(sessionMonogram('Migración del esquema'), 'ME');
  assert.equal(sessionMonogram('Revisar la base de datos'), 'RB');
  assert.equal(sessionMonogram('de la y'), 'DL');
  assert.equal(sessionMonogram('Árbol élfico'), 'ÁÉ');
});

test('single-word monograms use the first two letters', () => {
  assert.equal(sessionMonogram('Deploy'), 'DE');
  assert.equal(sessionMonogram('Ñu'), 'ÑU');
  assert.equal(sessionMonogram('X'), 'X');
});

test('empty monograms and emoji do not break surrogate pairs', () => {
  for (const value of ['', '   ', null, undefined]) assert.equal(sessionMonogram(value), '');
  assert.equal(sessionMonogram('🚀 Deploy rápido'), 'DR');
  assert.equal(sessionMonogram('🚀'), '🚀');
  assert.equal(sessionMonogram('🚀 Sesión 2'), 'S2');
  for (const value of ['🚀', '🚀🛰️ x', '𝒜𝒷 test']) assert.ok(!/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/.test(sessionMonogram(value)));
});

test('rows carry the monogram of the disambiguated title', () => {
  const { rows } = buildSessionRows([terminal('a', 'terminal', 'Build'), terminal('b', 'terminal', 'Build')]);
  assert.deepEqual(rows.map(row => row.monogram).sort(), ['B1', 'B2']);
});

test('rows derive determinate progress from the plan', () => {
  assert.equal(buildSessionRows([terminal('a')]).rows[0].progress, null);
  assert.equal(buildSessionRows([terminal('a', 'claude', 'X', { plan: { phases: [] } })]).rows[0].progress, null);
  const phases = ['done', 'running', 'pending', 'pending', 'pending'].map((status, i) => ({ key: `${i}`, title: `F${i}`, status }));
  assert.deepEqual(buildSessionRows([terminal('a', 'claude', 'X', { plan: { phases } })]).rows[0].progress, { done: 1, total: 5, ratio: 0.2, label: 'Fase 2 de 5' });
  const complete = phases.map(phase => ({ ...phase, status: 'done' }));
  assert.deepEqual(buildSessionRows([terminal('a', 'claude', 'X', { plan: { phases: complete } })]).rows[0].progress, { done: 5, total: 5, ratio: 1, label: 'Plan completo' });
});

test('duplicates are numbered in source order before stable priority sorting', () => {
  const nodes = ['a', 'b', 'c', 'd', 'e', 'f'].map(id => terminal(id));
  nodes.push(terminal('unique', 'codex'));
  const { rows } = buildSessionRows(nodes, {
    b: { tone: 'working', updatedAt: 1000 }, c: { needsYou: true }, d: { tone: 'working', updatedAt: 2000 },
    e: { needsYou: true, tone: 'working' },
  });
  assert.deepEqual(rows.map(row => row.id), ['c', 'e', 'b', 'd', 'a', 'f', 'unique']);
  assert.deepEqual(rows.map(row => row.title), ['Claude 3', 'Claude 5', 'Claude 2', 'Claude 4', 'Claude 1', 'Claude 6', 'Codex']);
});

test('browsers attach by session id with data fallback regardless of source position', () => {
  const first = browser('first', 'live');
  const second = browser('second', 'fallback');
  const third = browser('third', 'live');
  const stale = browser('stale', 'old');
  const byNode = browser('node-id', 'a');
  const note = { id: 'note', type: 'note', data: { agentTerminal: 'live' } };
  const nodes = [first, stale, terminal('a', 'claude', 'Terminal', { sessionId: 'old' }), second,
    note, terminal('b', 'codex', 'Terminal', { sessionId: 'fallback' }), third, byNode];
  const { rows, resources } = buildSessionRows(nodes, { a: { id: 'live' }, b: {} });
  assert.deepEqual(rows[0].resources, [first, third]);
  assert.deepEqual(rows[1].resources, [second]);
  assert.deepEqual(resources, [stale, note, byNode]);
});

test('hidden nodes are excluded from counts, numbering and resource ownership', () => {
  const hidden = terminal('hidden', 'claude', 'Terminal', { hidden: true, sessionId: 'hidden-session' });
  const orphan = browser('orphan', 'hidden-session');
  const hiddenBrowser = { ...browser('hidden-browser', 'visible-session'), data: { hidden: true, agentTerminal: 'visible-session' } };
  const { rows, resources } = buildSessionRows([hidden, terminal('visible'), orphan, hiddenBrowser], { visible: { id: 'visible-session' } });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].title, 'Claude');
  assert.deepEqual(rows[0].resources, []);
  assert.deepEqual(resources, [orphan]);
  assert.deepEqual(buildSessionRows(), { rows: [], resources: [] });
});

const row = (id, extra = {}) => ({ id, needsYou: false, tone: 'unknown', ...extra });

test('groupSessionRows returns attention, working and rest groups in that order', () => {
  const groups = groupSessionRows([row('r'), row('w', { tone: 'working' }), row('a', { needsYou: true })]);
  assert.deepEqual(groups.map(group => [group.key, group.label]), [
    ['attention', 'Necesitan tu atención'], ['working', 'Trabajando'], ['rest', 'En reposo'],
  ]);
  assert.deepEqual(groups.map(group => group.rows.map(r => r.id)), [['a'], ['w'], ['r']]);
});

test('groupSessionRows omits empty groups', () => {
  assert.deepEqual(groupSessionRows([row('w', { tone: 'working' }), row('r')]).map(group => group.key), ['working', 'rest']);
  assert.deepEqual(groupSessionRows([row('a', { needsYou: true })]).map(group => group.key), ['attention']);
  assert.deepEqual(groupSessionRows([]), []);
  assert.deepEqual(groupSessionRows(), []);
});

test('groupSessionRows keeps the internal order and treats needsYou as attention even when working', () => {
  const groups = groupSessionRows([
    row('r1'), row('w1', { tone: 'working' }), row('a1', { needsYou: true, tone: 'working' }),
    row('r2', { tone: 'idle' }), row('w2', { tone: 'working' }), row('a2', { needsYou: true }),
  ]);
  assert.deepEqual(groups.map(group => group.rows.map(r => r.id)), [['a1', 'a2'], ['w1', 'w2'], ['r1', 'r2']]);
});

test('groupSessionRows puts everything in a single rest group when nothing is active', () => {
  const rows = [row('a'), row('b', { tone: 'idle' }), row('c', { tone: 'warning' })];
  const groups = groupSessionRows(rows);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].key, 'rest');
  assert.deepEqual(groups[0].rows, rows);
});

test('groupSessionRows is consistent with buildSessionRows ordering', () => {
  const nodes = ['a', 'b', 'c', 'd'].map(id => terminal(id));
  const { rows } = buildSessionRows(nodes, { b: { tone: 'working' }, c: { needsYou: true } });
  assert.deepEqual(groupSessionRows(rows).flatMap(group => group.rows.map(r => r.id)), rows.map(r => r.id));
});

const many = n => Array.from({ length: n }, (_, i) => row(`s${i}`));

test('density turns compact only past ten sessions', () => {
  assert.equal(railDensity(0), 'normal');
  assert.equal(railDensity(10), 'normal');
  assert.equal(railDensity(11), 'compact');
  assert.equal(railDensity(90), 'compact');
});

test('a long group shows the first six rows and counts the rest', () => {
  assert.equal(RAIL_ROW_LIMIT, 6);
  const rows = many(90);
  const { visible, hidden, collapsible } = visibleSessionRows(rows);
  assert.deepEqual(visible.map(r => r.id), ['s0', 's1', 's2', 's3', 's4', 's5']);
  assert.equal(hidden, 84);
  assert.equal(collapsible, true);
});

test('expanded groups show every row and stay collapsible', () => {
  const rows = many(12);
  const result = visibleSessionRows(rows, { expanded: true });
  assert.equal(result.visible.length, 12);
  assert.equal(result.hidden, 0);
  assert.equal(result.collapsible, true);
});

test('short groups are never collapsed, not even for a single extra row', () => {
  for (const n of [0, 3, 6, 7]) {
    const result = visibleSessionRows(many(n));
    assert.equal(result.visible.length, n);
    assert.equal(result.hidden, 0);
    assert.equal(result.collapsible, false);
  }
  assert.deepEqual(visibleSessionRows(), { visible: [], hidden: 0, collapsible: false });
});

test('the selected row stays visible beyond the limit without reordering the rest', () => {
  const rows = many(20);
  const { visible, hidden } = visibleSessionRows(rows, { selected: ['s15', 's2'] });
  assert.deepEqual(visible.map(r => r.id), ['s0', 's1', 's2', 's3', 's4', 's5', 's15']);
  assert.equal(hidden, 13);
});

test('status words reduce the label to one word by meaning', () => {
  for (const [label, word] of [
    ['Pide permiso', 'Permiso'], ['Pide confiar en la carpeta', 'Permiso'], ['Te hizo una pregunta', 'Pregunta'],
    ['Terminó · tu turno', 'Terminó'], ['Falló', 'Error'], ['Cerrada · código 1', 'Error'], ['Bloqueada', 'Bloqueada'],
    ['Cerrada', 'Cerrada'], ['Sin conexión', 'Desconectada'], ['Sesión perdida', 'Desconectada'], ['Estado desconocido', 'Desconocido'],
  ]) assert.equal(statusWord({ statusLabel: label }), word, label);
  assert.equal(statusWord({ statusLabel: 'Verificando', tone: 'working' }), 'Trabajando');
  assert.equal(statusWord({ statusLabel: 'Revisión', needsYou: true }), 'Atención');
  assert.equal(statusWord({ statusLabel: 'En espera', tone: 'unknown' }), 'Reposo');
  assert.equal(statusWord(), 'Reposo');
  for (const label of ['Pide permiso', 'Terminó · tu turno', 'Sin conexión']) assert.doesNotMatch(statusWord({ statusLabel: label }), /\s/);
});

const declared = (id, status, extra = {}) => terminal(id, 'claude', id, { agent: { status }, ...extra });

test('project grouping puts the open project first with its live rows', () => {
  const open = { id: 'p2', name: 'Dos', nodes: [declared('stale', 'blocked')] };
  const projects = [{ id: 'p1', name: 'Uno', nodes: [] }, open];
  const live = [terminal('a', 'claude', 'Viva'), terminal('b', 'codex', 'Otra')];
  const groups = groupProjectRows(projects, open, { nodes: live, sessions: { b: { needsYou: true, label: 'Pide permiso' } } });
  assert.deepEqual(groups.map(group => [group.project.id, group.active]), [['p2', true], ['p1', false]]);
  assert.deepEqual(groups[0].rows.map(r => r.id), ['b', 'a'], 'Live rows, sorted as in the rail');
  assert.equal(groups[0].rows[0].statusLabel, 'Pide permiso');
  assert.equal(groups[0].needs, 1, 'Live sessions, not the saved nodes, count for the open project');
  assert.equal(groupProjectRows(projects, { id: 'p2', name: 'Dos' }, { nodes: live })[0].project, open, 'The listed project wins over the active copy');
});

test('other projects show the sessions their saved nodes declare', () => {
  const other = { id: 'p1', name: 'Uno', nodes: [declared('x', 'running'), declared('hidden', 'blocked', { hidden: true }), { id: 'n', type: 'note', data: {} }] };
  const [, group] = groupProjectRows([other, { id: 'p2', name: 'Dos', nodes: [] }], { id: 'p2' }, { nodes: [], sessions: { x: { needsYou: true } } });
  assert.equal(group.project, other);
  assert.equal(group.active, false);
  assert.deepEqual(group.rows.map(r => [r.id, r.title, r.needsYou, r.tone]), [['x', 'x', false, 'working']], 'Saved terminals only, never live state of the open project');
});

test('project grouping counts the sessions that need you per project', () => {
  const other = { id: 'p1', name: 'Uno', nodes: [declared('a', 'blocked'), declared('b', 'awaiting_input'), declared('c', 'running')], attention: [{ id: 'alert' }] };
  const [open, rest] = groupProjectRows([other], { id: 'p2', name: 'Dos' }, { nodes: [terminal('l1'), terminal('l2')], sessions: { l1: { needsYou: true }, l2: { tone: 'working' } } });
  assert.equal(open.needs, 1);
  assert.equal(rest.needs, 2, 'Declared sessions that need you; alerts are not sessions');
  assert.equal(rest.rows.filter(row => row.needsYou).length, rest.needs, 'Header and rows agree');
  assert.deepEqual(rest.rows.map(row => [row.id, row.tone, row.statusLabel]), [['a', 'attention', 'Te necesita'], ['b', 'attention', 'Te necesita'], ['c', 'working', 'Trabajando']]);
  assert.equal(groupProjectRows([{ id: 'p', nodes: [declared('a', 'done'), declared('z')] }], { id: 'q' })[1].rows.every(row => row.statusLabel === 'En reposo' && !row.needsYou), true);
  assert.equal(groupProjectRows([{ id: 'p', nodes: [declared('a', 'done')] }])[0].needs, 0);
});

test('a project without sessions keeps its node with no rows', () => {
  const groups = groupProjectRows([{ id: 'p1', name: 'Vacío' }, { id: 'p2', name: 'Nota', nodes: [{ id: 'n', type: 'note', data: {} }] }], { id: 'p1', name: 'Vacío' });
  assert.deepEqual(groups.map(group => [group.project.name, group.rows.length, group.needs]), [['Vacío', 0, 0], ['Nota', 0, 0]]);
  assert.deepEqual(groupProjectRows(), []);
  assert.deepEqual(groupProjectRows([], { id: 'solo', name: 'Solo' }).map(group => [group.project.id, group.active]), [['solo', true]]);
});

test('building rows does not mutate inputs', () => {
  const nodes = [terminal('a'), terminal('b'), browser('resource', 'session')];
  const sessions = { a: { id: 'session' }, b: { needsYou: true } };
  const before = structuredClone({ nodes, sessions });
  buildSessionRows(nodes, sessions);
  assert.deepEqual({ nodes, sessions }, before);
});

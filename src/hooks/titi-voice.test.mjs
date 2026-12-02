import test from 'node:test';
import assert from 'node:assert/strict';
import { buildActivity } from './activityModel.mjs';
import { stepVerb, titiMoment, titiNotice, titiVoice } from './titi-voice.mjs';

const now = Date.parse('2026-12-01T12:00:00Z');
const sources = Object.fromEntries(['tasks', 'sessions', 'merges'].map(key => [key, { at: now }]));
const model = (extra = {}) => ({ connected: true, now, sources, needs: [], current: [], finished: [], stuck: [], ...extra });

test('stepVerb reads the verb and its target from the step in progress', () => {
  assert.deepEqual(stepVerb('Read design-system/v3/dock.css'), { state: 'leyendo', word: 'Leyendo', lead: 'design-system/v3/dock.css' });
  assert.deepEqual(stepVerb('Grep «--dock-h» en src/ · 14 resultados'), { state: 'buscando', word: 'Buscando', lead: '«--dock-h» en src/' });
  assert.deepEqual(stepVerb('Edit src/shell.css'), { state: 'escribiendo', word: 'Escribiendo', lead: 'src/shell.css' });
  assert.deepEqual(stepVerb('Escribiendo: src/notices.css'), { state: 'escribiendo', word: 'Escribiendo', lead: 'src/notices.css' });
  assert.deepEqual(stepVerb('Task: pruebas y capturas', { delegates: 2 }), { state: 'delegando', word: 'Delegando', lead: '2 subagentes' });
  assert.deepEqual(stepVerb('Encargo a 1 subagente'), { state: 'delegando', word: 'Delegando', lead: '1 subagente' });
  assert.deepEqual(stepVerb('Planeando el cambio'), { state: 'pensando', word: 'Pensando', lead: 'Planeando el cambio' });
  assert.deepEqual(stepVerb(''), { state: 'pensando', word: 'Pensando', lead: '' });
  assert.ok(stepVerb(`Read ${'a'.repeat(200)}`).lead.length <= 72);
});

test('titiVoice: at rest the dock is silent and Titi waits', () => {
  assert.deepEqual(titiVoice(model()), { state: 'esperando', word: '', lead: '', count: 0, target: null, silent: true });
  // Loading or stale data is not «nothing happens»: the control stays.
  assert.equal(titiVoice(model({ sources: {} })).silent, false);
  assert.deepEqual(titiVoice(model({ connected: false })), { state: 'idle', word: '', lead: '', count: 0, target: null, silent: false });
});

test('titiVoice: Titi does what the working agent does', () => {
  const voice = titiVoice(model({ current: [{ key: 'session:a', target: 'terminal', nodeId: 'a', tone: 'working', step: 'Read src/App.jsx' }] }));
  assert.deepEqual(voice, { state: 'leyendo', word: 'Leyendo', lead: 'src/App.jsx', count: 0, target: null, silent: false });
  const waiting = titiVoice(model({ current: [{ key: 'merge:q', tone: 'waiting', step: 'Read x' }] }));
  assert.equal(waiting.state, 'esperando');
  const delegating = titiVoice(model({ current: [{ key: 'task:1', target: 'tasks', tone: 'working', step: 'Delegando pruebas' }, { key: 'task:2', target: 'tasks', tone: 'working' }] }));
  assert.deepEqual([delegating.state, delegating.word, delegating.lead], ['delegando', 'Delegando', '2 subagentes']);
});

test('titiVoice: when a session needs you Titi carries on and the dock keeps the count', () => {
  const needs = [{ key: 'session:b', nodeId: 'b', need: 'approval' }, { key: 'notice:1', need: 'blocked' }];
  const voice = titiVoice(model({ needs, current: [{ key: 'session:a', nodeId: 'a', tone: 'working', step: 'Edit src/a.css' }] }));
  assert.deepEqual(voice, { state: 'escribiendo', word: 'Escribiendo', lead: 'src/a.css', count: 2, target: 'b', silent: false });
  assert.deepEqual(titiVoice(model({ needs })), { state: 'esperando', word: '', lead: '', count: 2, target: 'b', silent: false });
});

test('titiVoice reads the step published by buildActivity', () => {
  const workspace = { id: 'w', nodes: [{ id: 'n1', type: 'terminal', title: 'Sesión', data: { sessionId: 's1', agent: { status: 'working', step: 'Grep «--dock-h» en src/' } } }] };
  const activity = buildActivity({ workspace, sessions: [{ id: 's1', status: 'running', agentState: 'working' }], now });
  assert.equal(activity.current[0].step, 'Grep «--dock-h» en src/');
  assert.deepEqual([titiVoice({ ...activity, sources }).state, titiVoice({ ...activity, sources }).lead], ['buscando', '«--dock-h» en src/']);
});

test('titiMoment fires only on real changes of the model', () => {
  const base = model();
  assert.equal(titiMoment(null, base), null, 'the first snapshot never fires');
  assert.equal(titiMoment(base, model()), null);
  assert.equal(titiMoment(base, model({ finished: [{ key: 'task:1', tone: 'done' }] })), 'termino');
  assert.equal(titiMoment(model({ finished: [{ key: 'task:1', tone: 'done' }] }), model({ finished: [{ key: 'task:1', tone: 'done' }] })), null, 'an old finish does not repeat');
  assert.equal(titiMoment(base, model({ finished: [{ key: 'task:2', tone: 'cancelled' }] })), null, 'a cancel is not a finish');
  assert.equal(titiMoment(base, model({ stuck: [{ key: 'stuck:judge' }] })), 'fallo');
  assert.equal(titiMoment(base, model({ needs: [{ key: 'merge:x', need: 'checks' }] })), 'fallo');
  const asking = model({ needs: [{ key: 'chat:a', nodeId: 'a', need: 'permission' }] });
  assert.equal(titiMoment(asking, model({ current: [{ key: 'session:a', nodeId: 'a', tone: 'working' }] })), 'asiente');
  assert.equal(titiMoment(asking, model()), null, 'a request that vanished without work resuming is not an approval');
  assert.equal(titiMoment(base, model({ current: [{ key: 'task:9', target: 'tasks', tone: 'working' }] })), 'encarga');
  assert.equal(titiMoment(model({ current: [{ key: 'task:9', target: 'tasks', tone: 'working' }] }), model({ current: [{ key: 'task:9', target: 'tasks', tone: 'working' }] })), null);
});

test('titiNotice: the first snapshot and unchanged models never notice', () => {
  const next = model({ finished: [{ key: 'task:1', target: 'tasks', tone: 'done', headline: 'X' }] });
  assert.equal(titiNotice(null, next), null);
  assert.equal(titiNotice(next, next), null);
});

test('titiNotice: termino, integro and encarga', () => {
  const base = model();
  const finished = titiNotice(base, model({ finished: [{ key: 'task:1', target: 'tasks', tone: 'done', cardId: 'c1', nodeId: 'n1', headline: 'Pruebas' }] }));
  assert.deepEqual(finished, { key: 'termino:task:1', kind: 'termino', tone: 'success', title: 'Terminó «Pruebas»', sub: '', sticky: false, target: { cardId: 'c1', nodeId: 'n1', kind: 'card' } });
  const merged = titiNotice(base, model({ finished: [{ key: 'merge:1', target: 'integration', tone: 'done', branch: 'feat/x', base: 'dev' }] }));
  assert.deepEqual([merged.kind, merged.tone, merged.title, merged.sub, merged.target.kind], ['integro', 'success', 'Integré feat/x en main', 'Base dev', 'orchestrator']);
  assert.equal(titiNotice(base, model({ finished: [{ key: 'task:2', target: 'tasks', tone: 'cancelled' }] })), null);
  const launched = titiNotice(base, model({ current: [{ key: 'task:9', target: 'tasks', tone: 'working', headline: 'Migración', nodeId: 'n9' }] }));
  assert.deepEqual([launched.kind, launched.tone, launched.title, launched.sticky, launched.target.kind], ['encarga', 'working', 'Lancé Migración', false, 'session']);
});

test('titiNotice: fallo and pregunta are sticky', () => {
  const base = model();
  const failed = titiNotice(base, model({ stuck: [{ key: 'stuck:judge', headline: 'El juez no aprobó' }] }));
  assert.deepEqual([failed.kind, failed.tone, failed.sticky, failed.title], ['fallo', 'danger', true, 'El juez no aprobó']);
  const asked = titiNotice(base, model({ needs: [{ key: 'chat:a', target: 'phantom', need: 'question', label: 'Te hizo una pregunta', headline: '¿Sigo con la rama?' }] }));
  assert.deepEqual([asked.kind, asked.tone, asked.sticky, asked.sub, asked.target.kind], ['pregunta', 'attention', true, '¿Sigo con la rama?', 'orchestrator']);
  assert.equal(titiNotice(base, model({ needs: [{ key: 'session:b', nodeId: 'b', need: 'approval', headline: 'Usar Bash' }] })).kind, 'pregunta');
});

test('titiNotice: priority fallo > pregunta > termino > encarga, texts ≤ 72', () => {
  const base = model();
  const all = {
    needs: [{ key: 'merge:x', need: 'checks', headline: 'x'.repeat(200) }, { key: 'chat:a', need: 'question', headline: 'q' }],
    finished: [{ key: 'task:1', target: 'tasks', tone: 'done', headline: 'T' }],
    current: [{ key: 'task:9', target: 'tasks', tone: 'working', headline: 'N' }],
  };
  const top = titiNotice(base, model(all));
  assert.equal(top.kind, 'fallo');
  assert.ok(top.title.length <= 72);
  assert.equal(titiNotice(base, model({ ...all, needs: [all.needs[1]] })).kind, 'pregunta');
  assert.equal(titiNotice(base, model({ ...all, needs: [] })).kind, 'termino');
  assert.equal(titiNotice(base, model({ ...all, needs: [], finished: [] })).kind, 'encarga');
});

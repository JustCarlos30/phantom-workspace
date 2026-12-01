import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { pinnedRef, readerKind, emptyMessage, compactionBlocked, terminalContinuationBlocked, terminalDestination, validTerminalSummary } from './context-view.mjs';

test('Compactación solo se ofrece en sesiones soportadas, conectadas y sin cola ni operación', () => {
  const chat = { provider: 'opencode', sessionId: 'native-session', running: false, queue: [] };
  assert.equal(compactionBlocked(chat), '');
  assert.equal(compactionBlocked({ ...chat, provider: 'codex' }), '');
  assert.match(compactionBlocked(chat, false), /Conecta/);
  assert.match(compactionBlocked(null), /Conecta/);
  assert.equal(compactionBlocked({ ...chat, provider: 'claude' }), '');
  for (const provider of [null, 'unknown']) assert.match(compactionBlocked({ ...chat, provider }), /no ofrece compactación/);
  assert.match(compactionBlocked({ ...chat, running: true }), /operación/);
  assert.match(compactionBlocked({ ...chat, queue: [{ id: 'q' }] }), /cola/);
  assert.match(compactionBlocked({ ...chat, sessionId: null }), /inicia/);
});

test('pinnedRef encuentra rutas directas y anidadas y conserva el ref', () => {
  const direct = { id: 'a', path: 'README.md' }, nested = { id: 'b', ref: { path: 'docs/guide.md' } };
  const refs = [null, {}, { ref: null }, direct, nested];
  assert.equal(pinnedRef(refs, direct.path), direct);
  assert.equal(pinnedRef(refs, nested.ref.path), nested);
  assert.equal(pinnedRef(refs, 'missing.md'), null);
  for (const path of [null, undefined, '', 1]) assert.equal(pinnedRef(refs, path), null);
  for (const refs of [null, undefined, {}, []]) assert.equal(pinnedRef(refs, 'README.md'), null);
});

test('readerKind distingue extensiones completas sin distinguir mayúsculas', () => {
  for (const path of ['README.md', 'docs/Guide.MARKDOWN', 'A.Md']) assert.equal(readerKind(path), 'markdown');
  for (const path of ['data.json', 'a.md.json', 'md', '', null, undefined, 1]) assert.equal(readerKind(path), 'code');
});

test('emptyMessage ofrece vacíos según pestaña y búsqueda', () => {
  for (const query of ['', '   ', null, undefined]) assert.equal(emptyMessage('docs', query), 'Este proyecto no tiene documentos Markdown.');
  assert.equal(emptyMessage('docs', ' guía '), 'Sin resultados para “guía”.');
  for (const query of ['', '   ', null, undefined]) assert.equal(emptyMessage('decisions', query), 'Aún no hay decisiones. Declara la primera para que los agentes la recuerden.');
  for (const query of ['guía', ' guía ']) assert.equal(emptyMessage('decisions', query), 'Sin resultados para “guía”.');
});

test('La continuidad no abre terminal con cola, ejecución, desconexión u operación activa', () => {
  const chat = { provider: 'claude', sessionId: 'chat', queue: [] };
  assert.equal(terminalContinuationBlocked(chat, true), '');
  assert.match(terminalContinuationBlocked(chat, false), /Conecta/);
  assert.match(terminalContinuationBlocked(chat, true, true), /operación/);
  assert.match(terminalContinuationBlocked({ ...chat, running: true }, true), /operación/);
  assert.match(terminalContinuationBlocked({ ...chat, operation: 'capabilities' }, true), /operación/);
  assert.match(terminalContinuationBlocked({ ...chat, queue: [{ id: 'q' }] }, true), /cola/);
});

test('El resumen requiere texto y respeta el límite inclusive', () => {
  for (const summary of [null, undefined, '', '  \n\t', 'x'.repeat(32769)]) assert.equal(validTerminalSummary(summary), false);
  assert.equal(validTerminalSummary('x'.repeat(32768)), true);
});

test('Una conversación cargada con destino confirmado queda en solo lectura', () => {
  const done = { status: 'done', nodeId: 'terminal', sessionId: 'destino', summary: 'Revisado' };
  const chat = { provider: 'codex', sessionId: 'source', meta: { terminalContinuation: done } };
  assert.strictEqual(terminalDestination(chat), done);
  assert.equal(terminalDestination({ terminalContinuation: { ...done, status: 'error' } }), null);
  assert.match(terminalContinuationBlocked(chat, true), /solo lectura/);
  assert.match(compactionBlocked(chat), /solo lectura/);
});

let ui;
function loadContinuationUI() {
  return ui ??= build({
    stdin: {
      contents: `export { ContinuationForms, terminalReviewActions } from './ChatCard.jsx';
        export { ContextNudge, TerminalContinuationAction } from './chat/ChatPickers.jsx';`,
      resolveDir: fileURLToPath(new URL('../components/', import.meta.url)),
    },
    bundle: true, platform: 'node', format: 'cjs', write: false, packages: 'external', loader: { '.css': 'empty' },
  }).then(({ outputFiles: [file] }) => {
    const module = { exports: {} };
    new Function('require', 'module', 'exports', file.text)(createRequire(import.meta.url), module, module.exports);
    return module.exports;
  });
}

function control(element, type, label) {
  if (!React.isValidElement(element)) return null;
  const { children } = element.props;
  if (element.type === type && (!label || children === label)) return element.props;
  for (const child of React.Children.toArray(children)) {
    const found = control(child, type, label);
    if (found) return found;
  }
  return null;
}

test('El formulario real con capability null prepara, edita y confirma solo por acción explícita; conserva el borrador al fallar', async () => {
  const { ContinuationForms, ContextNudge, TerminalContinuationAction, terminalReviewActions } = await loadContinuationUI();
  const render = (Component, props) => renderToStaticMarkup(React.createElement(Component, props));
  const source = { workspaceId: 'workspace', nodeId: 'origen', cwd: '/synthetic/worktree', branch: 'feature/contexto' };
  let current = null;
  const calls = [], pending = { current: false };
  let fail = true, release;
  const options = {
    ...source, identity: 'source-session', blocked: '', pending,
    setReview: value => { current = value; }, closeCodex: () => {},
    prepareTerminal: () => { calls.push('prepare'); return new Promise(resolve => { release = resolve; }); },
    continueTerminal: async summary => { calls.push(summary); if (fail) { fail = false; throw new Error('Terminal ocupada'); } },
  };
  const actions = () => terminalReviewActions({ ...options, current });
  const props = () => ({ terminal: current && { ...current, ...actions() }, capability: null });
  const html = () => render(ContinuationForms, props());
  const form = () => ContinuationForms(props());

  assert.equal(html(), '');
  for (const tokens of [139999, 140000]) {
    const nudge = render(ContextNudge, { meta: { contextSource: 'claude:request-v1', contextTokens: tokens, contextWindow: 200000 }, terminalAction: { onPrepare: actions().prepare } });
    assert.equal(nudge.includes('Continuar en una terminal nueva'), tokens === 140000);
  }
  assert.deepEqual(calls, [], 'ni el montaje ni el umbral invocan IPC');
  const prepare = control(TerminalContinuationAction({ action: { onPrepare: actions().prepare } }), 'button', 'Continuar en una terminal nueva');
  const first = prepare.onClick();
  await prepare.onClick();
  assert.deepEqual(calls, ['prepare'], 'la preparación duplicada se descarta');
  assert.match(html(), /Preparando el borrador/);
  release({ summary: 'Borrador inicial', source });
  await first;
  assert.match(html(), /<textarea[^>]*>Borrador inicial<\/textarea>/);
  assert.match(html(), /feature\/contexto/);
  control(form(), 'textarea').onChange({ target: { value: '  ' } });
  assert.equal(control(form(), 'button', 'Confirmar y abrir terminal').disabled, true);
  control(form(), 'textarea').onChange({ target: { value: 'Resumen revisado' } });
  assert.match(html(), /Resumen revisado/);
  assert.deepEqual(calls, ['prepare']);
  const confirm = control(form(), 'button', 'Confirmar y abrir terminal');
  assert.equal(confirm.disabled, false);
  await Promise.all([confirm.onClick(), confirm.onClick()]);
  assert.deepEqual(calls, ['prepare', 'Resumen revisado'], 'la doble confirmación no duplica la llamada');
  assert.match(html(), /role="alert">Terminal ocupada/);
  assert.match(html(), /Resumen revisado/);
  await control(form(), 'button', 'Confirmar y abrir terminal').onClick();
  assert.deepEqual(calls, ['prepare', 'Resumen revisado', 'Resumen revisado']);
  assert.equal(html(), '', 'el éxito cierra la revisión');
});

test('El resumen del modelo sustituye el borrador solo si no se editó; un error conserva el borrador con una nota', async () => {
  const { ContinuationForms, terminalReviewActions } = await loadContinuationUI();
  const source = { workspaceId: 'workspace', nodeId: 'origen', cwd: '/synthetic/worktree', branch: 'feature/contexto' };
  const run = async ({ edit, fail }) => {
    let current = null, release;
    const options = {
      ...source, identity: 'source-session', blocked: '', pending: { current: false }, closeCodex: () => {},
      setReview: value => { current = value; }, getReview: () => current,
      prepareTerminal: async () => ({ summary: 'Borrador por extractos', source }),
      summarizeTerminal: () => new Promise((resolve, reject) => { release = fail ? () => reject(new Error('Claude Code no está disponible')) : () => resolve({ summary: 'Resumen del modelo', model: 'haiku' }); }),
      continueTerminal: async () => {},
    };
    await terminalReviewActions({ ...options, current }).prepare();
    assert.equal(current.drafting, true);
    assert.match(renderToStaticMarkup(React.createElement(ContinuationForms, { terminal: { ...current, ...terminalReviewActions({ ...options, current }) } })), /Redactando el resumen con un modelo económico…[\s\S]*Borrador por extractos/);
    if (edit) terminalReviewActions({ ...options, current }).edit('Editado por la persona');
    release();
    await new Promise(resolve => setImmediate(resolve));
    return current;
  };
  const replaced = await run({});
  assert.equal(replaced.summary, 'Resumen del modelo');
  assert.equal(replaced.drafting, false);
  assert.equal(replaced.origin, 'Redactado por haiku; revísalo antes de confirmar');
  const edited = await run({ edit: true });
  assert.equal(edited.summary, 'Editado por la persona');
  assert.match(edited.note, /editaste/);
  const failed = await run({ fail: true });
  assert.equal(failed.summary, 'Borrador por extractos');
  assert.equal(failed.origin, 'Borrador por extractos');
  assert.equal(failed.drafting, false);
  assert.match(failed.note, /Claude Code no está disponible/);
  assert.equal(failed.error, undefined);
});

test('Si la confirmación falla mientras se redacta, el estado restaurado deja de redactar', async () => {
  const { terminalReviewActions } = await loadContinuationUI();
  const source = { workspaceId: 'workspace', nodeId: 'origen', cwd: '/synthetic/worktree', branch: 'feature/contexto' };
  const states = [];
  const current = { identity: 'source-session', source, summary: 'Resumen', drafting: true };
  await terminalReviewActions({
    ...source, identity: 'source-session', blocked: '', pending: { current: false }, closeCodex: () => {},
    setReview: value => states.push(value), current,
    continueTerminal: async () => { throw new Error('Terminal ocupada'); },
  }).confirm();
  const last = states.at(-1);
  assert.equal(last.drafting, false);
  assert.equal(last.error, 'Terminal ocupada');
});

test('La rama Codex todavía renderiza su razón y usa su confirmación propia', async () => {
  const { ContinuationForms } = await loadContinuationUI();
  let confirmed = false;
  const props = { terminal: null, capability: { kind: 'continuation', reason: 'Codex necesita una sesión nueva' }, codex: { summary: 'Resumen Codex', proceed: () => { confirmed = true; } } };
  const html = renderToStaticMarkup(React.createElement(ContinuationForms, props));
  assert.match(html, /Continuar Codex con resumen/);
  assert.match(html, /Codex necesita una sesión nueva/);
  assert.equal(confirmed, false);
  control(ContinuationForms(props), 'button', 'Crear sesión nueva y enviar resumen').onClick();
  assert.equal(confirmed, true);
});

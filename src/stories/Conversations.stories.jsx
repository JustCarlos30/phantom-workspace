import React from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import TerminalPanel from '../components/TerminalPanel';
import TerminalCard from '../components/TerminalCard';
import ChatCard, { Message, PermissionSwitch, ContextMeter, QueuedMessages, PhantomRunCard, QuotaNotes } from '../components/ChatCard';
import PhantomChat from '../components/PhantomChat';
import PhantomOrchestrator from '../components/PhantomOrchestrator';
import { demo, Panel } from './decorators';
import { QuestionCard } from '../components/chat/ChatTools';
import { TerminalActivityStatus } from '../components/ActivityNotch';
import { quotaNote } from '../hooks/session-state.mjs';
import { Bell, Maximize2, MoreHorizontal, SquareTerminal, X } from 'lucide-react';
import { terminalNode, chatNode, noop } from './fixtures';

export default { title: 'Conversaciones', parameters: { docs: { description: { component: 'Conversaciones y motor xterm reales. Salida, mensajes y permisos sintéticos; ninguna sesión de agente ni PTY se inicia.' } } } };
export const Terminal = { render: () => <Panel><TerminalPanel {...demo} node={terminalNode} active /></Panel> };
export const TarjetaTerminal = { render: () => <Panel><TerminalCard {...demo} node={terminalNode} onOpen={noop} /></Panel> };
export const Chat = {
  render: () => <Panel><ChatCard {...demo} node={chatNode} /></Panel>,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const input = await canvas.findByRole('textbox', { name: /^Mensaje para / });
    await userEvent.click(input);
    await userEvent.type(input, 'Mensaje sintético');
    await expect(input).toHaveFocus();
    await expect(input).toHaveValue('Mensaje sintético');
    await expect(canvas.getByRole('button', { name: 'Enviar mensaje' })).toBeEnabled();
  },
};
export const ChatVacio = { render: Chat.render, parameters: { host: { scenario: 'empty' } } };
export const ChatCargando = { render: Chat.render, parameters: { host: { scenario: 'loading' } } };
export const ChatError = { render: Chat.render, parameters: { host: { scenario: 'error' } } };
export const ChatTrabajando = { render: Chat.render, parameters: { host: { scenario: 'working' } } };
export const ChatAtencion = { render: Chat.render, parameters: { host: { scenario: 'attention' } } };
export const ChatDesconectado = { render: () => <Panel><ChatCard {...demo} node={chatNode} connected={false} /></Panel> };
export const Dock = { render: () => <Panel><PhantomChat {...demo} status={{ tone: 'idle', orchestrator: null }} /></Panel> };
export const Orquestador = { render: () => <Panel><PhantomOrchestrator {...demo} status={{ tone: 'working', orchestrator: { id: chatNode.id, title: 'Orquestador sintético', agent: 'working', step: 'Revisando el catálogo', chat: true } }} /></Panel> };
export const Controles = { render: () => { const [mode, setMode] = React.useState('ask'); return <div className="catalog-page"><PermissionSwitch provider="claude" mode={mode} onChange={setMode} /><ContextMeter meta={{ contextSource: 'claude:request-v1', contextTokens: 150000, contextWindow: 200000 }} onCompact={noop} onNew={noop} /><QueuedMessages queue={[{ id: 'queue-demo', text: 'Mensaje sintético en espera' }]} running connected unqueue={noop} resume={noop} notify={noop} /></div>; } };

function ComposerExample({ width, surface, saveError = false, saved = null }) {
  const [project, setProject] = React.useState({ ...demo.workspace, canonicalPath: '/synthetic/proyectos/proyecto-con-un-nombre-muy-largo-para-revisar-el-truncado', sessionDefaults: saved === null ? undefined : { permissionMode: saved } });
  const [config, setConfig] = React.useState({ provider: 'claude', permissionMode: 'ask', models: { claude: 'claude-modelo-sintetico-con-un-nombre-muy-largo' }, reasoning: { claude: 'high' } });
  const current = React.useRef(config); current.current = config;
  const api = React.useCallback(async (method, payload) => {
    if (method === 'workspace.update') {
      if (payload.id !== project.id || Object.keys(payload.patch).some(key => key !== 'sessionDefaults') || !Object.hasOwn(payload.patch, 'sessionDefaults')) throw new Error('Unsupported workspace patch');
      const defaults = payload.patch.sessionDefaults;
      if (defaults !== null && (!defaults || typeof defaults !== 'object' || Array.isArray(defaults) || Object.keys(defaults).length !== 1 || !Object.hasOwn(defaults, 'permissionMode') || !['ask', 'auto', 'full'].includes(defaults.permissionMode))) throw new Error('Invalid sessionDefaults');
      if (saveError) throw new Error('Fallo sintético de guardado; puedes reintentar.');
      setProject(value => ({ ...value, sessionDefaults: defaults ?? undefined }));
      return { ...demo.workspace, sessionDefaults: defaults ?? undefined };
    }
    if (method === 'chat.configure') {
      const next = { ...current.current, ...(payload.provider ? { provider: payload.provider } : {}), ...(payload.permissionMode ? { permissionMode: payload.permissionMode } : {}) };
      if ('model' in payload) next.models = { ...next.models, [next.provider]: payload.model };
      if ('reasoning' in payload) next.reasoning = { ...next.reasoning, [next.provider]: payload.reasoning };
      current.current = next; setConfig(next);
      window.__storybookHost.emit({ type: 'chat.update', reset: true, workspaceId: project.id, nodeId: payload.nodeId });
      return next;
    }
    if (method === 'repo.changes') return { files: [], base: 'main', truncated: false };
    const result = await demo.api(method, payload);
    return method === 'chat.get' ? { ...result, ...current.current, meta: { ...result.meta, contextSource: 'claude:request-v1', contextTokens: 150000, contextWindow: 200000 } } : result;
  }, [project.id, saveError]);
  const node = { ...chatNode, data: { chat: config, worktree: { path: `${project.canonicalPath}/worktree-con-nombre-largo`, branch: 'feature/compositor-estrecho' } } };
  return <div data-composer-example style={{ width, height: 720, position: 'relative', containerType: 'inline-size' }}>
    <style>{'[data-composer-example] > .phantom-chat { position: relative; inset: auto; width: 100%; height: 100%; }'}</style>
    {surface === 'dock' ? <PhantomChat {...demo} workspace={project} api={api} onTask={noop} /> : <ChatCard {...demo} workspace={project} api={api} node={node} focused={width > 640} />}
  </div>;
}

export const Compositor320 = { args: { width: 320, surface: 'card', saveError: false, saved: null }, argTypes: { width: { control: 'select', options: [320, 480, 640, 960] }, surface: { control: 'select', options: ['card', 'dock'] }, saved: { control: 'select', options: [null, 'ask', 'auto', 'full'] } }, render: args => <ComposerExample key={`${args.width}:${args.surface}:${args.saved}:${args.saveError}`} {...args} /> };
export const Compositor480 = { ...Compositor320, args: { ...Compositor320.args, width: 480 } };
export const Compositor640 = { ...Compositor320, args: { ...Compositor320.args, width: 640 } };
export const CompositorExpandido = { ...Compositor320, args: { ...Compositor320.args, width: 960 } };
export const Dock320 = { ...Compositor320, args: { ...Compositor320.args, surface: 'dock' } };
export const Dock480 = { ...Compositor480, args: { ...Compositor480.args, surface: 'dock' } };
export const Dock640 = { ...Compositor640, args: { ...Compositor640.args, surface: 'dock' } };
export const DockExpandido = { ...CompositorExpandido, args: { ...CompositorExpandido.args, surface: 'dock' } };
export const PermisosProyecto = { ...Compositor320, play: async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await userEvent.click(await canvas.findByText('worktree-con-nombre-largo'));
  await userEvent.click(await canvas.findByRole('checkbox', { name: 'Usar estos permisos en nuevas conversaciones de este proyecto' }));
} };
export const PermisosProyectoError = { ...PermisosProyecto, args: { ...Compositor320.args, saveError: true } };

const draftSummary = 'Objetivo: revisar la migración.';
const reviewedSummary = 'Objetivo: revisar la migración y conservar los cambios locales.';
const continuationTarget = { id: 'terminal-continuada', type: 'terminal', title: 'Continuación sintética' };
function ContinuationExample({ narrow = false, reload = false, dock = false }) {
  const [opened, setOpened] = React.useState('');
  const [calls, setCalls] = React.useState([]);
  const continuation = React.useRef(reload ? { status: 'done', nodeId: continuationTarget.id, sessionId: 'terminal-session', summary: reviewedSummary } : null);
  const failed = React.useRef(false);
  const workspace = React.useMemo(() => ({ ...demo.workspace, nodes: [...demo.workspace.nodes, continuationTarget] }), []);
  const nodeId = dock ? `phantom:${workspace.id}` : chatNode.id;
  const api = React.useCallback(async (method, payload) => {
    if (method === 'chat.get') {
      const chat = await demo.api(method, payload);
      return { ...chat, provider: 'claude', sessionId: 'practice-session', running: false, queue: [],
        meta: { contextSource: 'claude:request-v1', contextTokens: 140000, contextWindow: 200000, terminalContinuation: continuation.current },
        messages: [{ id: dock ? 'dock-context-original' : 'continuation-original', role: 'user', createdAt: '2026-11-26T10:00:00.000Z', parts: [{ type: 'text', text: 'Historial original de la migración.' }] }] };
    }
    if (method === 'chat.terminal.prepare' || method === 'chat.terminal.continue') {
      setCalls(values => [...values, method]);
      if (payload.workspaceId !== workspace.id || payload.nodeId !== nodeId || Object.keys(payload).length !== (method === 'chat.terminal.prepare' ? 2 : 3)) throw new Error('Solicitud sintética inesperada.');
      if (dock) throw new Error('No se admite continuar la conversación principal u orquestadora en una terminal de trabajo');
      if (method === 'chat.terminal.prepare') return { summary: draftSummary, source: { workspaceId: workspace.id, nodeId, cwd: '/synthetic/proyecto/worktree-con-cambios-locales', branch: 'feature/conservar-cambios' } };
      if (narrow && !failed.current) { failed.current = true; throw new Error('Fallo sintético al abrir la terminal.'); }
      if (payload.summary !== reviewedSummary) throw new Error('No se recibió el resumen revisado.');
      continuation.current = { status: 'done', nodeId: continuationTarget.id, sessionId: 'terminal-session', summary: payload.summary };
      return { workspaceId: workspace.id, nodeId: continuationTarget.id, sessionId: 'terminal-session', continuationId: 'continuation-demo' };
    }
    return demo.api(method, payload);
  }, [dock, narrow, nodeId, workspace.id]);
  const props = { ...demo, workspace, api, onOpenPanel: (type, data) => setOpened(`${type}:${data.focusNodeId}`) };
  return <div style={{ width: narrow ? 320 : 640, maxWidth: '100%' }}>
    <div data-composer-example style={{ width: '100%', height: 680, position: 'relative', containerType: 'inline-size' }}>
      <style>{'[data-composer-example] > .phantom-chat { position: relative; inset: auto; width: 100%; height: 100%; }'}</style>
      {dock ? <PhantomChat {...props} /> : <ChatCard {...props} node={chatNode} />}
    </div>
    <output aria-label="Solicitudes de continuidad">{calls.join(', ')}</output>
    <output aria-label="Destino abierto">{opened}</output>
  </div>;
}

async function reviewContinuation(canvasElement, narrow = false) {
  const canvas = within(canvasElement);
  const alert = await canvas.findByRole('status', { name: 'Aviso de contexto' });
  const requests = canvas.getByLabelText('Solicitudes de continuidad');
  await expect(requests).toBeEmptyDOMElement();
  const actionName = 'Continuar en una terminal nueva';
  // The notice is one line with «Ver opciones»; continuing in a terminal lives in the meter's panel it opens.
  // Under 520 px the meter steps out of the row, so the notice is the way in at every width.
  if (narrow) await expect(canvas.queryByRole('button', { name: /^Contexto:/ })).not.toBeInTheDocument();
  else await expect(canvas.getByRole('button', { name: /^Contexto:/ })).toBeVisible();
  await expect(within(alert).queryByRole('button', { name: actionName })).not.toBeInTheDocument();
  await userEvent.click(within(alert).getByRole('button', { name: 'Ver opciones' }));
  await userEvent.click(within(await canvas.findByRole('dialog', { name: 'Ventana de contexto' })).getByRole('button', { name: actionName }));
  const form = within(await canvas.findByRole('region', { name: 'Revisar continuidad en terminal' }));
  const summary = await form.findByRole('textbox', { name: 'Resumen para la terminal nueva' });
  await expect(summary).toHaveValue(draftSummary);
  await expect(summary).toHaveFocus();
  await expect(requests).toHaveTextContent(/^chat\.terminal\.prepare$/);
  await userEvent.clear(summary);
  const confirm = form.getByRole('button', { name: 'Confirmar y abrir terminal' });
  await expect(confirm).toBeDisabled();
  await userEvent.type(summary, reviewedSummary);
  await expect(requests).toHaveTextContent(/^chat\.terminal\.prepare$/);
  if (narrow) {
    const box = canvasElement.querySelector('[data-composer-example]').getBoundingClientRect();
    const button = confirm.getBoundingClientRect();
    await expect(button.width > 0 && button.left >= box.left && button.right <= box.right).toBe(true);
  }
  await userEvent.click(confirm);
  if (narrow) {
    await expect(await form.findByRole('alert')).toHaveTextContent('Fallo sintético');
    await expect(summary).toHaveValue(reviewedSummary);
    await expect(confirm).toBeEnabled();
    await userEvent.click(confirm);
  }
  await expect(await canvas.findByText(/Continuación abierta en/)).toHaveTextContent(continuationTarget.title);
  await expect(requests.textContent.split(', ')).toEqual(['chat.terminal.prepare', ...Array(narrow ? 2 : 1).fill('chat.terminal.continue')]);
  await expect(canvas.getByText('Historial original de la migración.')).toBeVisible();
  await expect(canvas.getByRole('textbox', { name: /^Mensaje para / })).toBeDisabled();
  await userEvent.click(canvas.getByRole('button', { name: 'Ir a la terminal' }));
  await expect(canvas.getByLabelText('Destino abierto')).toHaveTextContent(`terminal:${continuationTarget.id}`);
}

export const ContinuarEnTerminal = { render: () => <ContinuationExample />, play: ({ canvasElement }) => reviewContinuation(canvasElement) };
export const ContinuarEnTerminalError320 = { render: () => <ContinuationExample narrow />, play: ({ canvasElement }) => reviewContinuation(canvasElement, true) };
export const DockContextoAlto = { render: () => <ContinuationExample dock narrow />, play: async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const alert = within(await canvas.findByRole('status', { name: 'Aviso de contexto' }));
  await userEvent.click(alert.getByRole('button', { name: 'Ver opciones' }));
  const options = within(await canvas.findByRole('dialog', { name: 'Ventana de contexto' }));
  await expect(options.getByRole('button', { name: 'Compactar…' })).toBeVisible();
  await expect(canvas.queryByRole('button', { name: 'Continuar en una terminal nueva' })).not.toBeInTheDocument();
  await expect(canvas.getByLabelText('Solicitudes de continuidad')).toBeEmptyDOMElement();
} };
export const ContinuacionAlReabrir = { render: () => <ContinuationExample reload />, play: async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(await canvas.findByText(/Continuación abierta en/)).toHaveTextContent(continuationTarget.title);
  await expect(canvas.getByRole('textbox', { name: /^Mensaje para / })).toBeDisabled();
  await expect(canvas.getByText('Historial original de la migración.')).toBeVisible();
  await expect(canvas.getByLabelText('Solicitudes de continuidad')).toBeEmptyDOMElement();
} };

// Encargo Phantom: formas de datos compatibles con summarizePhantomRun / delegateView. Todo sintético y estable.
const RUN_ID = 'task_00000000-0000-4000-8000-000000000001';
const GOAL = '## Título\nRediseñar la tarjeta de encargos Phantom para que el objetivo se lea completo en el chat sin truncarse a una sola línea.\n\n## Propósito\nSintético.';
const CHECKS = [{ name: 'Estados y delegación', argv: ['node', '--test'] }, { name: 'Build app', argv: ['npm', 'run', 'build'] }];
const RUN_FIXTURES = {
  completed: { status: 'completed', run: { requestedModel: 'claude-code/sonnet', startedAt: '2026-11-26T10:00:00.000Z', endedAt: '2026-11-26T10:12:30.000Z', turns: 12, tools: 40, evidence: { verification: [{ available: true, checks: CHECKS.map(check => ({ ...check, passed: true, executed: true })) }] } }, controllers: [{ taskId: RUN_ID, status: 'completed', output: 'salida técnica del controlador' }], activity: { available: true, items: [], total: 0, runs: [] } },
  running: { status: 'running', run: { requestedModel: 'claude-code/sonnet', startedAt: '2026-11-26T10:00:00.000Z', turns: 3, tools: 8 }, controllers: [{ taskId: RUN_ID, status: 'running', startedAt: '2026-11-26T10:00:00.000Z', output: 'editando archivos' }], activity: { available: true, total: 1, items: [{ id: 's1', tool: 'edit', target: 'src/components/chat/ChatTools.jsx', status: 'running' }], runs: [] } },
  blocked: { status: 'blocked', reason: 'Falta una decisión material sobre el alcance.', run: { requestedModel: 'claude-code/sonnet', startedAt: '2026-11-26T10:00:00.000Z', endedAt: '2026-11-26T10:03:00.000Z' }, controllers: [{ taskId: RUN_ID, status: 'completed' }], activity: { available: true, items: [], total: 0, runs: [] } },
};
function runApi(kind, opened) {
  const fixture = RUN_FIXTURES[kind];
  return async method => {
    if (method === 'phantom.detail') return { available: true, task: { id: RUN_ID, status: fixture.status, goal: GOAL, reason: fixture.reason, contract: { goal: GOAL, checks: CHECKS }, run: fixture.run } };
    if (method === 'phantom.controllers') return { available: true, items: fixture.controllers };
    if (method === 'phantom.events') return fixture.activity;
    return { available: false };
  };
}
function RunExample({ kind, width, integration }) {
  const [opened, setOpened] = React.useState('');
  const api = React.useMemo(() => runApi(kind), [kind]);
  const onOpenPanel = React.useCallback((panel, target) => setOpened(`Abre ${panel}${target.resolve ? ' (resolver bloqueo)' : ''}: ${target.cardId}`), []);
  return <div style={{ width, maxWidth: '100%' }}>
    <PhantomRunCard id={RUN_ID} api={api} workspaceId="ws-sintetico" onOpenPanel={onOpenPanel} integration={integration} />
    <p role="status" aria-label="Destino abierto" style={{ font: '12px/16px var(--mono)', color: 'var(--muted)' }}>{opened}</p>
  </div>;
}
// The assignment row itself opens its detail: find it by its verb.
const toggleDetails = async (canvasElement, verb = 'Completó encargo') => {
  const canvas = within(canvasElement);
  const summary = (await canvas.findByText(verb)).closest('summary');
  const details = summary.closest('details');
  await expect(details).not.toHaveAttribute('open');
  await userEvent.click(summary);
  await expect(details).toHaveAttribute('open');
  await userEvent.click(summary);
  await expect(details).not.toHaveAttribute('open');
};
export const EncargoPhantomCompletada = { render: () => <RunExample kind="completed" width={720} />, play: async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const checks = await canvas.findByText('2 de 2 checks pasados');
  await waitFor(() => expect(checks).toBeVisible());
  await toggleDetails(canvasElement);
  await userEvent.click(canvas.getByRole('button', { name: 'Ver resultado' }));
  await expect(canvas.getByRole('status', { name: 'Destino abierto' })).toHaveTextContent(`phantom-cards: ${RUN_ID}`);
} };
export const EncargoPhantomEnEjecucion = { render: () => <RunExample kind="running" width={720} />, play: async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const activity = await canvas.findByRole('status', { name: 'Actividad actual' });
  await waitFor(() => expect(activity).toBeVisible());
  await waitFor(() => expect(canvas.getByText('0 de 2 checks')).toBeVisible());
  await toggleDetails(canvasElement, 'Ejecutando encargo');
} };
export const EncargoPhantomBloqueada = { render: () => <RunExample kind="blocked" width={720} />, play: async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await userEvent.click(await canvas.findByRole('button', { name: 'Resolver bloqueo' }));
  await expect(canvas.getByRole('status', { name: 'Destino abierto' })).toHaveTextContent('resolver bloqueo');
} };
export const EncargoPhantomEstrecha = { render: () => <RunExample kind="completed" width={360} />, play: async ({ canvasElement }) => {
  await toggleDetails(canvasElement);
} };

// Pie de terminal: la píldora de cambios y «Abrir» deben caber en la card a 620, 440 y 340 px. Archivos sintéticos.
const changedFiles = count => Array.from({ length: count }, (_, i) => ({ path: `src/componentes/seccion-${i % 4}/archivo-con-nombre-largo-${i + 1}.jsx`, status: ['M', 'A', 'D', 'M'][i % 4], added: 12 + i, removed: 3 + i % 5, uncommitted: true }));
const footerApi = count => (method, params) => method === 'repo.changes' ? Promise.resolve({ files: changedFiles(count), base: 'main', truncated: false }) : demo.api(method, params);
function FooterExample({ count, width }) {
  const api = React.useMemo(() => footerApi(count), [count]);
  const node = React.useMemo(() => ({ ...terminalNode, id: `terminal-pie-${count}-${width}`, data: { ...terminalNode.data, worktree: { path: `/synthetic/worktree-${count}-${width}`, branch: 'phantom/pie-demo' } } }), [count, width]);
  return <div className="node-body" data-width={width} data-count={count} style={{ width, height: 230, marginBottom: 16, flex: 'none', overflow: 'hidden' }}>
    <TerminalCard {...demo} api={api} node={node} onOpen={noop} />
  </div>;
}
export const PieTerminalCambios = { render: () => <div style={{ display: 'grid', gap: 16, justifyItems: 'start' }}>
  {[620, 440, 340].flatMap(width => [3, 20].map(count => <FooterExample key={`${width}-${count}`} count={count} width={width} />))}
</div>, play: async ({ canvasElement }) => {
  for (const box of canvasElement.querySelectorAll('[data-width]')) {
    const inside = (el, card) => { const a = el.getBoundingClientRect(), b = card.getBoundingClientRect(); return a.width > 0 && a.left >= b.left - 0.5 && a.right <= b.right + 0.5; };
    await waitFor(() => expect(box.querySelector('.tf-badge')).not.toBeNull());
    const card = box.querySelector('.pt-card'), open = box.querySelector('.pt-card-action.is-primary'), badge = box.querySelector('.tf-badge');
    await expect(inside(open, card)).toBe(true);
    await expect(inside(badge, card)).toBe(true);
    await expect(badge.getBoundingClientRect().right <= open.getBoundingClientRect().left + 0.5).toBe(true);
  }
} };

// Pasos del ejecutor: partes de herramienta sintéticas con la receta de actividad (chip, marca-nodo, resumen plegado, comando de Phantom).
const PHANTOM_ID = 'task_00000000-0000-4000-8000-000000000002';
const step = (id, name, status, extra = {}) => ({ type: 'tool', id, name, status, ...extra });
const STEPS_MESSAGE = { id: 'pasos-1', role: 'assistant', status: 'streaming', createdAt: '2026-11-26T10:00:00.000Z', parts: [
  step('p1', 'Bash', 'done', { detail: `phantom show ${PHANTOM_ID}`, input: { command: `phantom show ${PHANTOM_ID}` }, output: 'estado: running' }),
  step('p2', 'Read', 'done', { detail: 'src/components/chat/ChatTools.jsx', output: 'contenido sintético' }),
  step('p3', 'Edit', 'done', { detail: 'src/chat.css', diff: { added: 14, removed: 3 }, output: '+ .pc-tool-mark { }' }),
  step('p4', 'Bash', 'error', { detail: 'node --test test/inexistente.test.mjs', input: { command: 'node --test test/inexistente.test.mjs' }, output: 'Error: no se encontró el archivo' }),
  step('p5', 'Bash', 'done', { detail: 'phantom create "Tarea sintética"', input: { command: 'phantom create "Tarea sintética"' }, output: 'creada' }),
  step('p6', 'Grep', 'running', { detail: 'pc-tool-mark' }),
] };
const FEW_STEPS_MESSAGE = { id: 'pasos-2', role: 'assistant', status: 'done', createdAt: '2026-11-26T10:05:00.000Z', parts: [
  step('q1', 'Read', 'done', { detail: 'DESIGN.md', output: 'contenido sintético' }),
  step('q2', 'Edit', 'done', { detail: 'src/terminal.css', diff: { added: 4, removed: 1 }, output: '+ .pt-card-footer { }' }),
  step('q3', 'Grep', 'done', { detail: 'pt-card-footer' }),
] };
export const PasosEjecutor = { render: () => <Panel><div className="pc" style={{ width: 560, maxWidth: '100%' }}>
  <Message message={STEPS_MESSAGE} label="Claude" provider="claude" model="claude-code/sonnet" api={runApi('running')} workspaceId="ws-sintetico" onOpenPanel={noop} />
  <Message message={FEW_STEPS_MESSAGE} label="Claude" provider="claude" model="claude-code/sonnet" api={runApi('running')} workspaceId="ws-sintetico" onOpenPanel={noop} />
</div></Panel>, play: async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const query = await canvas.findByText('Consulta a Phantom');
  await waitFor(() => expect(query).toBeVisible());
  await waitFor(() => expect(canvas.getByText('Creación en Phantom')).toBeVisible());
  await expect(canvas.getAllByLabelText('Herramientas usadas').length).toBeGreaterThanOrEqual(2);
} };

// Bloques del hilo (fases 2 a 4) con partes sintéticas; sin sesión de agente ni PTY.
const turn = (id, parts, extra = {}) => ({ id, role: 'assistant', status: 'done', createdAt: '2026-11-26T10:00:00.000Z', parts, ...extra });
const Thread = ({ children }) => <Panel><div className="pc" style={{ width: 560, maxWidth: '100%' }}>{children}</div></Panel>;
const say = message => <Message message={message} label="Claude" provider="claude" model="claude-code/sonnet" workspaceId="ws-sintetico" onOpenPanel={noop} />;

export const HiloRazonamiento = { render: () => <Thread>{say(turn('razon-1', [
  { type: 'thinking', text: 'Reviso primero cómo monta Message el razonamiento y después el texto final.' },
  { type: 'text', text: 'El razonamiento queda plegado sobre la respuesta.' },
]))}</Thread>, play: async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const reasoning = await canvas.findByText('Razonamiento');
  await waitFor(() => expect(reasoning).toBeVisible());
  await waitFor(() => expect(canvas.getByText('El razonamiento queda plegado sobre la respuesta.')).toBeVisible());
} };

const agentPart = (id, status, detail, agent, extra = {}) => ({ type: 'tool', id, name: 'Task', status, detail, agent: { type: 'Explore', model: 'claude-code/sonnet', startedAt: '2026-11-26T10:00:00.000Z', ...agent }, ...extra });
export const HiloSubagentes = { render: () => <Thread>{say(turn('sub-1', [
  agentPart('toolu_sub_1', 'running', 'Revisar estilos del hilo', { total: 3, steps: [{ id: 'a', name: 'Read', detail: 'src/chat.css', status: 'done' }, { id: 'b', name: 'Edit', detail: 'src/chat.css', status: 'running' }] }),
  agentPart('toolu_sub_2', 'done', 'Buscar usos de stepVerb', { total: 1, endedAt: '2026-11-26T10:01:10.000Z', steps: [{ id: 'c', name: 'Grep', detail: 'stepVerb', status: 'done' }] }, { output: 'Tres usos encontrados.' }),
  agentPart('toolu_sub_3', 'error', 'Ejecutar pruebas del modelo', { total: 1, endedAt: '2026-11-26T10:00:40.000Z', steps: [{ id: 'd', name: 'Bash', detail: 'node --test', status: 'error' }] }, { output: 'Error: prueba sintética fallida' }),
]))}</Thread>, play: async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const title = await canvas.findByText('Revisar estilos del hilo');
  await waitFor(() => expect(title).toBeVisible());
  await expect(canvas.getByRole('status', { name: 'Actividad actual' })).toHaveTextContent('Editando');
  await waitFor(() => expect(canvas.getByText('Ejecutar pruebas del modelo')).toBeVisible());
} };

const QUESTION = { type: 'question', id: 'pregunta-1', status: 'pending', questions: [{ header: 'Alcance', question: '¿Aplico el cambio también al dock?', multiSelect: false, options: [{ label: 'Sí, a ambos', description: 'Chat lateral y dock.' }, { label: 'Solo al chat', description: 'El dock queda igual.' }] }] };
export const HiloPreguntaPendiente = { render: () => <Panel><div className="pc" style={{ width: 560, maxWidth: '100%' }}>
  <Message message={turn('preg-1', [{ type: 'text', text: 'Antes de seguir necesito una decisión.' }, QUESTION], { status: 'streaming' })} label="Claude" provider="claude" docked workspaceId="ws-sintetico" onOpenPanel={noop} />
  <div className="pc-dock"><QuestionCard part={QUESTION} onReply={noop} /></div>
</div></Panel>, play: async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const question = await canvas.findByText('¿Aplico el cambio también al dock?');
  await waitFor(() => expect(question).toBeVisible());
  await waitFor(() => expect(canvas.getByText('Solo al chat')).toBeVisible());
} };

const QUOTA_NOTES = [
  { ...quotaNote({ state: 'rerouted', from: { model: 'claude-opus-5-5' }, to: { model: 'claude-sonnet-5-5' } }), at: Date.parse('2026-11-26T10:02:00.000Z') },
  { ...quotaNote({ state: 'waiting', notBefore: 'a las 11:00' }), at: Date.parse('2026-11-26T10:03:00.000Z') },
  { ...quotaNote({ state: 'resumed', to: { model: 'claude-sonnet-5-5' } }), at: Date.parse('2026-11-26T11:00:00.000Z') },
];
export const HiloNotasDeSistema = { render: () => <Thread>
  {say(turn('nota-1', [{ type: 'text', text: 'Empiezo por el modelo.' }], { error: 'El proveedor cerró la conexión (sintético).' }))}
  {say(turn('nota-2', [{ type: 'text', text: 'Iba a editar el estilo.' }], { status: 'stopped' }))}
  <QuotaNotes notes={QUOTA_NOTES} />
</Thread>, play: async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const failed = await canvas.findByText('El turno falló');
  await waitFor(() => expect(failed).toBeVisible());
  await waitFor(() => expect(canvas.getByText('Respuesta detenida')).toBeVisible());
  for (const title of ['Cambió de motor', 'Espera cuota', 'Reanudó']) await waitFor(() => expect(canvas.getByText(title)).toBeVisible());
} };

export const EncargoPhantomCierre = { render: () => <div style={{ display: 'grid', gap: 24 }}>
  <RunExample kind="completed" width={720} />
  <RunExample kind="completed" width={720} integration={{ status: 'merged' }} />
</div>, play: async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const unsent = await canvas.findByText('Integración sin enviar');
  await waitFor(() => expect(unsent).toBeVisible());
  const merged = await canvas.findByText('Integrada en main');
  await waitFor(() => expect(merged).toBeVisible());
} };

// Header de terminal: misma estructura que CanvasNode para que apliquen las reglas de .canvas-node[data-type=terminal] > .node-header.
const HEADER_SUMMARIES = [
  { tone: 'working', label: 'Trabajando', now: 'Editando', nowDetail: 'src/canvas-ui.css y src/stories/Conversations.stories.jsx con una acción muy larga', age: '2 min' },
  { tone: 'attention', label: 'Te necesita' },
  { tone: 'error', label: 'Falló' },
  { tone: 'success', label: 'Terminó' },
  { tone: 'idle', label: 'En reposo' },
];
const HeaderExample = ({ summary, width }) => <article className="canvas-node" data-type="terminal" data-panel-state={summary.tone} style={{ position: 'relative', left: 0, top: 0, width, height: 48 }}>
  <header className="node-header">
    <span className="node-glyph" data-type="terminal" aria-hidden="true"><SquareTerminal size={14} /></span>
    <div className="node-title"><button type="button" className="title-button">Éxito · rediseño del header</button></div>
    <TerminalActivityStatus panelState={summary.tone} summary={summary} />
    <button type="button" className="icon-button" aria-label="Vigilar sesión"><Bell size={14} aria-hidden="true" /></button>
    <button type="button" className="icon-button" aria-label="Enfocar panel"><Maximize2 size={14} /></button>
    <button type="button" className="icon-button" aria-label="Opciones del panel"><MoreHorizontal size={16} /></button>
    <button type="button" className="icon-button" aria-label="Cerrar terminal"><X size={14} /></button>
  </header>
</article>;
export const HeaderTerminalEstados = { render: () => <div style={{ display: 'grid', gap: 16, justifyItems: 'start' }}>
  {[720, 480, 400].flatMap(width => HEADER_SUMMARIES.map(summary => <HeaderExample key={`${width}-${summary.tone}`} summary={summary} width={width} />))}
</div>, play: async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  for (const label of ['Trabajando', 'Te necesita', 'Falló', 'Terminó', 'En reposo']) await expect(canvas.getAllByText(label).length).toBe(3);
  await expect(canvas.getAllByText('Editando')[0]).toBeVisible();
} };

export const PermisosProyectoGuardados ={ ...Compositor320, args: { ...Compositor320.args, saved: 'auto' }, play: async ({ canvasElement }) => {
  await userEvent.click(await within(canvasElement).findByText('worktree-con-nombre-largo'));
} };

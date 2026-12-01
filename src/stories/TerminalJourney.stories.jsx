import React from 'react';
import TerminalJourney, { SessionBand, TerminalDelegates } from '../components/TerminalJourney';
import { terminalJourney } from '../hooks/terminal-journey.mjs';

// SYNTHETIC: todos los datos son inventados para el catálogo; en producción llegan de node.data, los mensajes y los controllers.
export default { title: 'Actividad/Recorrido', id: 'actividad', tags: ['!autodocs'], parameters: { docs: { description: { component: 'Franja de plan de la sesión (32 px, una marca por fase) y bandas de aviso, con datos sintéticos (SYNTHETIC). Solo presentación: sin sockets.' } } } };

const NOW = Date.parse('2026-11-26T12:00:00Z');
const at = seconds => new Date(NOW - seconds * 1000).toISOString();
const run = (phase, extra = {}) => ({ taskId: 'synthetic-0002', phase, activity: 'edit · src/synthetic.css', startedAt: at(300), lastEventAt: at(12), elapsedMs: 300_000, idleMs: 12_000, round: 0, children: { done: 0, total: 0, items: [] }, stalled: false, looping: false, log: [], blocker: null, observedAt: at(12), ...extra });
const node = (agent = {}, extra = {}) => ({ id: 'synthetic-terminal', data: { agent, ...extra } });
const plan = { title: 'SYNTHETIC · Plan', phases: [{ key: 'discovery', title: 'Descubrimiento', status: 'done', taskId: 'synthetic-0001' }, { key: 'develop', title: 'Desarrollo', status: 'running', taskId: 'synthetic-0002' }, { key: 'judge', title: 'Juez', status: 'pending' }] };
const turn = (parts, status = 'streaming') => ({ role: 'assistant', status, createdAt: at(8), parts });
const journey = props => terminalJourney({ now: NOW, ...props });

function Frame({ view, width = 440 }) {
  return <div className="catalog-page" style={{ width, maxWidth: '100%', display: 'flex', flexDirection: 'column', gap: 16 }}>
    <TerminalJourney view={view} hideStatus />
    <TerminalDelegates view={view} />
  </div>;
}

const working = journey({
  node: node({ status: 'working', run: run('agent') }, { plan }),
  messages: [turn([
    { type: 'tool', id: 'tool-1', name: 'Bash', detail: 'node "$PHANTOM_AGENT_CLI" show task_synthetic', status: 'running' },
    { type: 'tool', id: 'sub-1', name: 'Agent', detail: 'Revisar estilos sintéticos', status: 'running', agent: { type: 'Explore', steps: [{ id: 1, name: 'Read', detail: 'src/synthetic.css', status: 'running' }] } },
  ])],
  controllers: [{ id: 'ctl-1', taskId: 'synthetic-0009', status: 'running', origin: { nodeId: 'synthetic-terminal' }, title: 'Encargo sintético' }],
  running: true,
});

export const Trabajando = { render: () => <Frame view={working} /> };
export const DecisionPendienteEnReposo = { render: () => <Frame view={journey({ node: node({ status: 'idle' }, { plan }), messages: [turn([{ type: 'question', id: 'q-1', status: 'pending', questions: [{ question: '¿Mantengo la duración adaptativa?' }] }], 'done')] })} /> };
export const EsperaAutonoma = { render: () => <Frame view={journey({ node: node({ status: 'working', run: run('blocked', { activity: '', blocker: { category: 'rate_limit', autonomy: 'auto', summary: 'El proveedor limitó el uso.', remedy: 'Reintenta cuando se libere el límite.', commands: [], retryAt: at(-600) } }) }) })} /> };
export const Juez = { render: () => <Frame view={journey({ node: node({ status: 'working', run: run('judge', { round: 1, activity: 'check · tests' }) }) })} /> };
export const Reparacion = { render: () => <Frame view={journey({ node: node({ status: 'working', run: run('repair', { round: 1, activity: 'edit · test/synthetic.test.mjs' }) }) })} /> };
export const BloqueadoTrasReparar = { render: () => <Frame view={journey({ node: node({ status: 'blocked', run: run('blocked', { round: 2, activity: '', blocker: { category: 'budget', autonomy: 'human', summary: 'Se agotó el presupuesto sintético tras dos rondas.', remedy: 'Amplía el presupuesto del encargo sintético y reintenta.', commands: ['node scripts/synthetic.mjs retry synthetic-0002'], retryAt: '' } }) }) })} /> };
export const Cancelado = { render: () => <Frame view={journey({ node: node({ status: 'idle', run: run('cancelled', { elapsedMs: 120_000 }) }) })} /> };
export const CompletadoSinIntegracion = { render: () => <Frame view={journey({ node: node({ status: 'review', run: run('completed', { elapsedMs: 420_000 }) }) })} /> };
const twelve = { phases: ['Explorar', 'Inventario', 'Tokens', 'Cabecera', 'Plan', 'Hilo', 'Compositor', 'Zoom', 'Estados', 'Pruebas', 'Capturas', 'Integrar'].map((title, index) => ({ key: `p${index}`, title, status: index < 6 ? 'done' : index === 6 ? 'running' : 'pending' })) };
export const DoceFases = { render: () => <Frame view={journey({ node: node({ status: 'working' }, { plan: twelve }) })} width={400} /> };
export const Cola = { render: () => <Frame view={journey({ node: node({ status: 'working' }, { role: 'orchestrator', plan: { phases: [{ key: 'a', title: 'feat/sesion', status: 'done' }, { key: 'b', title: 'fix/terminal-resize', status: 'running', note: 'Corriendo los checks de integración' }, { key: 'c', title: 'fix/scroll', status: 'blocked', note: 'Conflicto en src/terminal.css' }, { key: 'd', title: 'docs/v3', status: 'pending' }] } }) })} /> };
export const Bandas = { render: () => <div className="catalog-page" style={{ width: 420, maxWidth: '100%', display: 'flex', flexDirection: 'column', gap: 16 }}>
  <SessionBand tone="offline" lead="Sin conexión con el host." text="Lo visible se conserva hasta recuperar la conexión." />
  <SessionBand tone="error" lead="No se pudieron instalar las dependencias." text="La terminal y el agente ya están disponibles."><button type="button" className="tj-band-action" aria-label="Reintentar instalación">Reintentar</button></SessionBand>
  <SessionBand tone="info" lead="Espera cuota." text="Se reanuda sola a las 14:30." />
  <SessionBand tone="info" lead="Continuación abierta" text="en «Continuación: Explorar grafo de ramas». Este historial queda en solo lectura."><button type="button" className="tj-band-action">Ir a la terminal</button></SessionBand>
</div> };
export const AnchoEstrecho ={ render: () => <div className="catalog-row" style={{ alignItems: 'flex-start' }}>{[260, 320].map(width => <div key={width} style={{ width }}><Frame view={working} width={width} /></div>)}</div> };

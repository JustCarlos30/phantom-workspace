import React from 'react';
import OrchestratorHub, { OrchestratorFoot, OrchestratorHubButton, OrchestratorRailEntry } from '../components/OrchestratorHub';
import { demo } from './decorators';
import { orchestratorHubWorkspaces } from './host-mock';
import { noop } from './fixtures';

// Same family as the dock orchestrator; autodocs stays in Conversations.stories.jsx.
export default { title: 'Conversaciones', tags: ['!autodocs'], parameters: { host: { scenario: 'orchestrator-hub' }, docs: { description: { component: 'Sección global «Bandeja» con tres repos SYNTHETIC (host-mock, escenario orchestrator-hub): lo que te necesita, lo que se repara solo (desplegable por repo) y la conversación principal del repo (chat.send a phantom:<id>).' } } } };

const Frame = ({ width = 720, children }) => <div style={{ width, maxWidth: '100%', height: 720, containerType: 'inline-size' }}>{children}</div>;
const hub = props => <OrchestratorHub workspaces={orchestratorHubWorkspaces} selectedWorkspaceId="hub-alfa" api={demo.api} connected notify={noop} onOpenPanel={noop} onSelectWorkspace={noop} onClose={noop} {...props} />;

export const OrquestadorGlobal = { render: () => <Frame>{hub()}</Frame> };
export const OrquestadorGlobalConversacion = { render: () => <Frame>{hub()}</Frame> };
export const OrquestadorGlobal320= { render: () => <Frame width={320}>{hub()}</Frame> };
// Alfa carries four supervisor alerts (3 shown + «Ver 1 más»), Beta a summary older than 24 h, and Delta/Épsilon fold into «2 repos en orden».
export const OrquestadorGlobalAvisosYReposEnOrden = { render: () => <Frame width={900}>{hub()}</Frame> };
export const OrquestadorGlobalVacio = { render: () => <Frame>{hub({ workspaces: [] })}</Frame> };
export const OrquestadorGlobalCargando = { render: () => <Frame>{hub()}</Frame>, parameters: { host: { scenario: 'loading' } } };
export const OrquestadorGlobalError = { render: () => <Frame>{hub()}</Frame>, parameters: { host: { scenario: 'error' } } };
export const OrquestadorGlobalSinConexion = { render: () => <Frame>{hub({ connected: false })}</Frame> };
// Autopilot: Alfa's card ran out of automatic attempts (still needs you), a Beta card is unblocking itself (intento 1 de 2),
// two finished pieces of work under «Terminado» with «Quitar», and «Destrabar sola» next to the global agent switch.
export const BandejaPilotoAutomatico = { render: () => <Frame width={900}>{hub()}</Frame>, parameters: { host: { scenario: 'orchestrator-hub-autopilot' } } };
// The strip at the foot of the canvas: with work pending, unblocking and a last finished item; and with nothing pending.
const FootSlot = ({ children }) => <div style={{ position: 'relative', width: 360, height: 48 }}>{children}</div>;
export const BandejaFranjaInferior = { render: () => <div style={{ display: 'grid', gap: 12 }}>
  <FootSlot><OrchestratorFoot pending={3} repairing={1} lastDone={{ title: 'feat/hero incorporada a main' }} onClick={noop} /></FootSlot>
  <FootSlot><OrchestratorFoot pending={0} repairing={0} lastDone={null} onClick={noop} /></FootSlot>
</div> };
export const OrquestadorGlobalAccesos ={ render: () => <div style={{ display: 'grid', gap: 12, width: 272 }}>
  <OrchestratorHubButton pending={2} active={false} onClick={noop} />
  <OrchestratorRailEntry pending={2} active onClick={noop} />
</div> };

import React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import OrchestratorHub, { OrchestratorHubButton, OrchestratorRailEntry } from '../../src/components/OrchestratorHub.jsx';
import { createHost, orchestratorHubWorkspaces } from '../../src/stories/host-mock.js';
import '../../src/styles.css';
import '../../src/studio.css';
import '../../src/canvas-ui.css';
import '../../src/chat.css';
import '../../src/phantom-chat.css';

// The productive OrchestratorHub with its real CSS. The host is the catalog's
// synthetic one (scenario 'orchestrator-hub'): three invented repos; chat.send
// to phantom:<workspaceId> is recorded and answered, orchestrator.send is never expected. `malformed` makes
// every read answer with unusable shapes; `scenario: 'error'` makes them fail.
const garbage = { 'terminal.list': () => 'x', 'phantom.list': () => ({ items: [null, 7, { id: 5 }] }), 'merge.status': () => [1], 'supervisor.read': () => 'roto' };
let root, host;
const quietData = { 'terminal.list': () => [], 'phantom.list': () => ({ available: true, items: [] }), 'merge.status': () => ({ available: true, queue: [], active: [], history: [] }), 'supervisor.read': () => ({}) };
window.mountHub = ({ width = 900, selected = 'hub-alfa', connected = true, scenario = 'orchestrator-hub', malformed = false, quiet = false } = {}) => {
  root?.unmount(); host?.dispose();
  host = createHost({ scenario, overrides: malformed ? garbage : quiet ? quietData : scenario === 'error' ? { 'supervisor.read': () => ({}) } : {} });
  window.phantom = host; // the chat thread follows host events through the app's event hub
  window.hub = { calls: host.calls, unknown: host.unknown, opened: [], selections: [], closed: 0 };
  function Fixture() {
    const [workspaceId, setWorkspaceId] = React.useState(selected);
    const [online, setOnline] = React.useState(connected);
    window.hub.select = setWorkspaceId;
    window.hub.connect = setOnline;
    return <div className="oh-surface"><OrchestratorHub workspaces={orchestratorHubWorkspaces} selectedWorkspaceId={workspaceId} api={host.invoke} connected={online}
      notify={() => {}}
      onOpenPanel={(type, data, title, workspace) => window.hub.opened.push({ type, data, title, workspaceId: workspace })}
      onSelectWorkspace={(id, focus) => window.hub.selections.push({ workspaceId: id, focus: focus || null })}
      onClose={() => { window.hub.closed++; }} /></div>;
  }
  const container = document.getElementById('fixture');
  container.style.width = `${width}px`;
  root = createRoot(container);
  root.render(<Fixture />);
};
window.disposeHub = () => { root?.unmount(); root = null; host?.dispose(); host = null; };
// The launchers: the button and the rail entry with 2 asks (and a stale `broken` prop), then the button with none.
window.mountAccess = () => {
  const node = document.createElement('div'); document.body.append(node);
  flushSync(() => createRoot(node).render(<>
    <OrchestratorHubButton pending={2} broken={5} onClick={() => {}} />
    <OrchestratorRailEntry pending={2} broken={5} onClick={() => {}} />
    <OrchestratorHubButton pending={0} onClick={() => {}} />
  </>));
  return [...node.querySelectorAll('button')].map(button => button.getAttribute('aria-label'));
};

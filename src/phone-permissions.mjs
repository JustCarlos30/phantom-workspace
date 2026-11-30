// Cada capability de este catálogo debe existir en el gateway (phantom-mobile/host/operations.mjs) con el
// mismo ámbito: el gateway rechaza la aprobación entera si recibe una que no conoce. Las lecturas
// (límites, tareas, ramas…) ya van incluidas en «leer»; aquí sólo hay acciones.
const TERMINAL_ACTIONS = [
  ['terminal.write', 'escribir en la terminal'],
  ['terminal.stop', 'detener la terminal'],
];
const TERMINAL_CONTROL = [
  ['terminal.setup.retry', 'reintentar la preparación de dependencias'],
  ['terminal.resize', 'ajustar el tamaño al teléfono'],
  ['terminal.close', 'cerrar el panel'],
];
const CHAT_ACTIONS = [
  ['chat.send', 'enviar mensajes'],
  ['chat.stop', 'parar turnos'],
  ['chat.question.answer', 'responder preguntas del agente'],
  ['chat.permission.answer', 'responder permisos del agente'],
];
// Gobierno de la conversación: fuera del perfil de terminales y chat, se concede aparte.
const CHAT_CONTROL = [
  ['chat.queue.send', 'enviar ya un mensaje en cola'],
  ['chat.queue.remove', 'quitar mensajes de la cola'],
  ['chat.clear', 'vaciar la conversación'],
  ['chat.compact', 'compactar el contexto'],
  ['chat.continue', 'continuar en otra sesión con resumen'],
  ['chat.configure', 'cambiar agente, modelo y esfuerzo'],
  ['chat.permission.mode', 'cambiar el modo de permisos'],
];
const PANEL_ACTIONS = [
  ['node.update', 'renombrar o mover el panel'],
  ['node.remove', 'eliminar el panel'],
];
const PROJECT_ACTIONS = [
  ['terminal.create', 'crear terminales'],
];
// Áreas de trabajo del proyecto: un interruptor por área, no uno por método.
const PROJECT_GROUPS = [
  ['cards', 'Tareas Phantom', 'crear, editar, lanzar, verificar, recuperar y cancelar', ['phantom.create', 'phantom.update', 'phantom.control']],
  ['local', 'Pendientes y misiones', 'crear, editar y borrar', ['task.create', 'task.update', 'task.remove', 'mission.create', 'mission.update', 'mission.remove']],
  ['git', 'Git', 'guardar, actualizar, integrar, abortar, publicar y borrar ramas; ajustar la cola', ['branch.commit', 'branch.update', 'branch.integrate', 'branch.abort', 'branch.publish', 'branch.remove', 'merge.configure']],
  ['files', 'Archivos del repositorio', 'editar y guardar archivos de texto', ['repo.file.write']],
  ['environment', 'Entorno', 'fijar servicios, bajar servicios del proyecto y arrancar, parar o reiniciar contenedores', ['services.pin', 'services.remove', 'docker.action', 'env.down']],
  ['automation', 'Automatizar', 'guardar secuencias y ejecutar código o navegador', ['workflow.save', 'workflow.remove', 'playground.run', 'playground.stop', 'automation.start', 'automation.stop']],
  ['board', 'Contexto y tablero', 'fijar documentos, enlazar referencias, comentar y revisar', ['context.pin', 'context.unpin', 'reference.link', 'comment.add', 'comment.reply', 'comment.update', 'comment.remove', 'review.add', 'review.resolve']],
  // Habla con el orquestador del proyecto (lo crea si no existe): actúa con la autoridad del agente.
  ['orchestrator', 'Orquestador', 'enviarle mensajes desde la bandeja; exige reconocer la autoridad del agente', ['orchestrator.send']],
  ['panels', 'Paneles y avisos', 'crear paneles, reconocer avisos y conectar fuentes', ['node.create', 'attention.ack', 'plugins.update', 'plugin.update']],
];
// Ofrecidas por versiones anteriores y que el gateway nunca aceptó: se retiran de borradores viejos.
// Concederlas exige el reconocimiento explícito. `orchestrator.send` coincide con AGENT_AUTHORITY del gateway, que
// además lo exige al usarla; ejecutar código o un navegador desde el teléfono es igual de serio y se pide aquí.
const AGENT_AUTHORITY = new Set(['orchestrator.send', 'playground.run', 'automation.start']);
const RETIRED = new Set(['terminal.agent.handoff', 'limits.read']);
const toActions = list => list.map(([capability, label]) => ({ capability, label }));

export function projectActions() {
  return toActions(PROJECT_ACTIONS);
}

export function chatActions() {
  return toActions(CHAT_ACTIONS);
}

export function chatControlActions() {
  return toActions(CHAT_CONTROL);
}

export function projectGroups() {
  return PROJECT_GROUPS.map(([id, label, hint, capabilities]) => ({ id, label, hint, capabilities: [...capabilities] }));
}

const hasChat = node => node?.hasChat === true || node?.type === 'chat' || (node?.type === 'terminal' && Boolean(node?.data?.chat));

// Todo lo que el gateway admite para un panel: operar, gobernar la conversación y editar el panel.
export function nodeControlActions(node) {
  return toActions([...(node?.type === 'terminal' ? TERMINAL_CONTROL : []), ...(hasChat(node) ? CHAT_CONTROL : []), ...PANEL_ACTIONS]);
}

// Usa hasChat, tipo y data.chat reportados por el host; no infiere chat de otras señales.
export function nodeActions(node) {
  return toActions([...(node?.type === 'terminal' ? TERMINAL_ACTIONS : []), ...(hasChat(node) ? CHAT_ACTIONS : [])]);
}

export function standardGrants(workspaces = []) {
  return workspaces.flatMap(({ id }) => [
    { workspaceId: id, nodeId: `phantom:${id}`, capabilities: ['read', 'chat.send', 'chat.stop'] },
    { workspaceId: id, nodeId: null, capabilities: ['workspace.read'] },
  ]);
}

export function profileGrants(selection, workspaces, ids) {
  const chosen = workspaces.filter(workspace => ids.includes(workspace.id));
  const additions = chosen.flatMap(workspace => [
    { workspaceId: workspace.id, nodeId: null, capabilities: ['workspace.read', ...projectActions().map(action => action.capability)] },
    { workspaceId: workspace.id, nodeId: `phantom:${workspace.id}`, capabilities: ['read', ...chatActions().map(action => action.capability)] },
    ...workspace.nodes.filter(node => node.type === 'terminal' || node.hasChat || node.type === 'chat').map(node => ({
      workspaceId: workspace.id, nodeId: node.id, capabilities: ['read', ...nodeActions(node).map(action => action.capability)],
    })),
  ]);
  const grants = grantsFromSelection(selection, workspaces);
  for (const addition of additions) {
    const existing = grants.find(grant => grant.workspaceId === addition.workspaceId && grant.nodeId === addition.nodeId);
    if (existing) existing.capabilities = [...new Set([...existing.capabilities, ...addition.capabilities])];
    else grants.push(addition);
  }
  return { ...selection, grants };
}

// Acceso completo: todo lo que el teléfono sabe hacer en los proyectos elegidos, panel por panel.
export function fullGrants(selection, workspaces, ids) {
  const base = profileGrants(selection, workspaces, ids);
  const caps = list => list.map(action => action.capability);
  const additions = workspaces.filter(workspace => ids.includes(workspace.id)).flatMap(workspace => [
    { workspaceId: workspace.id, nodeId: null, capabilities: ['workspace.read', ...projectGroups().flatMap(group => group.capabilities)] },
    { workspaceId: workspace.id, nodeId: `phantom:${workspace.id}`, capabilities: ['read', ...caps(chatControlActions())] },
    ...workspace.nodes.map(node => ({ workspaceId: workspace.id, nodeId: node.id, capabilities: ['read', ...caps(nodeActions(node)), ...caps(nodeControlActions(node))] })),
  ]);
  const grants = base.grants;
  for (const addition of additions) {
    const existing = grants.find(grant => grant.workspaceId === addition.workspaceId && grant.nodeId === addition.nodeId);
    if (existing) existing.capabilities = [...new Set([...existing.capabilities, ...addition.capabilities])];
    else grants.push(addition);
  }
  return { ...base, grants };
}

export function sameGrants(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b)) return false;
  const normalize = grants => grants.map(grant => JSON.stringify([grant.workspaceId, grant.nodeId, [...new Set(grant.capabilities ?? [])].sort()])).sort();
  return JSON.stringify(normalize(a)) === JSON.stringify(normalize(b));
}

export function grantsFromSelection(selection, workspaces = []) {
  return (selection.grants ?? []).flatMap(grant => {
    const workspace = workspaces.find(item => item.id === grant.workspaceId);
    if (!workspace || (grant.nodeId !== null && grant.nodeId !== `phantom:${workspace.id}` && !workspace.nodes?.some(node => node.id === grant.nodeId))) return [];
    const read = grant.nodeId === null ? 'workspace.read' : 'read';
    if (!grant.capabilities?.includes(read)) return [];
    return [{ workspaceId: grant.workspaceId, nodeId: grant.nodeId, capabilities: [...new Set(grant.capabilities)].filter(capability => !RETIRED.has(capability)) }];
  });
}

export function selectionFromGrants(device, workspaces = []) {
  const selection = { grants: device.grants ?? [], acknowledgeAgentAuthority: device.acknowledgeAgentAuthority === true };
  return { ...selection, grants: grantsFromSelection(selection, workspaces) };
}

export function needsAcknowledgement(selection, workspaces = []) {
  return grantsFromSelection(selection, workspaces).some(grant => grant.capabilities.some(capability => AGENT_AUTHORITY.has(capability)) || grant.nodeId === `phantom:${grant.workspaceId}` ||
    workspaces.find(workspace => workspace.id === grant.workspaceId)?.nodes?.some(node => node.id === grant.nodeId && node.role === 'orchestrator'));
}

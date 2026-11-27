import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assert, text } from './store.mjs';
import { PERMISSION_MODES, permissionDecision } from './chat-permissions.mjs';
import { assertClientAllowed, assertClientModel } from '../shared/execution-policy.mjs';
import { claudeRoutingArgs, resolveRouting, roleOfChat } from '../shared/routing.mjs';
import { validReasoning } from '../shared/chat-options.mjs';

export function validateSummary(summary) {
  text(summary, 'resumen de continuidad (máximo 32768 caracteres)', 32768);
  assert(summary.trim(), 'Revisa y escribe un resumen antes de continuar');
  return summary;
}

export function continuationDraft(messages = []) {
  const excerpts = (role, limit, cap) => messages.filter(m => m.role === role)
    .map(m => m.parts.filter(p => p.type === 'text' && p.text?.trim()).map(p => p.text).join('\n'))
    .filter(Boolean).slice(-limit).map(value => value.length > cap ? `${value.slice(0, cap)}…` : value).join('\n\n');
  return [
    'Objetivo — último mensaje del usuario (extracto)', excerpts('user', 1, 5000) || 'Sin mensajes del usuario.',
    'Decisiones / hallazgos — extractos recientes del asistente, sin verificar', excerpts('assistant', 3, 5000) || 'Sin respuestas de texto.',
    'Trabajo pendiente', 'Revisar y completar manualmente; el borrador no determina qué quedó pendiente.',
    'Evidencia', 'No se han verificado resultados ni pruebas. Consulta la conversación de origen para ver el historial, las herramientas y sus salidas.',
  ].join('\n\n');
}

export function continuationSettings(node, thread, mode, settings, policy) {
  const provider = node.data.chat?.provider;
  assert(provider, 'Elige un proveedor de chat antes de continuar');
  assertClientAllowed(provider, policy, 'El agente de este chat');
  assert(provider === 'claude', 'La continuación en terminal no está disponible para este proveedor');
  const model = node.data.chat.models?.[provider] || thread?.meta?.model;
  if (model) assertClientModel(provider, model, policy, 'continuidad');
  const routed = claudeRoutingArgs(resolveRouting(settings), roleOfChat(node), { model, reasoning: node.data.chat.reasoning?.[provider] });
  assert(!routed.extra.includes('--max-budget-usd'), 'La terminal interactiva no puede conservar el límite de presupuesto de este chat');
  return { provider, mode, model: routed.model ? assertClientModel(provider, routed.model, policy, 'continuidad') : null,
    effort: routed.effort ?? null, agents: routed.extra[1] ?? null, grants: thread?.grants ?? [] };
}

export function continuationLaunch(continuation, settings, policy, cwd, searchPath) {
  const { provider, model, effort, agents, mode, grants } = continuation.agent;
  assertClientAllowed(provider, policy, 'El agente de continuidad');
  assert(provider === 'claude', 'La continuación en terminal no está disponible para este proveedor');
  const cliModel = model ? assertClientModel(provider, model, policy, 'continuidad').slice('claude-code/'.length) : null;
  assert(PERMISSION_MODES.includes(mode) && (!effort || validReasoning(provider, effort)), 'Configuración de continuidad inválida');
  assert(!agents || (typeof agents === 'string' && agents.startsWith('{')), 'Configuración de subagentes inválida');
  const name = settings.claudePath || 'claude';
  const candidates = name.includes('/') ? [path.resolve(cwd, name)] : searchPath.split(path.delimiter).map(dir => path.resolve(cwd, dir, name));
  const file = candidates.find(candidate => {
    try { fs.accessSync(candidate, fs.constants.X_OK); return fs.statSync(candidate).isFile(); } catch { return false; }
  });
  assert(file, `No se encontró el ejecutable «${name}» de Claude Code`);
  const hook = '"$PHANTOM_AGENT_NODE" "$PHANTOM_CONTINUATION_HOOK" permission';
  return {
    file,
    args: [
      ...(cliModel ? ['--model', cliModel] : []), ...(effort ? ['--effort', effort] : []), ...(agents ? ['--agents', agents] : []),
      '--permission-mode', 'default', '--settings', JSON.stringify({ hooks: { PreToolUse: [{ hooks: [{ type: 'command', command: hook }] }] } }),
    ],
    env: {
      PHANTOM_CONTINUATION_HOOK: fileURLToPath(import.meta.url), PHANTOM_CONTINUATION_MODE: mode,
      PHANTOM_CONTINUATION_CWD: cwd, PHANTOM_CONTINUATION_GRANTS: JSON.stringify(grants),
    },
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv[2] === 'permission') {
  try {
    const { tool_name: tool, tool_input: input, cwd } = JSON.parse(fs.readFileSync(0, 'utf8'));
    if (tool !== 'AskUserQuestion') {
      const root = process.env.PHANTOM_CONTINUATION_CWD, mode = process.env.PHANTOM_CONTINUATION_MODE;
      const ownBranch = fs.realpathSync(cwd) === root;
      const decision = permissionDecision({ tool, input, cwd: root, mode, ownBranch });
      const allowed = ownBranch && (decision.allow || (!decision.danger && JSON.parse(process.env.PHANTOM_CONTINUATION_GRANTS).includes(decision.key)));
      console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: allowed ? 'allow' : 'ask', permissionDecisionReason: decision.reason } }));
    }
  } catch {
    console.error('Phantom no pudo evaluar el permiso de continuidad.');
    process.exitCode = 2;
  }
}

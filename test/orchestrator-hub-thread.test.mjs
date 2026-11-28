import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../src/components/OrchestratorHub.jsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/orchestrator-hub.css', import.meta.url), 'utf8');

test('el envío no dispara notify con «Enviado al orquestador»', () => {
  assert.doesNotMatch(src, /notify\?*\.?\(\s*`?['"]?Enviado al orquestador/);
  assert.doesNotMatch(src, /Enviado al orquestador de/);
  assert.match(src, /export default function OrchestratorHub\([^)]*notify/);
});

test('el hilo role=log sigue la conversación principal del repo y nunca usa orchestrator.send', () => {
  assert.match(src, /role="log"/);
  assert.match(src, /nodeId = target\.workspaceId \? `phantom:\$\{target\.workspaceId\}`/);
  assert.match(src, /provider: 'phantom'/);
  assert.doesNotMatch(src, /orchestrator\.send|orchestratorNode/);
  assert.match(src, /await send\(text\)/);
  assert.match(css, /\.oh-thread\s*\{[^}]*max-height[^}]*overflow-y: auto/);
});

test('el hilo y el compositor hablan de la Bandeja y del repo, no del orquestador', () => {
  assert.match(src, /Conversación de \$\{name\}/);
  assert.match(src, /label="Phantom"/);
  assert.match(src, /Escribe a \$\{/);
  assert.match(src, /Mensaje para \$\{/);
  assert.doesNotMatch(src, /Escribe al orquestador/);
});

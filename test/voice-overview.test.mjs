import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../src/components/ChatCard.jsx', import.meta.url), 'utf8');

test('enabled del recorder no menciona overview', () => {
  const m = src.match(/useVoiceRecorder\(\{[^\n]*?enabled:\s*([^,\n]*)/);
  assert.ok(m, 'useVoiceRecorder no encontrado');
  assert.ok(!/overview/.test(m[1]), `enabled depende de overview: ${m[1]}`);
});

test('el efecto que desarma el envío no depende de overview', () => {
  const line = src.split('\n').find(l => l.includes('useLayoutEffect') && l.includes("voice.status === 'idle'") && l.includes('arm(false)'));
  assert.ok(line, 'efecto no encontrado');
  assert.ok(!/overview/.test(line), `el efecto menciona overview: ${line}`);
});

test('la rama overview renderiza el indicador de dictado', () => {
  const branch = src.slice(src.indexOf('if (overview) {'));
  const body = branch.slice(0, branch.indexOf('</div>;'));
  assert.match(body, /pt-state is-turn/);
  assert.match(body, /Grabando/);
  assert.match(body, /Transcribiendo/);
});

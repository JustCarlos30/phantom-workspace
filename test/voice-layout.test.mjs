import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const chat = readFileSync(new URL('../src/chat.css', import.meta.url), 'utf8');
const voice = readFileSync(new URL('../src/voice.css', import.meta.url), 'utf8');
const sources = Object.fromEntries(['ChatCard', 'PhantomChat', 'PhantomOrchestrator'].map(f => [f, readFileSync(new URL(`../src/components/${f}.jsx`, import.meta.url), 'utf8')]));

test('while dictating the field shows the real level: one 28 × 3 px bar inside the input, not a second row', () => {
  const rule = voice.match(/\.pc-input > \.voice-level\s*\{[^}]*\}/)?.[0] ?? '';
  assert.ok(rule, 'regla del nivel en el campo');
  assert.match(rule, /position:\s*absolute/);
  assert.match(rule, /width:\s*28px;[^}]*height:\s*3px/);
  assert.match(rule, /var\(--voice-level\)/);
  assert.doesNotMatch(rule, /animation/);
  assert.match(chat, /\.pc-input:has\(> \.voice-level\) :is\(textarea, \.voice-live\)\s*\{[^}]*text-indent/);
  assert.doesNotMatch(voice, /\.pc-composer-send[^{]*\.voice-/, 'sin medidor de voz en la fila de controles');
  // The dictation dialog keeps its own activity row.
  assert.match(voice, /\.voice-activity\s*\{[^}]*\bflex:\s*1\b/);
});

test('idle spacer keeps its flex growth', () => {
  assert.match(chat, /^\.pc-bar-space\s*\{[^}]*flex:\s*1/m);
});

test('the three composers dictate in the field and share ComposerControls', () => {
  for (const [name, src] of Object.entries(sources)) {
    assert.match(src, /<div className="pc-input"[^>]*>\s*<VoiceLevel voice=\{voice\} \/>/, `${name}: nivel dentro del campo`);
    assert.doesNotMatch(src, /<VoiceActivity /, `${name}: sin VoiceActivity en el compositor`);
    assert.match(src, /<ComposerControls voice=\{voice\}/, `${name}: misma fila de controles`);
  }
});

test('composer selectors do not depend on messages.length', () => {
  for (const f of ['ChatCard', 'PhantomChat']) assert.doesNotMatch(sources[f], /selectors=\{messages\.length/);
});

test('discard sits in the row and the dialog keeps its discard at the right of the meter', () => {
  assert.match(sources.ChatCard, /className="pc-icon voice-discard" aria-label="Descartar dictado" title="Descartar dictado · Esc"/);
  assert.match(voice, /\.voice-activity \.voice-discard\s*\{[^}]*margin-left:\s*auto/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { effortLabel, modelEffortLabel, modelLabel } from './model-label.mjs';

test('model ids become short labels', () => {
  assert.equal(modelLabel('claude-opus-5-5'), 'Opus 5.5');
  assert.equal(modelLabel('claude-sonnet-5-5'), 'Sonnet 5.5');
  assert.equal(modelLabel('claude-haiku-5-5-20260101'), 'Haiku 5.5');
  assert.equal(modelLabel('anthropic/claude-opus-5-5'), 'Opus 5.5');
  assert.equal(modelLabel('opus'), 'Opus');
  assert.equal(modelLabel('opus[1m]'), 'Opus');
});

test('unknown ids are kept and empty ones are empty', () => {
  assert.equal(modelLabel('gpt-5.2-codex'), 'gpt-5.2-codex');
  assert.equal(modelLabel(''), '');
  assert.equal(modelLabel(null), '');
});

test('model and effort read as one label', () => {
  assert.equal(modelEffortLabel('claude-opus-5-5', 'high'), 'Opus 5.5 · alto');
  assert.equal(modelEffortLabel('claude-opus-5-5', ''), 'Opus 5.5 · auto');
  assert.equal(modelEffortLabel(null, 'low'), 'Modelo predeterminado · bajo');
  assert.equal(effortLabel('custom'), 'custom');
});

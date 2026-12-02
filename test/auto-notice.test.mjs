import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AUTO_NOTICE_HEAD, autoNotice } from '../src/hooks/auto-notice.mjs';
import { NOTICE_HEAD } from '../host/run-watch.mjs';
import { FEED_HEADER } from '../host/global-agent.mjs';

test('la cabecera coincide con la del host', () => {
  assert.equal(AUTO_NOTICE_HEAD, NOTICE_HEAD);
  assert.equal(AUTO_NOTICE_HEAD, FEED_HEADER);
});

test('autoNotice detecta y recorta', () => {
  assert.deepEqual(autoNotice(`  ${AUTO_NOTICE_HEAD}\n\n  Run listo  \n`), { text: 'Run listo' });
});

test('autoNotice devuelve null para texto normal', () => {
  assert.equal(autoNotice('hola'), null);
  assert.equal(autoNotice(undefined), null);
});

test('autoNotice ignora la cabecera en medio del texto', () => {
  assert.equal(autoNotice(`hola ${AUTO_NOTICE_HEAD} x`), null);
});

test('ChatCard usa autoNotice y conserva el blockquote de usuario', () => {
  const src = readFileSync(new URL('../src/components/ChatCard.jsx', import.meta.url), 'utf8');
  assert.match(src, /autoNotice\(/);
  assert.ok(src.includes('<blockquote className="pc-message is-user">'));
  assert.ok(src.includes('<details className="pc-message pc-auto-notice">'));
});

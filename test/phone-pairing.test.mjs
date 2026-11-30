import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { buildAppPairingPayload, parseAppPairingPayload, buildBrowserPairingUrl, readBrowserPairingCode, qrMatrix } from '../src/phone-pairing.mjs';
import { standardGrants, grantsFromSelection, selectionFromGrants, needsAcknowledgement, nodeActions, projectActions, chatActions, profileGrants, sameGrants, nodeControlActions, projectGroups, chatControlActions, fullGrants } from '../src/phone-permissions.mjs';
import { AndroidGateway } from '../host/android-gateway.mjs';

async function payload(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'phantom-qr-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return { dir, ...fixed };
}

const fixed = { bootstrap: { url: 'https://192.168.1.25:9443', fingerprint: '00'.repeat(32), certificate: 'NO INCLUIR' }, code: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', now: 0x010203030000, expiresAt: 0x010203040506 };

test('v2 coincide byte a byte con vector independiente y hace roundtrip sin certificado', () => {
  const text = buildAppPairingPayload(fixed);
  const expected = Buffer.from('c0a8011924e3' + '00'.repeat(64) + '010203040506', 'hex');
  assert.equal(expected.length, 76);
  assert.equal(text, 'phantom-pair:v2:' + expected.toString('base64url'));
  assert.equal(text.length, 118);
  assert.deepEqual(parseAppPairingPayload(text, { now: fixed.now }), { bootstrap: { url: fixed.bootstrap.url, fingerprint: fixed.bootstrap.fingerprint }, code: fixed.code, expiresAt: fixed.expiresAt });
  assert.equal(buildAppPairingPayload({ ...fixed, bootstrap: { url: fixed.bootstrap.url, fingerprint: Array(32).fill('AB').join(':') } }), buildAppPairingPayload({ ...fixed, bootstrap: { url: fixed.bootstrap.url, fingerprint: 'ab'.repeat(32) } }));
});

test('valida dirección, puerto, huella, código canónico y límites de caducidad', () => {
  for (const url of ['http://192.168.1.25', 'https://localhost', 'https://192.168.001.25', 'https://256.1.1.1', 'https://1.2.3.4:0', 'https://1.2.3.4:65536', 'https://1.2.3.4/path', 'https://user@1.2.3.4']) {
    assert.throws(() => buildAppPairingPayload({ ...fixed, bootstrap: { ...fixed.bootstrap, url } }), /no válido/);
  }
  for (const fingerprint of ['', 'SHA256:abc', 'AB'.repeat(32), null]) assert.throws(() => buildAppPairingPayload({ ...fixed, bootstrap: { ...fixed.bootstrap, fingerprint } }), /no válido/);
  for (const code of ['', 'A'.repeat(42), 'A'.repeat(42) + 'B', fixed.code + '=', null]) assert.throws(() => buildAppPairingPayload({ ...fixed, code }), /no válido/);
  for (const expiresAt of [fixed.now, fixed.now - 1, fixed.now + 120001, NaN, fixed.now + 0.5, String(fixed.expiresAt), 281474976710656]) assert.throws(() => buildAppPairingPayload({ ...fixed, expiresAt }), /no válido/);
  for (const delta of [1, 120000]) {
    const text = buildAppPairingPayload({ ...fixed, expiresAt: fixed.now + delta });
    assert.equal(parseAppPairingPayload(text, { now: fixed.now }).expiresAt, fixed.now + delta);
    assert.throws(() => parseAppPairingPayload(text, { now: fixed.now + delta }), /no válido/);
    assert.throws(() => parseAppPairingPayload(text, { now: fixed.now - 120000 }), /no válido/);
  }
  for (const port of ['', ':1', ':65535']) {
    const text = buildAppPairingPayload({ ...fixed, bootstrap: { ...fixed.bootstrap, url: `https://1.2.3.4${port}` } });
    assert.equal(parseAppPairingPayload(text, { now: fixed.now }).bootstrap.url, `https://1.2.3.4:${port.slice(1) || 443}`);
  }
  const max = 281474976710655;
  assert.equal(parseAppPairingPayload(buildAppPairingPayload({ ...fixed, now: max - 1, expiresAt: max }), { now: max - 1 }).expiresAt, max);
});

test('parser rechaza versiones anteriores, padding, bits no canónicos y puerto cero', () => {
  const text = buildAppPairingPayload(fixed);
  const bytes = Buffer.from(text.slice(16), 'base64url');
  bytes[4] = bytes[5] = 0;
  for (const value of ['{}', text.replace(':v2:', ':v1:'), text + '=', text.slice(0, -1), text.slice(0, -1) + 'h', 'phantom-pair:v2:' + bytes.toString('base64url')]) assert.throws(() => parseAppPairingPayload(value, { now: fixed.now }), /no válido/);
});

test('URL del navegador codifica el código exclusivamente en el fragmento', () => {
  const code = 'a+b /?&=一';
  const url = buildBrowserPairingUrl('https://192.168.1.25:9443/mobile', code);
  assert.equal(url, `https://192.168.1.25:9443/mobile#pair=${encodeURIComponent(code)}`);
  assert.equal(new URL(url).search, '');
  assert.equal(readBrowserPairingCode(new URL(url).hash), code);
  assert.equal(readBrowserPairingCode(''), '');
});

test('UI pasa expiry ISO/numérico, oculta QR inválido y ofrece recuperación sin romper render', async () => {
  const { transformWithEsbuild } = await import('vite');
  const source = fs.readFileSync(new URL('../src/components/AndroidGatewaySettings.jsx', import.meta.url), 'utf8').replace(/^import .*;\n/gm, '').replace('export default function', 'function');
  const { code } = await transformWithEsbuild(source, 'AndroidGatewaySettings.jsx', { loader: 'jsx', jsx: 'transform' });
  const React = { createElement: (type, props, ...children) => ({ type, props, children }), Fragment: 'fragment' };
  const now = Date.now(), expiresAt = now + 60000;
  for (const expiry of [expiresAt, new Date(expiresAt).toISOString(), String(expiresAt), now - 1, 'invalid']) {
    let index = 0;
    const states = [{ enabled: true, pairingExpiresAt: expiresAt, devices: [], interfaces: [], node: {}, repoValid: true }, '', '', '0', fixed.bootstrap, { code: fixed.code, expiresAt: expiry }, true, false, '', false, now];
    const effects = [];
    const component = new Function('React', 'useState', 'useRef', 'useEffect', 'Group', 'Row', 'TextRow', 'Switch', 'Select', 'PhoneQr', 'MobileSettings', 'buildAppPairingPayload', 'standardGrants', 'grantsFromSelection', 'selectionFromGrants', 'needsAcknowledgement', 'nodeActions', 'nodeControlActions', 'projectActions', 'projectGroups', 'chatActions', 'chatControlActions', 'profileGrants', 'fullGrants', 'sameGrants', code + '\nreturn AndroidGatewaySettings;')(React, () => [states[index++], () => {}], value => ({ current: value }), (...args) => effects.push(args), 'Group', 'Row', 'TextRow', 'Switch', 'Select', 'PhoneQr', 'MobileSettings', buildAppPairingPayload, standardGrants, grantsFromSelection, selectionFromGrants, needsAcknowledgement, nodeActions, nodeControlActions, projectActions, projectGroups, chatActions, chatControlActions, profileGrants, fullGrants, sameGrants);
    const tree = component({ workspace: { id: 'test', name: 'Test' }, api: () => {} });
    const nodes = [];
    const visit = node => { if (Array.isArray(node)) return node.forEach(visit); if (node && typeof node === 'object') { nodes.push(node); visit(node.children); } };
    visit(tree);
    const qr = nodes.find(node => node.type === 'PhoneQr');
    assert.ok(nodes.some(node => node.props?.className === 'st-phone-link'));
    const actions = nodes.find(node => node.props?.className === 'st-actions');
    assert.ok(actions);
    assert.ok(nodes.some(node => node.type === 'Row' && node.props?.hint?.includes('Phantom Workspace (todos tus proyectos)')));
    assert.ok(!nodes.some(node => node.type === 'Row' && node.props?.label === ''));
    assert.ok(!nodes.some(node => node.type === 'p' && node.children.includes('Test')));
    if (expiry === now - 1 || expiry === 'invalid') {
      assert.equal(qr, undefined);
      assert.ok(nodes.some(node => node.props?.role === 'alert'));
      assert.ok(nodes.some(node => node.type === 'button' && node.children.includes('Reintentar') && typeof node.props.onClick === 'function'));
    } else {
      assert.equal(parseAppPairingPayload(qr.props.text, { now }).expiresAt, expiresAt);
    }
    assert.ok(effects.some(([, dependencies]) => dependencies?.length === 1 && dependencies[0] === now));
  }
});

test('UI pendiente muestra SAS y bloquea Permitir sin SAS válido', async () => {
  const { transformWithEsbuild } = await import('vite');
  const source = fs.readFileSync(new URL('../src/components/AndroidGatewaySettings.jsx', import.meta.url), 'utf8').replace(/^import .*;\n/gm, '').replace('export default function', 'function');
  const { code } = await transformWithEsbuild(source, 'AndroidGatewaySettings.jsx', { loader: 'jsx', jsx: 'transform' });
  const React = { createElement: (type, props, ...children) => ({ type, props, children }), Fragment: 'fragment' };
  for (const sas of ['123456', undefined, '12345', 'abcdef']) {
    let index = 0;
    const device = { id: 'd1', name: 'Tel', state: 'pending', keyFingerprint: 'a'.repeat(64), ...(sas === undefined ? {} : { sas }) };
    const states = [{ enabled: true, workspacesAvailable: true, workspaces: [], devices: [device], interfaces: [], node: { compatible: true }, repoValid: true }, '', '', '0', null, null, false, false, '', false, Date.now()];
    const component = new Function('React', 'useState', 'useRef', 'useEffect', 'Group', 'Row', 'TextRow', 'Switch', 'Select', 'PhoneQr', 'MobileSettings', 'buildAppPairingPayload', 'standardGrants', 'grantsFromSelection', 'selectionFromGrants', 'needsAcknowledgement', 'nodeActions', 'nodeControlActions', 'projectActions', 'projectGroups', 'chatActions', 'chatControlActions', 'profileGrants', 'fullGrants', 'sameGrants', code + '\nreturn AndroidGatewaySettings;')(React, () => [states[index++], () => {}], value => ({ current: value }), () => {}, 'Group', 'Row', 'TextRow', 'Switch', 'Select', 'PhoneQr', 'MobileSettings', buildAppPairingPayload, standardGrants, grantsFromSelection, selectionFromGrants, needsAcknowledgement, nodeActions, nodeControlActions, projectActions, projectGroups, chatActions, chatControlActions, profileGrants, fullGrants, sameGrants);
    const tree = component({ workspace: { id: 'w', name: 'W' }, api: () => {} });
    const nodes = [];
    const visit = node => { if (Array.isArray(node)) return node.forEach(visit); if (node && typeof node === 'object') { nodes.push(node); visit(node.children); } };
    visit(tree);
    const allow = nodes.find(node => node.type === 'button' && node.children.includes('Permitir'));
    const shown = nodes.find(node => node.props?.className === 'st-sas');
    assert.ok(allow);
    assert.equal(allow.props.disabled, sas !== '123456');
    assert.equal(shown.children.join(''), sas === '123456' ? '123 456' : '—');
  }
});

async function permissionsHarness(initial, { approve } = {}) {
  const { transformWithEsbuild } = await import('vite');
  const source = fs.readFileSync(new URL('../src/components/AndroidGatewaySettings.jsx', import.meta.url), 'utf8').replace(/^import .*;\n/gm, '').replace('export default function', 'function');
  const { code } = await transformWithEsbuild(source, 'AndroidGatewaySettings.jsx', { loader: 'jsx', jsx: 'transform' });
  const slots = new Map(), effects = [], timers = [], calls = [];
  let current, index, remote = initial, tree;
  const React = { createElement: (type, props, ...children) => ({ type, props: props || {}, children }), Fragment: 'fragment' };
  const useState = initialValue => {
    const state = current, i = index++;
    if (!(i in state)) state[i] = typeof initialValue === 'function' ? initialValue() : initialValue;
    return [state[i], value => { state[i] = typeof value === 'function' ? value(state[i]) : value; }];
  };
  const useRef = value => { const state = current, i = index++; return state[i] ||= { current: value }; };
  const useEffect = (fn, deps) => {
    const state = current, i = index++, previous = state[i];
    if (!previous || !deps || deps.some((v, n) => v !== previous.deps?.[n])) {
      effects.push(() => { previous?.cleanup?.(); state[i] = { deps, cleanup: fn() }; });
    }
  };
  const api = async (method, params) => {
    calls.push({ method, params });
    if (method === 'android.status') { if (remote instanceof Error) throw remote; return remote; }
    if (method === 'android.approve' && approve) return approve(params);
    return {};
  };
  const component = new Function('React', 'useState', 'useRef', 'useEffect', 'Group', 'Row', 'TextRow', 'Switch', 'Select', 'PhoneQr', 'MobileSettings', 'buildAppPairingPayload', 'standardGrants', 'grantsFromSelection', 'selectionFromGrants', 'needsAcknowledgement', 'nodeActions', 'nodeControlActions', 'projectActions', 'projectGroups', 'chatActions', 'chatControlActions', 'profileGrants', 'fullGrants', 'sameGrants', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'document', code + '\nreturn AndroidGatewaySettings;')(
    React, useState, useRef, useEffect, 'Group', 'Row', 'TextRow', 'Switch', 'Select', 'PhoneQr', 'MobileSettings', buildAppPairingPayload, standardGrants, grantsFromSelection, selectionFromGrants, needsAcknowledgement, nodeActions, nodeControlActions, projectActions, projectGroups, chatActions, chatControlActions, profileGrants, fullGrants, sameGrants,
    fn => { timers.push(fn); return fn; }, () => {}, () => 1, () => {}, { hidden: false, addEventListener() {}, removeEventListener() {} });
  const render = () => {
    const visited = new Set();
    const walk = (node, key) => {
      if (Array.isArray(node)) return node.map((child, i) => walk(child, `${key}/${i}`));
      if (!node || typeof node !== 'object') return node;
      if (typeof node.type === 'function') {
        const id = `${key}:${node.type.name}`; visited.add(id);
        if (!slots.has(id)) slots.set(id, []);
        current = slots.get(id); index = 0;
        return walk(node.type(node.props), id);
      }
      return { ...node, children: walk(node.children, key) };
    };
    tree = walk({ type: component, props: { workspace: {}, api }, children: [] }, 'root');
    for (const key of slots.keys()) if (!visited.has(key)) slots.delete(key);
    while (effects.length) effects.shift()();
    return tree;
  };
  const settle = async () => { for (let i = 0; i < 5; i++) { await Promise.resolve(); render(); } };
  const nodes = () => { const all = []; const walk = n => { if (Array.isArray(n)) n.forEach(walk); else if (n && typeof n === 'object') { all.push(n); walk(n.children); } }; walk(tree); return all; };
  const text = n => typeof n === 'string' || typeof n === 'number' ? String(n) : Array.isArray(n) ? n.map(text).join('') : n && typeof n === 'object' ? (n.type === 'Group' ? n.props.title || '' : '') + text(n.children) : '';
  const button = label => nodes().find(n => n.type === 'button' && text(n) === label);
  const click = async label => { const node = button(label); assert.ok(node, `Falta botón ${label}`); assert.ok(!node.props.disabled); await node.props.onClick(); await settle(); };
  render(); await settle();
  return { calls, nodes, text: () => text(tree), button, click, settle, setRemote: value => { remote = value; }, poll: async () => { const timer = timers.shift(); assert.ok(timer); await timer(); await settle(); }, submit: async () => { const form = nodes().find(n => n.type === 'form' && nodesIn(n).some(x => x.type === 'button' && ['Actualizar permisos', 'Aprobar'].includes(text(x)))); assert.ok(form); await form.props.onSubmit({ preventDefault() {} }); await settle(); } };
}

function nodesIn(node) { const out = []; const walk = n => { if (Array.isArray(n)) n.forEach(walk); else if (n && typeof n === 'object') { out.push(n); walk(n.children); } }; walk(node); return out; }

const projectA = '11111111-1111-4111-8111-111111111111', projectB = '22222222-2222-4222-8222-222222222222';
const catalog = [{ id: projectA, name: 'Uno', nodes: [{ id: 'term', type: 'terminal', title: 'Shell' }] }, { id: projectB, name: 'Dos', nodes: [{ id: 'note', type: 'note', title: 'Nota' }] }];
const phone = { id: 'device', name: 'Tel', state: 'approved', keyFingerprint: 'a'.repeat(64), grants: [{ workspaceId: projectB, nodeId: 'note', capabilities: ['read', 'notes.list'] }] };
const status = devices => ({ enabled: true, workspaces: catalog, devices, interfaces: [], node: { compatible: true }, repoValid: true });
const toggle = async (h, label, value = true) => { const control = h.nodes().find(n => n.type === 'Switch' && n.props.label === label); assert.ok(control, label); control.props.onChange(value); await h.settle(); };

test('edición sobrevive ausencia, polling, comprobación y reenvío explícito hasta coincidencia exacta', async () => {
  const h = await permissionsHarness(status([phone]));
  await toggle(h, 'Seleccionar Uno'); await h.click('Aplicar perfil'); await toggle(h, 'Entiendo que el teléfono actuará con la autoridad del agente');
  h.setRemote(status([])); await h.submit();
  const sent = h.calls.filter(c => c.method === 'android.approve').at(-1).params.grants;
  assert.deepEqual(sent.find(g => g.nodeId === 'note'), phone.grants[0]);
  assert.match(h.text(), /No disponible/); assert.match(h.text(), /Permisos sin confirmar/);
  await h.poll(); assert.match(h.text(), /Borrador:/);
  h.setRemote(status([{ ...phone, grants: phone.grants }])); await h.click('Reintentar comprobación');
  assert.match(h.text(), /Permisos sin confirmar/); assert.ok(h.button('Permitir'));
  assert.equal(h.nodes().find(n => n.type === 'Switch' && n.props.label === 'Shell: escribir en la terminal').props.checked, true);
  h.setRemote(status([{ ...phone, grants: [...sent].reverse().map(g => ({ ...g, capabilities: [...g.capabilities].reverse() })) }]));
  await h.submit(); assert.equal(h.calls.filter(c => c.method === 'android.approve').length, 2);
  assert.match(h.text(), /Permisos confirmados en el gateway/); assert.doesNotMatch(h.text(), /Permisos sin confirmar/);
});

test('revocación explícita durante recuperación elimina borrador y no resucita', async () => {
  const h = await permissionsHarness(status([phone]));
  await toggle(h, 'Seleccionar Uno'); await h.click('Aplicar perfil'); await toggle(h, 'Entiendo que el teléfono actuará con la autoridad del agente');
  h.setRemote(status([])); await h.submit();
  h.setRemote(status([{ ...phone, state: 'revoked' }])); await h.poll();
  assert.doesNotMatch(h.text(), /Permisos sin confirmar|Borrador:|No disponible/);
  h.setRemote(status([])); await h.poll(); assert.doesNotMatch(h.text(), /No disponible/);
  assert.equal(h.calls.filter(c => c.method === 'android.approve').length, 1);
});

test('aprobación rápida no confirma estado pendiente ni grants parciales en polling', async () => {
  const pending = { ...phone, state: 'pending', sas: '123456', grants: [] };
  const h = await permissionsHarness(status([pending]));
  await h.click('Permitir'); assert.match(h.text(), /Permisos sin confirmar/);
  const sent = h.calls.find(c => c.method === 'android.approve').params.grants;
  h.setRemote(status([{ ...pending, state: 'approved', grants: sent.slice(0, 1) }])); await h.poll();
  assert.match(h.text(), /Permisos sin confirmar/); assert.ok(h.button('Permitir'));
  h.setRemote(status([{ ...pending, state: 'approved', grants: sent }])); await h.click('Reintentar comprobación');
  assert.match(h.text(), /Permisos confirmados en el gateway/);
});

test('status obsoleto y fallo de refresco no confirman edición', async () => {
  const h = await permissionsHarness(status([phone]));
  await toggle(h, 'Shell: leer');
  h.setRemote(new Error('red caída')); await h.submit(); assert.match(h.text(), /red caída/);
  const sent = h.calls.find(c => c.method === 'android.approve').params.grants;
  h.setRemote({ ...status([{ ...phone, grants: sent }]), lastError: 'estado obsoleto' }); await h.poll();
  assert.match(h.text(), /Permisos sin confirmar/); assert.doesNotMatch(h.text(), /Permisos confirmados/);
});

test('confirmación previa se invalida en polling ante permisos distintos, pending, ausencia o estado no fresco', async () => {
  for (const scenario of ['partial', 'pending', 'missing', 'lastError', 'disabled', 'failure']) {
    const h = await permissionsHarness(status([phone]));
    await toggle(h, 'Shell: leer');
    await h.submit();
    const sent = h.calls.find(c => c.method === 'android.approve').params.grants;
    const approved = { ...phone, grants: sent };
    h.setRemote(status([approved])); await h.poll();
    assert.match(h.text(), /Permisos confirmados en el gateway/, scenario);
    h.setRemote(status([{ ...approved, grants: [...sent].reverse().map(g => ({ ...g, capabilities: [...g.capabilities].reverse() })) }])); await h.poll();
    assert.match(h.text(), /Permisos confirmados en el gateway/, scenario);
    const next = {
      partial: status([{ ...approved, grants: sent.slice(0, 1) }]),
      pending: status([{ ...approved, state: 'pending', sas: '123456' }]),
      missing: status([]),
      lastError: { ...status([approved]), lastError: 'estado obsoleto' },
      disabled: { ...status([approved]), enabled: false },
      failure: new Error('refresco fallido'),
    }[scenario];
    h.setRemote(next); await h.poll();
    assert.doesNotMatch(h.text(), /Permisos confirmados en el gateway/, scenario);
    h.setRemote(status([approved])); await h.poll();
    assert.doesNotMatch(h.text(), /Permisos confirmados en el gateway/, `${scenario}: confirmación no debe reaparecer sola`);
  }
});

test('confirmación de aprobación rápida desaparece si un polling posterior recorta grants', async () => {
  const pending = { ...phone, state: 'pending', sas: '123456', grants: [] };
  const h = await permissionsHarness(status([pending]));
  await h.click('Permitir');
  const sent = h.calls.find(c => c.method === 'android.approve').params.grants;
  const approved = { ...pending, state: 'approved', grants: sent };
  h.setRemote(status([approved])); await h.poll();
  assert.match(h.text(), /Permisos confirmados en el gateway/);
  h.setRemote(status([{ ...approved, grants: sent.slice(1) }])); await h.poll();
  assert.doesNotMatch(h.text(), /Permisos confirmados en el gateway/);
});

test('rechazo de API al eliminar dispositivo conserva recuperación sin éxito', async () => {
  const h = await permissionsHarness(status([phone]), { approve: () => { throw new Error('Dispositivo no disponible'); } });
  await toggle(h, 'Shell: leer'); await h.submit();
  assert.match(h.text(), /vuelve a vincular/); assert.doesNotMatch(h.text(), /Permisos confirmados/);
  h.setRemote(status([])); await h.poll(); assert.match(h.text(), /No disponible/);
});

test('Quitar descarta intención y no la recrea en ausencia', async () => {
  const h = await permissionsHarness(status([phone]));
  await toggle(h, 'Shell: leer'); await h.submit();
  h.setRemote(status([])); await h.click('Quitar');
  assert.doesNotMatch(h.text(), /No disponible|Permisos sin confirmar/);
});

test('aprobación rápida ausente conserva intención y comprobar no vuelve a aprobar', async () => {
  const pending = { ...phone, state: 'pending', sas: '123456', grants: [] };
  const h = await permissionsHarness(status([pending]));
  h.setRemote(status([])); await h.click('Permitir');
  assert.match(h.text(), /No disponible/); assert.match(h.text(), /Permisos sin confirmar/);
  await h.poll(); await h.click('Reintentar comprobación');
  assert.equal(h.calls.filter(c => c.method === 'android.approve').length, 1);
  const sent = h.calls.find(c => c.method === 'android.approve').params.grants;
  h.setRemote(status([{ ...pending, state: 'approved', grants: sent }])); await h.poll();
  assert.match(h.text(), /Permisos confirmados en el gateway/);
});

test('revocación parcial de grants no se anuncia como confirmada', async () => {
  const h = await permissionsHarness(status([phone]));
  await toggle(h, 'Nota: leer', false);
  await h.submit();
  assert.deepEqual(h.calls.find(c => c.method === 'android.approve').params.grants, []);
  assert.match(h.text(), /Permisos sin confirmar/); assert.doesNotMatch(h.text(), /Permisos confirmados/);
  await h.poll(); assert.match(h.text(), /Permisos sin confirmar/);
  h.setRemote(status([{ ...phone, grants: [] }])); await h.poll();
  assert.match(h.text(), /Permisos confirmados en el gateway/);
});

test('perfil selecciona varios proyectos y conserva grants ajenos sin wildcard', () => {
  const third = { id: 'tercero', nodes: [{ id: 'other', type: 'note' }] };
  const existing = { grants: [{ workspaceId: third.id, nodeId: 'other', capabilities: ['read', 'notes.list'] }] };
  const result = profileGrants(existing, [...catalog, third], [projectA, projectB]);
  assert.deepEqual(result.grants[0], existing.grants[0]);
  assert.ok(result.grants.some(g => g.nodeId === 'term' && g.capabilities.includes('terminal.write')));
  assert.ok(result.grants.some(g => g.workspaceId === projectB && g.nodeId === `phantom:${projectB}` && g.capabilities.includes('chat.permission.answer')));
  assert.ok(result.grants.every(g => !g.capabilities.includes('*')));
});

test('status real incluye nodo opaco sin secretos y su grant llega intacto al submit', async () => {
  const gateway = new AndroidGateway({ hostDataDir: '/phantom-controls-sin-datos', gatewayDataDir: '/phantom-controls-gateway', repoPath: '/phantom-controls-sin-repo', listWorkspaces: () => catalog.map(w => ({ ...w, nodes: w.nodes.map(n => ({ ...n, data: { secret: 'oculto' } })) })), execFile: (bin, args, options, callback) => callback(null, 'v26.0.0', '') });
  const fromHost = await gateway.status();
  assert.ok(fromHost.workspaces[1].nodes.some(n => n.id === 'note')); assert.doesNotMatch(JSON.stringify(fromHost.workspaces), /oculto|secret/);
  const h = await permissionsHarness({ ...status([phone]), workspaces: fromHost.workspaces });
  await toggle(h, 'Seleccionar Uno'); await h.click('Aplicar perfil'); await toggle(h, 'Entiendo que el teléfono actuará con la autoridad del agente'); await h.submit();
  assert.deepEqual(h.calls.find(c => c.method === 'android.approve').params.grants.find(g => g.nodeId === 'note'), phone.grants[0]);
});

test('matriz QR es cuadrada, booleana y admite un bootstrap realista', async t => {
  const input = await payload(t);
  const { size, modules } = qrMatrix(buildAppPairingPayload(input));
  assert.ok(size >= 21 && (size - 17) % 4 === 0);
  assert.ok(size <= 49);
  assert.equal(modules.length, size);
  for (const row of modules) { assert.equal(row.length, size); assert.ok(row.every(value => typeof value === 'boolean')); }
  assert.equal(modules[0][0], true);
  assert.throws(() => qrMatrix('x'.repeat(10000)), /no caben/);
});

test('zbar decodifica exactamente QR de app y navegador con UTF-8', async t => {
  if (!fs.existsSync('/usr/bin/zbarimg')) return t.skip('zbarimg no está instalado');
  const input = await payload(t);
  const texts = [buildAppPairingPayload(input), buildBrowserPairingUrl(input.bootstrap.url + '/mobile', 'vinculación-一 +/?&=secreto')];
  for (const [index, text] of texts.entries()) {
    const { size, modules } = qrMatrix(text), width = (size + 8) * 4;
    const rows = Array.from({ length: width }, (_, y) => Array.from({ length: width }, (_, x) => modules[Math.floor(y / 4) - 4]?.[Math.floor(x / 4) - 4] ? '1' : '0').join(' '));
    const file = path.join(input.dir, `${index}.pbm`);
    fs.writeFileSync(file, `P1\n${width} ${width}\n${rows.join('\n')}\n`);
    assert.equal(execFileSync('/usr/bin/zbarimg', ['--raw', '-q', '--set', 'binary=1', file], { encoding: 'utf8' }), text + '\n');
  }
});

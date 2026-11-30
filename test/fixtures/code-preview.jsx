import React from 'react';
import { createRoot } from 'react-dom/client';
import { registerCodeEngine } from '../../src/hooks/code-engine.mjs';
import * as engine from '../../src/components/code/monaco.mjs';
import { EditorView, DiffView } from '../../src/components/repository/RepositoryViews.jsx';

registerCodeEngine(async () => engine);

const long = Array.from({ length: 30 }, (_, i) => `const v${i} = ${i === 19 ? "'cambio'" : i};`).join('\n') + '\n';
const files = {
  'src/sample.js': 'const answer = 1;\nconsole.log(answer);\n',
  'docs/README.md': '# Título\n\nTexto con **negrita**.\n',
  'config/data.json': '{"a":1,"b":[true,null]}\n',
  'src/long.js': long,
};
const context = [16, 17, 18].map(i => ` const v${i} = ${i};`);
const after = [20, 21, 22].map(i => ` const v${i} = ${i};`);
const diffText = ['diff --git a/src/long.js b/src/long.js', 'index 1111111..2222222 100644', '--- a/src/long.js', '+++ b/src/long.js', '@@ -17,7 +17,7 @@', ...context, '-const v19 = 19;', "+const v19 = 'cambio';", ...after, ''].join('\n');

window.previewWrites = [];
window.previewCalls = [];
const hashes = {};
const api = async (method, payload) => {
  window.previewCalls.push([method, payload]);
  if (method === 'repo.file.read') {
    if (!(payload.path in files)) throw new Error(`No existe ${payload.path}`);
    return { content: files[payload.path], editable: true, hash: hashes[payload.path] || 'original-hash' };
  }
  if (method === 'repo.file.write') {
    window.previewWrites.push(payload);
    files[payload.path] = payload.content;
    hashes[payload.path] = `hash-${window.previewWrites.length}`;
    return { hash: hashes[payload.path], size: payload.content.length };
  }
  if (method === 'repo.diff') return { text: diffText };
  throw new Error(method);
};
const onDirty = () => {};
const root = createRoot(document.getElementById('root'));
window.mountPreview = (view = 'editor', path = 'src/sample.js') => {
  const tab = { path, tree: '/tree', treeTitle: 'Trabajo', status: 'M' };
  root.render(view === 'diff'
    ? <DiffView key={`diff:${path}`} tab={tab} api={api} workspace={{ id: 'test' }} onEdit={() => {}} />
    : <EditorView key={`edit:${path}`} tab={tab} api={api} workspace={{ id: 'test' }} onDirty={onDirty} />);
};

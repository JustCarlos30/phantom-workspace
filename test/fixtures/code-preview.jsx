import React from 'react';
import { createRoot } from 'react-dom/client';
import { EditorView, DiffView } from '../../src/components/repository/RepositoryViews.jsx';

const original = Array.from({ length: 90 }, (_, i) => `const line${i} = "${'abcd\t'.repeat(55)}";`).join('\n') + '\n';
window.previewWrites = [];
const api = async (method, payload) => {
  if (method === 'repo.file.read') return { content: original, editable: true, hash: 'original-hash' };
  if (method === 'repo.file.write') { window.previewWrites.push(payload); return { hash: 'new-hash', size: payload.content.length }; }
  if (method === 'repo.diff') return { text: '--- a/sample.js\n+++ b/sample.js\n@@ -1 +1 @@\n-const x = 1;\n+const x = 2;\n' };
  throw new Error(method);
};
const tab = { path: 'sample.js', tree: '/tree', treeTitle: 'Trabajo' };
const onDirty = () => {};
window.mountPreview = (view = 'editor') => root.render(view === 'diff' ? <DiffView tab={tab} api={api} workspace={{ id: 'test' }} /> : <EditorView tab={tab} api={api} workspace={{ id: 'test' }} onDirty={onDirty} />);
const root = createRoot(document.getElementById('root'));
window.mountPreview();

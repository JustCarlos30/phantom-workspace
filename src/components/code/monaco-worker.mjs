// Único módulo con el sufijo ?worker de Vite: los tests empaquetados con esbuild no lo importan.
export { default } from 'monaco-editor/editor/editor.worker.js?worker';

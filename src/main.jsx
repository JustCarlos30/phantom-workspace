import React from 'react';
import { createRoot } from 'react-dom/client';
import { installBrowserKeyBridge } from './hooks/browserKeyBridge.js';
import { registerCodeEngine } from './hooks/code-engine.mjs';
installBrowserKeyBridge();
async function mount() {
  if (window.location.pathname === '/mobile' && !window.phantom) {
    const { default: MobileApp } = await import('./components/MobileApp.jsx');
    createRoot(document.getElementById('root')).render(<MobileApp />);
  } else {
    registerCodeEngine(async () => {
      const [engine, { default: EditorWorker }] = await Promise.all([import('./components/code/monaco.mjs'), import('./components/code/monaco-worker.mjs')]);
      engine.useWorker(EditorWorker);
      return engine;
    });
    const [{ default: App }] = await Promise.all([import('./App.jsx'), import('./styles.css'), import('./tools.css'), import('./empty-state.css'), import('./motion.css')]);
    createRoot(document.getElementById('root')).render(<App />);
  }
}
mount();

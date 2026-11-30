import { useEffect, useState } from 'react';

// Registro del motor de código. No importa Monaco: solo main.jsx (escritorio) y los fixtures que lo necesiten registran un loader.
let loader = null, pending = null, engine = null;

export function registerCodeEngine(next) {
  loader = typeof next === 'function' ? next : null;
  pending = null;
  engine = null;
}

export function loadCodeEngine() {
  if (!loader) return Promise.resolve(null);
  pending ||= Promise.resolve().then(loader).then(value => (engine = value || null), error => {
    console.warn('Motor de código no disponible; se usa texto plano.', error);
    return null;
  });
  return pending;
}

export function useCodeEngine() {
  const [value, setValue] = useState(engine);
  useEffect(() => {
    let live = true;
    loadCodeEngine().then(next => { if (live) setValue(next); });
    return () => { live = false; };
  }, []);
  return value;
}

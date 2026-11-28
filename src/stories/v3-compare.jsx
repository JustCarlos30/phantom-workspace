import React, { useLayoutEffect } from 'react';

const directions = { a: 'Monocromo quieto', b: 'Lienzo con atmósfera', c: 'Editorial cálido' };

function clearRoot() {
  delete document.documentElement.dataset.v3;
}

function V3Root({ dir, children }) {
  useLayoutEffect(() => {
    document.documentElement.dataset.v3 = dir;
    return clearRoot;
  }, [dir]);
  return children;
}

function Frame({ label, dir, children }) {
  return <section className="v3c-frame">
    <header className="v3c-label">{label}</header>
    <div className="v3c-body" data-v3={dir}>{children}</div>
  </section>;
}

export function compareDecorator(Story, context) {
  if (context.title?.startsWith('Sistema v3')) return <Story />;
  const view = context.globals.v3view ?? 'hoy';
  const dir = directions[context.globals.v3dir] ? context.globals.v3dir : 'a';
  if (view === 'despues') return <V3Root dir={dir}><Story /></V3Root>;
  clearRoot();
  if (view !== 'lado' && view !== 'apilado') return <Story />;
  return <div className={`v3c-compare v3c-${view}`}>
    <Frame label="Hoy · producción"><Story /></Frame>
    <Frame label={`Después · ${dir.toUpperCase()} · ${directions[dir]}`} dir={dir}><Story /></Frame>
  </div>;
}

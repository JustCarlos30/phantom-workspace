import React, { Children, useLayoutEffect, useRef, useState } from 'react';

// Keep the real surface mounted during its exit: no screenshots, duplicate PTYs,
// or delayed application actions. Exiting surfaces immediately lose input ownership.
export function Presence({ children, show = !!children, onExit }) {
  const root = useRef(null), retained = useRef(null), exitCallback = useRef(onExit);
  const [mounted, setMounted] = useState(show);
  exitCallback.current = onExit;
  useLayoutEffect(() => { if (show) retained.current = children; });
  useLayoutEffect(() => {
    if (show && !mounted) { setMounted(true); return; }
    if (!mounted) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const animations = [...root.current.children].map(element => {
      const backdrop = element.matches('.popover-dismiss,.rail-scrim,.app-modal-backdrop,.tw-overlay,.main-workspace,.project-rail,.canvas-region,.toast-stack');
      const panel = element.matches('.canvas-node');
      if (show && panel) return null;
      // The live background layers (halo, ring, arrival wave) keep their own motion.
      if (element.matches('.canvas-halo,.canvas-shock,.canvas-burst')) return null;
      // Menus, sheets and toasts slide a few pixels while fading; timing comes
      // from the motion.css tokens. Reduced motion collapses duration to 0.
      const still = reduced || backdrop || panel;
      const style = getComputedStyle(document.documentElement);
      const token = name => style.getPropertyValue(name).trim();
      const pop = parseFloat(token('--dur-pop')) || 180;
      const rest = { opacity: 1, translate: '0 0' };
      const edge = { opacity: 0, translate: still ? '0 0' : show ? '0 8px' : '0 -4px' };
      return element.animate(show ? [edge, rest] : [rest, edge], {
        duration: reduced ? 0 : show ? pop : panel ? pop * .9 : pop * .65,
        easing: reduced ? 'linear' : show ? token('--ease-spring') || 'ease-out' : token('--ease-exit') || 'ease-in',
        fill: 'both',
      });
    }).filter(Boolean);
    let cancelled = false;
    Promise.all(animations.map(animation => animation.finished)).then(() => {
      if (cancelled) return;
      // An exit keeps its final frame (fill: both) until React unmounts it;
      // cancelling first repaints the surface at full opacity for a frame.
      if (!show) { retained.current = null; setMounted(false); exitCallback.current?.(); return; }
      animations.forEach(animation => animation.cancel());
    }).catch(() => {});
    return () => { cancelled = true; animations.forEach(animation => animation.cancel()); };
  }, [show, mounted]);
  if (!show && !mounted) return null;
  return <div ref={root} className="motion-presence" inert={!show} aria-hidden={!show || undefined}>{show ? children : retained.current}</div>;
}

// Retain removed keyed items until their own exit completes. Existing panels
// retain React identity, terminal streams, and keyboard focus through updates.
// Present items render straight from children; state only tracks the key order
// with exiting keys interleaved, and changes only when the set of keys does.
// An exiting Presence renders its own retained children.
export function PresenceGroup({ children }) {
  const items = Children.toArray(children), keys = items.map(item => item.key), signature = JSON.stringify(keys);
  const [state, setState] = useState(() => ({ signature, keys, order: keys }));
  let order = state.order;
  if (state.signature !== signature) {
    const present = new Set(keys), old = state.order;
    // Exiting items keep their DOM position: moving them to the end would lift a
    // closing panel above its overlapping neighbours mid-exit.
    order = [...keys];
    old.forEach((key, i) => {
      if (present.has(key)) return;
      let at = 0;
      for (let j = i - 1; j >= 0; j--) {
        const index = order.indexOf(old[j]);
        if (index >= 0) { at = index + 1; break; }
      }
      order.splice(at, 0, key);
    });
    setState({ signature, keys, order });
  }
  const byKey = new Map(items.map(item => [item.key, item]));
  return <>{order.map(key => <Presence key={key} show={byKey.has(key)} onExit={() => setState(old => old.keys.includes(key) ? old : { ...old, order: old.order.filter(k => k !== key) })}>{byKey.get(key)}</Presence>)}</>;
}

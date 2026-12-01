import React, { useEffect, useRef, useState } from 'react';
import '../activity-trace.css';

// Vida del borde (Sistema v3 · sesión): «pulse-working» es una luz en tinta que da la vuelta;
// «pulse-success», un destello único que después se retira. Sin bucle de fotogramas ni medidas:
// CSS pinta el anillo e IntersectionObserver sigue la cámara para no pintar fuera de pantalla.
export default function ActivityTrace({ state }) {
  const ring = useRef(null);
  const [over, setOver] = useState(false);
  useEffect(() => {
    const element = ring.current;
    if (!element) return undefined;
    const panel = element.parentElement;
    const visible = new IntersectionObserver(([entry]) => {
      element.dataset.visible = String(entry.isIntersecting && entry.intersectionRatio > 0);
    });
    visible.observe(panel);
    const visibility = () => { element.dataset.hidden = String(document.hidden); };
    visibility();
    document.addEventListener('visibilitychange', visibility);
    return () => { visible.disconnect(); document.removeEventListener('visibilitychange', visibility); };
  }, [over]);
  if (over) return null;
  return <span ref={ring} className="activity-trace" data-state={state} data-visible="false" aria-hidden="true" onAnimationEnd={state === 'pulse-success' ? () => setOver(true) : undefined} />;
}

import React, { useEffect, useRef, useState } from 'react';
import TitiGhost from './TitiGhost.jsx';
import '../identity.css';

export function useSpriteMotion(ref, enabled = true) {
  const [moving, setMoving] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element || !enabled) { setMoving(false); return undefined; }
    const shell = element.closest('.app-shell');
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    let intersecting = false;
    const update = () => setMoving(intersecting && !media.matches && !document.hidden
      && !shell?.classList.contains('studio-concentration')
      && !element.closest('[inert]') && element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }));
    const intersection = new IntersectionObserver(entries => { intersecting = entries[0].isIntersecting; update(); });
    intersection.observe(element);
    const mutations = new MutationObserver(update);
    // Only ancestors: observing the sprite itself would feed React's updates back.
    for (let ancestor = element.parentElement; ancestor; ancestor = ancestor.parentElement)
      mutations.observe(ancestor, { attributes: true, attributeFilter: ['class', 'style', 'inert', 'hidden'] });
    document.addEventListener('visibilitychange', update);
    media.addEventListener('change', update);
    return () => { intersection.disconnect(); mutations.disconnect(); document.removeEventListener('visibilitychange', update); media.removeEventListener('change', update); };
  }, [ref, enabled]);
  return enabled && moving;
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Decorative identity; the surrounding EmptyState always supplies the text.
    72px rig (88px box with its 1u of air) that follows the pointer with its
    eyes; 3 s after the pointer stops it goes back to rest and stops drawing. */
export default function TitiMascot() {
  const ref = useRef(null);
  const [gaze, setGaze] = useState(null);
  useEffect(() => {
    let timer = 0;
    const follow = event => {
      const r = ref.current?.getBoundingClientRect();
      if (!r) return;
      const dx = event.clientX - (r.left + r.width / 2), dy = event.clientY - (r.top + r.height / 2);
      const x = Math.round(clamp(dx / 240, -.5, .5) * 20) / 20, y = Math.round(clamp(dy / 240, -.35, .35) * 20) / 20;
      setGaze(old => (old && old[0] === x && old[1] === y ? old : [x, y]));
      clearTimeout(timer);
      timer = setTimeout(() => setGaze(null), 3000);
    };
    const leave = () => { clearTimeout(timer); setGaze(null); };
    document.addEventListener('pointermove', follow);
    document.documentElement.addEventListener('pointerleave', leave);
    return () => { clearTimeout(timer); document.removeEventListener('pointermove', follow); document.documentElement.removeEventListener('pointerleave', leave); };
  }, []);
  return <TitiGhost ref={ref} state="esperando" gaze={gaze} size={72} className="phantom-face titi-ghost titi-mascot" data-identity="hero" />;
}

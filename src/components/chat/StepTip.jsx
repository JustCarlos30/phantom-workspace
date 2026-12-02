import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

const DELAY = 250, GAP = 6, EDGE = 8;

// Hover/focus handlers for one step row. State lives in the row that is hovered; nothing is global and nothing mounts at rest.
export function useStepTip(name, text) {
  const [anchor, setAnchor] = useState(null);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  if (!text) return { bind: {}, tip: null };
  const close = () => { clearTimeout(timer.current); setAnchor(null); };
  const bind = {
    onPointerEnter: e => { const el = e.currentTarget; clearTimeout(timer.current); timer.current = setTimeout(() => setAnchor(el), DELAY); },
    onPointerLeave: close,
    onPointerDown: close,
    onFocus: e => { if (e.target === e.currentTarget && e.target.matches(':focus-visible')) setAnchor(e.currentTarget); },
    onBlur: close,
    onKeyDown: e => { if (e.key === 'Escape') close(); },
  };
  return { bind, tip: anchor ? <StepTip anchor={anchor} name={name} text={text} onClose={close} /> : null };
}

export default function StepTip({ anchor, name, text, onClose }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const tip = ref.current;
    if (!tip || !anchor?.isConnected) return;
    if (typeof tip.showPopover === 'function' && !tip.matches(':popover-open')) tip.showPopover();
    const t = anchor.getBoundingClientRect(), vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight;
    const w = tip.offsetWidth, h = tip.offsetHeight;
    const up = t.bottom + GAP + h > vh - EDGE && t.top - GAP - h >= EDGE;
    tip.style.left = `${Math.max(EDGE, Math.min(t.left, vw - EDGE - w))}px`;
    tip.style.top = `${Math.max(EDGE, Math.min(up ? t.top - GAP - h : t.bottom + GAP, vh - EDGE - h))}px`;
    tip.dataset.placement = up ? 'top' : 'bottom';
  }, [anchor, name, text]);
  useEffect(() => {
    window.addEventListener('scroll', onClose, true);
    window.addEventListener('wheel', onClose, { capture: true, passive: true });
    return () => { window.removeEventListener('scroll', onClose, true); window.removeEventListener('wheel', onClose, true); };
  }, [onClose]);
  return <div ref={ref} popover="manual" role="tooltip" className="pc-step-tip">
    {name && <span className="pc-step-tip-name">{name}</span>}
    <span className="pc-step-tip-text">{text}</span>
  </div>;
}

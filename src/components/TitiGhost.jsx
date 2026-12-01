import React, { useEffect, useRef, useState } from 'react';
import { Rig, drawGhost, LOD, ACT } from './titi/ghost.js';
import { STATES as BASE } from './titi/states-v4.js';
import { STATES as EXT } from './titi/estados.js';
import { P } from './titi/parameters.js';
import { rng, withRandom } from './titi/motion.js';
import { useSpriteMotion } from './GengarMascot.jsx';

const MOODS = { calm: 'esperando', working: 'pensando', grin: 'necesita', unsure: 'fallo', asleep: 'idle' };
const STATES = { ...BASE, ...EXT };
const REST = ['esperando', 'idle'];
const STEP = 1 / 60;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* Titi. `mood` (5 moods) keeps the 9u sprite of glyphs and rows. `state` drives
   the full rig: any state of components/titi, a directed gaze (`gaze`, [x, y]),
   a periodic glance (`glance`, every 7 s), one-off gestures (`cue`, { name }:
   asiente, encarga, esconde, sale) and `onState` when the rig moves on by itself. */
export default function TitiGhost({ mood: legacy = 'calm', state: wanted, size = 30, gaze = null, glance = null, cue = null, still = false, onState, className = '', ref: outer, ...props }) {
  const canvasRef = useRef(null);
  const simRef = useRef(null);
  const live = useRef({});
  live.current = { gaze, glance, onState };
  const [acting, setActing] = useState(false);
  const state = wanted || MOODS[legacy] || MOODS.calm;
  const rig = !!wanted;
  // No loops at rest: the rig only runs while it has something to do.
  const mood = rig ? (REST.includes(state) && !gaze && !glance && !acting ? 'calm' : 'working') : legacy;
  const moving = useSpriteMotion(canvasRef, !still && !['calm', 'asleep'].includes(mood));

  const ensure = () => {
    if (simRef.current) return simRef.current;
    const made = new Rig(P, { states: STATES, onState: key => live.current.onState?.(key) });
    simRef.current = { rig: made, random: rng(2000), t: 0, started: false };
    withRandom(rng(1000), () => made.setup());
    return simRef.current;
  };

  useEffect(() => {
    const sim = ensure();
    if (sim.started && sim.rig.G.state === state) return;
    sim.started = true;
    withRandom(sim.random, () => sim.rig.setState(state));
  }, [state]);

  useEffect(() => {
    if (!cue?.name) return undefined;
    ensure().rig.act(cue.name);
    // «esconde» holds until «sale»: it only needs the frames that take it down.
    const span = cue.name === 'esconde' ? 1 : ACT[cue.name]?.dur || 1;
    setActing(true);
    const timer = setTimeout(() => setActing(false), span * 1000 + 200);
    return () => clearTimeout(timer);
  }, [cue]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    const sim = ensure();
    const { rig: actor } = sim;
    // Rig: the buffer lands on the pixel of the requested size with 1u of air per
    // side, so jumping, sinking or throwing an arm never clips the body.
    // Mood: canonical 9u grid at u=4 (36px buffer); CSS scales it with pixelated rendering.
    const u = rig ? clamp(Math.round(size * (window.devicePixelRatio || 1) / 9), 2, 6) : 4;
    const px = 9 * u, side = rig ? px + 2 * u : px;
    canvas.width = side;
    canvas.height = side;
    let colors = null, frames = 0;
    const read = () => {
      const css = getComputedStyle(canvas);
      colors = { body: css.getPropertyValue('--identity-ink').trim() || '#ededed', dark: css.getPropertyValue('--identity-eye').trim() || '#0a0a0a', attention: css.getPropertyValue('--attention').trim() || '#f5c04a' };
    };
    const step = dt => {
      sim.t += dt;
      const target = live.current.gaze;
      if (rig) { actor.G.ptr = target; if (target) actor.G.ptrT = sim.t; }
      // Glance: without changing state, every 7 s it looks towards a point and carries on.
      const peek = live.current.glance;
      if (peek !== sim.peek) { sim.peek = peek; sim.nextPeek = sim.t + .5; }
      if (peek && sim.t >= sim.nextPeek) { actor.dart(peek, sim.t); actor.G.nextGaze = sim.t + 1.3; sim.nextPeek = sim.t + 7; }
      withRandom(sim.random, () => actor.update(dt, sim.t));
    };
    const draw = () => {
      if (!colors || frames++ % 45 === 0) read();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, side, side);
      const eye = actor.G.state === 'necesita' ? colors.attention : colors.dark;
      drawGhost(ctx, Math.round((rig ? 2.5 : 1.5) * u), rig ? 2 * u : u, u, actor.small || actor.G, { ...(LOD[u] || LOD[4]), body: colors.body, eye }, P);
    };
    let raf = 0;
    if (moving) {
      draw();
      let last = 0;
      const frame = now => {
        const dt = last ? Math.min((now - last) / 1000, 0.1) : 0;
        last = now;
        step(dt);
        draw();
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
    } else {
      // Still: advance 2 s to represent the state and draw a single frame.
      if (sim.t === 0) step(0);
      for (let i = 0; i < 120; i += 1) step(STEP);
      draw();
    }
    return () => { if (raf) cancelAnimationFrame(raf); };
  }, [state, moving, legacy, cue, size, rig]);

  const box = rig ? { width: size * 11 / 9, height: size * 11 / 9, margin: -size / 9 } : { width: size, height: size };
  const attach = element => { canvasRef.current = element; if (typeof outer === 'function') outer(element); else if (outer) outer.current = element; };
  return <canvas {...props} ref={attach} width={36} height={36} style={{ ...box, ...props.style }} aria-hidden="true" className={className} data-state={rig ? state : undefined} data-motion={moving ? 'running' : 'stopped'} />;
}

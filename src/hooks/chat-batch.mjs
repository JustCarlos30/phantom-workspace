// Pure batching of chat events: everything that arrives within one frame is
// folded in order into a single state update. Folding is the same as applying
// one by one, so the final conversation is identical.
export function foldEvents(chat, events, merge) {
  let next = chat;
  for (const event of events) next = merge(next, event);
  return next;
}

// Default scheduler: next frame, with a ~16 ms timer so a hidden window
// (where rAF is paused) still drains. Whichever fires first wins.
export function frameScheduler(raf = globalThis.requestAnimationFrame, caf = globalThis.cancelAnimationFrame) {
  return run => {
    let done = false, frame = null, timer = null;
    const fire = () => {
      if (done) return;
      done = true;
      if (frame != null && caf) caf(frame);
      clearTimeout(timer);
      run();
    };
    if (raf) frame = raf(fire);
    timer = setTimeout(fire, 16);
    return () => { done = true; if (frame != null && caf) caf(frame); clearTimeout(timer); };
  };
}

// push(event) queues; flush() applies the queue now (in order) through
// `apply(events)`; cancel() drops what is queued. A `reset` event cuts the
// batch: the queue so far is flushed first, then the event is handed to
// `onReset` instead of being queued.
export function createBatcher({ apply, onReset, schedule = frameScheduler() }) {
  let queue = [], cancelScheduled = null;
  const flush = () => {
    if (cancelScheduled) { cancelScheduled(); cancelScheduled = null; }
    if (!queue.length) return;
    const events = queue; queue = [];
    apply(events);
  };
  return {
    push(event) {
      if (event.reset && onReset) { flush(); onReset(event); return; }
      queue.push(event);
      if (!cancelScheduled) cancelScheduled = schedule(() => { cancelScheduled = null; flush(); });
    },
    flush,
    cancel() { if (cancelScheduled) { cancelScheduled(); cancelScheduled = null; } queue = []; },
    get size() { return queue.length; },
  };
}

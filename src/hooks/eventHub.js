import { applyDelta } from '../../shared/chat-delta.mjs';

// One bridge listener fans events out to any number of renderer subscribers.
export function createEventHub(register) {
  const all = new Set(), sessions = new Map(), bases = new Map();
  let unregister = null;
  const call = (callback, event) => {
    try { callback(event); } catch (e) { console.error(e); }
  };
  // A streamed chat delta becomes the full message again, against the last
  // base of that node and message; a gap drops it until the next full update.
  const chat = event => {
    const node = bases.get(event.nodeId);
    if (event.delta) {
      const base = node?.get(event.delta.id), message = base?.rev === event.delta.from ? applyDelta(base.message, event.delta) : null;
      if (!message) return null;
      node.set(message.id, { rev: event.delta.rev, message });
      const { delta: _delta, ...rest } = event;
      event = { ...rest, messages: [message] };
    } else if (Number.isInteger(event.revision) && event.running !== false) {
      const target = node || new Map();
      for (const message of event.messages ?? []) if (message?.id) target.set(message.id, { rev: event.revision, message });
      if (!node && target.size) bases.set(event.nodeId, target);
    }
    if (event.running === false || event.reset) bases.delete(event.nodeId);
    return event;
  };
  const dispatch = event => {
    if (event?.type === 'chat.update') event = chat(event);
    if (!event) return;
    for (const callback of [...all]) call(callback, event);
    if (event.type === 'connection') {
      for (const set of [...sessions.values()]) for (const callback of [...set]) call(callback, event);
    } else if (event.sessionId && sessions.has(event.sessionId)) {
      for (const callback of [...sessions.get(event.sessionId)]) call(callback, event);
    }
  };
  const retain = () => { if (!unregister) unregister = register(dispatch); };
  const release = () => {
    if (all.size || sessions.size || !unregister) return;
    const off = unregister; unregister = null; off();
  };
  return {
    subscribe(callback) {
      all.add(callback); retain();
      return () => { all.delete(callback); release(); };
    },
    subscribeSession(sessionId, callback) {
      let set = sessions.get(sessionId);
      if (!set) sessions.set(sessionId, set = new Set());
      set.add(callback); retain();
      return () => {
        set.delete(callback);
        if (!set.size && sessions.get(sessionId) === set) sessions.delete(sessionId);
        release();
      };
    },
  };
}

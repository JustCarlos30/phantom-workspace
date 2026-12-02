import { useCallback, useEffect, useRef, useState } from 'react';
import { subscribe } from './useWorkspace';
import { mergeChat } from './chatState';
import { createBatcher, foldEvents } from './chat-batch.mjs';
import { terminalDestination } from './context-view.mjs';

// The conversation of one chat card for its selected provider. The host owns
// the transcript; this hook loads it once and then follows its events.
export function useChat({ workspaceId, nodeId, provider, api, connected = true }) {
  const scope = JSON.stringify([workspaceId, nodeId, provider]);
  const [entry, setEntry] = useState(null);
  const chat = entry?.scope === scope ? entry.chat : null;
  const confirmed = useRef(null);
  const [error, setError] = useState('');
  useEffect(() => {
    setError('');
    if (!provider || !connected) return;
    let disposed = false, inflight = false, again = false;
    const load = async () => {
      if (inflight) { again = true; return; }
      inflight = true;
      try {
        const value = await api('chat.get', { workspaceId, nodeId });
        if (!disposed) {
          setEntry(current => {
            const destination = terminalDestination(value) || (current?.scope === scope && terminalDestination(current.chat));
            return { scope, chat: destination ? { ...value, terminalContinuation: destination } : value };
          });
          setError('');
        }
      } catch (e) { if (!disposed) setError(e.message); }
      finally { inflight = false; if (again && !disposed) { again = false; load(); } }
    };
    // Events of one frame fold, in order, into a single state update.
    const batch = createBatcher({
      apply: events => setEntry(current => current?.scope === scope ? { scope, chat: foldEvents(current.chat, events, mergeChat) } : current),
      onReset: () => load(),
    });
    const off = subscribe(event => {
      if (event.type !== 'chat.update' || event.nodeId !== nodeId || (event.workspaceId && event.workspaceId !== workspaceId)) return;
      // Anything that arrives mid-load or resets the thread is re-read whole.
      if (event.reset) { batch.push(event); return; }
      if (inflight) { batch.flush(); load(); return; }
      batch.push(event);
    });
    load();
    return () => { disposed = true; off(); batch.cancel(); };
  }, [workspaceId, nodeId, provider, api, connected, scope]);
  const call = useCallback((method, payload = {}) => api(method, { workspaceId, nodeId, ...payload }).then(result => { setError(''); return result; }, e => { setError(e.message); throw e; }), [api, workspaceId, nodeId]);
  const writable = (method, payload) => {
    if (terminalDestination(chat) || confirmed.current === scope) return Promise.reject(new Error('La conversación de origen quedó en solo lectura.'));
    return call(method, payload);
  };
  const send = text => writable('chat.send', { text });
  const stop = useCallback(() => call('chat.stop'), [call]);
  const clear = () => writable('chat.clear');
  const capabilities = useCallback(() => call('chat.compaction.capabilities'), [call]);
  const compact = useCallback(() => call('chat.compact'), [call]);
  const continueSession = useCallback(summary => call('chat.continue', { summary }), [call]);
  const unqueue = useCallback(id => call('chat.queue.remove', { id }), [call]);
  const resume = id => writable('chat.queue.send', { id });
  const answer = useCallback((requestId, decision) => call('chat.permission.answer', { requestId, decision }), [call]);
  const reply = useCallback((requestId, answers) => call('chat.question.answer', { requestId, answers }), [call]);
  const prepareTerminal = () => api('chat.terminal.prepare', { workspaceId, nodeId });
  const summarizeTerminal = () => api('chat.terminal.summarize', { workspaceId, nodeId });
  const continueTerminal = async summary => {
    const result = await api('chat.terminal.continue', { workspaceId, nodeId, summary });
    const { nodeId: destination, sessionId } = result;
    confirmed.current = scope;
    setEntry(current => current?.scope === scope ? { scope, chat: { ...current.chat, terminalContinuation: { status: 'done', nodeId: destination, sessionId, summary } } } : current);
    setError('');
    return result;
  };
  return { chat, error, send, stop, clear, answer, reply, unqueue, resume, capabilities, compact, continueSession, prepareTerminal, summarizeTerminal, continueTerminal };
}

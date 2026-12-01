import { useCallback, useEffect, useRef } from 'react';
import { pulseState } from './terminalBorderState.mjs';
import { LEVELS, attentionLevel } from './attention-levels.mjs';
import { alertClaims } from './desktop-alerts.mjs';
import { SIGNATURES, alertNotice, chatAlertPulse, noticeSettled, sessionAlert } from './sessionAlerts.mjs';

let audio;
const voices = new Map();

export function unlockSessionAudio() {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    if (!audio || audio.state === 'closed') audio = new AudioContext();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
  } catch { /* Audio is optional. */ }
}

export function silenceSessionAudio(id) {
  const voice = voices.get(id);
  if (voice) { try { voice.stop(); } catch { /* Already stopped. */ } voices.delete(id); }
}

// One short signature per state (SIGNATURES); a new alert cuts the previous one.
function sound(id, notes) {
  try {
    if (!audio || audio.state !== 'running' || !notes) return;
    silenceSessionAudio(id);
    const playing = [];
    for (const [frequency, at, length] of notes) {
      const oscillator = audio.createOscillator(), gain = audio.createGain(), start = audio.currentTime + at;
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.07, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + length);
      oscillator.connect(gain); gain.connect(audio.destination);
      oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
      oscillator.start(start); oscillator.stop(start + length);
      playing.push(oscillator);
    }
    const voice = { stop: () => playing.forEach(oscillator => { try { oscillator.stop(); } catch { /* Already stopped. */ } }) };
    voices.set(id, voice);
    playing.at(-1).addEventListener('ended', () => { if (voices.get(id) === voice) voices.delete(id); });
  } catch { /* Visual alerts remain available. */ }
}

// notify(text, kind, notice): `notice` carries the watched session for the
// notice recipe (dot, name, word · reason, «Ir»). notify(null, 'settle', { nodeId })
// withdraws a waiting notice once its session changes state.
export function useSessionAlerts(nodes, activity, connected, notify, chat = null) {
  const previous = useRef(new Map());
  const waiting = useRef(new Map());
  const notifyRef = useRef(notify); notifyRef.current = notify;
  useEffect(() => {
    const next = new Map();
    for (const node of nodes) {
      if (node.type !== 'terminal') continue;
      const isChat = !!node.data?.chat?.provider;
      if (isChat !== !!chat) continue;
      const session = activity[node.id];
      const identity = isChat ? `${node.data.chat.provider}:${chat.sessionId || ''}` : node.data?.sessionId;
      const ready = isChat ? !!chat : !!session && !!identity && session.id === identity;
      const pulse = isChat ? chatAlertPulse(node, chat) : pulseState(node, session);
      const watched = !!node.data?.watchAlerts;
      const result = sessionAlert(previous.current.get(node.id), { enabled: watched, connected, identity, ready, pulse });
      if (result.state) next.set(node.id, result.state);
      // While a waiting session's state is unknown, it keeps its notice and baseline.
      else if (watched && waiting.current.has(node.id) && previous.current.has(node.id)) next.set(node.id, previous.current.get(node.id));
      if (waiting.current.has(node.id) && !result.alert && noticeSettled(waiting.current.get(node.id), result.state, watched)) {
        waiting.current.delete(node.id);
        notifyRef.current?.(null, 'settle', { nodeId: node.id });
      }
      if (result.alert) {
        const notice = alertNotice(result.alert);
        if (alertClaims.claim(node.id, Date.now())) {
          const blocking = result.alert === 'pulse-error' && attentionLevel(result.alert) === LEVELS.BLOCKING;
          notifyRef.current?.(`${node.title}: ${notice.word} · ${notice.reason}.`, blocking ? 'error' : '', { nodeId: node.id, title: node.title, ...notice });
          if (notice.sticky) waiting.current.set(node.id, result.alert); else waiting.current.delete(node.id);
        }
        sound(node.id, SIGNATURES[notice.state]);
      }
    }
    // A closed panel settles its waiting notice too.
    for (const id of [...waiting.current.keys()]) if (!nodes.some(node => node.id === id)) { waiting.current.delete(id); notifyRef.current?.(null, 'settle', { nodeId: id }); }
    previous.current = next;
  }, [nodes, activity, connected, chat]);
  return useCallback(node => {
    if (node.data?.watchAlerts) silenceSessionAudio(node.id);
    else unlockSessionAudio();
  }, []);
}

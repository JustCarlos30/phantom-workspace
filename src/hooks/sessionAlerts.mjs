import { pulseState } from './terminalBorderState.mjs';

const alerts = new Set(['pulse-attention', 'pulse-turn', 'pulse-error', 'pulse-success']);

export function sessionAlert(previous, { enabled, connected, identity, ready, pulse }) {
  if (!enabled || !connected || !ready || !identity) return { state: null, alert: '' };
  const state = { identity, pulse: pulse || '' };
  return { state, alert: previous && previous.identity === identity && previous.pulse !== state.pulse && alerts.has(state.pulse) ? state.pulse : '' };
}

// The notice of a watched session: state dot, word · reason, and whether it waits
// for you. «Terminó» leaves on its own; «Te necesita» and «Falló» stay until you
// attend them or the session changes state.
const NOTICES = {
  'pulse-attention': ['attention', 'Te necesita', 'espera tu respuesta'],
  'pulse-turn': ['attention', 'Te necesita', 'espera tu turno'],
  'pulse-error': ['blocked', 'Falló', 'terminó con error'],
  'pulse-success': ['done', 'Terminó', 'terminó sin errores'],
};
export function alertNotice(pulse) {
  const notice = NOTICES[pulse];
  if (!notice) return null;
  const [state, word, reason] = notice;
  return { state, word, reason, sticky: state !== 'done' };
}

// One short signature per state, [frequency, start s, length s]: two rising
// notes, one soft note, two low notes.
export const SIGNATURES = { attention: [[660, 0, .09], [880, .11, .12]], done: [[523, 0, .16]], blocked: [[330, 0, .1], [330, .16, .14]] };

// A waiting notice settles when its session leaves the state that raised it or
// stops being watched; an unknown state (disconnected, not ready) settles nothing.
export function noticeSettled(pulse, state, watched = true) {
  return !watched || (!!state && state.pulse !== pulse);
}

export function chatAlertPulse(node, chat) {
  if (!chat) return '';
  const messages = chat.messages || [];
  const waiting = messages.some(message => (message.parts || []).some(part => (part.type === 'permission' || part.type === 'question') && part.status === 'pending'));
  const last = messages.at(-1);
  const pulse = waiting ? 'pulse-attention' : chat.running ? 'pulse-working' : last?.role === 'assistant' && last.status === 'error' ? 'pulse-error' : last?.role === 'assistant' && last.status === 'done' ? 'pulse-turn' : '';
  return pulseState(node, null, pulse);
}

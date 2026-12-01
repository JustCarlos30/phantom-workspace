// Short, readable label for a model id: «claude-opus-5-5» → «Opus 5.5».
// Ids that are not Claude-shaped (other providers, custom names) are kept as is.
const EFFORT_WORDS = { none: 'ninguno', minimal: 'mínimo', low: 'bajo', medium: 'medio', high: 'alto', xhigh: 'muy alto', max: 'máximo' };

export function modelLabel(id) {
  const text = typeof id === 'string' ? id.trim() : '';
  if (!text) return '';
  const name = text.includes('/') ? text.slice(text.lastIndexOf('/') + 1) : text;
  const match = name.match(/^(?:claude-)?(opus|sonnet|haiku|fable)(?:-(\d+(?:-\d+)?))?(?:-\d{8})?(?:\[[^\]]*\])?$/i);
  if (!match) return text;
  const family = match[1][0].toUpperCase() + match[1].slice(1).toLowerCase();
  return match[2] ? `${family} ${match[2].replace('-', '.')}` : family;
}

export function effortLabel(effort) {
  return effort ? EFFORT_WORDS[effort] || effort : 'auto';
}

// «Opus 5.5 · alto»: model and effort in one reading.
export function modelEffortLabel(model, effort) {
  return `${modelLabel(model) || 'Modelo predeterminado'} · ${effortLabel(effort)}`;
}

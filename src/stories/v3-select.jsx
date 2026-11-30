import React, { useId, useState } from 'react';
import '../../design-system/v3/tokens.css';
import '../../design-system/v3/select.css';
import { Select } from '../components/Select.jsx';
import { V3Page } from './v3-portal';

export { Select };

/* ---------- Página de la story ---------- */

const REFRESH = [
  { value: 2, label: '2 s' }, { value: 4, label: '4 s' }, { value: 10, label: '10 s' },
  { value: 30, label: '30 s' }, { value: 0, label: 'En pausa' },
];
const MODELS = [
  { value: 'opus', label: 'Opus 5.5', hint: 'Razonamiento largo' },
  { value: 'sonnet', label: 'Sonnet 5.5', hint: 'Equilibrado' },
  { value: 'haiku', label: 'Haiku 5.5', hint: 'Rápido' },
  { value: 'fable', label: 'Fable 5.2', hint: 'Sin cuota', disabled: true },
];
const BRANCHES = [
  'main', 'develop', 'feature/plugins-phantom', 'feature/select-propio', 'feature/mobile-pairing', 'feature/voz-dictado',
  'fix/terminal-resize', 'fix/scroll-chat', 'fix/git-graph-merge', 'refactor/canvas-store', 'release/0.1.0',
  'chore/storybook-10', 'docs/contrato-cards', 'hotfix/tpm-probe',
].map(name => ({ value: name, label: name }));
const PROVIDERS = [
  { label: 'Anthropic', options: [{ value: 'claude-opus-5-5', label: 'Opus 5.5', hint: '200k' }, { value: 'claude-sonnet-5-5', label: 'Sonnet 5.5', hint: '200k' }, { value: 'claude-haiku-5-5', label: 'Haiku 5.5', hint: '200k' }] },
  { label: 'Local', options: [{ value: 'qwen-coder', label: 'Qwen Coder 32B', hint: 'Ollama' }, { value: 'llama-8b', label: 'Llama 8B', hint: 'Ollama', disabled: true }] },
];

function Field({ label, msg, children }) {
  const id = useId();
  return <div className="ds-select-field">
    <label className="ds-select-label" htmlFor={`${id}-c`}>{label}</label>
    {children(`${id}-c`, msg ? `${id}-m` : undefined)}
    {msg ? <span className="ds-select-msg" id={`${id}-m`}>{msg}</span> : null}
  </div>;
}

function Demo({ label, caption, initial, tall, msg, ...props }) {
  const [value, setValue] = useState(initial);
  return <figure className={`ds-select-spec${tall ? ' ds-select-spec--tall' : ''}`}>
    <Field label={label} msg={msg}>{(id, describedby) => <Select {...props} id={id} aria-describedby={describedby} value={value} onChange={setValue} />}</Field>
    <figcaption>{caption}</figcaption>
  </figure>;
}

export function SelectPage({ dir = 'a' }) {
  return <V3Page dir={dir}>
    <header className="v3p-head">
      <h1>Desplegable</h1>
      <p>Sustituye al select nativo: la lista la dibuja Phantom, no el sistema. Prueba con ↑ ↓, Inicio, Fin, Enter, Esc o escribiendo la inicial.</p>
    </header>

    <section className="v3p-section">
      <h2>Estados</h2>
      <div className="ds-select-demo">
        <Demo label="Actualizar Git cada" caption="Cerrado · con valor" options={REFRESH} initial={4} />
        <Demo label="Modelo" caption="Con placeholder" options={MODELS} placeholder="Elegir modelo" />
        <Demo label="Frecuencia" caption="Abierto" options={REFRESH} initial={10} defaultOpen tall />
        <Demo label="Modelo" caption="Opciones con hint" options={MODELS} initial="sonnet" defaultOpen tall />
      </div>
    </section>

    <section className="v3p-section">
      <h2>Tamaños</h2>
      <div className="ds-select-demo">
        <Demo label="Frecuencia" caption="sm · 28 px" options={REFRESH} initial={2} size="sm" />
        <Demo label="Frecuencia" caption="md · 32 px" options={REFRESH} initial={2} />
      </div>
    </section>

    <section className="v3p-section">
      <h2>Deshabilitado e inválido</h2>
      <div className="ds-select-demo">
        <Demo label="Rama base" caption="Deshabilitado" options={BRANCHES} initial="main" disabled />
        <Demo label="Rama base" caption="Inválido con mensaje" options={BRANCHES} initial="release/0.1.0" invalid msg="Esa rama está congelada desde hace 3 días." />
      </div>
    </section>

    <section className="v3p-section">
      <h2>Grupos y buscador</h2>
      <div className="ds-select-demo">
        <Demo label="Modelo por proveedor" caption="Con grupos" options={PROVIDERS} initial="claude-opus-5-5" defaultOpen tall />
        <Demo label="Rama base" caption="14 ramas · buscador automático" options={BRANCHES} initial="develop" defaultOpen tall />
        <Demo label="Rama base" caption="Sin resultados" options={BRANCHES} initial="main" defaultOpen defaultQuery="hotfix/login" tall />
      </div>
    </section>
  </V3Page>;
}

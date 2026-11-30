import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import '../../design-system/v3/tokens.css';
import '../../design-system/v3/select.css';
import { V3Page } from './v3-portal';

const fold = text => String(text).normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const printable = e => e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey;

function flatten(options) {
  const groups = options.some(o => Array.isArray(o?.options)) ? options : [{ label: null, options }];
  const flat = [];
  groups.forEach((group, g) => group.options.forEach(option => flat.push({ ...option, group: g, index: flat.length })));
  return { groups, flat };
}

function renderIcon(icon) {
  if (!icon) return null;
  return React.isValidElement(icon) ? icon : React.createElement(icon, { size: 16, 'aria-hidden': true, className: 'ds-select-icon' });
}

export function Select({
  value, onChange, options = [], placeholder = 'Elegir…', size = 'md', disabled = false, invalid = false, searchable,
  id, 'aria-label': ariaLabel, 'aria-labelledby': ariaLabelledby, 'aria-describedby': ariaDescribedby,
  defaultOpen = false, defaultQuery = '',
}) {
  const auto = useId();
  const triggerId = id || `${auto}-trigger`, listId = `${auto}-list`, optId = i => `${auto}-opt-${i}`;
  const { groups, flat } = useMemo(() => flatten(options), [options]);
  const canSearch = searchable ?? flat.length > 8;
  const filter = q => (canSearch && q ? flat.filter(o => fold(o.label).includes(fold(q))) : flat);
  const firstEnabled = (list, from = 0, step = 1) => { for (let i = from; i >= 0 && i < list.length; i += step) if (!list[i].disabled) return i; return -1; };

  const [open, setOpen] = useState(defaultOpen && !disabled);
  const [query, setQuery] = useState(defaultOpen ? defaultQuery : '');
  const visible = useMemo(() => filter(query), [flat, query, canSearch]);
  const [active, setActive] = useState(() => {
    const list = filter(defaultOpen ? defaultQuery : '');
    const i = list.findIndex(o => o.value === value && !o.disabled);
    return i >= 0 ? i : firstEnabled(list);
  });
  const [placement, setPlacement] = useState('bottom');

  const rootRef = useRef(null), triggerRef = useRef(null), menuRef = useRef(null), searchRef = useRef(null);
  const optionRefs = useRef({}), userOpen = useRef(false), live = useRef(false), typed = useRef({ text: '', timer: 0 });
  const selected = flat.find(o => o.value === value);

  const openMenu = (key, q = '') => {
    const list = filter(q);
    const current = list.findIndex(o => o.value === value && !o.disabled);
    setQuery(q);
    setActive(current >= 0 && !q ? current : key === 'ArrowUp' ? firstEnabled(list, list.length - 1, -1) : firstEnabled(list));
    userOpen.current = live.current = true;
    setOpen(true);
  };
  const close = (refocus) => {
    setOpen(false);
    setQuery('');
    if (refocus) triggerRef.current?.focus();
  };
  const choose = (option) => {
    if (!option || option.disabled) return;
    if (option.value !== value) onChange?.(option.value);
    close(true);
  };
  const move = (step) => {
    const next = active < 0 ? firstEnabled(visible, step > 0 ? 0 : visible.length - 1, step) : firstEnabled(visible, active + step, step);
    if (next >= 0) setActive(next);
  };
  const typeahead = (char) => {
    const t = typed.current;
    clearTimeout(t.timer);
    t.text += fold(char);
    t.timer = setTimeout(() => { t.text = ''; }, 500);
    const repeat = [...t.text].every(c => c === t.text[0]);
    const term = repeat ? t.text[0] : t.text;
    const start = repeat ? active + 1 : Math.max(active, 0);
    for (let n = 0; n < flat.length; n++) {
      const i = (start + n) % flat.length;
      if (!flat[i].disabled && fold(flat[i].label).startsWith(term)) return i;
    }
    return -1;
  };

  const onKeyDown = (e, fromSearch = false) => {
    if (disabled) return;
    live.current = true;
    const { key } = e;
    if (!open) {
      if (key === 'Enter' || key === ' ' || key === 'ArrowDown' || key === 'ArrowUp') { e.preventDefault(); openMenu(key); }
      else if (printable(e)) {
        e.preventDefault();
        if (canSearch) openMenu(key, key);
        else { const i = typeahead(key); openMenu(key); if (i >= 0) setActive(i); }
      }
      return;
    }
    switch (key) {
      case 'ArrowDown': e.preventDefault(); move(1); break;
      case 'ArrowUp': e.preventDefault(); move(-1); break;
      case 'Home': if (!fromSearch) { e.preventDefault(); setActive(firstEnabled(visible)); } break;
      case 'End': if (!fromSearch) { e.preventDefault(); setActive(firstEnabled(visible, visible.length - 1, -1)); } break;
      case 'Enter': e.preventDefault(); choose(visible[active]); break;
      case 'Escape': e.preventDefault(); close(true); break;
      case 'Tab': triggerRef.current?.focus(); close(false); break;
      default:
        if (fromSearch || !printable(e)) break;
        e.preventDefault();
        if (key === ' ' && !typed.current.text) { choose(visible[active]); break; }
        { const i = typeahead(key); if (i >= 0) setActive(i); }
    }
  };

  useLayoutEffect(() => {
    // defaultOpen (solo demo) no mide ni roba el foco: se abre siempre abajo.
    if (!open || !userOpen.current) return;
    userOpen.current = false;
    const t = triggerRef.current.getBoundingClientRect(), h = menuRef.current.offsetHeight, gap = 4;
    const below = window.innerHeight - t.bottom - gap, above = t.top - gap;
    setPlacement(h > below && above > below ? 'top' : 'bottom');
    if (canSearch) searchRef.current?.focus();
  }, [open]);

  useEffect(() => {
    // Sin interacción (defaultOpen) no se desplaza: evita que la página salte al cargar.
    if (open && live.current && visible[active]) optionRefs.current[visible[active].index]?.scrollIntoView({ block: 'nearest' });
  }, [open, active, visible]);

  useEffect(() => {
    if (!open) return undefined;
    const outside = e => { if (!rootRef.current?.contains(e.target)) close(false); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  useEffect(() => () => clearTimeout(typed.current.timer), []);

  const activeId = open && visible[active] ? optId(visible[active].index) : undefined;
  const shown = groups.map((group, g) => ({ group, g, items: visible.filter(o => o.group === g) })).filter(s => s.items.length);

  const option = (o) => {
    const isSelected = o.value === value, vi = visible.indexOf(o);
    return <div
      key={o.index} id={optId(o.index)} ref={el => { optionRefs.current[o.index] = el; }}
      role="option" aria-selected={isSelected} aria-disabled={o.disabled || undefined}
      className="ds-select-option" data-active={vi === active ? '' : undefined}
      onPointerMove={() => { if (!o.disabled && vi !== active) setActive(vi); }}
      onMouseDown={e => e.preventDefault()}
      onClick={() => choose(o)}
    >
      {renderIcon(o.icon)}
      <span className="ds-select-option-label">{o.label}</span>
      {o.hint ? <span className="ds-select-option-hint">{o.hint}</span> : null}
      <Check size={16} className="ds-select-check" aria-hidden="true" />
    </div>;
  };

  return <div ref={rootRef} className="ds-select-root" data-size={size}>
    <button
      ref={triggerRef} id={triggerId} type="button" className="ds-select-trigger" disabled={disabled}
      role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-controls={listId}
      aria-activedescendant={canSearch ? undefined : activeId}
      aria-label={ariaLabel} aria-labelledby={ariaLabelledby} aria-describedby={ariaDescribedby}
      aria-invalid={invalid || undefined}
      onClick={() => (open ? close(true) : openMenu())}
      onKeyDown={e => onKeyDown(e)}
      onKeyUp={e => { if (e.key === ' ') e.preventDefault(); }}
    >
      {selected ? <>{renderIcon(selected.icon)}<span className="ds-select-value">{selected.label}</span></>
        : <span className="ds-select-value ds-select-placeholder">{placeholder}</span>}
      <ChevronDown size={16} className="ds-select-chevron" aria-hidden="true" />
    </button>
    {open ? <div ref={menuRef} className="ds-select-menu" data-placement={placement}>
      {canSearch ? <label className="ds-select-search">
        <Search size={16} aria-hidden="true" />
        <input
          ref={searchRef} type="text" role="combobox" aria-expanded="true" aria-controls={listId} aria-autocomplete="list"
          aria-activedescendant={activeId} aria-label="Filtrar opciones" placeholder="Buscar" value={query} autoComplete="off" spellCheck={false}
          onChange={e => { const list = filter(e.target.value); setQuery(e.target.value); setActive(firstEnabled(list)); }}
          onKeyDown={e => onKeyDown(e, true)}
        />
      </label> : null}
      <div id={listId} role="listbox" className="ds-select-list" aria-label={ariaLabel} aria-labelledby={ariaLabel ? undefined : ariaLabelledby || triggerId}>
        {shown.map(({ group, g, items }) => group.label
          ? <div key={g} role="group" className="ds-select-group" aria-labelledby={`${auto}-g${g}`}>
            <div id={`${auto}-g${g}`} role="presentation" className="ds-select-group-label">{group.label}</div>
            {items.map(option)}
          </div>
          : <div key={g} role="presentation" className="ds-select-group">{items.map(option)}</div>)}
      </div>
      {!visible.length ? <div className="ds-select-empty" role="status">Sin coincidencias</div> : null}
    </div> : null}
  </div>;
}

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

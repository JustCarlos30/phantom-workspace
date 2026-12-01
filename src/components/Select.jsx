import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import '../select.css';

const fold = text => String(text).normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const printable = e => e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey;
const GAP = 4, EDGE = 8, MAX_H = 280, MAX_W = 360;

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
  // defaultOpen (demo de Storybook) conserva el menú en línea; el resto sale en la capa superior.
  const layer = !defaultOpen;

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
      case 'Escape': e.preventDefault(); e.stopPropagation(); close(true); break;
      case 'Tab': triggerRef.current?.focus(); close(false); break;
      default:
        if (fromSearch || !printable(e)) break;
        e.preventDefault();
        if (key === ' ' && !typed.current.text) { choose(visible[active]); break; }
        { const i = typeahead(key); if (i >= 0) setActive(i); }
    }
  };

  // Capa superior (popover + fixed): coordenadas de pantalla del disparador, sin compensar transforms de ancestros.
  const place = () => {
    const menu = menuRef.current, trigger = triggerRef.current;
    if (!menu || !trigger) return;
    const t = trigger.getBoundingClientRect(), s = menu.style;
    const vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight, room = vw - 2 * EDGE;
    s.minWidth = `${Math.min(t.width, room)}px`;
    s.maxWidth = `${Math.min(Math.max(t.width, MAX_W), room)}px`;
    s.maxHeight = `${MAX_H}px`;
    const below = vh - t.bottom - GAP - EDGE, above = t.top - GAP - EDGE;
    const up = menu.offsetHeight > below && above > below;
    s.maxHeight = `${Math.max(0, Math.min(MAX_H, up ? above : below))}px`;
    const w = menu.offsetWidth, h = menu.offsetHeight;
    s.left = `${Math.max(EDGE, Math.min(t.left, vw - EDGE - w))}px`;
    s.top = `${Math.max(EDGE, Math.min(up ? t.top - GAP - h : t.bottom + GAP, vh - EDGE - h))}px`;
    menu.dataset.placement = up ? 'top' : 'bottom';
  };

  useLayoutEffect(() => {
    if (!open) return undefined;
    const menu = menuRef.current, trigger = triggerRef.current;
    const popup = layer && typeof menu.showPopover === 'function';
    if (popup && !menu.matches(':popover-open')) menu.showPopover();
    if (layer) place();
    // defaultOpen (solo demo) no mide ni roba el foco: se abre siempre abajo.
    if (userOpen.current) {
      userOpen.current = false;
      if (!layer) {
        const t = trigger.getBoundingClientRect(), h = menu.offsetHeight;
        const below = window.innerHeight - t.bottom - GAP, above = t.top - GAP;
        setPlacement(h > below && above > below ? 'top' : 'bottom');
      }
      if (canSearch) searchRef.current?.focus();
    }
    if (!layer) return undefined;
    let frame = 0;
    const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(place); };
    const sizes = new ResizeObserver(schedule);
    sizes.observe(trigger);
    sizes.observe(menu);
    const seen = new IntersectionObserver(entries => { if (!entries[entries.length - 1].isIntersecting) close(false); });
    seen.observe(trigger);
    window.addEventListener('scroll', schedule, true);
    window.addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(frame);
      sizes.disconnect();
      seen.disconnect();
      window.removeEventListener('scroll', schedule, true);
      window.removeEventListener('resize', schedule);
      if (popup && menu.matches(':popover-open')) menu.hidePopover();
    };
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
    {open ? <div ref={menuRef} className="ds-select-menu" popover={layer ? 'manual' : undefined} data-placement={layer ? undefined : placement} onClick={e => e.preventDefault()}>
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

export default Select;

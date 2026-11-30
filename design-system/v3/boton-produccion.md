# Botón v3 en producción

Receta única para los botones con texto de la app, escrita con tokens de
producción. Es la forma de `.ds-btn` (`primitives.css`, bloque «Botón»); la
comparación con lo anterior está en `src/stories/v3-buttons.jsx`.

## Base

`display: inline-flex`, `align-items` y `justify-content: center`, `gap: 8px`,
`height: 32px` (sin `min-height` mayor), `padding: 0 12px`, `border: 0`,
`border-radius: var(--r-ctl)`, `font: var(--t-control)`, `white-space: nowrap`.

## Variantes

| Variante | Cuándo | Reposo | Hover | Pulsado |
|---|---|---|---|---|
| Primario | la acción principal | `background: var(--primary)`, `color: var(--primary-ink)` | `var(--primary-hover)` | `var(--primary-press)` |
| Secundario | el botón que hoy ya tiene relleno | `background: var(--surface-2)`, `box-shadow: inset 0 0 0 1px var(--hairline)` | `background: var(--surface-3)`, anillo `inset 0 0 0 1px var(--fill-3)` | `background: var(--surface-2)` |
| Fantasma | el que hoy es transparente; conserva su color de texto (`--ink` o `--muted`) | sin caja | `background: var(--surface-3)`, `color: var(--ink)` | `background: var(--surface-2)` |
| Peligro | lo que borra | `color: var(--danger)`, `background: color-mix(in srgb, var(--danger) 12%, var(--surface))`, anillo hairline | `background: var(--error-bg)` | igual que reposo |

- Pequeño: `height: 28px`, `padding: 0 10px`.
- Deshabilitado: `opacity: .45`, `cursor: not-allowed`.

## Reglas al migrar una hoja

- Ningún botón usa `var(--r-pill)` ni sombras de elevación (`--shadow-key`).
- No se añaden declaraciones `border` nuevas: el anillo va con `box-shadow` inset.
- Se conservan nombres de clase, modificadores (`is-wide` sigue a `width: 100%`,
  `is-armed`, `aria-pressed`), selectores y las cadenas que los tests buscan.
- No se toca JSX ni reglas de foco, ni nada que no sea un botón.

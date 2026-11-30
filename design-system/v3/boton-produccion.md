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

## Botón de solo icono (`.icon-button`, toda la app)

Desde las barras del lienzo (2026-11-30). Es la forma de `.ds-btn--ghost.ds-btn--icon`.

- Base: `width: 32px`, `height: 32px`, `padding: 0`, `border: 0`,
  `border-radius: var(--r-ctl)`, `background: transparent`, `box-shadow: none`.
  Sin caja en reposo; conserva su color de texto.
- Hover: `background: var(--surface-3)`, `color: var(--ink)`.
- Pulsado: `background: var(--surface-2)`, `color: var(--ink)`.
- Activo (`.active`, `aria-pressed="true"`): plano gris `var(--surface-3)` con
  `--ink`; nunca `--on` (blanco).
- Deshabilitado: `opacity: .45`, `cursor: not-allowed`, fondo transparente.
- Denso: donde ya medía menos (cabeceras de panel, filas densas, pie de
  referencia, cabecera de hilos de comentario) queda en `28px` con el mismo radio.
- Foco suave: `outline: 0` y `box-shadow: inset 0 0 0 1px var(--ds-edge-focus),
  var(--ds-focus-ring)`, igual que `.button`. Los tokens viven en el `:root` de
  `src/canvas-ui.css`.

Los controles de las barras del lienzo (dock y navegación) usan la misma receta
fantasma de 32 px con su propio selector en `src/shell.css`; allí lo activo
incluye también `aria-checked` y `aria-expanded`.

## Reglas al migrar una hoja

- Ningún botón usa `var(--r-pill)` ni sombras de elevación (`--shadow-key`).
- No se añaden declaraciones `border` nuevas: el anillo va con `box-shadow` inset.
- Se conservan nombres de clase, modificadores (`is-wide` sigue a `width: 100%`,
  `is-armed`, `aria-pressed`), selectores y las cadenas que los tests buscan.
- No se toca JSX ni reglas de foco, ni nada que no sea un botón.

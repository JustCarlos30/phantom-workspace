---
name: Phantom Workspace
description: Negro profundo, aro único, sesión por dentro y dictado en el campo; etapas 1–5 del sistema visual v2 y el sistema v3 entero en producción: fundamentos, Sidebar (también por proyecto), botones, barras del lienzo, sesión (cabecera, hilo, terminal, compositor, niveles de zoom), lienzo (aspecto, gestos, vida y fondo vivo), color «Señal», Titi, avisos y resto de pantallas.
colors:
  accent: "#ededed"
  accent-soft: "color-mix(in srgb, var(--accent) 17%, transparent)"
  action: "#c6f135"
  bg: "#0a0a0a"
  surface: "#141414"
  surface-2: "color-mix(in srgb, var(--surface), #fff 4%)"
  surface-3: "color-mix(in srgb, var(--surface), #fff 9%)"
  menu: "var(--surface)"
  object-top: "var(--surface)"
  object-bottom: "var(--surface)"
  object-sheen: "none"
  object-fill: "var(--object-sheen), linear-gradient(var(--object-top), var(--object-bottom))"
  object-ring-width: "1px"
  object-edge-top: "color-mix(in srgb, #fff 26%, transparent)"
  object-edge-bottom: "color-mix(in srgb, #fff 7%, transparent)"
  object-ring: "linear-gradient(var(--object-edge-top), var(--object-edge-bottom))"
  selected-edge-top: "color-mix(in srgb, #fff 36%, transparent)"
  selected-edge-bottom: "color-mix(in srgb, #fff 10%, transparent)"
  menu-edge: "color-mix(in srgb, #fff 13%, transparent)"
  ink: "#ededed"
  muted: "#a1a1a1"
  ink-3: "#909090"
  hairline: "color-mix(in srgb, #fff 8%, transparent)"
  fill: "color-mix(in srgb, #fff 5%, transparent)"
  fill-2: "color-mix(in srgb, #fff 9%, transparent)"
  fill-3: "color-mix(in srgb, #fff 14%, transparent)"
  glass-tint: "var(--surface)"
  glass: "var(--surface)"
  glass-thick: "var(--surface)"
  glass-filter: "none"
  glass-sheen: "var(--object-fill)"
  ink-on-glass: "#a1a1a1"
  on: "#ededed"
  on-ink: "#0a0a0a"
  on-hover: "#ffffff"
  on-press: "#d4d4d4"
  control-fill: "#ffffff14"
  control-hover: "#ffffff1f"
  control-press: "#ffffff0a"
  row-hover: "#ffffff0a"
  row-press: "#00000040"
  row-selected: "var(--surface-3)"
  interior-flat: "var(--surface-2)"
  badge-neutral: "oklch(0.36 0.008 260)"
  badge-working: "#5d7521"
  badge-attention: "#b5872f"
  workplane: "var(--surface)"
  workplane-wash: "var(--object-fill)"
  well: "#0f0f0f"
  well-raised: "var(--surface)"
  well-terminal: "var(--well)"
  rail: "var(--surface)"
  terminal-bg: "var(--well)"
  terminal-ink: "#ededed"
  prose-ink: "#ededed"
  primary-ink: "#141414"
  note: "var(--surface-2)"
  danger: "#f27670"
  success: "#65ba83"
  warning: "var(--attention)"
  working: "#c6f135"
  attention: "#f5c04a"
  error-bg: "color-mix(in srgb, var(--danger) 15%, var(--surface))"
  mission-bg: "var(--fill-2)"
  mission-ink: "var(--muted)"
typography:
  sans: '"Geist", "Inter", "SF Pro Text", -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif'
  mono: '"Geist Mono", "Monaspace Neon", "GeistMono Nerd Font", "JetBrains Mono", "Cascadia Code", "DejaVu Sans Mono", "Liberation Mono", monospace'
  display: "600 20px/28px var(--sans)"
  title: "600 14px/20px var(--sans)"
  headline: "600 13px/20px var(--sans)"
  body: "400 13px/20px var(--sans)"
  control: "500 13px/20px var(--sans)"
  support: "400 12px/16px var(--sans)"
  micro: "500 11px/16px var(--sans)"
  code: "400 12px/18px var(--mono)"
rounded:
  mark: "4px"
  ctl: "6px"
  row: "6px"
  obj: "10px"
  isle: "10px"
  group: "max(4px, calc(var(--r-obj) - var(--box-pad)))"
  pill: "999px"
spacing:
  compact: "4px"
  field-gap: "5px"
  tool-gap: "6px"
  control-gap: "8px"
  form-gap: "10px"
  inset: "12px"
  content: "16px"
  appearance-inline: "20px"
  section: "24px"
components:
  button-primary:
    backgroundColor: "{colors.on}"
    textColor: "{colors.on-ink}"
    rounded: "{rounded.ctl}"
    padding: "0 14px"
    height: "34px"
  button-secondary:
    backgroundColor: "{colors.fill}"
    textColor: "{colors.ink}"
    rounded: "{rounded.ctl}"
    padding: "0 14px"
    height: "34px"
  canvas-bar:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.obj}"
    padding: "4px"
    height: "40px"
  dock-primary:
    backgroundColor: "var(--primary)"
    textColor: "{colors.primary-ink}"
    rounded: "{rounded.ctl}"
    padding: "0 12px 0 10px"
    height: "32px"
  icon-button:
    backgroundColor: "transparent"
    textColor: "{colors.muted}"
    rounded: "{rounded.ctl}"
    width: "32px"
    height: "32px"
  segmented:
    backgroundColor: "{colors.surface-2}"
    rounded: "{rounded.ctl}"
    padding: "2px"
    height: "32px"
  tool-button-primary:
    backgroundColor: "{colors.on}"
    textColor: "{colors.on-ink}"
    rounded: "{rounded.ctl}"
    padding: "6px 10px"
  tool-button-secondary:
    backgroundColor: "{colors.fill}"
    textColor: "{colors.ink}"
    rounded: "{rounded.ctl}"
    padding: "6px 10px"
  tool-field:
    backgroundColor: "{colors.fill}"
    textColor: "{colors.ink}"
    rounded: "{rounded.ctl}"
    padding: "7px 9px"
    width: "100%"
  project-item-active:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.ctl}"
    padding: "0 10px"
    width: "100%"
  panel-row-selected:
    backgroundColor: "{colors.surface-3}"
    textColor: "{colors.ink}"
    rounded: "{rounded.ctl}"
  tool-badge:
    backgroundColor: "{colors.fill-2}"
    textColor: "{colors.muted}"
    rounded: "{rounded.pill}"
    padding: "2px 8px"
  canvas-node:
    backgroundColor: "{colors.surface}"
    backgroundImage: "{colors.object-fill}"
    rounded: "{rounded.obj}"
  background-option:
    textColor: "{colors.ink}"
    rounded: "{rounded.obj}"
    padding: "5px 5px 9px"
---


# Design System: Phantom Workspace

Este documento describe las etapas 1–5 de [docs/design-v2.md](docs/design-v2.md), incluida «Sesión por dentro y dictado», basadas en la dirección visual aprobada por Carlos y los mocks 05/06. Sustituye el material mate, los planos translúcidos, los contornos de estado anteriores, las recetas de rail/controles/configuración, la identidad visible Gengar, las burbujas/tarjetas de conversación y el orbe de dictado. Las restricciones estáticas viven en `test/design-tokens.test.mjs`; los resultados de checks y el cierre pertenecen al controlador. La interfaz usa español.

## Reglas

### Sistema v3 en producción · fundamentos (2026-11-30)

Decisión de Carlos del 2026-11-30: el v3 manda en producción. Fuente de verdad de los valores: `design-system/v3/tokens.css` y [docs/design-system-v3.md](docs/design-system-v3.md).

- **Superficies.** Lienzo `--bg #0a0a0a`, pozo `--well #0f0f0f` (también `--well-terminal` y `--terminal-bg`), objeto `--surface #141414`. `--surface-2` y `--surface-3` siguen siendo tintes del objeto (blanco 4 % y 9 %, ≈ `#1d1d1d` y `#292929`).
- **Tinta neutra.** `--ink #ededed`, `--muted #a1a1a1`, `--ink-3 #909090` (el `#8f8f8f` del portal da 4,49:1 sobre `--surface-3`; se sube un paso para AA), `--terminal-ink` y `--prose-ink #ededed`.
- **Primario y acento.** `--on #ededed`, `--on-ink #0a0a0a`, `--on-hover #ffffff`, `--on-press #d4d4d4`. `--accent` de CSS por defecto `#ededed`; los acentos guardados (Azul, Naranja, Verde, Rojo, Marfil) no cambian. El acento solo marca foco de teclado, aro del objeto seleccionado y marca.
- **Borde y radios.** `--hairline` blanco 8 %. `--r-mark 4px`, `--r-ctl`/`--r-row 6px`, `--r-obj`/`--r-isle 10px`; `--r-group: max(4px, calc(var(--r-obj) - var(--box-pad)))` porque el padding (12 px) supera al radio.
- **Dos sombras.** Reposo sin sombra (`--shadow-rest`, `--shadow-workplane-rest: none`); lo flotante (menús, popovers, paleta, panel seleccionado o arrastrado) usa `--shadow-chrome: 0 8px 24px rgb(0 0 0 / .32)` mediante `--shadow-float` y `--shadow-workplane-lift`. El rail descansa sin sombra; desde las barras del lienzo (2026-11-30) el dock y la navegación flotan con `--shadow-chrome`.
- **Texto y fuentes.** Display 20/28·600, Título 14/20·600, Headline 13/20·600, Lectura 13/20·400, Control 13/20·500, Apoyo 12/16·400, Micro 11/16·500, Código 12/18·400 mono. Geist y Geist Mono locales (`assets/fonts`, `@font-face` en `src/studio.css`) encabezan `--sans` y `--mono`; xterm conserva su `fontFamily`.
- **No cambia.** `--working` lima, `--attention`, `--danger`, `--success` y la regla de atención N1–N3.
- **Qué se conserva de «Cromo plano, material y lienzo».** La estructura: un solo sitio para los planos (`canvas-ui.css`), tintes con `color-mix`, aliases de sombra declarados una vez en `:root`, radios concéntricos, sin blur y sin cajas dentro de cajas. **Se deroga:** los hex `#020203`/`#040405`/`#0b0b0c`, la tinta y el primario marfil, los radios 12/24, la sombra única en reposo e Inter como primera familia.

### Sistema v3 en producción · Sidebar (2026-11-30)

Composición aprobada por Carlos y entregada en tres partes (lista, pie, cabecera). Detalle y diferencias con la propuesta: [docs/design-system-v3.md](docs/design-system-v3.md), sección 7.

- **Eje único de 24 px** para iconos y marcas; el texto arranca a 56 px del borde.
- **Cabecera de 52 px en un bloque**: marca cuadrada de 24 px, proyecto en `--t-title`, espacio en `--t-support`; dos botones (proyecto y espacio) y contraer solo con hover o foco.
- **Buscar y Bandeja** como filas de 36 px bajo la cabecera; el número de la Bandeja es ámbar en mono, sin círculo.
- **Sesión de una línea de 36 px**; 56 px solo cuando te necesita, con el motivo y un único punto ámbar. Sin texto de estado ni punto por fila.
- **Grupos por estado** con 5 filas y «Mostrar N más»; «En el mapa» plegado; «Trabajando» sigue en lima.
- **Pie**: una fila por proveedor (ventanas «5 h» y «Sem») y el host en una palabra; el detalle va en el panel lateral «Uso y conexión», sin sombra, y en ventana estrecha, rail contraído o poca altura se abre sobre el rail.
- **Color de estado solo en punto, icono o palabra**; contadores del rail en mono `--t-micro` sin fondo.
- **Acento por defecto de las preferencias: sigue siendo Marfil (`#f2f0eb`, casi neutro) y no se cambia.** El v3 solo exige que el acento se use en foco, selección y marca.

### Sistema v3 en producción · botones (2026-11-30)

Aprobado por Carlos. Receta única para los botones con texto, con tokens de producción; es la forma de `.ds-btn` (`primitives.css`). Receta completa, variantes y reglas: [design-system/v3/boton-produccion.md](design-system/v3/boton-produccion.md).

- **Base.** `inline-flex` centrado, `gap: 8px`, `height: 32px` (pequeño: 28px y `padding: 0 10px`), `padding: 0 12px`, `border: 0`, `border-radius: var(--r-ctl)`, `font: var(--t-control)`, `white-space: nowrap`. Deshabilitado: `opacity: .45`, `cursor: not-allowed`.
- **Variantes.** Primario (`--primary`, `--primary-ink`; hover `--primary-hover`, pulsado `--primary-press`); secundario (`--surface-2` con anillo hairline inset; hover `--surface-3`); fantasma (sin caja, conserva `--ink` o `--muted`; hover `--surface-3`); peligro (`--danger` sobre `color-mix(in srgb, var(--danger) 12%, var(--surface))`; hover `--error-bg`).
- **Reglas.** Ningún botón usa `--r-pill` ni `--shadow-key`. No se añaden declaraciones `border`: el anillo va con `box-shadow` inset. Se conservan nombres de clase, modificadores (`is-wide`, `is-armed`, `aria-pressed`), selectores y las cadenas que buscan los tests. No se toca JSX ni reglas de foco.
- **Clases que usan la receta (8):** `.button`, `.tw-button`, `.br-button`, `.inc-button`, `.fh-button`, `.rp-button`, `.st-btn`, `.oh-action`.
- **Presupuesto de bordes (`src/tools.css`).** Si `.tw-button` pierde su `border: 1px solid var(--hairline)`, el presupuesto de `src/tools.css` en `test/design-budget.json` baja en 1 (14 → 13). Sin esa baja, el presupuesto sigue en 14.
- **Después.** `.icon-button`, el primario del dock y el foco suave (`--ds-edge-focus`, `--ds-focus-ring`) llegaron con «Sistema v3 en producción · barras del lienzo (2026-11-30)».

### Sistema v3 en producción · barras del lienzo (2026-11-30)

Mandato de Carlos del 2026-11-30: integrar en la app lo que el v3 tiene en Storybook. Especificación: `src/stories/v3-dock.jsx` (`DockV3`, `CanvasNavV3`) y `design-system/v3/dock.css`, escrita con tokens de producción en `src/shell.css` (bloque «barras del lienzo»). Componentes: `src/App.jsx` (`.create-dock`), `src/components/ActivityNotch.jsx` y `src/components/Canvas.jsx` (`.canvas-navigation`).

- **Una receta para las dos barras.** `.activity-dock` y `.canvas-navigation`: caja de 40 px (controles de 32 + 4 de relleno), radio `--r-obj` fuera y `--r-ctl` dentro, `background: var(--surface)`, hairline con `box-shadow: inset 0 0 0 1px var(--hairline)` y la sombra flotante `--shadow-chrome`; sin borde ni aro enmascarado. Separadores hairline de 16 px (`.dock-main > i`, `.canvas-navigation > i`). Se retiran la píldora de 64 px, la caja de 48 px y los tokens `--dock-control-size`, `--dock-pad`, `--dock-gap`, `--identity-size`, `--identity-inset`; `--dock-h` pasa a 40 px.
- **Controles.** Todo control es un botón fantasma de 32 px (`boton-produccion.md`): sin caja en reposo, hover `--surface-3`, pulsado `--surface-2`, activo (`aria-checked`, `aria-pressed`, `aria-expanded`) en plano gris `--surface-3`, nunca blanco; deshabilitado `.45`. Los de solo icono miden 32 × 32. El área táctil llega a `--target` (40/44 px) con un `::after`.
- **Control de estado** (`.activity-notch`, `data-state`): un botón con punto de 6 px, número en mono (`--t-code`, tope 99+), palabra («te necesita»/«te necesitan», «N en curso», «Cargando…», «Sin conexión», «Todo en orden») y, si cabe, el motivo del primero (`.notch-lead`: qué pide · dónde · desde cuándo, de `leadNeed`) tras un hairline. El color vive solo en el punto: ámbar si te necesitan, lima con latido si hay trabajo, hueco sin conexión; dato desactualizado = punto hueco tras el número (`.notch-stale`) y la causa en `aria-label` y `title`. Con Titi, la cara de 16 px sustituye al punto. Se conservan `aria-label`, `aria-expanded`, `aria-controls` y `onToggle('needs')`; con la bandeja abierta queda en plano gris.
- **Crear.** «Nueva sesión» (`.dock-primary`, `aria-label="Nueva sesión"`) es el único botón lleno: `--primary`/`--primary-ink`, 32 px, `--r-ctl`, icono más y su atajo dentro en mono (`.dock-kbd`, tinta primaria al 62 %); ocupado (`busy`) pasa a `--surface-3` con `--ink-3`. Dos grupos (`.dock-group`) separados por hairline: «Colocar en el mapa» (Navegador, Nota, Zona; solo icono, crea zona alrededor de la selección) y «Hubs del proyecto» (icono + nombre, icono en `--ink-3` hasta el hover) más «Más» (solo icono) con su menú de filas de 32 px: ↑ ↓ recorren, Esc cierra y devuelve el foco, Tab cierra y vuelve a «Más».
- **Etiqueta propia** (`.bar-tip`, `role="tooltip"`): los botones de solo icono de las dos barras dicen su nombre y su atajo en mono al pasar el ratón (400 ms) o con foco; `display: none` en reposo para no alterar la densidad. El `aria-label` se conserva; los botones dejan el `title` nativo.
- **Navegación.** Herramientas (Seleccionar V, Mover el mapa H, Comentar C) como radios fantasma en un `radiogroup` «Herramientas del canvas»; la activa en `--surface-3` con su glifo sólido; V/H/C pasan a la etiqueta; el contador de comentarios va en mono junto al icono (`.comment-count`). Menos, más, ajustar, minimapa y ayuda son iconos de `ShellIcons.jsx` del mismo trazo (`MinusIcon`, `PlusIcon`, `HelpIcon` nuevos), no caracteres; el zoom va en mono con cifras tabulares («79 %», ancho mínimo 56 px); alejar y acercar se apagan en los límites. Los popovers de zoom y de ayuda no cambian.
- **Densidades** (`useFitDensity`, sin scroll). Dock: `compact` suelta el motivo y los nombres de los hubs; `tight` además la palabra de estado y el atajo. Navegación: `compact` suelta alejar/acercar; `tight` además la mano, la ayuda y los separadores. ← → Inicio Fin recorren cada barra (`role="toolbar"`; el dock entero es la barra «Crear panel»).
- **Posición.** El dock sigue centrado abajo y la navegación abajo a la derecha sobre la misma línea de base; si el lienzo libre baja de unos 1050 px (1334 con rail, 1382 con inspector, 1666 con ambos), la navegación sube 8 px encima y el dock toma toda la fila.
- **`.icon-button` (toda la app).** Cuadrado fantasma de 32 px, `--r-ctl`, sin caja en reposo; hover `--surface-3`, pulsado `--surface-2`, activo (`.active`, `aria-pressed`) en plano gris. Donde ya medía menos queda en 28 px: cabeceras de panel, pie de referencia y cabecera de hilos de comentario. Receta en `design-system/v3/boton-produccion.md`.
- **Segmentado.** `.control-segmented` y `.st-seg` dejan la píldora: pista `--surface-2` de radio `--r-ctl` (32 px, padding 2) y opción marcada `--surface-3` con radio interior concéntrico `--r-mark`. En `chat.css` no cambia nada; en `phantom-chat.css` la pestaña marcada de `.pd-tabs` pasa de marfil a `--surface-3`; en `settings.css` solo `.st-seg`.
- **Foco suave.** `--ds-edge-hover`, `--ds-edge-focus` y `--ds-focus-ring` en el `:root` de `src/canvas-ui.css` (valores de `design-system/v3/tokens.css`). Controles de las dos barras, filas del menú «Más», `.icon-button` y `.button` dibujan `box-shadow: inset 0 0 0 1px var(--ds-edge-focus), var(--ds-focus-ring)`, sin sumar borde.
- **Bordes por hoja** (`drawnEdges`): `activity.css` 2 → 1 (el notch deja `border: 1px solid var(--hairline)`); `canvas-ui.css` 7, `shell.css` 0, `studio.css` 5, `styles.css` 24, `references.css` 8, `settings.css` 2, `phantom-chat.css` 0, `hubs.css` 0 y `identity.css` 0 sin cambio.
- **No era de esta entrega** (ya publicado el 2026-12-01 en «Titi y avisos»): Titi «a la derecha de la barra» y el dock callado en reposo. La regla de **Posición** de arriba (umbrales de 1050 a 1666 px) y la «Con Titi, la cara de 16 px sustituye al punto» quedan derogadas por «lienzo: aspecto y gestos» (`--nav-width`) y «Titi y avisos».

### Sistema v3 en producción · sesión (2026-11-30)

Mandato de Carlos del 2026-11-30, entrega 1 de 4 de la sesión: cabecera, franja de plan y forma del estado. Especificación: la tarjeta `SessionV3` de `src/stories/v3-session.jsx` (variante B, «Color: solo el punto», «Trabajando: lima») y los bloques «Cabecera», «Plan», «Bandas y avisos» y `@container ses (max-width: 520px)` de `design-system/v3/session.css`, escritos con tokens de producción. Hilo, compositor, pie de la terminal y niveles de zoom son las tres entregas siguientes.

- **Cabecera única de 40 px** (`.canvas-node > .node-header` en `src/canvas-ui.css`; una sola altura para todos los paneles, ya no 48 px en las sesiones). Una fila, relleno izquierdo 12 px, `gap` 8 px: glifo de 16 px en `--muted` (proveedor o tipo de panel; ya no se tiñe al seleccionar) · título en `--t-headline` que trunca con puntos suspensivos (mínimo 48 px) · rótulo «Orquestador» (`.node-role`: caja hairline con `box-shadow` inset, radio `--r-mark`, `--t-micro`, `--muted`) · chip de misión · estado · motivo · tiempo · interruptor. El título conserva la escala de etiqueta del mapa (`--map-label-scale`).
- **Estado = punto + palabra** (`.panel-state`, `.panel-state-mark`, `.panel-state-word`). La palabra va en `--ink` con `--t-support`; el color vive solo en el punto de 6 px redondo: lima con latido de opacidad de 2 s si trabaja (`panel-state-breathe`, quieto con movimiento reducido), ámbar si te necesita, rojo si está bloqueada o falló, verde solo con tono `success`, `--ink-3` en reposo; hueco (anillo inset de 1,5 px en `--ink-3`) sin conexión (`data-offline`, palabra «Sin conexión» de `sessionState({ connected: false })`) o finalizada (`data-state="finished"`). El motivo (`.panel-now`) va detrás en `--muted` y trunca; el tiempo (`.panel-age`) en `--ink-3` con cifras tabulares. Con menos de 520 px de cabecera (`@container node-header`) el motivo se oculta; punto y palabra nunca se cortan. El vocabulario y las reglas de tono de `session-state.mjs` no cambian.
- **Acciones** (`.node-actions`: avisos, enfocar o volver, opciones, cerrar): botones fantasma de 28 px con icono de 16 (`--muted`, hover `--surface-3`, cerrar en rojo al pasar) que flotan sobre el final de la fila, antes del interruptor, sobre `--surface`. En reposo no ocupan sitio (`position: absolute`, opacidad 0); aparecen con hover o foco dentro del panel y siempre con `hover: none` o el panel enfocado. En la vista general solo queda «Vigilar sesión», como antes; en el detalle intermedio se ocultan.
- **Interruptor Chat · Terminal** en la cabecera de toda sesión: es `ModeSwitch` (`.pc-modes`, `radiogroup` «Interfaz de la sesión») con la lógica de siempre, montado en `CanvasNode.jsx`; deshabilitado mientras el chat trabaja. Dos casillas de 28 × 24 con icono de 14 (la palabra queda para el lector de pantalla); pista `--surface-2` de radio `--r-ctl`, marcada `--surface-3` de radio `--r-mark`. Deja de ocupar fila propia en la tarjeta de terminal y de vivir en el estado vacío del chat.
- **Franja de plan** (punto 5; la implementa la tarea «franja»): sitio fijo bajo la cabecera, 32 px, hairline arriba, `--t-support`. Rótulo («Plan», «Encargo» o «Cola») en `--ink-3` `--t-micro`; fase actual «Fase N de M · nombre» en `--ink`, truncada, con su nota detrás en `--ink-3`; sin fase activa dice «Plan completo» o «Sin empezar». Una marca de 14 × 4 px por fase (`.tj-ticks > i[data-s]`): hecha `--muted`, en curso tinta, bloqueada ámbar, fallida roja, pendiente `--surface-3`; con doce fases se reparten el mismo ancho y la franja no crece. Recuento «hechas/total» en mono tabular. Nada se despliega: cada marca dice su fase, estado, encargo y nota al pasar el cursor. Mismo componente para plan, encargo de Phantom y cola del orquestador.
- **Bandas y avisos** (punto 6; «franja»): una línea de 32 px, mismo alto que la franja de plan, hairline arriba. Icono de 14 en `--ink-3` (rojo en `error`, ámbar en `attention`), entrada en `--ink` peso 500 y el resto en `--muted`, truncado; como mucho una acción fantasma de 28 px. Casos: sin conexión («Host desconectado.» y Reintentar), espera de cuota («Espera cuota. Se reanuda sola a las …», tinta: no te necesita), historial continuado en otra terminal, instalación fallida con Reintentar y sesión perdida.
- **Se conserva** arrastrar desde la cabecera, doble clic para enfocar, renombrar en línea con su error, chip de misión, vigilar sesión, menú, cerrar (`[data-panel-close]`), glifo «Responde …», `data-panel-state`, clases `pulse-*` y el resumen que ChatCard y TerminalCard suben por `onPulse`/`onSummary`.
- **Bordes por hoja** (`drawnEdges`): `canvas-ui.css` 7 → 6 y `styles.css` 24 → 23 (la cabecera deja `border-bottom: 1px solid transparent`); `shell.css`, `identity.css`, `panels.css` y `canvas-attention.css` sin bordes. Ninguna declaración `border` nueva.
- **Retirado.** La marca cuadrada y la palabra teñida, el ajuste de 96 px del título y el truco de salto de línea del estado, el contenedor `terminal-header`, la placa de color del glifo seleccionado (`identity.css`, `panels.css`) y el acento del glifo seleccionado.

### Sistema v3 en producción · hilo del chat (2026-12-01)

Entrega 2 de la sesión. Especificación: `design-system/v3/session.css` y `src/stories/v3-session.jsx`; código: `src/chat.css`.

- **Mensaje del usuario:** burbuja alineada a la derecha, `max-width: 80%`, `--surface-2`, `--r-group`, tinta `--muted`, `--t-body`; sin barra de cita (`--quote-width` y `--quote-inset` ya no se usan en `chat.css`; el orquestador conserva la suya). Se deroga «cita sin burbuja».
- **Fila de 24 px** para pasos, subagentes, encargos, cierre de encargo y error de turno (`.pc-tool-row`): icono de 14 px en `--ink-3`, verbo (`.pc-tool-label`) en `--ink` 500, objeto en code sobre `--surface-2` (`--r-mark`, `.pc-tool-detail`) y dato en `--t-micro` tabular. En curso el icono pasa a `--ink` y late (`pc-live`) y el verbo brilla; pendiente o bloqueado, icono y dato en ámbar; fallido, en rojo; la frase queda sin color. Las clases `.pc-tool-*` las comparten otros paneles (`DelegateRow` de `phantom-chat`), que heredan la fila.
- **Anidado:** lo que cuelga de una fila (22 px de sangría) lleva guía hairline; se retira la línea continua del grupo (`.pc-tools::before`).
- **Lo que la sesión te pide:** bloque bajo hairline sobre el compositor; título `--t-headline`, comando en un pozo de una línea, detalle `--t-support`, acciones de 28 px (primario y secundarios, sin `--shadow-key`); opciones de 28 px con anillo inset.
- **Cargando:** esqueleto de tres barras de 8 px (`.pc-skeleton`) y la frase de estado; el hilo se desvanece por arriba (`mask-image`, `--ds-space-4`).
- **Glifo de Phantom:** 14 px en el hilo. Selección de texto: `--accent` con `--primary-ink`.
- **Bordes:** `chat.css` 6 → 6 (el borde de la cita pasa a la guía de `.pc-delegate-now`).

### Sistema v3 en producción · terminal (2026-12-01)

Código: `src/terminal.css`, `src/terminal-journey.css`, `src/components/TerminalCard.jsx`.

- **Tarjeta:** pozo `--well-terminal` en `--t-code`; líneas `--muted`, la actual `--ink`, alineadas abajo; cursor de bloque solo si trabaja (`tj-caret`, en `terminal-journey.css`); esqueleto de tres líneas al crear; captura atenuada al `.55` sin sesión o finalizada.
- **Lo que la sesión te pide** (`.pt-need`): se contesta desde la tarjeta. Cuatro casos: confiar, pregunta en pantalla («Abrir para responder»), bloqueo de Phantom (`RunProgress`) y terminó («Revisar cambios» · «Abrir»). Hairline arriba, título `--t-headline`, línea en pozo de una línea (`.pt-need-line`), botones de 28 px (`.pt-card-action`: secundario `--surface-2` con anillo; `.is-primary` en `--primary`). «Terminó» no dice cuántos archivos: ese resumen sigue en la insignia del pie.
- **Pie de 40 px:** dónde · archivos · dictar · Intro · Abrir (o «Nueva sesión»); el estado vive solo en la cabecera. Sin conexión o sin sesión, banda de 32 px. Se retiran la píldora de cambios de 30 px y el pie de 44 px.
- **Delegados:** filas de paso de 24 px (`.tj-step`), anidado a 22 px con guía hairline de fondo.
- **Terminal abierta:** barra de 40 px con dónde · `cols × rows` · dictar · tamaño del texto · terminar; fantasmas de 28 px.
- **Bordes:** `terminal.css` 1 → 1; `terminal-journey.css` 0 → 0. Se conserva el motor xterm, la entrada del PTY y `data-session`.

### Sistema v3 en producción · compositor (2026-12-01)

Código: `src/chat.css` (`.pc-composer`, `.pc-field`), `src/voice.css`.

- **Caja** con hairline inset y `--r-group`, fondo transparente sobre el pozo; foco `--ds-edge-focus`. Relleno del compositor `0 --ds-space-2 --ds-space-2`. Campo de 20 px y **una sola fila de controles de 28 px**; se deroga la segunda fila de selectores y el divisor del compositor.
- **Selectores** rectangulares de `--r-ctl`, sin caja hasta el hover; enviar o detener es un cuadrado de 28 px en `--primary` (`--primary-ink`).
- **Medidor de contexto:** barra de 28 × 3 px y porcentaje, neutro a todo nivel; por debajo de 520 px de tarjeta sale de la fila y se abre desde «Ver opciones» (`.pc-selectors` cede con `flex: 0 10 auto` el nombre del modelo).
- **Cola y aviso de contexto:** líneas de 32 px con hairline y `--r-group` sobre el compositor. El aviso es una frase con una sola acción: desde el 70 %, «Continuar en una terminal nueva» (desactivada si hay bloqueo) cuando recibe `terminalAction`; si no, «Ver opciones».
- **Dictado:** el campo muestra el nivel real del micrófono (`.pc-input > .voice-level`, 28 × 3 px, `--voice-level`) y lo transcrito; el mismo botón de enviar termina y envía. Se deroga la píldora de 36 px con seis barras.

### Sistema v3 en producción · lienzo: aspecto y gestos (2026-12-01)

Código: `src/canvas-ui.css`, `src/hooks/canvas-snap.mjs`, `src/components/Canvas.jsx`.

- **Fondo:** transparente sobre `--bg`, sin viñeta. Rejilla «escala»: finos al 18 % y mayores al 34 % de `--ink` (`--grid-dot`, `--grid-dot-major`; +16 % mientras se mueve o redimensiona, `data-gesture`); los finos se retiran por debajo del 60 % de zoom y los mayores por debajo del 35 % (`--grid-fade-*`). ASCII, píxeles e imagen personal se conservan.
- **Panel:** aro enmascarado de 1 px en pantalla (`--overview-scale`): `--hairline`, `--ds-edge-hover` con el puntero y, seleccionado o arrastrado, 1,5 px en `--focus-ink` (blanco al 60 %). Sin sombra en reposo ni al seleccionar (se derogan `--shadow-float` y `--selected-edge-*` al seleccionar): solo flota el que se arrastra o tiene foco (`--shadow-workplane-lift`). El foco de teclado suma halo de 4 px al 24 %. Solo «Te necesita» tiñe el aro.
- **Zona:** etiqueta de texto con punto de 6 px del color de la zona y recuento en `--ink-3`; mismo aro que un panel; tinte del 4 % (8 % al arrastrar).
- **Marco de selección:** relleno al 6 % y borde de 1 px en `--focus-ink`, sin sombra.
- **Marca de borde:** flecha ámbar y título de la sesión más cercana (trunca) más «+N»; 28 px, `--r-ctl`, hairline inset, sin sombra.
- **Ocho asas:** las esquinas, cuadrados de 8 px con aro de 1,5 px en `--focus-ink`, se ven con un solo panel o zona seleccionado; los bordes solo cambian el cursor. `.resize-handle` es la esquina inferior derecha y conserva el teclado.
- **Imán** (`canvas-snap.mjs`): 8 px (`SNAP`) con guías de 1 px en `--focus-ink` hacia bordes y centros a menos de 6 px de pantalla (`GUIDE`); Alt lo suelta; interruptor «Imán» en «Vista del canvas», recordado por usuario. Etiqueta de medida o posición en `--on` / `--on-ink` y `--t-code`, a tamaño de pantalla bajo el panel.
- **Teclado:** Esc cancela el gesto; Alt + flechas mueve la selección 8 px, o 24 px con Mayús.
- **Barras en una fila:** `Canvas.jsx` mide la navegación y publica su ancho natural (`--nav-width`); marca `data-nav-lift` solo si el lienzo libre mide menos de 900 px. El hueco del dock es ese ancho + 24 px (+ 44 px de Titi si está activo). Se retiran `--tools-column` y los cuatro cortes por ancho de ventana; esto sustituye la regla de posición de «barras del lienzo» (umbrales 1050/1334/1382/1666).

### Sistema v3 en producción · color «Señal» (2026-12-01)

- **Señal:** el color del proyecto va sólido y con tinta `#0a0a0a` (`--primary-ink`) en lo que actúa: marca de proyecto, botón primario y selección de texto. Se deroga `--primary-ink: #141414`. `::selection` usa `--accent` con `--primary-ink` en `chat.css` y `canvas-ui.css`; el de `tools.css` sigue al 32 %.
- **Cambios:** `+`/`−` en `--success` y `--danger`; línea de diff al 9 % sobre `--well`; A en verde, D en rojo, M en gris.
- **Código:** palabra clave azul, texto verde, número naranja, comentarios en `--ink-3`.
- **Motores:** Claude conserva `#d97757` solo en su glifo.
- **Acentos:** Lima · Phantom (`#c6f135`) disponible; Marfil sigue por defecto. `--identity-ink` sigue neutro.

### Sistema v3 en producción · Titi y avisos (2026-12-01)

Código: `src/components/TitiGhost.jsx`, `src/components/ActivityNotch.jsx`, `src/hooks/titi-voice.mjs`, `src/shell.css`, `src/notices.css`.

- **Titi** vive fuera del dock (`.dock-titi`), a su derecha y sobre su línea de base (36 px, `left: calc(100% + 8px)`), sin descentrar el dock. Es `TitiGhost`; `PhantomFace` ya no está en `ActivityNotch`.
- **El dock calla en reposo** (`.activity-strip[data-silent]`) con «Mostrar Titi», salvo con la bandeja abierta o con Titi escondido por Concentración (entonces muestra su control con «Todo en orden»). Callado, Titi es el control: `button.dock-titi` («Todo en orden. Abrir la bandeja», `aria-expanded`, `aria-controls="activity-tray"`), sin caja ni fondo y con el foco suave del sistema; con el botón del dock visible, Titi es decorativo; mientras un agente trabaja dice el verbo y el destino del paso en curso en mono (`titiVoice`: Delegando, Leyendo, Buscando, Escribiendo, Pensando). Quien te necesita es el punto ámbar y la cuenta.
- **Concentración esconde a Titi** (`data-hidden`: baja 4 px y se desvanece) en lugar de atenuarlo.
- **Avisos** (`.app-notice`, `src/notices.css`, en `.toast-stack` de 340 px): caja `--surface`, `--r-obj`, hairline inset y `--shadow-chrome`; punto de estado de 6 px (ámbar con latido, verde, rojo; el color vive solo en el punto), nombre en `--t-headline`, «palabra · motivo» en `--muted`, «Ir» de 28 px y cerrar de 28 px. «Terminó» se va a los 6,5 s con una línea de tiempo de 1 px; «Te necesita» y «Falló» esperan. Firma de sonido por estado. `.toast` queda sin uso (se deroga el tono único); `.toast-stack` sigue. Bordes: `notices.css` 0.
- **Pendiente:** en ventana estrecha Titi (44 px) puede montarse sobre la navegación. (La bandeja y las notificaciones con Titi se hicieron: ver «Titi integrado», 2026-12-01.)

### Titi integrado (2026-12-01)

Código: `src/components/TitiGhost.jsx`, `src/components/TitiMascot.jsx`, `src/components/Glyphs.jsx`, `src/components/ActivityNotch.jsx`, `src/hooks/useAppearance.js`, `desktop/main.mjs`, `desktop/tray.mjs`, `index.html`, `src/components/MobileApp.jsx`. Titi es la única identidad de Phantom; Gengar queda retirado de la interfaz.

- **Regla que no se rompe:** como mucho un `[data-identity]` por escena. Hay dos emplazamientos: el dock (`TitiGhost` de 36 px, `data-identity="dock"`) y el estado vacío/bienvenida (`TitiMascot`, 72 px, `data-identity="hero"`, cuya mirada sigue el puntero y vuelve a reposo 3 s después de que se detenga). En cualquier otro sitio se usa el glifo operativo quieto: `PhantomGlyph` (`src/components/Glyphs.jsx`) pasa `still` y `data-operation-glyph="titi"`; `PhantomFace` es la variante que puede animarse.
- **Retiro de Gengar:** `src/components/GengarMascot.jsx` ya no tiene importadores (el catálogo de Storybook lo marca «retirado, pendiente de borrado»). `useSpriteMotion` vive ahora en `src/components/TitiMascot.jsx` y `TitiGhost` lo importa de allí.
- **Preferencias:** la v4 guarda `titi` y `titiIntensity`. `normalizeAppearance` migra las claves legadas `gengar` y `gengarIntensity` a ellas (la clave nueva manda si existe), no las conserva en el resultado y mantiene OFF si no hubo elección explícita. La interfaz dice «Mostrar Titi».
- **Escritorio:** `desktop.notify` usa `assets/phantom-icon.png` como icono de la notificación del sistema (se carga una vez y es opcional). `desktop/tray.mjs` crea la bandeja del sistema con ese icono reescalado (22 px; 16 px en Windows): clic abre la ventana, el menú ofrece «Abrir Phantom Workspace» y «Salir», y el tooltip pasa de «Phantom Workspace» a «Phantom Workspace · N sesión te necesita / sesiones te necesitan» según `desktop.badge`. Sin icono o sin soporte de bandeja no hay bandeja y la app arranca igual; la bandeja se destruye al salir. `index.html` enlaza `assets/phantom.svg` como favicon.
- **Móvil y recuperación:** el cliente móvil (`MobileApp.jsx`) usa `PhantomGlyph` en la cabecera (reposo si hay conexión, dormido si no) y en las pantallas de vinculación; la pantalla «No se pudo mostrar el espacio» usa `PhantomGlyph` con el estado «fallo». Ninguno monta `[data-identity]`.
- **Pruebas:** `test/titi-system.test.mjs` (notificación, bandeja, favicon y paquete) y las pruebas de escritorio `test/titi-identity-desktop.mjs` y `test/titi-visual.mjs`. Este texto no declara que hayan pasado; lo comunica el controlador.

### Sistema v3 en producción · vida y fondo vivo (2026-12-01)

Código: `src/components/ActivityTrace.jsx` y `src/activity-trace.css` (luz del borde), `src/canvas-motion.css` (cabecera, halo, llegada, minimapa), `src/hooks/canvas-halo.mjs` (geometría del halo, con pruebas), `src/components/canvas/CanvasNode.jsx`, `src/components/Canvas.jsx`, `src/components/Minimap.jsx`, `src/terminal-journey.css` y `src/chat.css` (paso en curso). Valores de las páginas: «Color: solo el punto» (lo que está en curso va en tinta, no en lima), «Trabajando: lima» solo en el punto y fondo «Vivo», sin matiz de proyecto. Deroga «No hay animación continua en la card» y la cometa de 5,6 s / 7 s (`--trace-duration`, `--working-head` y las longitudes 26…2,5 y 14…1,2 px desaparecen).

- **Un gesto por estado; solo «trabajando» y «te necesita» tienen bucle.**
  - **Trabajando:** una luz fina en tinta recorre el aro, una vuelta cada 3,2 s (`.activity-trace[data-state="pulse-working"]`: `conic-gradient` en un `::before` cuadrado y centrado que gira con `rotate` (solo compositor) bajo la máscara estática del aro de `--trace-width` en pantalla, capa propia con `will-change` y `contain: strict`, `steps(96)` ≈ 30 por segundo para no repintar a la frecuencia del monitor). La palabra de estado brilla de lado a lado cada 2,2 s y el verbo del paso en curso cada 2,8 s (`.tj-step[data-s="running"] > b`, `.pc-tool.is-running .pc-tool-label`), degradado `--muted → --ink → --muted` con `background-clip: text`. El cursor de la última línea parpadea a 1,1 s (`.pt-card-caret`) y la marca de la fase en curso late (`tj-pulse`). El punto sigue latiendo en lima (2 s).
  - **Te necesita:** el aro ámbar respira (opacidad de `::before` a .45, 2,4 s; no con el panel seleccionado, arrastrado o en foco) y el punto emite un anillo de 1,5 px al mismo compás.
  - **Lista / terminó:** un destello único del aro en `--success` (0,9 s; `ActivityTrace` con `pulse-success` se retira al acabar) y el punto salta una vez (escala 1,7, 420 ms). Después, quieto.
  - **Cambio de estado:** la palabra y el motivo entran con un fundido de 2 px en 180 ms (`--ds-dur-2`); `TerminalActivityStatus` se vuelve a montar con cada estado.
  - **Desfase:** cada panel trae su retraso propio (`--life-lag`, `haloLag(id)`: hasta −2,4 s, estable por panel); los pasos de un mismo hilo y la marca de la fase entran a destiempo (`nth-child`).
- **Fondo vivo** (`.canvas-halo`, hermano del panel en el mundo, debajo de todo con `z-index: -1`): una rejilla propia en una caja alineada con la del mundo (`haloBox`: el panel más 4 pasos por lado, bordes en múltiplos del paso; `haloStep` = paso de la rejilla en el mundo, que solo cambia cuando la rejilla dobla su espaciado), con máscara que se desvanece en ese alcance. Puntos de 1,25 px en pantalla.
  - Seleccionado: tinta clara al 60 %, fijo. Arrastrando: plena intensidad, va con el panel. Trabajando: `--working` al 55 %, late cada 2 s. Te necesita: ámbar al 30 % y una onda de puntos hacia fuera cada 2,4 s. Lista: dos ondas verdes y silencio. En reposo y con error: sin halo. Sin rejilla (`.studio-no-grid`), tampoco.
- **Llegada de un aviso** de una sesión vigilada (te necesita, terminó, falló; `Canvas.jsx` envuelve el `notify` de `useSessionAlerts` y `ChatAlertWatcher`): un aro del color del estado sale del panel una vez (`.canvas-burst`, 720 ms), una onda de puntos de 12 pasos por lado, más amplia que el halo, sale una vez (`.canvas-shock`, 1,1 s) y el rectángulo del panel en el minimapa late una vez (`[data-pulse]`, escala 1,6, 640 ms).
- **Límites.** Los fotogramas solo tocan opacidad, máscara, fondo y ángulo; el salto y el anillo del punto, el fundido de 2 px y el aro de llegada usan además `transform` o una sombra de anillo, como en Storybook. Nunca medidas (lo prueba `design-tokens.test.mjs`). Con «reducir movimiento» todo queda quieto: sin luz, palabra en tinta sólida, halo fijo, sin ondas, aros ni latido del minimapa. En Concentración `studio.css` detiene toda animación y además se retiran la luz, el aro y la onda de llegada; el halo queda fijo. Nada se pinta por debajo del 45 % de zoom (niveles lejos y muy lejos) ni en foco. Fuera de pantalla la luz se retira (IntersectionObserver + visibilidad del documento) y el halo queda oculto y en pausa (`visibility`, para seguir observándolo). Rendimiento: el halo se calcula al renderizar el panel memoizado y solo cambia con su geometría, su estado o el paso de la rejilla; mover la cámara no lo toca ni añade trabajo por fotograma en JavaScript.
- **Pruebas:** `src/hooks/canvas-halo.test.mjs` (paso, caja alineada, onda más amplia, estados, desfase), `test/motion-contract.test.mjs` (solo trabajando y te necesita tienen bucle; movimiento reducido y Concentración lo apagan todo) y `test/design-tokens.test.mjs` (duraciones, luz en tinta, nada en lejos/muy lejos, ningún fotograma con medidas). Bordes: ninguna declaración nueva; `design-budget.json` sin cambios.
- **Pendiente:** el cursor de la última línea del chat (en el hilo solo late la marca viva de `.pc-working`); al cargar la app, una sesión ya terminada destella una vez al verse por primera vez.

### Sistema v3 en producción · niveles de zoom (2026-12-01)

Código: `src/hooks/canvas-lod.mjs`, `src/canvas-attention.css`, `src/components/TerminalJourney.jsx`, `src/components/TerminalCard.jsx`, `src/components/ChatCard.jsx`, `src/components/Canvas.jsx`. Deroga los niveles de detalle anteriores (resumen sobre la tarjeta encogida, `.terminal-overview`, bajo 70 % «cromo secundario oculto» y bajo 45 % «tarjeta resumen» de las secciones antiguas): donde un párrafo posterior los describa, manda esta sección.

- **Cuatro niveles** (`lodOf`): completo ≥ 70 %, medio 45–70 %, lejos 25–45 %, muy lejos < 25 % (`LOD_FULL .7`, `LOD_MID .45`, `LOD_FAR .25`, tope de cámara `LOD_MIN_ZOOM .15`).
- **Reescalado.** Bajo el 70 % la cabecera, y en una sesión también el cuerpo, se componen a (ancho / k) × (alto / k) y se reescalan por k = 1 / zoom (`--lod-k`, entre 1 y 1/0,15; `lodScale`): textos, puntos y botones miden en pantalla lo mismo que a 100 %. `Canvas.jsx` publica `--lod-k` en el mundo y en cada `.canvas-node[data-lod]`; los paneles que no son sesión solo reescalan la cabecera.
- **Medio:** cabecera sin acciones, motivo, chip de misión ni interruptor; bandas, franja de plan y «Ahora» (`SessionNow`: pasos en curso, lo último dicho en 3 líneas, subagentes, encargos y archivos tocados). Si te necesita, la petición con sus botones sustituye al texto.
- **Lejos:** ficha `.pt-card.is-overview` (`data-lod="far"`) con glifo, nombre en 2 líneas (`--t-title`), punto y palabra, lo que pide o hace (`.ses-tile-what`), el primer paso y, al pie, las marcas del plan o las cifras con la acción principal.
- **Muy lejos:** punto de 10 px (6 px en ámbar), palabra en `--t-micro`, nombre en `--t-headline` y las marcas del plan a todo el ancho (`.ses-mark`).
- **Vista rápida** (`.ses-peek`): 320 px a tamaño real junto a la ficha (`left: calc(100% + 8px)`), con puntero o foco; nunca mientras se arrastra o se mueve el mapa. `--surface-2`, `--r-obj`, hairline como anillo (`--ds-edge-hover`), sin borde, con `--shadow-float`; cabecera con punto de 6 px, nombre y tiempo, estado y motivo, línea del plan, primer paso, todas las acciones y «Clic para ir · doble clic para abrir».
- **Se conserva** el motor xterm (una terminal sin enfocar pinta la ficha y monta xterm al enfocarla), el doble clic para abrir, `data-session` y `data-agent`. Nada se anima por debajo del 45 % (ver «vida y fondo vivo»).
- **Pruebas:** `src/hooks/canvas-lod.test.mjs`, `test/design-tokens.test.mjs`; `test/conversation-windows.mjs` mide la ficha y la vista rápida (Electron, sin ejecutar).

### Sistema v3 en producción · Sidebar por proyecto (2026-12-01)

Código: `src/components/SidebarPanels.jsx`, `src/hooks/sidebarModel.mjs` (`groupProjectRows`), `src/sidebar.css`.

- La cabecera de sesiones lleva el segmentado Estado | Proyecto (`.rail-seg`; 28 px, opciones de 24 px, `--t-micro`, radio `--r-mark`). La elección se recuerda en `phantom.rail.grouping` (`status` por defecto).
- En Proyecto, el abierto va primero y desplegado con sus filas vivas. Los demás van plegados con las sesiones que declaran sus nodos guardados, y pulsar una fila abre ese proyecto. El contador de «te necesitan» se suma por proyecto.
- La fila seleccionada lleva una barra de acento de 2 px (`.rail-panel-row.selected::before`, `inset-block: 4px`, `--accent`). La lista se desvanece 16 px (`mask-image`) solo donde hay contenido oculto (`data-fade-top`, `data-fade-bottom`).
- Los botones de icono del rail usan `--r-ctl` y sus teclas `--r-mark`.
- Se conserva el eje de 24 px, la fila de 36/56 px y los grupos por estado de «Sidebar» y sus entregas; esto retira «sin barra de acento ni desvanecido» y «agrupar por proyecto no está en producción».

### Sistema v3 en producción · resto de pantallas (2026-12-01)

Código: `src/settings.css`, `src/plugins.css`, `src/empty-state.css`, `src/styles.css`, `src/canvas-ui.css`, `src/chat.css`, `src/components/PluginPrimitives.jsx`, ramas, Incorporaciones, Cards, Skills y Centro de mando. Deroga: botones y segmentados en píldora o círculo, campos de 38 px, frases enteras en color de estado, interruptor de 44 × 26, discos de color en la navegación de Configuración y los triángulos nativos de `<details>`.

- **Segmentados** (`.pc-views`, `.pc-tablist`, `.sk-segments`, `.tw-tabs`, `.hub-tabs`, filtros de la bandeja): pista `--surface-2` de radio `--r-group` o `--r-ctl` y opción activa `--surface-3` en tinta, con la receta única de las barras del lienzo.
- **Campos y buscadores** de Git, Configuración, Cards, Skills y la barra superior: **32 px** sobre `--surface-2` con hairline de 1 px como sombra interior, radio `--r-ctl`, foco que cambia el borde a `--focus-ink` (`--ds-edge-focus`) sin halo; botones con foco suave; las filas conservan su foco interior. Se deroga la altura mínima de 38 px y el campo transparente de Configuración. Los presupuestos de bordes cuentan el hairline: branches 2, canvas-ui 8, chat 7, panels 1, plugins 8, shell 1.
- **Interruptor** de Configuración: 32 × 18 con pulgar de 12 px y recorrido de 14 px (`--settings-switch-width/height/thumb`); los discos de la navegación son neutros (`--surface-3`, `--muted`); el estado del proveedor es punto de 6 px con tono más palabra en tinta.
- **Color de estado solo en el punto:** motivo, bloqueo y fuente en `--muted` con un punto de 6 px que conserva el tono; ramas e Incorporaciones igual, con el título de «¿Qué pasó?» y el paso fallido en tinta; ✓ ✗ de Cards como punto.
- **Ancho de lectura** de 880 px en el Centro de mando y el contrato. Estados del Centro de mando en palabras; fechas de Cards con tope de una semana.
- **Chevrones dibujados:** un único chevron para `<details>` en `src/styles.css` (Git, Configuración, panel Phantom), que gira al abrir, sin marcador nativo.
- **Estados de pantalla:** `ResourceState` carga con esqueleto de filas y `ErrorNotice` pliega el detalle técnico.
- **Conciliación con la capa «Después»:** `--r-group` = `max(8px, calc(var(--r-obj) - var(--box-pad)))` (8 px); `--composer-fill` y `--composer-fill-lit` siguen a `--surface-2` y `--surface-3`; radios `--r-ctl` en `.pc-icon`, `.pc-permission`, `.pc-model`, `.pc-session-chip`, `.pc-reasoning`, `.pc-agent-trigger` y `.terminal-history-end`; textos mínimos de 11 px (kbd base, `.menu-kbd`, `.index-group-title`, `.pc-context-bands`, `.tool-item small`); todos los contornos de foco en `--focus-ink` en lugar de `--accent`.
- **Paridad:** `design-system/v3/parity.mjs` da 0 diferencias en las 162 stories de producción; desviaciones aceptadas: `--ink-3` `#909090` y «Trabajando» en lima.
- **Pendiente:** banda «sin conexión» con reintento en Centro de mando y Cards (necesita decisión de producto); título con «## » sin renderizar, no localizado.

### Atención y escala (2026-11-27)

Aprobado por Carlos el 2026-11-27. Cada evento se señala una vez por canal y la interfaz aguanta sus límites (25 proyectos, 25+ sesiones, 90+ pendientes, 30 tareas). Material opaco, sin blur ni `backdrop-filter`.

- Niveles y canal: **N3 Bloqueante** (pide permiso o decisión, bloqueado, error que detiene): aro y etiqueta ámbar del panel y contador «Ahora». **N2 Revisión** (terminó, espera tu turno): etiqueta del panel, sin ámbar. **N1 Actividad** (trabajando): lima `--working` en la marca, sin contador. **N0 Ruido** (pasos y logs): solo dentro de la sesión, nunca en chrome.
- Una señal por evento y canal: el mismo pendiente no se repite en cabecera del nodo, grupo, contador y toast.
- El control de estado del dock («Ahora», `.activity-notch`; ya no es una píldora desde el 2026-11-30) es el único contador global de «te necesitan»; está en el dock con el rail visible, contraído o compacto. El rail conserva solo la lista de sesiones y la cabecera no tiene campana.
- Contadores del rail y del control de estado del dock topados en «99+»; el total exacto va en `title` y en el nombre accesible. La Bandeja del orquestador conserva su propio contador.
- Grupos del rail y de la bandeja de actividad colapsables; a partir de 6 elementos se muestran los primeros y «Mostrar N más».
- Con más de 10 sesiones el rail pasa a densidad compacta. (Derogado el 2026-11-30: la densidad compacta automática se retiró; con más de 10 sesiones el reposo se pliega.)
- Con más de 8 pendientes la bandeja se agrupa por causa.
- Toasts: máximo 3 visibles, arriba a la derecha bajo la cabecera (`--top-clear`), sin tapar minimapa ni zoom.

### Cromo plano, material y lienzo (2026-11-28)

Aprobado por Carlos el 2026-11-27 (fases 3 a 5). Dirección «opaco estructurado»: sin blur ni `backdrop-filter`. Tres capas: lienzo, objeto opaco y una sola capa flotante de control.

- **Un fondo por grupo de controles.** Los controles agrupados comparten un único fondo; nada de cajas dentro de cajas. Los iconos no llevan relleno en reposo: el relleno aparece solo en hover, pulsado o activo.
- **Radios concéntricos.** Radio del hijo = radio del padre − su padding, con suelo de 4 px (`--r-group: max(4px, calc(var(--r-obj) - var(--box-pad)))`).
- **Tres planos y objeto plano.** Lienzo, pozo y objeto (valores v3 en la sección de 2026-11-30); los interiores son tintes del objeto con `color-mix` (blanco 4 % y 9 %). Sin degradado vertical ni brillo por objeto. Se conserva el aro de 1 px.
- **Sombras por alias.** `--shadow-chrome` es el único valor de sombra (flotante); `--shadow-rest`, `--shadow-float` y las elevaciones de trabajo son aliases declarados una sola vez en `:root` (reposo `none`).
- **Lienzo.** Nivel de detalle intermedio para que el cromo del nodo siga legible a zoom bajo, e indicadores en el borde de la vista que señalan lo bloqueante fuera de pantalla. Los implementan otros encargos de esta misma card.

### Paleta negra y menús (2026-11-16)

- Atención: `--attention #f5c04a`. Lo que te necesita no pinta superficies: el ámbar identifica la etiqueta y el aro exterior del panel, y las marcas compactas existentes del rail y el dock. Sin velos ni píldoras ámbar. En la bandeja, los discos de icono son `--fill-2` con el icono en el tono del estado. Ámbar significa intervención requerida; lima `--working #c6f135` significa trabajo real. Ámbar se distingue del verde apagado de éxito `#65ba83` y del rojo de error.
- La misma restricción rige en todos los paneles, incluidos terminal, chat, referencias, Skills y voz, también mediante aliases (`--warning`, `--tone`, `--pc-caution`). Los pozos no reciben lavados ni bordes ámbar. Las excepciones son el aro exterior enmascarado del panel (E2) y el disco de estado del rail (E3), nunca sus superficies. Atención no dibuja halos ni ondas de fondo. Las categorías de Configuración usan insignias OKLCH estables (E4), sin teñir el grupo. Los switches activos son `--on` marfil con indicador `--on-ink` oscuro. Verde de éxito significa éxito real (o adiciones en un diff), nunca selección o acción armada. Acento inicial/cursor de las preferencias: Marfil `#f2f0eb` (se mantiene; ver «Sistema v3 en producción · Sidebar»); tecla primaria: `--on #ededed` (antes `#ece6d8`, derogado el 2026-11-30). Las preferencias personales, sus migraciones y ANSI se conservan.

Escalera E1 (revisada el 2026-11-28; valores sustituidos por los del v3 el 2026-11-30, que derogan `#020203`/`#040405`/`#0b0b0c`): tres planos y nada más. Lienzo `--bg #0a0a0a` < pozo `--well #0f0f0f` (alias `--well-terminal`, `--terminal-bg`) < objeto `--surface #141414`. Toda elevación interior es «objeto + luz», nunca otro negro: `--surface-2` = `--surface` + blanco 4 % (`--interior-flat`), `--surface-3` = `--surface` + blanco 9 % (`--row-selected`), `--well-raised` = `--surface`. Rail, paneles, inspector, dock y flotantes comparten el mismo plano liso (`--object-top` = `--object-bottom` = `--surface`, `--object-sheen: none`); su borde es el aro degradado de 1 px (la sombra de contacto en reposo queda derogada por el v3, 2026-11-30), no un negro más. El pozo es más oscuro que el objeto, no que el lienzo. Los tokens viven solo en `src/canvas-ui.css`; `studio.css` los hereda.

Tres tintas reales: `--ink #ededed` (lo elegido y lo que se lee), `--muted #a1a1a1` (opciones y texto secundario, también en chrome), `--ink-3 #909090` (etiquetas, pistas, contadores); en 2026-11-30 el v3 derogó las tintas marfil `#f2f0eb`/`#a8a6a0`/`#8b8983`. Tinta clara neutra para teclas y selección; lima (trabajando), ámbar (te necesita), verde y rojo solo significan estado.

Menús, selects y ventanas emergentes (`src/menus.css`, único dueño, cargado al final): (1) base opaca `--menu: var(--surface)`, imagen `--object-fill` y aro enmascarado `--object-ring`, radio `--r-obj`, relleno 6 px; (2) las opciones descansan en `--muted` sin relleno, filas de 34 px (46–48 px con segunda línea), radio `--r-ctl`; (3) un solo relleno, `--fill-2`, para la fila bajo el puntero o el teclado; (4) el valor actual es `--ink`, peso 500 y su marca (check o punto), nunca un relleno ni un borde; (5) la búsqueda es la primera línea del menú, sin caja ni anillo, separada por una línea de 1 px; títulos de grupo, pistas y contadores en `--ink-3` sin negrita; (6) la acción de cierre (Nuevo espacio, Abrir carpeta) va bajo su propia línea; (7) los `<select>` nativos usan `appearance: base-select` y abren el mismo menú, con el chevrón del disparador en `--ink-3`.

La selección de un panel aclara el mismo aro: blanco al 36 % arriba y 10 % abajo, sin borde, outline ni halo adicional. El foco de teclado de los controles conserva su señal independiente. El aro no intercepta acciones (`pointer-events:none`).

### Formularios de Configuración, Cards y Skills (2026-11-18)

- **Derogado el 2026-12-01 por «Sistema v3 en producción · resto de pantallas»: campos de 32 px sobre `--surface-2` con hairline y foco `--focus-ink`; ya no hay altura mínima de 38 px ni campo transparente en Configuración.** Cards y Skills conservan campos de texto, textarea y selects con `--surface-2` y borde de 1 px `--hairline`. Configuración (E4, revisado en 6·5) usa fondo transparente sin borde y aro `inset 0 0 0 1px` de tinta al 12 % que se aclara al 40 % al enfocar. Todas estas familias usan radio `--r-ctl`, padding 8×12 px y altura mínima de 38 px. Texto a la izquierda; cantidades a la derecha. Controles en `--t-control`, comandos/identidades en mono 12/20 y ayudas en `--t-support`.
- Hover de Configuración cambia el relleno a `--control-hover`; Cards/Skills cambian el borde a `--muted`, solo en controles habilitados y editables. Foco de teclado: contorno de 2 px `--accent`, offset 2 px. Solo lectura mantiene selección/copiar y foco, con tinta `--muted`; disabled usa opacidad .55 y cursor de indisponibilidad, también dentro de fieldsets, sin hover activo.
- Búsquedas y filtros compuestos tienen una sola superficie: la caja exterior recibe borde y foco, el input/select interior es transparente. Las pistas de búsqueda usan el tipo de apoyo de 12 px. A ≤340 px de contenedor, Skills prioriza el texto del buscador sobre su icono decorativo y reduce el inset de filtros a 8 px. Los menús abiertos siguen perteneciendo a `menus.css`.
- Configuración usa grupos planos de nivel 2, `--interior-flat:#111113`, radio 12 px, sin aro ni degradado; Detalles comparte ese plano. Filas de al menos 60 px, padding 12×16 px, gap 12 px y etiqueta/ayuda separados por 4 px. Los formularios embebidos se limitan a 720 px; en compacto apilan campos largos y conservan scroll, foco y acciones. Las filas apiladas mantienen una sola columna sin wrapping lateral ni bases flex porcentuales de altura; los comandos largos se ajustan al ancho disponible conservando su texto seleccionable y copiable.
- Creación de Card/Skill: columna editable de hasta 640 px, 8 px entre label/campo/ayuda, 16 px entre campos y pares, y 24 px desde el encabezado. Grupos separados con espacio; las acciones envuelven y permanecen dentro del scroll. La misma regla rige en canvas e inspector; `panels.css` deja estos campos a su dueño en `plugins.css`.

Evidencia y límites: `docs/ui-refinement.md`. Estas reglas describen implementación; no acreditan aprobación visual humana.

### Refinamiento aprobado el 2026-11-15

La paleta histórica de carbón queda sustituida por los negros de E1. Marfil `#f2f0eb`, lima `#c6f135` para trabajo, ámbar `#f5c04a` para atención, verde `#65ba83` para éxito y rojo `#f27670` para peligro conservan su semántica. El dock descansa neutro; insignias y Titi siguen sus tokens específicos.

El chrome y los paneles son opacos, con degradado vertical neutro, sin blur, aura ni resplandor exterior.
Un aro degradado enmascarado y una sombra negra de contacto separan cada objeto del canvas.
Las teclas activas son marfil con tinta oscura; el color se reserva al estado.
Los tipos de panel comparten tono neutro y se distinguen por glifo y etiqueta.
El acento por defecto es marfil; se conservan las elecciones guardadas y las migraciones existentes.

Tipografía (derogada por el v3 el 2026-11-30: contenido, sidebar y botones 13 px, metadatos 12 px y micro 11 px, título 14/20; familia Geist local con Inter/SF/system de reserva; ver tokens): pesos 400/500/600, sin fuentes remotas. El sidebar usa tinta secundaria sin la opacidad adicional .72; el proyecto es su único título, los encabezados son micro sin icono y las filas utilitarias pesan 400. El estado no encoge: los metadatos contiguos se truncan antes que «Pide permiso». Targets 40/44 px y filas 44/56 px permanecen tokenizados.

En el sidebar, la base es `--surface` opaca con `--object-fill`; selección es `--row-selected` con texto `--ink`. La insignia conserva color y glifo al seleccionar, pasar y pulsar; ya no hay punto superpuesto. «Te necesitan» es el resumen numeral; «Pide permiso» conserva el significado específico entregado por el modelo. El apoyo es «tipo · estado · tiempo», en tinta secundaria. `buildSessionRows` reutiliza `timeOf`/`ago` sobre la sesión, omite el tiempo sin fecha válida y conserva título completo, nodo, modelo, orden estable y ownership. El estado no se recorta: los metadatos contiguos pueden elidirse y su texto completo queda en el título y la descripción accesible. No se derivan nuevos estados ni autorizaciones.

Tokens del sidebar: glifo principal 18 px/trazo 1,75, secundario 16 px; disco plano de 32 px; target de escritorio 40 px y táctil 44 px; fila de sesión/recurso 56 px y utilitaria 44 px. Ritmo 4/8/12/16 px. Las ventanas bajas conservan estos targets y permiten scroll. Los logos SVG mantienen sus siluetas compartidas y se centran en el disco; los sprites pixelados conservan sus dimensiones enteras. ARIA, foco, teclado y callbacks permanecen en los controles existentes.

Estas reglas y el frontmatter prevalecen sobre las descripciones históricas de materiales, colores, tipografía, teclas y rail. Los checks del contrato corresponden al controlador. `design-capture design-v2-e3` incorpora estados sintéticos identificados, hover/pulsado/selección, rail de 272, filas de 56, discos de 32, glifos de 18, estado sin clipping, dock de 40 (antes 64; barras del lienzo, 2026-11-30) y aire de 24; también ventana 1100 × 760 y puntero grueso. Las capturas son evidencia únicamente después de ejecutarse el check.

`node test/design-capture.mjs <etiqueta>` construye con Vite y `root`/`outDir` absolutos del worktree, y exige que los artefactos locales coincidan con la salida generada antes de lanzar Electron. Registra el hash de HEAD y carga todas sus fuentes CSS/JS/JSX/MJS de `src` como «antes»; reconstruye después las fuentes actuales con otro perfil aislado. Conserva escenas de ajustes, atención sintética, materiales, pozos neutros y estados E2, y añade las mediciones E3. Los archivos son `/tmp/opencode/design-<etiqueta>-before-*.png` y `/tmp/opencode/design-<etiqueta>-*.png`; solo son evidencia tras ejecutar el check. El detector de pintura mide el rail real, con el umbral previo. El cierre de procesos propios y el plazo total están acotados; un fallo restaura el build actual.

Tres reglas deciden casi todo. Las pruebas de tokens expresan restricciones estáticas de las dos primeras y del material.

1. **Una caja por objeto.** Solo dibuja aro lo que se puede mover o lo que flota: panel, zona, rail, islas, dock, menús. Dentro se separa con espacio, tipografía, divisores de 1 px y un paso tonal. Filas directamente sobre el rail; controles primarios marfil, secundarios con relleno y fantasmas transparentes. Sin bordes de caja ni relieve en los controles del shell. Como mucho un nivel de contenido interior; la pista de un segmentado y una insignia son partes del control.
2. **El peso lo da el estado.** Todos los objetos usan `--shadow-chrome`: `--shadow-rest`, `--shadow-float` y las dos elevaciones de trabajo son aliases de esa misma sombra negra. Selección aclara el aro existente; foco de teclado conserva su señal independiente. El trabajo real usa lima; atención ámbar, error rojo y éxito verde. La revisión de la capa SVG de actividad corresponde a E2.
3. **Material común.** Chrome y planos de trabajo comparten base opaca, degradado vertical y aro enmascarado de 1 px. Los pozos son opacos y no transmiten el color de imágenes de fondo. Sin backdrop-filter, aura ni resplandor del material. `--shadow-key`, `--shadow-well` y `--shadow-rim` son `none`. Los controles responden con tono, sin escala ni desplazamiento; la revisión de identidad corresponde a E4.

### Estado de terminal

La fila «ahora» reúne marca cuadrada de 6 px, paso legible a 13 px y antigüedad a 12 px con fecha y fuente en el título; overview conserva su resumen sin hora.
La píldora de trabajo usa una marca cuadrada pixelada; lima `--working` para trabajo y ámbar `--attention` para atención.
La línea actual usa una marca lima trabajando y ámbar al pedir permiso o ceder el turno. Solo trabajo recibe borde superior y lavado lima estático del 7 %; atención conserva el pozo neutro, sin lavado ni anillo. Su etiqueta ámbar descansa sobre `--fill-2`; la acción primaria es marfil.
*Derogado el 2026-12-01 por «Sistema v3 en producción · vida y fondo vivo» (trabajando y te necesita tienen bucle):* ~~No hay animación continua en la card: solo `materialize` al cambiar de paso,~~ desactivada con movimiento reducido; el único bucle es la marca de trabajo del header. El punto de sesión (`status-dot`) es tinta (`--muted`/`--ink-3`) y en foco solo se muestra cuando la sesión no está en ejecución.
El recorrido (`terminalJourney`) toma tono y palabra de `sessionState()`: working lima, attention ámbar, error rojo, success verde solo con integración hecha, idle en tinta `--muted`; «Lista para revisar», «Terminó», «Sin conexión» y la ausencia de datos son idle, nunca verde. Sus verbos de actividad son los de `stepVerb` («Ejecutando» + detalle).

### Tokens (`src/canvas-ui.css`, bloque `:root`)

| Token | Valor | Uso |
|---|---|---|
| `--r-ctl` / `--r-row` | 6 px | Controles y realce rectangular de filas (v3, 2026-11-30; antes 12 px) |
| `--r-obj` | 10 px | Objetos: paneles, menús, popovers, barras (v3; antes 24 px) |
| `--r-isle` | 10 px | Islas que flotan: rail, inspector, paleta (v3; antes 24 px). Dock y navegación usan `--r-obj` desde las barras del lienzo |
| `--r-mark` | 4 px | Marcas de menos de 20 px: kbd, casilla, scrollbar. No es una superficie |
| `--r-pill` | 999 px | Chips y estados. No es una superficie |
| `--bg` / `--terminal-bg` | `#0a0a0a` / `var(--well)` | Lienzo y terminal |
| `--surface` / `--surface-2` / `--surface-3` | `#141414` / `--surface` + blanco 4 % / `--surface` + blanco 9 % (`color-mix`) | Base de objeto / campos / selección de fila |
| `--object-top` / `--object-bottom` | ambos `var(--surface)` | Objeto plano, sin degradado |
| `--object-sheen` | `none` | Sin brillo por objeto |
| `--object-fill` | `var(--object-sheen), linear-gradient(var(--object-top), var(--object-bottom))` | Imagen lisa del objeto, separada de la base opaca |
| `--object-ring-width` | 1 px | Aro enmascarado; overview compensa el zoom con `--ov` |
| `--object-edge-top` / `--object-edge-bottom` | blanco al 26 % / 7 % | Extremos del aro |
| `--object-ring` | `linear-gradient(var(--object-edge-top), var(--object-edge-bottom))` | Único contorno del objeto |
| `--selected-edge-top` / `--selected-edge-bottom` | blanco al 36 % / 10 % | Selección sobre el mismo recorrido |
| `--hairline` | blanco al 8 % | Divisores y bordes interiores existentes |
| `--shadow-chrome` | `0 8px 24px rgb(0 0 0 / .32)` | Única sombra, solo en lo flotante (v3; antes `0 1px 2px #000, 0 16px 32px -16px #000` en reposo) |
| `--shadow-key` / `--shadow-well` / `--shadow-rim` | `none` | Sin relieve de control |
| `--glass-tint` | `var(--surface)` | Negro independiente del acento |
| `--glass` / `--glass-thick` | ambos `var(--surface)` | Bases opacas |
| `--menu` | `var(--surface)` | Base del mismo material, bajo control de menus.css |
| `--menu-edge` | blanco al 13 % | Compatibilidad; no dibuja otro contorno |
| `--glass-filter` | `none` | Chrome sin blur |
| `--glass-sheen` | `var(--object-fill)` | Imagen lisa del objeto |
| `--ink-3` / `--muted` | `#909090` / `#a1a1a1`; `--ink` `#ededed`; los menús conservan estos tres niveles también en chrome | Metadatos, texto secundario e iconos en reposo |
| `--ink-on-glass` | `#a1a1a1`; más clara con transparencia reducida o contraste aumentado | Tinta secundaria local del chrome |
| `--on` / `--on-ink` | `#ededed` / `#0a0a0a` | Primaria (el segmento seleccionado es `--surface-3` desde el 2026-11-30) |
| `--on-hover` / `--on-press` | `#ffffff` / `#d4d4d4` | Feedback de primaria |
| `--sans` / `--mono` | `"Geist", "Inter", "SF Pro Text", … sans-serif` / `"Geist Mono", "Monaspace Neon", … monospace` | Familias; Geist y Geist Mono locales (`assets/fonts`) |
| `--t-display` / `--t-title` / `--t-headline` / `--t-body` | `600 20px/28px` / `600 14px/20px` / `600 13px/20px` / `400 13px/20px` | Roles de texto (v3; mínimo 11 px) |
| `--t-control` / `--t-support` / `--t-micro` / `--t-code` | `500 13px/20px` / `400 12px/16px` / `500 11px/16px` / `400 12px/18px` mono | Controles, apoyo, micro y código |
| `--control-fill` / `--control-hover` / `--control-press` | `#ffffff14` / `#ffffff1f` / `#ffffff0a` | Secundaria plana |
| `--row-hover` / `--row-press` | `#ffffff0a` / `#00000040` | Fila completa, sin movimiento |
| `--control-size` | 36 px | Buscador y Bandeja de la barra superior; área de interacción independiente (`--dock-control-size` retirado el 2026-11-30) |
| `--seg-height` / `--seg-pad` / `--seg-gap` | 32 / 2 / 2 px | Pista `--surface-2` en `--r-ctl`, opciones de 28 px en `--r-mark` (barras del lienzo; antes 36/4/4 y píldora) |
| `--rail-width` / `--gutter` | 272 / 12 px | Rail expandido y margen exterior |
| `--dock-h` / `--dock-clearance` | 40 / 36 px | Caja de las barras del lienzo (32 + 4 + 4) y aire inferior (antes 64; `--dock-pad` y `--dock-gap` retirados) |
| `--ds-edge-hover` / `--ds-edge-focus` / `--ds-focus-ring` | blanco 16 % / acento 55 % / `0 0 0 3px` acento 18 % | Foco suave del v3, dibujado con `box-shadow` |
| `--workplane` | `var(--surface)` | Base opaca de conversación/terminal |
| `--workplane-wash` | `var(--object-fill)` | Mismo plano liso del chrome |
| `--well` | `#0f0f0f` | Pozo opaco del chat lateral |
| `--well-raised` | `var(--surface)` | Campo de escritura opaco |
| `--well-terminal` | `var(--well)` | Hilo de chat del canvas y salida de terminal opacos |
| `--ease-spring` / `--dur-spring` | `var(--ease-settle)` / `var(--dur-open)` | Aliases de compatibilidad; sin rebote |
| `--dur-fast` | 120 ms | Transición tonal lineal de controles/filas |
| `--shadow-rest` / `--shadow-float` | `var(--shadow-chrome)`, declarados una sola vez | Mismo contacto en reposo, selección, arrastre y foco |
| `--shadow-workplane-rest` / `--shadow-workplane-lift` | `var(--shadow-chrome)` | Aliases de compatibilidad para conversaciones y terminales |
| `--action` | `#c6f135` | Acción de estado; alias de `--working` |
| `--working` | `#c6f135` | Trabajo en curso |
| `--attention` | `#f5c04a` | Permiso/pregunta pendientes, turno que necesita al usuario |

`test/design-tokens.test.mjs` restringe radios, sombras, tokens retirados y presupuesto exacto por hoja. E1 exige negros, degradado opaco, aro único, sombra común y ausencia de blur. E2 permite cometa de trabajo, realce finito y aro ámbar; E3 añade insignias planas de estado y paleta estable, rail/controles/segmentado/hover/dock, conservando rastreo transitivo de aliases. E4 exige grupos planos, controles sin borde, geometría de switches, contacto exclusivo del slider, paleta de categorías y Titi compartido con claves heredadas. Mantiene AA de 4,5:1 para texto y 3:1 para indicadores, incluidas escritura, imagen blanca, teclas e insignias. Conserva las restricciones de compositor, preferencias, ANSI y modelos indicadas en `docs/design-v2.md`. Las aserciones estáticas no acreditan ejecución ni aceptación visual.

Sin pestañas laterales de color para categorías: el tipo se lee en glifo y etiqueta. Skills usa libro; `ShellIcons.jsx` exporta `BookIcon` y lo asocia a `phantom-skills`.

Presupuesto E1 con el mismo algoritmo `drawnEdges` (declaraciones `border`, incluidos divisores y bordes transparentes; máscaras no cuentan):

| Hoja | Antes → E1 | Delta y motivo |
|---|---|---|
| `canvas-ui.css` | 20 → 7 | −13: dos reglas comunes de islas, `.canvas-node`, `.zone-selection/.group-selection`, `.tw-palette/.tw-voice/.app-dialog`, `.agent-editor`, rail expandido y contraído, `.workspace-identity/.header-controls`, `.focus-return`, `.inspector-host`, cabecera responsive y `.activity-dock`; sus bordes pasan al aro único |
| `chat.css` | 13 → 10 | −3: `.pc-agent-menu`, `.pc-models`, `.pc-effort-menu`; aro común de menú |
| `sidebar.css` | 1 → 0 | `.context-menu-panel`; aro común |
| `phantom-chat.css` | 1 → 0 | `.phantom-chat`; aro común |
| `menus.css` | 1 → 0 | `::picker(select)`; aro enmascarado |
| `studio.css` / `terminal.css` | 7 / 1 → 7 / 1 | Sin delta |

En E1, shell y settings conservaban cero declaraciones contadas; E4 introduce los deltas siguientes, sin margen para etapas futuras.

Delta E3: `sidebar.css` **0 → 1**, por `border-block: var(--row-air) solid transparent` del selector compartido `.rail-attention, .rail-map-action, .rail-panel-row`. Son 2 px transparentes arriba/abajo, 4 px de aire entre realces; no dibujan contorno. El divisor entre grupos es un pseudo-elemento de 1 px y opacidad transitoria, sin alterar el espacio. `canvas-ui.css` conserva **7**, `shell.css` **0** y el resto conserva los recuentos exactos anteriores.

Delta E4: `settings.css` **0 → 2** por los dos `border-block` transparentes de `.st-nav li button` y `.st-row` (aire de interacción, sin contorno). Divisores de listas/categorías/Detalles: pseudo-elementos de 1 px, no bordes de caja; la sangría es 60 px con insignia y 16 px sin ella. `studio.css` **7 → 5**: `.interface-scale select` y `.background-option` pierden sus bordes. Se retiran también outlines de selección de muestras, que no contaban en el algoritmo. `canvas-ui.css` queda en **7**, `identity.css` y `shell.css` en **0**. Los demás valores de `test/design-budget.json` permanecen exactos. El contacto del slider se permite solo en `.st-slider`; no sirve de excepción para grupos ni botones.

Delta E5: `chat.css` **10 → 8**. Se retiran cinco bordes de caja: `.pc-field`, `.pc-ask`, `.pc-question`, `.pc-option` y `.pc-option-input`; se incorporan tres declaraciones: barra marfil de `.pc-message.is-user`, divisor superior de `.pc-composer` y aire transparente `border-block` de `.pc-session-row`. Las guías de actividad y divisores entre filas son pseudo-elementos de 1 px, sin aro ni sombra. Se conservan los otros cinco bordes de contenido (pasos, razonamiento, cita Markdown, imagen y división entre preguntas). `canvas-ui.css` conserva **7**, `terminal.css` **1**, `phantom-chat.css` y `voice.css` **0**. El presupuesto no contiene holgura.

Delta etapa 6·2a: `chat.css` **8 → 7**. Se retira el divisor superior de `.pc-composer`: el compositor comparte el pozo del hilo y la isla se distingue por relleno y aro `box-shadow` inset, sin bordes nuevos.

Delta de `.pc-card`: `plugins.css` **8 → 7**. Se elimina su borde para quitar la caja interior; hover y selección se expresan con los tonos compartidos `--row-hover` y `--row-selected`, sin añadir bordes.

E5 amplía las restricciones a la lectura 14/20, cita sin burbuja, insignias estables de sesión, actividad sin tarjetas, compositor a sangre, vista previa independiente del borrador y medidor de nivel real. `test/subagent-card-width.test.mjs` conserva min-width cero, columna `minmax(0,1fr)` y contención de descendientes; añade ausencia de tarjeta y wrapping del estado. Los umbrales AA permanecen y se incluye `--prose-ink:#d9d6cf`.

`test/design-capture.mjs design-v2-e5` incorpora `session-new`, `session-working` y `session-dictating`, cada una a 1520×980 y 1100×760, además de progreso medido y dictado con movimiento reducido. Usa componentes del build con conversaciones, subagentes y respuestas ASR marcadas **SYNTHETIC**, audio de oscilador WebAudio y perfil aislado. Comprueba receta común en mapa/foco/lateral, ausencia de porcentaje sin total, detalles con teclado, barras en silencio, cancelación conservando borrador y Enter repetido con una única entrega final. `voice-desktop.mjs` añade X/Esc/cambio de proyecto con resultado tardío, conserva errores/permisos e inserción revisada sin Enter; los scripts de compositor y planos usan el build de Vite. Estas son comprobaciones declaradas: su ejecución, capturas resultantes y cierre los informa Phantom.

## Arquitectura de información

Dirección aprobada por Carlos el 2026-11-14 («que todo se sienta fácil», referencia One UI y Apple). Mocks en `.impeccable/mocks/dx/`.

**Una línea por estado, una acción por fila.** Cada fila lleva un título humano (el nombre de la sesión, nunca un UUID), una palabra de estado, una línea de detalle y como mucho una acción principal. Lo técnico (rutas, identificadores, JSON, salida cruda) vive detrás de un `<details>` llamado «Detalles». La interfaz no explica lo que no hace.

**Ramas.** Filtro por estado con contadores y grupo «Ya en main» plegable con su limpieza. Las acciones en lote viven en la cabecera de su grupo; los avisos ok son efímeros (6 s). En estrecho, el chip baja bajo el texto y la acción permanece a la derecha.

**Cinco destinos, no veinticinco paneles.** El dock separa crear (Terminal, Navegador, Nota, Zona) de ir (Trabajo, Git, Servicios, Contexto, Automatizar). Cada destino es un panel con pestañas (`src/hooks/hubs.mjs`); los tipos de panel anteriores siguen siendo válidos para lienzos guardados y abren su destino en la pestaña correspondiente.

| Destino | Pestañas |
|---|---|
| Trabajo | Tareas · Borradores · Misiones |
| Git | Ramas · Historial · Cola |
| Entorno | Este proyecto · Docker · Todos los proyectos |
| Contexto | Documentos y memoria · Skills |
| Automatizar | Secuencias · Navegador · Código |

«Este proyecto» es el tablero del entorno (`Environment.jsx`): abre con una línea de estado, el porqué y un botón principal; después Cómo arrancar (scripts de `package.json`, también de la copia propia de la sesión), Procesos vivos (absorbe la antigua pestaña Procesos; el tipo `processes` abre esta pestaña), Puertos y sitios (salud real con `probe`, cada 15 s), Preparación de las copias de sesión (con Reintentar) y Pruebas de integración. Lo técnico va plegado en «Detalles».

`App.jsx` reutiliza el panel existente de cada destino al abrirlo. `ToolPanels.jsx` recuerda la pestaña elegida en localStorage (`phantom.hub.${type}`, por tipo de destino); una petición explícita de pestaña prevalece sobre ese recuerdo. Las aperturas dirigidas a una tarea (`cardId`), referencia (`ref`) o panel (`focusNodeId`) conservan su destino dedicado en lugar de convertirse en un panel unificado.

**Una bandeja.** Rail y campana abren «Te necesitan»; la campana de la barra superior solo aparece con el rail contraído o estrecho, cuando la fila del rail no está visible, con vistas Pendientes, En curso y Hoy. Pendientes separa «Decide ahora» (permisos, preguntas, turnos de sesión y problemas de integración; ya no tareas bloqueadas) de «Cuando puedas» (ramas listas, cambios sin guardar en la base y cola sin nadie integrando). Las tareas atoradas van aparte en «Se atoraron», agrupadas por causa y fuera del contador, con tres causas visibles y el resto plegado. El contador compartido solo cuenta «Decide ahora»; el modelo evita repetir la misma sesión entre fuentes cuando ya está representada. Una sola pendiente queda abierta a la vez, inicialmente la primera: muestra el tiempo de espera, un extracto de lo último que dijo el agente y permite responder en la fila cuando la terminal espera texto. Los permisos de chat muestran el comando completo y se aprueban o rechazan en la fila; las preguntas ofrecen sus opciones o llevan al chat/sesión. Los permisos de terminal se resuelven en la sesión. La bandeja usa una columna, sin «Tu plan»; los límites viven en Configuración. El control del dock añade la pendiente más urgente y su antigüedad. Las demás acciones abren la tarea, sesión, Git o el orquestador; abrir la bandeja no resuelve pendientes. Sin conexión se indica el estado y se desactivan las respuestas; una fuente fallida muestra aviso y Reintentar. En cada fila de «Se atoraron», bajo el título, una barra de cinco tramos del alto de `--progress-height` marca el paso del contrato (Preparar, Agente, Checks, Revisor, Listo) con el tramo rojo donde se detuvo la causa. En un conflicto de integración, dos carriles (base y rama, con sus commits nuevos y propios) terminan en el choque punteado y debajo se listan los archivos que chocan; ambos se ven siempre en la fila, sin abrirla, y solo si hay paso o commits que mostrar; el resto del detalle sigue con la fila abierta.

**Una Configuración**, por categorías, con filas agrupadas. Las fuentes del proyecto se «conectan»; la palabra plugin no aparece en la interfaz.

### Vocabulario

| Se dice | No se dice |
|---|---|
| integrar · Cola | incorporar, Incorporaciones, merge, solicitud |
| sin guardar · Guardar | WIP, sin commitear, commit (como verbo de botón) |
| sesión | vista, proceso, descriptor |
| main · la carpeta del proyecto | checkout, rama de integración, base |
| copia propia de la sesión | worktree |
| Te necesitan | atención, avisos, bandeja de actividad |

Estados de una rama, y solo estos: Trabajando · Sin guardar · Lista · En cola · Integrando · Conflicto · En main.

## Material y planos · Etapa 1

- **Bases opacas.** Tres planos (v3, 2026-11-30; antes `#020203`/`#040405`/`#0b0b0c`): lienzo `#0a0a0a`, pozo `#0f0f0f`, objeto `#141414`; relleno interior `--surface` + blanco 4 % y selección de fila `--surface` + blanco 9 % (`color-mix`). Solo `canvas-ui.css` declara la paleta; `studio.css` la hereda. El fallback de xterm usa `#0f0f0f` (`--terminal-bg: var(--well)`), conservando cursor, selección, preferencias y ANSI.
- **Objeto común.** Rail, paneles, inspector, dock y flotantes usan `--object-fill`: un plano liso `--surface`, sin degradado ni brillo (2026-11-28). `--glass`, `--glass-thick`, `--workplane` y `--menu` son aliases de `--surface`; `--glass-sheen` y `--workplane-wash` son aliases de la imagen. No se asigna una imagen a `background-color`. Radio exterior 10 px (v3; antes 24 px). Dock y navegación son barras de 40 px en `--surface` con hairline por `box-shadow` inset, sin el aro enmascarado (barras del lienzo, 2026-11-30). Cabeceras y `.node-body` transparentes dejan ver el material.
- **Aro único.** Pseudo-elemento `::before`, absoluto, `inset:0`, radio heredado, padding de 1 px, z-index 3 y `pointer-events:none`. Fondo `linear-gradient(var(--object-edge-top), var(--object-edge-bottom))`, blanco al 26 % arriba y 7 % abajo. Máscara `linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)`, `-webkit-mask-composite:xor; mask-composite:exclude`. Sustituye el borde exterior; no se añade outline de selección. Los elementos interiores del dock no duplican su aro. Los menús son propiedad de `src/menus.css` y restablecen el aro neutro aunque se abran dentro de un panel seleccionado.
- **Selección y foco.** El panel seleccionado aclara el mismo aro a 36 %/10 %, sin aumentar su grosor ni añadir halo. Overview conserva la compensación de zoom semántico. Las acciones y sus focos siguen operativos; el centro transparente de la máscara no cubre texto ni controles. Seleccionar un panel no atenúa ni filtra la lectura de sus vecinos.
- **Contacto.** Derogado el 2026-11-30 (v3): la sombra `0 1px 2px #000, 0 16px 32px -16px #000` en todos los objetos pasa a `--shadow-chrome: 0 8px 24px rgb(0 0 0 / .32)` solo en lo flotante; el reposo no lleva sombra. Sin backdrop-filter, aura ni resplandor del material. Las elevaciones anteriores son aliases y los tokens de relieve de control son `none`.
- **Pozos.** Hilo lateral, hilo del canvas y salida de terminal: `#0f0f0f` opaco. Escritura: `--well-raised` (el objeto `#141414`) opaco, contigua al hilo, con campo transparente. Una imagen blanca detrás no penetra en la lectura. El canvas permanece transparente sobre la base/arte ambiental permitido entre objetos.
- **Tintas y controles.** Se conservan estados y acentos guardados; las tintas pasan a `--ink #ededed`, `--muted #a1a1a1`, `--ink-3 #909090` y el primario a `--on #ededed` con `--on-ink #0a0a0a` (v3, 2026-11-30; derogan `#f2f0eb`/`#a8a6a0`/`#8b8983` y `#ece6d8`/`#141414`). Selección de rail usa `--row-selected`. Menús conservan tinta, peso y marca del valor actual, con relleno solo en hover/teclado.
- **Accesibilidad.** Se mantienen `prefers-reduced-transparency: reduce` y `prefers-contrast: more`: bases y pozos opacos, sin filtro, tinta secundaria de chrome `#b0aea8`. Contraste aumentado eleva el aro a 32 %/12 % (seleccionado 44 %/20 %) y hairline a 22 %. Transparencia reducida oculta la atmósfera `::before`; el arte `::after` conserva su control de personaje. Los umbrales siguen en 4,5:1 para texto y 3:1 para indicadores.
- **Tipografía.** `--sans` Inter → SF Pro → sistema, sin descargas remotas; `--mono` para código, rutas y cifras. Derogado el 2026-11-30 (v3): `--sans` encabeza con Geist y `--mono` con Geist Mono (locales); Display 20/28·600, Título 14/20·600, Headline 13/20·600, Lectura 13/20·400, Control 13/20·500, Apoyo 12/16·400 y Micro 11/16·500 (antes 24/30, 15/20, 14/22, 14/20, 14/20 y 12/16). Actividad en código: 12/16; previsualización de terminal: 12/18. La fuente de xterm conserva su configuración.
- **Atmósfera.** Se conservan Marea, Brasa, Grafito e imagen propia; Gengar/Aurora antiguos migran a Grafito sin gradientes violetas por defecto. Los degradados opcionales se localizan arriba a la derecha (82 % × 80 %) y abajo a la izquierda (64 % × 64 %), sin repetición. La imagen propia usa `cover` centrado. Ambiente y personaje tienen intensidades independientes. «Mostrar Titi» controla la única mascota de escena: bienvenida/vacío o dock. El fondo ya no duplica identidad; los assets heredados permanecen en el repositorio. La atmósfera permanece inmóvil incluso con una preferencia de pulso guardada.

## Iconos

`src/components/ShellIcons.jsx` define geometría propia sobre retícula de 24 px, con variante de línea (`strokeWidth=1.75`, extremos y uniones redondos) y silueta sólida monocroma con vaciados `evenodd`. El tamaño predeterminado es 20 px. Incluye terminal, chat, nota, sitio, imagen, zona, selección, mano, minimapa, encuadrar, actividad, recursos, mapa, plugins, comandos, libro, tareas, Git y herramientas del shell. `SHELL_ICONS` asigna tipos; `SHELL_LINE_ICONS` y `SHELL_SOLID_ICONS` permiten elección explícita.

La variante automática pasa a sólida con `.active`, `aria-pressed`, `aria-current`, `aria-expanded` o fila seleccionada. `variant="line"` fuerza línea y `active` fuerza sólido. Las insignias del rail fijan línea: seleccionar no cambia la silueta ni su tinta blanca. Reutilizan `ProviderGlyph`/`ShellIcons`, a 18 px/trazo 1,75, sin asterisco ni emblema genérico. El glifo de cabecera de un panel seleccionado/enfocado conserva su comportamiento previo.

Lucide continúa en controles auxiliares: 14 px/trazo 2, 16 px/trazo 1,75 y 20 px/trazo 1,5; las cabeceras de herramientas conservan ajustes de 18 px. La escala completa de iconos es 12/14/16/18/20 (24 o más solo en ilustraciones de estado vacío o identidad) y la protege `test/icon-scale.test.mjs`. Los SVG decorativos son `aria-hidden`; el nombre accesible lo aporta el control.

## Lienzo y chrome

El material es el de E1; rail, controles y dock adoptan E3. Configuración adopta el inspector y los grupos planos de E4.

- El canvas va de borde a borde; `--gutter` es 12 px. En foco, los insets del rail e inspector reducen el ancho disponible sin desplazar un plano completo fuera del viewport. El dock reserva su aire propio de 24 px.
- **Rail:** 272 px, radio 10 px (v3), padding 12 px, gap 8 px y top/bottom/left de 12 px. La lista usa el alto disponible y scroll; contraído conserva su píldora. `src/sidebar.css` es dueño del interior. Derogado el 2026-11-30 (v3 Sidebar): las filas de 56 px con insignia de 32 y el disco de estado, y la cabecera de dos líneas de 56 px con «Te necesitan» como primera fila. Hoy, sobre un eje de iconos de 24 px: **cabecera de 52 px en un bloque** (`.brand.rail-head`) con marca cuadrada de 24 px, nombre del proyecto en `--t-title` y debajo el espacio en `--t-support`; siguen siendo dos botones (proyecto y espacio, menús anclados al rail) y contraer solo aparece con hover o foco. Bajo ella, filas **Buscar** y **Bandeja** de 36 px y un único hairline. **Sesión de una línea de 36 px**, y de 56 px solo cuando te necesita (motivo en tinta normal y un único punto ámbar); sin texto de estado ni punto por fila. Grupos por estado («Necesitan tu atención», «Trabajando», «En reposo») con 5 filas y «Mostrar N más»; «En el mapa» plegado por defecto. **Pie** con una fila por proveedor y estado del host en una palabra; el detalle abre en el panel lateral «Uso y conexión». Título de una línea con elipsis y original accesible. Las filas descansan directamente sobre el rail.
- **Hover y pulsado:** rectángulo a todo el ancho, radio `--r-row` 6 px (v3; antes 12 px) y aire de 2 px arriba/abajo. Hover `#ffffff0a`, pulsado `#00000040`, selección `--row-selected` (`--surface-3`; antes `#1d1d20`), selección-hover mezcla blanca al 4 %, selección-pulsado negra al 25 %. Transición tonal de 120 ms linear; no escala, desplazamiento ni cambio de insignia. El estado y `aria-current` se conservan. Clic sigue llamando `onJump`; la acción de maximizar llama `onFocus` por separado. Doble clic de cabecera y propiedad PTY conservan sus contratos.
- **Controles del shell:** `src/shell.css` gobierna fila superior, navegación y dock. En las barras del lienzo, todo control es un botón fantasma de 32 px en `--r-ctl` y el único lleno es «Nueva sesión» (ver «Sistema v3 en producción · barras del lienzo»). Ningún control recibe aro, borde visible o sombra de tecla. El foco de teclado de las barras, `.icon-button` y `.button` es el foco suave (borde `--ds-edge-focus` y halo `--ds-focus-ring` con `box-shadow`); el resto de la fila superior conserva outline de 2 px. Los objetivos efectivos siguen en 40/44 px, independientes del tamaño pintado. `control-segmented` (y `.st-seg`) es una pista `--surface-2` de 32 px en `--r-ctl`, padding y gap de 2 y opciones de 28 en `--r-mark`: seleccionada `--surface-3` con tinta plena; pulsada `--surface`. Disabled conserva bloqueo y tinta `--ink-3`. Las herramientas del canvas ya no son un segmentado: son radios fantasma dentro de la barra.
- **Fila superior:** una sola barra de 48 px (`--bar`) con el material y el aro de los objetos, desde el borde del rail hasta el margen derecho; identidad («proyecto / espacio» en una línea, ruta en el `title`) y controles son grupos sin caja. «Guardado» es un check silencioso; guardando y errores muestran el texto. En modo foco y con el rail contraído la identidad se oculta y la barra se reduce a los controles, alineada a la derecha, sin cubrir «Volver al mapa» ni la cabecera del panel; mide siempre `--bar` de alto. `--top-clear` es la primera línea libre.
- **Inspector:** contrapeso del rail, 320 px. Configuración ocupa top/right/bottom 12 px; las otras herramientas mantienen su cabecera y posición bajo los controles.
- **Franja inferior:** `.canvas-stage` reserva `2 × --dock-clearance + --dock-h` (112 px; 160 px cuando la navegación sube encima) en mapa y en foco: un solo nivel. Dock y navegación quedan fuera del recorte; la cámara no coloca contenido interactivo bajo esas barras. El minimapa flota sobre la esquina inferior derecha del escenario y puede ocultarse. El grupo de herramientas cede antes que el dock: `--tools-column` es lo que sobra tras un dock completo (264–480 px), y el grupo baja a `compact`/`tight` antes de que el dock pierda el control de estado.
- **Dock:** barra de 40 px (receta en «Sistema v3 en producción · barras del lienzo»), a 36 px del borde inferior y con al menos 24 px libres frente a los paneles. Se conserva el catálogo completo de creación/hubs/Más, sin scroll: la densidad (`useFitDensity`) suelta texto y el menú queda fuera del recorte. En mapa ocupa su fila, centrado (`--dock-x`) en el espacio a la izquierda de la navegación, que comparte línea de base; si el lienzo libre (ventana menos rail e inspector) baja de unos 1050 px, la navegación sube 8 px encima del dock y el dock toma toda la fila (`--nav-space: 0`, `--nav-lift`). En foco se centra en todo el ancho. Con Phantom o inspector (≤1700 px) el minimapa se oculta. El área táctil de los controles crece a 40/44 px con un `::after` sin cambiar los 32 px pintados.

### Insignias y paleta · Etapa 3

Modo implementado en este mandato: **por estado**. Gris vidrio en reposo/terminó/error con el glifo del tipo; lima apagada al trabajar; ámbar apagado cuando te necesita, con prioridad sobre trabajo. Círculo de 32 px, glifo blanco de 18 px/trazo 1,75, sin degradado, brillo ni aro. Transición de color de 200 ms linear únicamente al cambiar estado; inmóvil con movimiento reducido.

La especificación describe «por estado» como **predeterminado recomendado, pendiente de confirmación de Carlos frente a por tipo**; este mandato pide implementarlo sin añadir preferencia ni interfaz de elección. La paleta queda definida para etapas posteriores con los literales aprobados, **sin afirmar croma idéntico**:

| Token | Valor | Conceptos de la referencia |
|---|---|---|
| `--badge-steel` | `oklch(0.64 0.11 250)` | Codex, carpeta/repositorio, retícula |
| `--badge-mint` | `oklch(0.64 0.10 165)` | OpenCode, permisos |
| `--badge-honey` | `oklch(0.64 0.11 85)` | Notas/documentos, avisos |
| `--badge-coral` | `oklch(0.64 0.11 30)` | Claude, sonido de error |
| `--badge-violet` | `oklch(0.64 0.10 300)` | Voz, modelo, sonido de fin |
| `--badge-petrol` | `oklch(0.64 0.10 210)` | Terminal/navegador, animación de sesión |
| `--badge-neutral` | `oklch(0.36 0.008 260)` | Reposo/sin clasificar |
| `--badge-working` / `--badge-attention` | `#5d7521` / `#b5872f` | Estado del rail, no superficie |

`src/panels.css` es el dueño del aspecto de los paneles de herramientas (`tw-*` dentro de `.canvas-node`), Skills, barra del navegador y nota.
- **Retícula:** `radial-gradient(var(--dot) 1px, transparent 1.2px)`, tinta `#f2f0eb` al 5 %, paso base 24 × 24 px; sin retícula mayor superpuesta. Conserva el anclaje al espacio-mundo y duplica el paso por debajo de 14 px. El viewport no se desplaza: solo la cámara.
- **Ritmo:** múltiplos de 4 px (`--s-1`…`--s-6`).

## Card de chat y terminal

> **Derogado el 2026-12-01 por «Sistema v3 en producción · hilo, terminal y compositor»** (secciones de «Reglas»): la cita con barra marfil de 2 px (ahora burbuja), la pila de 12 px y la línea continua de pasos, el compositor «isla» a sangre con selectores en segunda fila, el chip píldora «Contexto de la sesión», la píldora de cambios de 30 px del pie de la terminal (pie de 40 px) y el primario marfil. Donde un párrafo de abajo contradiga esas secciones, manda la sección nueva.

El hilo y la terminal nunca se desplazan en horizontal; los bloques de código conservan su propio scroll.

La card es la caja. Dentro no hay líneas:

- **Cabecera:** una sola banda de 48 px para toda terminal, con o sin chat (ver «Header de una banda»); sin apilar otra cabecera de identidad. «Conversación nueva» sigue accesible en los controles del compositor. ~~La sesión interior reutiliza `ActivityTrace` con duración 7 s y longitudes 14/10/6/3/1,2 px~~ (derogado el 2026-12-01: la luz del borde es la misma en chat y terminal, ver «vida y fondo vivo»), sin modificar observadores ni suspensión; mapa de terminal y zoom semántico conservan la receta E2.
- **Nueva sesión:** proveedores habilitados por la política en filas de 64 px con insignia plana de 32 px y radio de 20 px; flechas, Inicio/Fin y `aria-checked`. Un proveedor histórico no habilitado se identifica como historial y no se ofrece como opción. La receta `control-segmented` común se usa para Chat/Terminal. No se crean catálogos ni capacidades a partir del mock.
- **Contexto:** Carpeta, Permisos y Modelo son filas etiqueta–valor–chevrón con borde derecho común. Carpeta despliega la ruta y rama reales; no ofrece un cambio de destino ficticio. Permisos conserva su ciclo y descripciones; Modelo conserva catálogo, errores y elección explícita. Effort/Variant sigue disponible. Al existir mensajes, estos controles se pliegan en «Contexto de la sesión», un chip píldora dentro de la isla (carpeta + nombre corto) cuyo contenido abre como popover en un portal a `document.body` con `position: fixed`, anclado al chip: abre hacia el lado con más espacio, limita ancho y alto al viewport con margen de 12 px y se recoloca al redimensionar o hacer scroll, sin recorte por la card, el nodo ni el dock. En reposo cabe sin scroll desde 720 px de alto (filas de 44 px, ayuda de permisos en una línea con `title`); las listas de modelo y effort hacen scroll propio (200 px) y solo en viewports realmente pequeños scrollea el popover. Escape (devuelve el foco al chip) o clic fuera lo cierran; un clic dentro no.
- **Hilo:** pozo opaco a sangre, Lectura 14/20 y prosa `#d9d6cf`. El mensaje propio es una cita con barra marfil de 2 px, padding izquierdo 12, margen horizontal 16 y final 8 px, sin burbuja. Pila de 12 px. Modelo, tiempo y costo disponibles se dicen una vez al pie del turno; tiempo vivo durante trabajo, duración medida al finalizar y hora como fallback. Copiar sigue disponible.
- **Actividad:** herramienta, subagente y encargo Phantom usan la misma fila del hilo (ver «Fila única del hilo»): 32 px (28 anidada), padding 4×16, marca de 20 px centrada en x=32 sobre la guía de 1 px. Phantom usa `PhantomGlyph`, Titi operativo quieto. Herramientas, subagentes y encargos no reciben tarjetas; conservan estado, errores, instrucciones, resultados, pasos y enlaces, con `<details>` nativo abierto desde la propia fila. Una línea viva cierra el turno en curso; el progreso de checks se dice como texto («1 de 3 checks») con los conteos reales, sin barra. El número de pasos observados no se convierte en porcentaje.
  - **Receta de pasos:** cada paso es una fila con marca, verbo, objeto y, a la derecha, duración, diff, palabra de estado y caret. El verbo sale de `stepVerb` (gerundio en curso, pasado al terminar); solo lo que `stepState` nombra («Falló», «Detenida», «En espera») añade palabra. La marca tapa la guía de 1 px con fondo `--well`; es `--working` en curso, ámbar si espera al usuario, rojo en error y tinta al terminar (hecho nunca es verde). El chip de objeto (ruta, comando o búsqueda) tiene padding 2×6, radio `--r-mark`, relleno `--fill` y tinta `--ink`; en lectura y edición la ruta separa carpeta (atenuada) y archivo (tinta) y se recorta con elipsis. Con diff se dicen `+N` y `−N`. La fila se despliega solo si tiene salida o cambio, y entonces muestra siempre su caret (opacidad .7, gira 90° al abrir). Hasta 3 pasos se ven sin plegar; desde 4 se pliegan en un `<details>` con una frase por tipo y hasta tres objetos («1 archivo leído · 2 cambios · chat.css, ChatTools.jsx»), abierto mientras algún paso corre y con «con fallos» si alguno falló; lo que elige el usuario prevalece. Subagente («Delegando a / Delegó a» + tipo + título) y encargo («Ejecutando encargo / Completó encargo / Encargo bloqueado / Encargo en pausa») son esa misma fila; su paso actual cuelga debajo como fila anidada viva, y el bloqueo y sus acciones quedan a la vista bajo la guía. Una llamada a Phantom usa `PhantomGlyph` y la etiqueta de su tipo (Consulta, Creación, Vínculo o Encargo a Phantom), con el objeto resumido en el chip, y bajo ella un `<details>` «Comando» con el comando completo en el mismo pozo mono con scroll propio y botón de copiar.
- **Compositor (etapa 6·2a, isla):** el compositor comparte el pozo opaco del hilo (`--well-terminal`; `--well` en el chat lateral), sin divisor, con padding **0 24px 24px**. Dentro, el campo es una isla centrada de ancho máximo `--composer-max` (720 px): radio `--r-obj`, relleno blanco 3 % (`--composer-fill`), aro de 1 px por `box-shadow` inset (`--composer-ring`) y padding 12/12/8. Foco «luz»: con `:focus-within` el relleno sube a 5 % y un pseudo-elemento enmascarado ilumina el aro desde arriba (`--composer-light-top`), 120 ms lineal y sin transición con movimiento reducido. Gap campo/controles 12 px y gap de controles 8 px, idénticos en canvas, foco y lateral. Enviar/confirmar marfil y controles secundarios circulares de 36 px (target de 44 px con puntero grueso). Columna del hilo, dock, línea de estado, cola y aviso comparten el ancho máximo de 720 px.
- **Contenido de la isla (etapa 6·2b):** no hay pie. «Conversación nueva» sigue en la isla, seguida del chip «Contexto de la sesión»; a la derecha, el contador de contexto (anillo de 20 px, número desde 70 %, aviso desde 90 %, rojo solo desde 95 %, nada sin medición), modelo compacto y effort (con mensajes), micrófono y detener/enviar. La pista de teclas pasa al `title` de Enviar. Las operaciones reales de compactación y continuidad se dicen en una única línea de estado sobre la isla; el aviso de compactación no integrada vive en el panel del contador. Por debajo de 520 px de isla chip y modelo quedan en icono; por debajo de 400 px se oculta effort. En la sesión nueva el compositor es transparente como el hilo.
- **Tamaño compartido:** `ChatCard`, `PhantomChat` y el compositor del orquestador usan `useComposerSize`. Campo mínimo de 40 px; el máximo conserva el límite del 45 % y la reserva de hilo del hook. El valor observado incluye la vista previa para ajustar altura, sin modificar el borrador. Texto con scroll interno; controles fuera de él; altura sin animación.
- **Chat lateral:** mismo material vertical de objeto, hilo y compositor contiguos de nivel 2. Proveedor y contexto comparten las filas de sesión; Chat/Orquestador comparte la receta del segmentado. Sugerencias, cola y conversión explícita en tarea siguen accesibles.
- **Plugins, Skills y Repository:** título de herramienta 15 px/600, icono de cabecera 18 px; títulos de sección y etiquetas en caja natural, 12 px/600 y tono secundario; cuerpo 13 px; glifos Lucide con trazo 1,75. Sin contornos interiores redundantes en cabeceras, segmentados y pozos; se conservan estados, contenido, foco y rutas de navegación.
- **Pie de terminal y píldora de cambios:** el pie de la card de terminal mide 44 px como mínimo, con padding `0 8px 0 14px` y gap de 12 px; contiene ubicación, estado de sesión, la píldora de cambios y «Abrir». La píldora mide 30 px de alto, padding 0 12 px, gap 6 px, icono de 14 px, relleno `--fill-2` y no se encoge; muestra «N archivos» con `+añadidas −quitadas` cuando hay datos, y con puntero grueso sube a 44 px. «Abrir» mide 30 px, padding 0 11 px y tampoco se encoge. La ubicación es lo único que cede ancho (elipsis). Se mide por el ancho del nodo (contenedor), no por el viewport. Colapso por prioridad: ≤ 400 px se oculta la ubicación y los botones se alinean a la derecha; ≤ 380 px se oculta el estado de sesión; ≤ 310 px el gap pasa a 8 px, la píldora pierde su icono y «Abrir» queda solo con la flecha (el texto sigue disponible para lectores de pantalla). El número de archivos y los botones nunca se ocultan. Storybook: `Conversaciones/PieTerminalCambios` comprueba que píldora y «Abrir» quedan dentro de la card y sin solaparse a 620, 440 y 340 px con 3 y 20 archivos; el tramo ≤ 310 px no está cubierto.
- **Terminal:** el pozo de salida se distingue por tono. Su borde superior es transparente y solo se colorea lima trabajando; atención permanece como marca y etiqueta sobre plano neutro.
- **Preguntas y permisos pendientes:** un único bloque de decisión en el dock fijo sobre el compositor (ver «Bloque de decisión»), con acciones que dicen su consecuencia («Sí, esta vez», «Sí, y no volver a preguntar en esta conversación», «No»). En el hilo queda una fila ámbar donde ocurrió y, al resolverse, una fila en tinta con el resultado. Las opciones conservan controles nativos, validación, disabled y foco visible.
- **Zoom semántico:** por debajo del 45 % la card es una ficha (título, estado, tres líneas de salida); por debajo del 25 %, título y estado.

## Sesión: estado, header, hilo y decisión

> **Derogado el 2026-12-01:** la «fila única del hilo» y el «bloque de decisión» se rehacen en «Sistema v3 en producción · hilo del chat» (fila de 24 px, bloque bajo hairline sobre el compositor, acciones de 28 px sin `--shadow-key`). El tono ámbar único del aviso pasa a punto de estado en `.app-notice` (ver «Titi y avisos»).

Especificación aprobada el 2026-11-27; implementación por fases 2 a 5. Entregado en la fase 2: «Fila única del hilo», «Línea viva», «Bloque de decisión» (permiso y pregunta), la parte de «Nota de sistema» para error de turno y respuesta detenida, y «Movimiento». Entregado en la fase 3a: el recorrido (franja de fases de `TerminalJourney` y plan de `PlanPhases` con un único juego de iconos y el vocabulario de sesión). Entregado en la fase 3b: el header de una banda. Cuota, integración y cierre siguen pendientes.

### Tonos y vocabulario

`src/hooks/session-state.mjs` es la única fuente de vocabulario de estado para header, recorrido, hilo, rail y hub.

Desde «Sistema v3 en producción · sesión (2026-11-30)» el color de la tabla vive solo en el punto de estado; la palabra es tinta.

| Tono | Significado | Color del punto |
| --- | --- | --- |
| working | Trabajo en curso | lima |
| attention | Solo cuando necesita al usuario | ámbar |
| error | Falló | rojo |
| success | Éxito verificado: checks, juez o integrada | verde |
| idle | Reposo, espera o hecho | tinta |

Ámbar solo para «te necesita»; verde solo para éxito verificado; hecho es tinta.

Precedencia de `sessionState` (la primera que aplica gana):

| Condición | Tono | Palabra | Detalle |
| --- | --- | --- | --- |
| Sin conexión | idle | Sin conexión | |
| Permiso | attention | Te necesita | Pide permiso |
| Pregunta | attention | Te necesita | Hace una pregunta |
| Bloqueo ask_user | attention | Te necesita | título del bloqueo |
| Cuota en espera | idle | En espera | Cuota (· se reanuda hora) |
| Bloqueo orchestrator | idle | En espera | título del bloqueo |
| Otro bloqueo o fase blocked | error | Bloqueado | título si existe |
| Integración conflicto / rechazada | error | Bloqueado | Conflicto al integrar / Integración rechazada |
| Fase agent / checks / repair / judge / children | working | Trabajando / Verificando / Reparando / Juzgando / Coordinando | |
| Fase waiting / cancelled | idle | En espera / Cancelado | |
| Integración queued / merging / merged | idle / working / success | En cola / Integrando / Integrada | |
| Fase completed | idle | Terminó | |
| Delegando | working | Esperando | |
| En ejecución o declarado working | working | Trabajando | |
| Terminó y es tu turno | attention | Te necesita | Terminó · tu turno |
| Declarado review / blocked | idle / attention | Lista para revisar / Te necesita | Declaró un bloqueo |
| Resto | idle | En reposo | |

### Header de una banda

**Actualizado por «Sistema v3 en producción · sesión (2026-11-30)»:** la cabecera mide 40 px en todos los paneles, el estado es punto de 6 px redondo (único portador del color) + palabra en tinta, el motivo cede bajo 520 px, las acciones flotan con hover o foco y el interruptor Chat · Terminal cierra la fila. Lo que sigue es el histórico de las fases 3a–3c; donde contradiga, manda la sección nueva.

Alto 48 px (histórico): motor que responde, título, rol, marca de 6 px y palabra de estado en su tono, acción actual y tiempo, controles. El recorrido (segunda línea, 32 px) aparece solo con run o plan: fases con un único juego de iconos; la fase actual lleva su dato (ronda, checks pasados, hijos hechos/total); Integración es siempre la última fase; a la derecha el presupuesto consumido, en ámbar desde 75 %. Modelo, permisos, rama y contexto siguen en el compositor.

Entregado (fase 3a): una sola función construye la franja para plan y run; cada fase lleva estado y, si es la actual, su dato (repair «ronda N», hijos «hechos de total»; checks y juez sin dato porque el run no lo trae). Integración se añade al final solo cuando llega su estado (en cola, integrando, hecha, conflicto, rechazada); desde la fase 4b la envían ChatCard, TerminalCard y TerminalPanel. Bajo 480 px de contenedor las fases hechas muestran solo su marca. Pendiente: el presupuesto, porque el dato de consumo no llega al renderer (fase 4).

Entregado (fase 3b): `.node-header` de todo nodo terminal mide 48 px (una sola regla en `canvas-ui.css`; la regla `:has()` de 56 px de `chat.css` se retiró). El glifo es el del proveedor del chat o el de terminal, con «Responde <motor>». El estado sale de `sessionState`: el chat envía por `onPulse` un resumen de su `journey` (palabra, acción, antigüedad) y la terminal sin chat traduce su pulso (Te necesita, Trabajando, Terminó en tinta, Falló, En reposo); el pulso decide el tono para no contradecir el borde vivo. La marca de 6 px respira solo en working y nunca con movimiento reducido. En overview/compact se ocultan acción y tiempo antes que el título. En foco, la terminal sin chat tiene una sola fila de herramientas (`.pt-bar` con `.pt-context` dentro) sin `AgentState`; el estado de sesión solo aparece cuando no está en ejecución, en tinta.

Entregado (fase 3c): una palabra de estado por terminal, en el header (`.node-header > .panel-state`, derivada del pulso). La tarjeta de mapa ya no lleva píldora de estado (`.pt-state`) en su identidad y el recorrido (`TerminalJourney hideStatus`) deja su palabra solo para lectores de pantalla. La actividad del recorrido sube al header por `onSummary` y solo se pinta en working o attention. El título conserva 96 px: cede primero la acción (elipsis), luego la antigüedad; la palabra de estado nunca se trunca.

### Fila única del hilo

Alto 32 px (28 px anidada): marca de 20 px, verbo que cambia de tiempo, objeto (chip mono para rutas y comandos; texto para títulos), meta a la derecha (duración, +añadidas −quitadas, palabra de estado solo si no salió bien) y caret siempre visible en lo que se abre. Herramienta, subagente, encargo Phantom, hijo y proceso usan esta fila; lo anidado cuelga de una guía de 1 px. Un grupo plegado nombra objetos, no solo cuenta.

### Línea viva

Una al final del turno, con palabra (Pensando, Trabajando, Esperando), tiempo y cómo detener. Con el run stalled muestra «Sin señal», sin animación. Entregado: marca cuadrada de 6 px, palabra y tiempo del turno; la pista de detener se omite porque Esc no detiene la respuesta en ChatCard (el botón Detener sigue en el compositor). «Sin señal» llega con el recorrido (fase 3).

### Bloque de decisión

Uno solo, fijo sobre el compositor, para permiso, pregunta, presupuesto y bloqueo que necesita al usuario. Etiqueta ámbar, pregunta, motivo, objeto en mono y acciones que dicen su consecuencia; contador «1 de N».

### Nota de sistema

Línea entre hairlines dentro del hilo para cambio de motor, espera de cuota, compactación, error de turno, detenido y cierre en tres partes (Ejecución, Aceptación, Integración).

Entregado (fase 4b): `useSessionSignals` escucha `quota.queue` una sola vez para todas las terminales y recibe de `useActivity` el último `merge.status`. La nota de sistema de cuota («Cambió de motor», «Espera cuota», «Reanudó») va al final del hilo en orden temporal, con su hora en `--ink-3`, en tinta y sin rol de alerta. El cierre en tres partes aparece bajo un encargo completado: check en `--success`, reloj en `--ink-3`, x en `--danger`; sin integración registrada dice «Integración sin enviar». La fase Integración del recorrido se pinta en ChatCard, TerminalCard y TerminalPanel cuando el nodo tiene una solicitud en la cola. Sigue pendiente el medidor de presupuesto: el consumo del run no llega al renderer.

### Movimiento

En bucle solo la marca viva (punto de la cabecera: opacidad 1 → .35 → 1, 2 s, desde 2026-11-30) y el brillo del verbo en curso (2,4 s lineal). Entrada de fila 200 ms y 4 px. Nada más se anima. Con prefers-reduced-motion no hay bucle ni entrada.

## Panel de Phantom

Isla a la derecha, espejo geométrico del rail: `--r-isle`, hueco `--gutter`, material vertical y sombra común de objeto, sin backdrop-filter. El espacio de trabajo cede su ancho. Cabecera de 56 px, «Phantom» en Título y contexto en Apoyo; ámbar si necesita al usuario. Conserva Chat y Agentes (antes «Orquestador»: historial de agentes y cola de incorporaciones, con el enlace «Abrir orquestador» a la sección global) y la conversión explícita en tarea. Proveedor, contexto, campo y controles usan la presentación E5 descrita arriba.

## Bandeja (antes «Orquestador global»)

La sección global se llama «Bandeja»: el padre que avisa, pregunta y enruta. Una sola lista «Te necesita» (`project.asks`, agrupada por repo, una acción por fila, la primera primaria); desaparece «Se rompió» y las filas `owner: 'self'` nunca se listan ahí. «Repos» sustituye a «Por proyecto»: una fila por repo con contadores en texto («2 te necesitan · 1 reparándose sola · 3 en marcha», o «Todo en orden») y «Ir»; si hay filas que se reparan solas, un desplegable cerrado por defecto «Reparándose solas (n)» (`aria-expanded`/`aria-controls`) las lista con «Abrir». La línea del supervisor solo aparece con resumen o avisos. Un único contador de atención (`inbox.asks`) en botón y rail: «Bandeja: N te necesitan». La conversación y el compositor apuntan a la conversación principal del repo (`phantom:<workspaceId>`, `useChat` como `PhantomChat`) y envían siempre con `chat.send`; sin tokens ni colores nuevos. Lo que sigue describe la receta visual, que no cambia.

Sección propia de la app, no una pestaña ni una fila de la lista de sesiones. `OrchestratorHub` se monta en `App.jsx` (`hubOpen`), fuera de `PhantomChat` y de su `key` por workspace: cambiar de proyecto no la remonta ni pierde su borrador o lectura. Se abre con `OrchestratorHubButton` (cabecera, junto al chat de Phantom), `OrchestratorRailEntry` (riel, encima de la lista), la acción `openOrchestrator` y Ctrl ⇧ Espacio; con el foco dentro del chat de Phantom, Ctrl ⇧ Espacio sigue cerrando el chat. Los contadores salen del mismo inbox que muestra la sección. Un clic en una fila, o en un aviso de escritorio, pasa por `createNavigation` (`useDesktopAlerts.js`): cambia de proyecto si hace falta y, cuando ese proyecto es el activo, enfoca el nodo o abre el panel allí.

Receta (`src/orchestrator-hub.css`). La única caja es la superficie `.oh-surface`: fixed, `inset: 56px 16px 16px`, `z-index: 70`, máx. 920 px centrada, radio `--r-isle`, `--surface` + `--object-fill`, aro enmascarado de 1 px (`--object-ring`) y `--shadow-chrome`; sin backdrop-filter ni aura. Dentro, todo es plano: cabecera de 56 px («Orquestador» en `--t-title`, resumen en `--t-support`) y una columna de contenido de `--composer-max` (720 px) centrada. Los grupos «Se rompió», «Te necesita» y «Por proyecto» llevan encabezado micro (`--t-micro`, `--ink-3`) con su contador, sin color de estado. Cada fila es plana (transparente en reposo, `--fill-2` al pasar el puntero): disco de 32 px en `--fill-2` con glifo Lucide de 18 px (trazo 1,75: sesión, encargo/card, incorporación) en el tono del estado, título en `--ink`, línea «tipo · estado · tiempo» en `--t-support`/`--ink-3` donde solo el estado lleva color (rojo roto, ámbar te necesita), y el motivo en `--muted`. La acción de la primera fila del grupo más urgente visible es primaria marfil (`--primary`/`--primary-ink`); las demás, secundarias `--control-fill`; «Ir» es fantasma. Supervisor: resumen en `--prose-ink`, meta en `--ink-3`, y solo la etiqueta de estado coloreada: lima `--working` si trabaja (pending/running), rojo si hay error; «No disponible» y «Límite por hora alcanzado» quedan en tinta secundaria (el ámbar es intervención requerida). Avisos en `--muted` salvo error. Vacío, cargando, error y sin conexión son texto `--muted` sin caja. El compositor es la isla común sobre `--well` (padding `0 24px 24px`, `0 12px 12px` bajo 400 px), centrada a `--composer-max`, radio `--r-obj`, `--composer-fill` + aro `--composer-ring` y foco «luz» (120 ms lineal, sin transición con movimiento reducido); campo mínimo de 40 px con `useComposerSize`, selector «Para» como chip nativo a la izquierda de los controles circulares de 36 px (44 px con puntero grueso) y Enviar marfil con borrador. No añade bordes de caja.

Hilo de la conversación del repo. Entre la lista y el compositor, el hub lee la conversación principal del repo destino (el mismo que calcula el compositor: seleccionado o elegido en «Para»; el estado vive en `OrchestratorHub`). `useChat` con `nodeId: phantom:<workspaceId>` alimenta la región «Conversación de <repo>» con la receta de hilo de «Card de chat y terminal»: pozo opaco `--well-terminal`, columna de `--composer-max`, `Message` de ChatCard (etiqueta «Phantom», con `docked`), la línea viva de ChatCard (marca cuadrada de 6 px que respira y «Trabajando») mientras corre sin turno en curso, y error de lectura con `role="alert"`; sin burbujas ni cajas nuevas, con las clases `pc-*` de `chat.css`. Es colapsable (botón «Conversación» con `aria-expanded` y contador; abierto por defecto si hay mensajes), muestra los últimos 20 mensajes y solo sigue al último si ya estaba al final. La lista conserva su scroll; el hilo ocupa como máximo el 40 % del alto (160 px bajo 400 px de contenedor). Enviar usa siempre `chat.send` de esa conversación; no se usa `orchestrator.send`. Permisos y preguntas pendientes van al dock de decisión `.pc-dock.oh-decisions`, fijo entre el hilo y el compositor, con el mismo bloque de decisión que ChatCard («1 de N»); el hilo deja su fila de atención y cede alto (mínimo 80 px) mientras el dock está abierto. A 320 px las acciones envuelven y la etiqueta larga parte en dos líneas. Un envío fallido se marca con icono y texto en `--danger` (`.oh-msg-error`); `.oh-msg` conserva la cita del usuario (barra izquierda `--quote-width` en `--on`, la única declaración `border` de `orchestrator-hub.css`). Sin conexión y sin lectura previa, una línea «La conversación de <repo> no está disponible…». Sin conexión se conserva la última lectura y no se envía.

**Repos y cabecera global (2026-12-01).** Los avisos del supervisor (`supervisor.read → alerts`) son filas `.oh-row` como las demás (`alertRows` en `orchestrator-inbox.mjs`): rótulo micro «Avisos (N)», estado «Estancado» o «Sin atender», hora relativa, título a una línea (`.oh-line`, elipsis por CSS, texto completo en `title`); sin título, «Encargo sin título» y el ID corto (8 caracteres tras `task_`) como dato secundario, nunca el ID crudo. «Abrir tarea» solo si la entidad es `task_…`; si no, la fila va sin botón. Un aviso cuya entidad ya es fila del repo no se repite. Como mucho 3 visibles y «Ver N más» (`aria-expanded`). El resumen del supervisor queda plegado a una línea con «Ver más»/«Ver menos»; con más de 24 h lleva la etiqueta neutra «Desactualizado» (`.oh-tag`, `--muted` sobre `--fill-2`) junto a «resumen hace …». «N de M llamadas» solo con `rate-limited`; con `error` se muestra «Con error: …» con `supervisor.error` saneado como texto plano. «Repos» va en dos bloques: arriba los repos con algo (te necesita, reparándose, en marcha, avisos, errores de lectura o resumen); los demás se juntan en un único desplegable cerrado «N repos en orden» (`.oh-thread-toggle`) con «Ir» por repo. Con «Phantom (global)» como destino, el hilo lleva una cabecera (`.oh-thread-head`) con el nombre, el estado del agente en texto («Agente encendido»/«Agente apagado») y el interruptor «Encender agente»/«Apagar agente» (`.oh-link`); apagado añade que los avisos siguen llegando a la Bandeja. Con un proyecto como destino no hay interruptor. Todos los controles nuevos llevan `data-oh-nav` (flechas recorren toda la sección) y foco visible; sin colores, sombras, radios ni bordes nuevos.

Pendiente: el nodo orquestador de cada proyecto sigue listándose como una sesión más en la lista de sesiones (ocultarlo exige tocar `SidebarPanels`/`sidebarModel`).

## Estados y «Bordes vivos»

- **Jerarquía E2.** Solo «Te necesita» colorea el aro de 1 px: `--attention-ring`, ámbar al 80 %, sin relleno ni resplandor. Trabajo conserva aro neutro y cometa lima. «Terminó», «Falló» y «En reposo» conservan aro neutro. Las palabras de la cabecera salen de `sessionState` y son tinta, sin superficie: «Trabajando» lima `--working`, «Terminó» y «En reposo» `--muted` (verde `--success` solo para éxito verificado), «Te necesita» ámbar `--attention` y «Falló» rojo `--danger`. La marca compacta `--run-tone` de `.pt-run` sigue el mismo mapa (terminado o listo para revisar = tinta; bloqueo, permiso o turno = ámbar).
- **Selección.** Aclara el mismo aro (blanco 36 % arriba, 10 % abajo), sin outline ni doble contorno. Atención prevalece y mantiene `aria-current`. Los vecinos conservan lectura y luminosidad. Foco oculta vecinos; no cambia la geometría persistida.
- **Cometa A** *(derogada el 2026-12-01; la sustituye la luz en tinta de 3,2 s de «Sistema v3 en producción · vida y fondo vivo»)*. `ActivityTrace.jsx` se monta únicamente trabajando: cinco rectángulos SVG, `pathLength="100"`, inset x/y de 0,75 px, ancho/alto 100 % − 1,5 px y rx/ry de 23,25 px (ajustados al radio del zoom semántico). Trazo de 1,5 px, sin relleno ni filtro, z-index 4 sobre el aro de z-index 3. Longitudes cola→cabeza: 26, 18, 11, 6 y 2,5 px; opacidades .06, .14, .28, .55 y 1. Cada capa usa `stroke-dasharray:var(--L) calc(100px - var(--L))`, offset de `var(--L)` a `calc(var(--L) - 100px)` en 5,6 s, continuo lineal. Solo la cabeza usa extremos redondos y `--working-head:#e2ff7a`; cola `--working`.
- **Fuente y precedencia.** `terminalBorderState.mjs` y los estados canónicos permanecen intactos. Un `pulse-turn` de terminal que solicita respuesta es atención; la respuesta de chat meramente no leída se presenta como «Terminó», aunque conserve su pulso canónico. Permiso/pregunta pendiente prevalece sobre trabajo. Error de chat/encargo se presenta como error, nunca éxito; terminar un proceso revoca trabajo o permisos antiguos.
- **Suspensión** *(derogada en lo que contradiga «vida y fondo vivo»: ahora la luz se retira fuera de pantalla y en Concentración, y el lienzo sí tiene halos y ondas)*. IntersectionObserver y visibilidad del documento pausan la cometa; Concentración conserva su fase sin movimiento. Al pasar a reposo se desmonta. Movimiento reducido deja cometa quieta y palabra legible, sin flash ni fundido de sustitución. Canvas ya no monta `PixelField`: no hay ondas ni halos exteriores. El motor y su mapa de señales permanecen disponibles sin refactorización.
- **Mapa y foco.** «Ver en el mapa» selecciona y realza el mismo recorrido del aro durante 900 ms (opacidad 0→1 al 18 %→0), sin escala; atención conserva ámbar y texto. Maximizar/doble clic y retorno/Esc hacen FLIP desde el rectángulo real, 320 ms con `cubic-bezier(.22,1,.36,1)`; cancelan ante cambio de destino o desmontaje. Movimiento reducido aplica destino directo. Retorno restaura foco y selección, respeta menús/edición/dictado y no roba teclas a xterm. La oclusión del navegador nativo se mantiene durante la transición.
- **Presupuesto E2.** No se añaden declaraciones `border`: canvas 7, terminal 1 y activity-trace 0. `test/design-budget.json` conserva exactamente el presupuesto E1; el realce usa una máscara coincidente, no un segundo aro desplazado.

## Notch

`ActivityNotch.jsx` es el control de estado del dock (receta completa en «Sistema v3 en producción · barras del lienzo»): un botón fantasma con punto de 6 px, número en mono, palabra («te necesita»/«te necesitan», «N en curso», «Cargando…», «Sin conexión», «Todo en orden») y, si cabe, el motivo del primero. Conserva el conteo ante lecturas antiguas o fallidas: un punto hueco tras el número y la causa en el nombre accesible y el `title`. Abrir el notch muestra la bandeja de pendientes; no resuelve nada.

El color vive solo en el punto (ámbar, lima con latido, hueco sin conexión); el texto queda en `--ink` o `--muted`, sin anillo ni tinte de superficie; hover `--surface-3`, pulsado `--surface-2` y con la bandeja abierta queda en plano gris `--surface-3`.

**Bandeja «Te necesitan» · Etapa 6·5.** Pendientes / En curso / Hoy son un segmento plano sin pozo: activa con `--row-hover` y tinta plena, las demás en `--muted`; el contador de pendientes es solo texto ámbar. Cada `.activity-item` es una fila tonal de radio `--r-row`, transparente en reposo y `--row-hover` al pasar, sin caja ni borde. Las acciones son planas (`--row-hover` al pasar) y la única primaria es marfil `--on`/`--on-ink`, sin `--shadow-key`. «Decide ahora» ya no incluye tareas bloqueadas o fallidas: solo lo que espera una respuesta tuya. «Se atoraron» las agrupa por causa, entre «Decide ahora» y «Cuando puedas», con el total como numeral en `--muted` (no ámbar) y una fila plegada por causa; solo hay una fila abierta en toda la bandeja, y al abrirla muestra el siguiente paso y hasta cinco tareas con «Ver tarea». Oculta las que tienen sucesora o cuyo alcance ya recibió cambios, y no entra en el contador: el contador compartido (pestaña, título y muesca del dock) solo cuenta decisiones.

**Centro de mando · Etapa 6·5.** Título en `--t-title`; Pausar / Actualizar / Desactivar en píldoras planas con 8 px entre sí y 16 px bajo el título. «Frecuencia de actualización» y su selector forman una fila etiqueta–valor. La frescura es una línea de apoyo `--t-support` en `--ink-3` (el aviso de desactualizado conserva `--warning`). Buscador y filtro a 20 px arriba y 12 px entre ellos, con aro interior de 1 px (12 %) que se aclara al 40 % al enfocar. Cada encargo es una fila `12px 16px`, radio `--r-row`, 4 px entre filas y `--row-hover` al pasar; título `--t-headline` a dos líneas, metadatos `--t-support` y ruta/ID en `--mono` `--ink-3`.

**Presupuesto 6·5 (deltas de bordes).**
- `src/plugins.css` 9→8: `.plugin-preference select, .cc-filters select, .cc-filters input` cambia `border: 1px solid var(--hairline)` por aro `inset 0 0 0 1px` (campo isla).
- `src/activity.css` 3→2: `.activity-tray button:not(.icon-button)` retira `border: 1px solid transparent`; las acciones son planas.
- `src/repository.css` 11→9: `.rp-button` (botón plano en píldora) y `.rp-file-bar` (cabecera sin divisor) retiran su borde.
- `src/memory.css` 5→4: `.mem-chips>span` deja de ser caja anidada; queda como texto de apoyo.
- `src/settings.css` sin cambio de recuento: `.st :is(.st-input, .st-select)` pasa de relleno a aro de 1 px (12 %→40 % al enfocar, sin anillo de foco grueso); `.st-btn` secundario plano; Guardar sigue siendo la única primaria.
- Ramas e Incorporaciones (0 bordes): `.br-filter` es segmento plano (activo `--row-hover`, no marfil); `.br-button`/`.inc-button` planos y `.is-primary` marfil sin `--shadow-key`.

**Presupuesto vigente tras trasladar 6·1–6·6.** Material, isla del compositor, dock, rail, bandeja/centro de mando, acento, foco «luz», contador de contexto y cita ya están integrados. Recuento con `drawnEdges` sobre las hojas actuales (al día con las barras del lienzo, 2026-11-30): `activity` 1, `branches` 0, `canvas-ui` 7, `chat` 6, `agent-identity` 3, `incorporaciones` 0, `markdown-table` 4, `memory` 4, `menus` 0, `phantom-chat` 0, `plugins` 7, `references` 8, `repository` 9, `research-reader` 1, `sidebar` 1, `settings` 2, `skills` 4, `studio` 5, `styles` 24, `terminal` 1, `tools` 13, `video-log` 4, `video-review` 3; el resto 0. Es exactamente lo que fija `test/design-budget.json`: los deltas de 6·1–6·6 ya están absorbidos y no queda holgura ni delta pendiente. Los tests de tokens verifican el recuento.

`activityMood` prioriza `asleep` (host desconectado), `unsure` (fuente no fresca), `grin` (necesita al usuario), `working` (trabajo real) y `calm` (reposo). `PhantomFace` renderiza el rig existente `TitiGhost` en canvas HiDPI, cuerpo `--identity-ink:var(--on)` y render pixelado. El notch del dock recibe la identidad solo en una escena poblada con personaje habilitado: la cara de 16×16 px sustituye al punto de estado (2026-11-30; antes 28×28 px). En vacío o con «Mostrar Titi» apagado usa el punto de 6 px; texto y acciones de actividad permanecen disponibles. El rail no añade otra mascota.

## Acento · Etapa 6·6

El acento de Apariencia (`--accent`, marfil por defecto) significa «tú y tu acción»; los colores de estado significan «el agente». Por eso nunca comparten papel.

- **Sí:** `--primary: var(--accent)` con `--primary-ink: #141414` (AA ≥ 6,7:1 sobre todos los acentos) en enviar del compositor (`.pc-send`), «Nueva sesión» (`.dock-primary`), `.st-btn.is-primary`, `.button.primary` y primarias de diálogo; hover/pulsado `--primary-hover`/`--primary-press` (mezcla 12 % con blanco/negro). `caret-color: var(--accent)` en compositor, paleta y campos de Configuración; foco, enlaces de prosa y selección.
- **Nunca:** estados (`--working`, `--attention`, `--danger`, `--success`), superficies, texto de lectura, iconos de herramientas, interruptores (marfil `--on`) y segmentados (plano `--surface-3`). `test/design-tokens.test.mjs` prohíbe `var(--accent|--primary)` en selectores de estado e interruptor.

## Movimiento

| Duración | Curva | Uso |
|---|---|---|
| `--dur-fast` 120 ms | linear | Realce tonal de filas y controles; sin escala ni desplazamiento |
| 160 ms | linear | Fondo del interruptor, luz del foco |
| `--dur-enter` 200 ms | `--ease-settle` | Thumb del interruptor; entrada de mensaje nuevo (`@starting-style`, opacidad + 4 px) |
| `--dur-open` 320 ms | `--ease-settle` | Menú, bandeja, paleta; maximizar con FLIP |
| 900 ms | `--ease-settle` | Destello del aro al saltar a un panel |
| `--dur-enter` 200 ms | `--ease-settle` | Entrada de fila nueva del hilo (opacidad + 4 px) |
| bucle 1,6 s | ease-in-out | Marca viva (opacidad 1 → .3) de la fila en curso y de la línea viva |
| bucle 2,8 s | linear | Brillo del verbo en curso (gradiente con `background-clip: text`; antes 2,4 s) |
| bucle 3,2 s | por pasos | Luz en tinta del borde de «trabajando» (deroga la cometa; ver «vida y fondo vivo») |

No se anima: altura del compositor, color de estado, rebotes/escala de botones, bucles decorativos; en el hilo no hay spinners. Movimiento reducido desactiva la entrada de mensajes y de filas, detiene la marca viva y devuelve el verbo a color sólido.

**Contrato ampliado (`src/motion.css`).** Tokens: `--ease-spring` (resorte suave, `cubic-bezier(.34, 1.36, .64, 1)`), `--ease-exit`, `--dur-pop` 180 ms, `--stagger` 30 ms. Utilidades: `.motion-pop-in`, `.motion-pop-out`, `.motion-pulse-slow`, `.motion-stagger` (retardo `--i` × `--stagger`).
- Escala 0.97→1 y resorte solo en entrada y confirmación; la salida usa `--ease-exit`. Nunca en hover, foco ni controles en reposo.
- Pulso lento (≥ 2 s, solo opacidad) únicamente para «te necesita».
- Sigue prohibido todo bucle decorativo.
- Todo `@keyframes` y `animation` vive bajo `prefers-reduced-motion: no-preference`; con movimiento reducido no hay animación. Concentración (`.studio-concentration`) detiene las utilidades.

E3 sustituye el hundimiento y el resorte de controles por feedback tonal de 120 ms linear, sin escala ni desplazamiento. `--ease-spring`/`--dur-spring` quedan como aliases de asentamiento/320 ms para compatibilidad. Rail y controles del shell aplican cambios inmediatamente con movimiento reducido. Las transiciones espaciales del objeto siguen el contrato E2; los controles internos aún no migrados pertenecen a sus etapas respectivas.

`Presence.jsx` conserva las entradas/salidas de otras superficies (200/120 ms); los paneles no compiten con FLIP al entrar y salen con opacidad durante 160 ms, sin blur ni escala. Con movimiento reducido, Presence aplica duración 0 ms. Los overlays salientes conservan `inert`. El paneo conserva su inercia.

Ambiente y luces permanecen estáticos incluso con «Pulso ambiental» guardado. Concentración atenúa ambiente/personaje al 12 %, oculta retícula y detiene animación CSS decorativa. `useSpriteMotion` vive en `TitiMascot.jsx` (antes en `GengarMascot.jsx`, retirado) y autoriza movimiento de Titi solo con intersección, visibilidad CSS efectiva, documento visible, ausencia de ancestro inert, movimiento permitido y Concentración desactivada. `calm`/`asleep` y los glifos funcionales usan pose quieta sin rAF; suspender o desmontar cancela el frame del rig. `TitiMascot.jsx` exporta la mascota Titi; no carga PNG/GIF. La quietud se exige en los scripts E4, sin atribuir resultados antes de ejecutarlos.

El dictado comparte `VoiceActivity` y `VoiceTranscript`. La transcripción vive en el campo: borrador previo y confirmado en tinta, parcial en secundaria; la vista previa no se guarda ni se concatena en cada actualización. Una píldora de 36 px, padding horizontal 12 y gap 8, contiene micrófono, seis barras redondeadas y tiempo transcurrido. Barras de 3 px, gap 3 y radio tokenizado de 2 px, altura gobernada únicamente por `voice.level`; silencio, permiso pendiente y transcripción no simulan captura. X secundaria descarta; palomita primaria termina. El chat dice «Esc descarta · Enter envía». No hay orbe, aura, blink, mensaje de escucha ni cancelación textual.

Captura y envío reutilizan `useVoiceRecorder`, `mergeDictation`, `sendAction` y `canSubmit`. Enter/palomita detienen y arman una sola entrega final; repetir Enter durante transcripción no duplica el envío. X/Esc desarman y conservan el borrador previo; cambio de proyecto/destino invalida resultados tardíos. La presentación mantiene foco en el campo al reemplazar el botón de micrófono. Permisos, errores, avisos y exclusión entre superficies siguen visibles. Movimiento reducido elimina interpolación de barras; no se crea ningún rAF decorativo. El reloj usa un intervalo solo mientras graba. La captura global conserva destino y foco protegido; terminal requiere revisar e insertar texto literal, sin Enter añadido ni secuencias de control. «Voz e intención» conserva interpretación y aplicación explícitas.

## Estados vacíos

`src/components/EmptyState.jsx` comparte la anatomía de icono, título, descripción, detalles, acciones y pista; `src/empty-state.css` controla su geometría. Los mensajes de carga, error y estado pertenecen a su fuente.

- **Tamaños:** `panel` (predeterminado) reserva 40 px para el icono, con SVG de 24 px, título de 15 px y cuerpo de 13 px; `hero` reserva 64 px, SVG de 32 px y título de 24 px (22 px a ≤850 px de ancho; 21 px e icono de 48 px a ≤650 px de alto); `compact` reserva 24 px, SVG de 16 px, título de 12 px y cuerpo de 11 px.
- **Retícula:** ritmo de 4 px mediante los tokens de espaciado: separación interna de 8 px (12 px en `hero`), padding vertical de 24 px (8 px en `compact`) y horizontal de 16 px por defecto. Descripciones y pistas se limitan a 44ch; las acciones pueden envolver. `--empty-inset` adapta el margen interior a cada panel: 8 px en los grupos del rail, 17 px en el índice de paneles, 16 px en selectores y 12 px en los grupos laterales del repositorio.
- **Alineación:** `hero` y `panel` centran horizontalmente caja y contenido en su contenedor; `hero` ocupa el canvas mediante `inset: 0`. `compact` alinea el contenido a la izquierda con el contenido/encabezado del panel, incorporando su inset. Se usan `min-width: 0`, límites de ancho y ajuste de texto para contener el contenido.
- **Identidad de entrada:** bienvenida y canvas sin paneles visibles usan Titi de 88×88 px (66×66 px a altura ≤699 px) cuando está habilitado el personaje; sin personaje conservan carpeta/capas como respaldo. La caja del icono se adapta al rig. La mascota es `aria-hidden`, con título, explicación y acciones en español aportados por `EmptyState`. No hay otra mascota en dock, rail, cabecera/vacío del chat o fondo de la misma escena. Los pequeños `PhantomGlyph` funcionales son quietos, de 16 px en la app.

`test/empty-states-desktop.mjs` implementa mediciones en Electron y host aislados a 1520×980 y 1100×760: centros y bordes con tolerancia de ±2 px, overflow horizontal sin tolerancia y capturas `/tmp/opencode/empty-states-*.png`. Incluye bienvenida, Skills/Plugins sin proyecto, canvas sin paneles, ambos grupos del rail, índice vacío y chat nuevo; exige esos casos y examina los demás `.empty-state` visibles. Esto describe la prueba; los resultados corresponden a los checks del controlador.


## Comportamiento y contratos

Contratos de interacción, persistencia y navegación. Donde citen radios, sombras o bordes concretos, mandan las Reglas de arriba.

### Capturas y enlaces del chat

El Markdown del chat renderiza enlaces como acciones de teclado/puntero, no texto decorativo. Los enlaces `file:///ruta/captura.png` o rutas absolutas de imágenes PNG/JPEG/WebP/GIF expanden una vista previa dentro del mensaje; `![descripción](ruta)` la muestra directamente. La cabecera incluye «Cerrar vista previa» y estados de carga/error explícitos. Se reutilizan superficie, hairline, radios y foco del tema; la imagen mantiene su proporción, se adapta al ancho del mensaje y el hilo conserva su scroll.

La lectura pasa por `desktop.previewImage`: solo archivos raster de hasta 12 MB dentro de proyectos, artefactos autorizados o `/tmp/opencode` (capturas locales del agente). No se carga `file://` directamente en Chromium ni se amplía la CSP. Enlaces HTTP(S) abren el navegador del sistema; otros archivos usan la apertura local ya autorizada. Esquemas ejecutables y archivos remotos no generan acciones. Verificación: `test/local-images.test.mjs` y `test/markdown-links-desktop.mjs`.

### Controles, navegación y campos

Los controles del shell siguen las medidas y niveles E3 descritos arriba; las primarias usan `--on`/`--on-ink`. El rail se describe en «Lienzo y chrome» (v3 Sidebar, 2026-11-30): cabecera de 52 px en un bloque con marca cuadrada, filas Buscar y Bandeja, sesión de una línea de 36 px (56 px solo cuando te necesita), sin texto de estado ni punto por fila, «En el mapa» plegado y pie con una fila por proveedor cuyo detalle abre el panel lateral «Uso y conexión»; Esc devuelve el foco a la fila que lo abrió y un clic fuera lo cierra. Derogada en esa fecha la regla de rail de 56 px por fila con insignia de 32 px. Los formularios y cabeceras internas conservan sus contratos hasta su etapa. Los campos permanecen etiquetados; carga, error, vacío y no disponible conservan mensajes distintos y ligados a sus fuentes.

Las filas de proyectos y paneles truncan nombres largos conservando etiquetas y rutas accesibles. La selección usa velo neutro y `aria-current`, con acento local en el glifo del panel. El acceso independiente a foco aparece por hover, foco de teclado, estado pulsado o dispositivo sin hover. Arriba/abajo e Inicio/Fin desplazan foco y revelan destino sin activarlo; Enter/Espacio activan, Tab conserva el recorrido nativo. Carpetas y utilidades no añaden contornos de fila. Conexión conserva texto junto a su punto de estado.

El drawer retiene Tab/Shift+Tab, empieza en cerrar, cierra con Escape o scrim y restaura el foco de apertura salvo navegación explícita. Cerrado es inert; abierto vuelve inert el workspace y bloquea entrada PTY/oculta navegador nativo mediante la política de overlays existente. El rail de escritorio reserva ancho e insets. Mientras un control del rail tiene foco, el canvas bloquea la apropiación automática de entrada por la terminal; al salir del rail libera esa propiedad y un clic en terminal puede recuperarla.

El foco de teclado usa contorno de 2 px; en filas el offset es −2 px para no recortarlo. La nota usa el caret sin segundo contorno interior. xterm conserva cursor y entrada propios. El campo del compositor ya no dibuja outline marfil (`outline: 0` explícito): su foco es la luz del aro de la isla y el paso tonal del relleno; los botones y `summary` conservan su outline de teclado. Dictar cambia el aro de la isla a `#ffffff26`, sin halo. Los selects nativos comparten chevrón `--muted` y transición `--dur-fast`.

### Configuración, Apariencia y persistencia local

`Settings.jsx` reúne la configuración en el inspector no modal de 320 px, a 12 px de arriba, derecha y abajo, con padding de 12 px. Sustituye la hoja centrada de 960 px; participa en la reserva operativa del inspector para dock, navegación y foco, sin modificar geometría persistida de nodos. Se cierra con X o Escape. El botón del rail y la acción `settings` de la paleta abren Configuración; `appearance` abre Apariencia y la ruta anterior `plugins` abre Conexiones (`Inspector.jsx`). En compacto se muestra la lista de categorías y luego su contenido con regreso a Configuración. Los paneles embebidos conservan adaptación por contenedor (dos columnas desde 620 px), scroll y lectura mediante `state.get` si falta el estado. Apariencia solo aparece cuando recibe sus controles desde `App.jsx`.

#### Lenguaje de Apariencia · Etapa 4

- Grupos planos `#111113`, radio concéntrico `24 − 12 = 12 px`, gap 12 px y títulos de apoyo con gap 8 px. Cabeceras de 32 px, margen superior 4 px e inset izquierdo 16 px. No hay aro ni degradado interior de grupo.
- Categorías existentes: discos de 32 px y glifos blancos de 18 px/trazo 1.75, sin cambio de silueta/color al interactuar. Git/repositorio y Datos/carpeta usan acero; Voz usa violeta; conceptos sin asignación en la tabla aprobada usan neutral. Se conserva la paleta literal L=0.64, C=0.10/0.11, sin normalizarla.
- Columna de icono de 32 px, gap 12 px y padding horizontal 16 px: icono a 28 px del exterior, etiqueta con insignia a 72 px. Divisores finos con sangría 60 px en categorías, 16 px en filas sin icono; valores y controles al mismo borde derecho. Hover/pulsado sobre toda la fila, radio 12 px, sin escala/desplazamiento; se ocultan por opacidad los divisores vecinos.
- **Derogado el 2026-12-01 por «Sistema v3 en producción · resto de pantallas»: el interruptor mide 32 × 18 con pulgar de 12 px, y los campos y botones ya no son píldoras de 38 px.** Switch 44×26 px, thumb de 20 px a 3 px del borde y recorrido 18 px; apagado `#4e4e50`, encendido marfil/oscuro. Fondo 160 ms linear, thumb 200 ms de asentamiento. Botones y campos sin borde ni relieve; foco visible y estados disabled/readonly conservados. Objetivos táctiles de al menos 44 px con puntero grueso.
- Los dos ranges existentes usan píldora de 32 px, icono interior, pista `linear-gradient(#323234,#222224)`, relleno `linear-gradient(#ece6d8,#cfcac0)` y contacto `inset 0 1px 0 #ffffff14`, sin aro. El input nativo conserva etiqueta, teclado, límites 0–100 y persistencia. La escala de interfaz conserva su select y catálogo real.

**Decisiones del orquestador sujetas a revisión de Carlos:** se admite exclusivamente la especialización del slider aprobada en Apariencia; «un solo fantasma por escena» cuenta la mascota, no los glifos pequeños de operación. Los controles ficticios del mock (animar sesiones, avisos, sonidos y escala 80–130) no se crean ni se conectan. La preferencia de personaje conservaba entonces `gengar`/`gengarIntensity` con el nombre visible Titi; desde 2026-12-01 se guarda como `titi`/`titiIntensity` y las claves legadas se migran (ver «Titi integrado»). Los assets heredados se conservan. Estas decisiones delimitan E4; no acreditan aprobación de la implementación ni completan E5.

| Categoría | Contenido implementado |
|---|---|
| Agentes | «Proveedores»: una fila por proveedor detectado (Claude Code, OpenCode, Codex) con estado real de sesión, interruptor de habilitar (Claude no se deshabilita si es el único) y motivo si no está disponible, con «Detectar» y reintento. «Motor por área» (Chats, Encargos, Tareas, Juez): agente y modelo solo entre proveedores habilitados; el agente por defecto y el modelo de tareas viven aquí. Shell de sesiones nuevas; activación de tareas y memoria de Phantom por proyecto, ejecutable y carpeta de datos |
| Git e integración | Integración automática y comando de pruebas antes de integrar, por proyecto |
| Apariencia | Fondo, acento, escala de interfaz, ambiente, personaje, concentración y retícula |
| Voz | Proveedor, modelo, URL de API, comando local y salida del motor; comando para instalar o actualizar el motor local |
| Teléfono | `MobileSettings` y `AndroidGatewaySettings` usan grupos y filas como el resto de Configuración, con estado, conexión, vinculación y permisos por dispositivo |
| Conexiones | Bitácora de videos desde Markdown y su apertura; Convenciones cuando su fuente está lista, por proyecto |
| Datos y respaldo | Exportación con historial opcional, selección y confirmación de importación JSON, carpeta de datos |
| Avanzado | Cerrar solo la ventana o detener todo y salir, con confirmación si hay actividad; versión y detalles del equipo |

Los campos de texto se editan como borradores con Guardar y Descartar; los selectores e interruptores guardan al cambiar. Shell y voz usan `settings.update`; los proveedores habilitados y los motores por área se guardan en `settings.providers` y `settings.executionDefaults` (contrato en `docs/provider-engines.md`); la preferencia de card nueva sigue en localStorage como `phantom.cardMode`. La configuración de Phantom actualiza valores propios del proyecto con `plugins.update` cuando ya existen y usa los ajustes generales para los demás. Conexiones usa `plugins.update` y Git `merge.configure`, ambos con el proyecto explícito; Git y Conexiones piden abrir un proyecto si falta. Los fallos de carga y guardado conservan mensajes visibles. Estas rutas de persistencia son distintas de las preferencias locales de Apariencia descritas a continuación.

Las opciones de fondo de Apariencia usan CSS con previsualizaciones ilustrativas. Selección con check y `aria-pressed`; acentos Azul, Naranja, Verde, Rojo y Marfil. Intensidad ambiental y presencia de Titi tienen salida numérica independiente; «Mostrar Titi», «Pulso ambiental», «Concentración» y retícula son controles `role="switch"` etiquetados. Restablecer devuelve Grafito/Marfil/retícula ON/ambiente 55 %/personaje OFF al 55 %/pulso OFF/concentración OFF/sin imagen.

Las muestras seleccionadas usan check y tinta, sin outline persistente: los fondos añaden el relleno neutro de selección. La muestra de fondo seleccionada conserva un outline de 2 px y offset de 3 px exclusivamente con `:focus-visible`. Los discos de acento conservan sus colores guardados y el check oscuro; la señal de foco de teclado permanece independiente.

Las preferencias se guardan sincrónicamente en localStorage bajo `phantom:studio:${workspaceId || 'default'}`, por proyecto y perfil local. Cambiar proyecto carga sus preferencias sin copiarlas del anterior. La versión 4 migra Lilac/Iris/Cyan a Azul, Mint a Verde, Amber a Naranja y Rose a Rojo; fondos retirados Gengar/Aurora pasan a Grafito. Conserva imágenes válidas, booleanos explícitos del personaje (`titi`, `titiIntensity`), intensidades y campos desconocidos; las claves legadas `gengar` y `gengarIntensity` se leen como `titi` y `titiIntensity` cuando las nuevas faltan y se eliminan del resultado. Sin elección explícita, el personaje queda OFF. La normalización es idempotente; la lectura no sobrescribe el original y el siguiente cambio guarda v4. JSON inválido recupera defaults; claves, booleanos, intensidades finitas 0–100 e imagen se validan. Un fallo al escribir notifica y no aplica el cambio. Es almacenamiento local, no sincronización cloud.

La imagen propia admite PNG/JPEG/WebP de hasta 2×1024×1024 bytes, decodificados con `createImageBitmap` antes de producir la data URL. La recarga solo acepta data URLs base64 del tipo permitido menores de 2.800.000 caracteres. Los fallos de tipo, tamaño, lectura, decodificación y guardado tienen mensajes visibles; el campo se desactiva durante la carga. Desmontar o restablecer invalida solicitudes pendientes. Elegir fondo elimina la imagen; quitar imagen conserva el fondo elegido. La imagen local se superpone a la atmósfera, centrada y con `cover`, bajo la atenuación ambiental; Titi ocupa su único emplazamiento independiente. Las capturas de revisión son evidencia de ejecución, no assets de marca.

### Trabajo espacial y propiedad de entrada

Selección es la herramienta predeterminada: arrastrar canvas vacío selecciona paneles intersectados y Shift añade. Mano (H), Espacio mantenido fuera de edición o botón central permiten paneo sobre contenido; V vuelve a selección. La rueda normal dentro de un panel pertenece a su contenido; Ctrl/Cmd/Alt+rueda hace zoom alrededor del cursor en mapa. Trackpad y pinch conservan paneo y zoom anclado; foco conserva scroll/entrada del panel.

La navegación agrupa selección, mano y comentarios en el segmentado E3, junto a zoom, encuadre, minimapa y guía. Barra de 48 px, secundarios de 36 px pintados y numerales tabulares. El popover ofrece 25/50/100/150 %, encuadrar todo (0) y selección (2); 1 restaura 100 % y +/− usa el centro del área operativa. La navegación es un grupo compacto abajo a la derecha, alineado por abajo con el dock, con el minimapa 12 px encima; en densidad `full` el segmentado muestra V/H/C como `<kbd>`. Los controles permiten scroll horizontal si falta ancho. Los popovers abren encima del grupo, alineados a la derecha, y cierran por Escape/clic exterior.

Encuadre y minimapa usan el área operativa medida, con 72 px libres arriba y 16 px abajo. Al estabilizar un resize se reencuadran mediante cámara los paneles visibles que exceden el área, sin alterar coordenadas/dimensiones persistidas; los deliberadamente fuera de pantalla permanecen fuera. Tab sobre un panel recortado lo encuadra. Foco usa insets laterales de 12 px, y=72 px y altura del stage menos 88 px; volver a mapa al mismo tamaño conserva cámara.

La entrada de cámara se acumula en ref y renderiza una vez por frame de entrada. Persiste tras 180 ms de inactividad, al soltar, blur o protocolo de flush, con identidad de proyecto explícita. La navegación discreta interpola 180 ms y admite interrupción; movimiento reducido aplica destino directamente. Los cuerpos memorizados evitan rerenders por cámara; las previsualizaciones geométricas confirman el último ref al soltar.

Identidad de cámara/layout y nombres se conservan separados de geometría temporal de foco y rutas canónicas. La navegación cede a edición, incluido xterm. Escribir en terminal exige stream activo escribible y foco real: Espacio, Escape, Ctrl+C, `0` y letras pertenecen a terminal. Ctrl/Cmd+Shift+Enter es la ruta explícita a foco de panel. El inspector no modal no reenvía teclas al PTY. Superficies bloqueantes y transporte desconectado mantienen el bloqueo; la oclusión del navegador nativo tiene política separada.

Solo un navegador enfocado y no oculto muestra su vista nativa; overview y ausencias siguen siendo contenido de ejecución. Phantom conserva autoridad sobre Cards/Decisiones/Skills; layout, referencias, borradores y notas son de la aplicación. Los errores de fuente/guardado permanecen visibles y relanzar una sesión terminada/perdida es explícito.


## Verificación

Checks del mandato E4, a cargo de Phantom:

```text
npx vite build
node --test test/design-tokens.test.mjs
node test/design-capture.mjs design-v2-e4
node test/terminal-borders-smoke.mjs
node --test test/appearance-preferences.test.mjs test/interface-scale.test.mjs test/execution-policy.test.mjs test/public-settings.test.mjs test/project-identity.test.mjs test/session-glyphs.test.mjs
```

Los scripts de escritorio cargan el build; el controlador ejecuta `npx vite build` antes. Esta edición no declara resultados de checks ni aprobación visual. `design-capture` conserva sus escenas E1–E3 y añade inspector, grupos planos, paleta estable, hover/pulsado, switches, teclado del slider, navegación entre categorías y conteo de identidad en vacío/mapa. `titi-visual` y `ui-refinement` cargan el catálogo estático de Storybook y requieren ese build propio; `titi-identity-desktop` (que sustituye a `gengar-identity-desktop`) sirve un fixture aislado de componentes con Vite/Chromium, sin confundirlo con integración Electron.

Las mediciones geométricas E3 admiten 1/64 px de cuantización al aplicar el zoom de Electron; los tokens se comprueban con igualdad exacta. La comparación E4 de reposo/pulsado espera el fin de la apertura del inspector y mantiene igualdad exacta de rectángulos; sus insets se miden respecto al contenedor de posicionamiento, no al wrapper `display:contents` de Presence. El foco exige `:focus-visible`, trazo sólido y token de 2 px, contemplando su ajuste a píxeles físicos. El «antes» registra recortes históricos; el «después» exige estado sin recorte.

`npm test` incluye las restricciones de tokens/materiales y las pruebas de preferencias importadas por `test/design-tokens.test.mjs`. Estas últimas cubren normalización, migración, validación, conservación de preferencias y claves por proyecto. Las comprobaciones estáticas de contraste cubren planos y pozos opacos incluso sobre blanco, selección/hover/pulsado del rail, teclas activas y glifos sobre los discos de estado, conservando los umbrales AA.

Las herramientas de captura y scripts de escritorio son evidencia complementaria solo si se ejecutan y revisan sus resultados:

- `node test/design-capture.mjs <etiqueta>`, tras build: capturas `/tmp/opencode/design-<etiqueta>-*.png`.
- `node test/solid-workplanes-desktop.mjs`: materiales calculados, elevaciones, texto de vecinos, foco y controles en conversaciones/terminales; su nombre no convierte en opacos los nuevos planos.
- `node test/spectral-ui.mjs`: estados, mapa/selección/foco, acciones IPC sintéticas, hit-testing, separación de chrome y preferencias de accesibilidad; capturas `/tmp/opencode/spectral-ui-*`.
- `node test/unified-design-desktop.mjs`: compositores, preferencias heredadas, Titi único, concentración, movimiento reducido y errores del renderer; capturas `/tmp/opencode/unified-design-*`.
- `node test/titi-identity-desktop.mjs`, `node test/titi-visual.mjs` y `node test/ui-refinement.mjs`: rig compartido, quietud y emplazamientos; contención, foco, disabled/readonly y acciones de formularios.
- `node test/empty-states-desktop.mjs`, `node test/sidebar-floating.mjs`, `node test/canvas-controls.mjs` y `node test/desktop-motion.mjs`: geometría de vacíos, navegación/foco, propiedad PTY y ciclo de movimiento.

La integración debe distinguir la cobertura declarada de estos scripts de su ejecución y de la revisión visual humana. El controlador comunica los checks y el padre integra y revisa el conjunto; las decisiones E4 indicadas arriba siguen sujetas a revisión de Carlos.

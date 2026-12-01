# Sistema de diseño v3

Memoria del proyecto para quien continúe (humano o agente). Los valores de las tablas están copiados de `design-system/v3/tokens.css` (dirección A); si difieren, manda el archivo.

## 1. Qué es y estado

El v3 es el sistema de diseño que vive en Storybook como capa aparte. Desde el **2026-11-30** (decisión de Carlos: el v3 manda en producción) sus **fundamentos están en producción**: superficies, tinta neutra, primario, borde, radios, dos sombras, roles de texto y Geist/Geist Mono, escritos como valores en `src/canvas-ui.css`, `src/studio.css` y `src/terminal.css` (ver «Sistema v3 en producción · fundamentos» en `DESIGN.md`). Producción sigue sin importar nada de `design-system/v3`. **El Sidebar completo está en producción** desde el 2026-11-30 (tres entregas: lista, pie y cabecera; ver sección 7), escrito con tokens de producción. **Los botones con texto están en producción** desde el 2026-11-30 (receta en `design-system/v3/boton-produccion.md`; ver «Sistema v3 en producción · botones» en `DESIGN.md`): `.button`, `.tw-button`, `.br-button`, `.inc-button`, `.fh-button`, `.rp-button`, `.st-btn` y `.oh-action`. **Las barras del lienzo están en producción** desde el 2026-11-30 (ver «Sistema v3 en producción · barras del lienzo» en `DESIGN.md`): el dock de crear y la navegación del lienzo siguen la receta de `design-system/v3/dock.css` (caja de 40 px, controles fantasma de 32 px, control de estado con el color solo en el punto, «Nueva sesión» como único lleno, etiqueta propia, densidades), escrita con tokens de producción en `src/shell.css`; con ellas llegaron `.icon-button` como cuadrado fantasma de 32 px, el segmentado sin píldora (`.control-segmented`, `.st-seg`) y el foco suave (`--ds-edge-hover`, `--ds-edge-focus`, `--ds-focus-ring` en el `:root` de `src/canvas-ui.css`) en las dos barras, `.icon-button` y `.button`. **El desplegable `<Select>` está en producción** (`src/components/Select.jsx` + `src/select.css`): sustituye a los 39 `<select>` nativos del escritorio y recibe el valor (no el evento) en `onChange`. **La sesión, entrega 1 de 4, está en producción** desde el 2026-11-30 (ver «Sistema v3 en producción · sesión» en `DESIGN.md`): cabecera única de 40 px en todos los paneles del lienzo, estado como punto de 6 px + palabra en tinta (el color solo en el punto), acciones fantasma de 28 px que aparecen con hover o foco, el interruptor Chat · Terminal en la cabecera, y la franja de plan y las bandas de 32 px bajo ella. **Desde el 2026-12-01 también están en producción** (ver las secciones «Sistema v3 en producción · …» de `DESIGN.md`): el **hilo del chat** (`src/chat.css`: burbuja del usuario, fila de 24 px, «lo que la sesión te pide»), la **terminal** (`src/terminal.css`, `src/terminal-journey.css`: tarjeta, bloque `.pt-need`, pie de 40 px, terminal abierta), el **compositor** (`src/chat.css`, `src/voice.css`: caja con hairline y una sola fila de 28 px), el **aspecto y los gestos del lienzo** (`src/canvas-ui.css`, `src/hooks/canvas-snap.mjs`: rejilla «escala», aro de 1,5 px en `--focus-ink`, ocho asas, imán de 8 px, Esc y Alt + flechas), las barras en una sola fila (`--nav-width`), el color «Señal» (`--primary-ink #0a0a0a`, Lima disponible), **Titi como voz de Phantom** (`src/components/TitiGhost.jsx`, `ActivityNotch.jsx`, `src/hooks/titi-voice.mjs`, `src/shell.css`) y los **avisos** (`src/notices.css`, `.app-notice`). También están en producción (2026-11-30 y 2026-12-01): los **niveles de zoom** (`src/hooks/canvas-lod.mjs`, `src/canvas-attention.css`, `src/components/TerminalJourney.jsx`: completo ≥ 70 %, medio 45–70 %, lejos 25–45 %, muy lejos < 25 %, con vista rápida `.ses-peek`), la **vida y el fondo vivo** (`src/activity-trace.css`, `src/canvas-motion.css`, `src/hooks/canvas-halo.mjs`), **agrupar el Sidebar por proyecto** con barra de acento y desvanecido (`src/components/SidebarPanels.jsx`, `src/hooks/sidebarModel.mjs`, `src/sidebar.css`) y el **resto de pantallas** (segmentados, campos de 32 px, color solo en el punto, estados de carga y error; `src/settings.css`, `src/plugins.css`, `src/empty-state.css`, `src/components/PluginPrimitives.jsx`).

**Estado final: la capa «Después» de `design-system/v3/rules.css` está vacía.** Todo lo que cambiaba ya está en las hojas de `src/`. Se comprueba con:

```sh
npm run -s build-storybook
node design-system/v3/parity.mjs
```

`parity.mjs` compara «Hoy» y «Después» sobre el build; con las 98 reglas originales de la capa aplicadas sobre el build de producción da **0 diferencias pendientes en las 162 stories de producción**. Las únicas **desviaciones aceptadas**: `--ink-3` en `#909090` (el portal usa `#8f8f8f`, 4,49:1 sobre `--surface-3`) y «Trabajando» en lima. Lo que queda por hacer está en la sección 8.

Primera fase cerrada el **2026-11-30**: fundamentos, primitivas, desplegable, estados y Sidebar, aprobados por Carlos en el portal.

## 2. Por qué existe

Auditoría del 2026-11-28 comparando Deska, Orca y Claude Code sobre capturas y CSS reales. Hallazgos:

1. Superficies negro sobre negro, sin estructura.
2. Bordes prohibidos y compensados con 190 `box-shadow` y 72 degradados.
3. Radio 24px y píldoras en todo.
4. 29 tamaños de letra y mucho texto a 9–11px.
5. Color de estado pintando frases enteras.
6. El mismo control con varias formas (4 botones primarios, 3 segmentados, 3 buscadores).
7. Datos crudos en pantalla («## Título» sin renderizar, «Fuente: blocked», «hace 331 días»).
8. Filas de 1400px sin ancho de lectura.
9. Marcadores nativos (triángulos de `<details>`, ✔ ✖).
10. Identidad ausente e iconos de color sueltos.

Causa de fondo: no había capa de componentes base. 44 hojas CSS, 6.408 líneas, 244 variables, más de 30 prefijos de clase, 324 valores de padding distintos, 63 `!important`. La consistencia se vigilaba con tests en vez de salir de usar las mismas piezas.

## 3. Decisiones de Carlos

(2026-11-28 salvo que se indique.)

- Dirección **«A + acento del proyecto»**: grises neutros, primario claro; el acento del proyecto solo en foco, selección y marca.
- Tipografía **Geist + Geist Mono**, empaquetadas (`assets/fonts/Geist-Variable.woff2`, `assets/fonts/GeistMono-Variable.woff2`, licencia OFL en `assets/fonts/Geist-LICENSE.txt`). Se declaran en `design-system/v3/tokens.css`.
- **Desplegable propio** en lugar del `<select>` nativo (hay 41 nativos en 21 archivos).
- Se conservan: tema oscuro, Titi como identidad, lienzo espacial y acento/fondo por proyecto.
- **Sidebar aprobado el 2026-11-30** con indicador «Calma», densidad «Aire» y detalle de proveedores en panel pegado al rail.

## 4. Cómo verlo

```sh
npm run storybook          # 127.0.0.1:6006
npm run build-storybook    # escribe storybook-static/
```

Para compose/Docker, ver `docs/storybook.md` (sección «Docker y descubrimiento en Sitios»).

Barra de Storybook (`.storybook/preview.jsx`):

- **Vista** (`v3view`): Hoy · Después · Lado a lado · Apilado. Compara producción con v3 (`src/stories/v3-compare.jsx`).
- **Dirección** (`v3dir`): A · Monocromo quieto · B · Lienzo con atmósfera · C · Editorial cálido. Por defecto `hoy` y `a`.

La capa se activa con el atributo `data-v3="a|b|c"` en un elemento; todos los tokens cuelgan de `[data-v3]` y `[data-v3="a"]`, etc.

Páginas «Sistema v3»:

| Página | ID de story | Qué muestra |
|---|---|---|
| Portal | `sistema-v3--portal` | Entrada: resumen del sistema y enlaces |
| Reglas | `sistema-v3--reglas` | Superficies, texto, espaciado, cajas, foco, movimiento |
| Primitivas | `sistema-v3--primitivas` | Botones, campos, buscador, segmentado, switch, chip, fila, panel, disclosure, vacío |
| Controles / Desplegable | `sistema-v3-controles--desplegable` | `<Select>` en todos sus estados y tamaños |
| Estados / Sesión | `sistema-v3-estados--sesion` | Vocabulario de estado de sesión y dónde vive el color |
| Estados / Pantalla | `sistema-v3-estados--pantalla` | Vacío, cargando, error, sin conexión |
| Sidebar / Antes y después | `sistema-v3-sidebar--antes-despues` | Sidebar de hoy frente al v3 con escenarios |
| Sidebar / Límites | `sistema-v3-sidebar--limites` | Casos extremos (nombres largos, muchas sesiones…) |
| Sidebar / Proyectos | `sistema-v3-sidebar--proyectos` | Vista por proyecto |
| Sidebar pie / Antes y después | `sistema-v3-sidebar-pie--antes-despues` | Pie con proveedores y host |
| Sidebar pie / Casos | `sistema-v3-sidebar-pie--casos` | Escenarios de límites del pie |

## 5. Reglas del sistema (dirección A)

### Superficies y tinta

| Token | Valor |
|---|---|
| `--bg` | `#0a0a0a` |
| `--surface` | `#141414` |
| `--surface-2` | `#1c1c1c` |
| `--surface-3` | `#262626` |
| `--well` / `--terminal-bg` | `#0f0f0f` |
| `--ink` | `#ededed` |
| `--muted` | `#a1a1a1` |
| `--ink-3` | `#737373` |
| `--on` (primario) / `--on-ink` | `#ededed` / `#0a0a0a` |
| `--on-hover` / `--on-press` | `#ffffff` / `#d4d4d4` |
| `--working` | `#d4d4d4` |

Tres tintas (`--ink`, `--muted`, `--ink-3`); la jerarquía va por peso, no por más tamaños. Contraste AA calculado en la cabecera de `tokens.css`.

### Borde y radios

- Borde único: `--hairline` = blanco al 8 % (`color-mix(in srgb, #fff 8%, transparent)`), 1px. Superficies planas; `--object-fill` es plano.
- Sombra solo en lo flotante: `--shadow-float` = `0 8px 24px rgb(0 0 0 / .32)`. El resto de `--shadow-*` es `none`.

| Token | Valor |
|---|---|
| `--r-mark` | 4px |
| `--r-ctl`, `--r-row` | 6px |
| `--r-group` | 8px |
| `--r-obj`, `--r-isle` | 10px (12px en B) |

`--r-pill` se conserva solo para chips de estado, switches y avatares.

### Texto

| Token | Valor |
|---|---|
| `--t-display` | `600 20px/28px` |
| `--t-title` | `600 14px/20px` |
| `--t-headline` | `600 13px/20px` |
| `--t-body` | `400 13px/20px` |
| `--t-control` | `500 13px/20px` |
| `--t-support` | `400 12px/16px` |
| `--t-micro` | `500 11px/16px` |
| `--t-code` | `400 12px/18px` (mono) |

Familias: `--sans` = `"Geist", "Inter", system-ui, sans-serif`; `--mono` = `"Geist Mono", ui-monospace, "JetBrains Mono", "DejaVu Sans Mono", monospace`. Mínimo 11px.

### Espaciado

Única escala permitida para `padding`, `gap` y `margin`:

| Token | Valor |
|---|---|
| `--ds-space-1` | 4px |
| `--ds-space-2` | 8px |
| `--ds-space-3` | 12px |
| `--ds-space-4` | 16px |
| `--ds-space-5` | 24px |
| `--ds-space-6` | 32px |
| `--ds-space-7` | 48px |

### Cajas

| Token | Valor |
|---|---|
| `--ds-ctl-h-sm` / `--ds-ctl-h` | 28px / 32px |
| `--ds-ctl-px` | 10px |
| `--ds-row-h` / `--ds-row-h-lg` | 32px / 40px |
| `--ds-box-pad` / `--ds-box-pad-sm` | 16px / 12px |
| `--ds-field-gap` / `--ds-help-gap` | 6px / 4px |
| `--ds-icon`, `--ds-dot`, `--ds-chip-h` | 16px, 6px, 24px |
| `--ds-switch-w` × `--ds-switch-h`, `--ds-thumb` | 32px × 18px, 12px |

**Radios concéntricos**: radio interior = radio exterior − padding (mínimo 4px).

### Movimiento

`--ds-dur-1` 120ms, `--ds-dur-2` 180ms, `--ds-ease` `cubic-bezier(.2, 0, 0, 1)`; `--ds-dur-spin` 900ms y `--ds-dur-pulse` 2000ms para giro y pulso. Solo se animan color, borde, sombra, opacidad y `transform` ≤ 4px. Con `prefers-reduced-motion: reduce` todas las duraciones valen 0ms.

### Foco suave

`--ds-edge-focus` = borde con el acento al 55 %; `--ds-focus-ring` = `0 0 0 3px` con el acento al 18 %. `--ds-edge-hover` = blanco al 16 %.

### Estados de interacción

Hover solo con ratón · pulsado · foco (borde + anillo suave) · seleccionado · deshabilitado · cargando · error. Cada primitiva los define en `design-system/v3/primitives.css`.

### Estado de sesión

| Estado | Token | Valor |
|---|---|---|
| Trabajando | `--ds-state-working` | `#c6f135` |
| Te necesita | `--ds-state-attention` | `#f5c04a` |
| Bloqueada | `--ds-state-blocked` | `#f27670` |
| Lista | `--ds-state-done` | `#65ba83` |
| En reposo | `--ds-state-idle` | `var(--ink-3)` |
| Sin conexión | (sin token propio de color) | tinta apagada |

**Regla: el color vive solo en el punto, el icono o la palabra de estado; nunca en frases ni en fondos.**

### Estados de pantalla

Vacío (icono, frase corta, una acción), cargando con **esqueleto** (no spinner suelto), error (qué pasó, qué hacer, detalle técnico plegado) y sin conexión (franja con reintento). Ejemplos en `sistema-v3-estados--pantalla`.

## 6. Piezas disponibles

| Pieza | Archivo | Clases / componente | Estados |
|---|---|---|---|
| Botón | `design-system/v3/primitives.css` | `.ds-btn` + `--primary` `--secondary` `--ghost` `--danger`, `--sm`, `--icon` | hover, pulsado, foco, deshabilitado, cargando |
| Campo | ídem | `.ds-field`, `.ds-label`, `.ds-help`, `.ds-field-msg`, `.ds-input` | foco, error, deshabilitado |
| Buscador | ídem | `.ds-search` | foco, con valor |
| Segmentado | ídem | `.ds-seg` | seleccionado, foco |
| Switch | ídem | `.ds-switch`, `.ds-switch-field` | activo, foco, deshabilitado |
| Chip y punto | ídem | `.ds-chip`, `.ds-chip-count`, `.ds-dot` | por estado |
| Fila y lista | ídem | `.ds-list`, `.ds-row` (`--sm`), `.ds-row-text/-title/-support/-meta` | hover, seleccionada |
| Panel | ídem | `.ds-panel`, `.ds-panel-head/-path/-actions/-body` | — |
| Disclosure | ídem | `.ds-disclosure` | abierto/cerrado (sin triángulo nativo) |
| Vacío | ídem | `.ds-empty`, `.ds-empty-icon` | — |
| Giro | ídem | `.ds-spin` | cargando |
| Desplegable | `src/stories/v3-select.jsx` + `design-system/v3/select.css` | `<Select>` | cerrado, abierto, placeholder, deshabilitado, inválido, grupos, buscador |
| Estados | `src/stories/v3-states.jsx` + `design-system/v3/states.css` | `.ds-state-dot/-word/-reason/-empty/-skel/-error/-band…` | los seis de sesión y los cuatro de pantalla |
| Sidebar | `src/stories/v3-sidebar.jsx` + `design-system/v3/sidebar.css` | `SidebarV3` | ver sección 7 |
| Pie del Sidebar | `src/stories/v3-sidebar-foot.jsx` + `design-system/v3/sidebar-foot.css` | `SidebarFootV3` | ver sección 7 |

### `<Select>`

Props: `value`, `onChange(value)`, `options`, `placeholder` (`'Elegir…'`), `size` (`'md'` 32px | `'sm'` 28px), `disabled`, `invalid`, `searchable` (por defecto, buscador si hay más de 8 opciones), `id`, `aria-label`, `aria-labelledby`, `aria-describedby`, `defaultOpen` y `defaultQuery` (solo demo).

`options`: lista de `{ value, label, hint?, icon?, disabled? }`, o grupos `{ label, options: [...] }`.

Teclado: Enter, Espacio, ↓ o ↑ abren; ↑ ↓ mueven; Inicio y Fin saltan; Enter elige; Esc cierra y devuelve el foco; Tab cierra; escribir una inicial salta a la opción (con buscador, filtra). Se abre hacia arriba si no cabe abajo. Roles ARIA `combobox`/`listbox`/`option`.

### `SidebarV3`

Props: `scenario` (conjunto de sesiones de `v3-sidebar-scenarios.js`: `vacio`, `tipico`, `te-necesitan`, `muchas`, `nombres-largos`, `un-estado`, `planes`, `desconocido`), `grouping` (`'estado'` por defecto, o por proyecto), `collapsed`, `onGrouping`, `projectsOpen`, `indicator` (`'calma'` por defecto; también `'punto'`), `density` (`'aire'` por defecto; `'compacta'`).

### `SidebarFootV3`

Props: `scenario` (conjuntos de límites: `sin-datos`, `un-proveedor`, `claude-codex`, `cinco`, `al-limite`, `desactualizado`, `espera-429`, `error`, `cargando`), `detail` (`'panel'` por defecto | `'pie'` | `'ventana'`), `defaultOpen`. En `panel` y `pie` el contenedor del rail debe ser `position: relative`.

## 7. El Sidebar aprobado

- **Tres zonas**: cabecera, lista con scroll, pie.
- **Eje único de iconos**: columna de 24px (`--ds-sb-icon-col`), centro a 32px del borde, texto a 56px.
- **Fila de sesión**: 36px en una línea (`--ds-sb-row`); 56px (`--ds-sb-row-2`) solo cuando te necesita, con el motivo en tinta normal y un único punto ámbar. Sin columna de puntos.
- Agrupar **por estado o por proyecto**. 5 filas por grupo y «Mostrar N más». «Resto» plegado con más de 10 sesiones.
- **Marca de proyecto cuadrada**: 24px con dos iniciales en la cabecera, 20px con una inicial en listas.
- **Scroll fino** con desvanecido.
- **Pie**: una fila por proveedor (medidores «5 h» y «Sem») y estado del host en una palabra. El detalle va en panel lateral, sin sombra.

Resultado medido con 32 sesiones: 8 visibles frente a 7 de hoy; cabecera y pie 33 % del rail frente a 38 %; 7 elementos con color frente a 38.

**En producción (entrega 1 de 3, 2026-11-30): la lista de sesiones y «En el mapa»** de `src/components/SidebarPanels.jsx` y `src/sidebar.css`, con tokens de producción y los de espaciado y movimiento `--ds-space-1..7`, `--ds-dur-1/2` y `--ds-ease` añadidos al `:root` de `src/canvas-ui.css` (a 0 con `prefers-reduced-motion`). Eje de 24px; fila de una línea de 36px con marca de proveedor de 16px, título y tiempo en mono (en reposo solo con hover o foco); «Trabajando» en `--ink` con latido de opacidad; «Te necesita» a 56px con el motivo y un único punto ámbar; plan como «2/5»; estado completo para lectores de pantalla. «Enfocar» es un botón fantasma de 28px visible con hover o foco. Grupos por estado con 24px entre ellos, 5 filas y «Mostrar N más», reposo plegado con más de 10 sesiones; la densidad compacta automática se retiró. Paneles propios solo con la sesión seleccionada, sangrados con guía hairline; «En el mapa» plegado por defecto. Diferencias con la propuesta: se conservan las etiquetas de grupo del modelo («Necesitan tu atención», «Trabajando», «En reposo») y no hay barra de acento en la fila seleccionada ni desvanecido en el scroll.

**En producción (entrega 2 de 3, 2026-11-30): el pie** en `src/components/RailUsage.jsx`, `src/limits.css` y la fila de sistema de `src/sidebar.css`. Reposo: una fila de 32px por proveedor en el mismo eje (marca de 16px, nombre en `--t-support` que no se corta, por ventana «5 h» y «Sem» en `--t-micro` pegados a una pista de 3px —`--ink-3`, `--attention` desde 70 %, `--danger` desde 90 %— y el porcentaje del peor en mono a la derecha, «71 %» con espacio fino, coloreado solo desde 70 %). Estados: «Sin sesión», «Límite · vuelve en …», «En espera N min», dato viejo con punto hueco y «hace N h»; con más de 3 proveedores, los 2 más cargados y «+N proveedores» que despliega el resto; error sin datos, «No se pudieron leer los límites» con «Reintentar». Fila de sistema de 36px: punto de 6px y una palabra («Conectado», «Conectando…», «Reconectando…», «Sin conexión» con punto hueco, «Error de host»), latido leve al conectar, `role="status"`; el texto largo pasa al `title` y al detalle; Voz y Configuración son botones fantasma. Detalle «Uso y conexión»: columna de 320px pegada al borde derecho del rail (encima del rail en ventana estrecha), hairline con `box-shadow` inset, sin sombra, todos los proveedores separados por hairline con ritmo, reinicio, créditos y uso extra, «Actualizado hace …» con «Actualizar» (avisa de los proveedores en espera por 429) y el host al final con `connection.message` y «Reintentar», que llama al mismo `refresh()` que la pantalla «Reintentar conexión» de App. Esc devuelve el foco a la fila que abrió; clic fuera cierra. Helpers puros nuevos en `limits-view.mjs`: `pctText`, `paceText`, `railSelection`. Ninguna hoja cambia su número de bordes.

**En producción (entrega 3 de 3, 2026-11-30): la cabecera, Buscar, Bandeja y el rail contraído** en `src/App.jsx`, `src/components/ProjectSwitcher.jsx`, `Spaces.jsx`, `OrchestratorHub.jsx` (`OrchestratorRailEntry`), `src/sidebar.css`, `src/menus.css` y `src/orchestrator-hub.css`. Cabecera de 52px en un bloque (`.brand.rail-head`): marca cuadrada de 24px (radio `--r-ctl`, dos iniciales a 10px/600) en la columna de 24px, nombre en `--t-title` que trunca y debajo el espacio activo en `--t-support` `--muted`, chevron de 16px. Siguen siendo dos botones: el nombre (`.project-switcher > summary`) abre el menú de proyectos y la línea del espacio (`.space-switcher-trigger`) el de espacios (elegir, crear, renombrar, quitar; Alt 1…9 intacto). Contraer (`.rail-collapse`) solo con hover o foco dentro de la cabecera, siempre visible con `hover: none`. `ProjectMark` es la marca cuadrada en todos sus usos (`data-size="sm"`: 20px, radio 5px, una inicial a 11px) con el acento guardado del proyecto al 22 % sobre `--surface-3`; iniciales de palabras separadas por espacio, guion, guion bajo, punto o barra, y `title` con el nombre. Menú de proyectos: filas de 36px, marca de 20px, ruta en mono `--t-micro`, actual con `--row-selected`; el buscador «Nombre o ruta…» usa la receta de campo (`--surface-2`, hairline inset, `--r-ctl`, 32px). Bajo la cabecera, `.rail-actions` con dos filas de 36px en el eje: «Buscar» (`.rail-search`, abre el índice de paneles como el botón de la barra y su atajo, que se ve en mono con hover o foco) y «Bandeja» (`.oh-rail.rail-action`, número ámbar en mono `.oh-rail-count`, tope 99+, sin círculo), y un único hairline antes de la lista. El encabezado de la lista queda como «N sesiones» en `--t-micro` `--ink-3`, sin lupa. Rail contraído: solo la marca de 20px centrada, que expande. Ninguna hoja cambia su número de bordes.

Diferencias con la propuesta: el selector de la propuesta es un único botón; en producción son dos (proyecto y espacio) dentro del mismo bloque, como pidió Carlos. Agrupar por proyecto sí está en producción (ver abajo).

**En producción (2026-12-01): agrupar por proyecto, barra de acento y desvanecido** en `src/components/SidebarPanels.jsx`, `src/hooks/sidebarModel.mjs` (`groupProjectRows`) y `src/sidebar.css`. La cabecera de sesiones lleva el segmentado Estado | Proyecto (`.rail-seg`: 28 px, opciones de 24 px, `--t-micro`); la elección se recuerda en `phantom.rail.grouping`. En Proyecto, el abierto va primero y desplegado con sus filas vivas; los demás van plegados con las sesiones que declaran sus nodos guardados, y pulsar una fila abre ese proyecto. La fila seleccionada lleva una barra de acento de 2 px (`.rail-panel-row.selected::before`, `--accent`) y la lista se desvanece 16 px solo donde hay contenido oculto (`data-fade-top`, `data-fade-bottom`). Los botones de icono del rail usan `--r-ctl` y sus teclas `--r-mark`. Esto retira las dos diferencias con la propuesta anotadas en la entrega 1.

**Diferencias de la sesión, el lienzo y Titi con la propuesta (2026-12-01):** el aro del panel seleccionado es de 1,5 px en `--focus-ink` sin sombra (la propuesta aún flotaba al seleccionar); el mensaje del usuario es burbuja de `--surface-2` y no cita; las acciones del bloque «lo que la sesión te pide» se contestan también desde la tarjeta de la terminal; el aviso de contexto ofrece «Continuar en una terminal nueva» desde el 70 %; Titi mide 36 px en producción (44 px en el portal) y Concentración lo esconde en lugar de atenuarlo.

## 8. Qué NO está hecho y por qué

**Todo el v3 está en producción** (fundamentos, Sidebar con agrupar por proyecto, botones, barras del lienzo, desplegable, sesión completa con niveles de zoom y movimiento por estado, lienzo con fondo vivo, color «Señal», Titi, avisos y resto de pantallas). La capa «Después» está vacía. Lo que sigue es lo que queda de verdad.

La primera «Parte 1 · fundamentos en producción» (2026-11-28, commit `d2cd5e3`, task_aeea6d4a) se retiró al integrar porque chocaba con el «Refinamiento de UI» de `main`. Carlos decidió el 2026-11-30 que el v3 manda: los fundamentos se rehicieron sobre la estructura de `main` (un solo sitio para los planos, tintes con `color-mix`, aliases de sombra, radios concéntricos) cambiando solo los valores. «Trabajando» sigue en lima, y atención, peligro y éxito no cambian. `--ink-3` queda en `#909090` en producción (el `#8f8f8f` del portal da 4,49:1 sobre `--surface-3`).

Hecho y decidido (2026-11-30): fundamentos y Sidebar en producción; el acento por defecto de las preferencias sigue siendo Marfil (`#f2f0eb`, casi neutro) y no se cambia; «Trabajando» sigue en lima; el detalle de proveedores va en panel lateral.

Pendientes (lo que falta de verdad):

- Hecho en producción: botones con texto, `.icon-button`, el primario del dock, las dos barras del lienzo y el foco suave en esas piezas (2026-11-30); hilo, terminal, compositor, aspecto y gestos del lienzo, color «Señal», Titi (a la derecha del dock, dock callado en reposo) y avisos (2026-12-01).
- Hecho en producción desde entonces: niveles de zoom, movimiento por estado y fondo vivo, agrupar por proyecto, y el resto de pantallas (segmentados, campos de 32 px, color solo en el punto, ancho de lectura de 880 px, estados de carga y error, estados del Centro de mando en palabras, fechas de Cards con tope de una semana).
- **Titi integrado (2026-12-01)**: bandeja del sistema (`desktop/tray.mjs`), icono de las notificaciones del sistema y favicon con la cara de Titi; Titi en el cliente móvil y en la pantalla de recuperación como glifo operativo quieto; Gengar retirado (`TitiMascot.jsx`) y preferencias `titi`/`titiIntensity` con migración de las claves `gengar`/`gengarIntensity`. Regla vigente: como mucho un `[data-identity]` por escena (dock y estado vacío); en el resto, `PhantomGlyph` con `data-operation-glyph="titi"`. Detalle en `DESIGN.md` («Titi integrado») y `docs/titi-verification.md`.
- **Banda «sin conexión» con reintento** en las pantallas (Centro de mando, Cards): no se hizo; «Actualizar» queda deshabilitado sin conexión y el reintento necesita una decisión de producto.
- **Título con «## » de Markdown sin renderizar**: no se localizó en los componentes revisados.
- **Piezas que el portal aún no tiene**: menú contextual, diálogo, pestañas, tooltip y tabla (el toast existe en producción como `.app-notice`, sin pieza propia en el portal).
- **Pruebas de escritorio (Electron) desfasadas respecto del código, sin relación con el v3**: `test/sidebar-desktop.mjs` espera `.xterm` tras recargar, pero una terminal sin enfocar pinta la tarjeta (`.pt-card`) y solo monta xterm al enfocarla; `test/desktop-smoke.mjs` necesita el build empaquetado (`out/…/BUILD.json`); `test/design-capture.mjs` mide la sombra del slider y el fondo de `.st-ico` anteriores; `test/empty-states-desktop.mjs` aún pulsa el botón «Buscar en paneles» del encabezado retirado. `test/conversation-windows.mjs` se reescribió contra la ficha de lejos (`.pt-card.is-overview`) y la vista rápida (`.ses-peek`) sin ejecutarse. Las demás se actualizaron sin ejecutarse.
- **Comprobado en la app real** (Electron, perfil temporal, 2026-12-01): arranca sin errores de página; el rail muestra «N sesiones» con el segmentado «Estado | Proyecto» y el nodo de proyecto; el dock y la navegación comparten fila a 1322 px de ancho y la navegación sube por encima del dock a 956 px.
- **Conciliación de la capa «Después»** (valores que llegaron a `src/`): `--r-group` vale `max(8px, calc(var(--r-obj) - var(--box-pad)))` (8 px, como en el portal); `--composer-fill` y `--composer-fill-lit` siguen a `--surface-2` y `--surface-3`; `--settings-switch-*` a 32 / 18 / 12 px; campos y buscadores de 32 px sobre `--surface-2` con hairline de 1 px y foco que cambia el borde a `--focus-ink` sin halo; radios de control `--r-ctl` en `.pc-icon`, `.pc-permission`, `.pc-model`, `.pc-session-chip`, `.pc-reasoning`, `.pc-agent-trigger` y `.terminal-history-end`; textos mínimos de 11 px (kbd base, `.menu-kbd`, `.index-group-title`, `.pc-context-bands`, `.tool-item small`); un único chevron dibujado para `<details>` en `src/styles.css`; todos los contornos de foco en `--focus-ink` en lugar de `--accent`. Presupuesto de bordes: branches 2, canvas-ui 8, chat 7, panels 1, plugins 8, shell 1 (los nuevos son el hairline de los campos de 32 px).
- **`design-system/v3/rules.css`**: la capa está vacía; el archivo puede dejarse como punto de partida de futuras propuestas o retirarse cuando se decida.
- Sin comprobar en navegador al integrar: alineación de filas de 24 px, desvanecido del hilo con la barra de scroll, Titi (44 px) sobre la navegación en ventana estrecha, y `.canvas .canvas-world .resize-handle` frente a las reglas de `styles.css`, `studio.css` y `terminal.css`.

## 9. Cómo continuar

Todo lo del portal ya está en producción. Orden propuesto para lo que queda: **correr las pruebas de escritorio desfasadas → decisión de producto sobre la banda «sin conexión» → piezas que faltan en el portal (menú contextual, diálogo, pestañas, tooltip, tabla)**. Antes de cualquier cambio de estilo: `npm run -s build-storybook` y `node design-system/v3/parity.mjs` (0 diferencias; solo las desviaciones aceptadas de la sección 1).

Reglas de trabajo aprendidas:

- Una pieza nueva nace en `design-system/v3` y en el portal antes de tocar producción (la capa «Después» vuelve a usarse para eso).
- Ningún valor suelto fuera de tokens.
- Verificar con capturas además de los checks: los checks no ven cómo se ve.
- Un solo encargo a la vez por worktree.
- Las pruebas de escritorio se corren con `setsid timeout -k 5 120 node test/<nombre>.mjs` y necesitan `/tmp/opencode`. Las tres del rail (`sidebar-desktop`, `sidebar-floating`, `sidebar-context`) pasaron tras cada entrega del Sidebar. Las de las barras del lienzo (`canvas-controls`, `design-capture`, `activity-desktop`, `titi-identity-desktop`, `solid-workplanes-desktop`, `studio-desktop`, `desktop-motion`, `desktop-smoke`…) se actualizaron sin ejecutarse: hay que correrlas a mano. Lo mismo con las de la cabecera de sesión (`terminal-borders-smoke` mide ahora la palabra en `--ink` y el color en el punto; `titi-visual` y `unified-design-desktop` buscan `.activity-notch .notch-dot` en lugar del retirado `.notch-state-fallback`).
- Al llevar una pieza a producción, la franja «Hoy» de su página de Storybook pasa a copiar el DOM nuevo y la capa «Después» de `design-system/v3/rules.css` pierde lo que producción ya hace.
- No pasar el objeto `context` de Storybook como prop de React: rompe el render.

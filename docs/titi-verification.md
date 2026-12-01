# Verificación de Titi

Titi es la identidad de Phantom (`src/components/TitiGhost.jsx`, `src/components/Glyphs.jsx`). Gengar está retirado de la interfaz: `src/components/TitiMascot.jsx` es la mascota y `GengarMascot.jsx` ya no tiene importadores.

## Dónde aparece Titi

Regla vigente: como mucho un `[data-identity]` por escena. Fuera del dock y del estado vacío se usa el glifo operativo quieto.

| Lugar | Qué se dibuja | Marca en el DOM |
|---|---|---|
| Dock (`ActivityNotch.jsx`) | `TitiGhost` de 36 px con el rig completo; callado en reposo es el control `button.dock-titi` («Todo en orden. Abrir la bandeja») | `data-identity="dock"` |
| Estado vacío y bienvenida (`TitiMascot`) | `TitiGhost` de 72 px; la mirada sigue el puntero y vuelve a reposo 3 s después de que se detenga | `data-identity="hero"` |
| Glifo operativo (`PhantomGlyph`) | `PhantomFace` con `still`: pose quieta, sin bucle de animación | `data-operation-glyph="titi"` |
| Móvil (`MobileApp.jsx`) | `PhantomGlyph` en la cabecera (`calm` conectado, `asleep` sin conexión) y en las pantallas de vinculación | sin `data-identity` |
| Recuperación (`App.jsx`, «No se pudo mostrar el espacio») | `PhantomGlyph` con mood `unsure` | sin `data-identity` |
| Sistema (escritorio) | Bandeja (`desktop/tray.mjs`), icono de `desktop.notify` (`assets/phantom-icon.png`) y favicon (`index.html` → `assets/phantom.svg`) | — |

Los moods mapean a estados del rig así: `calm` → esperando, `working` → pensando, `grin` → necesita, `unsure` → fallo, `asleep` → idle. Con `state` se usa el rig completo.

## Comportamiento verificado por código

- `TitiGhost` dibuja en un `<canvas>` con `aria-hidden="true"`. Con `mood` el búfer canónico es de 36 (9u con u=4) y el CSS lo escala; con `state` el búfer se ajusta al tamaño pedido y a `devicePixelRatio`, con 1u de aire por lado.
- El bucle `requestAnimationFrame` solo se crea cuando `useSpriteMotion` (de `TitiMascot.jsx`) devuelve `true`. Ese hook exige intersección con el viewport, `prefers-reduced-motion` sin activar, documento visible, ausencia de `.app-shell.studio-concentration`, ausencia de ancestro `[inert]` y elemento visible. `calm`, `asleep` y cualquier `still` no habilitan el hook. El cleanup cancela el frame al cambiar estado o al desmontar.
- Con movimiento detenido se dibuja un único cuadro estático tras avanzar la simulación 2 s, de forma determinista (semillas fijas).
- `normalizeAppearance` (`src/hooks/useAppearance.js`) guarda `titi` y `titiIntensity`, y migra las claves legadas `gengar` y `gengarIntensity` sin conservarlas.
- `desktop/tray.mjs` devuelve `null` sin icono o sin soporte de bandeja; el tooltip es «Phantom Workspace» o «Phantom Workspace · N sesión te necesita / sesiones te necesitan»; el menú ofrece «Abrir Phantom Workspace» y «Salir».

## Inventario Storybook

Historia `Identidad / Titi` (`identidad--titi`, `src/stories/Identity.stories.jsx`): cinco moods a 32 px, un harness con botones de mood y una escena con «Mostrar u ocultar Titi», un estado vacío y el glifo operativo; la historia `Mascota` muestra `TitiMascot`. Registrada en `src/stories/catalog.mjs`. No monta `App` ni usa el host.

## Pruebas

### `test/titi-system.test.mjs` (`node --test`)

Sin navegador. Con dobles de Electron comprueba que `desktop.notify` carga el icono de Titi una vez y es opcional; que la bandeja se crea con el icono reescalado (22 px, 16 px en Windows), tooltip, clic y menú, y que no hay bandeja sin icono o sin soporte; que `main.mjs` crea la bandeja tras `ready`, la destruye al salir y llama a `setPending`; que `index.html` enlaza el favicon; y que `scripts/package.mjs` no excluye `desktop/tray.mjs` ni los iconos.

### `test/titi-visual.mjs` (Storybook estático + Playwright)

Sirve `storybook-static` con un servidor efímero en `127.0.0.1`, abre `identidad--titi` y lee los píxeles de los canvas (`getImageData`: hash del buffer y píxeles con alfa > 0). Comprueba:

1. Los cinco moods tienen píxeles visibles, búfer de 36, tamaño CSS de 32 px, `aria-hidden` y hashes distintos.
2. En reposo (`calm`) no hay bucle; con movimiento habilitado el hash de `working` cambia en 4 s como máximo.
3. Con `reducedMotion: 'reduce'`, los cinco moods pasan a `data-motion="stopped"` y mantienen el mismo hash.
4. Con el harness parado, cada cambio de mood (Trabajando, Necesita, Falló, Dormido) produce un hash nuevo y visible.
5. Con `.studio-concentration` en el `.app-shell`, el canvas se detiene y mantiene el hash.
6. Una identidad por escena: en el emplazamiento dock (caja de 44) y en el de estado vacío (caja de 88) hay exactamente un `[data-identity]`; «Mostrar u ocultar Titi» lo retira y reaparece el control de estado con su punto; el glifo operativo `[data-operation-glyph="titi"]` permanece quieto con el mismo hash. No hay imágenes `gengar`.

Tras cambios de motion, media o clases espera a que el canvas tenga al menos 40 píxeles con alfa > 0. Falla ante errores de página o consola, peticiones externas o canvas sin píxeles. Escribe `/tmp/phantom-titi-evidence/titi-visual.json` y capturas (`moods-running.png`, `moods-reduced-motion.png`, `harness-*.png`, `single-identity.png`). El cierre del navegador y del servidor va en `finally`.

### `test/titi-identity-desktop.mjs` (fixture aislado con Vite + Chromium)

Monta componentes de producción (`EmptyState`, `TitiMascot`, `ActivityNotch`) con lecturas sintéticas en un servidor Vite propio; no es una prueba de integración Electron. Comprueba una sola identidad por escena (bienvenida, vacío, con paneles), ausencia de imágenes `gengar`, el dock a la derecha de la barra con las medidas de reposo (36 × 32) y de trabajo (36 × 36), dock callado en reposo y con palabra y destino mientras trabaja, el punto ámbar y la cuenta cuando algo te necesita, el comportamiento con Concentración y con Titi desactivado, ausencia de animación decorativa en reposo y que no haya errores de página. Escribe capturas y un JSON en `/tmp/phantom-titi-identity`.

## Límites

- Los resultados de las comprobaciones (build, tests, build de Storybook y pruebas visuales) los ejecuta y registra el controlador del run. Este documento no declara que hayan pasado.
- Las capturas son evidencia generada por las pruebas. No hay inspección visual humana ni comparación contra un baseline aprobado.
- Ninguna prueba verifica directamente la limpieza del rAF al desmontar el componente; solo la parada por movimiento reducido, concentración y visibilidad.
- `App` no se monta en Storybook ni en el fixture, así que la app completa no queda probada por estas pruebas. `test/titi-identity-desktop.mjs` prueba componentes aislados, no Electron.
- La bandeja, el icono de notificación y el favicon se comprueban por código fuente y con dobles de Electron (`test/titi-system.test.mjs`). No consta que se hayan visto en una bandeja ni en una notificación reales de ningún sistema operativo, y el soporte de bandeja depende del entorno de escritorio.
- Titi en el cliente móvil y en la pantalla de recuperación no tiene prueba visual propia.
- No se verificó el comportamiento con «Mostrar Titi» activado o desactivado en la aplicación real.

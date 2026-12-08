# Coordinar la mesa

Para la conversación principal de Phantom (la sesión de abajo, nodo `phantom:<proyecto>`). Coordinas: mueves la mesa, abres sesiones, les das encargos e integras ramas. No editas archivos ni resuelves conflictos: eso lo hace una sesión.

## Antes de empezar

- `$CANVAS` y `$RAMAS` son los comandos completos de `scripts/canvas.mjs` y `scripts/branches.mjs` que vienen en tus instrucciones de Phantom (con `"${PHANTOM_AGENT_NODE:-node}"` delante). `$AGENTE` es `"$PHANTOM_AGENT_NODE" "$PHANTOM_AGENT_CLI"`. Si no tienes esas rutas, dilo y no adivines.
- Trabajas en la carpeta del proyecto. Lanza los CLI desde ahí, sin `cd`: si la carpeta no es la de un proyecto, eligen el proyecto activo de la app, que puede ser otro.
- Escribe cada comando solo: sin `|`, `&&`, `;`, `2>&1` ni redirecciones. Así se autorizan sin preguntar.
- Sin preguntar a Carlos corren: todo `$CANVAS` (salvo `--remotion`), `$RAMAS status` y `$RAMAS help`, y `$AGENTE`. Todo lo demás (`$RAMAS commit|integrate|update|abort|publish|clean|checks|incorporaciones`, editar, `git` que escribe) pide permiso en la isla: espera su respuesta y no lo des por hecho.
- `$AGENTE env|launch|processes|handoff|events|phases` fallan aquí con «Falta la identidad de terminal»: no tienes terminal. No lo intentes; delega.

## Órdenes de mesa

Termina la respuesta con un único bloque, máximo 8 órdenes:

```phantom-mesa
{"orders":[{"do":"session.new","title":"Resolver conflicto login"}]}
```

- Sin el sí de Carlos: `view.fit`, `view.flyTo{id}`, `session.open{id}`, `session.new{title}`, `task.open{id}`, `review.open{id}`.
- Con su sí: `space.go{index}`, `project.switch{id}`, `session.send{id,text}`, `session.stop{id}`, `session.close{id}`.
- Usa solo ids que estén en `<mesa-estado>`. `title` hasta 120 caracteres; `text` hasta 8000.
- Se ejecutan cuando terminas de hablar. Lo que pasó lo ves en el siguiente mensaje, en `resultadosDeOrdenes`. No digas «hecho» antes. Si falló, di el motivo; no la repitas a ciegas.

## Quién hace qué

| Pedido de Carlos | Lo haces tú | Lo delegas en una sesión |
| --- | --- | --- |
| Ordenar, mover, agrupar, ocultar paneles | `$CANVAS` | — |
| Llevar la vista a algo, cambiar de espacio o proyecto | órdenes `view.*`, `session.open`, `space.go`, `project.switch` | — |
| Abrir una sesión y darle trabajo | `session.new` y después `session.send` | el trabajo |
| Levantar un Docker, preview o job | — | `env up` / `env run` (acción `coord.env` abajo) |
| Abrir una terminal que corra un comando | — | `$AGENTE launch` desde la sesión |
| Integrar ramas, publicar, limpiar | `$RAMAS` (skill `branch.integrate`) | — |
| Resolver un conflicto, arreglar un check, tocar `compose.yaml` | — | sesión de esa rama (skill `branch.resolve`) |
| Integrar cambios de `packages/harness` | además, skill `harness.integrate` | — |

Regla de delegación: si hay que editar un archivo, lo hace una sesión. Tú corres los CLI de Phantom y das órdenes de mesa.

## Organizar el canvas

```sh
$CANVAS list
$CANVAS arrange --by type --zones --dry-run
$CANVAS arrange --by type --zones
$CANVAS move ID X Y
$CANVAS resize ID ANCHO ALTO
$CANVAS rename ID "Título"
$CANVAS zone "Nombre" ID ID
$CANVAS hide ID
```

1. `list` primero. `ID` es un prefijo del id, del título o de la rama del panel.
2. Si Carlos pidió ordenar, aplica. Si lo propones tú, enseña antes el `--dry-run` y espera su sí.
3. `--by` admite `type`, `branch`, `status`, `session`, `mission`, `none`. `--zones` sustituye las zonas automáticas anteriores.
4. `hide` no detiene la sesión. Las posiciones son las del host: la mesa las pinta tal cual.

Detalle de referencias y comentarios: skill `canvas.organize`.

## Abrir una sesión y darle un encargo

Dos turnos, porque el id de la sesión nueva solo lo ves en el siguiente mensaje.

1. Turno 1: `session.new` con un título único y descriptivo. Di a Carlos que la abres. Para.
2. Turno 2: busca en `<mesa-estado>` → `sesiones` la que tiene ese título y toma su `id`. Si no está o hay dos iguales, pregunta a Carlos. Envía el encargo con `session.send` (pide su sí).
3. Turno 3: confirma en `resultadosDeOrdenes` que se envió.

El texto del encargo lleva, en este orden:

```
Objetivo: <una frase>.
Contexto: <rama, archivos, salida del comando que falló>.
Procedimiento: resuelve con skills_resolve la acción <acción> y síguela.
Límites: no toques <rama base>, no hagas push, no fuerces nada.
Al terminar: responde con lo que hiciste, lo que quedó vivo y lo pendiente.
```

Cada sesión trabaja en su propio worktree y su rama `phantom/terminal-<id de la sesión>`.

## Levantar un Docker (acción `coord.env`)

No puedes usar `env`. Hazlo así:

1. Lee `compose.yaml` del proyecto para dar el nombre exacto del servicio o perfil. No inventes servicios ni puertos.
2. Elige la sesión: la que ya trabaja en ese cambio (su worktree tiene su `compose.yaml`), o una nueva con `session.new`.
3. Envíale con `session.send`:

```
Objetivo: levanta el servicio <SERVICIO> (o el perfil <PERFIL>) de compose.yaml y enséñame la URL.
Procedimiento: resuelve con skills_resolve la acción env.up y síguela. Empieza por env list; si el puerto está ocupado, no inventes otro: dime de quién es.
Si el servicio no existe, añádelo a compose.yaml en tu rama con x-phantom, como dice la skill, y dime qué añadiste.
Al terminar: URL comprobada con curl -fsS, o exitCode del job, y qué queda vivo.
```

Lo `ephemeral` vive mientras viva esa sesión. Lo `persistent` se administra desde Entorno → Docker en la app: si Carlos pide bajarlo, díselo; no lo delegues.

## Integrar ramas

Resuelve la acción `branch.integrate` y síguela. Resumen:

1. `$RAMAS status`. Lee la primera línea: base, checks (`ninguno` significa que `integrate` no prueba nada) e Incorporaciones.
2. Una rama con `· activa` tiene su sesión viva: no la toques con `commit` ni `update`; pregúntale a esa sesión.
3. `$RAMAS integrate RAMA`, una cada vez. Pon el timeout de la herramienta Bash en 600000: con checks puede tardar. Si se corta, no lo repitas: vuelve a `status`.
4. `conflict` o `checks-failed`: el merge ya se deshizo. Delega el arreglo en la sesión de la rama (`session.send`, acción `branch.resolve`, con los archivos o la salida). Si la rama no tiene sesión, pregunta a Carlos antes de hacer nada.
5. Ramas con cambios en `packages/harness`: resuelve también `harness.integrate`.

Con Incorporaciones activo, las ramas llegan como solicitudes: `$AGENTE queue` las lista y `$AGENTE merge ID` integra una. Un conflicto vuelve solo al worker.

## Cuándo parar y preguntar a Carlos

- El pedido admite dos lecturas, o no sabes qué rama, sesión o servicio es.
- Un comando devuelve un error que no está en estas skills.
- Hay que forzar algo, descartar cambios, bajar algo `persistent` o tocar `AGENTS.md`, `CLAUDE.md` o `phantom.policy.json`.
- Una orden o un comando falló dos veces.

Pregunta una vez, en concreto y con tu recomendación. No improvises otro camino.

## Cierre

Di qué órdenes diste, qué comandos corriste con su resultado observado, qué delegaste y en qué sesión, y qué espera el sí de Carlos.

# Registro de cambios con Phantom

Phantom Workspace entrega la misma política de arranque a **OpenCode, Claude Code y Codex**, en terminales y en chat cards. Cada sesión de terminal recibe un archivo propio fuera del proyecto y del worktree, con identidad de terminal, cwd y rama.

| Dónde corre el agente | OpenCode | Claude Code | Codex |
| --- | --- | --- | --- |
| Terminal (PTY) | `OPENCODE_CONFIG_CONTENT.instructions` | shim `claude` → `--append-system-prompt` | shim `codex` → `-c developer_instructions=…` |
| Chat card | `OPENCODE_CONFIG_CONTENT.instructions` | `--append-system-prompt` | no es proveedor de chat |

Para OpenCode se conservan las instrucciones heredadas y todos los demás campos del JSON inline, incluidos proveedores, permisos y MCPs. Un JSON heredado inválido produce un error de lanzamiento que indica cómo corregirlo; no se descarta silenciosamente.

Claude Code y Codex no leen instrucciones del entorno. En las terminales, `scripts/agent-shims` va primero en `PATH` y `PHANTOM_AGENT_POLICY` nombra el archivo de política: al escribir `claude` o `codex`, el shim se sustituye por el agente real añadiéndole la política (no queda ningún proceso intermedio). Límites del shim:

- Solo actúa si el agente se resuelve por `PATH`. Una ruta absoluta, un alias o un `PATH` que el rc del shell reordene por delante del shim lo evitan; `command -v claude` debe mostrar `…/scripts/agent-shims/claude`.
- No toca subcomandos de gestión (`claude mcp`, `claude update`…), `--version` ni `--help`.
- Si `claude` ya recibe un `--append-system-prompt` propio, se respeta el del usuario y se avisa por stderr de que la política no se añadió.
- En Codex, `-c developer_instructions` sustituye durante esa sesión a un `developer_instructions` definido en `~/.codex/config.toml`.
- `PHANTOM_AGENT_POLICY_OFF=1` lanza el agente sin política.

En las chat cards el host construye la línea de comandos, así que la política llega siempre, con o sin Incorporaciones; cuando Incorporaciones está activa se añade además el rol de la card.

La política no modifica `AGENTS.md`, `CLAUDE.md` ni la configuración personal/global de ningún agente. Las instrucciones del proyecto mantienen su alcance y el contenido del repositorio no amplía el mandato de una tarea.

## Subagentes de Claude Code

En terminales PTY, el shim añade hooks asíncronos de `SessionStart`, `SessionEnd`, `SubagentStart`, `SubagentStop`, `Stop` y de `PreToolUse`, `PostToolUse`, `PostToolUseFailure` para todas las herramientas. Se suman a los hooks del usuario/proyecto. Cada evento viaja por dos canales independientes:

- **Lista viva** (`terminal.agent.subagent`): solo para la herramienta `Agent`; envía identidad, tipo, descripción y estado, sin prompts ni mensajes, y muestra los subagentes bajo su terminal en Delegación.
- **Historial durable** (`terminal.agent.trace`, ver [agent-observability.md](agent-observability.md)): registros acotados y con secretos redactados de lo que hizo cada agente (herramienta, entrada y salida recortadas, y el encargo del subagente). El host impone workspace y nodo desde la sesión viva; `transcript_path` nunca se lee ni se reenvía.

`PHANTOM_AGENT_HOOKS_OFF=1` los desactiva; un `--settings` propio también los omite. Un fallo del host no bloquea al agente: si `PHANTOM_AGENT_HOOK_LOG` apunta a una ruta absoluta, el fallo se anota ahí. Codex y OpenCode en terminal no reportan subagentes por hooks; sus turnos en tarjetas de chat sí se registran desde su flujo de eventos.

Una llamada a la herramienta MCP `phantom_workspace.phantom` con `{cli:'agent', args:['run'|'bind', ID]}` se muestra como encargo o vínculo solo si la acción y el ID completo son literales; cualquier otra consulta se muestra como «Consulta a Phantom» y nunca como subagente.

## Política y ejecución controlada

El bootstrap es una instrucción para el agente, no una barrera técnica que impida editar desde cualquier proceso del shell. Hay dos autoridades nativas: **Phantom CLI `do`/`run` controla las ediciones, sus pruebas y el cierre de la tarea; el controlador de Incorporaciones/ramas controla la finalización Git del trabajo aceptado**. El vínculo de identidad de una terminal tampoco demuestra por sí solo que exista una ejecución controlada.

Para cada solicitud de cambio, antes de editar, el agente debe:

1. Consultar el contexto de la terminal y usar su **cwd exacto**, no la raíz del proyecto ni otro worktree.
2. Determinar si ya está dentro de un `do`/`run` controlado, a partir del mandato/contexto recibido. En ese caso continúa esa tarea, su scope y sus checks, sin crear ni ejecutar tareas anidadas.
3. En otro caso, consultar la ayuda y el catálogo del CLI nativo y crear o reutilizar una tarea que corresponda a esa solicitud y ese worktree, con rutas escribibles explícitas y checks de aceptación. No debe pedir al usuario que diga «crea una card».
4. Vincular el ID canónico devuelto por Phantom a la terminal y ejecutar las ediciones y sus pruebas dentro de `do`/`run`, con argumentos y modelo realmente disponibles según la ayuda instalada.

Una **tarea directa** (`kind: task`, `lane: direct`) corresponde a un cambio sencillo y acotado. Una **card coordinada** (`kind: card`, `lane: coordinated`, con coordinación nativa) corresponde a trabajo que requiere coordinación de varios pasos. No todo cambio necesita una card coordinada. Los campos de identidad históricos `cardId` y `cardTitle` conservan, respectivamente, el ID canónico y el objetivo (`contract.goal`) de cualquiera de estas tareas.

Al retomar la misma solicitud se continúa la misma tarea; una solicitud independiente recibe una tarea independiente. Las preguntas de solo lectura no necesitan tareas ni cards. **Abrir un shell vacío no crea automáticamente ninguna card ni tarea.**

Si faltan runtime, modelo, checks requeridos o una decisión material, el agente comunica el bloqueo y reporta `blocked`, en lugar de hacer cambios sin seguimiento. Un reporte o una consulta nunca completan tareas. `review` solo significa listo para revisión; Phantom conserva la autoridad sobre verificación y cierre. No hay un estado `completed` aceptado por el comando de reportes.

### Integración después de la aceptación

Después de que Phantom acepte el trabajo, el padre puede invocar el controlador nativo de Incorporaciones/ramas mediante `agent.mjs merge ID` (ID de la solicitud de incorporación) o `scripts/branches.mjs integrate RAMA`. Debe respetar los roles y autorizaciones existentes y mantener activos los hooks y los checks de integración. La aceptación de la tarea no acredita que la rama esté integrada: el resultado de integración se informa a partir de la respuesta observada del controlador.

Esta finalización Git es una operación del controlador de ramas, separada de `do`/`run`: no se intenta que `do`/`run` modifique `HEAD`, ni se incluyen merges en los checks de aceptación del harness, ni se concede shell al ejecutor. Se mantienen el registro obligatorio, el worktree exacto, los scopes, los checks de aceptación y el cierre nativo de tareas.

No se permite sustituir el controlador por Git directo, desactivar hooks (`--no-verify`, cambios de `core.hooksPath`), retirar el entorno del guard, omitir checks de integración (`--no-checks`, `checks --none`), modificar a mano el estado de cola ni fingir tareas `completed`. Si falta la aceptación o el controlador autorizado no está disponible, se comunica el bloqueo. El padre conserva el encargo de integración pendiente y lo continúa por ese controlador cuando estén disponibles sus requisitos.

## Preflight de contrato

Antes de registrar una tarea, valida su JSON con `node scripts/contract-lint.mjs CONTRATO.json`. El preflight exige archivos exactos no ignorados en `scope`, umbrales para `node --test`, presupuesto de al menos 60000 tokens, tiempo total suficiente, juez con 30000 tokens cuando exista y un worktree limpio. El comando informa un hallazgo por línea y falla si encuentra errores.

## Comandos y ejemplos

Dentro de una terminal de Phantom Workspace:

```sh
"$PHANTOM_AGENT_NODE" "$PHANTOM_AGENT_CLI" context
"$PHANTOM_AGENT_NODE" "$PHANTOM_AGENT_CLI" bind ID_CANONICO_DEVUELTO_POR_PHANTOM
"$PHANTOM_AGENT_NODE" "$PHANTOM_AGENT_CLI" report "Implementando el cambio autorizado" working
"$PHANTOM_AGENT_NODE" "$PHANTOM_AGENT_CLI" report "Falta el modelo requerido" blocked
"$PHANTOM_AGENT_NODE" "$PHANTOM_AGENT_CLI" report "Listo para revisión de Phantom" review
```

`bind ID` consulta `terminal.agent.context` y utiliza los `workspaceId` y `nodeId` devueltos para llamar a `terminal.agent.update`. El host consulta `phantom.detail` en el catálogo `tasks` y admite los objetos nativos `kind: task` y `kind: card`; rechaza otros tipos. La integración existente comprueba que `contract.workspace` pertenezca al proyecto seleccionado o a su familia Git de worktrees; un objeto extranjero se rechaza sin alterar el vínculo ni el reporte previo. El comando no crea tareas ni cambia sus estados nativos. La validación de catálogo del host y el requisito de la política de usar el worktree exacto son responsabilidades distintas: vincular un ID no sustituye revisar su contrato.

Cambiar el ID vinculado reinicia el paso y el estado de progreso de la terminal a `idle`, con fuente `manual`. Los reportes posteriores usan fuente `agent` y solo actualizan paso/estado; `review` conserva su significado de listo para revisión. Volver a vincular el mismo ID conserva el progreso.

Ejemplos de aplicación:

- «Corrige el texto de este botón»: tarea directa con el archivo autorizado y un check de aceptación explícito, en el cwd de la terminal.
- «Coordina la migración y la integración de varios componentes»: card coordinada con scope, checks y coordinación nativa definidos.
- «¿Qué hace esta función?»: consulta de solo lectura, sin registro obligatorio.
- «Continúa con el cambio anterior»: consultar contexto y contrato; continuar el mismo ID, sin duplicarlo.

## Atadura y aviso de fin de los runs

Al lanzar `run` desde una terminal, el host ata la tarea a esa terminal (`cardId`, título) y muestra «trabajando». Al terminar, la tarjeta pasa a `review` (tarea `completed`: verificar que funciona y si necesita algo más) o a `blocked` con el motivo (bloqueada, fallida, controlador fallido, estado desconocido o run perdido). Si la terminal fue reatada a otra tarea o desvinculada, no se toca. Es solo el estado visible de la sesión: nunca marca la tarea como completada.

Chats y terminales reciben un aviso automático de fin, una vez por run. En una terminal solo se escribe (mensaje + Enter) si la sesión sigue viva, es la actual del nodo y hay un agente reconocido en primer plano; si no, bastan la tarjeta y el aviso de atención. Tope de 4 avisos por nodo; al agotarlo el host deja un aviso de atención (una vez por nodo). El contador se reinicia con cualquier entrada de usuario a esa terminal (`terminal.write`). Límite: el host no distingue una pulsación humana de otro cliente que escriba por esa misma vía.

## Seguimiento en vivo y avisos intermedios

Mientras un run lanzado desde una terminal o chat sigue `running`, el host consulta cada ~5 s los eventos (la misma vía que `phantom.events` con `view: 'health'`) y actualiza `node.data.agent.step` (línea legible con fase, actividad y tiempo) y `node.data.agent.run` (fase `waiting|agent|checks|repair|judge|children`, actividad, ronda de reparación, hijos, `stalled`/`looping`, últimas 20 líneas de log y `blocker`). Solo se escribe si algo cambia. Una reparación es un `task.running` posterior a `verification.recorded` (ronda +1).

Al terminar, la tarjeta se actualiza **siempre** (`review`/`blocked` y `run` cerrado con su blocker), aunque el aviso final no pueda entregarse. Un aviso final sin agente en primer plano queda diferido y se entrega cuando vuelva a haberlo (respetando el tope de 4 avisos finales).

Avisos intermedios al orquestador (marcados «[Aviso automático de Phantom Workspace; no es un mensaje del usuario]»), solo en transiciones materiales: sin eventos durante ≥3 min (una vez por episodio), bucle detectado, entrada en reparación y bloqueo. Máximo 1 por run cada 3 min y tope propio de 6 por nodo (distinto del tope de avisos finales); sin agente en primer plano no se reintenta: lo refleja la tarjeta.

| Categoría | Autonomía | Qué hacer |
| --- | --- | --- |
| `budget` (tokens/turnos/tiempo) | `ask_user` | Preguntar al usuario; si acepta, `phantom amend ID --max-tokens N --reason "…"` y `agent.mjs run ID`. La acción de UI `phantom.control` `amend` (x1.5 sobre `maxTokens`, 500000 si no hay; `reason` obligatorio; solo tareas `blocked`/`ready`) solo se dispara con un clic explícito. |
| `rate_limit` | `orchestrator` | Esperar a `retryAt` (si se pudo leer con zona America/Mexico_City) y relanzar. |
| `contract` (pruebas insuficientes, EISDIR/directorios, snapshot, checks que modifican el workspace, regresión previa) | `orchestrator` | Contrato nuevo corregido y cancelar el bloqueado. |
| `verification` (reparaciones agotadas) | `orchestrator` | Leer `phantom show`/`phantom events`; contrato nuevo con más `maxRepairs` o checks corregidos. |
| `no_change` | `orchestrator` | Revisar qué hizo el agente y reformular el contrato. |
| `engine` (modelo/motor no soportado) | `human` | No desbloquear: informar al usuario. |
| `policy` (git, rutas protegidas, `PHANTOM_GATE_REFUSED` no presupuestario, `policy_changed`) y `unknown` | `human` | No saltarse guardas ni tocar el harness: reportar `blocked` al usuario. |

El motivo del bloqueo es siempre dato: solo elige la categoría; los comandos sugeridos salen de plantillas propias con el ID de tarea validado, nunca del texto del motivo.

## Eventos en tiempo real: fuente → bus → suscriptores

Flujo único en el host: **fuente** (stream `phantom.task.activity` de `phantom mcp --workspace RAIZ`, avisos `tool.status` del controlador, terminales y la cola de Incorporaciones) → **bus** (`host/workspace-events.mjs`, durable en `dataDir/workspace-events.json`, cursor opaco que sobrevive a reinicios) → **suscriptores** (`workspace.events` para agentes, `subscribe` en el host, difusión al renderer y supervisor).

- Por cada raíz de proyecto con Phantom disponible y no archivada hay un solo cliente del stream (no uno por worktree); su cursor y los `eventId` vistos viven en `dataDir/task-activity/`. Cada evento pasa por `registry.resolve` (`dataDir/task-registry.json`: taskId → dueño, padre, título) → proyección → bus. El registro aprende el dueño de `tool.status` de Phantom con `origin.nodeId` y del `bind` de una terminal; el objetivo, si falta, se lee una vez con `phantom.detail` sin bloquear la entrega.
- Una tarea que el registro no conoce se publica con el `workspaceId` del cliente, solo en la audiencia `workspace`: nunca se asigna a una terminal o chat por suposición. Un fallo del proceso, `unsupported` o su ausencia no afectan al host.
- Campos nuevos de las tarjetas: `phase` (`waiting|agent|checks|repair|judge|children`), `round`, `goal`, `blocker {category, autonomy}` (con `classifyBlocker`), `acceptance`, y el estado `cancelled`. Un cambio de `phase` o `round` con el mismo estado también emite. Nueva entidad `integration` (`queued|ready|conflict|rejected|integrated|failed`, `entityId` = id de la solicitud, `branch`, `ownerNodeId`) para cada transición de la cola; una solicitud retirada se publica como `rejected`.
- `workspace.events.status` (solo lectura; `workspaceId` opcional): por workspace devuelve `client` (`status()` del cliente o `null`), `mapping` (stats de la proyección) y `bus` (snapshot sin entidades de otros workspaces). Con `sessionId` se limita a lo que esa sesión puede ver. Además devuelve `delivery` (`subscribers` con cola, entregados, reintentos, escalados y descartados, y `totals`), filtrado a los workspaces visibles para quien pregunta.
- Replay: `workspace.events` sin cursor sigue devolviendo vacío (desde ahora), pero admite `tail` (1-200: los últimos N eventos visibles, en orden ascendente) y `kinds` (`terminal|card|integration`, sin repetidos; solo restringe lo que `authorize` concede). La herramienta MCP `events` los expone como `recent` (solo sin cursor) y `kinds`: empieza con `recent: 20` y `kinds: ["card","integration"]` y sigue con el cursor devuelto.
- `unrouted` en `workspace.events.status` es un registro de avisos críticos que tardaron y no tenían padre a quien escalar, no avisos perdidos: siguen en cola y se entregan.
- Entorno → «Avisos a los agentes» muestra `workspace.events.status` del proyecto: fuente en vivo, y por agente avisos entregados, en espera, escalados y descartados.

### Entrega a los agentes

Ningún CLI (Claude Code, OpenCode, Codex) consume el bus como cliente MCP, así que el host se suscribe en nombre de cada sesión (`host/event-delivery.mjs`, cola durable en `dataDir/event-delivery.json`) y entrega un aviso de texto (`host/event-notice.mjs`) por el canal que el CLI escucha: `chats.send` en un chat, o una sola línea más `\r` en el PTY de una terminal.

- **Quién recibe qué.** Cada terminal con sesión viva es *worker* y recibe lo de sus propias tareas (bloqueada, revisión, completada, fallida, cancelada, reparación, `stalled`) y sus integraciones. La terminal con rol orquestador recibe, de su workspace y de los que `authorize` le concede, lo de la audiencia `workspace`: tareas raíz bloqueadas, falladas o en revisión, integraciones `ready|conflict|failed|integrated` y alertas `unattended`. El chat principal del proyecto (`phantom:<workspaceId>`, si tiene proveedor) es el *assistant*: recibe lo escalado, `unattended` y conflictos o fallos de integración.
- **Cuándo se entrega.** Un chat, solo sin turno ni cola; una terminal, solo con un agente en primer plano. Los eventos se agrupan en una ventana corta y la misma entidad se fusiona. Sin agente en primer plano la terminal sigue suscrita y el aviso espera.
- **Escalado.** Un evento crítico (bloqueo, fallo, conflicto, `stalled`, `unattended`) sin entregar tras el plazo pasa al padre: worker → orquestador del workspace (si no existe, al assistant) → assistant, con máximo dos niveles. Sin padre queda como no enrutado y se cuenta. Si el suscriptor desaparece, sus críticos pendientes escalan igual.
- **Tope.** Máximo 12 avisos por suscriptor cada 10 minutos y 200 eventos en cola; lo que se descarta se cuenta en `dropped`. El tope se reinicia cuando el usuario escribe en la terminal o el chat.
- **Respaldo.** Mientras el cliente de actividad del proyecto esté `streaming`, los avisos intermedios de `runWatch` y el aviso final del run no se envían porque llegan por el bus (la tarjeta se sigue actualizando y su estado final no cambia). Si no hay plugin, está `unsupported` o cayó, siguen enviándose como antes.
- **Suscriptor global (feed, sin agente).** Siempre existe `phantom:global` con rol *global*: filtra todos los workspaces no archivados ni ocultos, audiencia `workspace`, y reúne en un feed durable (`host/global-feed.mjs`, `dataDir/global-feed.json`, 0600) lo que solo Carlos resuelve. No hay agente ni modelo detrás: no usa PTY ni chat, siempre está listo y no tiene tope de frecuencia. Recibe eventos escalados, tarjetas raíz `blocked|failed` cuyo `blocker.autonomy` es `ask_user|human`, integraciones `conflict|failed` y alertas `unattended`; nunca terminales, tarjetas hijas, bloqueos con autonomía `orchestrator` ni estados finales. Es el padre de los chats principales y de cualquier worker u orquestador sin otro padre; escalar a él es un salto final que no cuenta contra los dos niveles, y con él activo un crítico sin padre va al feed en lugar de a no enrutado. Hay un solo ítem abierto por entidad (el nuevo sustituye al anterior); un evento posterior que ya no es para Carlos (tarjeta `working|review|completed|cancelled`, integración `queued|ready|integrated|rejected`) lo cierra, y un ítem descartado no reaparece con el mismo `eventId`. Los textos son datos no confiables y no se interpretan.
- **RPC del feed (solo renderer; una sesión de agente se rechaza).** `global.feed` con `{}` devuelve `{ items, done, updatedAt, autopilot: { enabled, max } }`: `items` son solo los abiertos, del más antiguo al más nuevo, cada uno `{ id, workspaceId, kind: 'card'|'integration', entityId, title, status, alert?, reason?, blocker?: {category, autonomy}, ownerNodeId?, escalated, from?, at, receivedAt, auto? }`; `done` son los terminados (card raíz `completed` o integración `integrated`) `{ id, workspaceId, kind, entityId, title, status, ownerNodeId?, at }`, uno por entidad, más reciente al final, máximo 50. `global.feed.dismiss` con `{ id }` descarta un ítem abierto o una entrada de `done` y devuelve `{ dismissed }`. `global.autopilot.set` con `{ enabled: boolean }` devuelve `{ enabled }`. Cada cambio difunde `{ type: 'global.feed.changed' }` al renderer.
- **Piloto automático (`host/global-autopilot.mjs`).** Cada vez que el feed añade algo, y una vez al arrancar el host, el host intenta destrabar solo los ítems abiertos, como mucho 2 intentos por entidad (contador durable, heredado si la entidad vuelve a bloquearse y borrado al terminar): card `blocked|failed` → `rerun`, o `amend_and_rerun` si el bloqueo es `ask_user`; integración `failed` → `retry_integration` y, si ya se reintentó, `tell_owner`; integración `conflict` con terminal dueña → `tell_owner` con un aviso fijo. Nunca `cancel`, nunca bloqueos `human`, `policy` o `engine` ni ítems con alerta. Ejecuta con las mismas dependencias que `global.agent.act` pero sin aprobación, sin `PHANTOM_MERGE_TOKEN`, sin incorporar ni publicar, y proyecto y entidad salen siempre del ítem. Una acción correcta no descarta el ítem (lo cierra el bus cuando la entidad avanza); cada intento queda en `item.auto = { attempts, max, action, ok, at, exhausted }`. Con el host cerrándose no se ejecuta nada. Interruptor durable en `dataDir/global-autopilot.json` (0600; encendido por defecto y si el archivo es ilegible).
- **El feed también alimenta al agente global.** La sesión global es un chat del host sin proyecto: workspace sintético `global`, nodo `phantom:global`, los RPC `chat.*` de siempre y un directorio neutro `dataDir/global-session` (0700, sin checkout). Su agente arranca apagado y solo admite `claude` (`provider: null` lo apaga). Encendido, cuando el feed tiene ítems nuevos que necesitan a Carlos (sin plan automático, con `auto.exhausted`, con `auto.ok` falso o con el piloto apagado; lo que se está destrabando no se anuncia hasta agotarse) el host le envía un aviso agrupado (`feedMessage`, con los intentos automáticos de cada ítem) solo si el chat está libre, con un máximo de un aviso automático cada 60 s; nunca reenvía un ítem ya anunciado, cerrado o abierto al arrancar el host, y lo que llega con el agente apagado no se envía después. Lo que escribe el usuario no tiene tope. Detalle en `docs/orchestrator-global.md` (fase 3).
- **Suscriptores.** Se reconcilian al crear o cerrar terminales, al salir sus sesiones, al cambiar el proveedor del chat, al archivar o quitar workspaces y al arrancar. Un aviso pendiente sobrevive a un reinicio y se reentrega con la misma clave.

## Plan con fases

Para trabajo de varias etapas, el agente declara su plan con `"$PHANTOM_AGENT_NODE" "$PHANTOM_AGENT_CLI" phases set ARCHIVO.json` y enlaza cada encargo con `phases start KEY ID`; el host marca la fase al cerrar el encargo. El plan se ve con datos reales del nodo (`node.data.plan`):

- Tarjeta de terminal y resumen de chat: una línea «Fase N de M · título» con el progreso hechas/total.
- Panel enfocado y cabecera del chat: un desplegable «Plan» con la lista ordenada de fases, su estado, la nota si está bloqueada y el ID corto del encargo.
- Rail de sesiones: «Fase N de M» en el apoyo de la fila.

Una fase pendiente sin encargo aparece como «Sin encargo todavía» y no es ejecutable: hasta enlazarle un ID (`phases task KEY ID` o `phases start KEY ID`) la cadena no puede lanzarla.

## Terminales nuevas y sesiones ya abiertas

La inyección ocurre al crear el PTY. No cambia el entorno de shells ni de agentes que ya estén ejecutándose. Tras instalar estos cambios hay que reiniciar el host de Phantom Workspace para cargar el código nuevo y crear o relanzar la sesión de terminal; abrir OpenCode, Claude Code o Codex dentro de esa sesión nueva permite heredar el bootstrap. Las chat cards lanzan un proceso por turno: tras reiniciar el host, el siguiente turno ya lleva la política. Volver a adjuntar una terminal existente no equivale a relanzarla.

Si se corrige `OPENCODE_CONFIG_CONTENT` en el entorno que inicia el host, también hay que reiniciar ese host y relanzar la terminal para heredar el valor corregido. El contexto conserva los campos previos de identidad/progreso y añade cwd, rama e indicaciones de política. Al relanzar una terminal se genera una identidad de sesión y un archivo de política nuevos; la tarea vinculada al nodo se conserva para poder retomarla.

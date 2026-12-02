# Propuesta v2: tres niveles de conversación

> **Estado: documento de diseño, aprobado por Carlos el 2026-11-27. Implementado solo en parte: ver la fase 3 en «Fases».**
> Nada de lo descrito aquí existe en el código salvo donde se indica «hoy».

## Objetivo

Quitar al orquestador como intermediario que repara bloqueos. Las terminales son autónomas: se desbloquean solas; lo que no pueden, el host intenta destrabarlo solo con acciones acotadas (como mucho 2 intentos), y solo cuando eso tampoco basta el input de Carlos las desbloquea. El nivel superior no trabaja: avisa, pregunta y enruta la respuesta.

## Tres niveles

| Nivel | Qué es | Qué hace | Qué no hace |
|---|---|---|---|
| Phantom (padre) | Una conversación global | Avisa, pregunta a Carlos y enruta la respuesta a la terminal | No trabaja ni arregla bloqueos |
| Repo | Una conversación por repo | Se habla del repo y se abren terminales con scope | No revisa bloqueos de otros repos |
| Terminal | Trabajador autónomo | Hace el encargo y se desbloquea solo | No pregunta lo que puede resolver solo |

Sustituye a los dos orquestadores actuales: `src/components/OrchestratorHub.jsx` y `src/components/PhantomOrchestrator.jsx` pasan a ser la vista de padre y la vista de repo.

## Quién resuelve cada bloqueo

Categorías de `classifyBlocker` en `integrations/run-blockers.mjs`.

| Bloqueo | Hoy | v2 |
|---|---|---|
| `rate_limit` | `auto` si hay `retryAt`; si no, `orchestrator` | Reintento automático sin avisar |
| `contract`, `verification`, `no_change`, turnos (y herramientas/tiempo) | autonomy `orchestrator` | La terminal dueña del encargo se repara, máximo 2 intentos; al agotarlos escala a pregunta para Carlos |
| `judge` | `orchestrator`, con contrato nuevo | Ronda de reparación en la misma terminal y luego pregunta |
| Presupuesto de tokens | `ask_user` | Automático: el host amplía y relanza, con tope de 2 intentos; al agotarlos pregunta a Carlos (decisión de Carlos del 2026-12-01) |
| `policy` y `engine` | `human` | Solo Carlos, sin atajo |

El nivel de autonomía `orchestrator` se renombra a `self`. El contador de intentos es por encargo, no por terminal ni por sesión.

## El juez

Hoy cualquier veredicto distinto de `met` bloquea la tarea sin reparación, y la tarea bloqueada es inmutable: hay que cancelar y crear un contrato nuevo.

En v2:

- El rechazo es una ronda de reparación en la misma terminal.
- Tras 2 rondas llega una sola pregunta al padre con tres opciones: **Corregir**, **Aceptar así**, **Descartar**.
- **Aceptar así** es el veredicto de Carlos por encima del juez. Queda auditado (quién, cuándo, veredicto original) y nunca puede darlo un agente.
- La respuesta vuelve a la terminal.

## Qué llega al padre

- Solo preguntas para Carlos, bloqueos que solo él resuelve y un resumen de lo terminado.
- Lo demás se queda en la conversación del repo, agrupado por terminal.
- Los eventos del harness no entran como mensajes de chat: van a un feed. Al agente solo le llegan transiciones agrupadas (bloqueado, en revisión, falló, terminó).
- La bandeja mezclada actual (`src/hooks/orchestrator-inbox.mjs`) se sustituye por una lista corta de preguntas con botones y una fila por repo con contadores.

## Seguridad que no cambia

- El padre corre en un directorio neutro del host, sin checkout de ningún proyecto.
- Sin `PHANTOM_MERGE_TOKEN` ni credencial de incorporación o publicación; su entorno se construye desde una lista permitida, no heredando el del host.
- Lee el estado por RPC de solo lectura (`state.get`, `merge.status`, `phantom.list`).
- Nunca push: `branch.publish` sigue siendo decisión del usuario.
- El merge guard y quién incorpora no cambian; no se da token de merge a nadie nuevo.

## Fases

1. Este documento.
2. Enrutado de bloqueos a la terminal dueña con tope de 2 intentos (`integrations/run-blockers.mjs`, `host/run-wake.mjs`, `host/event-notice.mjs`, `host/run-binding.mjs`).
3. Conversación padre y conversación por repo en el host (`host/orchestrator-route.mjs`).
   - Hecho (2026-12-01): destino único y feed. El suscriptor `phantom:global` (`host/event-delivery.mjs`) es el padre de los chats de cada repo y reúne en un feed durable (`host/global-feed.mjs`, RPC `global.feed` y `global.feed.dismiss`) lo que solo Carlos resuelve de todos los proyectos; un crítico sin padre ya no queda sin enrutar. Es un feed: no hay agente ni modelo. Detalle en `docs/phantom-workflow.md` («Entrega a los agentes»).
   - Hecho (2026-12-01): conversación padre en el host (`host/global-agent.mjs`, `host/global-actions.mjs`, `scripts/global-agent-mcp.mjs`). Es un chat sin proyecto: workspace sintético `global` (nunca en el store ni en `state.get`), nodo `phantom:global`, los RPC `chat.*` existentes y cwd en `dataDir/global-session` (0700, sin checkout). Solo Claude Code, con `--tools ''`, `--strict-mcp-config` y dos servidores MCP: la compuerta de permisos y `phantom_global` (`feed`, `detail`, `act`). Entorno desde una lista permitida, sin `PHANTOM_MERGE_TOKEN`, sin rol de orquestador ni `PHANTOM_WORKSPACE_ID`. Modo de permisos siempre «preguntar». Recibe lo nuevo del feed agrupado, con el chat libre y como mucho un aviso automático por minuto.
   - Catálogo cerrado de acciones: `amend_and_rerun`, `rerun` y `cancel` (cards), `retry_integration` (integraciones) y `tell_owner` (mensaje de Carlos a la terminal dueña). El ítem debe estar abierto en el feed; proyecto y entidad salen del ítem, nunca de la entrada. Si la acción sale bien, el ítem sale del feed.
   - Regla de aprobación: `act` siempre pide permiso con la marca de peligro (no hay «permitir siempre»), en cualquier modo. El host solo ejecuta con una aprobación de un clic para esa entrada exacta, de un solo uso y válida solo durante ese turno; sin aprobación, si Carlos la rechaza o si termina el turno, no se ejecuta nada. Una entrada que no valida contra el feed se deniega sin preguntar. Los RPC `global.agent.feed|detail|act` solo aceptan el token de un turno global vivo.
   - Hecho (2026-12-01): piloto automático y terminados (`host/global-autopilot.mjs`, cableado en `host/server.mjs`). Cada vez que entra algo al feed, y una vez al arrancar el host, el host intenta destrabar solo cada ítem abierto, como mucho 2 veces por entidad: `rerun` o `amend_and_rerun` (bloqueo `ask_user`) en cards, `retry_integration` en integraciones fallidas y `tell_owner` con un aviso fijo a la terminal dueña (conflictos, o un fallo que ya se reintentó). Nunca cancela, nunca toca bloqueos `human`, `policy` ni `engine` ni ítems con alerta, no recibe `PHANTOM_MERGE_TOKEN`, no incorpora ni publica; proyecto y entidad salen siempre del ítem. Usa las mismas dependencias que `act`, sin aprobación. Una acción correcta no descarta el ítem: lo cierra el bus cuando la entidad avanza; el contador es durable y se hereda si la entidad vuelve a bloquearse. Cada ítem lleva `auto = { attempts, max, action, ok, at, exhausted }`. Al agente global solo se le anuncia lo que necesita a Carlos: sin plan automático, agotado, con el último intento fallido o con el piloto apagado. Interruptor durable en `dataDir/global-autopilot.json` (0600, encendido por defecto y si el archivo es ilegible) con el RPC `global.autopilot.set { enabled }`, solo del renderer. `global.feed` devuelve además `done` (cards `completed` raíz e integraciones `integrated`, máximo 50) y `autopilot: { enabled, max: 2 }`; `global.feed.dismiss` también descarta entradas de `done`.
   - Falta: aviso push al teléfono, «Aceptar así» del juez (fase 5) y la interfaz propia del padre (fase 4).
4. Interfaz: vista padre y vista de repo (`src/components/OrchestratorHub.jsx`, `src/components/PhantomOrchestrator.jsx`, `src/hooks/orchestrator-inbox.mjs`).
5. Juez con reparación y veredicto humano.

## Pendiente fuera de este repo

La fase 5 vive en el paquete `phantom-harness` (proyecto `harness_engineer`), donde hoy el rechazo del juez bloquea sin reparación. Requiere un encargo en ese proyecto.

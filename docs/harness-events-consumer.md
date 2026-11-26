# Consumidor de MCP Events del harness (`phantom.task.activity`)

Workspace actúa como **cliente** de un servidor MCP stdio del harness. No es el servidor MCP de Workspace
(`scripts/phantom-mcp.mjs`, `shared/workspace-events.mjs`), que sigue intacto y compatible.

## Piezas

| Pieza | Archivo | Papel |
| --- | --- | --- |
| Transporte | `integrations/harness-events.mjs` | discover/initialize, `events/list`, poll/stream, cursor, dedupe por `eventId`, backoff |
| Outbox/avisos | `host/harness-event-notices.mjs` | ingest atómico (evento + cursor + aviso), entrega al menos una vez con clave idempotente |
| Cableado | `host/server.mjs` (`createHost`) | suscripción por proyecto, mappings, ciclo de vida, exclusión del legacy |
| Resolución CLI/config | `integrations/phantom.mjs` → `phantomEventsConnection` (método `phantom.eventsConnection`) | misma lógica que el resto de llamadas Phantom (`phantomPath`/`PHANTOM_CLI`, `phantomData`) |

## Ciclo de vida

- Solo proyectos con el plugin Phantom **habilitado** tienen suscripción (una por proyecto, aislada por origen/filtro).
- Al iniciar el host (`createHost`) y ante cada cambio de estado (`markChanged`, con debounce) se reconcilia: se
  inicia la suscripción de proyectos nuevos, se detiene la de proyectos deshabilitados/eliminados y se reinicia la
  de los que cambiaron su conexión (CLI, `phantomData`, cwd). Un cambio de mapping (vincular/desvincular card)
  no reinicia nada: los avisos se resuelven contra el estado vivo en cada flush.
- Shutdown (`host.close()`): se cancela la suscripción, se mata el servidor stdio, se vacía el outbox y se limpian timers.
- Estado persistente bajo `dataDir/harness-events/`: `<sha(workspaceId)>.json` (cursor + `eventId` vistos, 0600) y
  `notices.json` (cola, inflight, no mapeados). Reiniciar el host reanuda desde el cursor guardado; un cursor vacío
  (`null`) en el primer arranque significa "empezar ahora" (no reproduce histórico).
- `invalid_cursor` (y `invalid_params`, `not_found`, `forbidden`) son fatales y observables; **nunca** se reinicia el
  cursor en silencio. Un fallo así deja la suscripción en `failed` hasta que cambie la configuración o se reinicie el host.

## Mappings (solo explícitos)

- Terminal dueño: nodo terminal con `data.agent.cardId === taskId` (`terminal.agent.update`/bind).
- Chat central: runs lanzadas desde el chat (`tool.status` running con `origin.via === 'chat'`), registradas y persistidas (`run-targets.json`).
- Hijos dinámicos: se agrupan bajo el destino de `parentTaskId`; si no, el de su propia tarea.
- Tareas sin mapping se **retienen** (24 h, máx. 500) y se entregan cuando aparece el mapping. No se adivina destino.
- Solo se avisa a un destino libre (chat sin turno/cola; terminal con agente en primer plano); si no, el aviso espera.
- Cierre: `execution`/`acceptance` según el payload; `integration` es **siempre** `not_recorded`.
  `completed` o `git.committed` jamás se presentan como integrado. Los textos del evento van entre «», como datos.

## Exclusión del legacy (sin duplicados)

Mientras la suscripción de un proyecto esté **confirmada** (capability verificada y conectada) y no `failed`/`stopped`:
`runWake` no acepta eventos de ese proyecto y los avisos de `runWatch` no se entregan (`runWatch` sigue actualizando
la card). Sin capability, con fallo fatal o antes de la primera conexión, el legacy sigue activo (fallback explícito).
`createHost(...).harnessEvents.status()` informa `state`, `lastError.reason`, `confirmed` y `fallback`; además se emite
`{type:'harness.events.status', workspaceId, state, fallback, reason}` al renderer (sin UI nueva).

## Reproducción local (servidor sintético)

`node --test test/harness-events-host.test.mjs` levanta hosts reales (`createHost`) en directorios temporales del
sistema contra un servidor stdio sintético (`server/discover`, `events/list`, `events/poll`) y cubre: entrega a
terminal y chat, hijos, aislamiento por proyecto, reinicio/replay, outbox durable, no mapeados, exclusión legacy,
fallback sin capability, `invalid_cursor`, cambios de configuración, shutdown y resolución real de CLI/config.
Opciones inyectables de `createHost`: `harnessEventsOptions` (`resolveConnection`, `events`, `notices`, `enabled`,
`flushMs`, `flushDelayMs`, `reconcileDelayMs`).

## Límites actuales (pendiente, sin afirmar e2e)

- **e2e real pendiente**: no se ha verificado contra el harness instalado. Si no anuncia
  `capabilities.extensions["io.modelcontextprotocol/events"]`, el estado es `failed/capability_missing` y rige el legacy.
- Supuesto no confirmado: el servidor stdio del harness se lanza como `<cli> mcp [--data <dir>]`; ajustar
  `phantomEventsConnection` si el subcomando difiere.
- El stream (`events/stream`) usa un nombre de método supuesto; con `-32601` se cae a `events/poll`. Las pruebas del host usan poll.
- El registro de runs lanzadas desde chat/terminal se persiste en `harness-events/run-targets.json` (0600, escritura
  atómica, máx. 500 tareas) y se valida al cargar; el destino debe seguir existiendo (`wakeNode`) o el aviso se retiene.
- Una conexión inválida de un proyecto (forma incorrecta, `phantom.eventsConnection` fallando) queda como
  `state: 'unavailable'` con `fallback: true` en `status()`; no detiene a los demás proyectos.
- Una suscripción en `failed` se reintenta cada `retryMs` (30 s por defecto) sin tocar el cursor guardado.
- Cambio de estado vivo/legacy: no se cancela lo ya aceptado por `runWake` antes de confirmar la suscripción, ni se
  retira del outbox lo pendiente al caer al legacy. En esas ventanas un mismo cierre puede avisarse por ambas vías
  (aviso de continuación legacy y aviso del outbox, con texto distinto). No hay deduplicación entre vías.
- Entrega al destino: al menos una vez; si el host cae tras escribir al agente y antes de persistir el ack, el lote
  (misma clave) se reenvía al reiniciar.
- Una suscripción `failed` no se reintenta sola; requiere cambio de configuración o reinicio del host.
- Entrega al menos una vez: un fallo tras el efecto externo y antes del ack puede repetir un aviso (misma clave idempotente).

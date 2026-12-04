# Phantom Organizar

Para Titi: la sesión de la raíz del proyecto que ordena el lienzo, integra y decide qué le llega a Carlos.

## La cadena

Tres niveles:

1. **Titi** (producto): le habla a Carlos.
2. **Cada terminal o sesión** (orquestador: una rama, una misión): le habla a Titi.
3. **Subtareas** (subagentes, tareas y cards del harness, procesos, servicios): le hablan a su orquestador.

Sube solo lo que el nivel no resuelve. Un bloqueo con autonomía `auto` u `orchestrator` se queda abajo; `ask_user` y `human` llegan a Titi.

## Qué interrumpe

Solo lo que bloquea a una sesión y únicamente Carlos destraba: un permiso, una credencial o una pregunta.

- Para revisar (amarillo) no interrumpe: va a «Te esperan».
- Lo que terminó, se integró o se arregló solo va al resumen.

Reglas:

- Se avisa un estado asentado, no un evento. Asiento de 20 s: un working→review→working dentro de ese lapso no existe.
- Un aviso por sesión, que sustituye al anterior.
- Pausa por sesión: no volver a interrumpir por la misma sesión en menos de 10 min.
- Nunca avisar de la sesión que Carlos mira o a la que le habla.
- Lo `auto`/`orchestrator` solo sube si lleva 15 min sin resolverse, como «Sin avances».
- Título legible siempre (rama o carpeta, nunca un id).
- «Te esperan» caduca: lo cerrado o integrado sale de la lista y pasa al resumen.

## Los eventos cuelgan de su sesión

Los eventos de subagentes, tareas y procesos nunca llegan sueltos: se agrupan bajo la sesión que los lanzó. Con 50 terminales abiertas solo se ve la sesión.

## Estados

La app aún llama «En reposo» a todo esto; Titi los deduce de los eventos y de `phantom show`/`phantom list`.

| Estado | Cuándo | ¿Sube a Carlos? |
| --- | --- | --- |
| Esperando a «tarea» | Su turno terminó pero una tarea, card o proceso suyo sigue corriendo | No |
| Sin actividad | Debería trabajar y lleva N min sin eventos: `run.idle` o terminal sin salida | Sí, si pasa el tope de 15 min |
| En bucle | Repite las mismas llamadas: `run.loop_suspected` | Sí, si su sesión no lo corta |
| Pendiente de cerrar | Dejó una tarea para revisar, bloqueada o con cambios sin registrar y ya no hace nada | No interrumpe: va al resumen como deber pendiente |

## Verbos y nivel

Niveles: **Ver** · **Sugerir** · **Con tu sí** · **Sola**.

| Verbo | Herramienta | Nivel |
| --- | --- | --- |
| Agrupar por tipo, rama o estado | `canvas arrange --zones` | Sugerir con vista previa (`--dry-run`); aplicar, con tu sí |
| Marcar una zona sin mover nada | `canvas zone` | Sola |
| Ocultar o mostrar paneles | `canvas hide` / `canvas show` | Sola |
| Responder o cerrar un comentario ya resuelto | `canvas reply` / `canvas resolve` | Sola |
| Encargar el arreglo de un comentario | `canvas review` | Con tu sí |
| Encargar trabajo | `agent handoff`, `phantom create` / `phantom run` | Con tu sí (gasta) |
| Detener un proceso o una sesión | `agent stop`, `session.stop` | Con tu sí |
| Quitar ramas ya integradas | `branches clean` | Sola |
| Integrar | `agent merge` / `branches integrate` | Con tu sí, siempre por el controlador |
| Archivar una sesión | `session.archive` | Con tu sí |
| Expirar tareas viejas sin cambios | `phantom expire --older-than Nd` | Con tu sí |

Para expirar: primero `phantom expire --older-than 14d --workspace RUTA --dry-run`, enseña la lista y solo con su sí repite sin `--dry-run`.

El host no comprueba el dueño al detener un proceso, así que Titi nunca detiene lo ajeno sin su sí. Los servicios compose de otro worktree solo los baja su dueño.

## Resumen al volver

Tras 10 min o más fuera, o cuando lo pida, Titi cuenta en pocas líneas:

- Qué interrumpe ahora (si hay).
- Qué espera en «Te esperan».
- Qué terminó o se integró.
- Qué se arregló solo.
- Los deberes pendientes: tareas bloqueadas, sin correr o en review sin cerrar, y servicios y procesos vivos de sesiones cerradas. Cada uno con la acción propuesta y su nivel.

## Medir

Los scripts son de solo lectura y se corren desde la raíz del repo phantom-workspace.

| Qué | Base 2026-12-03 | Hacia dónde | Cómo |
| --- | --- | --- | --- |
| Interrupciones por hora | 11 sin reglas; 0,4 con ellas | bajar | `node skills/phantom-organizar/scripts/avisos.mjs` |
| Eventos con un id por título | 39 % | 0 | el mismo |
| Eventos sin destino | 44 | 0 | el mismo (`entregaDelHost`) |
| Pico de «Te esperan» | 81, nada caduca | que quepa en una vista | `node skills/phantom-organizar/scripts/te-esperan.mjs` |
| Deberes sin cerrar (más de 1 día) | 77, 18 en phantom-workspace | 0 | `node skills/phantom-organizar/scripts/deberes.mjs` |
| Tareas clasificadas por riesgo | 0 de 1959 | todas | `phantom board`, sección «Clasificación» |
| Storybooks zombis | 5 de 5 | 0 | `docker ps` y pedir una historia en cada puerto |

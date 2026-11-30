# Permisos móviles: capabilities seleccionables

Catálogo en `src/phone-permissions.mjs` (`projectActions`, `nodeActions`), usado por el editor de `AndroidGatewaySettings.jsx`.

| Ámbito | Capability | Requiere |
|---|---|---|
| Proyecto (`nodeId: null`) | `terminal.create` y nueve áreas (`projectGroups`): tareas Phantom, pendientes y misiones, Git, archivos, entorno (incluye `env.down`), automatizar, contexto y tablero, orquestador (`orchestrator.send`, exige el reconocimiento de autoridad del agente), paneles y avisos | `workspace.read` |
| Nodo terminal | `terminal.write`, `terminal.stop`; gobierno: `terminal.setup.retry`, `terminal.resize`, `terminal.close` | `read` del nodo |
| Nodo chat | `chat.send`, `chat.stop`, `chat.question.answer`, `chat.permission.answer`; gobierno: `chat.queue.send`, `chat.queue.remove`, `chat.clear`, `chat.compact`, `chat.continue`, `chat.configure`, `chat.permission.mode` | `read` del nodo |
| Cualquier panel | `node.update`, `node.remove` | `read` del nodo |

El catálogo cubre todas las acciones del gateway Android y sólo esas: `phantom-mobile/test/desktop-interop.test.mjs` falla si aquí se ofrece una capability que el gateway no conoce (rechazaría la aprobación entera) o si el gateway gana una acción que aquí no se puede conceder. `terminal.agent.handoff` y `limits.read` se retiraron por ese motivo: el gateway nunca las aceptó como permiso (los límites ya se leen con `workspace.read`) y hacían fallar «Aplicar perfil».

«Acceso completo a la selección» (`fullGrants`) concede todo lo anterior en los proyectos elegidos; el perfil de terminales y chat no cambia de alcance.

## Reglas
- Desmarcar la lectura elimina todas las capabilities dependientes del mismo ámbito.
- `standardGrants` no cambia: chat principal `read/chat.send/chat.stop` y `workspace.read`.
- Los grants desconocidos ya presentes en un dispositivo se conservan al editar.
- El reconocimiento de autoridad del agente (chat principal/orquestador) y el SAS/QR no cambian; no se aprueban dispositivos automáticamente.
- El perfil conjunto se aplica explícitamente a los proyectos seleccionados, con los métodos actuales del catálogo. Conserva grants existentes, incluidos nodos de otros tipos; los proyectos y nodos eliminados no se envían. Seleccionar todos abarca solo los proyectos existentes.
- La confirmación exige estado fresco, dispositivo aprobado y grants equivalentes a los enviados. Si falta el dispositivo, el borrador queda disponible para comprobar de nuevo o descartar; la comprobación no reenvía permisos. La revocación explícita elimina el borrador. La confirmación corresponde al gateway, no demuestra recepción en Android.

## Limitaciones
- Marcar una casilla solo concede el permiso en el host. **No basta para ejecutar**: el gateway y la app Android externos deben admitir cada método (`terminal.create`, `terminal.write`, `terminal.stop`, `chat.send`, `chat.stop`, `chat.question.answer`, `chat.permission.answer`) antes de poder usarlo. La correspondencia con el gateway se comprueba en la prueba de contrato citada arriba; el uso en un teléfono físico sigue sin verificar aquí.
- Resuelto en el host: `status` informa `hasChat` (booleano) por nodo, para nodos `chat` y cualquier nodo del catálogo con `data.chat` (terminal o no, p. ej. `note`). `nodeActions` lo consume y conserva la compatibilidad con `data.chat` y `type chat`. No se expone configuración de chat ni otros datos del nodo. Esto no demuestra paridad con la app Android.
- Chat principal de la UI: usa `chatActions()` del mismo catálogo que los nodos chat (`chat.send`, `chat.stop`, `chat.question.answer`, `chat.permission.answer`). El estándar no cambia.

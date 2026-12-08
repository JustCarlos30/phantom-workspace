# Integrar cambios del harness

Aplica cuando una rama del monorepo de Phantom Workspace toca `packages/harness/`. Se suma a `branch.integrate` (integrar) y a `branch.resolve` (conflictos); no los sustituye.

## 1. Qué toca la rama

Desde la carpeta del proyecto (solo lectura):

```sh
git diff --name-only BASE...RAMA -- packages/harness AGENTS.md CLAUDE.md phantom.policy.json
```

Clasifica cada archivo en: protegido, `judgeRequired`, datos, resto.

## 2. Archivos protegidos

`AGENTS.md`, `CLAUDE.md` y `phantom.policy.json` (en cualquier carpeta) los cambia el operador. El harness rechaza `AGENTS.md` y `phantom.policy.json` en el alcance de una tarea (`src/workspace.mjs`, `src/live.mjs`). En la rama `feature/model-routing` se añade `phantom.models.json` a esa lista.

Si la rama los cambia, no integres: enseña el diff a Carlos y espera su sí explícito.

## 3. `judgeRequired`

La lista está en `phantom.policy.json` de la raíz (rutas `packages/harness/...`) y en `packages/harness/phantom.policy.json` (rutas relativas al paquete). La de la raíz incluye además `contract-schema.mjs`, `path-rules.mjs`, `engine-connection.mjs`, `task-protocol.mjs` y `task-vocabulary.mjs`. Entre ambas: `bin/phantom.mjs`, `integrations/`, y en `src/`: `checks`, `contract`, `coordination`, `gate`, `git-integration`, `judge`, `managed-process`, `opencode`, `policy`, `recovery`, `runtime`, `store`, `workspace`, `worktrees`.

Qué implica:

- Una tarea del harness cuyo alcance los toca necesita judge (`judge_required_by_policy`); con `phantom live` solo entran con `--risk high`.
- `$RAMAS integrate` no mira el judge: integra cualquier commit. Antes de integrar, comprueba que el trabajo pasó por judge (card con judge aceptado, o registro `live --risk high`). Si no lo encuentras, díselo a Carlos y espera.
- Una resolución de conflicto en uno de esos archivos es un cambio en él: corre sus tests y dilo en el informe; Carlos decide si pide judge.

## 4. Datos: solo cambios aditivos

El harness global y el que trae la app comparten `~/.local/state/phantom`. `store.sqlite` sigue en `user_version` 1 y `knowledge.sqlite` en 2. Tablas nuevas sí; renombrar, borrar o cambiar columnas, o subir `user_version`, no. Si la rama lo hace, para y pregunta a Carlos.

## 5. Tests

Desde `packages/harness`, primero los del área y al final la suite completa una vez (unos 2,5 min):

```sh
node --test test/ARCHIVO.test.mjs
npm test
```

Fallaban en `main` el 2026-12-08 (informado; compruébalo, no lo des por hecho):

- «probe MCP real, adopción, conflicto, historial y reapertura quedan aislados» (`test/deploy-conventions.test.mjs`)
- «MCP stdio sirve herramientas desde la CLI sin OpenCode en PATH y cierra limpiamente» (`test/toolkit-mcp.test.mjs`)

Un fallo solo es «fallaba antes» si también falla en la base con el mismo archivo de test. Cualquier otro fallo bloquea la integración.

Los checks de integración del proyecto no cubren esto por sí solos: el `package.json` de la raíz no tiene script `test`, así que sin configuración `$RAMAS status` dice `checks: ninguno`. Cambiar los checks (`$RAMAS checks "…"`) es configuración del proyecto: propónselo a Carlos, no lo hagas.

## 6. Conflictos típicos

Los resuelve una sesión con `branch.resolve`. Precedentes del repo:

- `src/runtime.mjs`, `src/ledger*.mjs`, `bin/phantom.mjs`: se combinaron los criterios de los dos lados (`06989c7`).
- `test/contract-lint.test.mjs`, `test/routing.test.mjs`: se conservó la cobertura de ambos cambios (`074adb4`).
- `README.md`, `INSTALL.md`, `RISK_LANES.md`, `src/toolkit-mcp.mjs`: se decidió por tema y quedó escrito en el mensaje (instalación con el comando del monorepo, `toolkitInstructions` de main, `RISK_LANES.md` en su versión al día) (`50341e9`).
- Versión de `phantom-harness` en `apps/desktop/package.json`: la más nueva (`cd6f520`).

## 7. Integrar a `main` no instala nada

Integrar solo cambia el repositorio. El `phantom` global y su servicio MCP siguen con la versión instalada hasta reinstalar. Estos pasos piden el sí de Carlos, uno a uno, porque el servicio lo usan todas las sesiones:

1. Guarda una copia del paquete instalado (pregunta a Carlos dónde).
2. Desde `packages/harness`:

```sh
npm pack
npm i -g phantom-harness-VERSIÓN.tgz
systemctl --user restart phantom-mcp-9e9c9168
```

`VERSIÓN` es la de `packages/harness/package.json`. Tras reiniciar, comprueba que `phantom --version` da la versión nueva y que el servicio quedó activo (`systemctl --user status phantom-mcp-9e9c9168`); si no, vuelve a la copia y avisa.

## 8. Caso pendiente: `feature/model-routing`

Rama aún no integrada (worktree `/home/carlosj/Documents/phantom-model-routing`). El 2026-12-08: 3 commits sobre `main`, 0 detrás, y `git merge-tree` no preveía conflictos. Toca `judgeRequired`: `bin/phantom.mjs`, `src/contract.mjs`, `contract-schema.mjs`, `coordination.mjs`, `engine-connection.mjs`, `judge.mjs`, `policy.mjs`, `recovery.mjs`, `runtime.mjs` y `workspace.mjs`.

Qué trae (sección «Modelos por carril» de su `packages/harness/README.md`): un `phantom.models.json` opcional junto a `phantom.policy.json` que declara modelos por carril (ejecutor como escalera de peldaños y judge), resuelto al crear el contrato y escrito en él; el judge nunca más débil que el ejecutor; judge ligero opcional en `direct`. Sin el archivo, nada cambia.

Antes de integrarla: vuelve a mirar `$RAMAS status` (puede haberse movido), evidencia de judge (paso 3), tests (paso 5) y el sí de Carlos. Para que tenga efecto, después hace falta el paso 7.

## Cierre

Informa: archivos protegidos y `judgeRequired` tocados, evidencia de judge encontrada o que falta, tests corridos con resultado, si se integró y si queda pendiente reinstalar.

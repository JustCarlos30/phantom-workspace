# Resolver conflictos de merge

Para la sesión que edita: la de la rama en conflicto, o la que Carlos o el coordinador encargaron de resolverlo. El coordinador no usa esta skill; te la delega.

## Antes de empezar

`$RAMAS` es el comando completo del CLI de ramas (`scripts/branches.mjs`) de Phantom Workspace; su ruta viene en tus instrucciones de Phantom. Si no la tienes y la necesitas, dilo y no adivines.

Nunca: `--force`, `reset --hard`, `checkout --` o `restore` sobre archivos con trabajo de otro, `clean -f`, `stash` sin etiqueta, `push`, ni reescribir ramas ajenas. No toques la rama base.

Hay dos entradas. Identifica la tuya:

- **A. Tu propia rama.** Trabajas en tu worktree y te piden traer la base. Deja el árbol limpio (haz commit de tu trabajo) y trae la base:

```sh
git status --short
git merge BASE
```

`BASE` es la rama de integración: la primera línea de `$RAMAS status` (`Base …`) o la que diga el encargo.

- **B. Un worktree preparado por `$RAMAS update RAMA --resolve`.** El encargo trae la ruta (`Conflictos en <ruta>`) y los archivos. Trabaja con rutas absolutas dentro de esa ruta y usa `git -C <ruta>`. Editar fuera de tu carpeta pide permiso a Carlos. Concluyes con `$RAMAS commit` o `$RAMAS abort`, nunca con `git commit` en ese worktree.

## 1. Inventario

```sh
git diff --name-only --diff-filter=U
git status --short
```

Anota la lista. Si aparece `AGENTS.md`, `CLAUDE.md`, `phantom.policy.json` o `phantom.models.json`, no los resuelvas: son del operador. Aborta (paso 6) y pregunta a Carlos.

## 2. Entender las dos intenciones

Antes de editar, por cada archivo:

```sh
git merge-base HEAD MERGE_HEAD
git log --oneline ANCESTRO..HEAD -- ARCHIVO
git log --oneline ANCESTRO..MERGE_HEAD -- ARCHIVO
git diff ANCESTRO HEAD -- ARCHIVO
git diff ANCESTRO MERGE_HEAD -- ARCHIVO
git show :1:ARCHIVO
```

`ANCESTRO` es la salida de `git merge-base`. `:1:` es el ancestro, `:2:` tu lado (HEAD) y `:3:` el que entra (MERGE_HEAD); en un conflicto add/add no hay `:1:`. Escribe una línea por lado: qué quería cambiar y por qué. Si no puedes escribirla para los dos, no edites: pregunta.

## 3. Resolver archivo por archivo

El resultado debe cumplir las dos intenciones. Quedarte con un lado entero solo vale con un criterio que puedas escribir en el mensaje de commit (p. ej. «el otro lado ya está contenido en este»); no por comodidad.

Reglas por tipo, tomadas del historial del repo:

- **Código.** Combina los criterios de ambos lados (precedente `06989c7`: unión de criterios de error y un único error por entrada). Si uno supersede al otro, quédate con él y escribe el criterio (precedente `cd6f520`: se conservó main porque ya traía una versión más nueva de lo mismo).
- **Tests.** Conserva los casos de los dos lados; un test solo se quita si prueba algo que ya no existe (precedente `074adb4`: «conservar cobertura de ambos cambios»).
- **`package.json`.** Dependencia en las dos ramas: la versión más nueva salvo motivo escrito (precedente `cd6f520`: `phantom-harness` 0.11.0 frente a 0.10.1). Scripts: unión. Si cambia una dependencia, regenera el lockfile después.
- **Lockfiles** (`package-lock.json`, `yarn.lock`, `pnpm-lock.yaml`, `Cargo.lock`): no los mezcles a mano. Después de resolver los `package.json`, toma el de la base (en las dos entradas `MERGE_HEAD` es la base) y regenéralo con el gestor desde la raíz del repo. Es la única excepción a la regla de `checkout --`: vale solo para lockfiles y generados, que se regeneran.

```sh
git checkout MERGE_HEAD -- package-lock.json
npm install --package-lock-only
```

  En el historial no hay un conflicto de lockfile resuelto; la app ya los trata como generados (`isGenerated`, `apps/desktop/src/shared/session-review.ts`).
- **Documentación** (`docs/`, `README.md`, `INSTALL.md`, `*.md` del harness): une los hechos de los dos lados en una sola redacción, sin duplicar frases (precedente `62a68e0` en `docs/arquitectura/sesiones-host.md`). Si un lado reescribió la sección, parte de su versión y añade lo que el otro aportó.
- **Generados** (`*.snap`, `out/`, `dist/`, salidas de build): no los edites; regenéralos con el comando que los produce.
- **Archivos de `packages/harness`:** además, resuelve la acción `harness.integrate`.

## 4. Sin marcadores

```sh
git diff --check
grep -n -E "^(<<<<<<<|>>>>>>>|[|]{7})( |$)|^=======$" ARCHIVO
```

Las dos salidas deben estar vacías para los archivos que resolviste. El host también rechaza concluir con marcadores.

## 5. Checks del área

Corre las pruebas del área de cada archivo resuelto antes del commit. En el monorepo de la app:

```sh
npm run verify
node --test test/ARCHIVO.test.mjs
```

`npm run verify` desde la raíz para `apps/desktop` y `packages/ui`; `node --test` desde `packages/harness`. En otro repo, las que declare su `AGENTS.md` o `package.json`. Un fallo que ya estaba en la base se reporta como «fallaba antes»; no lo arregles sin que te lo pidan.

## 6. Concluir o abortar

Entrada A: añade solo lo que resolviste y concluye el merge.

```sh
git add -- ARCHIVO ARCHIVO
git commit -m "Resuelve conflictos con BASE: ..." -m "- ARCHIVO: criterio."
```

No uses `git commit` sin `-m`: abre un editor y la sesión se queda esperando.

Entrada B: el host hace `git add -A` del worktree entero. Mira antes `git -C <ruta> status --short`: no debe haber nada ajeno al merge. El mensaje es de una sola línea (máximo 500 caracteres).

```sh
$RAMAS commit RAMA "Resuelve conflictos con main: ..."
```

Formato del mensaje (historial del repo):

```
Resuelve conflictos con BASE: <qué se combinó, en una frase>

- ARCHIVO: <criterio>.
- ARCHIVO: <criterio>.
```

Cuando un lado gana, el criterio va escrito (como en `cd6f520`). En la entrada B solo cabe la primera línea.

Aborta si: un archivo es del operador, no puedes escribir la intención de un lado, los checks fallan por algo que va más allá del conflicto, o la resolución exige decidir producto.

```sh
git merge --abort
$RAMAS abort RAMA
```

La primera en la entrada A; la segunda en la B.

## Cierre

Informa: archivos resueltos con su criterio, lockfiles o generados regenerados y con qué comando, checks corridos con su resultado, commit resultante o motivo del abort, y qué queda para Carlos.

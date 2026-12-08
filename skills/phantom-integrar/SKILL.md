# Integrar ramas

## Antes de empezar

`$RAMAS` es una abreviatura del comando completo del CLI de ramas (`scripts/branches.mjs`) de Phantom Workspace. Su ruta absoluta viene en tus instrucciones de Phantom; si no la tienes, dilo y no adivines.

Mantén el checkout del proyecto limpio y en la rama de integración. Nunca fuerces un push, descartes archivos ni uses opciones que destruyan trabajo.

- Lanza `$RAMAS` desde la carpeta del proyecto o con `--workspace RUTA`: desde otra carpeta usa el proyecto activo de la app, que puede ser otro.
- Solo `status` y `help` corren sin preguntar; el resto pide permiso al usuario. Espera la respuesta antes de seguir.
- Si eres la conversación principal de Phantom, no editas archivos: los conflictos y los checks rotos los arregla una sesión con la skill `branch.resolve`. Mira `coord.operate` para delegar.
- Ramas que tocan `packages/harness` del monorepo de la app: resuelve también `harness.integrate`.

1. Consulta el estado y localiza la rama, sus commits, cambios sin commit, conflictos previstos y si su terminal sigue activa (`· activa` en su fila). La primera línea dice la base, los checks (`ninguno`: `integrate` no prueba nada) e Incorporaciones.

```sh
$RAMAS status --all
```

2. Si hay cambios sin commit, confirma que el agente de esa rama terminó. El host no lo comprueba: `commit` guarda el worktree aunque su terminal siga activa, y añade todo lo que haya en él (`git add -A`), también archivos sin seguimiento. Si sigue activo, pregunta al usuario y no modifiques su worktree. Si terminó, revisa la lista de cambios de `status` y crea el commit con un mensaje de una línea (máximo 500 caracteres) que describa esos cambios.

```sh
$RAMAS commit RAMA "Describe el cambio"
```

3. Integra una rama cada vez. El comando crea un merge sin fast-forward y ejecuta los checks configurados; no lo sustituyas por Git manual ni uses `--no-checks` sin el sí del usuario. Con checks puede tardar hasta 15 minutos: da a la herramienta el tiempo máximo y, si se corta, no lo repitas; vuelve a `status`.

```sh
$RAMAS integrate RAMA
```

El host lo rechaza si ya hay otra integración en curso, si el checkout del proyecto tiene un merge sin terminar, si hay checks y el checkout tiene cambios sin commit, o si la rama no tiene commits nuevos. Informa el motivo; no lo esquives.

4. Ante `merged` (`✓`), informa la rama, la base, el identificador resultante y el resultado observado de los checks. Ante `checks-failed`, informa el comando, código, timeout si ocurrió y la salida final: el merge ya fue deshecho y la base queda sin ese cambio. Ante `conflict`, informa los archivos: el merge en la base ya fue deshecho. Con varias ramas, se detiene en la primera que falla y dice cuáles quedan.

5. Para un conflicto con la terminal de la rama activa: pide a esa sesión que traiga la base y lo resuelva (`branch.resolve`). Nunca uses `update` sobre una rama activa: sin `--resolve` el host hace el merge en su worktree aunque su agente esté trabajando. Sin terminal activa, `update --resolve` deja el conflicto en el worktree de la rama; quien edite concluye con `commit` (falla si quedan marcas) o abandona solo ese merge con `abort`.

```sh
$RAMAS update RAMA --resolve
$RAMAS commit RAMA "Resuelve conflictos con la base: ..."
$RAMAS abort RAMA
```

6. Tras integraciones correctas, publica la rama base sin forzar. Luego limpia solo ramas que ya estén integradas, no tengan terminal ni cambios; usa primero `--dry-run` cuando haya duda. `clean RAMA` se niega si la rama tiene un panel de terminal en el canvas, cambios sin guardar, commits fuera de la base o el worktree bloqueado.

```sh
$RAMAS publish
$RAMAS clean --dry-run
$RAMAS clean
```

Concluye informando exactamente qué se integró, qué falló y por qué, qué se publicó y qué se limpió o quedó pendiente.

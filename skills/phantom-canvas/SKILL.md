# Organizar el canvas

## Antes de empezar

`$CANVAS` es una abreviatura del comando completo del CLI de canvas (`scripts/canvas.mjs`) de Phantom Workspace. Su ruta absoluta viene en tus instrucciones de Phantom; si no la tienes, dilo y no adivines.

Primero lista el canvas; ordena solo lo que el usuario pidió. `hide` solo oculta paneles: no detiene sesiones. Lanza `$CANVAS` desde la carpeta del proyecto o con `--workspace RUTA`: desde otra carpeta usa el proyecto activo de la app.

```sh
$CANVAS list --all
$CANVAS arrange --by type --zones --dry-run
$CANVAS arrange --by type --zones
$CANVAS move ID X Y
$CANVAS resize ID ANCHO ALTO
$CANVAS rename ID "Título"
$CANVAS zone "Nombre" ID
$CANVAS hide ID
$CANVAS show ID
```

`ID` es un prefijo del id o del título del panel, o parte de su rama; si es ambiguo, usa más caracteres del id que da `list`. `--by` admite `type`, `branch`, `status`, `session`, `mission` o `none`; `--dry-run` devuelve el plan sin mover nada y `--zones` sustituye las zonas automáticas anteriores. `resize` exige al menos 240×160. `zone` rechaza paneles de espacios distintos. Las posiciones son las del host: la mesa de la app las pinta tal cual.

Para referencias, añade sitios o imágenes con una nota que explique por qué entran. Crea un tablero desde un `refs.json` cuando haya una colección; consulta después las referencias para revisar su estado, nota y comentarios.

```sh
$CANVAS add-site URL --note "Por qué entra"
$CANVAS add-image URL --note "Por qué entra"
$CANVAS board "Referencias" --from refs.json
$CANVAS refs --zone "Referencias"
```

Lee los comentarios abiertos, responde en cada hilo pertinente y conserva el hilo abierto. Ejecuta `resolve` exclusivamente si el usuario indica que quiere resolverlo.

```sh
$CANVAS comments --all
$CANVAS reply N "Respuesta"
$CANVAS resolve N
```

Informa los paneles, zonas, referencias o hilos afectados y cualquier ambigüedad de identificador.

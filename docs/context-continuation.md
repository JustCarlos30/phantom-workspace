# Continuar una conversación en una terminal nueva

## Flujo de escritorio

1. En la tarjeta de chat de origen, usa **Continuar en una terminal nueva**. La conversación principal de Phantom y las orquestadoras no admiten este traspaso. La preparación es de solo lectura: el host identifica el origen y devuelve un borrador basado en el texto disponible, o explica qué impide continuar. No inicia un agente ni consulta a un proveedor para resumir.
2. Revisa y edita el resumen (texto no vacío, máximo 32 768 caracteres). Conserva el objetivo, las decisiones, los pendientes y las referencias que permitan retomar el trabajo. Puedes pedir a `phantom-continuar` un texto para pegar en el editor.
3. Confirma desde la interfaz. El host resuelve la identidad, el directorio y la rama; la terminal nueva usa ese mismo worktree, con los cambios rastreados y los archivos sin rastrear intactos. No hay cambio de `HEAD`, commit ni integración Git. Se mantienen el proveedor, el modelo y la política de permisos; no hay sustitución automática si el proveedor no se admite o está deshabilitado.

La sesión nueva recibe el resumen guardado y una referencia al origen, no una copia del historial completo. Tras el éxito, la conversación de origen queda legible, pero ya no admite envíos ni procesa su cola. El handoff habitual sigue siendo un flujo distinto: crea otro worktree.

## Aviso de contexto alto

La banda alta (`compact`) de `src/hooks/chatState.js` empieza al **70 % de la ventana conocida o 300 000 tokens**, lo que ocurra primero. Si hay una medición válida de tokens pero se desconoce la ventana, empieza a **120 000 tokens**. Sin medición válida no se infiere un umbral a partir de la longitud del historial. El aviso orienta; nunca abre una terminal ni confirma la continuación.

## Si no puedes continuar

- Si la preparación indica un bloqueo, revisa el motivo en la conversación de origen. Si el resumen se rechaza, comprueba que contiene texto y respeta el límite.
- Si el proveedor no está admitido o está deshabilitado, revisa la configuración de escritorio. No se iniciará una sesión con otro proveedor para sortear el error.
- Si la conversación ya se continuó, retoma el trabajo en la terminal de destino y consulta el historial en el origen.

## Verificación reproducible

Este documento describe el comportamiento esperado tras integrar host e interfaz. Los umbrales se tomaron de la implementación existente de las bandas de contexto; este cambio añade la skill y la guía, y no acredita un recorrido de escritorio ejecutado.

- Desde la raíz del repositorio, `node --test test/skills-packages.test.mjs` comprueba el paquete; no comprueba IPC ni arranque de terminal.
- En una compilación de escritorio integrada, usa un worktree de prueba con un cambio rastreado y un archivo sin rastrear. Antes de abrir el editor, registra `git rev-parse --show-toplevel`, `git branch --show-current`, `git rev-parse HEAD` y `git status --short` desde ese worktree, junto con el contenido de ambos archivos. Abre el editor, cancela y comprueba que no apareció ninguna terminal nueva. Repite con un resumen editado que incluya una referencia reconocible; confirma y compara los valores y contenidos desde la terminal nueva. Comprueba que el agente recibe el resumen editado y que el origen conserva el historial pero rechaza envíos y no drena la cola.
- Con una fixture de interfaz que informe una medición válida, prueba 139 999 y 140 000 tokens con una ventana de 200 000. Comprueba que se alcanza el aviso de banda alta en el segundo caso y que no se inicia ninguna sesión sin confirmar. Prueba también un proveedor deshabilitado o no admitido: debe mostrarse el bloqueo sin abrir una sesión alternativa.

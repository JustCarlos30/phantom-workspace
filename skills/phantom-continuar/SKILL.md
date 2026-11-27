---
name: phantom-continuar
description: Prepara, a petición del usuario, un resumen para continuar una conversación de Phantom en una terminal nueva del mismo worktree.
---

# Continuar en una terminal nueva

Solo si el usuario pide preparar la continuación, entrega un resumen conciso, editable, no vacío y de hasta 32 768 caracteres:

- **Objetivo:** qué se intenta lograr y con qué restricciones.
- **Hallazgos:** 3–4 relevantes si los hay; incluye menos si no hay evidencia suficiente.
- **Decisiones:** acuerdos confirmados, separados de propuestas o hipótesis.
- **Pendientes:** trabajo abierto, bloqueos e incertidumbres.
- **Evidencia:** archivos con rutas relativas, resultados observados y referencia a la conversación de origen si está disponible. Marca las pruebas no ejecutadas o cuyo resultado desconozcas; no inventes resultados.
- **Siguiente paso:** una acción concreta para retomar el trabajo.

Indica que, en una tarjeta de chat compatible del escritorio, el usuario puede abrir **Continuar en una terminal nueva**, revisar o sustituir el borrador y confirmar allí. La conversación principal de Phantom y las orquestadoras no admiten el traspaso. La skill solo prepara texto: el aviso de contexto alto no autoriza abrir una terminal y la continuación se inicia manualmente desde la interfaz.

La terminal usa el mismo worktree y rama, con los cambios rastreados y los archivos sin rastrear intactos. Recibe el resumen y una referencia al origen; el historial completo sigue consultable en la conversación de origen, no se copia a la nueva sesión.

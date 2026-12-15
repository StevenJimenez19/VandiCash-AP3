# Backend académico AP4

Worker: `https://vandicash-ap4-demo.stevenjimenez1909.workers.dev`

Base D1: `vandicash_ap4_demo` (`cc0914d7-650c-4ed0-bfc3-73255d0b6147`). El código desplegado está en `worker.mjs` y el esquema está en la [entrega histórica de AP4](../entrega/Tarea_4/Equipo/AP4_EnBuscaDeJSON/modo_offline/schema.sql). Solo se aceptan simulaciones de ejemplo (ID, monto, plazo, frecuencia y fecha). No hay nombres, contactos, cuentas, préstamos reales ni pagos. `POST /simulaciones` confirma con `{ok:true,id}` después de insertar. Un segundo envío del mismo ID responde como duplicado sin crear otra fila. `GET /health` comprueba que el Worker responde.

El endpoint es público para esta práctica. Valida el tamaño, origen del navegador y forma del dato, pero no implementa autenticación de usuario; no debe usarse para información financiera real. Para llevarlo a producción habría que añadir autenticación, límites de uso y políticas de retención de datos.

Prueba realizada el 30 de noviembre de 2026: `POST /simulaciones` devolvió HTTP 201 para el ID `91a60a4f-62c4-4b22-9250-d485c2c13e13`; una consulta D1 confirmó la fila con RD$ 20,000, 6 meses y frecuencia quincenal.

Prueba del 2 de diciembre de 2026: desde el origen de Live Reload `http://192.168.1.8:8100`, `OPTIONS /simulaciones` devolvió HTTP 204 y `POST /simulaciones` devolvió HTTP 201 para `lan-8100-1796255891256`. La consulta D1 confirmó la fila. Se aceptan orígenes HTTP de redes privadas 10/8, 172.16/12 y 192.168/16 con cualquier puerto para permitir pruebas desde distintos equipos; la APK usa HTTP nativo.

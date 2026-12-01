# Backend académico AP4

Worker: `https://vandicash-ap4-demo.stevenjimenez1909.workers.dev`

Base D1: `vandicash_ap4_demo` (`cc0914d7-650c-4ed0-bfc3-73255d0b6147`). El código desplegado está en `worker.mjs` y la tabla en `schema.sql`. Solo se aceptan simulaciones de ejemplo (ID, monto, plazo, frecuencia y fecha). No hay nombres, contactos, cuentas, préstamos reales ni pagos. `POST /simulaciones` confirma con `{ok:true,id}` después de insertar. Un segundo envío del mismo ID responde como duplicado sin crear otra fila. `GET /health` comprueba que el Worker responde.

El endpoint es público para esta práctica. Valida el tamaño, origen del navegador y forma del dato, pero no implementa autenticación de usuario; no debe usarse para información financiera real. Para llevarlo a producción habría que añadir autenticación, límites de uso y políticas de retención de datos.
El WebView Android de Capacitor usa `https://localhost`; ese origen está permitido en CORS junto con los orígenes de desarrollo. Se verificó que la solicitud `OPTIONS /simulaciones` desde `https://localhost` devuelve HTTP 204 con `Access-Control-Allow-Origin: https://localhost`.

Prueba realizada el 30 de noviembre de 2026: `POST /simulaciones` devolvió HTTP 201 para el ID `91a60a4f-62c4-4b22-9250-d485c2c13e13`; una consulta D1 confirmó la fila con RD$ 20,000, 6 meses y frecuencia quincenal.

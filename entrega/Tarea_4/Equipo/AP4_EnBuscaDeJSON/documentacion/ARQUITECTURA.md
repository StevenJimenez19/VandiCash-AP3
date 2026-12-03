# AP4 · Conectividad de VandiCash

VandiCash es una maqueta académica de préstamos. Para que la demostración tenga un dato concreto, la acción **Guardar simulación de ejemplo** almacena monto, plazo y frecuencia. La app no procesa solicitudes financieras ni pagos reales. El servicio de red consulta el estado inicial con `Network.getStatus()` y escucha cambios con `Network.addListener('networkStatusChange', ...)`. `NgZone.run` permite que el indicador de Angular se actualice ante eventos nativos.

`OfflineService` inicializa `@ionic/storage-angular`, que usa `@ionic/storage` y un controlador disponible en el dispositivo. Guarda las simulaciones en una sola estructura persistente con listas de pendientes y confirmadas. Las escrituras se serializan para que dos pulsaciones rápidas no pierdan un registro. El usuario ve un mensaje estable al perder conexión y otro al guardar sin internet.

Cuando vuelve la conexión, el listener activa automáticamente `synchronize()`. Cada pendiente se envía por HTTPS al Worker de demostración y solo sale de la cola después de una respuesta con el mismo ID. El Worker valida el dato y lo inserta en Cloudflare D1 con una clave primaria; un reintento del mismo ID no crea otra fila. Si falla la red o el servidor, la cola permanece local para volver a intentar al reconectar. Los registros del ensayo local anterior permanecen separados y no se envían.
Si WiFi se restablece antes de que el servidor responda, el servicio reintenta cada 15 segundos mientras queden registros pendientes. El Worker permite `https://localhost`, origen usado por el WebView Android de esta versión de Capacitor, además de los orígenes de desarrollo.

La interfaz muestra el número de pendientes y confirmados por el servidor para verificar el flujo. `ACCESS_NETWORK_STATE` permite a Android informar del estado de red; `INTERNET` ya estaba declarado. Estar conectado a una red no garantiza que el servidor responda, por eso se conserva la cola ante errores de petición. El backend es público y solo acepta simulaciones académicas sin datos personales; no está diseñado para préstamos reales. La prueba en emulador Android quedó documentada en `capturas/android`: modo avión, guardado con 1 pendiente y reconexión con 1 confirmada.
Al recibir la confirmación, la pantalla deja visible «Sincronización completada: registro confirmado por el servidor» junto al contador. El mensaje se limpia al iniciar un nuevo guardado para evitar atribuirle una confirmación anterior.
El gesto de arrastrar hacia abajo consulta nuevamente `Network.getStatus()` y solicita procesar la cola. Al terminar informa si sigue sin conexión, si quedan registros pendientes o si la sincronización está al día. Este gesto también permite reintentar manualmente sin un botón adicional.
Si el servidor no confirma, la pantalla muestra el resultado del último intento (código HTTP, respuesta que no coincide o error de conexión). El registro permanece en la cola; este diagnóstico permite investigar un dispositivo que indica WiFi pero no consigue enviar datos.
En Android, las simulaciones se envían mediante `CapacitorHttp.post`, que utiliza la pila HTTP nativa. La versión web conserva `fetch`. Ambos caminos exigen una respuesta satisfactoria con el mismo ID antes de mover un registro de pendientes a confirmados.
Para compatibilidad con teléfonos cuyo WebView no ofrece `crypto.randomUUID()`, el ID alternativo nuevo utiliza solo letras, números y guiones. El servidor también acepta el punto de los IDs alternativos ya guardados por versiones anteriores, de modo que esos pendientes puedan enviarse sin borrarlos.
En pruebas desde un teléfono conectado al servidor de desarrollo de Ionic, el origen usa la IP privada y el puerto elegidos por Live Reload. Los registros del Worker revelaron solicitudes `OPTIONS /simulaciones` rechazadas con HTTP 403 desde los puertos 8103 y luego 8100. El Worker admite orígenes HTTP de redes privadas 10.x.x.x, 172.16–31.x.x y 192.168.x.x con cualquier puerto, sin depender de la IP de un equipo. La versión instalada como APK usa HTTP nativo y no depende de este permiso CORS.

## Flujo

Diagrama visual listo para abrir en cualquier navegador: [DIAGRAMA_FLUJO.svg](DIAGRAMA_FLUJO.svg).

```mermaid
flowchart TD
    A[Inicia VandiCash] --> B[Network.getStatus]
    B --> C[Network.addListener]
    C --> D{¿Hay conexión?}
    D -- No --> E[Mostrar Sin conexión]
    E --> F[Guardar simulación en Ionic Storage]
    F --> G[Cola pendiente persistente]
    G --> H{networkStatusChange: reconecta}
    H -- Sí --> I[Procesar cola automáticamente]
    I --> J[POST al Worker de demostración]
    J --> L{¿Servidor confirmó el ID?}
    L -- Sí --> M[Quitar de cola y marcar confirmada]
    L -- No --> G
    D -- Sí --> K[Mostrar En línea]
    K --> F
```

## Prueba requerida en Android

1. Instalar la app en un emulador o dispositivo. Abrir el simulador y capturar «En línea».
2. Activar modo avión y esperar «Sin conexión». Guardar una simulación; capturar el mensaje y el aumento de pendientes.
3. Desactivar modo avión. Capturar el regreso de «En línea», la cola en cero y el historial local incrementado.
4. Cerrar y volver a abrir la app: el historial debe mantenerse. Grabar estos pasos en el video AP4.

## Preparación HEI

`getStatus()` devuelve una consulta del estado actual; `addListener` avisa de cambios posteriores. Offline-first permite seguir guardando datos sin cobertura y reduce interrupciones, pero obliga a resolver conflictos y reintentos cuando existe un servidor. En VandiCash sería crítico poder conservar una simulación preparada mientras el estudiante se desplaza sin señal. Android exige declarar permisos para limitar y comunicar el acceso de cada app a funciones del sistema; aquí se necesitan `ACCESS_NETWORK_STATE` para consultar conectividad e `INTERNET` para futuras comunicaciones.

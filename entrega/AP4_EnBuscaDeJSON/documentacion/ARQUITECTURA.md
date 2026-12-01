# AP4 · Conectividad de VandiCash

VandiCash es una maqueta académica de préstamos. Para que la demostración tenga un dato concreto, la acción **Guardar simulación de ejemplo** almacena monto, plazo y frecuencia. La app no procesa solicitudes financieras ni pagos reales. El servicio de red consulta el estado inicial con `Network.getStatus()` y escucha cambios con `Network.addListener('networkStatusChange', ...)`. `NgZone.run` permite que el indicador de Angular se actualice ante eventos nativos.

`OfflineService` inicializa `@ionic/storage-angular`, que usa `@ionic/storage` y un controlador disponible en el dispositivo. Guarda las simulaciones en una sola estructura persistente con listas de pendientes e historial local. Las escrituras se serializan para que dos pulsaciones rápidas no pierdan un registro. El usuario ve un mensaje estable al perder conexión y otro al guardar sin internet.

Cuando vuelve la conexión, el listener activa automáticamente `synchronize()`. En esta versión, sincronizar significa mover registros pendientes al **historial local de demostración** dentro del mismo almacenamiento. El proyecto no dispone de backend, por lo que esto no envía datos a otro dispositivo ni a un servidor. Para una sincronización remota real habría que sustituir ese paso por una petición a una API, conservar los pendientes hasta recibir confirmación y definir autenticación, reintentos e idempotencia.

La interfaz muestra el número de pendientes y procesados para verificar el flujo. `ACCESS_NETWORK_STATE` permite a Android informar del estado de red; `INTERNET` ya estaba declarado. Estar conectado a una red no garantiza que un servidor responda, así que una futura integración remota también deberá manejar errores de petición. Las capturas de navegador, si se incluyen, no sustituyen la prueba en emulador o dispositivo exigida por la rúbrica.

## Flujo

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
    I --> J[Historial local de demostración]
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

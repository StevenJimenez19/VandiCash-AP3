# VandiCash — Gestión de préstamos con Supabase

La implementación actual añade autenticación por roles, clientes, solicitudes, préstamos, cuotas, pagos atómicos, cobros, comprobantes, avisos y reportes. Requiere configurar un proyecto Supabase; no utiliza credenciales de demostración para acceder.

Consulta el [informe de VandiCash](output/pdf/Informe-VandiCash.pdf) para revisar la configuración, las migraciones y las pruebas. Para configurar otro proyecto, crea un archivo local `.env` con `SUPABASE_URL` y `SUPABASE_ANON_KEY` y ejecuta `npm run configure`.

Las cinco [migraciones de Supabase](supabase/migrations/) están registradas en el proyecto VandiCash. Aplica los archivos en orden numérico al configurar un proyecto nuevo.

El entorno del prestamista sigue el recorrido administrativo del prototipo de Figma con Inicio, Cartera, Ruta y Perfil.

El panel conserva la cartera y los cambios pendientes sin conexión. El archivo [202612140004_client_sync.sql](supabase/migrations/202612140004_client_sync.sql) habilita la sincronización de simulaciones y solicitudes del cliente en Supabase.

En Ruta, el prestamista puede consultar el mapa, obtener su ubicación, revisar zonas de cobro y activar el sensor de movimiento. El cliente autoriza sus puntos desde Mi perfil. Consulta la [guía de la Unidad VI](output/pdf/Unidad-VI-VandiCash.pdf) y la [migración de puntos autorizados](supabase/migrations/202612140005_collection_locations.sql).

## Historial académico: AP4 Conectividad y Modo Offline

Proyecto universitario del equipo **En busca de JSON** para Programación de Dispositivos Móviles.

## Integrantes

- Yamely Ovalles — 100077467
- Robinet Rodríguez — 100077937
- Winston Jiménez — 100078281

## Funcionalidades evaluadas

- Cinco interfaces del proyecto: **Inicio de sesión**, **Hagamos números**, **Tus avisos**, **Mi préstamo** y **Mi perfil**.
- Componentes Ionic: `ion-card`, `ion-list`, `ion-item-sliding`, `ion-refresher`, `ion-fab`, `ion-menu` e `ion-split-pane`.
- Gestos: swipe para eliminar, pull-to-refresh, pinch/zoom y long-press.
- Menú lateral con encabezado, iconos y navegación.

## Ejecución

```bash
npm install
npm start
```

Luego abrir `http://localhost:8100`.

## Compilación

```bash
npm run build
```

## Conectividad AP4

- `@capacitor/network` muestra el estado inicial, escucha cambios y distingue WiFi de datos móviles.
- `@ionic/storage` conserva simulaciones de ejemplo cuando no hay conexión.
- Al reconectar, la cola se envía al [backend académico](backend/README.md). Cada registro sale de la cola solo después de la confirmación del servidor. Las simulaciones son ilustrativas.
- El proyecto Android está en `android/`. Su manifiesto declara `ACCESS_NETWORK_STATE`.
- La carpeta `entrega/Tarea_4/Equipo/AP4_EnBuscaDeJSON` contiene el diagrama, explicación y capturas de la prueba. Los archivos finales para entregar están separados por tarea en `entrega/Tarea_3` y `entrega/Tarea_4`.
- El flujo de GitHub Actions `Android debug APK` genera un APK de prueba para instalar en un dispositivo Android.

La aplicación usa datos académicos locales y no realiza operaciones financieras reales.

## Unidad V · Integración entre dispositivos

**Descripción.** VandiCash es un simulador académico de préstamos desarrollado con Ionic, Angular, TypeScript y Capacitor para Android. Conserva las cinco pantallas de las entregas anteriores y su modo sin conexión. La nueva función permite compartir los valores de una simulación entre dos teléfonos Android cercanos mediante Bluetooth clásico, sin usar el servidor.

**Objetivo y beneficio.** Una persona puede mostrar a otra el monto, plazo, frecuencia y cuota estimada de una simulación aunque no tenga internet. El receptor puede revisar la información recibida sin registrarla como una solicitud real.

**Funciones principales.** Calcular una cuota ilustrativa; guardar una simulación local y sincronizarla con el servidor de demostración al reconectar; consultar teléfonos ya emparejados; activar o detener la recepción; elegir un receptor; enviar la simulación actual; confirmar el envío solo cuando el receptor valida el mensaje; mostrar la simulación recibida sin guardarla ni enviarla al backend.

**Boceto de la interfaz.** La sección «Compartir entre teléfonos» aparece bajo el simulador. Se despliega con «Compartir por Bluetooth» y muestra, en orden: instrucciones de emparejamiento, «Recibir simulación», «Cargar dispositivos emparejados», selector de teléfono, «Enviar simulación actual», estado de la operación y tarjeta de simulación recibida.

**Implementación.** El proyecto usa Ionic/Angular en TypeScript y un plugin nativo de Capacitor escrito en Java. Ambos teléfonos deben instalar la app, tener Bluetooth activo y estar emparejados en Ajustes. El receptor abre un servicio RFCOMM cifrado con un UUID fijo; el emisor se conecta, envía un JSON pequeño y espera la confirmación del receptor. El plugin valida monto, plazo, frecuencia y versión antes de mostrar el resultado. Android 12 o posterior solicita el permiso «Dispositivos cercanos». La app web solo muestra que la función requiere Android.

**Verificación manual en dos teléfonos.** Instalar el mismo APK en ambos, emparejarlos en Ajustes, abrir VandiCash en ambos y activar «Recibir simulación» en uno. En el otro, cargar dispositivos, seleccionar el receptor y pulsar «Enviar simulación actual». Comprobar que el emisor indique confirmación y el receptor muestre exactamente el monto, plazo, frecuencia y cuota. Repetir con Bluetooth apagado, permiso denegado y recepción detenida: la interfaz debe informar del error sin guardar datos incorrectos. La recepción se detiene al salir de la pantalla. La compilación web se verificó; la compilación Android y la prueba entre dos teléfonos requieren el SDK y dispositivos compatibles.

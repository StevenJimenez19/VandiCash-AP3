# VandiCash

Aplicación de gestión de préstamos para administradores y clientes con Ionic, Angular, Capacitor y Supabase. Compatible con Brave y Android. Conserva datos y operaciones autorizadas sin conexión; los pagos pendientes requieren confirmación de Supabase.

## Documentación y entrega

La [guía PDF del proyecto y la actividad 6](entrega/documentacion/Guia%20VandiCash.pdf) centraliza las funcionalidades implementadas, las correcciones, las interfaces, los resultados de las pruebas, las capturas necesarias, el guion del video y las comprobaciones pendientes. Sustituye al documento Word.

- [APK 5.apk](entrega/APK/APK%205.apk): original de la Unidad V, conservada sin modificar sus bytes.
- [APK 6.apk](entrega/APK/APK%206.apk): versión actualizada de la Unidad VI, con firma de depuración verificada.
- [Manifiesto de las APK](entrega/manifest.json): hashes SHA-256 e identidad de los entregables.

## Funcionalidades actuales

- Acceso unificado por roles; gestión de clientes, solicitudes, préstamos, cuotas, pagos y simulaciones.
- Navegación administrativa: Inicio, Cartera, Ruta, Avisos y Perfil.
- Indicador compartido de conectividad, comunicación con Supabase, sincronización, errores y pendientes; actualización automática y manual.
- Avisos con contador, detalle, lectura individual y masiva, gestos coherentes y confirmación antes de archivar; caché por cuenta.
- Apariencia clara, oscura o del sistema, aplicada globalmente y guardada localmente.
- Ruta con Geolocation, Leaflet/OpenStreetMap, seguimiento, distancia Haversine, proximidad configurable y acelerómetro Motion.
- Almacenamiento offline, reintentos sin duplicar operaciones y detección de conflictos; plugin Bluetooth Android conservado.

## Estructura

- `src/`: aplicación, estilos y recursos gráficos necesarios.
- `android/`: proyecto nativo, plugins y Gradle Wrapper.
- `supabase/migrations/`: historial SQL completo y estado de aplicación verificado.
- `scripts/`: compilación, configuración y pruebas mantenidas.
- `entrega/APK/`: únicamente `APK 5.apk` original y `APK 6.apk` actualizada.
- `entrega/documentacion/`: guía PDF centralizada, auditoría y carpeta de evidencias.
- `entrega/manifest.json`: identidad y SHA-256 de las APK.

Los archivos históricos, las APK anteriores y las herramientas temporales se respaldaron fuera del directorio de trabajo. Se conservan los recursos de la aplicación, las pruebas actuales, el historial Git y los archivos internos necesarios para futuras compilaciones. El resumen de organización está en `entrega/documentacion/organizacion.json`.

## Desarrollo

Requiere Node 24. Para Android, JDK 21 y Android SDK Platform 36, con `JAVA_HOME` y `ANDROID_HOME` configurados.

Configura localmente `.env` con `SUPABASE_URL` y `SUPABASE_ANON_KEY`. Nunca incluyas claves privadas, contraseñas ni una clave `service_role` en el cliente.

```powershell
npm.cmd ci
npm.cmd run configure
npm.cmd start
```

## Comprobaciones y compilación

```powershell
npm.cmd run build
npm.cmd run lint
npm.cmd test -- --watch=false
npm.cmd run test:db
npm.cmd run test:offline
npm.cmd run android:build
```

`test:offline` utiliza la compilación de producción existente en `www`; ejecuta `build` antes cuando cambie el código. Admite `VANDICASH_TEST_BROWSER` con la ruta de Brave. Los resultados visuales se guardan en `entrega/documentacion/evidencias`. La geolocalización y los sensores en el navegador necesitan HTTPS o localhost y permisos compatibles.

La compilación Android verifica la firma y los recursos web, respalda una APK 6 anterior fuera del proyecto antes de reemplazarla y conserva intacta la APK 5. La salida interna de Gradle permanece en `android/app/build/outputs/apk/debug/app-debug.apk`.

## Estado verificado al 15 de diciembre de 2026

Pasaron el análisis estático, las 43 pruebas unitarias en 13 archivos, las 93 verificaciones PostgreSQL locales y la suite de Brave. La APK 6 compila y sus 1.513 recursos web coinciden con `www`; las dos APK coinciden con el manifiesto.

Para completar la actividad 6 faltan la ejecución de la APK en un teléfono, las mediciones reales de GPS y sensores, las comprobaciones de permisos, offline y apariencia en Android, la sincronización entre sesiones reales autorizadas y las evidencias solicitadas: al menos seis capturas y video de 2 a 3 minutos. También queda la prueba física de regresión Bluetooth entre dos Android. El plan y los criterios de aprobación están en el PDF.

Las pruebas de Brave utilizan datos y lecturas controladas; no acreditan hardware real ni operaciones financieras contra Supabase. No hay un dispositivo Android conectado y no se presenta la compilación como prueba de ejecución física. El rastreo y la proximidad funcionan dentro de Ruta; no se acredita vigilancia nativa permanente en segundo plano.

## Base de datos

Las seis migraciones se conservan en orden para reconstrucción y pruebas. Su estado está en `supabase/migrations/estado.json`. Las cinco primeras están registradas remotamente; los efectos de la sexta se comprobaron, aunque fue aplicada manualmente y no figura en el historial remoto. No se reparó ni modificó el esquema ni los datos durante la organización.

Equipo En busca de JSON: Yamely Ovalles, Robinet Rodríguez y Winston Jiménez.

# VandiCash

Aplicación de gestión de préstamos y rutas de cobro para prestamistas y clientes, desarrollada con Ionic, Angular, Capacitor y Supabase. Disponible para Android y navegador, con almacenamiento local y sincronización de operaciones autorizadas.

En la **Unidad 6** se integraron servicios de localización, mapas interactivos, rastreo continuo, geofencing y acelerómetro en el módulo **Ruta**. Estas funciones permiten consultar la posición del dispositivo y su cercanía a puntos de cobro autorizados.

## Unidad 6 · Servicios de localización y sensores

### Obtención de ubicación y permisos

Se incorporó `@capacitor/geolocation` para consultar la posición con `getCurrentPosition()`. El panel **Datos** presenta latitud, longitud, precisión en metros y fecha de la última lectura.

En Android, la aplicación consulta los permisos y solicita acceso cuando corresponde, contemplando ubicación precisa y aproximada. En el navegador, la solicitud se realiza al acceder a la ubicación y requiere HTTPS o localhost. La alta precisión se solicita según la autorización disponible.

### Mapa interactivo

Se integró **Leaflet con OpenStreetMap** para visualizar los puntos de cobro, la posición actual y las zonas de referencia. El mapa incluye controles de zoom y centrado, un marcador azul para el usuario y un círculo que representa la precisión de la lectura. Los puntos de cobro se identifican por su estado y muestran el nombre del cliente al seleccionarlos.

### Rastreo continuo

El seguimiento utiliza `watchPosition()` para recibir nuevas lecturas y actualizar el marcador, las distancias y la evaluación de proximidad. El usuario puede iniciar y detener el rastreo desde el mapa. Al detenerlo se libera el registro mediante `clearWatch()`.

El seguimiento se pausa al ocultar la vista o pasar la aplicación a un estado inactivo. Este ciclo permite liberar los recursos del dispositivo durante el uso del módulo Ruta.

### Geofencing con Haversine

Se implementó una zona circular alrededor de un punto de cobro o una referencia seleccionada en el mapa. La distancia entre ese punto y el dispositivo se calcula con la fórmula de **Haversine**, usando un radio terrestre de 6.371.008,8 metros.

Los radios disponibles son **50, 100, 200, 500 y 1.000 metros**. La clasificación considera la distancia y la precisión de la ubicación.

| Estado | Condición |
| --- | --- |
| Dentro de la zona | La distancia más la precisión está dentro del radio. |
| Fuera de la zona | La distancia menos la precisión supera el radio. |
| Ubicación incierta | La precisión alcanza el borde de la zona, supera el radio o resulta inválida. |

La interfaz muestra la distancia, el radio y los mensajes de entrada o salida. En el perfil del cliente se puede obtener la ubicación actual como punto fijo y autorizar que se comparta con el prestamista.

### Sensor de movimiento

Se incorporó el acelerómetro mediante `@capacitor/motion` y el evento `accel`. El panel **Sensor** permite activar o desactivar la escucha y muestra los ejes **X, Y y Z en m/s²**, junto con el estado de reposo o movimiento.

El servicio utiliza aceleración lineal cuando está disponible y procesa la lectura con gravedad cuando el dispositivo la proporciona. También controla el permiso de acceso, la compatibilidad y la ausencia de lecturas, y elimina el listener al detener el sensor.

### Manejo de errores

La aplicación presenta mensajes para orientar al usuario ante estas situaciones.

- Permiso de ubicación denegado.
- Servicios de ubicación desactivados.
- Ubicación no disponible o señal insuficiente.
- Tiempo de espera agotado al obtener la posición.
- Permiso del sensor denegado o ausencia de lecturas.
- Contexto web incompatible con el acceso a ubicación.
- Problemas de conexión o carga de las teselas del mapa.

### Cómo probar el módulo

1. Iniciar sesión como prestamista y abrir **Ruta**.
2. Conceder acceso a la ubicación y utilizar el control de centrado o **Datos → Obtener mi ubicación**.
3. Revisar las coordenadas y la precisión, y activar el rastreo desde el mapa.
4. Seleccionar un punto de cobro y ajustar el radio en **Zona** para consultar la proximidad.
5. Abrir **Sensor**, activarlo y mover el dispositivo para observar las lecturas.
6. Detener el sensor y el rastreo al finalizar. Revisar los mensajes al denegar permisos o desactivar la ubicación.

### Archivos principales

| Archivo | Responsabilidad |
| --- | --- |
| [collection-route.component.ts](src/app/admin/collection-route.component.ts) | Mapa, puntos de cobro, zona de referencia y navegación entre paneles. |
| [route-device.service.ts](src/app/admin/route-device.service.ts) | Consulta de posición, rastreo, lecturas del acelerómetro y liberación de recursos. |
| [device-location.ts](src/app/core/device-location.ts) | Preparación de permisos y mensajes de error de ubicación. |
| [collection-location.ts](src/app/core/collection-location.ts) | Distancia Haversine y clasificación de proximidad. |
| [collection-location-editor.component.ts](src/app/perfil/collection-location-editor.component.ts) | Registro y autorización del punto de cobro del cliente. |

## Documentación y entrega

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
- `entrega/documentacion/`: auditoría y carpeta de evidencias.
- `entrega/manifest.json`: identidad y SHA-256 de las APK.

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

## Validación y evidencias de la Unidad 6

El registro de verificación del 15 de diciembre de 2026 documenta análisis estático, 43 pruebas unitarias en 13 archivos, 93 verificaciones PostgreSQL locales y una suite de navegador. El manifiesto de entrega registra la APK 6 y su hash SHA-256.

Las siete capturas aportadas el 17 de diciembre muestran el mapa, la solicitud de permiso de Android, la configuración de un punto fijo, el rastreo activo, las evaluaciones dentro y fuera de la zona y los errores de permiso de ubicación y sensor. Estas imágenes se incorporaron al informe académico preparado para la entrega.

Quedan por incorporar a la entrega las lecturas actuales de latitud, longitud y precisión, las lecturas del acelerómetro autorizado, la evidencia de GPS desactivado o señal insuficiente y el enlace del video demostrativo de 2 a 3 minutos. Las actualizaciones de posición durante el desplazamiento deben mostrarse en la demostración.

Las pruebas automatizadas del navegador utilizan lecturas controladas. Las capturas y el video del dispositivo complementan esas comprobaciones con evidencia del acceso a sus servicios.

## Documentación oficial

- [Capacitor Geolocation · versión 8](https://capacitorjs.com/docs/v8/apis/geolocation)
- [Capacitor Motion · versión 8](https://capacitorjs.com/docs/v8/apis/motion)
- [Leaflet · referencia 1.9.4](https://leafletjs.com/reference-1.9.4.html)

## Base de datos

Las seis migraciones se conservan en orden para reconstrucción y pruebas. Su estado está en `supabase/migrations/estado.json`. Las cinco primeras están registradas remotamente; los efectos de la sexta se comprobaron, aunque fue aplicada manualmente y no figura en el historial remoto. No se reparó ni modificó el esquema ni los datos durante la organización.

Equipo En busca de JSON: Yamely Ovalles, Robinet Rodríguez y Winston Jiménez.

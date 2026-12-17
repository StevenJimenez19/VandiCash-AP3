# Guion de capturas y video — Unidad VI

Equipo **En busca de JSON** · UAPA · Programación de Dispositivos Móviles (NRC 1191) · 12vo trimestre.

Este documento acompaña a la `Guia VandiCash.pdf` y define **exactamente** qué capturas tomar, en qué orden y con qué estado de la app, además del guion del video demostrativo de 2 a 3 minutos. El objetivo es cubrir **todos** los requisitos de la Unidad VI con el menor material posible y en condiciones reproducibles.

## Preparación

- APK a probar: `entrega/APK/APK 6.apk` (Unidad VI con firma de depuración verificada).
- Dispositivo: Android físico (no emulador) con GPS activado por defecto.
- Cuenta de prueba: iniciar sesión como **prestamista** (rol `lender`); la redirección automática lleva a `/admin`.
- Semilla de datos: tener al menos **dos clientes** con punto de cobro autorizado — uno dentro del radio seleccionado y otro fuera (para evidenciar inside/outside).
- Grabar pantalla con `adb shell screenrecord` o la grabadora nativa a 1080×1920 (vertical). Capturas en PNG.
- Guardar todo en `entrega/documentacion/evidencias/` con el prefijo `u6-` y numeración `01..`.

## Capturas requeridas (mínimo 6, meta 9)

| # | Archivo | Pantalla y estado | Qué debe demostrar |
|---|---|---|---|
| 01 | `u6-01-login.png` | Login con correo tipeado | Pantalla única para ambos roles (login unificado) |
| 02 | `u6-02-admin-home.png` | Panel del prestamista tras login | La redirección por rol envió a `/admin`, no a `/prestamo` |
| 03 | `u6-03-ruta-chips.png` | Pestaña Ruta recién abierta | Barra de chips de estado: Conexión / Permiso / GPS / Rastreo / Sensor con puntos de color |
| 04 | `u6-04-ruta-permiso.png` | Diálogo nativo Android pidiendo permiso de ubicación | Requisito #4: manejo de permisos |
| 05 | `u6-05-ruta-mapa.png` | Mapa Leaflet con marcador propio y puntos de cobro visibles | Requisitos #1 y #2: obtención de ubicación + mapa interactivo |
| 06 | `u6-06-ruta-rastreo.png` | Rastreo activo (FAB rojo "detener"), marcador actualizándose | Requisito #3: `watchPosition` |
| 07 | `u6-07-ruta-inside.png` | Overlay flotante **"Dentro de la zona"** en verde, distancia < radio | Requisito #5: geofence con Haversine funcionando |
| 08 | `u6-08-ruta-outside.png` | Overlay **"Fuera de la zona"** en rojo tras alejarse (o cambiar punto) | Mismo requisito, estado opuesto |
| 09 | `u6-09-ruta-sensor.png` | Pestaña Sensor con lecturas X/Y/Z y chip "Movimiento" | Requisito #6: acelerómetro con `@capacitor/motion` |

### Capturas opcionales para cubrir errores

| # | Archivo | Qué forzar | Qué evidencia |
|---|---|---|---|
| 10 | `u6-10-error-permiso-denegado.png` | Rechazar permiso en el diálogo del sistema; recargar Ruta | Chip "Permiso: Denegado" en rojo + banner con mensaje mapeado |
| 11 | `u6-11-error-gps-apagado.png` | Desactivar ubicación en los ajustes de Android; pulsar FAB de rastreo | Chip "GPS: Servicios de ubicación desactivados" + banner de error |
| 12 | `u6-12-error-sin-mapa.png` | Activar modo avión; abrir Ruta | Banner "Sin conexión para descargar el mapa" + puntos y distancias siguen visibles |

## Guion del video (2:00 – 3:00)

Formato: vertical, voz en off breve (una sola persona). Cada bloque indica objetivo, acción y lo que la voz dice.

### Bloque 0 — Portada (0:00 – 0:08)
- **En pantalla:** título fijo "VandiCash · Unidad VI — Geolocalización y sensores" + equipo En busca de JSON.
- **Voz:** "VandiCash, Unidad seis. Integramos geolocalización, mapas y sensores en el panel del prestamista."

### Bloque 1 — Login unificado por rol (0:08 – 0:25)
- **Acción:** abrir la app ya en el login; escribir correo y contraseña del administrador; pulsar entrar.
- **Voz:** "La misma pantalla recibe a prestamistas y clientes. La app identifica el rol y redirige al panel correspondiente."
- **Captura principal:** 01, 02.

### Bloque 2 — Ruta y estado del dispositivo (0:25 – 0:45)
- **Acción:** tocar la pestaña Ruta en la barra inferior; conceder el permiso de ubicación cuando lo pida el sistema.
- **Voz:** "Dentro de la Ruta de cobros, la barra superior resume el estado de red, permiso, GPS, rastreo y sensor."
- **Captura principal:** 03, 04.

### Bloque 3 — Ubicación, mapa y rastreo (0:45 – 1:20)
- **Acción:** mostrar el marcador propio y los puntos de cobro; pulsar el FAB verde de "Iniciar rastreo"; moverse un par de metros para que `watchPosition` emita.
- **Voz:** "Capacitor Geolocation nos da latitud, longitud y precisión. Leaflet con OpenStreetMap dibuja el mapa, el marcador y el círculo de precisión. Con `watchPosition` el seguimiento es continuo."
- **Captura principal:** 05, 06.

### Bloque 4 — Geofencing con Haversine (1:20 – 1:50)
- **Acción:** seleccionar un punto de cobro para fijar la zona; ajustar el radio desde la pestaña Zona; mostrar el overlay verde "Dentro"; caminar o elegir otro punto más lejano hasta ver el overlay rojo "Fuera".
- **Voz:** "La distancia se calcula con la fórmula de Haversine y el estado contempla la precisión del GPS, por lo que el sistema puede reportar dentro, fuera o incierto."
- **Captura principal:** 07, 08.

### Bloque 5 — Sensor de movimiento (1:50 – 2:15)
- **Acción:** ir a la pestaña Sensor, activar el acelerómetro, mover el teléfono para activar "Movimiento" y luego dejarlo quieto para ver "En reposo".
- **Voz:** "Con `@capacitor/motion` leemos los tres ejes del acelerómetro y la app clasifica movimiento y reposo."
- **Captura principal:** 09.

### Bloque 6 — Manejo de errores (2:15 – 2:45)
- **Acción:** negar el permiso de ubicación, desactivar el GPS desde los ajustes rápidos o activar modo avión, y mostrar el banner correspondiente en la Ruta.
- **Voz:** "Cuando el permiso se deniega, el GPS se apaga o no hay señal, la pantalla lo informa sin bloquear la vista, y los puntos ya cargados siguen accesibles."
- **Captura principal:** 10, 11, 12.

### Bloque 7 — Cierre (2:45 – 3:00)
- **En pantalla:** repositorio `github.com/StevenJimenez19/VandiCash-AP3`, rama Admin-prueba, APK 6.
- **Voz:** "Equipo En busca de JSON. Fin de la demostración."

## Lista de chequeo antes de grabar

- [ ] Pulsar `Cerrar sesión` del prestamista y volver a entrar para que el flujo arranque desde login.
- [ ] Confirmar que la cuenta de prueba tiene al menos dos puntos de cobro autorizados en coordenadas con distintas distancias al punto de grabación.
- [ ] Vaciar la cola de sincronización offline (`Ajustes → Sincronización`) para no mostrar banners ajenos a la Unidad VI.
- [ ] Silenciar notificaciones y activar "No molestar" durante la grabación.
- [ ] Verificar que el idioma del sistema esté en español para que el diálogo de permiso aparezca en español.
- [ ] Probar el video completo y tiempo entre 2:00 y 3:00 antes de dar por buena la toma.

## Cómo sube cada captura/video al informe

1. Copiar los archivos a `entrega/documentacion/evidencias/`.
2. Renombrar video: `u6-video-demo.mp4` (≤ 50 MB; si pesa más, recomprimir con `scripts/` o H.264 CRF 28).
3. Añadir cada imagen al informe `.docx` en la sección correspondiente al requisito que cubre, con un pie de 1 línea.
4. Actualizar la tabla de estado en `Guia VandiCash.pdf` marcando los puntos completados con la fecha de la prueba física.

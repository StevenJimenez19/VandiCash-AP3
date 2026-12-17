# VandiCash · Unidad 6

Aplicación de gestión de préstamos y rutas de cobro desarrollada con Ionic, Angular, Capacitor y Supabase.

En la Unidad 6 se trabajó la integración de servicios de localización y sensores del dispositivo en el módulo **Ruta**, para consultar la posición del usuario y su proximidad a puntos de cobro autorizados.

## APK de esta semana

[Descargar APK 6 · Unidad 6](entrega/APK/APK%206.apk)

## Trabajo realizado

- **Ubicación del dispositivo.** Consulta mediante `@capacitor/geolocation` y `getCurrentPosition()`. El panel Datos muestra latitud, longitud, precisión en metros y fecha de la última lectura.
- **Mapa interactivo.** Integración de Leaflet y OpenStreetMap con marcador del usuario, puntos de cobro, círculo de precisión, zoom y centrado.
- **Rastreo continuo.** Uso de `watchPosition()` para actualizar la ubicación y las distancias. El seguimiento puede detenerse con `clearWatch()` y se pausa al pasar la aplicación a un estado inactivo.
- **Geofencing.** Cálculo de distancia con Haversine y evaluación de zonas de 50, 100, 200, 500 y 1.000 metros. La clasificación considera la precisión para mostrar los estados dentro, fuera o incierto.
- **Acelerómetro.** Integración de `@capacitor/motion` para mostrar los ejes X, Y y Z en m/s² e identificar reposo o movimiento.
- **Permisos y errores.** Solicitud de acceso a ubicación y tratamiento de permisos denegados, servicios desactivados, señal insuficiente, tiempo de espera agotado y sensores sin lecturas.
- **Punto de cobro autorizado.** Registro de la ubicación desde el perfil del cliente y autorización para compartirla con el prestamista.

## Uso de la aplicación

1. Instalar la APK 6 en un dispositivo Android e iniciar sesión como prestamista.
2. Abrir **Ruta**, conceder el permiso de ubicación y consultar el panel **Datos**.
3. Iniciar el rastreo desde el mapa para actualizar la posición.
4. Seleccionar un punto de cobro y ajustar el radio en **Zona** para consultar la proximidad.
5. Activar el acelerómetro en **Sensor** y mover el dispositivo para observar las lecturas.
6. Detener el rastreo y el sensor al terminar.

La ubicación requiere autorización del usuario y servicios de localización disponibles. El mapa utiliza conexión a Internet para descargar sus teselas. En el navegador, el acceso a ubicación y movimiento requiere HTTPS o localhost y compatibilidad con los sensores.

## Ejecución del proyecto

Se requiere Node.js 24. Para compilar en Android se utilizan JDK 21 y Android SDK Platform 36.

Configurar `SUPABASE_URL` y `SUPABASE_ANON_KEY` en el entorno local y ejecutar los siguientes comandos.

```powershell
npm.cmd ci
npm.cmd run configure
npm.cmd start
```

Para compilar la aplicación y generar la versión Android se utilizan estos comandos.

```powershell
npm.cmd run build
npm.cmd run android:build
```

## Equipo

**En busca de JSON** · Yamely Ovalles, Robinet Rodríguez y Winston Jiménez.

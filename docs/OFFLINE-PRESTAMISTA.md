# Modo sin conexión del prestamista

En el panel administrativo, **Sincronización** muestra la última cartera descargada, el estado de Supabase y las operaciones guardadas. Deslizar hacia abajo vuelve a consultar la cartera. El menú y el botón **Sincronizar ahora** permiten hacer la misma consulta.

- La cartera guardada incluye clientes, préstamos, cuotas, historial y notificaciones. IndexedDB conserva la copia y la cola por cuenta en el navegador y en el WebView de Android.
- El acceso sin conexión requiere la sesión local de un prestamista verificado y una descarga de las últimas 24 horas. Después se requiere conectividad para volver a verificar la cuenta. Cerrar sesión quita el acceso a la cartera en pantalla y conserva sus operaciones para el siguiente inicio de sesión de la misma cuenta.
- Los cobros pendientes modifican el saldo provisional. Los comprobantes, las cuotas pagadas y los ingresos oficiales se actualizan después de la confirmación en Supabase.
- **Preparar registro** guarda el nombre y el correo. Con conexión, abre **Registros por activar** y completa el alta en Supabase Auth. El cliente confirma su correo. La cola de registros guarda únicamente el nombre y el correo.
- La contraseña de la cuenta y el alta en Auth requieren conexión. Para que el navegador pueda abrir la app con internet desconectado, instala la compilación de producción en un origen HTTPS o ábrela en localhost y espera la primera descarga. El APK incluye los archivos de la aplicación.

## Sincronización y conflictos

La cola conserva el UUID, la cuenta, los datos, la fecha, el estado, los intentos y el último error. El proceso verifica la sesión al reconectar y envía las operaciones en su orden de creación. Un cobro con respuesta interrumpida conserva la misma clave. Supabase confirma el resultado y guarda el recibo de idempotencia en la misma transacción.

Si otro dispositivo cambió el saldo o la ficha de un cliente, la cola se detiene. Abre **Sincronización**, consulta la información actualizada y usa **Revisar y continuar**. El conflicto queda en el historial. Si aún procede, crea una operación con el saldo o los datos vigentes.

## Migración

VandiCash ya tiene aplicada la migración `202612140003_lender_offline.sql`. Las dos migraciones anteriores ya existían en el esquema y quedaron registradas en el historial de la CLI. Para otro proyecto, aplica las tres migraciones en orden con el flujo habitual de `supabase db push`. Cuando vuelvas a abrir el panel conectado, espera el estado **Información sincronizada correctamente** antes de desconectar el dispositivo.

La migración crea los recibos, los registros de clientes por activar y la función que valida y ejecuta las operaciones. La copia de cartera se consulta con una única instantánea de PostgreSQL para que los cobros, sus cuotas y sus asignaciones correspondan al mismo estado.

## Verificación

```powershell
npm.cmd run build
npm.cmd run lint
npm.cmd test -- --watch=false
npm.cmd run test:db
npm.cmd run test:offline
```

La prueba de navegador sirve los archivos de `www` e intercepta Supabase con datos de ensayo. Usa Edge en Windows por defecto y admite `VANDICASH_TEST_BROWSER` para otra instalación de Chromium. La suite PostgreSQL ejecuta las tres migraciones y comprueba los permisos y las transacciones reales con PGlite.

La última ejecución pasó 24 pruebas de Angular y 67 verificaciones PostgreSQL. En navegador se comprobaron los gestos, la reapertura offline, el reintento tras perder una respuesta y la revisión de conflictos. En Supabase también se verificaron dos abonos en cuotas distintas y sus avisos al cliente dentro de una transacción revertida. En un emulador con Android 36 se instaló el APK, se descargó la cartera, se guardó un registro sin internet y se cerró y reabrió la app. La cartera y el registro se mantuvieron disponibles. Al reconectar, Supabase confirmó el registro automáticamente.

En Android, genera el APK tras compilar la web con `npx cap sync android` y `gradlew.bat assembleDebug` desde `android`. Instálalo en un dispositivo o emulador, descarga la cartera, corta la red, cierra y reabre la aplicación, registra abonos en dos cuotas y vuelve a conectar. Comprueba el resultado en **Sincronización** y la cuenta del cliente.

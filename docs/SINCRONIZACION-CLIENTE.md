# Sincronización del simulador y las solicitudes

El simulador anterior guardaba las simulaciones en Ionic Storage bajo `vandicash-ap4-simulaciones` y enviaba los pendientes a `/simulaciones` en un Cloudflare Worker. Ese destino devolvió HTTP 404 al consultarlo. La sincronización vigente usa el cliente Supabase de VandiCash.

Los registros anteriores permanecen en su almacenamiento original. La pantalla muestra cuántos quedaron pendientes en ese dispositivo. Estos registros eran simulaciones. La cola vigente guarda cada operación por cuenta en IndexedDB y conserva su identificador para reintentar. **Guardar simulación** guarda un cálculo. **Enviar solicitud real** prepara una solicitud para el prestamista seleccionado, que podrá aprobarla posteriormente.

## SQL para Supabase

En el proyecto **VandiCash**, abre **SQL Editor**, pega el archivo [202612140004_client_sync.sql](../supabase/migrations/202612140004_client_sync.sql) completo y ejecútalo dentro de una transacción. El proyecto ya tiene las migraciones `001` a `003`. Si administras el proyecto con la CLI, el flujo equivalente es `supabase db push`. Registra la migración en el historial si usas el editor y luego continúas con la CLI.

## Pruebas

Ejecuta `npm run build`, `npm test -- --watch=false`, `npm run test:db` y `npm run test:offline`. Para probar con Brave, establece `VANDICASH_TEST_BROWSER` con la ruta de su ejecutable. El APK usa el mismo servicio. La reapertura completamente offline en el navegador requiere la compilación de producción servida en HTTPS o localhost y una descarga previa.

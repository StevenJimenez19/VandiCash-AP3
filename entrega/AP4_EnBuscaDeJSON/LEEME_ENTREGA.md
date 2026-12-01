# Entrega AP4 · VandiCash

Este ZIP contiene las carpetas `detector_red`, `modo_offline` y `documentacion`, más `ENLACE_GITHUB.txt`. El repositorio enlazado contiene el proyecto completo una vez publicados estos cambios en la rama `master`.

En `detector_red` está el servicio de Capacitor Network y la pantalla donde aparece el indicador. En `modo_offline` están el servicio de persistencia y los archivos que lo integran con Angular. Las capturas incluidas en `documentacion/capturas` son de **Chrome con red emulada**, no de Android. Se validaron cambio de estado, guardado de un registro pendiente y procesamiento automático al reconectar.

**Limitación:** no existe backend. El procesamiento al reconectar mueve registros al historial local de demostración; no hay envío remoto. Tampoco se pudo ejecutar la app en Android en este equipo, pues no se encontró SDK ni emulador. Las capturas de modo avión y el video del equipo deben hacerse en un emulador o dispositivo antes de entregar en Moodle. El guion está en `GUION_VIDEO.md`.

Comandos verificados: `npm run build`, `npx cap add android`, `npx cap sync android`. El manifiesto Android incluye `ACCESS_NETWORK_STATE` e `INTERNET`.

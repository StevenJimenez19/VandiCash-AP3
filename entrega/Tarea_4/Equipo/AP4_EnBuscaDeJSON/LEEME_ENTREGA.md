# Entrega AP4 · VandiCash

Este ZIP contiene las carpetas `detector_red`, `modo_offline` y `documentacion`, más `ENLACE_GITHUB.txt`. El repositorio enlazado contiene el proyecto Ionic completo y el backend de demostración.

En `detector_red` está el servicio de Capacitor Network y la pantalla donde aparece el indicador. En `modo_offline` están el servicio de persistencia y los archivos que lo integran con Angular. `documentacion/capturas/android` contiene capturas del emulador Android: estado en línea, modo avión, guardado con 1 pendiente y reconexión con 0 pendientes y 1 confirmada.

La sincronización usa un Worker de demostración con base D1. La cola solo se vacía tras una respuesta HTTP confirmada; el servicio acepta únicamente simulaciones académicas. El MP4 de demostración se entrega aparte del ZIP.

Comandos verificados: `npm run build`, `npx cap add android`, `npx cap sync android`. El manifiesto Android incluye `ACCESS_NETWORK_STATE` e `INTERNET`.

# Guion AP4 · Equipo «En busca de JSON»

Duración objetivo: **3 minutos**. Archivo: `AP4_EnBuscaDeJSON.mp4`. El equipo registrado en AP3 es **Yamely Ovalles, Robinet Rodríguez y Winston Jiménez**. Deben aparecer los tres; al menos uno habla a cámara. La consigna general menciona cinco integrantes, por lo que conviene confirmar con el docente si el equipo de tres registrado es válido.

## 0:00–0:30 · Presentación

**Video:** aparecen Yamely, Robinet y Winston; Yamely habla a cámara.

**Yamely:** «Somos el equipo En busca de JSON. Desarrollamos VandiCash, una aplicación académica de simulación de préstamos. Esta semana implementamos detección de red y guardado sin conexión.»

## 0:30–1:30 · Detector de red

**Video:** grabación del emulador o teléfono Android. Mostrar el banner «En línea», activar modo avión, esperar «Sin conexión» y desactivarlo. Mantener visible el indicador durante cada cambio.

**Robinet:** «Capacitor Network consulta el estado inicial con `getStatus` y escucha los cambios con `networkStatusChange`. El indicador se actualiza en tiempo real y muestra si la conexión es WiFi o datos móviles.»

## 1:30–3:00 · Guardado y sincronización

**Video:** activar de nuevo modo avión, guardar una simulación, mostrar «Pendientes: 1», cerrar y reabrir la app si el tiempo lo permite, desactivar modo avión y mostrar «Pendientes: 0 · Confirmadas por servidor: 1». Se puede superponer una captura de la fila confirmada en D1.

**Winston:** «Sin conexión, VandiCash guarda la simulación en Ionic Storage. Al reconectar, la cola envía el registro por HTTPS al backend de demostración. Solo se retira de pendientes cuando el servidor confirma su ID. Este ejemplo no crea préstamos ni procesa pagos reales.»

**Cierre en pantalla:** GitHub del proyecto y nombres del equipo. Usar únicamente grabaciones auténticas de los integrantes y de la app Android. Las capturas de navegador ayudan a editar, pero no sustituyen la prueba Android.

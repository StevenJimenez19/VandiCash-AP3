# VandiCash — AP4 Conectividad y Modo Offline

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

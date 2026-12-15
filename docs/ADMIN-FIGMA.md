# Entorno administrativo basado en Figma

Rama de trabajo: `feat/admin-figma`. Fecha de implementación y revisión: 14 de diciembre de 2026.

## Referencia revisada

Se abrió el [prototipo original](https://www.figma.com/proto/kZzmal8uampdoQnBeBjS8b/Untitled--Copy-?node-id=8-1363&p=f&t=sKqZpahndeOZkpCB-0&scaling=min-zoom&content-scaling=fixed&page-id=8%3A57&starting-point-node-id=2005%3A700&show-proto-sidebar=1) en el navegador y se recorrieron las pantallas administrativas y sus interacciones. El lector web no pudo acceder; el navegador sí permitió inspeccionar el canvas y el inventario de pantallas del archivo.

| Referencia de Figma | Implementación |
| --- | --- |
| `2005:700`, acceso del personal | Se conserva el Login unificado de Supabase, según el requisito; no se reproduce el acceso telefónico de demostración. |
| `8:1363`, inicio | Saludo personal, etiqueta de prestamista, tarjeta verde de cobros de hoy, indicadores secundarios, siguiente cobro, acceso a Ruta y resumen financiero. |
| `8:1460`, cartera | Buscador, filtros Todos/Al día/En mora/Inactivos, filas de clientes, estado, saldo y pantalla individual. |
| `8:1576`, detalle del cliente | Balance, contacto, historial, préstamos y registro de cobro desde cualquier cuota. |
| `8:1623`, registro de cobro | Monto, medio de pago, fecha, referencia, aviso de revisión y confirmación previa al registro. |
| `8:1657`, ruta | Agenda real ordenada por vencimiento, categorías de fechas, detalles, contacto y acceso al cobro. |
| `2005:721`, perfil del personal | Identidad, información personal, seguridad, apariencia/configuración, guía, reportes y cierre de sesión. |
| `2013:786`, datos personales | Datos de la cuenta y formulario real para los campos autorizados. |

Se reproducen la disposición móvil, el fondo crema, las superficies blancas, tarjetas redondeadas, verde `#166D53`, etiquetas claras/azules/rojas, iconografía lineal y navegación inferior Inicio/Cartera/Ruta/Perfil. Se conserva la familia tipográfica configurada en VandiCash (Inter con alternativas del sistema); no se obtuvo un archivo de fuente del prototipo, por lo que no se afirma igualdad tipográfica exacta.

Las pantallas adicionales de préstamos, solicitudes, historial, comprobantes, avisos, configuración y reportes utilizan el mismo sistema visual. No se incorporaron los nombres, importes o estados ficticios de Figma. El mapa ilustrativo se sustituye por una agenda verificable; las direcciones reales pueden abrirse en Maps mediante una acción del usuario. No hay posiciones GPS inventadas, optimización de rutas ni geocodificación automática.

## Navegación y datos

`/admin` permanece protegido por el rol `lender`. Las vistas se identifican con `?view=...`; el detalle añade `client`, `loan`, `installment` o `payment`. Estas transiciones conservan el historial de navegación. Las opciones adicionales también están disponibles en el menú lateral, sin añadir más pestañas inferiores.

La nueva página reutiliza la lógica de préstamos y pagos de `ManagementPage`. El entorno del cliente mantiene su ruta y sus componentes. Los indicadores, gráficos, filtros, saldos, cuotas, estados y comprobantes proceden de Supabase. Un fallo no genera registros locales ni sustituye información financiera por ejemplos. Las vistas incluyen carga, error, conexión perdida, estados vacíos y actualización manual.

Las operaciones de pago mantienen la función transaccional `record_payment`, el bloqueo por préstamo, las asignaciones, el control de sobrepagos y las claves idempotentes. Se corrigió el tratamiento de una consulta fallida del comprobante después de confirmar un pago: el formulario deja de permitir reenviar ese importe como una operación nueva. Los UUID se generan con `crypto.getRandomValues`, compatible con el HTTP de pruebas en la red local.

Los comprobantes muestran las asignaciones a cada cuota y permiten descarga como texto. No son documentos bancarios ni fiscales. La app no procesa transferencias: registra dinero que el prestamista confirma haber recibido.

## Migración

Nueva migración: `supabase/migrations/202612140002_admin_workspace.sql`.

- Añade tasa, meses, frecuencia predeterminados y tema visual a `settings`.
- Añade la función `update_lender_settings`, restringida al propio prestamista activo y con auditoría.
- Genera notificaciones del prestamista al recibir solicitudes reales.
- Amplía los avisos de vencimiento para que cada prestamista consulte los correspondientes a su cartera, conservando RLS.

La migración se ejecutó correctamente en el proyecto VandiCash (`vfgjvhisgucodreslkgo`) mediante SQL Editor, dentro de una transacción. Se comprobó por la API que la cuenta Prueba conserva `role=lender`, que todas las consultas del panel responden y que existe su fila de preferencias. No se crearon préstamos o pagos remotos de prueba.

No volver a ejecutar esta migración en ese proyecto. Si se vincula la CLI, revisar el esquema y sincronizar el historial manual mediante `supabase migration repair --status applied 202612140002`; la primera migración también fue aplicada manualmente. En un proyecto nuevo se aplican las dos migraciones en orden mediante `supabase db push`.

## Ejecutar y comprobar

La configuración pública existente sigue funcionando. No se necesitan credenciales nuevas:

```powershell
npm.cmd ci
npm.cmd run configure
npm.cmd start -- --port 3000
```

Entrar en `http://localhost:3000` con una cuenta de prestamista. Para acceso desde un teléfono conectado al mismo Wi-Fi, iniciar Angular con `--host IP_WIFI_DEL_PC --port 8100` y usar `http://IP_WIFI_DEL_PC:8100/login`. La IP puede cambiar al reconectar. No se debe abrir el servidor de desarrollo a Internet.

```powershell
npm.cmd run build
npm.cmd run lint
npm.cmd test -- --watch=false
npm.cmd run test:db
```

## Resultados y alcance

- Compilación de producción y lint correctos. Se conservan avisos anteriores de Browserslist, tamaño del SCSS del simulador y `localforage` CommonJS.
- 16 pruebas de Angular: cálculo, gestos, Bluetooth, filtros administrativos, navegación, validaciones, UUID, asignaciones y pago confirmado con fallo posterior de lectura.
- 38 verificaciones PostgreSQL: roles, aislamiento RLS, cuotas, abonos, reintentos, cierre, auditoría, avisos y preferencias privadas.
- Login real de Prueba y redirección al panel, sesión persistente al recargar, lectura de la cartera real y navegación comprobados en navegador.
- Revisión visual de Inicio, Cartera, Ruta y Perfil en escritorio y en vista responsive de 400 píxeles de ancho. No se observaron desplazamientos horizontales en esas vistas.

No se ha probado este rediseño en un APK instalado ni en un teléfono físico. La cartera real está vacía: no se afirma haber validado un ciclo financiero remoto completo con clientes reales. Ese ciclo sí está cubierto en PostgreSQL embebido y sus controles del frontend tienen pruebas automatizadas. No hay geolocalización, push ni cron nuevos; los avisos de vencimiento se actualizan al consultar.

## Archivos de esta etapa

| Creados | Función |
| --- | --- |
| `src/app/admin/admin.page.ts`, `.html`, `.scss` | Entorno administrativo, navegación, validaciones, vistas y estilo del componente. |
| `src/app/admin/admin.page.spec.ts` | Pruebas de navegación, filtros, pagos y asignaciones. |
| `src/theme/admin.scss` | Sistema visual limitado a `app-admin`, sin alterar el cliente ni los presupuestos de compilación. |
| `src/app/core/admin-tools.ts` | Preferencias, estados y UUID criptográficos para la red local. |
| `supabase/migrations/202612140002_admin_workspace.sql` | Preferencias y eventos administrativos. |
| `docs/ADMIN-FIGMA.md` | Referencia visual, implementación, configuración y resultados. |

| Modificados | Cambio |
| --- | --- |
| `src/app/app-routing.module.ts` | Nueva página bajo la ruta administrativa protegida. |
| `src/app/app.component.ts`, `.html` | Menú administrativo y nombre real del prestamista. |
| `src/app/core/lending.service.ts` | Orden por la clave real de preferencias y paginación determinista de asignaciones. |
| `src/app/management/management.page.ts` | Reutilización, actualización de vistas asíncronas y tratamiento seguro del pago confirmado. |
| `src/global.scss` | Carga del sistema visual administrativo mediante Sass `@use`. |
| `scripts/test-database.mjs` | Segunda migración y verificaciones de avisos y preferencias. |
| `README.md` | Acceso a la documentación del rediseño. |

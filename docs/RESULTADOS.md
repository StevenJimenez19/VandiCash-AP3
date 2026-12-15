# Estado de la implementación

## Pruebas de cliente y prestamista — 14 de diciembre de 2026

Ejecutadas en la rama `feat/admin-figma`. Se creó y confirmó la cuenta `yamelymercedeso+vandicash-cliente@gmail.com` como **Cliente de prueba** y se asoció a la cartera del prestamista **Prueba**.

| Comprobación | Resultado |
| --- | --- |
| `npm.cmd run build` | Compilación de producción correcta. |
| `npm.cmd run lint` y `git diff --check` | Correctos. |
| `npm.cmd test -- --watch=false` | 20 pruebas pasaron en 6 archivos. Incluyen acceso administrativo del prestamista, redirección del cliente a sus préstamos y bloqueo cuando no se puede validar la sesión. |
| `npm.cmd run test:db` | 46 verificaciones pasaron en PostgreSQL local. |
| `node scripts/check-supabase.mjs` | Auth remoto respondió con confirmación de correo requerida. Los intentos de consultar perfiles y préstamos sin sesión devolvieron HTTP 401. |
| `node scripts/test-supabase-client.mjs --run-fixtures` | Siete etapas pasaron en Supabase remoto con sesiones reales del cliente y del prestamista. |

El escenario local aprueba una solicitud de RD$1,000, genera tres cuotas por un total de RD$1,100 y aplica un abono de RD$50 a la segunda cuota. Repetir ese abono con la misma clave devuelve el mismo pago. Un pago posterior de RD$1,050 deja el préstamo finalizado y con saldo cero. El cliente puede consultar ambos pagos y la asignación del primer comprobante a la segunda cuota. Otra cuenta no puede ver esa asignación. Una segunda solicitud rechazada deja un aviso al cliente y no genera deuda.

El recorrido remoto aprobó una solicitud ficticia de RD$100 y rechazó otra de RD$50. Se crearon cuatro cuotas quincenales que suman RD$110. Se verificaron las fechas de vencimiento y el aviso de atraso. Un abono de RD$10 se aplicó a la cuota 2. Reintentar el mismo abono mantuvo el mismo comprobante y la API rechazó el sobrepago. El pago final ficticio de RD$100 dejó las cuatro cuotas pagadas. El cliente pudo consultar el historial de dos pagos y los avisos de aprobación, rechazo, pago y cierre. También se comprobó que su sesión no puede vincular clientes ni registrar cobros.

El préstamo y los pagos ficticios del recorrido remoto quedaron en la cartera de **Prueba**, con referencias `QA-2EE8C609`. El saldo final es RD$0. Este recorrido se verificó por la API que consume la app. No se verificó el APK en un dispositivo físico durante esta ejecución.

El script usa `VANDICASH_QA_CLIENT_EMAIL`, `VANDICASH_QA_CLIENT_PASSWORD`, `VANDICASH_QA_LENDER_EMAIL` y `VANDICASH_QA_LENDER_PASSWORD` del entorno. Sin `--run-fixtures`, comprueba ambas sesiones, la relación de cartera y los permisos, sin crear préstamos ni pagos. La opción de escritura exige un cliente identificado como **Cliente de prueba**, sin solicitudes previas, y un prestamista sin préstamos en su cartera.

Fecha: 14 de diciembre de 2026. Rama: `feat/supabase-lending`.

## Verificaciones ejecutadas

| Verificación | Resultado |
| --- | --- |
| `npm run build` (producción) | Correcto. Plantillas Angular y TypeScript compilados. |
| `npm test -- --watch=false` | 4 archivos, 9 pruebas correctas. |
| `npm run lint` | Correcto. |
| `npm run test:db` | 30 verificaciones correctas sobre PostgreSQL embebido. |
| `git diff --check` | Sin errores de whitespace. |

El build conserva avisos por navegadores antiguos de Browserslist, el tamaño del SCSS del simulador y `localforage` CommonJS. Las primeras ejecuciones dentro del sandbox no pudieron leer directorios que necesita Angular; la compilación se verificó con los permisos adecuados. El mock anterior de Capacitor impedía ejecutar las pruebas de Bluetooth: ahora se usa un token de inyección de Angular para probar los controles.

Las pruebas PostgreSQL aplican la migración completa y comprueban: rol cliente aunque el registro suministre metadatos de administrador, asociación por prestamista, imposibilidad de autoasignar rol, solicitud real, imposibilidad de aprobarla desde el cliente, generación y suma de cuotas, fechas de final de mes, aprobación única, abono a una cuota diferente a la primera, reintento idempotente, rechazo de clave reutilizada con otro importe, sobrepago sin efectos parciales, aislamiento entre clientes y entre prestamistas, consulta por el propietario, bloqueo de escrituras financieras del cliente, reparto de un pago sobre cuotas restantes, cierre automático, igualdad entre pagos y asignaciones, auditoría, avisos y bloqueo de cuenta inactiva.

Las pruebas automatizadas de PostgreSQL usan PGlite. Después se aplicó la migración en el proyecto Supabase VandiCash (`vfgjvhisgucodreslkgo`) y se verificaron 10 tablas, 10 con RLS y 12 políticas. `node scripts/check-supabase.mjs` comprobó Auth remoto (correo habilitado y confirmación requerida) y que PostgREST deniega consultas sin sesión a perfiles y préstamos (HTTP 401, código 42501). La configuración pública de la app quedó generada y la pantalla de acceso se abrió en `http://localhost:3000/login`.

No se han verificado aún: correos de confirmación/recuperación, login y operaciones con cuentas reales de ambos roles, acciones simultáneas desde sesiones remotas, despliegue web ni compilación/instalación del APK. Falta el registro del propietario y la asignación del primer prestamista. Ver pasos y limitaciones en [SUPABASE.md](SUPABASE.md).

## Archivos y responsabilidades

| Archivos creados | Responsabilidad |
| --- | --- |
| `supabase/migrations/202612140001_lending.sql` | Esquema, índices, permisos, RLS, perfiles, RPC financieras, auditoría y avisos. |
| `src/app/core/models.ts`, `models.spec.ts` | Modelos, calendario de cálculo en centavos, fechas y pruebas. |
| `src/app/core/supabase.service.ts` | SDK configurado y registro mediante sesión secundaria. |
| `src/app/core/auth.service.ts`, `auth.guard.ts` | Autenticación, recuperación, roles, persistencia y rutas protegidas. |
| `src/app/core/lending.service.ts` | Lecturas paginadas, solicitudes, RPC y avisos. |
| `src/app/core/financial-gestures.directive.ts`, `financial-gestures.directive.spec.ts` | Long press y pinch sobre datos reales y sus pruebas. |
| `src/app/management/management.page.ts`, `.html`, `.scss` | Administración y consulta del cliente, calendario, pagos, comprobantes y reportes. |
| `src/environments/supabase.config.ts` | Configuración pública compartida, vacía hasta vincular el proyecto. |
| `.env.example`, `scripts/configure-supabase.mjs` | Ejemplo sin credenciales privadas y generación de configuración. |
| `scripts/test-database.mjs` | Pruebas de la migración y seguridad con PostgreSQL embebido. |
| `scripts/check-supabase.mjs` | Comprobación remota de Auth y bloqueo de consultas sin sesión. |
| `docs/SUPABASE.md`, `docs/RESULTADOS.md` | Auditoría, configuración, primer administrador, operación y resultados. |

| Archivos modificados | Cambio |
| --- | --- |
| `package.json`, `package-lock.json` | SDK Supabase, PGlite para pruebas y scripts de configuración/pruebas SQL. |
| `.gitignore` | Exclusión de `.env` y `.env.local`. |
| `README.md` | Acceso a documentación actual y conservación del historial académico. |
| `src/environments/environment.ts`, `environment.prod.ts` | Configuración Supabase conservando Cloudflare para simulaciones. |
| `src/app/app-routing.module.ts` | Rutas protegidas y panel administrativo. |
| `src/app/app.component.ts`, `.html` | Menú según sesión/rol y cierre de sesión real. |
| `src/app/login/login.page.ts`, `.html` | Login, registro y recuperación reales sin credenciales precargadas. |
| `src/app/home/home.page.ts`, `.html`, `.spec.ts` | Solicitudes reales separadas de simulaciones y adaptación de pruebas Bluetooth. |
| `src/app/bluetooth-share.ts` | Token inyectable conservando el plugin nativo. |
| `src/app/perfil/perfil.module.ts`, `perfil.page.ts`, `.html` | Datos personales, contraseña y cierre de sesión. |
| `src/app/avisos/avisos.page.ts`, `.html` | Eventos de base de datos y lectura persistente. |

Se eliminaron los seis archivos de `src/app/prestamo/` (página, plantilla, estilos, módulo, rutas y pruebas antiguas). Sus datos y comprobante simulados se sustituyeron por `management/`; sus gestos se adaptaron a las directivas compartidas. El SVG de ejemplo se conserva como recurso histórico sin uso en la aplicación.

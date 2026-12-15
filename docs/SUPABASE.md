# VandiCash: configuración y operación

La implementación se encuentra en `feat/supabase-lending`. El 14 de diciembre de 2026 se aplicó la migración mediante SQL Editor al proyecto remoto VandiCash (`vfgjvhisgucodreslkgo`), separado del proyecto de la librería. Se verificaron 10 tablas, todas con RLS habilitado, y 12 políticas. La app quedó configurada con su URL y clave publicable.

Para esta sesión local se usa `npm.cmd start -- --port 3000` y `http://localhost:3000/login`, coincidiendo con el Site URL existente del proyecto. No se modificaron las opciones de autenticación. La confirmación del correo permanece habilitada. Falta que el propietario registre y confirme su cuenta para asignarle el rol de prestamista.

La ejecución manual del SQL no registra por sí sola una versión en el historial de la CLI. **No volver a ejecutar la migración inicial en este proyecto.** Si se vincula la CLI posteriormente, comprobar primero el esquema y marcar `202612140001` como aplicada con `supabase migration repair --status applied 202612140001` antes de usar `supabase db push` para migraciones nuevas.

## Auditoría de la versión anterior

Angular 21, Ionic 9 y Capacitor 8; módulos diferidos y estilos globales verdes y crema. El acceso anterior solo comprobaba campos con credenciales precargadas. Perfil, avisos, préstamo y comprobante contenían datos fijos. El simulador calcula interés fijo del 10 % sobre todo el capital, sin interés compuesto. Ionic Storage mantiene simulaciones; Network detecta conectividad; Cloudflare Worker y D1 reciben exclusivamente simulaciones sin información personal; Bluetooth intercambia simulaciones entre teléfonos.

Se conserva el cálculo del simulador, conectividad, almacenamiento y backend académico, sin reutilizarlos para obligaciones financieras. Las pantallas antiguas de préstamo se sustituyen por `management/`; long press consulta cuotas reales, pinch amplía comprobantes, pull-to-refresh consulta datos y swipe marca avisos como leídos. Las carpetas `entrega/` son archivos históricos y no forman parte del código compilado.

## Crear la base de datos

1. Crear un proyecto vacío en una organización de Supabase. Elegir el plan y región; guardar la contraseña de PostgreSQL en un gestor privado. No introducirla en la app.
2. Aplicar `supabase/migrations/202612140001_lending.sql` con el SQL Editor, o vincular la CLI oficial y ejecutar `supabase db push`. La migración se aplica una sola vez y crea tablas, índices, triggers, RLS y funciones.
3. En Authentication, habilitar correo y contraseña, confirmación del correo y una longitud mínima de contraseña de 8 caracteres. Configurar Site URL y Redirect URLs para el origen web utilizado y `/login`. La recuperación vuelve al formulario y permite guardar la contraseña nueva.
4. Configurar un proveedor SMTP para correos en producción. El servicio de correo predeterminado puede limitar registros, confirmaciones y recuperación.
5. Para Android, abrir enlaces de confirmación/recuperación en la URL web configurada. El inicio de sesión nativo usa las mismas cuentas. La asociación de enlaces directamente al APK requiere configurar App Links en dominio y manifiesto; todavía no se implementó.

Las tablas son `profiles`, `lender_clients`, `loan_requests`, `loans`, `installments`, `payments`, `payment_allocations`, `notifications`, `audit_logs` y `settings`. Las cuentas antiguas de Auth reciben un perfil de cliente. El trigger ignora cualquier rol en los metadatos del usuario.

## Configurar y ejecutar

```powershell
npm.cmd ci
Copy-Item .env.example .env
# Completar SUPABASE_URL y SUPABASE_ANON_KEY con Project URL y clave pública.
npm.cmd run configure
npm.cmd start
```

Usar la dirección que imprima Angular (normalmente `http://localhost:4200`). La app no inicia sesiones simuladas si falta la configuración. `npm run configure` genera `src/environments/supabase.config.ts`, compartido entre desarrollo y producción. `.env` está ignorado por Git. Este archivo generado solo debe contener URL y clave pública anon/publishable, que serán visibles en el bundle. El generador rechaza claves secret y service_role. Nunca usar claves privadas en el frontend.

```powershell
npm.cmd run build
npm.cmd test -- --watch=false
npm.cmd run lint
npm.cmd run test:db
```

## Primer administrador

Registrar y confirmar la cuenta mediante el formulario normal. Desde el SQL Editor de Supabase, con acceso administrativo, verificar primero el UUID y correo:

```sql
select id, email, email_confirmed_at from auth.users where email = 'CORREO_DEL_PRESTAMISTA';
-- Sustituir el UUID únicamente tras comprobar la cuenta y su correo.
update public.profiles set role = 'lender', active = true
where id = 'UUID_VERIFICADO'::uuid;
insert into public.settings(lender_id) values ('UUID_VERIFICADO'::uuid)
on conflict do nothing;
```

Volver a entrar en la app. Nadie puede cambiar roles mediante el frontend. Para desactivar globalmente una cuenta, un operador de confianza ejecuta `update public.profiles set active=false where id='UUID'`; las políticas impiden nuevas lecturas financieras y operaciones. Desactivar desde Clientes afecta la relación con ese prestamista y conserva el acceso del cliente a su historial; también conserva operaciones de cobro de deudas existentes.

## Flujo de operación

El cliente puede registrarse o el prestamista registrar una cuenta nueva desde Clientes usando una sesión Auth secundaria, sin reemplazar la sesión administrativa. Debe confirmar el correo. Si ya tiene cuenta, comunica su UUID desde Mi perfil y el prestamista lo asocia. No existe un buscador global de personas o correos que exponga otras cuentas. Si falla la asociación después de crear una cuenta, su UUID queda en el formulario para reintentar; no hay transacción única entre Auth y PostgreSQL.

El cliente simula sin crear deuda, elige un prestamista asociado y envía una solicitud. El prestamista revisa y confirma capital, interés total, meses, frecuencia y fecha inicial; la aprobación y el calendario se crean en una transacción. También puede otorgar directamente. Las condiciones confirmadas son inmutables para usuarios de la aplicación. Una solicitud rechazada no genera préstamo. No se permite borrar clientes ni transacciones desde la app.

El interés es fijo sobre el capital inicial para todo el plazo. Las cuotas distribuyen capital e interés en centavos usando truncamiento; la última absorbe el residuo. Mensual usa meses calendario anclados a la fecha inicial (31 enero → 28/29 febrero → 31 marzo). Quincenal usa intervalos de 15 días, dos cuotas por mes de plazo. La primera cuota vence después de un período. No se agregan moras o comisiones automáticas.

El prestamista registra pagos efectivamente recibidos, sin pasarela bancaria. Puede elegir cualquier cuota o distribuir el pago en orden. Cada asignación paga primero el interés pendiente de esa cuota y después su capital. PostgreSQL bloquea el préstamo, valida importes y saldos, inserta pago y asignaciones, actualiza las cuotas, finaliza si corresponde y genera avisos/auditoría dentro de la misma transacción. La clave de idempotencia evita duplicar un reintento. Las referencias no vacías son únicas por prestamista y obligatorias para transferencias. Un resultado incierto por desconexión conserva localmente el intento por usuario; al volver se reintenta con los mismos datos y clave. Esto no confirma el pago ni altera saldos locales.

La agenda usa `America/Santo_Domingo`. Los reportes de ingresos filtran por fecha del pago en esa zona; los saldos de deuda son actuales y se filtran por vencimiento, no son cortes históricos. Los comprobantes se generan desde registros confirmados y se pueden descargar como texto; no son comprobantes fiscales o bancarios. No se almacenan documentos en un bucket porque no se requieren archivos adjuntos en esta etapa.

Los avisos de aprobación, rechazo, pago y finalización se crean en las operaciones SQL. Los avisos de próximos vencimientos y atrasos se generan al abrir/actualizar Avisos y son idempotentes; no hay servicio push ni cron remoto configurado. Las consultas se actualizan al entrar en pantallas y mediante Actualizar; no se requiere Realtime para consistencia de escrituras. Las listas se paginan para evitar el límite predeterminado de 1000 filas de PostgREST.

## Seguridad

RLS aísla clientes y prestamistas. No hay escrituras directas sobre préstamos, cuotas, pagos o asignaciones. Los perfiles solo se modifican mediante funciones que limitan los campos; el prestamista edita nombre, teléfono y dirección de sus clientes activos, y únicamente puede asignar la identificación si estaba vacía. El usuario no controla roles ni estados financieros. Todas las funciones con privilegios elevados usan `search_path` fijo y validación del actor. Los grants se limitan a authenticated; las funciones de trigger no son accesibles por RPC.

El SQL de la migración revoca privilegios en el esquema público para establecer permisos explícitos. Debe aplicarse a un proyecto vacío; si se reutiliza uno con otras aplicaciones, revisar esas revocaciones antes de migrar. No hay eliminación de datos preexistentes.

## Android

```powershell
npm.cmd run build
npx.cmd cap sync android
Set-Location android
.\gradlew.bat assembleDebug
```

Requiere Android SDK y JDK compatibles con el proyecto. Probar en dispositivo: login de ambos roles, solicitudes, cobros, recuperar conexión y Bluetooth entre dos teléfonos. No reemplazar el APK de `entrega/` por uno no verificado.

## Verificación y pendientes

Las pruebas PostgreSQL usan PGlite con roles y `auth.uid()` equivalentes a las reclamaciones de JWT; ejecutan la migración real. No sustituyen una prueba de Auth, correo, PostgREST o concurrencia con un servidor Supabase. Las pruebas de Angular comprueban el cálculo de centavos, filtros, gestos y controles Bluetooth; el build verifica las plantillas.

Completado en remoto: proyecto creado por el propietario, migración aplicada, URL y clave publicable configuradas, respuesta de Auth comprobada y acceso sin sesión a perfiles/préstamos rechazado (HTTP 401, SQLSTATE 42501). Verificación reproducible: `node scripts/check-supabase.mjs` con acceso a la red.

Pendiente: registro y confirmación de la cuenta del propietario, asignación del primer prestamista, Auth real con ambos roles (recuperación y persistencia) y flujo completo de solicitudes y pagos entre sesiones. Pendiente en dispositivos: compilación e instalación del APK, enlaces nativos de recuperación y prueba de Bluetooth. No se configuraron cron, push, SMTP ni despliegue público web. No se afirma que estas verificaciones se hayan completado.

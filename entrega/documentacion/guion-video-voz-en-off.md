# Guion del video — Voz en off

Equipo **En busca de JSON** · UAPA · Programación de Dispositivos Móviles (NRC 1191) · 12vo trimestre · Unidad VI.

Documento listo para leer durante la grabación. Para la preparación del dispositivo, las capturas asociadas y la lista de chequeo previa, ver [`guion-capturas-video.md`](guion-capturas-video.md).

**Duración objetivo:** 2:30 min (±15 s). **Velocidad de locución sugerida:** ~160 palabras por minuto, natural, sin prisa.

---

## Tabla de locución

| Tiempo | En pantalla | Voz en off (leer textualmente) |
|---|---|---|
| **0:00 – 0:08** | Portada estática: logotipo **vandi**cash, título "Unidad VI — Geolocalización y sensores", nombres del equipo | "Vandi Cash. Unidad seis: geolocalización, mapas y sensores en una aplicación de cobros a domicilio." |
| **0:08 – 0:25** | Pantalla de login; el dedo escribe el correo y la contraseña del prestamista; se pulsa **Entrar**; aparece el panel del administrador | "Entramos por una pantalla única para los dos tipos de cuenta. La aplicación identifica el rol y nos lleva al panel que corresponde. En este caso, el del prestamista." |
| **0:25 – 0:45** | Se toca la pestaña **Ruta** en la barra inferior; aparece el diálogo nativo de permiso de ubicación; se concede; arriba se ven los cinco chips de estado con sus puntos de color | "En la Ruta de cobros tenemos arriba un resumen rápido del estado del dispositivo: la conexión a internet, el permiso de ubicación, el GPS, el rastreo y el sensor de movimiento. Cada chip cambia de color según lo que ocurre." |
| **0:45 – 1:20** | El mapa ya cargado con el marcador propio y los puntos de cobro; se pulsa el botón redondo verde de **iniciar rastreo**; el marcador se actualiza mientras la persona se mueve unos pasos | "El mapa está hecho con Leaflet sobre Open Street Map. Nuestra ubicación aparece con un círculo que representa la precisión del GPS. Al pulsar rastreo, el botón cambia a rojo y la posición se actualiza en vivo, de forma continua." |
| **1:20 – 1:50** | Se toca un punto de cobro para fijar la zona; aparece el overlay flotante encima del mapa con el texto **Dentro de la zona** y el borde verde; luego se cambia a un punto más lejano y el overlay pasa a **Fuera de la zona** con borde rojo | "Para saber si estamos cerca del cliente a cobrar, calculamos la distancia entre el teléfono y el punto de cobro con la fórmula de Haversine. El resultado se compara con el radio de la zona y la aplicación nos dice si estamos dentro, fuera o si la precisión del GPS no permite decidirlo con seguridad." |
| **1:50 – 2:15** | Se toca la pestaña **Sensor**; se pulsa **Activar sensor**; se mueve el teléfono en el aire; el chip superior cambia a **Movimiento**; los valores X, Y, Z se actualizan en vivo; después se deja quieto el teléfono y el chip pasa a **En reposo** | "El acelerómetro nos da las tres componentes del movimiento. La aplicación filtra las lecturas y decide en vivo si el teléfono está en movimiento o en reposo. Útil, por ejemplo, para registrar cuándo el prestamista está desplazándose entre cobros." |
| **2:15 – 2:45** | Tres escenas breves en sucesión rápida: (1) se niega el permiso y aparece el chip rojo **Permiso: Denegado** con mensaje debajo; (2) se desactiva la ubicación en los ajustes y aparece el chip **GPS desactivado**; (3) se activa el modo avión y aparece el aviso **Sin conexión para descargar el mapa** | "La aplicación también se comporta bien cuando algo falla. Si el usuario niega el permiso, si el GPS está apagado, o si se pierde la conexión, la pantalla lo informa de inmediato sin bloquear el resto de la ruta. Los puntos ya cargados siguen disponibles y las distancias se siguen calculando." |
| **2:45 – 3:00** | Cierre con texto fijo: repositorio en GitHub, nombre del equipo y matrículas | "Equipo En busca de JSON. Yamely Ovalles, Robinet Rodríguez y Winston Jiménez. Gracias por ver la demostración." |

---

## Consejos para la grabación

- **Antes de cada bloque, respira.** Un silencio corto de medio segundo entre bloques se perdona; un atropellamiento de palabras no.
- **Lee de corrido todo el bloque.** Si te equivocas, no cortes — termina el bloque, haz una pausa y repite el bloque completo. Luego se edita en el mp4.
- **Mantén el teléfono en vertical** y procura que la mano no tape los chips de estado ni el overlay.
- **No te pegues demasiado al tiempo exacto** de cada bloque. Lo importante es que el total quede entre **2:00 y 3:00**. Los márgenes de la tabla son referencia.
- **Escena de errores (bloque 6):** sal de la pantalla antes de activar modo avión en la barra de estado, para que no se vea la cortina de notificaciones en la toma.

## Si hay que recortar a 2:00 min

Prioridad para dejar fuera, de primero a último:

1. Bloque 6 (manejo de errores): se pueden mostrar solo dos de las tres escenas, o cortar el texto a "La aplicación también se comporta bien cuando algo falla. Si el permiso se niega, el GPS se apaga o se pierde la conexión, la pantalla lo informa sin bloquear el resto."
2. Bloque 2 (chips de estado): comprimir a "Arriba vemos el estado del dispositivo. Cada chip cambia de color según el permiso, el GPS y el sensor."
3. Portada (bloque 0): dejar tarjeta fija 4 segundos sin voz.

## Si sobra tiempo (no pasarse de 3:00)

- Mantener encuadrado el overlay de proximidad unos segundos extra mientras cambia de dentro a fuera.
- Mostrar también la pestaña **Datos** con latitud, longitud y precisión en texto.

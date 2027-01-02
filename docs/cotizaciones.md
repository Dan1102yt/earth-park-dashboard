# Cotizaciones y Precios

## Primera vez (Supabase → SQL Editor)

1. Corre `base-de-datos/08_precios_y_cotizaciones.sql` (crea las tablas).
2. Corre `privado/08_datos_iniciales.sql` (actividades, costos, descuentos e itinerarios). Este archivo solo está en el PC: no se sube a GitHub.
3. Corre `base-de-datos/10_bucket_imagenes_pdf.sql` (deja subir logos PNG, fotos y los PDF).
4. Corre `base-de-datos/09_datos_empresa.sql` y luego `privado/09_datos_empresa.sql` (medios de pago y redes que salen en la propuesta).
5. Corre `base-de-datos/14_habitaciones_y_postvisita.sql` (habitaciones y noches en cada cotización, el canal "Voz a voz" y el plan Noche con desayuno). Se puede correr antes de publicar la app: la versión anterior sigue funcionando.

## Cómo se usa

- **Precios → Empresa**: cuentas de pago, redes y correo, y los logos de cada plataforma (se suben ahí; mientras tanto sale un ícono genérico).
- **Precios**: aquí se cambian precios y costos de cada actividad, el itinerario y las fotos por defecto de cada plan, y los descuentos. Es la fuente única.
- **Cotizaciones → Nueva**: eliges el plan, las fechas y quiénes vienen (adultos, niños de 5+ y menores de 5, que no pagan). Puedes quitar o agregar actividades por día, cambiar el precio solo para esa cotización, elegir fotos (web, Drive o subidas) y editar el saludo.
- **PDF**: guarda la cotización, descarga la propuesta y deja una copia en Supabase Storage (`videos/cotizaciones/`) para enviarla por WhatsApp.
- **Numeración**: las cotizaciones nuevas siguen desde la 169 (`ULTIMO_NUMERO_EXTERNO` en `calculo.js`). Una cotización subida en PDF conserva su número si está libre. Lo pone el panel al guardar; si algo más crea cotizaciones (el agente de WhatsApp), debe usar la misma regla.
- **Celebración**: agrega un cumpleaños o aniversario con su tarjeta, su foto y su precio aparte.
- **Recorridos a elección**: dos o tres opciones con foto entre las que el cliente elige.
- **Textos de la propuesta**: título de la portada, qué incluye, plazo para confirmar y cambio de fecha. Lo que dejes vacío se llena solo. Cambio de fecha: si faltan 7 días o menos para la llegada no se puede cambiar; si faltan más, la regla normal (`propuesta.js`).
- **Subir PDF**: sube una cotización hecha por fuera (máximo 15 MB). La IA la lee y abre una cotización llena para revisarla; nada se guarda hasta que tocas Guardar. El total es el del PDF, en una sola línea, y las actividades entran con precio 0 y el costo del catálogo. El PDF original es el que se comparte por WhatsApp, salvo que toques "Usar el del panel".
- Todo esto se guarda en `cotizaciones.cliente.propuesta` y en `items`/`fotos`: no necesita SQL nuevo.
- **Habitaciones**: en los planes con noche (2D1N, 3D2N y Noche con desayuno) eliges qué habitación toma cada grupo, cuántos pagan y cuántos menores de 5 vienen. La app avisa si una habitación ya está ocupada esas noches o si se pasa de la capacidad.
- **Noche con desayuno**: plan solo de hospedaje. Se cobra por habitación y por noche (no por persona) y el PDF muestra las habitaciones, "desayuno incluido" y la hora de llegada (3 p. m.) y de salida (1 p. m.).
- Estados: Borrador → Aprobada → Enviada → Reservada (o Descartada). El agente de WhatsApp creará borradores con `origen = whatsapp` para que ustedes los aprueben.

## Toda reserva nace de una cotización

- Ya no existe "Nueva reserva". En **Reservas**, el botón **Nueva cotización** abre una cotización en blanco.
- Cuando el cliente confirma, en la cotización tocas **Reservó**: pide el anticipo, la cuenta donde llegó y el canal, y crea la reserva con el mismo total de la cotización. La reserva queda con la nota "Desde cotización N° x".
- Si la cotización cambia después (más personas, otra habitación), tocas **Actualizar la reserva**: muestra qué cambia y conserva los pagos, las cenas, las notas y la postvisita.
- Para corregir un dato suelto de la reserva (teléfono, canal, notas, fechas) usa **Editar** en el detalle de la reserva.
- Los totales de las reservas y cotizaciones ya guardadas no se recalculan.

## Habitaciones de la reserva y lista de entrega

En el detalle de cada reserva con noche (y en **Hospedaje → Reservas con hospedaje**):

- **Asignar habitaciones**: eliges cuáles se ocupan y cuántas personas van en cada una. Avisa si se pasa la capacidad, si queda gente sin habitación o si ya está ocupada.
- **Lista de entrega**: toca una habitación. En *Check in* chuleas lo que se entrega; en *Check out*, cada ítem queda como *Recibido* o *Falta*. Puedes cambiar cantidades, anotar novedades y agregar ítems. Las cantidades de ropa de cama y toallas de cuerpo son una sugerencia según las camas y las personas.
- Cada toque se guarda en la nube. Si dos personas marcan la misma reserva a la vez desde equipos distintos, gana lo último que se guarde: que la llene una sola persona.

## Habitaciones y tarifas (`src/configuracion/habitacionesConfig.js`)

| Habitación | Pareja por noche | Capacidad |
|---|---|---|
| Mariposa | $210.000 | 5 |
| Esmeralda | $210.000 | 4 |
| Colibrí | $180.000 | 4 |
| Orquídea | $180.000 | 4 |
| Ancestros | $150.000 | 2 (no admite adicional) |

- Persona adicional: $90.000 por noche ($65.000 de hospedaje + $25.000 de desayuno).
- Una persona sola paga la tarifa de pareja.
- Los menores de 5 no pagan, pero ocupan cupo. Capacidad total: 19 personas.
- Los precios se cambian en **Precios → Habitaciones** (se guardan en Supabase, tabla `parametros`). Los costos quedan vacíos en el código porque el repo es público: se llenan en esa misma pestaña.

## Reglas del cálculo (`src/modulos/comercial/calculo.js`, con pruebas en `tests/cotizacion.test.js`)

- Pagan los adultos y los niños de 5 años o más.
- "Por persona, por día" (asistencia al viajero) se junta en una sola línea.
- El descuento se aplica a las actividades; el guía va aparte y es opcional.
- Cada cotización guarda el precio y el costo del momento: si mañana cambia el catálogo, las cotizaciones viejas no cambian.
- El costo y el margen solo se ven en el panel, nunca en el PDF.
- Cada habitación es una línea `habitacion_noche`: precio por noche × noches. Al reservar, su costo pasa a egresos como "alojamiento".

## Egresos por área y margen de cada reserva

En el detalle de la reserva, los egresos salen agrupados por área y abajo está **Margen por área** (venta, egresos, ganancia y margen de cada una). Reglas en `src/modulos/reservas/margenPorArea.js`:

- El área de un egreso sale de su categoría: cocina, desayuno, cena y bebida son gastronomía; alojamiento es hospedaje; evento y guía son experiencias (también el paseo en lancha); mantenimiento, insumos y otro son generales.
- Compras de comida: un egreso por recibo, con la parte (%) que es de la reserva. El resto no se carga.
- Si ya hay compras reales, "Ya está en las compras" deja en $0 el costo calculado de esa comida para no sumarla dos veces. "Recalcular" lo respeta.
- La venta de cada área sale de los precios de la cotización. Si vino de un PDF con un solo valor, se reparte con los precios del catálogo y la tarifa de las habitaciones, y se marca como estimada. En Noche con desayuno, la parte del desayuno es venta de gastronomía.
- "Ajustar venta" guarda el reparto a mano en `reserva.ingresos_area` y manda sobre el cálculo.
- Un área con venta y sin egresos muestra "Faltan egresos" y no compite por el mejor margen.

### Egresos desde Excel

Ruta recomendada: "Calcular egresos desde la cotización" al confirmar (estimado) y el Excel al terminar (lo pagado). Código en `src/modulos/reservas/egresosExcel.js`; el archivo se lee en el navegador y no se sube a ningún lado.

- "Descargar plantilla" trae el cliente y las fechas. Una fila por producto, con ¿Va? en Sí, No o Parte (con su %). Lo que quede vacío en ¿Va? no se carga.
- Al subirla se revisa antes de guardar. Se crea un egreso por recibo (fecha + proveedor) y categoría; los productos quedan en las notas.
- Subirla otra vez reemplaza lo cargado antes con Excel (`desde_excel`). Lo escrito a mano no se toca.
- También lee otros Excel que tengan las columnas Producto, Total y ¿Va?.

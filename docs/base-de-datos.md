# Base de datos (Supabase)

Los archivos de `base-de-datos/` están numerados en el orden en que se crearon. Para montar el proyecto desde cero, córrelos en ese orden en Supabase → **SQL Editor**.

| Archivo | Tabla | Para qué |
|---|---|---|
| `01_chat_historial.sql` | chat_historial | Conversaciones del asistente |
| `02_fotos_publicas_web.sql` | fotos_publicas_web | Fotos de Drive que salen en la web pública |
| `03_video_pedidos.sql` | video_pedidos | Pedidos de edición de video |
| `04_marketing_agente.sql` | marketing_agente | Historial de los agentes (carruseles, guiones, investigación, avatares) |
| `05_contenido_plan.sql` | contenido_plan | Plan semanal de contenido y su estado |
| `06_contenido_plan_instagram.sql` | contenido_plan (cambios) | Columnas para publicar en Instagram |
| `07_contenido_plan_tiktok.sql` | contenido_plan (cambios) | Columnas para mandar borradores a TikTok |
| `08_precios_y_cotizaciones.sql` | catalogo, planes_venta, descuentos_cliente, cotizaciones | Precios y cotizaciones |
| `09_datos_empresa.sql` | datos_empresa | Datos de la empresa para las propuestas |
| `10_bucket_imagenes_pdf.sql` | (bucket videos) | Permite imágenes y PDF en el bucket |
| `11_tienda.sql` | tienda_productos, tienda_ventas | Caja de la tienda de souvenirs |
| `12_reservas_y_parametros.sql` | reservas_dash, egresos_dash, parametros | Reservas y egresos en la nube, y los precios y costos editables (Precios → Reservas y costos) |
| `13_origen_reservas.sql` | pauta_gasto (+ columnas en contenido_plan y cotizaciones) | Código EP-xxx de cada pieza, canal/pieza/campaña de cada cotización, gasto de pauta y tope de costo por reserva (Marketing → Ventas por contenido) |
| `14_habitaciones_y_postvisita.sql` | (columnas en cotizaciones + fila en planes_venta) | Habitaciones y noches de cada cotización, plan "Noche con desayuno", canal "Voz a voz". La postvisita se guarda en cada reserva, sin tabla nueva |

**Almacenamiento:** el bucket `videos` (público) guarda los videos y fotos que se envían a Lu, y los logos, fotos y PDF de las cotizaciones (acepta MP4, MOV, JPG, PNG, WEBP y PDF desde `base-de-datos/10`). El plan gratis permite archivos de máximo 50 MB y 1 GB en total.

Una tabla nueva va en un archivo nuevo con el siguiente número: `15_...sql`.

**Reservas y precios en la nube:** las reservas y los egresos ya no viven en el navegador: se guardan en Supabase (`12`) y se ven igual desde cualquier equipo. El navegador solo guarda una copia por si no hay internet. Los archivos `config.js`, `planesConfig.js` y `costosConfig.js` quedan como valores por defecto; lo que se cambie en Precios → Reservas y costos se guarda en la tabla `parametros` y gana sobre ellos.

# Decisiones importantes

Registro corto del porqué de las cosas. Agrega las nuevas arriba.

- **2027-01 · Cotizaciones en PDF hechas por fuera.** Se suben en Cotizaciones y la IA llena los datos, pero siempre los revisa una persona antes de guardar. El total del PDF no se recalcula y el PDF original es el que recibe el cliente.
- **2027-01 · Cambio de fecha según la cercanía.** Si faltan 7 días o menos para la llegada, no hay cambio de fecha después de pagar; si faltan más, sigue la regla normal.
- **2026-12 · Audio original de los videos, a elección.** En Video con guion cada video entra en silencio, salvo que se marque la casilla en su tramo. Con audio va a velocidad normal (sin ponerse lento), la música baja sola y el narrador siempre queda por encima.
- **2026-12 · La herramienta se elige al producir.** "Producir" pregunta con qué hacer el video. Ninguna es la obligatoria, y todas parten de lo aprobado: cambiar de herramienta no cambia el guion.
- **2026-12 · Escenas animadas con IA apagadas por defecto.** Cuestan por segundo: solo se animan si Oscar marca la casilla, y vuelve a estar apagada cada vez que se abre la página.
- **2026-12 · Lista de entrega digital, sin papel.** El check in y el check out de cada habitación se chulean en el celular y quedan en la reserva (`datos.entregas`, sin tabla nueva), en vez de imprimir una hoja por habitación. Los ítems están en `src/modulos/hospedaje/entrega.js`.
- **2026-12 · Hospedaje por habitación y noche.** Cada habitación tiene su tarifa de pareja y su capacidad (`src/configuracion/habitacionesConfig.js`); la persona adicional paga $90.000 (hospedaje + desayuno). Así el precio refleja la habitación que se vende y no se sobrevende: total 19 cupos. Las reservas y cotizaciones viejas conservan su total.
- **2026-12 · Toda reserva nace de una cotización.** Se quitó "Nueva reserva": la reserva se crea con "Reservó" y se actualiza desde la cotización. Así el total, las habitaciones y el canal salen de un solo lugar.
- **2026-12 · Canal "Voz a voz".** Separa a quien oyó de Earth Park sin una persona concreta de los referidos, que sí tienen nombre.
- **2026-12 · Modo claro por defecto.** Los colores son variables CSS, con un botón para volver al oscuro. El PDF y el informe mensual no cambian con el tema.
- **2026-12 · Postvisita dentro de la reserva, sin envíos automáticos.** Todo se guarda en `datos.postvisita` (sin tablas ni permisos nuevos). La app arma los textos y abre WhatsApp; una persona los envía.
- 2026-12 · Cada pieza lleva código EP-xxx y cada cotización su canal, para medir costo por reserva.
- **2026-11 · TikTok como borrador, sin auditoría.** Lu manda cada pieza a la bandeja de TikTok y Oscar publica desde la app, eligiendo el sonido en tendencia. Así se evita la auditoría de TikTok, sin la cual todo lo publicado directo saldría privado.
- **2026-11 · La Oficina como videojuego.** Nivel, XP, monedas, racha y ruta de la semana se calculan del plan real (`contenido_plan`). No se pueden editar a mano. La racha cuenta **semanas** cumpliendo el plan: con 3 o 4 publicaciones por semana, una racha de días se rompería siempre. Las reglas están en `src/modulos/marketing/oficina/juego.js`. Las compras se guardan en la configuración de la oficina (`config_oficina` → `_juego`).
- **2026-10 · Estructura del proyecto.** Carpetas en español (`modulos`, `compartido`, `configuracion`, `servidor`, `base-de-datos`, `cerebro`). Se mantienen `src`, `public` y `tests` porque las herramientas las esperan.
- **2026-10 · Archivos privados fuera de GitHub.** El repositorio es público. Los documentos del negocio van en `privado/` (solo en el PC).
- **2026-10 · Estructura de video en 4 partes.** Gancho → intro (promesa) → desarrollo con bucle abierto → cierre que resuelve el bucle y da el siguiente paso. Está basada en reels de referencia que retienen bien.
- **2026-10 · Español de Colombia con "tú".** Se prohíbe el voseo en guiones y textos.
- **2026-10 · Videos de máximo ~45 MB.** Supabase gratis acepta archivos de hasta 50 MB. El exportador ajusta la calidad a la duración. Pendiente: evaluar Cloudflare R2 para más calidad.
- **2026-10 · Instagram con inicio de sesión de Facebook.** Se publica a través de la página de Facebook vinculada a @earthpark.co. El token dura unos 3 meses: renovarlo a finales de enero de 2027 (ver `docs/instagram.md`).
- **2026-10 · Nada se publica sin aprobación.** Oscar aprueba en la sala de reuniones antes de producir o publicar.
- **2026-10 · Avatares originales.** No se usan personajes ni marcas con derechos de autor.
- **Fotos reales para mostrar el parque.** Las imágenes IA solo se usan para ideas o conceptos, nunca para mostrar Earth Park.

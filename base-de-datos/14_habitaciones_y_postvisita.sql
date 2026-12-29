-- Ejecutar en: Supabase → SQL Editor (después de 08 y 13). Se puede correr varias veces sin dañar nada.
-- Precios por habitación, plan "Noche con desayuno", canal "Voz a voz" y postvisita.
-- No cambia permisos y no rompe la versión publicada: solo agrega columnas con valor por defecto,
-- amplía la lista de canales y agrega un plan.

-- ── 1. Habitaciones y noches de cada cotización ──
-- habitaciones: [{ "id": "colibri", "pagan": 3, "menores5": 0 }]
ALTER TABLE cotizaciones ADD COLUMN IF NOT EXISTS habitaciones jsonb NOT NULL DEFAULT '[]';
-- Noches elegidas en "Noche con desayuno" (en los demás planes queda vacío y se usan las del plan)
ALTER TABLE cotizaciones ADD COLUMN IF NOT EXISTS noches integer;

-- ── 2. Canal "Voz a voz" (oyó hablar de Earth Park, sin una persona concreta) ──
ALTER TABLE cotizaciones DROP CONSTRAINT IF EXISTS cotizaciones_canal_valido;
ALTER TABLE cotizaciones ADD CONSTRAINT cotizaciones_canal_valido
  CHECK (canal IS NULL OR canal IN ('ig_organico','pauta_meta','tiktok','facebook','google','referido','voz_a_voz','repetido','aliado','otro'));

-- ── 3. Plan "Noche con desayuno" ──
-- Sin actividades: el total sale de las habitaciones (tarifa por pareja + adicionales, por noche).
-- Si ya existe, no se toca (lo que hayas editado en Precios se conserva).
INSERT INTO planes_venta (id, nombre, subtitulo, dias, noches, precio_referencia, itinerario, fotos, mensaje, activo, orden)
VALUES (
  'noche_desayuno',
  'Noche con desayuno',
  'Hospedaje en Earth Park',
  2,
  1,
  NULL,
  '[]',
  '{"portada": "cotizacion/hospedaje.jpg", "dias": ["cotizacion/hospedaje-terraza.jpg"]}',
  '¡Hola, {cliente}! Les compartimos la propuesta para descansar en Earth Park, con desayuno incluido. Los esperamos en la montaña.',
  true,
  50
)
ON CONFLICT (id) DO NOTHING;

-- ── 4. Postvisita ──
-- No necesita tabla: se guarda dentro de cada reserva (reservas_dash.datos → postvisita).
-- Las personas de cada grupo de encuestas van en parametros → encuestas_grupos (ya existe).

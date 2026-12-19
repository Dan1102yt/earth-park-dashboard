-- Ejecutar en: Supabase → SQL Editor (después de 05, 08 y 12). Se puede correr varias veces sin dañar nada.
-- De dónde viene cada reserva: código de pieza (EP-xxx), canal y campaña, para medir el costo por reserva.

-- ── 1. Código y palabra clave de cada pieza del plan de contenido ──
-- Cada pieza nueva recibe su código consecutivo al crearse (EP-001, EP-002…), la cree quien la cree.
CREATE SEQUENCE IF NOT EXISTS contenido_plan_codigo_seq;

ALTER TABLE contenido_plan ADD COLUMN IF NOT EXISTS codigo text;
ALTER TABLE contenido_plan ADD COLUMN IF NOT EXISTS palabra_clave text NOT NULL DEFAULT 'PLAN';
CREATE UNIQUE INDEX IF NOT EXISTS contenido_plan_codigo_unico ON contenido_plan (codigo);

-- Las piezas que ya existían reciben código en el orden en que se crearon, después del último que haya
WITH base AS (
  SELECT COALESCE(MAX(substring(codigo FROM 4)::int), 0) AS ultimo
  FROM contenido_plan WHERE codigo ~ '^EP-[0-9]+$'
), orden AS (
  SELECT id, row_number() OVER (ORDER BY creado_at, id) AS n
  FROM contenido_plan WHERE codigo IS NULL
)
UPDATE contenido_plan c
SET codigo = 'EP-' || lpad((base.ultimo + orden.n)::text, 3, '0')
FROM orden, base
WHERE c.id = orden.id;

-- La secuencia sigue desde el último código usado
SELECT setval('contenido_plan_codigo_seq',
  COALESCE((SELECT MAX(substring(codigo FROM 4)::int) FROM contenido_plan WHERE codigo ~ '^EP-[0-9]+$'), 0) + 1,
  false);

ALTER TABLE contenido_plan
  ALTER COLUMN codigo SET DEFAULT ('EP-' || lpad(nextval('contenido_plan_codigo_seq')::text, 3, '0'));

-- ── 2. Canal, pieza y campaña de cada cotización ──
ALTER TABLE cotizaciones ADD COLUMN IF NOT EXISTS canal text;
ALTER TABLE cotizaciones ADD COLUMN IF NOT EXISTS pieza_codigo text;
ALTER TABLE cotizaciones ADD COLUMN IF NOT EXISTS campana text;
-- Primer mensaje del cliente (de ahí se lee el código EP-xxx). El agente de WhatsApp debe guardarlo aquí.
ALTER TABLE cotizaciones ADD COLUMN IF NOT EXISTS mensaje_inicial text;

ALTER TABLE cotizaciones DROP CONSTRAINT IF EXISTS cotizaciones_canal_valido;
ALTER TABLE cotizaciones ADD CONSTRAINT cotizaciones_canal_valido CHECK (
  canal IS NULL OR canal IN ('ig_organico', 'pauta_meta', 'tiktok', 'facebook', 'google', 'referido', 'repetido', 'aliado', 'otro')
);
CREATE INDEX IF NOT EXISTS cotizaciones_pieza ON cotizaciones (pieza_codigo);

-- ── 3. Gasto de pauta (se llena a mano mientras no haya conexión con Meta Ads) ──
CREATE TABLE IF NOT EXISTS pauta_gasto (
  id             uuid        DEFAULT gen_random_uuid() PRIMARY KEY,
  mes            date        NOT NULL,          -- primer día del mes (2026-12-01)
  campana        text        NOT NULL,
  pieza_codigo   text,                          -- EP-xxx si la campaña promociona una pieza
  gasto          integer     NOT NULL DEFAULT 0, -- pesos
  conversaciones integer,                       -- conversaciones de WhatsApp que reporta Meta
  nota           text,
  creado_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pauta_gasto_mes ON pauta_gasto (mes);

ALTER TABLE pauta_gasto ENABLE ROW LEVEL SECURITY;
-- Igual que las demás tablas del dashboard: la seguridad real la da el login del dashboard
DROP POLICY IF EXISTS "anon_full_access" ON pauta_gasto;
CREATE POLICY "anon_full_access" ON pauta_gasto FOR ALL USING (true) WITH CHECK (true);

-- ── 4. Tope de costo por reserva (se edita en Precios → Reservas y costos) ──
INSERT INTO parametros (clave, valor) VALUES ('tope_costo_reserva', '190000')
ON CONFLICT (clave) DO NOTHING;

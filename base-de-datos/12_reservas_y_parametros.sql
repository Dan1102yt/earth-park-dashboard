-- Ejecutar en: Supabase → SQL Editor
-- Reservas, egresos y parámetros (precios y costos) en la nube, para trabajar desde cualquier equipo.
-- Antes vivían en el navegador (localStorage) y en archivos del código.

-- Una fila por reserva; "datos" es la reserva completa (mismo formato que ya usa el dashboard)
CREATE TABLE IF NOT EXISTS reservas_dash (
  reserva_id      text        PRIMARY KEY,
  datos           jsonb       NOT NULL,
  actualizado_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS egresos_dash (
  egreso_id       text        PRIMARY KEY,
  reserva_id      text,
  datos           jsonb       NOT NULL,
  actualizado_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS egresos_dash_reserva ON egresos_dash (reserva_id);

-- Precios y costos que se editan en Precios → Reservas y costos.
-- clave: planes | config | costos_productos   (lo que no esté aquí usa el valor por defecto del código)
-- También: encuestas_grupos → { "<pestaña de la hoja de encuestas>": personas en el grupo } (pantalla Encuestas)
CREATE TABLE IF NOT EXISTS parametros (
  clave           text        PRIMARY KEY,
  valor           jsonb       NOT NULL DEFAULT '{}',
  actualizado_at  timestamptz NOT NULL DEFAULT now(),
  actualizado_por text
);

ALTER TABLE reservas_dash ENABLE ROW LEVEL SECURITY;
ALTER TABLE egresos_dash  ENABLE ROW LEVEL SECURITY;
ALTER TABLE parametros    ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "anon_full_access" ON reservas_dash;
DROP POLICY IF EXISTS "anon_full_access" ON egresos_dash;
DROP POLICY IF EXISTS "anon_full_access" ON parametros;
CREATE POLICY "anon_full_access" ON reservas_dash FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "anon_full_access" ON egresos_dash  FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "anon_full_access" ON parametros    FOR ALL USING (true) WITH CHECK (true);

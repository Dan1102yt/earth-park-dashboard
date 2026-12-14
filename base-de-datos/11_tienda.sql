-- Ejecutar en: Supabase → SQL Editor
-- Tienda de souvenirs: productos (precio y costo) y ventas de la caja (/tienda)
--
-- Los costos de cada producto NO se suben a GitHub: están en privado/11_datos_tienda.sql.
-- Corre primero este archivo y después ese (o escribe los costos en Precios → Tienda).

CREATE TABLE IF NOT EXISTS tienda_productos (
  id              uuid        DEFAULT gen_random_uuid() PRIMARY KEY,
  nombre          text        NOT NULL UNIQUE,
  precio          integer,                      -- null = aún sin precio
  costo           integer,                      -- null = aún sin calcular
  nota            text,
  activo          boolean     NOT NULL DEFAULT true,
  orden           integer     NOT NULL DEFAULT 0,
  actualizado_at  timestamptz NOT NULL DEFAULT now(),
  actualizado_por text
);

-- items guarda nombre, precio y costo del momento: si mañana cambia el producto, la venta no cambia.
-- metodo_pago: efectivo | llave | transferencia
CREATE TABLE IF NOT EXISTS tienda_ventas (
  id          uuid        DEFAULT gen_random_uuid() PRIMARY KEY,
  fecha       timestamptz NOT NULL DEFAULT now(),
  items       jsonb       NOT NULL DEFAULT '[]',  -- [{ producto_id, nombre, cantidad, precio, costo }]
  total       integer     NOT NULL DEFAULT 0,
  metodo_pago text        NOT NULL DEFAULT 'efectivo',
  recibido    integer,                            -- solo efectivo: billete con el que pagaron
  vuelto      integer,
  nota        text,                               -- ej. "Plan Bomberos"
  vendedor    text,
  creado_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS tienda_ventas_fecha ON tienda_ventas (fecha DESC);

ALTER TABLE tienda_productos ENABLE ROW LEVEL SECURITY;
ALTER TABLE tienda_ventas    ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "anon_full_access" ON tienda_productos;
DROP POLICY IF EXISTS "anon_full_access" ON tienda_ventas;
CREATE POLICY "anon_full_access" ON tienda_productos FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "anon_full_access" ON tienda_ventas    FOR ALL USING (true) WITH CHECK (true);

-- Productos de la tienda (solo nombre y precio de venta; los costos van aparte)
INSERT INTO tienda_productos (nombre, precio, orden) VALUES
  ('Aretes Sutatenza',          10000, 1),
  ('Lb de café Valle de Tenza', 45000, 2),
  ('Botilito Earth Park',       NULL,  3),
  ('Pocillo mágico Earth Park', NULL,  4),
  ('Pocillo Earth Park',        NULL,  5),
  ('Mug mágico Earth Park',     NULL,  6),
  ('Miel ApisAlmeida',          NULL,  7),
  ('Sombrilla Earth Park',      NULL,  8),
  ('Imán Earth Park',           NULL,  9),
  ('Llavero Earth Park',        NULL, 10),
  ('Canastos doña Ilbania',     NULL, 11),
  ('Arepa',                     2000, 12)
ON CONFLICT (nombre) DO NOTHING;

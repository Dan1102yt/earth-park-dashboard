import { describe, it, expect, beforeEach } from "vitest";
import { aplicarParametros, valorPorDefecto } from "../src/configuracion/parametros";
import { PLANES } from "../src/configuracion/planesConfig";
import { CONFIG } from "../src/configuracion/config";
import { COSTOS_PRODUCTOS } from "../src/configuracion/costosConfig";

describe("parámetros de Supabase", () => {
  beforeEach(() => aplicarParametros([]));

  it("sin filas deja los valores por defecto", () => {
    expect(PLANES.visita.costo_operativo).toBe(valorPorDefecto("planes").visita.costo_operativo);
  });
  it("aplica el costo de un plan sin tocar el resto", () => {
    aplicarParametros([{ clave: "planes", valor: { visita: { costo_operativo: 103400 } } }]);
    expect(PLANES.visita.costo_operativo).toBe(103400);
    expect(PLANES.visita.precio_por_persona).toBe(233000);
  });
  it("aplica precios base y recalcula el margen de un producto", () => {
    aplicarParametros([
      { clave: "config", valor: { precios: { alojamiento: 95000 } } },
      { clave: "costos_productos", valor: { AGENCIA_TURISMO: { entrada_minero: { costo: 25000 } } } },
    ]);
    expect(CONFIG.precios.alojamiento).toBe(95000);
    expect(COSTOS_PRODUCTOS.AGENCIA_TURISMO.entrada_minero.costo).toBe(25000);
    expect(COSTOS_PRODUCTOS.AGENCIA_TURISMO.entrada_minero.margen).toBe(-0.25);
  });
  it("volver a aplicar sin filas restaura los valores por defecto", () => {
    aplicarParametros([{ clave: "planes", valor: { visita: { costo_operativo: 1 } } }]);
    aplicarParametros([]);
    expect(PLANES.visita.costo_operativo).toBe(60000);
  });
});

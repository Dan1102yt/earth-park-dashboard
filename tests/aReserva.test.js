import { describe, it, expect } from "vitest";
import { reservaDesdeCotizacion, claveDePlan, idReservaDeCotizacion } from "../src/modulos/comercial/aReserva";

const cot = { id: "u1", numero: 70, llegada: "2026-12-12", adultos: 10, ninos5: 2, menores5: 1, cliente: { nombre: "Bomberos", telefono: "300" }, totales: { total: 2000000, anticipo: 1000000, costo: 1300000, pagan: 12 } };

describe("reservaDesdeCotizacion", () => {
  it("copia valor, costo y fechas de la cotización", () => {
    const r = reservaDesdeCotizacion(cot, { id: "pasadia", noches: 0 });
    expect(r.plan).toBe("visita");
    expect(r.fecha_fin).toBe("2026-12-12");
    expect(r.total_personas).toBe(13);
    expect(r.precio_total_manual).toBe(2000000);
    expect(r.costo_operativo_estimado).toBe(1300000);
    expect(r.saldo_cop).toBe(1000000);
    expect(r.personas_alojamiento).toBe(0);
  });
  it("suma noches a la fecha fin", () => {
    expect(reservaDesdeCotizacion(cot, { id: "3d2n", noches: 2 }).fecha_fin).toBe("2026-12-14");
  });
  it("el id es estable", () => {
    expect(idReservaDeCotizacion(cot)).toBe("COT70_20261212");
  });
  it("copia canal, código de pieza y campaña", () => {
    const r = reservaDesdeCotizacion({ ...cot, canal: "pauta_meta", pieza_codigo: "EP-012", campana: "Navidad" }, { id: "pasadia", noches: 0 });
    expect(r).toMatchObject({ canal: "pauta_meta", pieza_codigo: "EP-012", campana: "Navidad" });
    expect(reservaDesdeCotizacion(cot, null)).toMatchObject({ canal: null, pieza_codigo: null, campana: null });
  });
  it("exige fecha", () => {
    expect(() => reservaDesdeCotizacion({ ...cot, llegada: "" }, null)).toThrow();
  });
  it("mapea planes", () => {
    expect(claveDePlan({ id: "x", noches: 1 })).toBe("2D1N");
  });
});

describe("Noche con desayuno y habitaciones", () => {
  const noche = { id: "noche_desayuno", noches: 1 };
  it("el plan de 1 noche con desayuno no se confunde con 2D1N", () => {
    expect(claveDePlan(noche)).toBe("noche_desayuno");
  });
  it("copia las habitaciones, las noches elegidas y el teléfono", () => {
    const r = reservaDesdeCotizacion({ ...cot, noches: 3, habitaciones: [{ id: "colibri", pagan: 3, menores5: 0 }] }, noche);
    expect(r.noches).toBe(3);
    expect(r.fecha_fin).toBe("2026-12-15");
    expect(r.habitaciones).toEqual([{ id: "colibri", pagan: 3, menores5: 0 }]);
    expect(r.cliente_telefono).toBe("300");
  });
  it("una cotización antigua sin los campos nuevos pasa con el mismo total", () => {
    const r = reservaDesdeCotizacion(cot, { id: "2d1n", noches: 1 });
    expect(r.precio_total_manual).toBe(2000000);
    expect(r.habitaciones).toEqual([]);
    expect(r.noches).toBe(1);
  });
});

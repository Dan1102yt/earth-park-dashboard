import { describe, it, expect } from "vitest";
import { reservaDesdeCotizacion, claveDePlan, idReservaDeCotizacion, actualizarReservaDesdeCotizacion, diferenciasReserva, editarReserva } from "../src/modulos/comercial/aReserva";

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

describe("actualizar la reserva desde la cotización", () => {
  const plan = { id: "2d1n", noches: 1 };
  const original = {
    ...reservaDesdeCotizacion(cot, plan, { anticipo_cop: 500000, cuenta_pago: "nequi", n_hamburguesa: 4, n_pechuga: 3 }),
    postvisita: { agradecimiento: { enviado: "2026-12-14" } },
  };
  it("al reservar guarda anticipo, cuenta de pago y cenas", () => {
    expect(original).toMatchObject({ anticipo_cop: 500000, saldo_cop: 1500000, cuenta_pago: "nequi", n_hamburguesa: 4, n_pechuga: 3, estado_pago: "anticipo" });
  });
  it("actualiza la misma reserva sin borrar pagos, cenas ni postvisita", () => {
    const cambiada = { ...cot, adultos: 12, totales: { ...cot.totales, total: 2400000, pagan: 14 }, habitaciones: [{ id: "mariposa", pagan: 5, menores5: 0 }] };
    const r = actualizarReservaDesdeCotizacion(original, cambiada, plan);
    expect(r.reserva_id).toBe(original.reserva_id);
    expect(r).toMatchObject({ anticipo_cop: 500000, cuenta_pago: "nequi", n_hamburguesa: 4, n_pechuga: 3, precio_total_manual: 2400000, saldo_cop: 1900000 });
    expect(r.postvisita).toEqual(original.postvisita);
    expect(r.habitaciones).toHaveLength(1);
    const cambios = diferenciasReserva(original, r).map((c) => c.clave);
    expect(cambios).toContain("precio_total_manual");
    expect(cambios).toContain("habitaciones");
  });
  it("si nada cambia, no hay diferencias", () => {
    expect(diferenciasReserva(original, actualizarReservaDesdeCotizacion(original, cot, plan))).toEqual([]);
  });
  it("una reserva antigua sin campos nuevos no muestra cambios falsos", () => {
    const antigua = { ...original };
    delete antigua.noches; delete antigua.habitaciones; delete antigua.cliente_telefono;
    expect(diferenciasReserva(antigua, actualizarReservaDesdeCotizacion(antigua, cot, plan))).toEqual([]);
  });
  it("editar recalcula saldo y estado sin tocar lo demás", () => {
    const r = editarReserva(original, { anticipo_cop: 2000000, notas: "Llegan tarde" }, 2000000);
    expect(r).toMatchObject({ saldo_cop: 0, estado_pago: "pagado", notas: "Llegan tarde", n_hamburguesa: 4 });
    expect(r.postvisita).toEqual(original.postvisita);
  });
});

describe("en el estado de Reservas", () => {
  it("convertir y luego actualizar no duplica la reserva ni borra sus egresos", async () => {
    const { reducer } = await import("../src/compartido/contexto/ReservasContext");
    const plan = { id: "2d1n", noches: 1 };
    const r = reservaDesdeCotizacion(cot, plan, { anticipo_cop: 300000, n_hamburguesa: 2 });
    let s = reducer({ reservas: [], egresos: [] }, { type: "ADD_RESERVA", payload: r });
    s = reducer(s, { type: "ADD_EGRESO", payload: { egreso_id: "e1", reserva_id: r.reserva_id, valor_cop: 50000 } });
    const nueva = actualizarReservaDesdeCotizacion(r, { ...cot, totales: { ...cot.totales, total: 2500000 } }, plan);
    s = reducer(s, { type: "UPDATE_RESERVA", payload: nueva });
    expect(s.reservas).toHaveLength(1);
    expect(s.reservas[0]).toMatchObject({ precio_total_manual: 2500000, anticipo_cop: 300000, n_hamburguesa: 2 });
    expect(s.egresos).toHaveLength(1);
  });
});

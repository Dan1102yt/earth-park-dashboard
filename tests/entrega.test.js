import { describe, it, expect } from "vitest";
import { listaEntrega, marcarItem, marcarTodo, agregarItem, quitarItem, cerrarMomento, reabrirMomento, resumenEntrega } from "../src/modulos/hospedaje/entrega";
import { HABITACIONES } from "../src/configuracion/habitacionesConfig";
import { actualizarReservaDesdeCotizacion, editarReserva } from "../src/modulos/comercial/aReserva";

const reserva = { reserva_id: "COT167_20261231", total_personas: 6, habitaciones: [{ id: "mariposa", pagan: 3, menores5: 1 }, { id: "ancestros", pagan: 2, menores5: 0 }] };
const item = (r, hab, id) => listaEntrega(r, hab).flatMap((g) => g.items).find((i) => i.id === id);

describe("camas", () => {
  it("cada habitación tiene las camas que definió Oscar y suman su capacidad", () => {
    const camas = Object.fromEntries(Object.values(HABITACIONES.habitaciones).map((h) => [h.id, [h.camas_dobles, h.camas_sencillas]]));
    expect(camas).toEqual({ mariposa: [2, 1], esmeralda: [1, 2], colibri: [1, 2], orquidea: [1, 2], ancestros: [1, 0] });
    for (const h of Object.values(HABITACIONES.habitaciones)) expect(h.camas_dobles * 2 + h.camas_sencillas).toBe(h.capacidad);
  });
});

describe("lista de entrega", () => {
  it("sugiere cantidades por camas y por personas; lo demás queda en blanco", () => {
    expect(item(reserva, "mariposa", "sabana_ajustable").cantidad).toBe(3);
    expect(item(reserva, "mariposa", "almohadas").cantidad).toBe(5);
    expect(item(reserva, "mariposa", "toalla_cuerpo").cantidad).toBe(4);
    expect(item(reserva, "ancestros", "almohadas").cantidad).toBe(2);
    expect(item(reserva, "mariposa", "vasos").cantidad).toBeNull();
  });
  it("cada habitación lleva su propia lista y no cambia la reserva original", () => {
    const r = marcarItem(reserva, "mariposa", "llaves", { entregado: true });
    expect(item(r, "mariposa", "llaves").entregado).toBe(true);
    expect(item(r, "ancestros", "llaves").entregado).toBe(false);
    expect(reserva.entregas).toBeUndefined();
  });
  it("la cantidad entregada no cambia si después cambian las personas", () => {
    const r = marcarItem(reserva, "ancestros", "toalla_cuerpo", { entregado: true });
    expect(item({ ...r, habitaciones: [{ id: "ancestros", pagan: 1, menores5: 0 }] }, "ancestros", "toalla_cuerpo").cantidad).toBe(2);
  });
  it("borrar la cantidad la deja en blanco, sin volver a la sugerida", () => {
    expect(item(marcarItem(reserva, "mariposa", "almohadas", { cantidad: null }), "mariposa", "almohadas").cantidad).toBeNull();
  });
  it("check out: respeta lo que falta, y los consumibles no se reciben", () => {
    let r = marcarTodo(reserva, "mariposa", "checkin");
    r = marcarItem(r, "mariposa", "vasos", { salida: "falta" });
    r = marcarTodo(r, "mariposa", "checkout");
    const s = resumenEntrega(r, "mariposa");
    expect(s.entregados).toBe(s.total);
    expect(s.porRecibir).toBe(s.total - 2);
    expect(s.revisados).toBe(s.porRecibir);
    expect(s.faltantes.map((i) => i.id)).toEqual(["vasos"]);
    expect(item(r, "mariposa", "jabon").salida).toBeNull();
  });
  it("quitar el entregado borra lo marcado al salir", () => {
    let r = marcarItem(reserva, "mariposa", "vasos", { entregado: true });
    r = marcarItem(r, "mariposa", "vasos", { salida: "falta" });
    expect(item(marcarItem(r, "mariposa", "vasos", { entregado: false }), "mariposa", "vasos").salida).toBeNull();
  });
  it("agrega y quita ítems propios sin repetir el id", () => {
    let r = agregarItem(agregarItem(reserva, "mariposa", "Control del TV"), "mariposa", "Cafetera");
    r = agregarItem(quitarItem(r, "mariposa", "otro_1"), "mariposa", "Secador");
    expect(r.entregas.mariposa.otros.map((o) => o.id)).toEqual(["otro_2", "otro_3"]);
    expect(agregarItem(reserva, "mariposa", "  ")).toBe(reserva);
  });
  it("cierra y reabre el check in con fecha y responsable", () => {
    const r = cerrarMomento(reserva, "mariposa", "checkin", "David", "2026-12-31T20:00:00Z");
    expect(resumenEntrega(r, "mariposa")).toMatchObject({ estado: "Check in hecho", checkin: { por: "David" } });
    expect(resumenEntrega(reabrirMomento(r, "mariposa", "checkin"), "mariposa").checkin).toBeNull();
  });
  it("editar la reserva o actualizarla desde la cotización conserva las listas", () => {
    const r = { ...marcarTodo(reserva, "mariposa", "checkin"), anticipo_cop: 100 };
    const cot = { id: "u", numero: 167, llegada: "2026-12-31", adultos: 6, totales: { total: 1000 } };
    expect(actualizarReservaDesdeCotizacion(r, cot, { id: "3d2n", noches: 2 }).entregas).toEqual(r.entregas);
    expect(editarReserva(r, { notas: "x" }, 1000).entregas).toEqual(r.entregas);
  });
});

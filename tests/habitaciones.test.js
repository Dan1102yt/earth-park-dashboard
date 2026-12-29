import { describe, it, expect, afterEach } from "vitest";
import {
  HABITACIONES, precioNoche, lineaHabitacion, totalHabitaciones, repartir, capacidadTotal, conflictosHabitaciones,
  ocupacionPorFecha, nochesEntre, revisarAsignacion,
} from "../src/configuracion/habitacionesConfig";
import { calcularCotizacion, itemsConHabitaciones } from "../src/modulos/comercial/calculo";
import { egresosDesdeCotizacion } from "../src/modulos/comercial/egresosDeCotizacion";
import { aplicarParametros } from "../src/configuracion/parametros";

afterEach(() => aplicarParametros([]));

const total = (habs, noches, extra = {}) => {
  const items = itemsConHabitaciones([], habs, noches, true);
  const pagan = habs.reduce((s, h) => s + h.pagan, 0);
  const menores5 = habs.reduce((s, h) => s + (h.menores5 || 0), 0);
  return calcularCotizacion({ items, adultos: pagan, ninos5: 0, menores5, incluirGuia: false, ...extra });
};

describe("precio por habitación", () => {
  it("Ancestros, 2 personas, 1 noche = 150.000; con 3 personas, error de capacidad", () => {
    expect(total([{ id: "ancestros", pagan: 2 }], 1).total).toBe(150000);
    expect(precioNoche({ id: "ancestros", pagan: 3 }).error).toMatch(/máximo 2/);
  });
  it("Colibrí, 3 personas, 1 noche = 270.000", () => {
    expect(total([{ id: "colibri", pagan: 3 }], 1).total).toBe(270000);
  });
  it("Mariposa, 5 personas, 1 noche = 480.000", () => {
    expect(total([{ id: "mariposa", pagan: 5 }], 1).total).toBe(480000);
  });
  it("Esmeralda, 4 personas, 2 noches = 780.000", () => {
    expect(total([{ id: "esmeralda", pagan: 4 }], 2).total).toBe(780000);
  });
  it("Esmeralda, 2 adultos + 1 menor de 5, 1 noche = 210.000 y ocupa 3 cupos", () => {
    expect(total([{ id: "esmeralda", pagan: 2, menores5: 1 }], 1).total).toBe(210000);
    expect(precioNoche({ id: "esmeralda", pagan: 2, menores5: 1 }).cupos).toBe(3);
  });
  it("una persona sola paga la tarifa de pareja", () => {
    expect(precioNoche({ id: "colibri", pagan: 1 }).precio).toBe(180000);
  });
  it("la persona adicional es hospedaje + desayuno = 90.000", () => {
    expect(precioNoche({ id: "mariposa", pagan: 3 }).precio - precioNoche({ id: "mariposa", pagan: 2 }).precio).toBe(90000);
  });
  it("la capacidad total es 19", () => {
    expect(capacidadTotal()).toBe(19);
  });
  it("varias habitaciones suman", () => {
    expect(totalHabitaciones([{ id: "mariposa", pagan: 5 }, { id: "ancestros", pagan: 2 }], 1)).toBe(630000);
  });
});

describe("costos de habitación", () => {
  it("sin costo, la cotización marca faltanCostos y el egreso queda en sinCosto", () => {
    const items = itemsConHabitaciones([], [{ id: "colibri", pagan: 2 }], 2, true);
    expect(items[0]).toMatchObject({ unidad: "habitacion_noche", precio: 180000, costo: null, noches: 2 });
    expect(calcularCotizacion({ items, adultos: 2, incluirGuia: false }).faltanCostos).toBe(true);
    expect(egresosDesdeCotizacion({ items, adultos: 2 }).sinCosto).toHaveLength(1);
  });
  it("con costo, se multiplica por noches (no por personas)", () => {
    aplicarParametros([{ clave: "habitaciones", valor: { habitaciones: { colibri: { costo: 40000 } }, adicional: { costo: 15000 } } }]);
    const items = itemsConHabitaciones([], [{ id: "colibri", pagan: 3 }], 2, true);
    const t = calcularCotizacion({ items, adultos: 3, incluirGuia: false });
    expect(t.costo).toBe((40000 + 15000) * 2);
    expect(t.faltanCostos).toBe(false);
    const { egresos } = egresosDesdeCotizacion({ items, adultos: 3 });
    expect(egresos[0]).toMatchObject({ valor_cop: 110000, categoria: "alojamiento" });
  });
});

describe("planes con hospedaje incluido", () => {
  it("un 2D1N con habitación asignada cuesta lo mismo que sin ella", () => {
    const items = [{ dia: 1, codigo: "X", actividad: "Plan", unidad: "persona", precio: 543000, costo: 100000 }];
    const sin = calcularCotizacion({ items, adultos: 2, incluirGuia: false });
    const con = calcularCotizacion({ items: itemsConHabitaciones(items, [{ id: "colibri", pagan: 2 }], 1, false), adultos: 2, incluirGuia: false });
    expect(con.total).toBe(sin.total);
    expect(con.costo).toBe(sin.costo);
  });
});

describe("tarifas guardadas en parametros", () => {
  it("una tarifa de parametros.habitaciones gana sobre el código; las demás quedan igual", () => {
    aplicarParametros([{ clave: "habitaciones", valor: { habitaciones: { colibri: { precio_pareja: 200000 } } } }]);
    expect(precioNoche({ id: "colibri", pagan: 2 }).precio).toBe(200000);
    expect(precioNoche({ id: "orquidea", pagan: 2 }).precio).toBe(180000);
    expect(HABITACIONES.habitaciones.mariposa.precio_pareja).toBe(210000);
    aplicarParametros([]);
    expect(precioNoche({ id: "colibri", pagan: 2 }).precio).toBe(180000);
  });
  it("una habitación apagada no cuenta en la capacidad", () => {
    aplicarParametros([{ clave: "habitaciones", valor: { habitaciones: { ancestros: { activa: false } } } }]);
    expect(capacidadTotal()).toBe(17);
  });
});

describe("repartir y ocupación", () => {
  it("reparte a 7 personas sin dejar a nadie afuera", () => {
    const r = repartir({ pagan: 7, menores5: 0 });
    expect(r.sinHabitacion).toBe(0);
    expect(revisarAsignacion(r.asignadas, { pagan: 7, menores5: 0 })).toEqual([]);
  });
  it("avisa si alguien queda sin habitación", () => {
    expect(revisarAsignacion([{ id: "colibri", pagan: 2, menores5: 0 }], { pagan: 3, menores5: 0 })[0]).toMatch(/sin habitación/);
  });
  it("las noches van de la llegada (incluida) a la salida (sin incluir)", () => {
    expect(nochesEntre("2026-12-31", "2027-01-02")).toEqual(["2026-12-31", "2027-01-01"]);
    expect(nochesEntre("2026-12-31", "2026-12-31")).toEqual([]);
  });
  it("detecta una habitación ocupada por otra reserva esas noches", () => {
    const reservas = [{ reserva_id: "A", cliente: "Pérez", fecha_inicio: "2027-01-10", fecha_fin: "2027-01-12", habitaciones: [{ id: "colibri", pagan: 2, menores5: 0 }] }];
    expect(ocupacionPorFecha(reservas)["2027-01-11"].colibri.reserva_id).toBe("A");
    expect(conflictosHabitaciones([{ id: "colibri" }], "2027-01-11", 1, reservas)).toHaveLength(1);
    expect(conflictosHabitaciones([{ id: "colibri" }], "2027-01-12", 1, reservas)).toHaveLength(0);
    expect(conflictosHabitaciones([{ id: "colibri" }], "2027-01-11", 1, reservas, "A")).toHaveLength(0);
  });
  it("la línea de habitación guarda precio y costo del momento", () => {
    const l = lineaHabitacion({ id: "mariposa", pagan: 4, menores5: 1 }, 2);
    expect(l).toMatchObject({ codigo: "HAB-mariposa", precio: 390000, noches: 2, pagan: 4, menores5: 1, adicionales: 2 });
  });
});

import { describe, it, expect } from "vitest";
import { areaDeActividad, areaDeEgreso, compararAreas, comidaDoble, cubrirConCompras, descubrir, parteDelRecibo, repartir, ventasPorArea, CATEGORIAS_EGRESO } from "../src/modulos/reservas/margenPorArea";

const suma = (o) => Object.values(o).reduce((s, v) => s + v, 0);
const catalogo = [
  { codigo: "DES", actividad: "Desayuno", unidad: "persona", precio: 20000 },
  { codigo: "LAN", actividad: "Paseo en lancha", unidad: "persona", precio: 40000 },
  { codigo: "GUI", actividad: "Guía", unidad: "grupo_dia", precio: 100000 },
];
const base = { adultos: 2, ninos5: 0 };

describe("áreas", () => {
  it("clasifica actividades", () => {
    expect(areaDeActividad("Almuerzo carne al caldero")).toBe("gastronomia");
    expect(areaDeActividad("Habitación Colibrí · 2 personas, desayuno incluido")).toBe("hospedaje");
    expect(areaDeActividad("Paseo en lancha")).toBe("experiencias");
    expect(areaDeActividad("Transporte desde Bogotá")).toBe("transporte");
    expect(areaDeActividad("GASTRONOMIA")).toBe("gastronomia");
    expect(areaDeActividad("Ascenso al mirador")).toBe("experiencias");
  });
  it("clasifica egresos por categoría, también los históricos", () => {
    expect(areaDeEgreso({ categoria: "cocina", item: "Mercado" })).toBe("gastronomia");
    expect(areaDeEgreso({ categoria: "guía" })).toBe("experiencias");
    expect(areaDeEgreso({ categoria: "transporte", item: "Paseo en lancha" })).toBe("experiencias");
    expect(areaDeEgreso({ categoria: "transporte", item: "Van" })).toBe("transporte");
    expect(areaDeEgreso({ categoria: "hoteleria" })).toBe("hospedaje");
    expect(areaDeEgreso({ categoria: "insumos" })).toBe("general");
    expect(areaDeEgreso({})).toBe("general");
  });
  it("conserva todas las categorías que ya existían", () => {
    for (const c of ["cocina", "desayuno", "cena", "bebida", "evento", "transporte", "guía", "alojamiento", "mantenimiento", "insumos", "otro"]) expect(CATEGORIAS_EGRESO).toContain(c);
  });
});

describe("ventas por área", () => {
  it("usa el precio de cada actividad y suma el total de la reserva", () => {
    const cot = { ...base, descuento: 0.1, incluir_guia: true, dias_guia: 1, items: [{ ...catalogo[0] }, { ...catalogo[1] }] };
    const r = ventasPorArea({ reserva: {}, total: 208000, cot, catalogo });
    expect(r.modo).toBe("cotizacion");
    expect(r.porArea).toEqual({ gastronomia: 36000, experiencias: 172000 });
  });
  it("PDF con valor cerrado: reparte con el catálogo y la tarifa de las habitaciones", () => {
    const cot = { ...base, items: [
      { codigo: "PDF", actividad: "Valor del plan", unidad: "grupo_dia", precio: 1000000, costo: 0 },
      { ...catalogo[0], precio: 0 }, { ...catalogo[1], precio: 0 },
      { codigo: "OTRA", actividad: "Cena especial", unidad: "persona", precio: 0, costo: null },
      { codigo: "OTRA", actividad: "Llegada", unidad: "persona", precio: 0, costo: 0 },
    ] };
    const cfg = { habitaciones: { a: { nombre: "A", precio_pareja: 130000, capacidad: 2 } }, adicional: { desayuno: 25000 } };
    const r = ventasPorArea({ reserva: { noches: 1, habitaciones: [{ id: "a", pagan: 2 }] }, total: 1000000, cot, catalogo, cfg });
    expect(r.modo).toBe("estimado");
    expect(r.sinPrecio).toEqual(["Cena especial"]);
    expect(r.porArea).toEqual({ gastronomia: 200000, hospedaje: 400000, experiencias: 400000 }); // 40 : 80 : 80 mil
  });
  it("noche con desayuno: el desayuno es de gastronomía", () => {
    const cot = { ...base, items: [{ unidad: "habitacion_noche", codigo: "HAB-a", actividad: "Habitación A", precio: 210000, pagan: 2, noches: 2 }] };
    const r = ventasPorArea({ reserva: {}, total: 420000, cot, cfg: { adicional: { desayuno: 25000 } } });
    expect(r.porArea).toEqual({ gastronomia: 100000, hospedaje: 320000 });
  });
  it("lo escrito a mano manda y se ajusta si cambia el total", () => {
    expect(ventasPorArea({ reserva: { ingresos_area: { gastronomia: 50, hospedaje: 50 } }, total: 300, cot: null }).porArea).toEqual({ gastronomia: 150, hospedaje: 150 });
  });
  it("sin datos no inventa", () => {
    expect(ventasPorArea({ reserva: {}, total: 500000 })).toMatchObject({ porArea: {}, modo: "sin_datos" });
    const cot = { ...base, items: [{ codigo: "PDF", unidad: "grupo_dia", precio: 500000 }] };
    expect(ventasPorArea({ reserva: {}, total: 500000, cot }).modo).toBe("sin_datos");
  });
  it("repartir no pierde pesos", () => {
    expect(suma(repartir(100, { a: 1, b: 1, c: 1 }))).toBe(100);
  });
});

describe("comparación", () => {
  const ventas = { gastronomia: 1000, hospedaje: 2000, experiencias: 3000 };
  it("el área sin egresos no gana y se avisa", () => {
    const r = compararAreas(ventas, [{ categoria: "cocina", valor_cop: 200 }, { categoria: "evento", item: "Mina", valor_cop: 1500 }, { categoria: "otro", valor_cop: 100 }]);
    expect(r.mayorGanancia).toBe("experiencias");
    expect(r.mayorMargen).toBe("gastronomia");
    expect(r.faltan).toEqual(["Hospedaje"]);
    expect(r.total).toMatchObject({ venta: 6000, costo: 1800, ganancia: 4200 });
  });
  it("con una sola área con egresos no hay ganador", () => {
    expect(compararAreas(ventas, [{ categoria: "cocina", valor_cop: 200 }]).mayorGanancia).toBeNull();
  });
});

describe("compras reales y costo calculado", () => {
  const auto = { egreso_id: "a", categoria: "desayuno", auto: true, valor_cop: 84000 };
  const compra = { egreso_id: "b", categoria: "cocina", valor_cop: 90000 };
  it("avisa la comida que puede sumar dos veces y la cubre sin borrarla", () => {
    expect(comidaDoble([auto])).toEqual([]);
    expect(comidaDoble([auto, compra])).toEqual([auto]);
    const c = cubrirConCompras(auto);
    expect(c).toMatchObject({ valor_cop: 0, editado: true, egreso_id: "a" });
    expect(comidaDoble([c, compra])).toEqual([]);
    expect(descubrir(c)).toMatchObject({ valor_cop: 84000, editado: false });
  });
  it("parte del recibo", () => {
    expect(parteDelRecibo(25000, 12)).toBe(3000);
    expect(parteDelRecibo(25000, 100)).toBe(25000);
  });
});

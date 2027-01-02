// @vitest-environment node
import { describe, it, expect } from "vitest";
import ExcelJS from "exceljs";
import { crearPlantilla, leerExcel, egresosDeFilas, resumenFilas, calculadosPorReemplazar, pesosDe, porcentajeDe } from "../src/modulos/reservas/egresosExcel";

const reserva = { reserva_id: "R1", cliente: "Familia", fecha_inicio: "2027-01-15", fecha_fin: "2027-01-16", total_personas: 4 };
async function llenar(filas) {
  const l = new ExcelJS.Workbook();
  await l.xlsx.load(await crearPlantilla(reserva));
  filas.forEach((f, i) => f.forEach((v, c) => { if (v !== "") l.getWorksheet("Egresos").getCell(5 + i, c + 1).value = v; }));
  return leerExcel(await l.xlsx.writeBuffer());
}
const dia = new Date(Date.UTC(2027, 0, 15));

describe("plantilla y lectura", () => {
  it("la plantilla vacía no carga nada", async () => {
    await expect(leerExcel(await crearPlantilla(reserva))).rejects.toThrow("no tiene productos");
  });
  it("lee sí, no, parte y por confirmar, y agrupa por recibo y categoría", async () => {
    const r = await llenar([
      [dia, "Súper", "Arroz", 20000, "cocina", "Sí"],
      [dia, "Súper", "Arveja", 25000, "cocina", "Parte", 12],
      [dia, "Súper", "Papel", 9000, "alojamiento", "Parte", 33.3333],
      [dia, "Súper", "Cable", 10000, "mantenimiento", "No"],
      ["15/01/2027", "Plaza", "Fruta", "$ 8.000", "", "Sí"],
      [dia, "Otro", "Transferencia", 5000, "otro", ""],
    ]);
    expect(r.errores).toEqual([]);
    expect(r.reservaId).toBe("R1");
    expect(r.sinCategoria).toBe(1);
    expect(resumenFilas(r.filas)).toMatchObject({ total: 77000, va: 34000, noVa: 38000, porConfirmar: 5000 });
    const e = egresosDeFilas(r.filas, reserva);
    expect(e.map((x) => [x.item, x.categoria, x.valor_cop, x.total_recibo])).toEqual([
      ["Súper (2 productos)", "cocina", 23000, 64000], ["Papel", "alojamiento", 3000, 64000], ["Fruta", "cocina", 8000, undefined],
    ]);
    expect(e[2].fecha).toBe("2027-01-15");
    expect(e[0].notas).toBe("Arroz, Arveja (12 %)");
    expect(new Set(e.map((x) => x.egreso_id)).size).toBe(3);
  });
  it("señala la fila con error y no la carga", async () => {
    const r = await llenar([[dia, "A", "Sin valor", "", "cocina", "Sí"], [dia, "A", "Parte sin %", 5000, "cocina", "Parte"], [dia, "A", "Punto mal leído", 25, "cocina", "Sí"], [dia, "A", "Rara", 5000, "xyz", "Sí"]]);
    expect(r.filas).toEqual([]);
    expect(r.errores.map((e) => e.fila)).toEqual([5, 6, 7, 8]);
  });
  it("rechaza archivos que no sirven", async () => {
    await expect(leerExcel(new TextEncoder().encode("hola").buffer)).rejects.toThrow("No pude abrir");
    const l = new ExcelJS.Workbook(); l.addWorksheet("x").addRow(["a", "b"]);
    await expect(leerExcel(await l.xlsx.writeBuffer())).rejects.toThrow("No encontré las columnas");
  });
});

describe("números", () => {
  it("pesos y porcentajes", () => {
    expect([pesosDe("$25.000"), pesosDe("25,000"), pesosDe("1.250.000"), pesosDe("25000.50"), pesosDe(1999.6)]).toEqual([25000, 25000, 1250000, 25000, 2000]);
    expect([porcentajeDe(12), porcentajeDe(0.12), porcentajeDe(1, true), porcentajeDe("12 %"), porcentajeDe("33,5")]).toEqual([12, 12, 100, 12, 33.5]);
  });
});

it("solo ofrece reemplazar costos calculados de las áreas del Excel", () => {
  const auto = (categoria, extra) => ({ categoria, item: "", auto: true, valor_cop: 100, ...extra });
  const egresos = [auto("desayuno"), auto("guía"), auto("cena", { editado: true })];
  expect(calculadosPorReemplazar([{ categoria: "cocina" }], egresos)).toEqual([egresos[0]]);
});

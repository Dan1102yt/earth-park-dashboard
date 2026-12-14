import { describe, it, expect } from "vitest";
import { egresosDesdeCotizacion } from "../src/modulos/comercial/egresosDeCotizacion";

const cot = {
  adultos: 10, ninos5: 2, menores5: 1, incluir_guia: true, dias_guia: 1,
  items: [
    { dia: 1, codigo: "DES", actividad: "Desayuno campesino", unidad: "persona", costo: 7000 },
    { dia: 1, codigo: "LAN", actividad: "Paseo en lancha", unidad: "persona", costo: 25000 },
    { dia: 1, codigo: "MIR", actividad: "Ascenso al Mirador", unidad: "grupo_dia", costo: 50000 },
    { dia: 1, codigo: "ASI", actividad: "Asistencia al viajero", unidad: "persona_dia", costo: 1000 },
    { dia: 1, codigo: "POS", actividad: "Postre", unidad: "persona", costo: null },
  ],
};

describe("egresos desde la cotización", () => {
  const r = egresosDesdeCotizacion(cot, { costo: 80000 });
  it("costo × personas que pagan (los menores de 5 no cuentan)", () => {
    expect(r.egresos.find((e) => e.item.startsWith("Paseo")).valor_cop).toBe(300000); // 12 × 25.000
    expect(r.egresos.find((e) => e.categoria === "desayuno").valor_cop).toBe(84000);
  });
  it("las actividades por grupo se cobran una vez", () => {
    expect(r.egresos.find((e) => e.item.startsWith("Ascenso")).valor_cop).toBe(50000);
  });
  it("junta la asistencia por día y suma el guía", () => {
    expect(r.egresos.find((e) => e.item.startsWith("Asistencia")).valor_cop).toBe(12000);
    expect(r.egresos.find((e) => e.categoria === "guía").valor_cop).toBe(80000);
  });
  it("avisa las actividades sin costo y no las inventa", () => {
    expect(r.sinCosto).toEqual(["Postre"]);
    expect(r.egresos.some((e) => e.item === "Postre")).toBe(false);
  });
  it("sin guía no lo agrega", () => {
    expect(egresosDesdeCotizacion({ ...cot, incluir_guia: false }, { costo: 80000 }).egresos.some((e) => e.categoria === "guía")).toBe(false);
  });
});

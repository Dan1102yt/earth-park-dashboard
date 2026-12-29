import { describe, it, expect } from "vitest";
import { calcularHospedaje } from "../src/compartido/utilidades/calcularHospedaje";

const hab = (r, id) => r.habitaciones.find((h) => h.id === id);

describe("calcularHospedaje", () => {
  it("la capacidad total es la suma de las habitaciones: 19", () => {
    expect(calcularHospedaje(1).capacidad).toBe(19);
  });

  it("2 personas van a la habitación más pequeña donde caben (Ancestros)", () => {
    const r = calcularHospedaje(2);
    expect(hab(r, "ancestros").ocupadas).toBe(2);
    expect(r.personas_externas).toBe(0);
    expect(r.ingreso_alojamiento).toBe(150000);
  });

  it("5 personas caben en Mariposa", () => {
    const r = calcularHospedaje(5);
    expect(hab(r, "mariposa").ocupadas).toBe(5);
    expect(r.ingreso_alojamiento).toBe(480000);
  });

  it("19 personas llenan todo y no hay externos", () => {
    const r = calcularHospedaje(19);
    expect(r.personas_internas).toBe(19);
    expect(r.personas_externas).toBe(0);
    expect(r.alerta_externos.activa).toBe(false);
    expect(r.habitaciones.every((h) => h.ocupadas === h.capacidad)).toBe(true);
  });

  it("más de 19 personas dispara la alerta de externos", () => {
    const r = calcularHospedaje(22);
    expect(r.personas_internas).toBe(19);
    expect(r.personas_externas).toBe(3);
    expect(r.alerta_externos.activa).toBe(true);
    expect(r.alerta_externos.cantidad).toBe(3);
  });

  it("no usa una habitación ocupada por otra reserva", () => {
    const r = calcularHospedaje(5, { ocupadas: ["mariposa"] });
    expect(hab(r, "mariposa").ocupadas).toBe(0);
    expect(hab(r, "mariposa").ocupada_por_otra).toBe(true);
    expect(r.personas_internas).toBe(5);
  });

  it("los menores de 5 ocupan cupo", () => {
    const r = calcularHospedaje(3, { menores5: 1 });
    const usada = r.habitaciones.find((h) => h.ocupadas > 0);
    expect(usada.ocupadas).toBe(3);
    expect(usada.menores5).toBe(1);
  });
});

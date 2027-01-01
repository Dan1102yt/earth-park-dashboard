import { describe, it, expect, vi, beforeEach } from "vitest";

const bd = vi.hoisted(() => ({ filas: [], choques: 0 }));
vi.mock("../src/compartido/lib/supabaseClient", () => ({
  supabase: {
    from: () => ({
      select: () => ({
        order: () => ({ limit: async () => ({ data: [...bd.filas].sort((a, b) => b.numero - a.numero).slice(0, 1) }) }),
        eq: (_, v) => ({ limit: async () => ({ data: bd.filas.filter((f) => f.numero === v) }) }),
      }),
      upsert: (fila) => ({ select: () => ({ single: async () => {
        if (bd.choques-- > 0) { bd.filas.push({ id: "otra", numero: fila.numero }); return { error: { code: "23505", message: "duplicate key cotizaciones_numero_key" } }; }
        return { data: { id: "n", ...fila } };
      } }) }),
    }),
  },
}));
import { guardarCotizacion } from "../src/modulos/comercial/datos";

const pdf = (numero_pdf) => ({ cliente: { propuesta: { numero_pdf } } });
beforeEach(() => { bd.filas = [{ id: "a", numero: 70 }]; bd.choques = 0; });

describe("numeración de las cotizaciones", () => {
  it("la siguiente a la 168 es la 169, y después sigue de una en una", async () => {
    expect((await guardarCotizacion({})).numero).toBe(169);
    bd.filas.push({ id: "b", numero: 169 });
    expect((await guardarCotizacion({})).numero).toBe(170);
  });
  it("la leída de un PDF conserva su número si está libre", async () => {
    expect((await guardarCotizacion(pdf("168"))).numero).toBe(168);
    bd.filas.push({ id: "b", numero: 168 });
    expect((await guardarCotizacion(pdf("168"))).numero).toBe(169);
    expect((await guardarCotizacion(pdf("2027"))).numero).toBe(169);
  });
  it("corrige la del PDF guardada con número viejo, salvo si ya está reservada", async () => {
    expect((await guardarCotizacion({ id: "a", numero: 70, estado: "borrador", ...pdf("168") })).numero).toBe(168);
    expect((await guardarCotizacion({ id: "a", numero: 70, estado: "reservada", ...pdf("168") })).numero).toBe(70);
    expect((await guardarCotizacion({ id: "a", numero: 70, estado: "borrador" })).numero).toBe(70);
  });
  it("si dos personas guardan a la vez, toma el siguiente", async () => {
    bd.choques = 1;
    expect((await guardarCotizacion({})).numero).toBe(170);
  });
});

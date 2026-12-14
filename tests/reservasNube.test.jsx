import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, act } from "@testing-library/react";

// Supabase falso en memoria: tablas con filas { <id>: ..., datos }
const tablas = { reservas_dash: new Map(), egresos_dash: new Map() };
const idDe = { reservas_dash: "reserva_id", egresos_dash: "egreso_id" };
let caido = false;

vi.mock("../src/compartido/lib/supabaseClient", () => ({
  supabase: {
    from: (t) => ({
      select: () => ({ range: async () => (caido ? { data: null, error: { message: "sin red" } } : { data: [...tablas[t].values()].map((f) => ({ datos: f.datos })), error: null }) }),
      upsert: async (filas) => {
        if (caido) return { error: { message: "sin red" } };
        filas.forEach((f) => tablas[t].set(f[idDe[t]], f));
        return { error: null };
      },
      delete: () => ({ in: async (col, ids) => { ids.forEach((i) => tablas[t].delete(i)); return { error: null }; } }),
    }),
  },
}));

import { ReservasProvider, useReservas } from "../src/compartido/contexto/ReservasContext";

let api;
function Sonda() { api = useReservas(); return <div data-testid="n">{api.state.reservas.length}/{api.state.egresos.length}</div>; }
const montar = () => render(<ReservasProvider><Sonda /></ReservasProvider>);
const res = (id) => ({ reserva_id: id, cliente: id, plan: "visita" });

beforeEach(() => {
  tablas.reservas_dash.clear(); tablas.egresos_dash.clear(); caido = false; localStorage.clear();
});

describe("reservas en Supabase", () => {
  it("lee las reservas de la nube", async () => {
    tablas.reservas_dash.set("A", { reserva_id: "A", datos: res("A") });
    montar();
    await waitFor(() => expect(screen.getByTestId("n")).toHaveTextContent("1/0"));
  });

  it("guarda en la nube una reserva nueva y borra con sus egresos", async () => {
    montar();
    await waitFor(() => screen.getByTestId("n"));
    act(() => { api.dispatch({ type: "ADD_RESERVA", payload: res("B") }); api.dispatch({ type: "ADD_EGRESO", payload: { egreso_id: "E1", reserva_id: "B", valor_cop: 5 } }); });
    await waitFor(() => expect(tablas.reservas_dash.has("B") && tablas.egresos_dash.has("E1")).toBe(true));
    act(() => api.dispatch({ type: "DELETE_RESERVA", reserva_id: "B" }));
    await waitFor(() => expect(tablas.reservas_dash.size + tablas.egresos_dash.size).toBe(0));
  });

  it("sube una sola vez lo que este equipo tenía guardado", async () => {
    localStorage.setItem("earthpark_v1", JSON.stringify({ reservas: [res("LOCAL")], egresos: [] }));
    montar();
    await waitFor(() => expect(tablas.reservas_dash.has("LOCAL")).toBe(true));
    expect(localStorage.getItem("ep_migrado_nube_v1")).toBe("1");
  });

  it("sin conexión muestra la copia local y avisa", async () => {
    caido = true;
    localStorage.setItem("earthpark_v1", JSON.stringify({ reservas: [res("COPIA")], egresos: [] }));
    montar();
    await waitFor(() => expect(screen.getByTestId("n")).toHaveTextContent("1/0"));
    expect(api.nube.error).toMatch(/Sin conexión/);
  });
});

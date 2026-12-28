import { describe, it, expect, beforeEach } from "vitest";
import { temaGuardado, ponerTema, CLAVE_TEMA, COLOR_BARRA } from "../src/compartido/utilidades/tema";

describe("modo claro / oscuro", () => {
  beforeEach(() => { localStorage.clear(); delete document.documentElement.dataset.tema; });
  it("la primera vez abre en claro", () => {
    expect(temaGuardado()).toBe("claro");
  });
  it("guarda el tema en este equipo y cambia el color de la barra", () => {
    const meta = document.createElement("meta");
    meta.setAttribute("name", "theme-color");
    document.head.appendChild(meta);
    ponerTema("oscuro");
    expect(localStorage.getItem(CLAVE_TEMA)).toBe("oscuro");
    expect(document.documentElement.dataset.tema).toBe("oscuro");
    expect(meta.getAttribute("content")).toBe(COLOR_BARRA.oscuro);
    expect(temaGuardado()).toBe("oscuro");
    ponerTema("claro");
    expect(meta.getAttribute("content")).toBe(COLOR_BARRA.claro);
  });
});

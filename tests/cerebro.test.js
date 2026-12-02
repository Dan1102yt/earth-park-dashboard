// Verifica que los agentes lean el conocimiento central de cerebro/
import { SISTEMA_AGENTE } from "../src/modulos/marketing/agente/agentePrompts";
import { GUIA_GANCHOS } from "../src/modulos/marketing/agente/ganchos";
import { PLANES_WEB } from "../src/configuracion/planesWeb";

describe("cerebro", () => {
  it("la marca incluye los planes vigentes", () => {
    expect(SISTEMA_AGENTE).toContain("Earth Park");
    expect(SISTEMA_AGENTE).not.toContain("{{PLANES}}");
    for (const p of PLANES_WEB) expect(SISTEMA_AGENTE).toContain(p.nombre);
    expect(SISTEMA_AGENTE).toContain("$543.000");
    expect(SISTEMA_AGENTE).not.toContain("Visita Earth Park");
  });
  it("la guía de ganchos se carga", () => {
    expect(GUIA_GANCHOS.startsWith("GANCHOS")).toBe(true);
  });
});

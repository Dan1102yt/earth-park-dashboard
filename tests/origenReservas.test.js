import { describe, it, expect } from "vitest";
import {
  detectarCodigo, completarOrigen, canalDePieza, enlaceWhatsApp, asegurarCierre, lineaCierre,
  mesDe, costoPorReserva, sobreTope, ventasPorContenido, normalizarTomas, agruparPorLugar,
} from "../src/compartido/utilidades/origenReservas";

describe("código de pieza", () => {
  it("detecta EP-xxx en el primer mensaje del cliente", () => {
    expect(detectarCodigo("Hola, vi el video EP-012 y quiero información del plan")).toBe("EP-012");
    expect(detectarCodigo("vi el ep-007 en insta")).toBe("EP-007");
    expect(detectarCodigo("EP 045 porfa")).toBe("EP-045");
    expect(detectarCodigo("Código EP1003")).toBe("EP-1003");
    expect(detectarCodigo("Hola, ¿qué precio tiene?")).toBeNull();
    expect(detectarCodigo("STEP-123")).toBeNull();
    expect(detectarCodigo(null)).toBeNull();
  });

  it("llena código y canal sin pisar lo que ya estaba", () => {
    const piezas = [{ codigo: "EP-012", ig_media_id: "1" }, { codigo: "EP-020", tiktok_estado: "bandeja" }];
    const gastos = [{ mes: "2026-12-01", pieza_codigo: "EP-030", gasto: 80000 }];
    expect(completarOrigen({ mensaje_inicial: "vi el video EP-012", creado_at: "2026-12-10T15:00:00Z" }, { piezas, gastos }))
      .toEqual({ pieza_codigo: "EP-012", canal: "ig_organico" });
    expect(completarOrigen({ mensaje_inicial: "EP-020", creado_at: "2026-12-10T15:00:00Z" }, { piezas, gastos }).canal).toBe("tiktok");
    expect(completarOrigen({ mensaje_inicial: "EP-030", creado_at: "2026-12-10T15:00:00Z" }, { piezas, gastos }).canal).toBe("pauta_meta");
    expect(completarOrigen({ mensaje_inicial: "EP-030", creado_at: "2026-11-10T15:00:00Z" }, { piezas, gastos }).canal).toBe("ig_organico");
    expect(completarOrigen({ mensaje_inicial: "EP-012", canal: "referido", pieza_codigo: "EP-012" }, { piezas })).toEqual({});
    expect(completarOrigen({ cliente: { mensaje_inicial: "EP-012" }, canal: "otro" }, { piezas })).toEqual({ pieza_codigo: "EP-012" });
    expect(completarOrigen({ mensaje_inicial: "hola" })).toEqual({});
  });

  it("deduce el canal de una pieza", () => {
    expect(canalDePieza(null)).toBe("ig_organico");
    expect(canalDePieza({ codigo: "EP-1", tiktok_estado: "bandeja", ig_media_id: "x" })).toBe("ig_organico");
  });
});

describe("WhatsApp y caption", () => {
  it("arma el enlace con el número de Empresa", () => {
    expect(enlaceWhatsApp("300 111 2233", "EP-012")).toBe(`https://wa.me/573001112233?text=${encodeURIComponent("Hola, vi el video EP-012 y quiero información del plan")}`);
    expect(enlaceWhatsApp("+57 300 111 2233", "EP-012")).toMatch(/^https:\/\/wa\.me\/573001112233\?/);
    expect(enlaceWhatsApp("", "EP-012")).toBeNull();
    expect(enlaceWhatsApp("3001112233", null)).toBeNull();
  });

  it("el caption termina con la palabra clave, antes de los hashtags y sin repetirla", () => {
    expect(lineaCierre("plan")).toBe("Comenta PLAN y te mando precios y fechas libres.");
    expect(asegurarCierre("Un día en Macanal 🦋\n\n#macanal #boyaca", "RUTA"))
      .toBe("Un día en Macanal 🦋\n\nComenta RUTA y te mando precios y fechas libres.\n\n#macanal #boyaca");
    expect(asegurarCierre("Sin hashtags")).toBe("Sin hashtags\n\nComenta PLAN y te mando precios y fechas libres.");
    const una = asegurarCierre("Texto");
    expect(asegurarCierre(una)).toBe(una);
    expect(asegurarCierre("", "PLAN")).toBe("Comenta PLAN y te mando precios y fechas libres.");
  });
});

describe("ventas por contenido", () => {
  it("agrupa por mes en hora de Colombia", () => {
    expect(mesDe("2026-12-01")).toBe("2026-12");
    expect(mesDe("2026-12")).toBe("2026-12");
    expect(mesDe("2027-01-01T03:00:00Z")).toBe("2026-12"); // 31 de diciembre, 10 p. m. en Colombia
    expect(mesDe("2026-12-15T15:00:00Z")).toBe("2026-12");
    expect(mesDe(null)).toBeNull();
  });

  it("costo por reserva con 0 reservas no divide y se marca si hubo gasto", () => {
    expect(costoPorReserva(300000, 2)).toBe(150000);
    expect(costoPorReserva(300000, 0)).toBeNull();
    expect(sobreTope(300000, 0)).toBe(true);
    expect(sobreTope(0, 0)).toBe(false);
    expect(sobreTope(380000, 2, 190000)).toBe(false);
    expect(sobreTope(400000, 2, 190000)).toBe(true);
  });

  const cotizaciones = [
    { creado_at: "2026-12-02T15:00:00Z", estado: "reservada", canal: "pauta_meta", pieza_codigo: "EP-012", campana: "Navidad", totales: { total: 2000000 } },
    { creado_at: "2026-12-05T15:00:00Z", estado: "enviada", canal: "pauta_meta", pieza_codigo: "EP-012", campana: "Navidad", totales: { total: 900000 } },
    { creado_at: "2026-12-06T15:00:00Z", estado: "reservada", canal: "ig_organico", pieza_codigo: "EP-015", totales: { total: 1000000 } },
    { creado_at: "2026-12-07T15:00:00Z", estado: "descartada", totales: { total: 500000 } },
    { creado_at: "2026-11-20T15:00:00Z", estado: "reservada", canal: "referido", totales: { total: 3000000 } },
  ];
  const gastos = [
    { mes: "2026-12-01", campana: "Navidad", pieza_codigo: "EP-012", gasto: 250000, conversaciones: 30 },
    { mes: "2026-12-01", campana: "Puente", pieza_codigo: null, gasto: 100000, conversaciones: 8 },
    { mes: "2026-11-01", campana: "Noviembre", gasto: 999999 },
  ];
  const piezas = [{ codigo: "EP-012", tema: "Mariposa 88" }];

  it("suma cotizaciones, reservas, ingresos y gasto del mes", () => {
    const v = ventasPorContenido({ cotizaciones, gastos, piezas, mes: "2026-12", tope: 190000 });
    expect(v.totales).toEqual({ cotizaciones: 4, reservadas: 2, ingresos: 3000000, gasto: 350000, conversaciones: 38, costoPorReserva: 175000, sobreTope: false, sinCanal: 1 });

    const pieza = (clave) => v.porPieza.find((f) => f.clave === clave);
    expect(pieza("EP-012")).toMatchObject({ nombre: "EP-012 · Mariposa 88", cotizaciones: 2, reservadas: 1, ingresos: 2000000, gasto: 250000, costoPorReserva: 250000, sobreTope: true });
    expect(pieza("EP-015")).toMatchObject({ reservadas: 1, gasto: 0, costoPorReserva: 0, sobreTope: false });
    expect(pieza("")).toMatchObject({ nombre: "Sin código", cotizaciones: 1, reservadas: 0 });

    const campana = (clave) => v.porCampana.find((f) => f.clave === clave);
    expect(campana("Puente")).toMatchObject({ cotizaciones: 0, reservadas: 0, gasto: 100000, costoPorReserva: null, sobreTope: true });
    expect(campana("Navidad")).toMatchObject({ cotizaciones: 2, reservadas: 1, gasto: 250000 });

    const canal = (clave) => v.porCanal.find((f) => f.clave === clave);
    expect(canal("pauta_meta")).toMatchObject({ nombre: "Pauta en Meta", cotizaciones: 2, reservadas: 1, gasto: 350000, costoPorReserva: 350000, sobreTope: true });
    expect(canal("")).toMatchObject({ nombre: "Sin canal", cotizaciones: 1 });
  });

  it("otro mes no mezcla datos", () => {
    const v = ventasPorContenido({ cotizaciones, gastos, mes: "2026-11" });
    expect(v.totales).toMatchObject({ cotizaciones: 1, reservadas: 1, gasto: 999999, costoPorReserva: 999999, sobreTope: true });
    expect(ventasPorContenido({ cotizaciones, gastos, mes: "2026-10" }).totales).toMatchObject({ cotizaciones: 0, gasto: 0, costoPorReserva: null, sobreTope: false });
  });
});

describe("lista de tomas", () => {
  it("limpia lo que devuelve la IA y agrupa por lugar", () => {
    const tomas = normalizarTomas([
      { escena: 1, plano: "POV", lugar: "Mirador La Luna", accion: "Caminar hacia el borde", segundos: "2,5", hora_luz: "6:00 a. m." },
      { escena: 2, plano: "dron", lugar: "Embalse", accion: "Lancha llegando" },
      { escena: 1, plano: "detalle", lugar: "mirador la luna ", accion: "Pies en la piedra", grabada: true },
      { plano: "medio" },
    ]);
    expect(tomas).toHaveLength(3);
    expect(tomas[0]).toMatchObject({ plano: "pov", segundos: 2.5, grabada: false });
    expect(tomas[1]).toMatchObject({ plano: "medio", segundos: 3 });
    const g = agruparPorLugar(tomas);
    expect(g.map((x) => [x.lugar, x.total, x.grabadas])).toEqual([["Mirador La Luna", 2, 1], ["Embalse", 1, 0]]);
    expect(g[0].tomas.map((t) => t.i)).toEqual([0, 2]);
    expect(normalizarTomas(null)).toEqual([]);
  });
});

describe("canal Voz a voz", () => {
  it("va después de Referido y aparece en Ventas por canal", async () => {
    const { CANALES_VENTA, nombreCanal } = await import("../src/compartido/utilidades/origenReservas");
    const ids = CANALES_VENTA.map((c) => c.id);
    expect(ids.indexOf("voz_a_voz")).toBe(ids.indexOf("referido") + 1);
    expect(nombreCanal("voz_a_voz")).toBe("Voz a voz");
    const v = ventasPorContenido({ cotizaciones: [{ creado_at: "2026-12-05T10:00:00-05:00", canal: "voz_a_voz", estado: "reservada", totales: { total: 100 } }], mes: "2026-12" });
    expect(v.porCanal.some((f) => f.nombre === "Voz a voz")).toBe(true);
  });
});

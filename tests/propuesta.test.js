import { describe, it, expect } from "vitest";
import { politicaCambio, POLITICA_CERCANA, POLITICA_NORMAL, plazoTexto, repartirHojas, incluyeTexto } from "../src/modulos/comercial/propuesta";
import { cotizacionDesdePdf, revisarArchivo } from "../src/modulos/comercial/importarPdf";
import { calcularCotizacion, itemsConHabitaciones, CODIGO_PLAN_PDF } from "../src/modulos/comercial/calculo";
import { reservaDesdeCotizacion } from "../src/modulos/comercial/aReserva";
import { egresosDesdeCotizacion } from "../src/modulos/comercial/egresosDeCotizacion";

// Datos inventados (el repositorio es público)
const planes = [
  { id: "pasadia", nombre: "Pasadía", dias: 1, noches: 0 },
  { id: "2d1n", nombre: "2 días 1 noche", dias: 2, noches: 1, fotos: { portada: "x.jpg" } },
  { id: "noche_desayuno", nombre: "Noche con desayuno", dias: 2, noches: 1 },
];
const catalogo = [
  { codigo: "DES", actividad: "Desayuno", unidad: "persona", precio: 20000, costo: 8000 },
  { codigo: "SEG", actividad: "Asistencia al viajero", unidad: "persona_dia", precio: 3000, costo: 3100 },
  { codigo: "GUI", actividad: "Guía", unidad: "grupo_dia", precio: 200000, costo: 150000 },
];
const leido = {
  es_cotizacion: true, numero: "N° 900", cliente: "Ana y familia", telefono: "", origen: "Tunja", titulo: "El cumpleaños de Ana", subtitulo: "Celebración", mensaje: "Hola",
  llegada: "2027-03-06", dias: 2, noches: 1, adultos: 4, ninos5: 0, menores5: 1, plan_id: "",
  actividades: [{ dia: 1, nombre: "Llegada y desayuno", codigo: "DES" }, { dia: 2, nombre: "Recorrido a elección", codigo: "" }],
  celebracion: [{ dia: 1, nombre: "Celebración", titulo: "La fiesta", lineas: ["Pastel", ""], precio: 100000 }],
  recorridos_dia: 2, recorridos: [{ titulo: "A", duracion: "", texto: "" }, { titulo: "B", duracion: "", texto: "" }], recorridos_nota: "",
  incluye: "Todo", no_incluye: "Transporte", guia_incluido: true, seguro_incluido: true,
  total: 2000000, por_persona: 500000, anticipo: 1000000, plazo: "2027-03-01T12:00", politica: "",
};

describe("textos de la propuesta", () => {
  it("la regla de cambio depende de qué tan cerca está la llegada", () => {
    expect(politicaCambio("2027-01-08", "2027-01-01")).toBe(POLITICA_CERCANA);
    expect(politicaCambio("2027-01-09", "2027-01-01")).toBe(POLITICA_NORMAL);
    expect(politicaCambio("")).toBe(POLITICA_NORMAL);
  });
  it("escribe el plazo", () => {
    expect(plazoTexto("2027-01-02T12:00")).toBe("Sábado 2 de enero · 12:00 m.");
    expect(plazoTexto("2027-01-02T18:30")).toBe("Sábado 2 de enero · 6:30 p. m.");
    expect(plazoTexto("")).toBe("");
  });
  it("reparte las tarjetas sin perder ninguna y pone los recorridos después de la primera hoja", () => {
    const corta = ["a", "b", "c"];
    expect(repartirHojas([corta, corta], "hola").hojas).toEqual([[0, 1]]);
    const r = repartirHojas([corta, corta, corta], "x".repeat(300), 2);
    expect(r.hojas.flat()).toEqual([0, 1, 2]);
    expect(r.conOpciones).toBe(r.hojas.length - 1);
    expect(r.conOpciones).toBeGreaterThan(0);
    const larga = Array(16).fill("Una actividad con un nombre bastante largo");
    expect(repartirHojas(Array(6).fill(larga), "").hojas.flat()).toHaveLength(6);
  });
});

describe("cotización leída de un PDF", () => {
  const { cot, avisos } = cotizacionDesdePdf(leido, { planes, catalogo, pdfUrl: "https://x/y.pdf" });
  const t = calcularCotizacion({ ...cot, incluirGuia: cot.incluir_guia, diasGuia: cot.dias_guia, guia: catalogo[2] });

  it("conserva el total del PDF y separa la celebración", () => {
    expect(t.total).toBe(2000000);
    expect(t.celebracion).toBe(100000);
    expect(t.porPersona).toBe(500000);
    expect(t.dias).toBe(2);
    expect(cot.plan_id).toBe("2d1n");
  });
  it("suma los costos del catálogo sin cambiar el precio", () => {
    expect(t.costo).toBe(4 * 8000 + 2 * 4 * 3100 + 2 * 150000);
    expect(t.faltanCostos).toBe(true);
    expect(egresosDesdeCotizacion(cot).egresos.filter((e) => e.categoria === "guía")).toHaveLength(2);
  });
  it("guarda el PDF, el número y los recorridos, y avisa lo que falta", () => {
    expect(cot.cliente.propuesta).toMatchObject({ numero_pdf: "900", pdf_original: "https://x/y.pdf", plazo: "2027-03-01T12:00" });
    expect(cot.cliente.propuesta.opciones.lista).toHaveLength(2);
    expect(avisos.join(" ")).toMatch(/WhatsApp/);
    expect(avisos.join(" ")).toMatch(/Recorrido a elección/);
  });
  it("se puede pasar a Reservas", () => {
    expect(reservaDesdeCotizacion({ ...cot, id: "1", numero: 80, totales: t }, planes[1])).toMatchObject({ precio_total_manual: 2000000, total_personas: 5, noches: 1 });
  });
  it("avisa si el número ya se subió o si los valores no cuadran", () => {
    const r = cotizacionDesdePdf({ ...leido, por_persona: 400000, llegada: "marzo" }, { planes, catalogo, existentes: [{ numero: 71, cliente: { propuesta: { numero_pdf: "900" } } }] });
    expect(r.avisos.join(" ")).toMatch(/N° 71/);
    expect(r.avisos.join(" ")).toMatch(/por persona/);
    expect(r.cot.llegada).toBe("");
  });
  it("asignar habitaciones no suma dos veces cuando el valor vino del PDF", () => {
    const items = itemsConHabitaciones([{ codigo: CODIGO_PLAN_PDF, unidad: "grupo_dia", precio: 300000 }], [{ id: "colibri", pagan: 2 }], 1, true);
    expect(calcularCotizacion({ items, adultos: 2, incluirGuia: false }).total).toBe(300000);
  });
  it("arma el texto de incluye y revisa el archivo", () => {
    expect(incluyeTexto({ ...cot, cliente: {} }, planes[1], t)).toBe("Hospedaje 1 noche para 5 personas, todas las actividades del plan, día a día, celebración, guía turístico profesional los 2 días y seguro turístico.");
    expect(revisarArchivo({ name: "a.docx", type: "x", size: 1 })).toMatch(/PDF/);
    expect(revisarArchivo({ name: "a.pdf", type: "application/pdf", size: 1 })).toBe("");
  });
});
